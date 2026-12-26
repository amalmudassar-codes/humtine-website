// ===== NAVIGATION =====
const nav = document.getElementById('nav');
const hamburger = document.getElementById('hamburger');
const mobileNav = document.getElementById('mobileNav');
let currentHumtineUser = null;
window.addEventListener('scroll', () => {
nav.classList.toggle('scrolled', window.scrollY > 20);
});
function toggleMobileNav() {
hamburger.classList.toggle('active');
mobileNav.classList.toggle('open');
document.body.style.overflow = mobileNav.classList.contains('open') ? 'hidden' :
'';
}
function closeMobileNav() {
hamburger.classList.remove('active');
mobileNav.classList.remove('open');
document.body.style.overflow = '';
}
// ===== MODALS =====
function openModal(id) {
if (id === 'donateModal' && !currentHumtineUser) {
  showToast('Please log in or create an account before making a donation.', true);
  document.getElementById('loginModal').classList.add('open');
  document.body.style.overflow = 'hidden';
  return;
}
document.getElementById(id).classList.add('open');
document.body.style.overflow = 'hidden';
}
function closeModal(id) {
document.getElementById(id).classList.remove('open');
document.body.style.overflow = '';
}
function openDonateForCampaign(campaign) {
  const select = document.getElementById('donateCampaign');
  if (select && Array.from(select.options).some(option => option.value === campaign)) {
    select.value = campaign;
  }
  openModal('donateModal');
}
// Close modal on overlay click
document.querySelectorAll('.modal-overlay').forEach(overlay => {
overlay.addEventListener('click', (e) => {
if (e.target === overlay) {
overlay.classList.remove('open');
document.body.style.overflow = '';
}
});
});
// Close modal on Escape key
document.addEventListener('keydown', (e) => {
if (e.key === 'Escape') {
document.querySelectorAll('.modal-overlay.open').forEach(m => {
m.classList.remove('open');
});
document.body.style.overflow = '';
}
});
// ===== RECEIPT MODAL =====
const CAMPAIGN_INFO = {
medical: { label: 'Medical Aid', category: 'Medicine & Equipment' },
food: { label: 'Food Relief', category: 'Food & Supplies' },
shelter: { label: 'Emergency Shelter', category: 'Shelter & Bedding' }
};
function openReceipt(item, amount, date, campaign) {
const info = CAMPAIGN_INFO[campaign];
document.getElementById('receiptItem').textContent = item;
document.getElementById('receiptAmount').textContent = amount;
document.getElementById('receiptDate').textContent = date;
document.getElementById('receiptCampaign').textContent = 'Expense Receipt · ' + (info ? info.label : 'Humtine');
document.getElementById('receiptCategory').textContent = info ? info.category : '—';
openModal('receiptModal');
}
// ===== FORM HANDLERS =====
async function handleDonate(e) {
e.preventDefault();
if (!currentHumtineUser) { closeModal('donateModal'); openModal('loginModal'); showToast('Log in or sign up before submitting a donation.', true); return; }
const amount = document.getElementById('donateAmount');
const email = document.getElementById('donateEmail');
let valid = true;
if (!amount.value || amount.value < 1) {
amount.classList.add('error');
document.getElementById('amountError').classList.add('show');
valid = false;
} else {
amount.classList.remove('error');
document.getElementById('amountError').classList.remove('show');
}
if (!email.value || !email.value.includes('@')) {
email.classList.add('error');
document.getElementById('emailError').classList.add('show');
valid = false;
} else {
email.classList.remove('error');
document.getElementById('emailError').classList.remove('show');
}
const screenshot = document.getElementById('donateScreenshot');
const screenshotFile = screenshot.files[0];
if (!screenshotFile || !screenshotFile.type.startsWith('image/') || screenshotFile.size > 10 * 1024 * 1024) {
screenshot.classList.add('error');
document.getElementById('screenshotError').classList.add('show');
valid = false;
} else {
screenshot.classList.remove('error');
document.getElementById('screenshotError').classList.remove('show');
}
if (!valid) return;
const btn = document.getElementById('donateBtn');
const btnText = document.getElementById('donateBtnText');
btnText.textContent = 'Submitting...';
btn.disabled = true;
btn.style.opacity = '0.7';
try {
const screenshotData = await compressImage(screenshotFile);
await window.humtineDB.saveDonation({
campaign: document.getElementById('donateCampaign').value,
amount: amount.value,
name: document.getElementById('donateName').value,
screenshot: screenshotData,
groupId: document.getElementById('donateGroup')?.value || ''
});
closeModal('donateModal');
document.getElementById('donateForm').reset();
clearScreenshotPreview();
showToast('Donation submitted! It will be counted after verification (demo).');
} catch (err) {
console.error('Donation error:', err);
showToast('Could not submit the donation. Please try again.', true);
}
btnText.textContent = 'Submit Donation';
btn.disabled = false;
btn.style.opacity = '1';
}
// ===== SCREENSHOT UPLOAD =====
// تصویر کو چھوٹا کرتا ہے تاکہ مفت Firestore میں سما جائے (حد: تقریباً 700 KB)
function compressImage(file) {
return new Promise((resolve, reject) => {
const reader = new FileReader();
reader.onerror = reject;
reader.onload = () => {
const img = new Image();
img.onerror = reject;
img.onload = () => {
let scale = Math.min(1, 1000 / img.width);
let quality = 0.6;
let data = '';
for (let i = 0; i < 8; i++) {
const canvas = document.createElement('canvas');
canvas.width = Math.round(img.width * scale);
canvas.height = Math.round(img.height * scale);
const ctx = canvas.getContext('2d');
ctx.fillStyle = '#ffffff';
ctx.fillRect(0, 0, canvas.width, canvas.height);
ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
data = canvas.toDataURL('image/jpeg', quality);
if (data.length <= 700000) break;
if (quality > 0.4) { quality -= 0.1; } else { scale *= 0.8; }
}
if (data.length > 900000) {
reject(new Error('Image is still too large after compression'));
return;
}
resolve(data);
};
img.src = reader.result;
};
reader.readAsDataURL(file);
});
}
function clearScreenshotPreview() {
const preview = document.getElementById('screenshotPreview');
preview.removeAttribute('src');
preview.classList.remove('show');
}
document.getElementById('donateScreenshot').addEventListener('change', (e) => {
const file = e.target.files[0];
const preview = document.getElementById('screenshotPreview');
if (file && file.type.startsWith('image/')) {
preview.src = URL.createObjectURL(file);
preview.classList.add('show');
} else {
clearScreenshotPreview();
}
});
function authErrorMessage(error) {
const code = error && error.code ? error.code : '';
const messages = {
  'auth/invalid-email': 'Please enter a valid email address.',
  'auth/user-disabled': 'This account has been disabled.',
  'auth/user-not-found': 'No account was found with this email. Please sign up first.',
  'auth/wrong-password': 'The password is incorrect. Please try again.',
  'auth/invalid-credential': 'The email or password is incorrect. Please try again.',
  'auth/email-already-in-use': 'An account already exists with this email. Please log in.',
  'auth/weak-password': 'Please choose a password with at least 6 characters.',
  'auth/too-many-requests': 'Too many attempts. Please wait a little and try again.',
  'auth/network-request-failed': 'Network error. Check your internet connection and try again.',
  'auth/operation-not-allowed': 'Email/Password sign-in is not enabled in Firebase Authentication yet.'
};
return messages[code] || 'Authentication failed. Please check Firebase setup and try again.';
}

async function handleLogin(e) {
e.preventDefault();
const email = document.getElementById('loginEmail').value.trim();
const password = document.getElementById('loginPassword').value;
const button = document.querySelector('#loginModal button[type="submit"]');
button.disabled = true;
button.textContent = 'Logging in...';
try {
  const result = await window.humtineDB.signInUser({ email, password });
  closeModal('loginModal');
  document.getElementById('loginEmail').value = '';
  document.getElementById('loginPassword').value = '';
  if (result.profileSaved && result.activityLogged) {
    showToast('Welcome back! Your login has been recorded.');
  } else {
    showToast('You are logged in, but Firebase activity could not be saved. Check Firestore Rules.', true);
  }
} catch (error) {
  console.error('Login error:', error);
  showToast(authErrorMessage(error), true);
} finally {
  button.disabled = false;
  button.textContent = 'Log In';
}
}

async function handleSignup(e) {
e.preventDefault();
const name = document.getElementById('signupName').value.trim();
const email = document.getElementById('signupEmail').value.trim();
const password = document.getElementById('signupPassword').value;
if (!name || name.length > 100) {
  showToast('Please enter a name between 1 and 100 characters.', true);
  return;
}
const button = document.querySelector('#signupModal button[type="submit"]');
button.disabled = true;
button.textContent = 'Creating account...';
try {
  const result = await window.humtineDB.createUserAccount({ name, email, password });
  closeModal('signupModal');
  document.getElementById('signupForm')?.reset();
  if (result.profileSaved && result.activityLogged) {
    showToast('Account created successfully. You are now logged in.');
  } else {
    showToast('Account created, but the Firestore profile/activity was not fully saved. Publish the updated Firestore Rules.', true);
  }
} catch (error) {
  console.error('Sign-up error:', error);
  showToast(authErrorMessage(error), true);
} finally {
  button.disabled = false;
  button.textContent = 'Create Account';
}
}

async function handlePasswordReset() {
const email = document.getElementById('loginEmail').value.trim();
if (!email) {
  showToast('Enter your email address first, then choose Forgot password.', true);
  document.getElementById('loginEmail').focus();
  return;
}
try {
  await window.humtineDB.sendPasswordReset(email);
  showToast('Password reset email sent. Check your inbox.');
} catch (error) {
  console.error('Password reset error:', error);
  showToast(authErrorMessage(error), true);
}
}

async function handleLogout() {
try {
  await window.humtineDB.signOutUser();
  showToast('You have been logged out.');
} catch (error) {
  console.error('Logout error:', error);
  showToast('Could not log out. Please try again.', true);
}
}

function updateAuthNavigation(user) {
  document.querySelectorAll('.nav-login, .mobile-nav-login').forEach(link => {
    link.textContent = user ? 'Log out' : 'Log in';
    link.title = user ? (user.email || 'Log out') : 'Log in';
    link.onclick = (event) => {
      event.preventDefault();
      if (user) handleLogout();
      else openModal('loginModal');
      if (link.classList.contains('mobile-nav-login')) closeMobileNav();
      return false;
    };
  });
}

if (window.humtineDB && window.humtineDB.listenToAuthState) {
  window.humtineDB.listenToAuthState(user => {
    currentHumtineUser = user || null;
    updateAuthNavigation(user);
    refreshGroupDashboard();
  });
}

function openCreateGroup() {
  if (!currentHumtineUser) {
    showToast('Please log in or create an account before creating a group.', true);
    openModal('loginModal');
    return;
  }
  openModal('groupModal');
}

function openJoinGroup() {
  if (!currentHumtineUser) {
    showToast('Please log in or create an account before joining a group.', true);
    openModal('loginModal');
    return;
  }
  openModal('joinGroupModal');
}

function campaignLabel(campaign) {
  return (CAMPAIGN_INFO[campaign] && CAMPAIGN_INFO[campaign].label) || 'Humtine Campaign';
}

function populateDonationGroupOptions(groups) {
  const select = document.getElementById('donateGroup');
  const note = document.getElementById('donateGroupNote');
  if (!select || !note) return;
  const previous = select.value;
  select.replaceChildren();
  const individual = document.createElement('option');
  individual.value = '';
  individual.textContent = 'Individual donation';
  select.appendChild(individual);

  if (!currentHumtineUser) {
    select.disabled = true;
    note.textContent = 'Log in to select one of your groups.';
    return;
  }
  if (!groups || !groups.length) {
    select.disabled = true;
    note.textContent = 'Create or join a group first to make a group contribution.';
    return;
  }

  groups.forEach(group => {
    const option = document.createElement('option');
    option.value = group.id;
    option.textContent = `${group.name} (${group.joinCode})`;
    select.appendChild(option);
  });
  select.disabled = false;
  note.textContent = 'Choose one of your groups to link this demo donation to it.';
  if (previous && groups.some(group => group.id === previous)) select.value = previous;
}

function createGroupDashboardCard(group) {
  const card = document.createElement('article');
  card.className = 'group-dashboard-item';

  const top = document.createElement('div');
  top.className = 'group-dashboard-top';
  const title = document.createElement('h5');
  title.textContent = group.name || 'Unnamed group';
  const role = document.createElement('span');
  role.className = 'group-role-pill';
  role.textContent = group.role === 'owner' ? 'Owner' : 'Member';
  top.append(title, role);

  const meta = document.createElement('p');
  meta.className = 'group-dashboard-meta';
  meta.textContent = `${campaignLabel(group.campaign)} · ${Number(group.memberCount) || 0} member(s)`;

  const totals = document.createElement('div');
  totals.className = 'group-dashboard-totals';
  const raised = document.createElement('span');
  raised.textContent = `Verified contributions: ${formatMoney(group.raised)}`;
  const goal = document.createElement('strong');
  goal.textContent = `Goal: ${formatMoney(group.goal)}`;
  totals.append(raised, goal);

  const track = document.createElement('div');
  track.className = 'group-dashboard-track';
  const fill = document.createElement('div');
  fill.className = 'group-dashboard-fill';
  const pct = group.goal ? Math.min(100, (Number(group.raised) || 0) / Number(group.goal) * 100) : 0;
  fill.style.width = `${pct}%`;
  track.appendChild(fill);

  const codeRow = document.createElement('div');
  codeRow.className = 'group-code-row';
  const code = document.createElement('span');
  code.textContent = `Invite code: ${group.joinCode || group.id}`;
  const copy = document.createElement('button');
  copy.type = 'button';
  copy.className = 'group-copy-code';
  copy.textContent = 'Copy code';
  copy.addEventListener('click', () => copyGroupCode(group.joinCode || group.id));
  codeRow.append(code, copy);

  const detailsButton = document.createElement('button');
  detailsButton.type = 'button';
  detailsButton.className = 'group-details-button';
  detailsButton.textContent = 'View group details';
  detailsButton.addEventListener('click', () => viewGroupDetails(group.id));

  card.append(top, meta, totals, track, codeRow, detailsButton);
  return card;
}

function renderGroupDashboard(groups) {
  const list = document.getElementById('groupDashboardList');
  const count = document.getElementById('groupDashboardCount');
  const note = document.getElementById('groupAuthNote');
  if (!list || !count) return;
  list.replaceChildren();
  count.textContent = `${groups.length} group${groups.length === 1 ? '' : 's'}`;

  if (!currentHumtineUser) {
    note.textContent = 'Log in to create a group, join with an invite code, and view your groups.';
    const empty = document.createElement('p');
    empty.className = 'group-empty-state';
    empty.textContent = 'Your groups will appear here after you log in.';
    list.appendChild(empty);
    return;
  }
  note.textContent = 'Share your invite code with people you want to add to your group.';
  if (!groups.length) {
    const empty = document.createElement('p');
    empty.className = 'group-empty-state';
    empty.textContent = 'You have not joined a group yet. Create a group or join one using an invite code.';
    list.appendChild(empty);
    return;
  }
  groups.forEach(group => list.appendChild(createGroupDashboardCard(group)));
}

async function refreshGroupDashboard() {
  if (!window.humtineDB || !window.humtineDB.getMyGroups) {
    renderGroupDashboard([]);
    populateDonationGroupOptions([]);
    return;
  }
  if (!currentHumtineUser) {
    renderGroupDashboard([]);
    populateDonationGroupOptions([]);
    return;
  }
  try {
    const groups = await window.humtineDB.getMyGroups();
    renderGroupDashboard(groups);
    populateDonationGroupOptions(groups);
  } catch (error) {
    console.error('Could not load group dashboard:', error);
    renderGroupDashboard([]);
    populateDonationGroupOptions([]);
    const list = document.getElementById('groupDashboardList');
    if (list) {
      const message = document.createElement('p');
      message.className = 'group-empty-state';
      message.textContent = 'Your groups could not be loaded. Check the published Firestore Rules and try again.';
      list.replaceChildren(message);
    }
  }
}

async function copyGroupCode(code) {
  try {
    await navigator.clipboard.writeText(String(code));
    showToast('Group invite code copied.');
  } catch (error) {
    showToast(`Your invite code is ${code}. Copy it manually.`, true);
  }
}

function readableDate(value) {
  if (!value) return 'Date not available';
  const date = value.toDate ? value.toDate() : new Date(value);
  return Number.isNaN(date.getTime()) ? 'Date not available' : date.toLocaleString();
}

function appendDetailLine(container, title, detail) {
  const item = document.createElement('div');
  item.className = 'group-detail-line';
  const main = document.createElement('strong');
  main.textContent = String(title || '—');
  const sub = document.createElement('span');
  sub.textContent = String(detail || '');
  item.append(main, sub);
  container.appendChild(item);
}

async function viewGroupDetails(groupId) {
  const title = document.getElementById('groupDetailsTitle');
  const subtitle = document.getElementById('groupDetailsSubtitle');
  const summary = document.getElementById('groupDetailsSummary');
  const members = document.getElementById('groupDetailsMembers');
  const contributions = document.getElementById('groupDetailsContributions');
  const activities = document.getElementById('groupDetailsActivities');
  title.textContent = 'Group details';
  subtitle.textContent = 'Loading your group information...';
  summary.replaceChildren();
  members.textContent = 'Loading members...';
  contributions.textContent = 'Loading contributions...';
  activities.textContent = 'Loading activities...';
  openModal('groupDetailsModal');

  try {
    const group = await window.humtineDB.getGroupDetails(groupId);
    title.textContent = group.name || 'Group details';
    subtitle.textContent = `${campaignLabel(group.campaign)} · Invite code: ${group.joinCode || group.id}`;
    appendDetailLine(summary, 'Group goal', formatMoney(group.goal));
    appendDetailLine(summary, 'Verified contributions', formatMoney(group.contributions.reduce((sum, item) => sum + item.amount, 0)));
    appendDetailLine(summary, 'Members', group.members.length);

    members.replaceChildren();
    if (!group.members.length) members.textContent = 'No members found.';
    group.members.forEach(member => {
      appendDetailLine(members, member.displayName, `${member.role === 'owner' ? 'Group owner' : 'Member'} · Joined ${readableDate(member.joinedAt)}`);
    });

    contributions.replaceChildren();
    if (!group.contributions.length) contributions.textContent = 'No verified group contributions yet. Pending demo donations are not counted.';
    group.contributions.forEach(item => {
      appendDetailLine(contributions, `${item.name} · ${formatMoney(item.amount)}`, `${campaignLabel(item.campaign)} · ${readableDate(item.createdAt)}`);
    });

    activities.replaceChildren();
    if (!group.activities.length) activities.textContent = 'No group activity recorded yet.';
    group.activities.forEach(item => {
      const label = item.event === 'group_created' ? 'Group created' : 'Member joined';
      appendDetailLine(activities, label, `${item.actorName || 'A member'} · ${readableDate(item.createdAt)}`);
    });
  } catch (error) {
    console.error('Could not load group details:', error);
    subtitle.textContent = error.message || 'Could not load group details. Check Firestore Rules.';
    members.textContent = 'Group details could not be loaded.';
    contributions.textContent = 'Group details could not be loaded.';
    activities.textContent = 'Group details could not be loaded.';
  }
}

async function handleGroup(e) {
  e.preventDefault();
  const form = document.getElementById('groupForm');
  const button = form.querySelector('button[type="submit"]');
  const name = document.getElementById('groupName').value.trim();
  const goal = document.getElementById('groupGoal').value;
  const campaign = document.getElementById('groupCampaign').value;
  button.disabled = true;
  button.textContent = 'Creating group...';
  try {
    const group = await window.humtineDB.createGroup({ name, goal, campaign });
    closeModal('groupModal');
    form.reset();
    showToast(`Group created. Your invite code is ${group.joinCode}. Share it with your members.`);
    await refreshGroupDashboard();
  } catch (error) {
    console.error('Create group error:', error);
    showToast(error.message || 'The group could not be created. Check your login and Firestore Rules.', true);
  } finally {
    button.disabled = false;
    button.textContent = 'Create Group';
  }
}

async function handleJoinGroup(e) {
  e.preventDefault();
  const form = document.getElementById('joinGroupForm');
  const button = form.querySelector('button[type="submit"]');
  const joinCode = document.getElementById('joinGroupCode').value.trim();
  button.disabled = true;
  button.textContent = 'Joining...';
  try {
    const group = await window.humtineDB.joinGroup({ joinCode });
    closeModal('joinGroupModal');
    form.reset();
    showToast(`You joined ${group.name}.`);
    await refreshGroupDashboard();
  } catch (error) {
    console.error('Join group error:', error);
    showToast(error.message || 'Could not join the group. Check the invite code and Firestore Rules.', true);
  } finally {
    button.disabled = false;
    button.textContent = 'Join Group';
  }
}
// ===== TOAST NOTIFICATIONS =====
function showToast(message, isError = false) {
const container = document.getElementById('toastContainer');
const toast = document.createElement('div');
toast.className = `toast${isError ? ' error' : ''}`;
const iconMarkup = isError
  ? '<circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>'
  : '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>';
const icon = document.createElement('span');
icon.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="${isError ? 'var(--soft-red)' : 'var(--soft-green)'}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">${iconMarkup}</svg>`;
const text = document.createElement('span');
text.textContent = String(message);
toast.append(icon, text);
container.appendChild(toast);
setTimeout(() => {
if (toast.parentNode) toast.parentNode.removeChild(toast);
}, 4500);
}
// ===== SCROLL REVEAL =====
const revealElements = document.querySelectorAll('.reveal');
const revealObserver = new IntersectionObserver((entries) => {
entries.forEach(entry => {
if (entry.isIntersecting) {
entry.target.classList.add('visible');
}
});
}, {
threshold: 0.1,
rootMargin: '0px 0px -50px 0px'
});
revealElements.forEach(el => revealObserver.observe(el));
// ===== ANIMATED COUNTERS =====
function animateCounter(element, target, prefix = '', suffix = '') {
let current = 0;
const duration = 2000;
const step = target / (duration / 16);
const timer = setInterval(() => {
current += step;
if (current >= target) {
current = target;
clearInterval(timer);
}
element.textContent = prefix + Math.floor(current).toLocaleString() + suffix;
}, 16);
}
// ===== SITE DATA FROM FIREBASE (campaigns, expenses, stats) =====
function formatMoney(n) {
return 'PKR ' + Math.round(Number(n) || 0).toLocaleString('en-PK');
}
function formatExpenseDate(value) {
  if (!value) return 'Date unavailable';
  const d = value.toDate ? value.toDate() : new Date(value);
  return Number.isNaN(d.getTime()) ? 'Date unavailable' : d.toLocaleString(undefined, {year:'numeric',month:'long',day:'numeric',hour:'2-digit',minute:'2-digit'});
}
const EMPTY_SITE_DATA = { raised: 0, donors: 0, raisedByCampaign: {}, goals: {}, expenses: [], spent: 0, spentByCampaign: {} };
const siteDataPromise = (window.humtineDB ? window.humtineDB.loadSiteData() : Promise.reject(new Error('Firebase not loaded')))
.catch(err => {
console.error('Could not load site data:', err);
return EMPTY_SITE_DATA;
});
function renderCampaigns(data) {
document.querySelectorAll('.campaign-card[data-campaign]').forEach(card => {
const id = card.dataset.campaign;
const raised = data.raisedByCampaign[id] || 0;
const goal = data.goals[id] || 0;
card.querySelector('.js-raised').textContent = formatMoney(raised);
card.querySelector('.js-goal').textContent = goal ? formatMoney(goal) : '—';
const percent = goal ? Math.min(100, (raised / goal) * 100) : 0;
const fill = card.querySelector('.progress-track-fill');
setTimeout(() => { fill.style.width = percent + '%'; }, 600);
});
}
function renderExpenses(data) {
const body = document.getElementById('expenseBody');
if (!body) return;
body.innerHTML = '';
if (!data.expenses.length) {
const row = document.createElement('tr');
const cell = document.createElement('td');
cell.colSpan = 3;
cell.textContent = 'No expenses recorded yet.';
row.appendChild(cell);
body.appendChild(row);
return;
}
data.expenses.slice(0, 8).forEach(exp => {
const row = document.createElement('tr');
const itemCell = document.createElement('td');
itemCell.textContent = exp.item;
const amountCell = document.createElement('td');
amountCell.textContent = formatMoney(exp.amount);
const proofCell = document.createElement('td');
const btn = document.createElement('button');
btn.className = 'receipt-btn';
btn.textContent = 'View receipt';
btn.addEventListener('click', () => openReceipt(exp.item, formatMoney(exp.amount), formatExpenseDate(exp.date), exp.campaign));
proofCell.appendChild(btn);
[itemCell, amountCell, proofCell].forEach(c => row.appendChild(c));
body.appendChild(row);
});
}
siteDataPromise.then(renderCampaigns);
siteDataPromise.then(renderExpenses);
const statsObserver = new IntersectionObserver((entries) => {
entries.forEach(entry => {
if (entry.isIntersecting) {
statsObserver.disconnect();
siteDataPromise.then(data => {
animateCounter(document.getElementById('statRaised'), data.raised, 'PKR ', '');
animateCounter(document.getElementById('statSpent'), data.spent, 'PKR ', '');
animateCounter(document.getElementById('statProof'), data.expenses.length, '', '');
animateCounter(document.getElementById('statDonors'), data.donors, '', '');
});
}
});
}, { threshold: 0.5 });
const statsSection = document.querySelector('.stats');
if (statsSection) statsObserver.observe(statsSection);
// ===== ACTIVE NAV LINK =====
const sections = document.querySelectorAll('section[id]');
const navLinks = document.querySelectorAll('.nav-links a');
window.addEventListener('scroll', () => {
let current = '';
sections.forEach(section => {
const sectionTop = section.offsetTop - 100;
if (window.scrollY >= sectionTop) {
current = section.getAttribute('id');
}
});
navLinks.forEach(link => {
link.classList.remove('active');
if (link.getAttribute('href') === '#' + current) {
link.classList.add('active');
}
});
});
// ===== SMOOTH SCROLL FOR ANCHOR LINKS =====
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
anchor.addEventListener('click', function(e) {
const href = this.getAttribute('href');
if (href === '#') return;
e.preventDefault();
const target = document.querySelector(href);
if (target) {
const offset = 80;
const top = target.getBoundingClientRect().top + window.scrollY - offset;
window.scrollTo({ top, behavior: 'smooth' });
}
});
});
// ===== PROGRESS BAR ANIMATION =====
const progressObserver = new IntersectionObserver((entries) => {
entries.forEach(entry => {
if (entry.isIntersecting) {
const fills = entry.target.querySelectorAll('.progress-track-fill, .group-progress-fill');
fills.forEach(fill => {
const width = fill.style.width;
fill.style.width = '0%';
setTimeout(() => {
fill.style.width = width;
}, 300);
});
}
});
}, { threshold: 0.3 });
document.querySelectorAll('.campaign-card, .group-card').forEach(card => {
progressObserver.observe(card);
});


// Allow campaign-listing links to open the selected donation form on the home page.
(function handlePageActionFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const open = params.get('open');
  const campaign = params.get('donate');
  if (open === 'login') {
    openModal('loginModal');
  } else if (campaign) {
    const select = document.getElementById('donateCampaign');
    if (select && Array.from(select.options).some(option => option.value === campaign)) {
      select.value = campaign;
      openModal('donateModal');
    }
  }
})();


// Welcome screen: show on every fresh page load and proceed only after user action.
function dismissWelcome() {
  const screen = document.getElementById('welcomeScreen');
  if (screen) {
    screen.classList.add('is-hidden');
    screen.setAttribute('aria-hidden', 'true');
  }
}
(function initWelcomeScreen(){
  const screen = document.getElementById('welcomeScreen');
  if (!screen) return;

  // A direct section link (for example #home or #about) means the visitor
  // has already chosen a destination. Do not cover that destination with
  // the welcome screen when navigating back from another page.
  if (window.location.hash) {
    dismissWelcome();
    const targetId = decodeURIComponent(window.location.hash.slice(1));
    window.addEventListener('load', () => {
      window.setTimeout(() => {
        const target = document.getElementById(targetId);
        if (target) target.scrollIntoView({ behavior: 'auto', block: 'start' });
      }, 80);
    }, { once: true });
    return;
  }

  screen.classList.remove('is-hidden');
  screen.removeAttribute('aria-hidden');
})();

function scrollHumtine(direction) {
  const openModal = document.querySelector('.modal-overlay.open .modal');
  const amount = Math.max(320, Math.floor((openModal ? openModal.clientHeight : window.innerHeight) * 0.72));
  if (openModal && openModal.scrollHeight > openModal.clientHeight) {
    openModal.scrollBy({ top: direction === 'down' ? amount : -amount, behavior: 'smooth' });
    return;
  }
  window.scrollTo({ top: direction === 'down' ? document.documentElement.scrollHeight : 0, behavior: 'smooth' });
}
