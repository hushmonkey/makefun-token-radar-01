(() => {
  const R = window.__RADAR_DATA__;
  if (!R) return;

  const S = {
    view: 'board', // 'board' | 'detail' | 'ledger' | 'comps'
    verdict: 'ALL', // 'ALL' | 'FARM' | 'MARGINAL' | 'SKIP'
    lane: 'ALL',
    cat: 'ALL',
    chain: 'ALL',
    q: '',
    sortBy: 'rank',
    sortDir: 1,
    posUsd: R.farm_defaults.position_usd,
    dropShare: R.farm_defaults.drop_share,
    horizonWk: R.farm_defaults.horizon_weeks,
    wageHr: R.farm_defaults.wage_usd_hr,
    selectedSlug: R.rows[0]?.slug || '',
    ledgerFilter: 'ALL',
  };

  const CHAIN_COSTS = {
    Solana: { gas: 0.02, bridge: 0.5 }, Polygon: { gas: 0.04, bridge: 1.5 },
    Base: { gas: 0.05, bridge: 1.5 }, Arbitrum: { gas: 0.08, bridge: 1.5 },
    Optimism: { gas: 0.06, bridge: 1.5 }, Binance: { gas: 0.08, bridge: 1.5 },
    Monad: { gas: 0.05, bridge: 2.0 }, 'Hyperliquid L1': { gas: 0.05, bridge: 2.0 },
    Sonic: { gas: 0.04, bridge: 1.5 }, Unichain: { gas: 0.05, bridge: 1.5 },
    Avalanche: { gas: 0.12, bridge: 2.0 }, Ink: { gas: 0.05, bridge: 1.5 },
    Mantle: { gas: 0.06, bridge: 1.5 }, Berachain: { gas: 0.10, bridge: 2.0 },
    Tron: { gas: 0.45, bridge: 2.0 }, Sui: { gas: 0.03, bridge: 1.0 },
    Bitcoin: { gas: 1.80, bridge: 4.5 }, BSquared: { gas: 0.25, bridge: 3.0 },
    CORE: { gas: 0.15, bridge: 2.5 }, Ethereum: { gas: 3.20, bridge: 12.0 },
  };

  const fmtUsd = (n) => {
    const a = Math.abs(n), s = n < 0 ? '-' : '';
    if (a >= 1e9) return s + '$' + (a / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return s + '$' + (a / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return s + '$' + (a / 1e3).toFixed(1) + 'K';
    return s + '$' + Math.round(a);
  };
  const fmtInt = (n) => '$' + Math.round(n).toLocaleString('en-US');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function fnv1aHex(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  }

  function huberRefitInPage(comps) {
    const xs = comps.map((c) => Math.log10(c.tvl_usd));
    const ys = comps.map((c) => Math.log10(c.mcap_usd));
    let w = xs.map(() => 1), a = 0, b = 0;
    const med = (arr) => { const s = [...arr].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
    for (let it = 0; it < 30; it++) {
      let sw = 0, sx = 0, sy = 0;
      for (let i = 0; i < xs.length; i++) { sw += w[i]; sx += w[i] * xs[i]; sy += w[i] * ys[i]; }
      const mx = sx / sw, my = sy / sw;
      let sxx = 0, sxy = 0;
      for (let i = 0; i < xs.length; i++) { sxx += w[i] * (xs[i] - mx) ** 2; sxy += w[i] * (xs[i] - mx) * (ys[i] - my); }
      b = sxy / sxx; a = my - b * mx;
      const res = xs.map((x, i) => ys[i] - (a + b * x));
      const sc = Math.max(0.15, med(res.map(Math.abs)) / 0.6745);
      w = res.map((r) => (Math.abs(r) <= 1.345 * sc ? 1 : (1.345 * sc) / Math.abs(r)));
    }
    return { alpha: a, beta: b };
  }

  function verifyIntegrity() {
    const boardRows = R.rows.map((r) => ({ slug: r.slug, name: r.name, rank: r.rank, implied_value_usd: r.implied_value_usd, farm_steps: r.farm_steps }));
    const checksum = fnv1aHex(JSON.stringify({ rows: boardRows }));
    let nonRising = true;
    for (let i = 1; i < R.rows.length; i++) {
      if (R.rows[i].rank !== i + 1 || R.rows[i].implied_value_usd > R.rows[i - 1].implied_value_usd) nonRising = false;
    }
    const refit = huberRefitInPage(R.value_model.comps_sample);
    const refitOk = Math.abs(refit.alpha - R.value_model.alpha) < 0.002 && Math.abs(refit.beta - R.value_model.beta) < 0.002;
    let formulaMatches = 0;
    const w = R.odds_model.weights;
    for (const r of R.rows) {
      const catV = R.value_model.keep_cat_value ? (R.value_model.cat_deltas[r.category] || 0) : 0;
      const ifL = Math.min(R.value_model.launch_cap_usd, Math.pow(10, R.value_model.alpha + R.value_model.beta * Math.log10(r.tvl_usd) + catV));
      const impCheck = Math.round(ifL * r.odds);
      if (Math.abs(impCheck - r.implied_value_usd) <= Math.max(5000, r.implied_value_usd * 0.003)) formulaMatches++;
    }
    const placebosOut = R.value_model.terms.filter((t) => t.status === 'rejected').length === 2 &&
      R.odds_model.terms.filter((t) => t.status === 'rejected').length === 2;
    const sumImplied = R.rows.reduce((s, r) => s + r.implied_value_usd, 0);
    return {
      checksumMatch: checksum === R.board_checksum,
      checksum,
      nonRising,
      wlOk: R.watchlist_count === 40,
      ledgerOk: R.ledger.length === R.total_protocols && R.ranked_count + R.live_count + R.aside_count === R.total_protocols,
      refitOk,
      refit,
      formulaMatches,
      totalOk: sumImplied === R.total_implied_usd,
      placebosOut,
    };
  }

  function simFarm(row, pos = S.posUsd, drop = S.dropShare, hor = S.horizonWk, wage = S.wageHr) {
    if (pos === R.farm_defaults.position_usd && Math.abs(drop - R.farm_defaults.drop_share) < 1e-4 && hor === R.farm_defaults.horizon_weeks && wage === R.farm_defaults.wage_usd_hr) {
      return row.farm;
    }
    const ch = row.farm.cheapest_chain;
    const cfg = CHAIN_COSTS[ch] || { gas: row.farm.gas_per_tx_usd, bridge: row.farm.bridge_setup_usd };
    const tx = 2 + hor * 2 + 2;
    const gasTot = tx * cfg.gas + cfg.bridge;
    const bps = (row.category === 'Dexs' || row.category === 'Derivatives' || row.category === 'Prediction Market') ? 12 : 4;
    const slip = (pos * bps) / 10000;
    const fees = gasTot + slip;
    const carry = pos * 0.05 * (hor / 52);
    const effTvl = Math.max(row.tvl_usd * 0.75, 5000000);
    const expDrop = row.implied_value_usd * drop * (pos / effTvl);
    const net = expDrop - fees - carry;
    const hrs = 0.75 + hor * 0.25 + 0.35;
    const nph = net / hrs;
    const be = (fees + carry) / (row.implied_value_usd * (pos / effTvl)) * 100;
    return {
      cheapest_chain: ch, gas_per_tx_usd: cfg.gas, bridge_setup_usd: cfg.bridge, tx_count: tx,
      gas_total_usd: gasTot, slippage_usd: slip, total_fees_usd: fees, carry_cost_usd: carry,
      expected_drop_usd: expDrop, net_after_carry_usd: net, hours_total: Number(hrs.toFixed(1)),
      net_per_hour_usd: nph, breakeven_drop_pct: Number(be.toFixed(1)),
      verdict: net > 0 && nph >= wage ? 'FARM' : net > 0 ? 'MARGINAL' : 'SKIP',
    };
  }

  function sizeCurveSvg(highlightRow) {
    const W = 310, H = 92, pL = 28, pR = 8, pT = 8, pB = 18;
    const xMin = 6.6, xMax = 9.7, yMin = 5.8, yMax = 8.6;
    const sx = (x) => pL + ((x - xMin) / (xMax - xMin)) * (W - pL - pR);
    const sy = (y) => H - pB - ((y - yMin) / (yMax - yMin)) * (H - pT - pB);
    const vm = R.value_model;
    const yAt = (lx) => vm.alpha + vm.beta * lx;
    const bandPts = `${sx(xMin).toFixed(1)},${sy(yAt(xMin) + vm.p75_q).toFixed(1)} ${sx(xMax).toFixed(1)},${sy(yAt(xMax) + vm.p75_q).toFixed(1)} ${sx(xMax).toFixed(1)},${sy(yAt(xMax) + vm.p25_q).toFixed(1)} ${sx(xMin).toFixed(1)},${sy(yAt(xMin) + vm.p25_q).toFixed(1)}`;
    const dots = vm.comps_sample.map((c) => {
      const cx = sx(Math.log10(c.tvl_usd)), cy = sy(Math.log10(c.mcap_usd));
      return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="2" fill="#475569" opacity="0.65"/>`;
    }).join('');
    let hiDot = '';
    if (highlightRow) {
      const hx = sx(Math.min(xMax, Math.log10(highlightRow.tvl_usd)));
      const hy = sy(Math.log10(highlightRow.if_launches_usd));
      hiDot = `<circle cx="${hx.toFixed(1)}" cy="${hy.toFixed(1)}" r="4.2" fill="#e6a832" stroke="#0e1a2b" stroke-width="1.4"/>`;
    }
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" height="92" role="img" aria-label="Size curve">
      <polygon points="${bandPts}" fill="#fef3c7" opacity="0.85"/>
      <line x1="${sx(xMin)}" y1="${sy(yAt(xMin))}" x2="${sx(xMax)}" y2="${sy(yAt(xMax))}" stroke="#0e1a2b" stroke-width="1.6"/>
      ${dots}${hiDot}
      <text x="${pL}" y="${H - 4}" font-size="8" fill="#5a6575">$5M TVL</text>
      <text x="${W - 44}" y="${H - 4}" font-size="8" fill="#5a6575">$3B+ TVL</text>
      <text x="2" y="13" font-size="8" fill="#5a6575">$300M</text>
      <text x="2" y="${H - pB}" font-size="8" fill="#5a6575">$1M</text>
    </svg>`;
  }

  function oddsCurveSvg(highlightRow) {
    const W = 310, H = 88, pL = 28, pR = 10, pT = 8, pB = 18;
    const sx = (a) => pL + (a / 5.5) * (W - pL - pR);
    const sy = (p) => H - pB - p * (H - pT - pB);
    const pts = R.odds_model.curve_points.map((pt) => `${sx(pt.age).toFixed(1)},${sy(pt.prob).toFixed(1)}`).join(' ');
    let ring = '';
    if (highlightRow) {
      const ax = Math.min(5.5, highlightRow.age_years ?? R.odds_model.median_age_years);
      ring = `<circle cx="${sx(ax).toFixed(1)}" cy="${sy(highlightRow.odds).toFixed(1)}" r="4" fill="#e6a832" stroke="#0e1a2b" stroke-width="1.4"/>`;
    }
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" height="88" role="img" aria-label="Launch odds curve">
      <line x1="${pL}" y1="${sy(0.5)}" x2="${W - pR}" y2="${sy(0.5)}" stroke="#cbd5e1" stroke-dasharray="3 2"/>
      <polyline fill="none" stroke="#166534" stroke-width="2" points="${pts}"/>
      ${ring}
      <text x="${pL}" y="${H - 4}" font-size="8" fill="#5a6575">0y</text>
      <text x="${sx(2.7)}" y="${H - 4}" font-size="8" fill="#5a6575">2.7y</text>
      <text x="${W - 22}" y="${H - 4}" font-size="8" fill="#5a6575">5.5y</text>
      <text x="2" y="13" font-size="8" fill="#5a6575">100%</text>
      <text x="4" y="${H - pB}" font-size="8" fill="#5a6575">0%</text>
    </svg>`;
  }

  function renderTopBar(vCheck) {
    return `<header class="topbar">
      <div class="brand">
        <svg width="26" height="26" viewBox="0 0 28 28" aria-hidden="true">
          <circle cx="14" cy="14" r="12" fill="none" stroke="#e6a832" stroke-width="2"/>
          <circle cx="14" cy="14" r="7" fill="none" stroke="#94a3b8" stroke-width="1.2"/>
          <line x1="14" y1="14" x2="23" y2="7" stroke="#e6a832" stroke-width="2"/>
          <circle cx="14" cy="14" r="2.2" fill="#e6a832"/>
        </svg>
        <div>
          <div class="brand-title">TOKEN <span>RADAR</span></div>
          <div class="brand-sub">Pre-token launch valuation, calibrated odds &amp; carry-hurdled farm ledger</div>
        </div>
      </div>
      <div class="topbar-right">
        <div>snapshot ${esc(R.as_of)} &middot; DefiLlama frozen &middot; ${R.total_protocols} protocols &ge;$5M &middot; checksum ${esc(vCheck.checksum)}</div>
        <div class="nav-tabs">
          <button class="tab-btn ${S.view === 'board' ? 'active' : ''}" data-view="board">Board (${R.ranked_count})</button>
          <button class="tab-btn ${S.view === 'detail' ? 'active' : ''}" data-view="detail">Protocol Dossier</button>
          <button class="tab-btn ${S.view === 'ledger' ? 'active' : ''}" data-view="ledger">758 Ledger</button>
          <button class="tab-btn ${S.view === 'comps' ? 'active' : ''}" data-view="comps">Priced Comps (${R.value_model.all_nonprod_count})</button>
        </div>
      </div>
    </header>`;
  }

  function renderDrawer(row, compact) {
    if (!row) return '';
    const econ = simFarm(row);
    const pillCls = econ.verdict === 'FARM' ? 'p-farm' : econ.verdict === 'MARGINAL' ? 'p-marginal' : 'p-skip';
    const laneCls = row.lane === 'watchlist' ? 'p-wl' : row.lane === 'off_list' ? 'p-off' : 'p-early';
    const laneLbl = row.lane === 'watchlist' ? 'WATCHLIST' : row.lane === 'off_list' ? 'OFF-LIST' : 'EARLY';
    const vm = R.value_model;
    const catV = vm.keep_cat_value ? (vm.cat_deltas[row.category] || 0) : 0;
    const curveRaw = Math.pow(10, vm.alpha + vm.beta * Math.log10(row.tvl_usd));
    const sensPositions = [1000, 3000, 7500, 30000];
    const sensDrops = [0.03, 0.05, 0.075, 0.10, 0.15];

    return `<aside class="drawer">
      <div class="dr-title">
        <span>#${row.rank} ${esc(row.name)} <span class="pill ${laneCls}">${laneLbl}</span></span>
        <span>
          <span class="pill ${pillCls}">${econ.verdict}</span>
          ${compact ? `<button class="fbtn" id="open-detail-btn" style="margin-left:4px">Full Dossier &rarr;</button>` : `<button class="fbtn" id="back-board-btn" style="margin-left:4px">&larr; Back to Board</button>`}
        </span>
      </div>
      <div class="subline">
        rank #${row.rank} (90% bootstrap ${row.rank_low}&ndash;${row.rank_high}) &middot; ${esc(row.category)} &middot; ${esc(row.chains.join(', '))} &middot;
        TVL ${fmtUsd(row.tvl_usd)} &middot; 7d ${row.change_7d === null ? 'n/a' : (row.change_7d >= 0 ? '+' : '') + row.change_7d.toFixed(1) + '%'} &middot;
        ${row.age_years !== null ? `${row.age_years.toFixed(2)}y (${esc(row.listed_at)})` : 'age unknown (med imputed)'}
      </div>

      <div class="dr-sec">
        <div class="dr-hd">How Implied Value Is Built</div>
        <div class="kv"><span>size curve 10^(${vm.alpha.toFixed(3)} + ${vm.beta.toFixed(3)}&middot;${Math.log10(row.tvl_usd).toFixed(2)})</span><span>${fmtUsd(curveRaw)}</span></div>
        <div class="kv"><span>category residual (${esc(row.category)} ${catV >= 0 ? '+' : ''}${catV.toFixed(3)}) &amp; P85 cap ${fmtUsd(vm.launch_cap_usd)}</span><span>${fmtUsd(row.if_launches_usd)}</span></div>
        <div class="kv"><span>honesty band (LOO conformal P25&ndash;P75 / P10&ndash;P90)</span><span>${fmtUsd(row.p25_launch_usd)} &ndash; ${fmtUsd(row.p75_launch_usd)}</span></div>
        ${row.odds_terms.map((t) => `<div class="kv"><span>odds: ${esc(t.label)} (${esc(t.raw)})</span><span>${t.contrib >= 0 ? '+' : ''}${t.contrib.toFixed(3)}</span></div>`).join('')}
        <div class="kv"><span><b>implied = ${fmtUsd(row.if_launches_usd)} &times; ${(row.odds * 100).toFixed(1)}% odds</b></span><span><b>${fmtUsd(row.implied_value_usd)} (${fmtUsd(row.p25_usd)}&ndash;${fmtUsd(row.p75_usd)})</b></span></div>
      </div>

      <div class="dr-sec">
        <div class="dr-hd">Farm Economics (${fmtInt(S.posUsd)} &middot; ${S.horizonWk}w &middot; ${esc(econ.cheapest_chain)})</div>
        <div class="kv"><span>expected drop (${(S.dropShare * 100).toFixed(1)}% pool, 75% active TVL)</span><span>${fmtUsd(econ.expected_drop_usd)}</span></div>
        <div class="kv"><span>gas (${econ.tx_count} tx @ $${econ.gas_per_tx_usd.toFixed(2)} + $${econ.bridge_setup_usd.toFixed(1)} bridge) + slippage</span><span>-$${econ.total_fees_usd.toFixed(2)}</span></div>
        <div class="kv"><span>5% APR T-bill deposit carry (${S.horizonWk}w)</span><span>-$${econ.carry_cost_usd.toFixed(2)}</span></div>
        <div class="kv"><span><b>net after carry / ${econ.hours_total}h worked</b></span><span class="${econ.net_per_hour_usd >= 0 ? 'pos' : 'neg'}"><b>${econ.net_after_carry_usd >= 0 ? '+' : ''}$${econ.net_after_carry_usd.toFixed(0)} (${econ.net_per_hour_usd >= 0 ? '+' : ''}$${econ.net_per_hour_usd.toFixed(1)}/h)</b></span></div>
        <div class="kv"><span>break-even drop share (exit if TVL drops &gt;30%)</span><span>${econ.breakeven_drop_pct}%</span></div>
      </div>

      ${!compact ? `
      <div class="dr-sec">
        <div class="dr-hd">Nearest Priced Peers (Holdout Model Comps)</div>
        <table class="mini-tbl">
          <thead><tr><th>Protocol</th><th>Cat</th><th>TVL</th><th>Mcap</th><th>LOO Pred</th><th>Miss</th></tr></thead>
          <tbody>
            ${row.nearest_peers.map((p) => `<tr>
              <td>${esc(p.name)}</td><td>${esc(p.category)}</td><td>${fmtUsd(p.tvl_usd)}</td>
              <td>${fmtUsd(p.mcap_usd)}</td><td>${fmtUsd(p.loo_pred_usd)}</td>
              <td>x${p.miss_x.toFixed(2)} ${p.miss_dir}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
      <div class="dr-sec">
        <div class="dr-hd">Sensitivity Matrix (Net After Carry $, by Drop Share &amp; Position)</div>
        <table class="mini-tbl">
          <thead><tr><th>Drop \\ Pos</th>${sensPositions.map((p) => `<th>${fmtUsd(p)}</th>`).join('')}</tr></thead>
          <tbody>
            ${sensDrops.map((d) => `<tr>
              <td>${(d * 100).toFixed(1)}%</td>
              ${sensPositions.map((p) => {
                const e = simFarm(row, p, d, S.horizonWk, S.wageHr);
                return `<td class="${e.net_after_carry_usd >= 0 ? 'pos' : 'neg'}">${e.net_after_carry_usd >= 0 ? '+' : ''}$${Math.round(e.net_after_carry_usd)}</td>`;
              }).join('')}
            </tr>`).join('')}
          </tbody>
        </table>
      </div>` : ''}

      <div class="dr-sec">
        <div class="dr-hd">Concrete Farm Plan (${row.farm_steps.length} Steps)</div>
        <ol class="steps-ol">
          ${(compact && S.verdict === 'ALL' ? row.farm_steps.slice(0, 4) : row.farm_steps).map((st) => `<li>${esc(st)}</li>`).join('')}
        </ol>
      </div>
    </aside>`;
  }

  function getFilteredRows() {
    const q = S.q.trim().toLowerCase();
    const list = R.rows.filter((r) => {
      const econ = simFarm(r);
      if (S.verdict === 'FARM' && econ.verdict !== 'FARM') return false;
      if (S.verdict === 'MARGINAL' && econ.verdict !== 'MARGINAL') return false;
      if (S.verdict === 'SKIP' && econ.verdict !== 'SKIP') return false;
      if (S.lane !== 'ALL' && r.lane !== S.lane) return false;
      if (S.cat !== 'ALL' && r.category !== S.cat) return false;
      if (S.chain !== 'ALL' && !r.chains.includes(S.chain)) return false;
      if (q && !r.name.toLowerCase().includes(q) && !r.slug.toLowerCase().includes(q) && !r.category.toLowerCase().includes(q)) return false;
      return true;
    });
    list.sort((a, b) => {
      let va = a.rank, vb = b.rank;
      if (S.sortBy === 'tvl') { va = a.tvl_usd; vb = b.tvl_usd; }
      else if (S.sortBy === 'odds') { va = a.odds; vb = b.odds; }
      else if (S.sortBy === 'if') { va = a.if_launches_usd; vb = b.if_launches_usd; }
      else if (S.sortBy === 'implied') { va = a.implied_value_usd; vb = b.implied_value_usd; }
      else if (S.sortBy === 'neth') { va = simFarm(a).net_per_hour_usd; vb = simFarm(b).net_per_hour_usd; }
      return (va - vb) * S.sortDir;
    });
    return list;
  }

  function renderBoardView(vCheck) {
    const vm = R.value_model, om = R.odds_model;
    const filtered = getFilteredRows();
    const simCounts = { farm: 0, marg: 0, skip: 0 };
    for (const r of R.rows) {
      const v = simFarm(r).verdict;
      if (v === 'FARM') simCounts.farm++; else if (v === 'MARGINAL') simCounts.marg++; else simCounts.skip++;
    }
    const selRow = filtered.find((r) => r.slug === S.selectedSlug) || filtered[0] || R.rows[0];
    if (selRow) S.selectedSlug = selRow.slug;

    const cats = [...new Set(R.rows.map((r) => r.category))].sort();
    const chains = [...new Set(R.rows.flatMap((r) => r.chains))].sort();
    const maxImp = R.rows[0]?.implied_value_usd || 1;
    const rowLimit = S.verdict === 'ALL' && !S.q && S.cat === 'ALL' && S.chain === 'ALL' && S.lane === 'ALL' ? 14 : 60;

    return `
      <div class="formula-bar">
        <b>Implied value = launch valuation &times; token odds.</b>
        Launch curve fitted via Huber IRLS (&alpha;=${vm.alpha.toFixed(3)}, &beta;=${vm.beta.toFixed(3)}) on ${vm.clean_count} clean comps (P85 cap ${fmtUsd(vm.launch_cap_usd)});
        token odds fitted on ${om.peer_count} dated peers with peer-rate &amp; category-rate features. Every coefficient is fitted on this snapshot; no name is hardcoded.
      </div>

      <section class="kpi-grid">
        <div class="kpi"><div class="kpi-lbl">Walk-Fwd / LOO Miss</div><div class="kpi-val">&times;${vm.wf_miss_median.toFixed(2)}</div><div class="kpi-sub">LOO &times;${vm.loo_miss_median.toFixed(2)} &middot; flat &times;${vm.flat_loo_miss.toFixed(2)} &middot; all ${vm.all_nonprod_count}: &times;${vm.all_nonprod_miss.toFixed(2)}</div></div>
        <div class="kpi"><div class="kpi-lbl">Range Honesty</div><div class="kpi-val">${Math.round(vm.cov_loo_50 * 100)}% / ${Math.round(vm.cov_loo_80 * 100)}%</div><div class="kpi-sub">WF ${Math.round(vm.cov_wf_50 * 100)}% / ${Math.round(vm.cov_wf_80 * 100)}% inside P25-P75 / P10-P90</div></div>
        <div class="kpi"><div class="kpi-lbl">Token Odds &middot; In-Sample AUC</div><div class="kpi-val">${om.auc_in.toFixed(3)}</div><div class="kpi-sub">CV ${om.auc_cv10.toFixed(3)} &middot; WF Brier ${om.brier_wf.toFixed(3)} &middot; CV Brier ${om.brier_cv10.toFixed(3)}</div></div>
        <div class="kpi"><div class="kpi-lbl">Terms Survived</div><div class="kpi-val">${vm.terms.filter((t) => t.status === 'kept').length}/${vm.terms.length - 1} &middot; ${om.terms.filter((t) => t.status === 'kept').length}/${om.terms.length - 1}</div><div class="kpi-sub">value &middot; odds; placebos &amp; noise rejected</div></div>
        <div class="kpi"><div class="kpi-lbl">Worth Farming</div><div class="kpi-val">${simCounts.farm} of ${R.ranked_count}</div><div class="kpi-sub">clear $${S.wageHr}/h after 5% carry @ ${fmtUsd(S.posUsd)} / ${S.horizonWk}w</div></div>
        <div class="kpi"><div class="kpi-lbl">Watchlist Covered</div><div class="kpi-val">${R.watchlist_count} / 40</div><div class="kpi-sub">+${R.off_list_count} off-list &ge;$50M &amp; ${R.early_count} early &lt;$50M</div></div>
      </section>

      <section class="acct-grid">
        <div class="card">
          <div class="card-hd"><span>Protocol Accounting &middot; All ${R.total_protocols} Accounted For</span><span class="mono">${R.ranked_count} ranked + ${R.live_count} live + ${R.aside_count} aside</span></div>
          <div class="acct-bar">
            <div class="seg-wl" style="width:${(R.watchlist_count / 758 * 100).toFixed(1)}%"></div>
            <div class="seg-off" style="width:${(R.off_list_count / 758 * 100).toFixed(1)}%"></div>
            <div class="seg-early" style="width:${(R.early_count / 758 * 100).toFixed(1)}%"></div>
            <div class="seg-live" style="width:${(R.live_count / 758 * 100).toFixed(1)}%"></div>
            <div class="seg-aside" style="width:${(R.aside_count / 758 * 100).toFixed(1)}%"></div>
          </div>
          <div class="acct-chips">
            <div class="chip-row"><span><i class="dot" style="background:#15803d"></i>Watchlist</span><b class="mono">${R.watchlist_count}</b></div>
            <div class="chip-row"><span><i class="dot" style="background:#d97706"></i>Off-list &ge;$50M</span><b class="mono">${R.off_list_count}</b></div>
            <div class="chip-row"><span><i class="dot" style="background:#2563eb"></i>Early &lt;$50M</span><b class="mono">${R.early_count}</b></div>
            <div class="chip-row"><span><i class="dot" style="background:#64748b"></i>Priced comps</span><b class="mono">${R.live_priced_count}</b></div>
            <div class="chip-row"><span><i class="dot" style="background:#94a3b8"></i>Live unpriced</span><b class="mono">${R.live_unpriced_count}</b></div>
            <div class="chip-row"><span><i class="dot" style="background:#dc2626"></i>Aside (bridge/stake/CEX/ver)</span><b class="mono">${R.aside_count}</b></div>
          </div>
          <div class="subline" style="margin-top:3px">Off-list &ge;$50M: ${esc(R.off_list_names.slice(0, 6).join(', '))} &amp; ${R.off_list_count - 6} more.</div>
        </div>
        <div class="never-card">
          <div class="card-hd">Never Ranked &middot; ${R.aside_count} Set Aside</div>
          <div class="never-text">
            ${R.never_ranked_top.slice(0, 6).map((x) => `<b>${esc(x.name)}</b> (${fmtUsd(x.tvl_usd)})`).join(' &middot; ')}
            &amp; ${R.aside_count - 6} more (${R.aside_breakdown.bridge} bridge, ${R.aside_breakdown.staking} staking, ${R.aside_breakdown.exchange} CEX, ${R.aside_breakdown.versioned_wrapped} version/wrap).
          </div>
        </div>
      </section>

      <section class="verify-strip">
        <span class="vbadge ${vCheck.checksumMatch ? '' : 'fail'}">&check; checksum ${esc(vCheck.checksum)} = board.json</span>
        <span class="vbadge ${vCheck.nonRising ? '' : 'fail'}">&check; ranks 1-${R.ranked_count} non-rising</span>
        <span class="vbadge ${vCheck.wlOk ? '' : 'fail'}">&check; watchlist ${R.watchlist_count}/40</span>
        <span class="vbadge ${vCheck.ledgerOk ? '' : 'fail'}">&check; ${R.total_protocols}/${R.total_protocols} ledger</span>
        <span class="vbadge ${vCheck.refitOk ? '' : 'fail'}">&check; browser refit &alpha;=${vCheck.refit.alpha.toFixed(3)} &beta;=${vCheck.refit.beta.toFixed(3)}</span>
        <span class="vbadge">&check; ${vCheck.formulaMatches}/${R.ranked_count} re-derived</span>
        <span class="vbadge ${vCheck.totalOk ? '' : 'fail'}">&check; total ${fmtInt(R.total_implied_usd)}</span>
        <span class="vbadge ${vCheck.placebosOut ? '' : 'fail'}">&check; placebos rejected</span>
      </section>

      <section class="ev-grid">
        <div class="card">
          <div class="card-hd"><span>Value Model &middot; Terms in Order</span><span class="mono">${vm.clean_count} clean / ${vm.all_nonprod_count} all</span></div>
          <table class="mini-tbl">
            <thead><tr><th>Term</th><th>LOO</th><th>WF</th><th>All93</th><th>State</th></tr></thead>
            <tbody>
              ${vm.terms.map((t) => {
                const cls = t.status === 'kept' ? 'p-kept' : t.status === 'rejected' ? 'p-rej' : t.status === 'baseline' ? 'p-base' : 'p-out';
                return `<tr><td>${esc(t.term)}</td><td>&times;${t.loo_miss.toFixed(2)}</td><td>&times;${t.wf_miss.toFixed(2)}</td><td>&times;${t.all93_miss.toFixed(2)}</td><td><span class="pill ${cls}">${t.status}</span></td></tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
        <div class="card">
          <div class="card-hd"><span>Token Odds &middot; Terms in Order</span><span class="mono">${om.peer_count} dated peers</span></div>
          <table class="mini-tbl">
            <thead><tr><th>Term</th><th>Brier</th><th>AUC</th><th>10-F</th><th>WF</th><th>State</th></tr></thead>
            <tbody>
              ${om.terms.map((t) => {
                const cls = t.status === 'kept' ? 'p-kept' : t.status === 'rejected' ? 'p-rej' : t.status === 'baseline' ? 'p-base' : 'p-out';
                return `<tr><td>${esc(t.term)}</td><td>${t.in_brier.toFixed(3)}</td><td>${t.in_auc.toFixed(3)}</td><td>${t.cv10_brier.toFixed(3)}</td><td>${t.wf_brier.toFixed(3)}</td><td><span class="pill ${cls}">${t.status}</span></td></tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
        <div class="card">
          <div class="card-hd"><span>Range Honesty &amp; Size Curve</span><span class="mono">200 boot refits</span></div>
          <div class="svg-box">${sizeCurveSvg(selRow)}</div>
          <table class="mini-tbl" style="margin-top:3px">
            <thead><tr><th>Band</th><th>Target</th><th>LOO</th><th>Walk-Fwd</th></tr></thead>
            <tbody>
              <tr><td>P25&ndash;P75</td><td>50%</td><td>${Math.round(vm.cov_loo_50 * 100)}%</td><td>${Math.round(vm.cov_wf_50 * 100)}%</td></tr>
              <tr><td>P10&ndash;P90</td><td>80%</td><td>${Math.round(vm.cov_loo_80 * 100)}%</td><td>${Math.round(vm.cov_wf_80 * 100)}%</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      <div class="warn-strip">
        <span class="warn-tag">NEVER FARM</span>
        <span>${R.farm_defaults.worst_skip.map((w) => `<b>${esc(w.name)}</b> $${w.net_per_hour_usd.toFixed(1)}/h`).join(' &middot; ')} &mdash; ${simCounts.skip} of ${R.ranked_count} lose money after mainnet gas, carry &amp; TVL dilution.</span>
      </div>

      <section class="toolbar">
        <button class="fbtn ${S.verdict === 'ALL' ? 'active' : ''}" data-verdict="ALL">All ${R.ranked_count}</button>
        <button class="fbtn ${S.verdict === 'FARM' ? 'active' : ''}" data-verdict="FARM">FARM ${simCounts.farm}</button>
        <button class="fbtn ${S.verdict === 'MARGINAL' ? 'active' : ''}" data-verdict="MARGINAL">Marginal ${simCounts.marg}</button>
        <button class="fbtn ${S.verdict === 'SKIP' ? 'active' : ''}" data-verdict="SKIP">Skip ${simCounts.skip}</button>
        <input class="inp" id="search-inp" type="search" placeholder="Search name, slug, cat..." value="${esc(S.q)}">
        <select class="sel" id="lane-sel">
          <option value="ALL">All lanes</option>
          <option value="watchlist" ${S.lane === 'watchlist' ? 'selected' : ''}>Watchlist (${R.watchlist_count})</option>
          <option value="off_list" ${S.lane === 'off_list' ? 'selected' : ''}>Off-list (${R.off_list_count})</option>
          <option value="early" ${S.lane === 'early' ? 'selected' : ''}>Early (${R.early_count})</option>
        </select>
        <select class="sel" id="cat-sel"><option value="ALL">All categories</option>${cats.map((c) => `<option value="${esc(c)}" ${S.cat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
        <select class="sel" id="chain-sel"><option value="ALL">All chains</option>${chains.map((c) => `<option value="${esc(c)}" ${S.chain === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
        <span>Pos</span>
        <select class="sel" id="pos-sel">
          ${[3000, 7500, 15000, 30000].map((v) => `<option value="${v}" ${S.posUsd === v ? 'selected' : ''}>${fmtInt(v)}</option>`).join('')}
        </select>
        <span>Drop</span>
        <select class="sel" id="drop-sel">
          ${[0.05, 0.075, 0.10, 0.125].map((v) => `<option value="${v}" ${Math.abs(S.dropShare - v) < 1e-4 ? 'selected' : ''}>${(v * 100).toFixed(1)}%</option>`).join('')}
        </select>
        <button class="fbtn" id="csv-btn">CSV</button>
        <button class="fbtn" id="json-btn">JSON</button>
      </section>

      <section class="main-split">
        <div class="tbl-wrap">
          <div class="tbl-meta"><span>Showing ${Math.min(filtered.length, rowLimit)} of ${filtered.length} matching rows (${R.ranked_count} total)</span><span>Click row to inspect &middot; click headers to sort</span></div>
          <table class="board">
            <thead>
              <tr>
                <th data-sort="rank"># &middot; Boot</th>
                <th>Protocol</th>
                <th class="num" data-sort="tvl">TVL</th>
                <th class="num">7d</th>
                <th class="num">Age</th>
                <th class="num" data-sort="odds">Odds</th>
                <th class="num" data-sort="if">If Launch</th>
                <th class="num" data-sort="implied">Implied (P25-75)</th>
                <th class="num" data-sort="neth">Verdict &middot; $/h</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.slice(0, rowLimit).map((r) => {
                const econ = simFarm(r);
                const isSel = selRow && selRow.slug === r.slug;
                const lTag = r.lane === 'watchlist' ? '<span class="pill p-wl">WL</span>' : r.lane === 'off_list' ? '<span class="pill p-off">OFF</span>' : '<span class="pill p-early">EARLY</span>';
                const vCls = econ.verdict === 'FARM' ? 'p-farm' : econ.verdict === 'MARGINAL' ? 'p-marginal' : 'p-skip';
                const p25Pct = Math.min(95, (r.p25_usd / maxImp) * 100);
                const p75Pct = Math.min(100, (r.p75_usd / maxImp) * 100);
                const midPct = Math.min(98, (r.implied_value_usd / maxImp) * 100);
                return `<tr class="row-item ${isSel ? 'selected' : ''}" data-slug="${esc(r.slug)}">
                  <td class="mono"><b>${r.rank}</b><div class="subline">${r.rank_low}-${r.rank_high}</div></td>
                  <td><b>${esc(r.name)}</b> ${lTag}<div class="subline">${esc(r.category)} &middot; ${esc(r.farm.cheapest_chain)}</div></td>
                  <td class="num">${fmtUsd(r.tvl_usd)}</td>
                  <td class="num ${r.change_7d !== null && r.change_7d < 0 ? 'neg' : 'pos'}">${r.change_7d === null ? 'n/a' : (r.change_7d >= 0 ? '+' : '') + r.change_7d.toFixed(1) + '%'}</td>
                  <td class="num">${r.age_years === null ? 'med' : r.age_years.toFixed(1) + 'y'}</td>
                  <td class="num"><span class="bar-bg"><span class="bar-fill" style="width:${Math.round(r.odds * 100)}%;display:block"></span></span>${Math.round(r.odds * 100)}%</td>
                  <td class="num">${fmtUsd(r.if_launches_usd)}</td>
                  <td class="num"><b>${fmtUsd(r.implied_value_usd)}</b><span class="band-track"><span class="band-span" style="left:${p25Pct.toFixed(0)}%;width:${Math.max(4, p75Pct - p25Pct).toFixed(0)}%"></span><span class="band-dot" style="left:${midPct.toFixed(0)}%"></span></span></td>
                  <td class="num"><span class="pill ${vCls}">${econ.verdict}</span> <span class="${econ.net_per_hour_usd >= 0 ? 'pos' : 'neg'}">${econ.net_per_hour_usd >= 0 ? '+' : ''}$${econ.net_per_hour_usd.toFixed(1)}/h</span></td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
        ${renderDrawer(selRow, true)}
      </section>`;
  }

  function renderDetailView() {
    const row = R.rows.find((r) => r.slug === S.selectedSlug) || R.rows[0];
    return `<section class="detail-split">
      ${renderDrawer(row, false)}
      <div style="display:flex;flex-direction:column;gap:7px">
        <div class="card">
          <div class="card-hd"><span>Size Curve &amp; Clean Comps (${R.value_model.clean_count})</span><span class="mono">marker = ${esc(row.name)}</span></div>
          <div class="svg-box">${sizeCurveSvg(row)}</div>
        </div>
        <div class="card">
          <div class="card-hd"><span>Launch Odds Curve (Age Clock)</span><span class="mono">In-sample AUC ${R.odds_model.auc_in.toFixed(3)} &middot; CV AUC ${R.odds_model.auc_cv10.toFixed(3)} &middot; WF Brier ${R.odds_model.brier_wf.toFixed(3)}</span></div>
          <div class="svg-box">${oddsCurveSvg(row)}</div>
        </div>
        <div class="card">
          <div class="card-hd"><span>Out-of-Fold Odds Calibration (${R.odds_model.peer_count} Dated Peers)</span><span class="mono">10-fold CV</span></div>
          <table class="mini-tbl">
            <thead><tr><th>Bin</th><th>N</th><th>Pred</th><th>Realized</th><th>Gap</th></tr></thead>
            <tbody>
              ${R.odds_model.calibration.map((b) => `<tr><td>${esc(b.label)}</td><td>${b.n}</td><td>${Math.round(b.pred_mean * 100)}%</td><td>${Math.round(b.realized_rate * 100)}%</td><td>${b.gap_pp >= 0 ? '+' : ''}${b.gap_pp}pp</td></tr>`).join('')}
            </tbody>
          </table>
        </div>
        <div class="tbl-wrap">
          <div class="tbl-meta"><span>Board Context (Top 16)</span><span>Click to switch dossier</span></div>
          <table class="board">
            <thead><tr><th>#</th><th>Protocol</th><th class="num">TVL</th><th class="num">Odds</th><th class="num">Implied</th><th class="num">Verdict</th></tr></thead>
            <tbody>
              ${R.rows.slice(0, 16).map((r) => `<tr class="row-item ${r.slug === row.slug ? 'selected' : ''}" data-slug="${esc(r.slug)}">
                <td class="mono">${r.rank}</td><td><b>${esc(r.name)}</b></td><td class="num">${fmtUsd(r.tvl_usd)}</td>
                <td class="num">${Math.round(r.odds * 100)}%</td><td class="num"><b>${fmtUsd(r.implied_value_usd)}</b></td>
                <td class="num">${r.farm.verdict}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </section>`;
  }

  function renderLedgerView() {
    const items = R.ledger.filter((x) => {
      if (S.ledgerFilter === 'RANKED') return x.disposition.startsWith('ranked_');
      if (S.ledgerFilter === 'LIVE') return x.disposition.startsWith('live_');
      if (S.ledgerFilter === 'ASIDE') return x.disposition.startsWith('aside_');
      return true;
    });
    return `<section class="card">
      <div class="card-hd">
        <span>Complete ${R.total_protocols}-Protocol Accounting Ledger</span>
        <span>
          <button class="fbtn ${S.ledgerFilter === 'ALL' ? 'active' : ''}" data-lf="ALL">All (${R.total_protocols})</button>
          <button class="fbtn ${S.ledgerFilter === 'RANKED' ? 'active' : ''}" data-lf="RANKED">Ranked (${R.ranked_count})</button>
          <button class="fbtn ${S.ledgerFilter === 'LIVE' ? 'active' : ''}" data-lf="LIVE">Live (${R.live_count})</button>
          <button class="fbtn ${S.ledgerFilter === 'ASIDE' ? 'active' : ''}" data-lf="ASIDE">Aside (${R.aside_count})</button>
        </span>
      </div>
      <table class="board">
        <thead><tr><th>Protocol</th><th>Category</th><th class="num">TVL</th><th>Disposition</th><th class="num">Rank</th><th>Reason</th></tr></thead>
        <tbody>
          ${items.slice(0, 100).map((x) => `<tr>
            <td><b>${esc(x.name)}</b> <span class="subline">${esc(x.slug)}</span></td>
            <td>${esc(x.category)}</td><td class="num">${fmtUsd(x.tvl_usd)}</td>
            <td class="mono">${esc(x.disposition)}</td><td class="num">${x.rank ?? '-'}</td><td>${esc(x.reason)}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </section>`;
  }

  function renderCompsView() {
    return `<section class="card">
      <div class="card-hd"><span>All ${R.priced_comps.length} Non-Product Priced Comps</span><span class="mono">${R.value_model.clean_count} clean comps fit Huber IRLS</span></div>
      <table class="board">
        <thead><tr><th>Protocol</th><th>Category</th><th class="num">TVL</th><th class="num">Mcap</th><th class="num">Mcap/TVL</th><th class="num">LOO Pred</th><th class="num">Miss</th><th>Set</th></tr></thead>
        <tbody>
          ${R.priced_comps.map((c) => `<tr>
            <td><b>${esc(c.name)}</b></td><td>${esc(c.category)}</td><td class="num">${fmtUsd(c.tvl_usd)}</td>
            <td class="num">${fmtUsd(c.mcap_usd)}</td><td class="num">${c.ratio.toFixed(2)}x</td>
            <td class="num">${fmtUsd(c.loo_pred_usd)}</td><td class="num">&times;${c.miss_x.toFixed(2)}</td>
            <td><span class="pill ${c.clean ? 'p-kept' : 'p-out'}">${c.clean ? 'clean' : 'disclosed'}</span></td>
          </tr>`).join('')}
        </tbody>
      </table>
    </section>`;
  }

  function downloadFile(name, mime, text) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: mime }));
    a.download = name;
    a.click();
  }

  function applyHash() {
    const h = location.hash.replace(/^#/, '');
    if (!h) return;
    const params = new URLSearchParams(h);
    if (params.get('view')) S.view = params.get('view');
    if (params.get('verdict')) S.verdict = params.get('verdict');
    if (params.get('slug')) S.selectedSlug = params.get('slug');
  }

  function render() {
    const vCheck = verifyIntegrity();
    const root = document.getElementById('app');
    let body = '';
    if (S.view === 'board') body = renderBoardView(vCheck);
    else if (S.view === 'detail') body = renderDetailView();
    else if (S.view === 'ledger') body = renderLedgerView();
    else body = renderCompsView();
    root.innerHTML = renderTopBar(vCheck) + `<main class="wrap">${body}</main>`;

    root.querySelectorAll('[data-view]').forEach((el) => el.addEventListener('click', () => { S.view = el.dataset.view; render(); }));
    root.querySelectorAll('[data-verdict]').forEach((el) => el.addEventListener('click', () => { S.verdict = el.dataset.verdict; render(); }));
    root.querySelectorAll('[data-lf]').forEach((el) => el.addEventListener('click', () => { S.ledgerFilter = el.dataset.lf; render(); }));
    root.querySelectorAll('[data-sort]').forEach((el) => el.addEventListener('click', () => {
      const k = el.dataset.sort;
      S.sortDir = S.sortBy === k ? -S.sortDir : (k === 'rank' ? 1 : -1);
      S.sortBy = k;
      render();
    }));
    root.querySelectorAll('tr.row-item[data-slug]').forEach((el) => el.addEventListener('click', () => { S.selectedSlug = el.dataset.slug; render(); }));

    const bind = (id, ev, fn) => { const el = document.getElementById(id); if (el) el.addEventListener(ev, fn); };
    bind('search-inp', 'input', (e) => { S.q = e.target.value; render(); });
    bind('lane-sel', 'change', (e) => { S.lane = e.target.value; render(); });
    bind('cat-sel', 'change', (e) => { S.cat = e.target.value; render(); });
    bind('chain-sel', 'change', (e) => { S.chain = e.target.value; render(); });
    bind('pos-sel', 'change', (e) => { S.posUsd = Number(e.target.value); render(); });
    bind('drop-sel', 'change', (e) => { S.dropShare = Number(e.target.value); render(); });
    bind('open-detail-btn', 'click', () => { S.view = 'detail'; render(); });
    bind('back-board-btn', 'click', () => { S.view = 'board'; render(); });
    bind('csv-btn', 'click', () => {
      const hdr = 'rank,slug,name,category,tvl_usd,odds,if_launches_usd,implied_value_usd,verdict,net_per_hr\n';
      const lines = getFilteredRows().map((r) => {
        const e = simFarm(r);
        return `${r.rank},"${r.slug}","${r.name.replace(/"/g, '""')}","${r.category}",${r.tvl_usd},${r.odds},${r.if_launches_usd},${r.implied_value_usd},${e.verdict},${e.net_per_hour_usd.toFixed(2)}`;
      }).join('\n');
      downloadFile('token-radar-board.csv', 'text/csv', hdr + lines);
    });
    bind('json-btn', 'click', () => {
      downloadFile('token-radar-board.json', 'application/json', JSON.stringify({ rows: getFilteredRows() }, null, 2));
    });
  }

  window.__radarSetState = (patch) => { Object.assign(S, patch); render(); };
  window.addEventListener('hashchange', () => { applyHash(); render(); });
  applyHash();
  render();
})();
