(function () {
  const money = n => 'PKR ' + (Number(n) || 0).toLocaleString('en-PK', {maximumFractionDigits:2});
  const date = value => {
    if (!value) return 'Date unavailable';
    const d = value.toDate ? value.toDate() : new Date(value);
    return Number.isNaN(d.getTime()) ? 'Date unavailable' : d.toLocaleDateString(undefined,{year:'numeric',month:'short',day:'numeric'});
  };
  const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const campaign = key => ({medical:'Medical Aid',food:'Food Relief',shelter:'Emergency Shelter'}[key] || key || 'Campaign');
  const status = value => value === 'verified' ? 'Verified' : value === 'pending' ? 'Pending review' : 'Not available';
  const mount = document.getElementById('accountContent');
  if (!mount) return;
  const historyMode = document.body.dataset.page === 'history';
  function showMessage(message) { mount.innerHTML = `<div class="account-message">${escapeHTML(message)}</div>`; }
  window.humtineDB.listenToAuthState(async user => {
    if (!user) {
      showMessage('Please log in to view your personal account information. Return to the home page and choose Log in.');
      return;
    }
    try {
      const [donations, groups] = await Promise.all([window.humtineDB.getMyDonations(), window.humtineDB.getMyGroups()]);
      const verified = donations.filter(d => d.status === 'verified');
      const pending = donations.filter(d => d.status === 'pending');
      if (historyMode) {
        mount.innerHTML = `<div class="account-summary"><div><span>Total submissions</span><strong>${donations.length}</strong></div><div><span>Verified</span><strong>${verified.length}</strong></div><div><span>Pending review</span><strong>${pending.length}</strong></div></div><div class="account-panel"><h2>Your donation records</h2><p>Each submission remains pending until its demo payment evidence is reviewed. Only verified donations contribute to public campaign totals.</p>${donations.length ? `<div class="account-table-wrap"><table class="account-table"><thead><tr><th>Reference</th><th>Campaign</th><th>Submitted</th><th>Amount</th><th>Status</th></tr></thead><tbody>${donations.map(d=>`<tr><td>${escapeHTML(d.id.slice(0,10).toUpperCase())}</td><td>${escapeHTML(campaign(d.campaign))}</td><td>${escapeHTML(date(d.createdAt))}</td><td>${money(d.amount)}</td><td><span class="account-status ${d.status==='verified'?'verified':'pending'}">${status(d.status)}</span></td></tr>`).join('')}</tbody></table></div>` : '<div class="account-empty">You have not submitted any donations yet.</div>'}</div>`;
      } else {
        mount.innerHTML = `<div class="account-welcome"><div><span class="section-label">Personal account</span><h1>Welcome, ${escapeHTML(user.displayName || user.email || 'Member')}</h1><p>Manage your donation activity and the groups you have joined.</p></div><a class="btn btn-primary" href="campaigns.html">Explore campaigns</a></div><div class="account-summary"><div><span>Total submitted</span><strong>${donations.length}</strong></div><div><span>Verified amount</span><strong>${money(verified.reduce((s,d)=>s+(Number(d.amount)||0),0))}</strong></div><div><span>Awaiting review</span><strong>${pending.length}</strong></div></div><div class="account-columns"><section class="account-panel"><h2>Recent donations</h2>${donations.length ? donations.slice(0,5).map(d=>`<div class="account-list-row"><div><strong>${escapeHTML(campaign(d.campaign))}</strong><small>${escapeHTML(date(d.createdAt))}</small></div><div><strong>${money(d.amount)}</strong><small>${status(d.status)}</small></div></div>`).join('') : '<div class="account-empty">Your donation records will appear here after you submit a donation.</div>'}<a class="account-link" href="donation-history.html">View donation history →</a></section><section class="account-panel"><h2>Your groups</h2>${groups.length ? groups.map(g=>`<div class="account-list-row"><div><strong>${escapeHTML(g.name)}</strong><small>${escapeHTML(campaign(g.campaign))} · ${g.memberCount} members</small></div><div><strong>${money(g.raised)}</strong><small>Verified contributions</small></div></div>`).join('') : '<div class="account-empty">You have not joined a group yet. Visit the Groups section on the home page to create or join one.</div>'}<a class="account-link" href="index.html#group">Go to groups →</a></section></div>`;
      }
    } catch (error) {
      console.error(error);
      showMessage('Your account data could not be loaded. Please check your connection and Firestore Rules, then try again.');
    }
  });
})();
