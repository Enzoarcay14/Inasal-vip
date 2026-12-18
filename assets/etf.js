window.ETF = (function () {
  const num = (v) => (v == null || v === '' ? null : +v);
  const f2 = d3.format('.2f');
  const f1 = d3.format('.1f');
  const fint = d3.format(',');
  function status(el, ...ids) {
    const sts = ids.map((id) => dash.data(id).status);
    if (sts.every((s) => s !== 'loading')) el.classList.remove('dash-skeleton');
    if (sts.includes('error')) return 'error';
    if (sts.every((s) => s === 'ok')) return 'ok';
    return 'wait';
  }
  function hbar(el, rows, opts) {
    const st = opts.status;
    el.replaceChildren();
    if (st === 'error') { const p = document.createElement('p'); p.className = 'err'; p.textContent = 'This chart could not load.'; el.append(p); return; }
    if (st !== 'ok' || !rows.length) { el.textContent = '—'; return; }
    const W = Math.max(200, el.clientWidth || 300);
    const barH = 22, gap = 6, top = 4;
    const H = top + rows.length * (barH + gap);
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H)
      .attr('role', 'img').attr('aria-label', opts.aria);
    const labels = svg.append('g').selectAll('text').data(rows).join('text').attr('class', 'lbl')
      .text((d) => d.label);
    let lw = 0; labels.each(function () { lw = Math.max(lw, this.getComputedTextLength()); });
    const left = Math.ceil(lw) + 10;
    const fmt = opts.fmt || f2;
    const vals = rows.map((d) => d.value);
    const lo = Math.min(0, d3.min(vals)), hi = Math.max(0, d3.max(vals));
    const valPad = 64;
    const negPad = lo < 0 ? valPad : 0;
    const x = d3.scaleLinear().domain([lo, hi]).range([left + negPad, W - valPad]).nice();
    labels.attr('x', left - 8).attr('text-anchor', 'end')
      .attr('y', (d, i) => top + i * (barH + gap) + barH / 2).attr('dy', '0.35em');
    svg.append('line').attr('x1', x(0)).attr('x2', x(0)).attr('y1', 0).attr('y2', H)
      .style('stroke', 'var(--chart-axis)');
    const g = svg.append('g').selectAll('g').data(rows).join('g');
    g.append('rect').attr('x', (d) => Math.min(x(0), x(d.value))).attr('width', (d) => Math.max(1, Math.abs(x(d.value) - x(0))))
      .attr('y', (d, i) => top + i * (barH + gap)).attr('height', barH).attr('rx', 2)
      .style('fill', (d) => (opts.color ? opts.color(d) : dash.colors[0]));
    g.append('text').attr('y', (d, i) => top + i * (barH + gap) + barH / 2).attr('dy', '0.35em')
      .attr('x', (d) => (d.value >= 0 ? x(d.value) + 4 : x(d.value) - 4))
      .attr('text-anchor', (d) => (d.value >= 0 ? 'start' : 'end'))
      .text((d) => fmt(d.value));
    const tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true; el.append(tip);
    g.style('cursor', 'default')
      .on('pointerenter pointermove', function (ev, d) {
        tip.hidden = false;
        tip.textContent = (opts.tip ? opts.tip(d) : `${d.label}: ${fmt(d.value)}`);
        const r = el.getBoundingClientRect();
        let tx = ev.clientX - r.left + 12, ty = ev.clientY - r.top + 12;
        tx = Math.min(tx, Math.max(0, el.clientWidth - tip.offsetWidth));
        tip.style.left = tx + 'px'; tip.style.top = ty + 'px';
      })
      .on('pointerleave', () => { tip.hidden = true; });
  }
  return { num, f2, f1, fint, status, hbar };
})();
window.etfGroup = 'All-in-one portfolios';
window.etfSort = { key: 'aum_cad_bn', dir: -1 };

const NEG = 'var(--bad)';

dash.calc('groups', {
  inputs: ['etfs'],
  fn: (etfs) => {
    const num = (v) => (v == null || v === '' ? null : +v);
    const order = [];
    const by = new Map();
    for (const r of etfs) {
      if (!by.has(r.group)) { by.set(r.group, []); order.push(r.group); }
      by.get(r.group).push(r);
    }
    const avg = (rows, k) => {
      const v = rows.map((r) => num(r[k])).filter((x) => x != null);
      return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100 : null;
    };
    const pick = (rows, k, dir) => {
      const v = rows.filter((r) => num(r[k]) != null);
      if (!v.length) return null;
      return v.reduce((a, b) => (dir * num(b[k]) > dir * num(a[k]) ? b : a)).ticker;
    };
    return order.map((g) => {
      const rows = by.get(g);
      return {
        group: g, funds: rows.length,
        avg_mer_pct: avg(rows, 'mer_pct'), avg_yield_pct: avg(rows, 'yield_pct'), avg_return_1y_pct: avg(rows, 'return_1y_pct'),
        cheapest: pick(rows, 'mer_pct', -1), top_yield: pick(rows, 'yield_pct', 1), best_1y: pick(rows, 'return_1y_pct', 1),
      };
    });
  },
});

dash.calc('flows_leaders', {
  inputs: ['flows'],
  fn: (flows) => {
    const top = (kind) => {
      const v = flows.filter((r) => r.kind === kind);
      return v.length ? v.reduce((a, b) => (+b.flow_cad_bn > +a.flow_cad_bn ? b : a)).label : null;
    };
    return [{ top_category: top('category'), top_etf: top('top_etf') }];
  },
});

dash.calc('top_picks', {
  inputs: ['etfs', 'flows'],
  fn: (etfs, flows) => {
    const num = (v) => (v == null || v === '' ? null : +v);
    const DIV = { 'All-in-one portfolios': 1, 'International & emerging': 0.8, 'US equity': 0.75, 'Canadian equity': 0.7, 'Bonds': 0.6, 'Canadian dividend & low volatility': 0.5, 'Cash & money market': 0.4, 'Covered call & high income': 0.3, 'Sector': 0.1 };
    const inflow = new Map(flows.filter((r) => r.kind === 'top_etf').map((r) => [r.label, num(r.flow_cad_bn)]));
    const maxIn = Math.max(0, ...inflow.values());
    const rows = etfs.filter((r) => num(r.mer_pct) != null && num(r.return_1y_pct) != null);
    if (rows.length < 2) return [];
    const pct = (k, lowBetter) => {
      const vals = rows.map((r) => num(r[k]));
      return (v) => { const p = vals.filter((x) => x < v).length / (vals.length - 1); return lowBetter ? 1 - p : p; };
    };
    const pm = pct('mer_pct', true), pr = pct('return_1y_pct', false);
    const grade = (s) => (s >= 85 ? 'A+' : s >= 78 ? 'A' : s >= 72 ? 'A-' : s >= 66 ? 'B+' : s >= 60 ? 'B' : s >= 54 ? 'B-' : s >= 48 ? 'C+' : 'C');
    const scored = rows.map((r) => {
      const flow = inflow.has(r.ticker) && maxIn > 0 ? inflow.get(r.ticker) / maxIn : 0;
      const score = Math.round((0.3 * pm(num(r.mer_pct)) + 0.3 * pr(num(r.return_1y_pct)) + 0.25 * (DIV[r.group] ?? 0.5) + 0.15 * flow) * 100);
      return { ticker: r.ticker, name: r.name, group: r.group, score, grade: grade(score), mer_pct: num(r.mer_pct), return_1y_pct: num(r.return_1y_pct), inflow_cad_bn: inflow.get(r.ticker) ?? null, as_of: r.as_of };
    }).sort((a, b) => b.score - a.score || a.mer_pct - b.mer_pct);
    const seen = new Set();
    const picks = [];
    for (const r of scored) {
      if (seen.has(r.group)) continue;
      seen.add(r.group);
      picks.push({ pick: picks.length + 1, ...r });
      if (picks.length === 3) break;
    }
    return picks;
  },
});

dash.calc('fund_costs', {
  inputs: ['fund_compare'],
  fn: (funds) => funds.map((r) => ({ fund: r.fund, annual_fee_per_10k: Math.round(+r.mer_pct * 100), annual_fee_per_100k: Math.round(+r.mer_pct * 1000) })),
});

dash.calc('ranks', {
  inputs: ['etfs'],
  fn: (etfs) => {
    const num = (v) => (v == null || v === '' ? null : +v);
    const rows = etfs.filter((r) => num(r.return_1y_pct) != null)
      .sort((a, b) => num(b.return_1y_pct) - num(a.return_1y_pct));
    const seen = new Map();
    return rows.map((r, i) => {
      const gr = (seen.get(r.group) || 0) + 1;
      seen.set(r.group, gr);
      return { rank: i + 1, ticker: r.ticker, name: r.name, group: r.group, return_1y_pct: num(r.return_1y_pct), group_rank: gr, mer_pct: num(r.mer_pct), as_of: r.as_of };
    });
  },
});

(function () {
  const E = window.ETF;
  const errRow = (tb, n, what) => { const tr = tb.insertRow(); const td = tr.insertCell(); td.colSpan = n; td.className = 'err'; td.textContent = `This ${what} could not load.`; };
  const fill = (tb, cells) => {
    const tr = tb.insertRow();
    cells.forEach(([v, cls]) => { const td = tr.insertCell(); td.textContent = v == null ? '—' : String(v); if (cls) td.className = cls; });
  };

  const summaryVal = (el, metric, fmt) => {
    const st = E.status(el, 'summary');
    if (st !== 'ok') { el.textContent = '—'; return; }
    const row = dash.data('summary').data.find((r) => r.metric === metric);
    el.textContent = row ? fmt(E.num(row.value)) : '—';
  };
  dash.draw('lede-nov', (el) => summaryVal(el, 'nov_flows', E.f1));
  dash.draw('lede-ytd', (el) => summaryVal(el, 'ytd_flows', E.f1));
  dash.draw('k-nov', (el) => summaryVal(el, 'nov_flows', E.f1));
  dash.draw('k-ytd', (el) => summaryVal(el, 'ytd_flows', E.f1));
  dash.draw('k-funds', (el) => summaryVal(el, 'funds', E.fint));
  dash.draw('k-prov', (el) => summaryVal(el, 'providers', E.fint));
  dash.draw('k-new', (el) => summaryVal(el, 'new_etfs', E.fint));

  const leader = (el, field) => {
    const st = E.status(el, 'flows');
    const c = dash.data('flows_leaders');
    if (st !== 'ok' || c.status !== 'ok' || !c.data || !c.data[0]) { el.textContent = '—'; return; }
    el.textContent = c.data[0][field] || '—';
  };
  dash.draw('lede-cat', (el) => leader(el, 'top_category'));
  dash.draw('lede-etf', (el) => leader(el, 'top_etf'));

  dash.draw('c-flowcat', (el) => {
    const d = dash.data('flows');
    const rows = d.status === 'ok' ? d.data.filter((r) => r.kind === 'category').map((r) => ({ label: r.label, value: E.num(r.flow_cad_bn) })) : [];
    E.hbar(el, rows, { status: d.status, fmt: E.f1, aria: 'Bar chart of net ETF flows by asset class in billions of Canadian dollars',
      color: (r) => (r.value < 0 ? NEG : dash.colors[0]), tip: (r) => `${r.label}: C$${E.f1(r.value)}B` });
  });
  dash.draw('c-flowtop', (el) => {
    const d = dash.data('flows');
    const rows = d.status === 'ok' ? d.data.filter((r) => r.kind === 'top_etf').map((r) => ({ label: r.label, value: E.num(r.flow_cad_bn) })) : [];
    E.hbar(el, rows, { status: d.status, aria: 'Bar chart of the ETFs with the largest inflows last month', tip: (r) => `${r.label}: C$${E.f2(r.value)}B` });
  });
  dash.draw('c-moves', (el) => {
    const d = dash.data('moves');
    const rows = d.status === 'ok' ? d.data.map((r) => ({ label: `${r.sector} (${r.ticker})`, value: E.num(r.nov_nav_change_pct) })) : [];
    E.hbar(el, rows, { status: d.status, aria: 'Bar chart of monthly NAV change for sector ETFs', fmt: (v) => (v > 0 ? '+' : '') + E.f2(v) + '%',
      color: (r) => (r.value < 0 ? NEG : dash.colors[0]) });
  });

  dash.draw('t-groups', (tb) => {
    const c = dash.data('groups');
    tb.replaceChildren();
    if (c.status === 'error') return errRow(tb, 8, 'table');
    if (c.status !== 'ok' || !c.data) return;
    const fmt = (v) => (v == null ? '—' : E.f2(v));
    for (const r of c.data) {
      fill(tb, [[r.group, ''], [r.funds, 'num'], [fmt(r.avg_mer_pct), 'num'], [fmt(r.avg_yield_pct), 'num'], [fmt(r.avg_return_1y_pct), 'num'], [r.cheapest || '—', ''], [r.top_yield || '—', ''], [r.best_1y || '—', '']]);
    }
  });

  const groupLeader = (el, field) => {
    const c = dash.data('groups');
    const g = window.etfGroup;
    if (c.status !== 'ok' || !c.data || !g) { el.textContent = '—'; return; }
    const row = c.data.find((r) => r.group === g);
    el.textContent = row && row[field] ? row[field] : '—';
  };
  dash.draw('g-cheap', (el) => groupLeader(el, 'cheapest'));
  dash.draw('g-yield', (el) => groupLeader(el, 'top_yield'));
  dash.draw('g-best', (el) => groupLeader(el, 'best_1y'));

  const groupRows = () => {
    const d = dash.data('etfs');
    if (d.status !== 'ok') return [];
    return window.etfGroup ? d.data.filter((r) => r.group === window.etfGroup) : d.data.slice();
  };
  dash.draw('g-count', (el) => {
    const d = dash.data('etfs');
    el.textContent = d.status === 'ok' ? `${groupRows().length} funds` : '—';
  });
  dash.draw('c-group', (el) => {
    const d = dash.data('etfs');
    const rows = groupRows().filter((r) => E.num(r.return_1y_pct) != null)
      .map((r) => ({ label: r.ticker, value: E.num(r.return_1y_pct), name: r.name, as_of: r.as_of }))
      .sort((a, b) => b.value - a.value);
    E.hbar(el, rows, { status: d.status, aria: '1-year total return by fund for the selected group', fmt: (v) => E.f1(v) + '%',
      color: (r) => (r.value < 0 ? NEG : dash.colors[0]),
      tip: (r) => `${r.label} · ${r.name}: ${E.f2(r.value)}% (to ${r.as_of})` });
  });
  dash.draw('t-etfs', (tb) => {
    const d = dash.data('etfs');
    tb.replaceChildren();
    if (d.status === 'error') return errRow(tb, 10, 'table');
    if (d.status !== 'ok') return;
    const { key, dir } = window.etfSort;
    const numeric = ['mer_pct', 'aum_cad_bn', 'yield_pct', 'return_1y_pct', 'price_cad'];
    const rows = groupRows().sort((a, b) => {
      if (numeric.includes(key)) {
        const x = E.num(a[key]), y = E.num(b[key]);
        if (x == null) return 1; if (y == null) return -1;
        return dir * (x - y);
      }
      return dir * String(a[key]).localeCompare(String(b[key]));
    });
    const f = (v, p) => (E.num(v) == null ? '—' : d3.format(p)(E.num(v)));
    for (const r of rows) {
      fill(tb, [[r.ticker, ''], [r.name, 'wrap'], [r.group, ''], [r.provider, ''], [f(r.mer_pct, '.2f'), 'num'], [f(r.aum_cad_bn, '.2f'), 'num'],
        [f(r.yield_pct, '.2f'), 'num'], [f(r.return_1y_pct, '.2f'), 'num'], [f(r.price_cad, '.2f'), 'num'], [r.as_of, '']]);
    }
  });

  const pickRow = (el) => {
    const c = dash.data('top_picks');
    if (c.status !== 'ok' || !c.data) return null;
    return c.data.find((r) => String(r.pick) === el.getAttribute('data-pick')) || null;
  };
  dash.draw('pick-grade', (el) => { const r = pickRow(el); el.textContent = r ? r.grade : '—'; });
  dash.draw('pick-ticker', (el) => { const r = pickRow(el); el.textContent = r ? r.ticker : '—'; });
  dash.draw('pick-name', (el) => { const r = pickRow(el); el.textContent = r ? `${r.name} · ${r.group}` : '—'; });
  dash.draw('pick-why', (el) => {
    const r = pickRow(el);
    if (!r) { el.textContent = dash.data('top_picks').status === 'error' ? 'Could not load.' : '—'; return; }
    const parts = [`Score ${r.score}/100`, `MER ${d3.format('.2f')(r.mer_pct)}%`, `1-yr return ${d3.format('.1f')(r.return_1y_pct)}% (to ${r.as_of})`];
    if (r.inflow_cad_bn != null) parts.push(`C$${d3.format('.2f')(r.inflow_cad_bn)}B net inflow last month`);
    el.textContent = parts.join(' · ');
  });

  const colorOf = (fund, list) => dash.colors[Math.max(0, list.indexOf(fund)) % dash.colors.length];
  dash.draw('t-fund', (tb) => {
    const d = dash.data('fund_compare');
    const c = dash.data('fund_costs');
    tb.replaceChildren();
    if (d.status === 'error') return errRow(tb, 10, 'table');
    if (d.status !== 'ok') return;
    const fee = new Map((c.status === 'ok' && c.data ? c.data : []).map((r) => [r.fund, r]));
    const money = (fund, k) => (fee.has(fund) && fee.get(fund)[k] != null ? 'C$' + E.fint(fee.get(fund)[k]) : '—');
    const f = (v) => (E.num(v) == null ? '—' : E.f2(E.num(v)));
    for (const r of d.data) {
      fill(tb, [[r.fund, ''], [r.label, 'wrap'], [r.type, ''], [f(r.mer_pct), 'num'], [money(r.fund, 'annual_fee_per_10k'), 'num'], [money(r.fund, 'annual_fee_per_100k'), 'num'], [f(r.return_1y_pct), 'num'], [f(r.return_3y_pct), 'num'], [f(r.return_5y_pct), 'num'], [r.as_of, '']]);
    }
  });
  dash.draw('c-fund-ret', (el) => {
    const d = dash.data('fund_compare');
    const funds = d.status === 'ok' ? d.data.map((r) => r.fund) : [];
    const rows = [];
    if (d.status === 'ok') {
      for (const [k, p] of [['return_1y_pct', '1-yr'], ['return_3y_pct', '3-yr'], ['return_5y_pct', '5-yr']]) {
        for (const r of d.data) if (E.num(r[k]) != null) rows.push({ label: `${p} · ${r.fund}`, value: E.num(r[k]), fund: r.fund, as_of: r.as_of });
      }
    }
    E.hbar(el, rows, { status: d.status, aria: 'Bar chart of 1, 3 and 5-year annualized returns for SEI Growth 100, XEQT and VEQT', fmt: (v) => E.f1(v) + '%',
      color: (r) => colorOf(r.fund, funds), tip: (r) => `${r.label}: ${E.f2(r.value)}% (to ${r.as_of})` });
  });
  dash.draw('c-fund-fee', (el) => {
    const c = dash.data('fund_costs');
    const d = dash.data('fund_compare');
    const funds = d.status === 'ok' ? d.data.map((r) => r.fund) : [];
    const rows = [];
    if (c.status === 'ok' && c.data) {
      for (const [k, p] of [['annual_fee_per_10k', 'C$10k'], ['annual_fee_per_100k', 'C$100k']]) {
        for (const r of c.data) rows.push({ label: `${p} · ${r.fund}`, value: r[k], fund: r.fund });
      }
    }
    E.hbar(el, rows, { status: c.status, aria: 'Bar chart of the yearly fee on C$10,000 and C$100,000 holdings for each fund', fmt: (v) => 'C$' + E.fint(v),
      color: (r) => colorOf(r.fund, funds) });
  });
  dash.draw('c-fund-mix', (el) => {
    const d = dash.data('sei_allocation');
    const rows = d.status === 'ok' ? d.data.map((r) => ({ label: r.asset, value: E.num(r.weight_pct) })) : [];
    E.hbar(el, rows, { status: d.status, aria: 'Bar chart of SEI Growth 100 asset allocation', fmt: (v) => E.f1(v) + '%' });
  });

  const OLD_BEFORE = '2026-11-01';
  dash.draw('t-ranks', (tb) => {
    const c = dash.data('ranks');
    tb.replaceChildren();
    if (c.status === 'error') return errRow(tb, 8, 'table');
    if (c.status !== 'ok' || !c.data) return;
    const f = (v) => (v == null ? '—' : d3.format('.2f')(v));
    for (const r of c.data) {
      fill(tb, [[r.rank, 'num'], [r.ticker, ''], [r.name, 'wrap'], [r.group, ''], [f(r.return_1y_pct), 'num'], [r.group_rank, 'num'], [f(r.mer_pct), 'num'], [r.as_of, r.as_of < OLD_BEFORE ? 'muted' : '']]);
    }
  });
  dash.draw('r-top', (el) => {
    const c = dash.data('ranks');
    el.textContent = c.status === 'ok' && c.data && c.data[0] ? `${c.data[0].ticker} (${c.data[0].name})` : '—';
  });
  dash.draw('r-bottom', (el) => {
    const c = dash.data('ranks');
    if (c.status !== 'ok' || !c.data || !c.data.length) { el.textContent = '—'; return; }
    const last = c.data[c.data.length - 1];
    el.textContent = `${last.ticker} (${last.name})`;
  });
})();

document.addEventListener('DOMContentLoaded', function () {
  const sel = document.querySelector('#group-select');
  const apply = () => {
    const g = sel ? sel.value : window.etfGroup;
    window.etfGroup = g;
    document.querySelectorAll('.analysis[data-group]').forEach((el) => { el.hidden = el.getAttribute('data-group') !== g; });
    document.querySelectorAll('#g-summary').forEach((el) => { el.hidden = !g; });
    ['g-cheap', 'g-yield', 'g-best', 'g-count', 'c-group', 't-etfs'].forEach((n) => dash.draw(n));
  };
  if (sel) { sel.value = window.etfGroup; sel.addEventListener('change', apply); }
  document.querySelectorAll('th.sortable').forEach((th) => {
    th.setAttribute('tabindex', '0');
    const go = () => {
      const k = th.getAttribute('data-sort');
      const s = window.etfSort;
      window.etfSort = { key: k, dir: s.key === k ? -s.dir : (['ticker', 'name', 'group', 'provider', 'as_of'].includes(k) ? 1 : -1) };
      dash.draw('t-etfs');
    };
    th.addEventListener('click', go);
    th.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  });
});

// Month-to-date section (data/mtd.csv, refreshed daily at 5 PM Pacific).
(function () {
  const E = window.ETF;
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const pct = (v) => (v > 0 ? '+' : '') + E.f2(v) + '%';
  const day = (iso) => { const [, m, d] = iso.split('-').map(Number); return `${MONTHS[m - 1].slice(0, 3)} ${d}`; };
  const color = (r) => (r.value < 0 ? NEG : 'var(--ok)');
  const STALE_DAYS = 3;

  function rows() {
    const d = dash.data('mtd');
    if (d.status !== 'ok') return { status: d.status, list: [] };
    const list = d.data.filter((r) => r.mtd_pct !== '' && r.latest_date).map((r) => ({
      ticker: r.ticker, name: r.name, group: r.group, base: r.base_date, latest: r.latest_date, value: +r.mtd_pct,
    }));
    const newest = list.reduce((a, r) => (r.latest > a ? r.latest : a), '');
    const nt = Date.parse(newest);
    list.forEach((r) => { r.stale = (nt - Date.parse(r.latest)) / 864e5 > STALE_DAYS; });
    return { status: 'ok', list, newest };
  }
  const txt = (el, f) => { const r = rows(); E.status(el, 'mtd'); el.textContent = r.status === 'ok' && r.list.length ? f(r) : '—'; };
  const tip = (r) => `${r.ticker} – ${r.name}: ${pct(r.value)} (${day(r.base)} to ${day(r.latest)})`;
  const sorted = (r) => r.list.slice().sort((a, b) => b.value - a.value);

  dash.draw('mtd-month', (el) => txt(el, (r) => MONTHS[+r.newest.slice(5, 7) - 1]));
  dash.draw('mtd-range', (el) => txt(el, (r) => {
    const fresh = r.list.filter((x) => x.latest === r.newest).length;
    return `Closing price change from ${day(r.list[0].base)} to the latest close: ${fresh} of ${r.list.length} funds are priced through ${day(r.newest)}; the rest through an earlier day this month (see each fund's date). Price only, distributions not included.`;
  }));
  dash.draw('mtd-median', (el) => txt(el, (r) => pct(d3.median(r.list, (x) => x.value))));
  dash.draw('mtd-updown', (el) => txt(el, (r) => `${r.list.filter((x) => x.value > 0).length} up, ${r.list.filter((x) => x.value < 0).length} down of ${r.list.length}`));
  dash.draw('mtd-best', (el) => txt(el, (r) => pct(sorted(r)[0].value)));
  dash.draw('mtd-best-name', (el) => txt(el, (r) => { const x = sorted(r)[0]; return `${x.ticker}, through ${day(x.latest)}`; }));
  dash.draw('mtd-worst', (el) => txt(el, (r) => pct(sorted(r).at(-1).value)));
  dash.draw('mtd-worst-name', (el) => txt(el, (r) => { const x = sorted(r).at(-1); return `${x.ticker}, through ${day(x.latest)}`; }));

  dash.draw('c-mtd-groups', (el) => {
    const r = rows();
    const g = d3.rollups(r.list, (v) => d3.mean(v, (x) => x.value), (x) => x.group)
      .map(([label, value]) => ({ label, value: Math.round(value * 100) / 100 })).sort((a, b) => b.value - a.value);
    E.hbar(el, g, { status: r.status, fmt: pct, color, aria: 'Bar chart of average month-to-date price change by ETF group',
      tip: (x) => `${x.label}: ${pct(x.value)} average` });
  });
  const list = (el, pick) => {
    const r = rows();
    const v = pick(sorted(r)).map((x) => ({ ...x, label: x.ticker }));
    E.hbar(el, v, { status: r.status, fmt: pct, color, tip, aria: 'Bar chart of month-to-date price change by ETF' });
    // Fade funds whose latest close is older than the rest.
    d3.select(el).selectAll('svg > g:last-of-type > g').style('opacity', (x) => (x && x.stale ? 0.45 : 1));
  };
  dash.draw('c-mtd-top', (el) => list(el, (s) => s.slice(0, 5)));
  dash.draw('c-mtd-bottom', (el) => list(el, (s) => s.slice(-5).reverse()));
  dash.draw('c-mtd-all', (el) => {
    list(el, (s) => s);
  });
  // The full chart is drawn while its <details> is closed (zero width); redraw when it opens.
  document.addEventListener('toggle', (ev) => {
    if (ev.target.querySelector && ev.target.querySelector('[data-draw="c-mtd-all"]') && ev.target.open) dash.draw('c-mtd-all');
  }, true);
})();
