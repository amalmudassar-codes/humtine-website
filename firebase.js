// Humtine Firebase SDK (Firebase v10 compat).
// This site is a student demo: donations begin as pending and must be verified manually.

const firebaseConfig = {
  apiKey: "AIzaSyC9vCbzpLKtYtM9e0QMeG8N1n6WlCCax4s",
  authDomain: "humtine-b2af3.firebaseapp.com",
  projectId: "humtine-b2af3",
  storageBucket: "humtine-b2af3.firebasestorage.app",
  messagingSenderId: "1017848685794",
  appId: "1:1017848685794:web:6c626419dfeb6d0eeb6abb"
};

if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);

const db = firebase.firestore();
const auth = firebase.auth();
const VALID_CAMPAIGNS = ['medical', 'food', 'shelter'];

// ---------- Authentication and user activity ----------
async function saveUserProfile(user, displayName) {
  const userRef = db.collection('users').doc(user.uid);
  const existing = await userRef.get();
  const now = firebase.firestore.FieldValue.serverTimestamp();
  const profile = {
    uid: user.uid,
    email: user.email || '',
    displayName: displayName || user.displayName || '',
    lastLoginAt: now,
    updatedAt: now
  };
  if (!existing.exists) profile.createdAt = now;
  await userRef.set(profile, { merge: true });
}

async function recordUserActivity(user, eventType) {
  try {
    await db.collection('userActivity').add({
      uid: user.uid,
      email: user.email || '',
      displayName: user.displayName || '',
      event: eventType,
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    return true;
  } catch (error) {
    console.error('Could not save user activity:', error);
    return false;
  }
}

async function createUserAccount({ name, email, password }) {
  const credential = await auth.createUserWithEmailAndPassword(email.trim(), password);
  const user = credential.user;
  try { await user.updateProfile({ displayName: name.trim() }); }
  catch (error) { console.warn('Auth account created, but display name update failed:', error); }
  let profileSaved = false;
  try { await saveUserProfile(user, name.trim()); profileSaved = true; }
  catch (error) { console.error('Could not save user profile:', error); }
  const activityLogged = await recordUserActivity(user, 'signup');
  return { user, profileSaved, activityLogged };
}

async function signInUser({ email, password }) {
  const credential = await auth.signInWithEmailAndPassword(email.trim(), password);
  const user = credential.user;
  let profileSaved = false;
  try { await saveUserProfile(user); profileSaved = true; }
  catch (error) { console.error('Could not update login profile:', error); }
  const activityLogged = await recordUserActivity(user, 'login');
  return { user, profileSaved, activityLogged };
}

async function signOutUser() {
  const user = auth.currentUser;
  if (user) await recordUserActivity(user, 'logout');
  await auth.signOut();
}

function sendPasswordReset(email) {
  return auth.sendPasswordResetEmail(email.trim());
}

function listenToAuthState(callback) {
  return auth.onAuthStateChanged(callback);
}

// ---------- Donations (existing flow retained; optional group link added) ----------
async function saveDonation({ campaign, amount, name, screenshot, groupId = '' }) {
  const user = auth.currentUser;
  if (!VALID_CAMPAIGNS.includes(campaign)) throw new Error('Please select a valid campaign.');
  if (groupId) {
    if (!user) throw new Error('Please log in before submitting a group donation.');
    const member = await db.collection('groups').doc(groupId)
      .collection('members').doc(user.uid).get();
    if (!member.exists) throw new Error('You are not a member of the selected group.');
  }

  const timestamp = firebase.firestore.FieldValue.serverTimestamp();
  const donationRef = db.collection('donations').doc();
  const screenshotRef = db.collection('screenshots').doc(donationRef.id);
  const donationData = {
    campaign,
    amount: Number(amount),
    name: String(name || '').trim(),
    status: 'pending',
    mode: 'demo',
    createdAt: timestamp
  };
  if (user) donationData.uid = user.uid;
  if (groupId) donationData.groupId = groupId;

  const batch = db.batch();
  batch.set(screenshotRef, { image: screenshot, createdAt: timestamp });
  batch.set(donationRef, donationData);
  await batch.commit();
  return donationRef.id;
}


// A member can view only their own donation records. Firestore Rules must
// require uid == request.auth.uid for non-verified reads.
async function getMyDonations() {
  const user = requireSignedInUser();
  const snap = await db.collection('donations').where('uid', '==', user.uid).get();
  return snap.docs.map(doc => ({ id: doc.id, ...doc.data() }))
    .sort((a, b) => {
      const av = a.createdAt && a.createdAt.toMillis ? a.createdAt.toMillis() : 0;
      const bv = b.createdAt && b.createdAt.toMillis ? b.createdAt.toMillis() : 0;
      return bv - av;
    });
}

// ---------- Campaign data ----------
function normalizeCampaignKey(data, documentId) {
  const raw = data && (data.campaigns || data.campaign || data.slug || documentId);
  return String(raw || documentId || '').trim().toLowerCase();
}

async function getCampaigns() {
  const snap = await db.collection('campaigns').get();
  return snap.docs.map(doc => {
    const data = doc.data();
    return { id: doc.id, key: normalizeCampaignKey(data, doc.id), ...data };
  });
}

async function getDonationStats() {
  const snap = await db.collection('donations').where('status', '==', 'verified').get();
  let raised = 0;
  snap.forEach(doc => { raised += Number(doc.data().amount) || 0; });
  return { raised, donors: snap.size };
}

// Goals are keyed by the value in each existing document's `campaigns` field,
// not by Firestore's auto-generated document ID.
async function loadSiteData() {
  const donationsPromise = db.collection('donations').where('status', '==', 'verified').get();
  const campaignsPromise = db.collection('campaigns').get().catch(error => {
    console.error('Campaign data could not be read:', error);
    return null;
  });
  const expensesPromise = db.collection('expenses').get().catch(error => {
    console.error('Expense data could not be read:', error);
    return null;
  });
  const [donSnap, campSnap, expSnap] = await Promise.all([
    donationsPromise, campaignsPromise, expensesPromise
  ]);

  const raisedByCampaign = {};
  let raised = 0;
  donSnap.forEach(doc => {
    const donation = doc.data();
    const amount = Number(donation.amount) || 0;
    const key = String(donation.campaign || '').trim().toLowerCase();
    raised += amount;
    if (key) raisedByCampaign[key] = (raisedByCampaign[key] || 0) + amount;
  });

  const goals = {};
  if (campSnap) {
    campSnap.forEach(doc => {
      const data = doc.data();
      const key = normalizeCampaignKey(data, doc.id);
      if (key) goals[key] = Number(data.goal) || 0;
    });
  }

  const expenses = [];
  const spentByCampaign = {};
  let spent = 0;
  if (expSnap) {
    expSnap.forEach(doc => {
      const expense = doc.data();
      const amount = Number(expense.amount) || 0;
      spent += amount;
      const expenseCampaign = String(expense.campaign || '').trim().toLowerCase();
      if (expenseCampaign) spentByCampaign[expenseCampaign] = (spentByCampaign[expenseCampaign] || 0) + amount;
      expenses.push({
        campaign: expense.campaign || '',
        item: expense.item || '',
        amount,
        date: expense.date || '',
        order: Number(expense.order) || 999
      });
    });
    expenses.sort((a, b) => a.order - b.order || a.item.localeCompare(b.item));
  }

  return { raised, donors: donSnap.size, raisedByCampaign, goals, expenses, spent, spentByCampaign };
}

// ---------- Group system ----------
function makeJoinCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(8);
  if (window.crypto && window.crypto.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, byte => alphabet[byte % alphabet.length]).join('');
}

function requireSignedInUser() {
  const user = auth.currentUser;
  if (!user) throw new Error('Please log in or create an account before using Groups.');
  return user;
}

function userGroupPointer(user, groupId) {
  return db.collection('users').doc(user.uid).collection('groups').doc(groupId);
}

async function createGroup({ name, goal, campaign }) {
  const user = requireSignedInUser();
  const cleanName = String(name || '').trim();
  const numericGoal = Number(goal);
  if (cleanName.length < 3 || cleanName.length > 60) throw new Error('Group name must be 3 to 60 characters.');
  if (!Number.isFinite(numericGoal) || numericGoal < 1 || numericGoal > 100000000) throw new Error('Enter a valid group goal.');
  if (!VALID_CAMPAIGNS.includes(campaign)) throw new Error('Please select a valid campaign.');

  let joinCode = makeJoinCode();
  let groupRef = db.collection('groups').doc(joinCode);
  // Handle the very unlikely chance that a generated invitation code already exists.
  for (let attempt = 0; attempt < 4; attempt++) {
    const existing = await groupRef.get();
    if (!existing.exists) break;
    joinCode = makeJoinCode();
    groupRef = db.collection('groups').doc(joinCode);
  }
  const now = firebase.firestore.FieldValue.serverTimestamp();
  const displayName = user.displayName || (user.email ? user.email.split('@')[0] : 'Group owner');
  const groupData = {
    name: cleanName,
    goal: numericGoal,
    campaign,
    createdBy: user.uid,
    createdByName: displayName,
    joinCode,
    createdAt: now
  };
  const memberData = {
    uid: user.uid,
    displayName,
    role: 'owner',
    joinedAt: now
  };
  const pointerData = {
    groupId: joinCode,
    groupName: cleanName,
    campaign,
    goal: numericGoal,
    role: 'owner',
    joinedAt: now
  };

  const batch = db.batch();
  batch.set(groupRef, groupData);
  batch.set(groupRef.collection('members').doc(user.uid), memberData);
  batch.set(userGroupPointer(user, joinCode), pointerData);
  batch.set(groupRef.collection('activities').doc(), {
    actorUid: user.uid,
    actorName: displayName,
    event: 'group_created',
    createdAt: now
  });
  await batch.commit();
  return { id: joinCode, ...groupData };
}

async function joinGroup({ joinCode }) {
  const user = requireSignedInUser();
  const code = String(joinCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!/^[A-Z2-9]{8}$/.test(code)) throw new Error('Enter the 8-character group code.');

  const groupRef = db.collection('groups').doc(code);
  const groupSnap = await groupRef.get();
  if (!groupSnap.exists) throw new Error('No group was found with this code. Check the code and try again.');
  const group = groupSnap.data();
  const memberRef = groupRef.collection('members').doc(user.uid);
  const existingMember = await memberRef.get();
  if (existingMember.exists) throw new Error('You have already joined this group.');

  const displayName = user.displayName || (user.email ? user.email.split('@')[0] : 'Member');
  const now = firebase.firestore.FieldValue.serverTimestamp();
  const batch = db.batch();
  batch.set(memberRef, {
    uid: user.uid,
    displayName,
    role: 'member',
    joinedAt: now
  });
  batch.set(userGroupPointer(user, code), {
    groupId: code,
    groupName: group.name,
    campaign: group.campaign,
    goal: Number(group.goal) || 0,
    role: 'member',
    joinedAt: now
  });
  batch.set(groupRef.collection('activities').doc(), {
    actorUid: user.uid,
    actorName: displayName,
    event: 'member_joined',
    createdAt: now
  });
  await batch.commit();
  return { id: code, ...group };
}

async function getMyGroups() {
  const user = auth.currentUser;
  if (!user) return [];
  const [pointersSnap, donationsSnap] = await Promise.all([
    db.collection('users').doc(user.uid).collection('groups').get(),
    db.collection('donations').where('status', '==', 'verified').get()
  ]);
  const groups = await Promise.all(pointersSnap.docs.map(async pointerDoc => {
    const groupId = pointerDoc.id;
    const [groupSnap, membersSnap] = await Promise.all([
      db.collection('groups').doc(groupId).get(),
      db.collection('groups').doc(groupId).collection('members').get()
    ]);
    if (!groupSnap.exists) return null;
    const group = groupSnap.data();
    let raised = 0;
    donationsSnap.forEach(donationDoc => {
      const donation = donationDoc.data();
      if (donation.groupId === groupId) raised += Number(donation.amount) || 0;
    });
    return {
      id: groupId,
      ...group,
      role: (pointerDoc.data().role || 'member'),
      memberCount: membersSnap.size,
      raised
    };
  }));
  return groups.filter(Boolean).sort((a, b) => String(a.name).localeCompare(String(b.name)));
}


async function getGroupDetails(groupId) {
  const user = requireSignedInUser();
  const groupRef = db.collection('groups').doc(String(groupId || ''));
  const ownMembership = await groupRef.collection('members').doc(user.uid).get();
  if (!ownMembership.exists) throw new Error('You must be a member of this group to view its details.');

  const [groupSnap, membersSnap, donationsSnap, activitiesSnap] = await Promise.all([
    groupRef.get(),
    groupRef.collection('members').orderBy('joinedAt', 'asc').get(),
    db.collection('donations').where('status', '==', 'verified').get(),
    groupRef.collection('activities').orderBy('createdAt', 'desc').limit(10).get()
  ]);
  if (!groupSnap.exists) throw new Error('This group could not be found.');

  const members = membersSnap.docs.map(doc => {
    const data = doc.data();
    return {
      uid: data.uid || doc.id,
      displayName: data.displayName || 'Humtine member',
      role: data.role || 'member',
      joinedAt: data.joinedAt || null
    };
  });

  const contributions = [];
  donationsSnap.forEach(doc => {
    const data = doc.data();
    if (data.groupId !== groupId) return;
    contributions.push({
      id: doc.id,
      name: data.name || 'Group member',
      amount: Number(data.amount) || 0,
      campaign: data.campaign || '',
      createdAt: data.createdAt || null
    });
  });
  contributions.sort((a, b) => {
    const aTime = a.createdAt && a.createdAt.toMillis ? a.createdAt.toMillis() : 0;
    const bTime = b.createdAt && b.createdAt.toMillis ? b.createdAt.toMillis() : 0;
    return bTime - aTime;
  });

  const activities = activitiesSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  return {
    id: groupId,
    ...groupSnap.data(),
    members,
    contributions,
    activities
  };
}

window.humtineDB = {
  auth,
  createUserAccount,
  signInUser,
  signOutUser,
  sendPasswordReset,
  listenToAuthState,
  recordUserActivity,
  saveDonation,
  getCampaigns,
  getDonationStats,
  getMyDonations,
  loadSiteData,
  createGroup,
  joinGroup,
  getMyGroups,
  getGroupDetails
};
