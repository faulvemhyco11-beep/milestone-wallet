/* Browser-only stand-in for the Java backend (used on GitHub Pages).
   It answers the same /api calls as Main.java, storing data in localStorage. */
(() => {
  const KEY = 'milestone-data';
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} };
  const today = () => new Date().toLocaleDateString('en-CA');
  const ym = d => d.slice(0, 7);
  let db = null;
  try { db = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  db = db || {budget: 20000, next: 1, tx: []};
  db.events = db.events || []; db.nextEv = db.nextEv || 1; db.nextEntry = db.nextEntry || 1;
  db.plans = db.plans || []; db.nextPlan = db.nextPlan || 1; db.nextItem = db.nextItem || 1;
  db.events.forEach(e => {   // upgrade data saved by the older version (it had "saved")
    if (!e.entries) {
      e.entries = [];
      if (e.saved > 0) e.entries.push({id: db.nextEntry++, kind: 'allocate', amount: e.saved, date: today(), note: '', linkId: 0, undone: false});
      delete e.saved;
    }
  });

  const SIGN = {allocate: 1, transfer_in: 1, return: -1, transfer_out: -1, spend: -1};
  const live = e => e.entries.filter(x => !x.undone);
  const bal = e => live(e).reduce((s, x) => s + SIGN[x.kind] * x.amount, 0);
  const spentP = e => live(e).filter(x => x.kind === 'spend').reduce((s, x) => s + x.amount, 0);
  const latest = e => live(e).slice(-1)[0];
  const sumTx = (type, month) => db.tx.filter(t => t.type === type && (!month || ym(t.date) === ym(today())))
    .reduce((s, t) => s + t.amount, 0);
  const inPockets = () => db.events.reduce((s, e) => s + bal(e), 0);
  const pbal = p => p.entries.filter(x => !x.undone).reduce((s, x) => s + (x.kind === 'deposit' ? x.amount : -x.amount), 0);
  const pdep = p => p.entries.filter(x => !x.undone && x.kind === 'deposit').reduce((s, x) => s + x.amount, 0);
  const wdFor = (p, id) => p.entries.filter(x => !x.undone && x.kind === 'withdraw' && x.linkId === id).reduce((s, x) => s + x.amount, 0);
  const itemDone = (p, id) => p.entries.some(x => !x.undone && x.kind === 'withdraw' && x.linkId === id);
  const platest = p => p.entries.filter(x => !x.undone).slice(-1)[0];
  const inPlans = () => db.plans.reduce((s, p) => s + pbal(p), 0);
  const available = () => sumTx('income') - sumTx('expense') - inPockets() - inPlans();
  const partner = (e, x) => x.linkId ? db.events.map(latest).find(o => o && o !== x && o.linkId === x.linkId) : null;
  const canUndo = (e, x) => !x.undone && latest(e) === x && (!x.linkId || !!partner(e, x));
  const ms = (name, cur, target) => ({name, current: cur, target,
    percent: Math.round(Math.min(100, target ? cur / target * 100 : 0)), reached: cur >= target});

  function summary() {
    const inc = sumTx('income'), exp = sumTx('expense'), spent = sumTx('expense', true);
    const pockets = inPockets() + inPlans(), balance = inc - exp - pockets, cats = {};
    db.tx.filter(t => t.type === 'expense' && ym(t.date) === ym(today()))
      .forEach(t => cats[t.category] = (cats[t.category] || 0) + t.amount);
    return {balance, income: inc, expense: exp, pockets, spent, budget: db.budget,
      budgetMilestones: [50, 75, 100].map(p => ms(p + '% of budget used', spent, db.budget * p / 100)),
      savingsMilestones: [1000, 5000, 10000, 50000].map(g => ms('Savings goal', Math.max(balance, 0), g)),
      categories: Object.keys(cats).sort().map(k => ({name: k, total: cats[k]})),
      events: [...db.events].sort((a, b) => a.date.localeCompare(b.date)).map(e => {
        const funded = bal(e) + spentP(e);
        return {id: e.id, name: e.name, type: e.type, target: e.target, date: e.date, balance: bal(e), funded,
          spent: db.tx.filter(t => t.type === 'expense' && t.eventId === e.id).reduce((s, t) => s + t.amount, 0),
          percent: Math.round(Math.min(100, funded / e.target * 100)), reached: funded >= e.target,
          daysLeft: Math.round((new Date(e.date) - new Date(today())) / 864e5),
          entries: [...e.entries].reverse().map(x => ({...x, canUndo: canUndo(e, x)}))};
      }),
      plans: db.plans.map(planJson),
      transactions: [...db.tx].reverse().map(t => ({...t, fromPocket: !!t.entryId}))};
  }

  function planJson(p) {
    const day = 864e5, now = today(), dep = pdep(p);
    const cost = i => itemDone(p, i.id) ? wdFor(p, i.id) : i.amount;
    const req = p.target + p.items.reduce((s, i) => s + cost(i), 0), need = Math.max(0, req - dep);
    const daysLeft = Math.round((new Date(p.end) - new Date(now)) / day);
    const total = Math.max(1, Math.round((new Date(p.end) - new Date(p.start)) / day));
    const elapsed = Math.max(0, Math.min(total, Math.round((new Date(now) - new Date(p.start)) / day)));
    const expected = req * elapsed / total;
    const status = need <= 0.001 ? 'done' : dep + 0.5 >= expected ? 'ontrack' : 'behind';
    return {id: p.id, name: p.name, start: p.start, end: p.end, target: p.target, balance: pbal(p), deposited: dep,
      withdrawn: p.entries.filter(x => !x.undone && x.kind === 'withdraw').reduce((s, x) => s + x.amount, 0),
      required: req, need, perWeek: daysLeft > 0 ? need / Math.ceil(daysLeft / 7) : need,
      behindBy: Math.max(0, expected - dep), percent: Math.round(Math.min(100, req > 0 ? dep / req * 100 : 0)), status, daysLeft,
      items: [...p.items].sort((a, b) => a.date.localeCompare(b.date)).map(i => ({...i, done: itemDone(p, i.id),
        withdrawn: wdFor(p, i.id), daysLeft: Math.round((new Date(i.date) - new Date(now)) / day)})),
      entries: [...p.entries].reverse().map(x => ({...x, canUndo: !x.undone && platest(p) === x}))};
  }

  function planApi(method, act, f) {
    const find = id => db.plans.find(x => x.id === parseInt(id));
    if (method === 'DELETE') {
      if (act === '/item') {
        const pl = find(f.planId);
        if (!pl) return 'Plan not found';
        if (itemDone(pl, parseInt(f.id))) return 'Undo the withdrawal first.';
        pl.items = pl.items.filter(i => i.id !== parseInt(f.id));
        return '';
      }
      db.plans.filter(x => x.id === parseInt(f.id)).forEach(pl => {
        const ids = pl.entries.map(x => x.id);
        db.tx.forEach(t => { if (ids.includes(t.entryId)) t.entryId = 0; });
      });
      db.plans = db.plans.filter(x => x.id !== parseInt(f.id));
      return '';
    }
    if (act === '') {
      const t = parseFloat(f.target), name = (f.name || '').trim().slice(0, 40);
      if (!name) return 'Plan name is required';
      if (!(t > 0)) return 'Target must be more than 0';
      if (!f.start || !f.end || f.end <= f.start) return 'End date must be after the start date';
      db.plans.push({id: db.nextPlan++, name, start: f.start, end: f.end, target: t, items: [], entries: []});
      return '';
    }
    const pl = find(f.planId || f.id), a = parseFloat(f.amount);
    if (!pl) return 'Plan not found';
    if (act === '/undo') {
      const x = platest(pl);
      if (!x) return 'Nothing to undo';
      if (x.kind === 'withdraw') db.tx = db.tx.filter(t => t.entryId !== x.id);
      x.undone = true;
      return '';
    }
    if (!(a > 0)) return 'Amount must be more than 0';
    const add = (kind, note, linkId) => {
      const x = {id: db.nextEntry++, kind, amount: a, date: today(), note, linkId, undone: false};
      pl.entries.push(x); return x;
    };
    if (act === '/item') {
      const name = (f.name || '').trim().slice(0, 40);
      if (!name) return 'Event name is required';
      if (!f.date || f.date < pl.start || f.date > pl.end) return 'The event date must be inside the plan dates';
      pl.items.push({id: db.nextItem++, name, type: f.type || 'Custom', date: f.date, amount: a});
      return '';
    }
    if (act === '/deposit') {
      if (a > available() + 0.001) return 'Not enough money in your main wallet';
      add('deposit', '', 0);
      return '';
    }
    if (act === '/withdraw') {
      const it = pl.items.find(i => i.id === parseInt(f.item));
      if (!it) return 'Planned event not found';
      if (itemDone(pl, it.id)) return 'Already withdrawn for this event. Undo it first.';
      if (a > pbal(pl) + 0.001) return 'Not enough money in this plan';
      const x = add('withdraw', it.name, it.id);
      db.tx.push({id: db.next++, type: 'expense', amount: a, category: f.category || 'Other', note: it.name,
        date: today(), eventId: 0, entryId: x.id});
      return '';
    }
    return 'Unknown action';
  }

  function pocket(act, f) {
    const ev = db.events.find(e => e.id === parseInt(f.id || f.from)), a = parseFloat(f.amount);
    if (!ev) return 'Event not found';
    const add = (e, kind, amount, note, linkId = 0) => {
      const x = {id: db.nextEntry++, kind, amount, date: today(), note, linkId, undone: false};
      e.entries.push(x); return x;
    };
    if (act === 'undo') {
      const x = latest(ev);
      if (!x) return 'Nothing to undo';
      const p = partner(ev, x);
      if (x.linkId && !p) return 'Undo the newer activity in the other pocket first';
      if (x.kind === 'return' && available() < x.amount - 0.001) return 'Not enough money in your main wallet to undo this';
      if (x.kind === 'spend') db.tx = db.tx.filter(t => t.entryId !== x.id);
      x.undone = true; if (p) p.undone = true;
      return '';
    }
    if (!(a > 0)) return 'Amount must be more than 0';
    if (act === 'allocate') {
      if (a > available() + 0.001) return 'Not enough money in your main wallet';
      add(ev, 'allocate', a, '');
    } else if (act === 'return') {
      if (a > bal(ev) + 0.001) return 'Not enough money in this pocket';
      add(ev, 'return', a, '');
    } else if (act === 'transfer') {
      const to = db.events.find(e => e.id === parseInt(f.to));
      if (!to || to === ev) return 'Pick a different pocket';
      if (a > bal(ev) + 0.001) return 'Not enough money in this pocket';
      const out = add(ev, 'transfer_out', a, 'to ' + to.name);
      out.linkId = out.id;
      add(to, 'transfer_in', a, 'from ' + ev.name, out.id);
    } else if (act === 'spend') {
      if (a > bal(ev) + 0.001) return 'Not enough money in this pocket';
      const cat = f.category || 'Other', note = (f.note || '').trim().slice(0, 60);
      const x = add(ev, 'spend', a, note || cat);
      db.tx.push({id: db.next++, type: 'expense', amount: a, category: cat, note, date: today(), eventId: ev.id, entryId: x.id});
    } else return 'Unknown action';
    return '';
  }

  const reply = (obj, status = 200) => new Response(JSON.stringify(obj),
    {status, headers: {'Content-Type': 'application/json'}});
  const realFetch = window.fetch.bind(window);

  window.fetch = async (url, opt = {}) => {
    if (!String(url).startsWith('/api')) return realFetch(url, opt);
    const u = new URL(url, location.href), method = (opt.method || 'GET').toUpperCase(), p = u.pathname;
    const f = {...Object.fromEntries(u.searchParams), ...Object.fromEntries(new URLSearchParams(opt.body || ''))};
    if (method === 'POST' && p === '/api/login')
      return f.username === 'demo' && f.password === 'milestone123'
        ? reply({name: 'Demo User'}) : reply({error: 'Wrong username or password'}, 400);
    if (method === 'POST' && p === '/api/transactions') {
      const a = parseFloat(f.amount);
      if (!(a > 0)) return reply({error: 'Amount must be more than 0'}, 400);
      db.tx.push({id: db.next++, type: f.type === 'income' ? 'income' : 'expense', amount: a,
        category: f.category || 'Other', note: (f.note || '').slice(0, 60), date: today(), eventId: parseInt(f.eventId) || 0});
      save();
    } else if (p.startsWith('/api/plans')) {
      const err = planApi(method, p.slice(10), f);
      if (err) return reply({error: err}, 400);
      save();
    } else if (method === 'POST' && p === '/api/transactions/edit') {
      const tx = db.tx.find(t => t.id === parseInt(f.id)), a = parseFloat(f.amount);
      if (!tx) return reply({error: 'Transaction not found'}, 400);
      if (tx.entryId) return reply({error: 'Paid from a pocket. Undo it in the Events tab.'}, 400);
      if (!(a > 0)) return reply({error: 'Amount must be more than 0'}, 400);
      const old = {amount: tx.amount, category: tx.category, note: tx.note};
      Object.assign(tx, {amount: a, category: f.category || tx.category, note: (f.note || '').trim().slice(0, 60)});
      if (available() < -0.001) { Object.assign(tx, old); return reply({error: 'That change would make your main balance negative'}, 400); }
      save();
    } else if (method === 'POST' && p === '/api/budget') {
      const b = parseFloat(f.amount);
      if (!(b > 0)) return reply({error: 'Budget must be more than 0'}, 400);
      db.budget = b; save();
    } else if (method === 'POST' && p === '/api/events') {
      const t = parseFloat(f.target), name = (f.name || '').trim().slice(0, 40);
      if (!name) return reply({error: 'Event name is required'}, 400);
      if (!(t > 0)) return reply({error: 'Target must be more than 0'}, 400);
      if (!f.date) return reply({error: 'Pick a date'}, 400);
      db.events.push({id: db.nextEv++, name, type: f.type || 'Custom', target: t, date: f.date, entries: []}); save();
    } else if (method === 'POST' && p.startsWith('/api/pocket/')) {
      const err = pocket(p.slice(12), f);
      if (err) return reply({error: err}, 400);
      save();
    } else if (method === 'DELETE' && p === '/api/events') {
      const gone = db.events.find(e => e.id === parseInt(f.id));
      if (gone) { const ids = gone.entries.map(x => x.id); db.tx.forEach(t => { if (ids.includes(t.entryId)) t.entryId = 0; }); }
      db.events = db.events.filter(e => e.id !== parseInt(f.id));
      db.tx.forEach(t => { if (t.eventId === parseInt(f.id) && !t.entryId) t.eventId = 0; }); save();
    } else if (method === 'DELETE' && p === '/api/transactions') {
      const tx = db.tx.find(t => t.id === parseInt(f.id));
      if (tx && tx.entryId) return reply({error: 'Paid from a pocket. Undo it in the Events tab.'}, 400);
      db.tx = db.tx.filter(t => t.id !== parseInt(f.id)); save();
    }
    return reply(summary());
  };
})();
