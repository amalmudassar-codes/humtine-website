// Campaign listing page. The current Firestore records contain `campaigns` and
// `goal`; the `campaigns` value (medical / food / shelter) is the campaign key.
const DEFAULT_CAMPAIGNS = [
  {
    id: 'medical',
    title: 'Emergency medical supplies',
    category: 'Medical Aid',
    description: 'Medicine, first aid and essential equipment for clinics that are still operating.',
    image: 'images/gaza-2.jpg',
    goal: 50000
  },
  {
    id: 'food',
    title: 'Food packs for families',
    category: 'Food Relief',
    description: 'Staple food packages prepared for families facing urgent humanitarian needs.',
    image: 'images/gaza-1.jpg',
    goal: 25000
  },
  {
    id: 'shelter',
    title: 'Shelter and warm bedding',
    category: 'Emergency Shelter',
    description: 'Tents, blankets and bedding to support families without safe shelter.',
    image: 'images/gaza-3.jpg',
    goal: 20000
  }
];

function campaignText(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = value == null ? '' : String(value);
  return node;
}

function campaignMoney(value) {
  return 'PKR ' + Math.round(Number(value) || 0).toLocaleString('en-PK');
}

function safeCampaignImage(value, fallback) {
  return typeof value === 'string' && /^images\/[a-zA-Z0-9._-]+$/.test(value) ? value : fallback;
}

function makeCampaignCard(campaign, siteData) {
  const card = document.createElement('article');
  card.className = 'campaign-card campaign-list-card';

  const imageWrap = document.createElement('div');
  imageWrap.className = 'campaign-image';
  const img = document.createElement('img');
  img.src = safeCampaignImage(campaign.image, 'images/gaza-1.jpg');
  img.alt = campaign.imageAlt || campaign.title;
  img.loading = 'lazy';
  imageWrap.appendChild(img);

  const body = document.createElement('div');
  body.className = 'campaign-body';
  body.appendChild(campaignText('span', 'campaign-tag tag-' + campaign.id, campaign.category));
  body.appendChild(campaignText('h2', '', campaign.title));
  body.appendChild(campaignText('p', 'campaign-desc', campaign.description));

  const progress = document.createElement('div');
  progress.className = 'campaign-progress';
  const info = document.createElement('div');
  info.className = 'progress-info';
  const raised = Number(siteData.raisedByCampaign[campaign.id]) || 0;
  const goal = Number(siteData.goals[campaign.id]) || Number(campaign.goal) || 0;
  const raisedText = document.createElement('span');
  raisedText.append('Raised ');
  raisedText.appendChild(campaignText('strong', '', campaignMoney(raised)));
  const goalText = document.createElement('span');
  goalText.append('Goal ');
  goalText.appendChild(campaignText('strong', '', goal ? campaignMoney(goal) : '—'));
  info.append(raisedText, goalText);

  const track = document.createElement('div');
  track.className = 'progress-track';
  const fill = document.createElement('div');
  fill.className = 'progress-track-fill';
  fill.style.width = (goal ? Math.min(100, raised / goal * 100) : 0) + '%';
  track.appendChild(fill);
  progress.append(info, track);
  body.appendChild(progress);

  const donate = document.createElement('a');
  donate.className = 'btn btn-primary campaign-donate-link';
  donate.href = 'index.html?donate=' + encodeURIComponent(campaign.id);
  donate.textContent = 'Donate to this campaign';
  body.appendChild(donate);

  card.append(imageWrap, body);
  return card;
}

async function renderCampaignListing() {
  const grid = document.getElementById('campaignListGrid');
  const status = document.getElementById('campaignListStatus');
  if (!grid || !status) return;

  let siteData = { raised: 0, donors: 0, raisedByCampaign: {}, goals: {}, expenses: [], spent: 0 };
  let remoteCampaigns = [];
  let connected = false;
  try {
    if (!window.humtineDB) throw new Error('Firebase SDK did not initialize.');
    const results = await Promise.all([
      window.humtineDB.getCampaigns(),
      window.humtineDB.loadSiteData()
    ]);
    remoteCampaigns = results[0];
    siteData = results[1];
    connected = true;
  } catch (error) {
    console.error('Campaign page could not load live Firestore data:', error);
  }

  const remoteByKey = new Map();
  remoteCampaigns.forEach(item => {
    const key = String(item.key || item.campaigns || item.campaign || item.id || '').trim().toLowerCase();
    if (key) remoteByKey.set(key, item);
  });

  // Preserve the three designed campaigns and append any additional active
  // campaign keys later added to Firestore.
  const allKeys = DEFAULT_CAMPAIGNS.map(item => item.id);
  remoteByKey.forEach((item, key) => {
    if (!allKeys.includes(key) && item.active !== false) allKeys.push(key);
  });

  const merged = allKeys.map(key => {
    const fallback = DEFAULT_CAMPAIGNS.find(item => item.id === key) || {
      id: key,
      title: key.replace(/[-_]/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase()),
      category: 'Campaign',
      description: 'Campaign information and progress.',
      image: 'images/gaza-6.jpg',
      goal: 0
    };
    const remote = remoteByKey.get(key) || {};
    return {
      ...fallback,
      title: remote.title || remote.name || fallback.title,
      category: remote.category || fallback.category,
      description: remote.description || fallback.description,
      image: remote.image || fallback.image,
      imageAlt: remote.imageAlt || fallback.imageAlt,
      goal: Number(siteData.goals[key]) || Number(remote.goal) || Number(fallback.goal) || 0
    };
  }).filter(item => {
    const remote = remoteByKey.get(item.id);
    return !remote || remote.active !== false;
  });

  grid.replaceChildren(...merged.map(item => makeCampaignCard(item, siteData)));
  if (!merged.length) {
    status.textContent = 'No campaigns are available yet. Add a campaign document in Firestore.';
  } else if (connected) {
    status.textContent = 'Connected to Firebase. Campaign goals and verified donation totals are loaded from Firestore.';
  } else {
    status.textContent = 'Showing the starter campaign list. Live totals will appear when the Firebase connection is available.';
  }
}

renderCampaignListing();
