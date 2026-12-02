const $ = id => document.getElementById(id), $$ = s => document.querySelectorAll(s);
const peso = n => '₱' + Number(n).toLocaleString('en-PH', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const esc = s => s.replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let evMap = {};
const HDR = {'Content-Type': 'application/x-www-form-urlencoded'};
const COLORS = ['#047857', '#10b981', '#6ee7b7', '#0d9488', '#84cc16', '#f59e0b', '#38bdf8', '#a3a3a3'];
const LOGO = '<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="#6ee7b7"/><path d="M7 24h6v-6h6v-6h6" fill="none" stroke="#064e3b" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="25" cy="7.5" r="2.5" fill="#064e3b"/></svg>';
$$('.logo').forEach(e => e.innerHTML = LOGO);

function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2400);
}
function setTheme(t) {
  document.documentElement.dataset.theme = t; localStorage.setItem('theme', t);
  $('themeBtn').textContent = t === 'dark' ? '☀' : '☾';
}
setTheme(localStorage.getItem('theme') || 'light');
$('themeBtn').onclick = () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');

function go(v) {
  document.body.dataset.view = v;
  $$('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.go === v));
  scrollTo(0, 0);
}
$$('.tabs button').forEach(b => b.onclick = () => go(b.dataset.go));
$('avatar').onclick = () => go('profile');

async function api(path, method = 'GET', data) {
  try {
    const r = await fetch(path, {method, headers: HDR, body: data ? new URLSearchParams(data) : undefined});
    const j = await r.json();
    if (!r.ok) throw new Error(j.error);
    render(j);
    return true;
  } catch (e) { toast(e.message || 'Could not reach the server'); return false; }
}

function chart(cats) {
  const sum = cats.reduce((s, c) => s + c.total, 0), C = 326.7;
  if (!sum) { $('chartBox').innerHTML = '<p class="empty">No spending this month yet. Add an expense to see where your money goes.</p>'; return; }
  let acc = 0;
  const segs = cats.map((c, i) => {
    const len = c.total / sum * C;
    const s = `<circle cx="60" cy="60" r="52" class="seg" stroke="${COLORS[i % 8]}" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-acc}" transform="rotate(-90 60 60)"/>`;
    acc += len; return s;
  }).join('');
  const max = Math.max(...cats.map(c => c.total));
  const rows = cats.map((c, i) =>
    `<div class="ms"><div><span><i class="sw" style="background:${COLORS[i % 8]}"></i>${esc(c.name)}</span><span>${peso(c.total)}</span></div>
     <div class="meter"><i style="width:${c.total / max * 100}%;background:${COLORS[i % 8]}"></i></div></div>`).join('');
  $('chartBox').innerHTML = `<svg class="donut" viewBox="0 0 120 120" role="img" aria-label="Spending by category"><circle cx="60" cy="60" r="52" class="track"/>${segs}
    <text x="60" y="60" text-anchor="middle" class="s1">₱${Math.round(sum).toLocaleString('en-PH')}</text>
    <text x="60" y="74" text-anchor="middle" class="s2">spent this month</text></svg><div class="bars">${rows}</div>`;
}

function render(d) {
  $('balance').textContent = peso(d.balance);
  $('income').textContent = peso(d.income);
  $('expense').textContent = peso(d.expense);
  $('spent').textContent = peso(d.spent);
  $('left').textContent = 'of ' + peso(d.budget) + ' spent this month';
  const used = d.budget ? d.spent / d.budget * 100 : 0, ring = $('ring');
  ring.style.strokeDashoffset = 326.7 * (1 - Math.min(used, 100) / 100);
  ring.style.stroke = used >= 100 ? 'var(--bad)' : used >= 75 ? 'var(--warn)' : 'var(--g2)';
  $('ringText').textContent = Math.round(used) + '%';
  $('budgetMs').innerHTML = d.budgetMilestones.map(m =>
    `<span class="chip ${m.reached ? (m.target >= d.budget ? 'over' : 'hit') : ''}">${m.reached ? '● ' : ''}${esc(m.name)}</span>`).join('');
  $('savingsMs').innerHTML = d.savingsMilestones.map(m =>
    `<div class="ms"><div><span>Save ${peso(m.target)}</span><span>${m.reached ? 'Reached' : m.percent + '%'}</span></div>
     <div class="meter"><i style="width:${m.percent}%"></i></div></div>`).join('');
  chart(d.categories);
  renderEvents(d.events);
  $('txList').innerHTML = d.transactions.length ? d.transactions.map(t =>
    `<li><span class="dot ${t.type}">${t.type === 'income' ? '+' : '−'}</span>
     <span class="info"><b>${esc(t.note || t.category)}</b><small>${esc(t.category)} · ${t.date}${t.eventId && evMap[t.eventId] ? ' · ' + esc(evMap[t.eventId]) : ''}</small></span>
     <span class="amt ${t.type}">${t.type === 'income' ? '+' : '−'}${peso(t.amount)}</span>
     <button class="del" aria-label="Delete transaction" data-id="${t.id}">×</button></li>`).join('')
    : '<li class="empty">No transactions yet. Add your first one.</li>';
}

function renderEvents(evs) {
  evMap = Object.fromEntries(evs.map(e => [e.id, e.name]));
  const sel = $('eventSel'), cur = sel.value;
  sel.innerHTML = '<option value="">No event</option>' + evs.map(e => `<option value="${e.id}">${esc(e.name)}</option>`).join('');
  sel.value = cur;
  $('eventList').innerHTML = evs.length ? evs.map(e => {
    const when = e.daysLeft < 0 ? 'Date passed' : e.daysLeft === 0 ? 'Today' : e.daysLeft + ' days left';
    return `<div class="ev"><div class="evh"><div><h3>${esc(e.name)}</h3><small>${esc(e.type)} · ${e.date} · ${when}</small></div>
      <button class="del" aria-label="Delete event" data-evdel="${e.id}">×</button></div>
      <div class="ms"><div><span>Saved ${peso(e.saved)}</span><span>${e.reached ? 'Reached' : e.percent + '%'}</span></div>
      <div class="meter"><i style="width:${e.percent}%"></i></div></div>
      <small>Goal ${peso(e.target)} · Spent on this event ${peso(e.spent)}</small>
      <form class="row" data-evsave="${e.id}"><input type="number" step="0.01" min="0.01" placeholder="Add savings (₱)" aria-label="Savings amount" required><button class="btn ghost">Add</button></form></div>`;
  }).join('') : '<p class="empty">No events yet. Add one like Christmas or a trip.</p>';
}
$('eventForm').onsubmit = async e => {
  e.preventDefault();
  const f = new FormData(e.target);
  if (!f.get('name').trim()) {
    if (f.get('type') === 'Custom') { toast('Type a name for your custom event'); return; }
    f.set('name', f.get('type'));
  }
  if (await api('/api/events', 'POST', f)) { e.target.reset(); toast('Event added'); }
};
$('eventList').onsubmit = async e => {
  e.preventDefault();
  if (await api('/api/events/save', 'POST', {id: e.target.dataset.evsave, amount: e.target.elements[0].value})) toast('Savings added');
};
$('eventList').onclick = async e => {
  const id = e.target.dataset.evdel;
  if (id && confirm('Delete this event? Expenses tagged to it stay in your list.') && await api('/api/events?id=' + id, 'DELETE')) toast('Event deleted');
};
$('txForm').onsubmit = async e => {
  e.preventDefault();
  if (await api('/api/transactions', 'POST', new FormData(e.target))) { e.target.reset(); toast('Transaction saved'); go('home'); }
};
$('budgetForm').onsubmit = async e => {
  e.preventDefault();
  if (await api('/api/budget', 'POST', {amount: $('budgetInput').value})) { e.target.reset(); toast('Budget updated'); }
};
$('txList').onclick = async e => {
  const id = e.target.dataset.id;
  if (id && await api('/api/transactions?id=' + id, 'DELETE')) toast('Transaction deleted');
};

function showApp(name) {
  $('login').hidden = true; $('app').hidden = false;
  $('avatar').textContent = $('pAvatar').textContent = name[0];
  $('pName').textContent = name;
  api('/api/summary');
}
$('loginForm').onsubmit = async e => {
  e.preventDefault();
  try {
    const r = await fetch('/api/login', {method: 'POST', headers: HDR,
      body: new URLSearchParams({username: $('user').value.trim(), password: $('pass').value})});
    const j = await r.json();
    if (!r.ok) throw new Error(j.error);
    localStorage.setItem('user', j.name); showApp(j.name);
  } catch (err) { $('loginErr').textContent = err.message || 'Could not reach the server'; }
};
$('logout').onclick = () => { localStorage.removeItem('user'); location.reload(); };

const saved = localStorage.getItem('user');
if (saved) showApp(saved);
