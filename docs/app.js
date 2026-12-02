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
  $('pockets').textContent = peso(d.pockets);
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
  lastData = d;
  fillFilters(); renderTx(); renderReport(); renderReminders(d.events);
}

let lastEvents = [];
const openHist = new Set();
const CATS = ['Food', 'Transport', 'Bills', 'Shopping', 'Health', 'Other'];
const SIGN = {allocate: 1, transfer_in: 1, return: -1, transfer_out: -1, spend: -1};

function entryHtml(x, evId) {
  const plus = SIGN[x.kind] > 0;
  const text = x.kind === 'allocate' ? 'Allocated from wallet' : x.kind === 'return' ? 'Returned to wallet'
    : x.kind === 'spend' ? 'Spent: ' + esc(x.note) : 'Transfer ' + esc(x.note);
  return `<li class="${x.undone ? 'undone' : ''}"><span class="dot ${plus ? 'income' : 'expense'}">${plus ? '+' : '−'}</span>
    <span class="info"><b>${text}${x.undone ? ' (undone)' : ''}</b><small>${x.date}</small></span>
    <span class="amt ${plus ? 'income' : 'expense'}">${plus ? '+' : '−'}${peso(x.amount)}</span>
    ${x.canUndo ? `<button class="btn ghost small" data-undo="${evId}">Undo</button>` : ''}</li>`;
}

function renderEvents(evs) {
  lastEvents = evs;
  evMap = Object.fromEntries(evs.map(e => [e.id, e.name]));
  const sel = $('eventSel'), cur = sel.value;
  sel.innerHTML = '<option value="">No event</option>' + evs.map(e => `<option value="${e.id}">${esc(e.name)}</option>`).join('');
  sel.value = cur;
  $('eventList').innerHTML = evs.length ? evs.map(e => {
    const when = e.daysLeft < 0 ? 'Date passed' : e.daysLeft === 0 ? 'Today' : e.daysLeft + ' days left';
    const open = openHist.has(e.id);
    return `<div class="ev"><div class="evh"><div><h3>${esc(e.name)}</h3><small>${esc(e.type)} · ${e.date} · ${when}</small></div>
      <button class="del" aria-label="Delete event" data-evdel="${e.id}">×</button></div>
      <div class="ms"><div><span>Funded ${peso(e.funded)} of ${peso(e.target)}</span><span>${e.reached ? 'Reached' : e.percent + '%'}</span></div>
      <div class="meter"><i style="width:${e.percent}%"></i></div></div>
      <div class="pstats"><span>In pocket <b>${peso(e.balance)}</b></span><span>Spent <b>${peso(e.spent)}</b></span></div>
      <form class="pform" data-ev="${e.id}">
        <select name="act" aria-label="Action"><option value="allocate">Allocate</option><option value="return">Return</option><option value="transfer">Transfer</option><option value="spend">Spend</option></select>
        <input type="number" name="amount" step="0.01" min="0.01" placeholder="Amount (₱)" aria-label="Amount" required>
        <select name="extra" aria-label="Option" hidden></select>
        <input type="text" name="note" maxlength="60" placeholder="Note (optional)" hidden>
        <button class="btn ghost">Go</button>
      </form>
      <button class="link" data-hist="${e.id}">${open ? 'Hide' : 'Show'} history (${e.entries.length})</button>
      <ul class="list hist" ${open ? '' : 'hidden'}>${e.entries.length ? e.entries.map(x => entryHtml(x, e.id)).join('') : '<li class="empty">No activity yet.</li>'}</ul></div>`;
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
$('eventList').onchange = e => {
  const f = e.target.closest('.pform');
  if (!f || e.target.name !== 'act') return;
  const act = e.target.value, sel = f.elements.extra;
  sel.hidden = !(act === 'transfer' || act === 'spend');
  f.elements.note.hidden = act !== 'spend';
  sel.innerHTML = act === 'transfer'
    ? lastEvents.filter(x => String(x.id) !== f.dataset.ev).map(o => `<option value="${o.id}">To ${esc(o.name)}</option>`).join('')
    : CATS.map(c => `<option>${c}</option>`).join('');
};
$('eventList').onsubmit = async e => {
  e.preventDefault();
  const f = e.target, act = f.elements.act.value, id = f.dataset.ev, amount = f.elements.amount.value, extra = f.elements.extra.value;
  let data = {id, amount};
  if (act === 'transfer') {
    if (!extra) { toast('Add another event to transfer to'); return; }
    data = {from: id, to: extra, amount};
  }
  if (act === 'spend') data = {id, amount, category: extra || 'Other', note: f.elements.note.value};
  const done = {allocate: 'Money allocated', return: 'Money returned', transfer: 'Money transferred', spend: 'Spending recorded'};
  if (await api('/api/pocket/' + act, 'POST', data)) toast(done[act]);
};
$('eventList').onclick = async e => {
  const t = e.target;
  if (t.dataset.hist) {
    const id = Number(t.dataset.hist);
    openHist.has(id) ? openHist.delete(id) : openHist.add(id);
    renderEvents(lastEvents); return;
  }
  if (t.dataset.undo) { if (await api('/api/pocket/undo', 'POST', {id: t.dataset.undo})) toast('Last activity undone'); return; }
  const id = t.dataset.evdel;
  if (id && confirm('Delete this event? Money in its pocket goes back to your main balance.') && await api('/api/events?id=' + id, 'DELETE')) toast('Event deleted');
};
let lastData = {transactions: [], events: []}, editId = 0;
const flt = {q: '', cat: '', ev: '', month: ''};
const ALLCATS = ['Food', 'Transport', 'Bills', 'Shopping', 'Health', 'Salary', 'Allowance', 'Other'];
const monthName = m => new Date(m + '-01T00:00').toLocaleDateString('en-US', {month: 'long', year: 'numeric'});
const monthsOf = txs => [...new Set([...txs.map(t => t.date.slice(0, 7)), new Date().toLocaleDateString('en-CA').slice(0, 7)])].sort().reverse();
const sumOf = (txs, type) => txs.filter(t => t.type === type).reduce((s, t) => s + t.amount, 0);

function txHtml(t) {
  if (t.id === editId) {
    const cats = ALLCATS.includes(t.category) ? ALLCATS : [...ALLCATS, t.category];
    return `<li class="editrow"><form class="edit" data-id="${t.id}">
      <input type="number" name="amount" step="0.01" min="0.01" value="${t.amount}" aria-label="Amount" required>
      <select name="category" aria-label="Category">${cats.map(c => `<option${c === t.category ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select>
      <input type="text" name="note" maxlength="60" value="${esc(t.note || '')}" placeholder="Note" aria-label="Note">
      <button class="btn small">Save</button><button type="button" class="btn ghost small" data-cancel="1">Cancel</button></form></li>`;
  }
  const sign = t.type === 'income' ? '+' : '−';
  return `<li><span class="dot ${t.type}">${sign}</span>
    <span class="info"><b>${esc(t.note || t.category)}</b><small>${esc(t.category)} · ${t.date}${t.eventId && evMap[t.eventId] ? ' · ' + esc(evMap[t.eventId]) : ''}${t.fromPocket ? ' · from pocket' : ''}</small></span>
    <span class="amt ${t.type}">${sign}${peso(t.amount)}</span>
    ${t.fromPocket ? '' : `<button class="del" aria-label="Edit transaction" data-edit="${t.id}">✎</button><button class="del" aria-label="Delete transaction" data-id="${t.id}">×</button>`}</li>`;
}

function fillFilters() {
  const m = $('fmonth').value, ev = $('fev').value;
  $('fmonth').innerHTML = '<option value="">All months</option>' + monthsOf(lastData.transactions).map(x => `<option value="${x}">${monthName(x)}</option>`).join('');
  $('fev').innerHTML = '<option value="">All events</option>' + lastData.events.map(e => `<option value="${e.id}">${esc(e.name)}</option>`).join('');
  $('fmonth').value = m; $('fev').value = ev;
  flt.month = $('fmonth').value; flt.ev = $('fev').value;
}

function renderTx() {
  const all = lastData.transactions, q = flt.q.trim().toLowerCase();
  const list = all.filter(t => (!q || ((t.note || '') + ' ' + t.category).toLowerCase().includes(q)) && (!flt.cat || t.category === flt.cat)
    && (!flt.ev || String(t.eventId) === flt.ev) && (!flt.month || t.date.startsWith(flt.month)));
  const on = flt.q || flt.cat || flt.ev || flt.month;
  $('fcount').textContent = on ? `Showing ${list.length} of ${all.length}` : '';
  $('fclear').hidden = !on;
  $('txList').innerHTML = list.length ? list.map(txHtml).join('')
    : `<li class="empty">${all.length ? 'No transactions match your filters.' : 'No transactions yet. Add your first one.'}</li>`;
}

function renderReport() {
  const sel = $('rmonth'), months = monthsOf(lastData.transactions);
  const cur = months.includes(sel.value) ? sel.value : months[0];
  sel.innerHTML = months.map(m => `<option value="${m}">${monthName(m)}</option>`).join(''); sel.value = cur;
  const tx = lastData.transactions.filter(t => t.date.startsWith(cur));
  const exps = tx.filter(t => t.type === 'expense'), inc = sumOf(tx, 'income'), exp = sumOf(tx, 'expense');
  const byCat = {}; exps.forEach(t => byCat[t.category] = (byCat[t.category] || 0) + t.amount);
  const top = Object.entries(byCat).sort((a, b) => b[1] - a[1])[0];
  const big = [...exps].sort((a, b) => b.amount - a.amount)[0];
  const d = new Date(cur + '-01T00:00'); d.setMonth(d.getMonth() - 1);
  const pm = d.toLocaleDateString('en-CA').slice(0, 7);
  const prev = sumOf(lastData.transactions.filter(t => t.date.startsWith(pm)), 'expense');
  const cmp = !prev ? 'No spending was recorded the month before.'
    : exp > prev ? `Spending is up ${peso(exp - prev)} from ${monthName(pm)}.` : `Spending is down ${peso(prev - exp)} from ${monthName(pm)}.`;
  const rate = inc ? Math.round((inc - exp) / inc * 100) + '%' : '—';
  $('report').innerHTML = !tx.length ? '<p class="empty">Nothing recorded for this month yet.</p>' : `
    <div class="stats"><div class="stat"><small>Income</small><b>${peso(inc)}</b></div><div class="stat"><small>Spending</small><b>${peso(exp)}</b></div>
    <div class="stat"><small>Saved</small><b class="${inc - exp < 0 ? 'neg' : ''}">${peso(inc - exp)}</b></div><div class="stat"><small>Savings rate</small><b>${rate}</b></div></div>
    ${top ? `<div class="ms"><div><span>Top category: ${esc(top[0])}</span><span>${peso(top[1])}</span></div>
      <div class="meter"><i style="width:${top[1] / exp * 100}%"></i></div></div>
      <p class="muted">${Math.round(top[1] / exp * 100)}% of your spending went to ${esc(top[0])}.</p>` : ''}
    ${big ? `<p class="muted">Biggest expense: ${esc(big.note || big.category)} (${peso(big.amount)}).</p>` : ''}
    <p class="muted">${cmp}</p>`;
}

function renderReminders(evs) {
  const due = evs.filter(e => e.daysLeft >= 0 && e.daysLeft <= 30 && e.funded < e.target);
  $('reminders').hidden = !due.length;
  $('reminders').innerHTML = due.length ? '<h2>Event reminders</h2>' + due.map(e => {
    const short = e.target - e.funded, weeks = Math.max(1, Math.ceil(e.daysLeft / 7));
    const when = e.daysLeft === 0 ? 'is today' : e.daysLeft === 1 ? 'is tomorrow' : `is in ${e.daysLeft} days`;
    const tip = e.daysLeft <= 7 ? `Add ${peso(short)} soon to reach it.` : `Save about ${peso(short / weeks)} a week to catch up.`;
    return `<div class="rem ${e.daysLeft <= 7 ? 'soon' : ''}"><b>${esc(e.name)} ${when}</b><span>You are ${peso(short)} short of your ${peso(e.target)} goal. ${tip}</span></div>`;
  }).join('') : '';
}

['fq', 'fcat', 'fev', 'fmonth'].forEach(id => $(id).oninput = () => {
  Object.assign(flt, {q: $('fq').value, cat: $('fcat').value, ev: $('fev').value, month: $('fmonth').value}); renderTx();
});
$('fclear').onclick = () => {
  ['fq', 'fcat', 'fev', 'fmonth'].forEach(id => $(id).value = '');
  Object.assign(flt, {q: '', cat: '', ev: '', month: ''}); renderTx();
};
$('rmonth').onchange = renderReport;
$('txList').onsubmit = async e => {
  e.preventDefault();
  const f = e.target;
  if (await api('/api/transactions/edit', 'POST', {id: f.dataset.id, amount: f.elements.amount.value,
      category: f.elements.category.value, note: f.elements.note.value})) { editId = 0; renderTx(); toast('Transaction updated'); }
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
  const d = e.target.dataset;
  if (d.edit) { editId = Number(d.edit); renderTx(); return; }
  if (d.cancel) { editId = 0; renderTx(); return; }
  const id = d.id;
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
