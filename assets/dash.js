// Minimal stand-in for the dashboard runtime: loads the CSVs in /data,
// runs derived tables (calc) and redraws elements marked with data-draw.
window.dash = (function () {
  const SOURCES = ['etfs', 'flows', 'moves', 'summary', 'fund_compare', 'sei_allocation', 'mtd'];
  const store = {};
  const calcs = [];
  const draws = {};
  let ready = false;
  SOURCES.forEach((s) => { store[s] = { status: 'loading', data: null }; });

  function data(id) { return store[id] || { status: 'loading', data: null }; }

  function calc(id, def) {
    calcs.push({ id, def });
    store[id] = { status: 'loading', data: null };
  }

  function runDraw(name) {
    const fn = draws[name];
    if (!fn) return;
    document.querySelectorAll('[data-draw="' + name + '"]').forEach((el) => {
      try { fn(el); } catch (e) { console.error('draw ' + name, e); }
    });
  }

  function draw(name, fn) {
    if (fn) draws[name] = fn;
    if (ready || !fn) runDraw(name);
  }

  function runCalcs() {
    for (const { id, def } of calcs) {
      const inputs = def.inputs.map((i) => store[i]);
      if (inputs.some((x) => x.status === 'error')) { store[id] = { status: 'error', data: null }; continue; }
      try { store[id] = { status: 'ok', data: def.fn(...inputs.map((x) => x.data)) }; }
      catch (e) { console.error('calc ' + id, e); store[id] = { status: 'error', data: null }; }
    }
  }

  function redrawAll() { Object.keys(draws).forEach(runDraw); }

  async function load() {
    const v = Date.now();
    await Promise.all(SOURCES.map(async (s) => {
      try {
        const r = await fetch('data/' + s + '.csv?v=' + v, { cache: 'no-store' });
        if (!r.ok) throw new Error(r.status);
        store[s] = { status: 'ok', data: d3.csvParse(await r.text()) };
      } catch (e) { console.error('load ' + s, e); store[s] = { status: 'error', data: null }; }
    }));
    runCalcs();
    ready = true;
    document.querySelectorAll('.dash-skeleton').forEach((el) => el.classList.remove('dash-skeleton'));
    redrawAll();
    try {
      const r = await fetch('data/updated.json?v=' + v, { cache: 'no-store' });
      const u = await r.json();
      const el = document.getElementById('updated-at');
      if (el && u.updated_at) {
        el.textContent = new Date(u.updated_at).toLocaleString('en-CA', {
          timeZone: 'America/Vancouver', dateStyle: 'medium', timeStyle: 'short',
        }) + ' Pacific';
      }
    } catch (e) { /* optional */ }
  }

  let t;
  window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => { if (ready) redrawAll(); }, 150); });
  document.addEventListener('DOMContentLoaded', load);

  return { data, calc, draw, colors: ['#3b6fd4', '#d97a3a', '#3a9a6e', '#a35fc0', '#c9a227'] };
})();
