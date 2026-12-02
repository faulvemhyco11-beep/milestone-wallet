/* Browser-only stand-in for the Java backend (used on GitHub Pages).
   It answers the same /api calls as Main.java, storing data in localStorage. */
(() => {
  const KEY = 'milestone-data';
  let db = null;
  try { db = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  db = db || {budget: 20000, next: 1, tx: []};
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} };
  const today = () => new Date().toLocaleDateString('en-CA');
  const ym = d => d.slice(0, 7);
  const ms = (name, cur, target) => ({name, current: cur, target,
    percent: Math.round(Math.min(100, target ? cur / target * 100 : 0)), reached: cur >= target});

  function summary() {
    const sum = (type, month) => db.tx.filter(t => t.type === type && (!month || ym(t.date) === ym(today())))
      .reduce((s, t) => s + t.amount, 0);
    const inc = sum('income'), exp = sum('expense'), spent = sum('expense', true), bal = inc - exp, cats = {};
    db.tx.filter(t => t.type === 'expense' && ym(t.date) === ym(today()))
      .forEach(t => cats[t.category] = (cats[t.category] || 0) + t.amount);
    return {balance: bal, income: inc, expense: exp, spent, budget: db.budget,
      budgetMilestones: [50, 75, 100].map(p => ms(p + '% of budget used', spent, db.budget * p / 100)),
      savingsMilestones: [1000, 5000, 10000, 50000].map(g => ms('Savings goal', Math.max(bal, 0), g)),
      categories: Object.keys(cats).sort().map(k => ({name: k, total: cats[k]})),
      transactions: [...db.tx].reverse()};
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
        category: f.category || 'Other', note: (f.note || '').slice(0, 60), date: today()});
      save();
    } else if (method === 'POST' && p === '/api/budget') {
      const b = parseFloat(f.amount);
      if (!(b > 0)) return reply({error: 'Budget must be more than 0'}, 400);
      db.budget = b; save();
    } else if (method === 'DELETE' && p === '/api/transactions') {
      db.tx = db.tx.filter(t => t.id !== parseInt(f.id)); save();
    }
    return reply(summary());
  };
})();
