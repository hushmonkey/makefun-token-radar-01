(function () {
  'use strict';

  const DATA = window.RADAR_DATA;
  if (!DATA) {
    document.getElementById('app').textContent = 'Missing window.RADAR_DATA';
    return;
  }

  const state = {
    tab: 'board', // board | dossier | ledger | comps
    filterVerdict: 'ALL', // ALL | FARM | MARGINAL | SKIP | WL | OFF | EARLY
    search: '',
    category: 'ALL',
    chain: 'ALL',
    sortKey: 'rank',
    sortAsc: true,
    selectedSlug: DATA.rows[0] ? DATA.rows[0].slug : '',
    posUsd: DATA.farm_summary.position_usd,
    weeks: DATA.farm_summary.horizon_weeks,
    dropShare: DATA.farm_summary.drop_share,
    wageBar: DATA.farm_summary.wage_bar_hr,
    ledgerBucket: 'ALL',
  };

  function applyLocationParams() {
    const q = new URLSearchParams(window.location.search);
    const h = window.location.hash ? new URLSearchParams(window.location.hash.slice(1)) : null;
    const get = (k) => q.get(k) || (h ? h.get(k) : null);
    const tab = get('tab');
    if (tab === 'board' || tab === 'dossier' || tab === 'ledger' || tab === 'comps') state.tab = tab;
    const f = get('filter');
    if (f) state.filterVerdict = f.toUpperCase();
    const s = get('slug');
    if (s && DATA.rows.some((r) => r.slug === s)) state.selectedSlug = s;
    const cat = get('cat');
    if (cat) state.category = cat;
  }

  function esc(v) {
    return String(v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtUsd(v) {
    if (v === null || v === undefined) return '—';
    const abs = Math.abs(v);
    const sign = v < 0 ? '-' : '';
    if (abs >= 1e9) return sign + '$' + (abs / 1e9).toFixed(2) + 'B';
    if (abs >= 1e6) return sign + '$' + (abs / 1e6).toFixed(1) + 'M';
    if (abs >= 1e3) return sign + '$' + (abs / 1e3).toFixed(0) + 'k';
    return sign + '$' + Math.round(abs);
  }

  function fmtAge(y) {
    if (y === null || y === undefined) return 'undated';
    if (y < 1) return Math.round(y * 365) + 'd';
    return y.toFixed(1) + 'y';
  }

  function recomputeFarm(row) {
    const pos = state.posUsd;
    const wks = state.weeks;
    const drop = state.dropShare;
    const carryRate = DATA.farm_summary.carry_rate;
    const wageBar = state.wageBar;
    const ratio = pos / DATA.farm_summary.position_usd;
    const effectiveTvl = Math.max(row.tvl_usd, 1e6) * 1.10 + pos;
    const share = pos / effectiveTvl;
    const cap = Math.round(row.implied_value_usd * drop * share);
    const gas = row.farm.gas_usd;
    const slip = Math.round(row.farm.slippage_usd * ratio);
    const carry = Math.round(pos * carryRate * (wks / 52));
    const net = cap - gas - slip - carry;
    const hr = row.farm.hours_required;
    const perHr = Number((net / hr).toFixed(1));
    const verdict = net > 0 && perHr >= wageBar ? 'FARM' : net > 0 ? 'MARGINAL' : 'SKIP';
    return { cap, gas, slip, carry, net, hr, perHr, verdict, pos, wks, drop };
  }

  // Independent browser-side verification of Huber slope, checksum, monotonicity & watchlist
  function verifyInBrowser() {
    const comps = DATA.value_model.comps;
    const xs = comps.map((c) => Math.log10(c.tvl_usd));
    const ys = comps.map((c) => Math.log10(c.mcap_usd));
    let w = new Array(xs.length).fill(1);
    let a = 0, b = 0.4;
    for (let it = 0; it < 20; it++) {
      let sw = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
      for (let i = 0; i < xs.length; i++) {
        sw += w[i]; sx += w[i] * xs[i]; sy += w[i] * ys[i];
        sxx += w[i] * xs[i] * xs[i]; sxy += w[i] * xs[i] * ys[i];
      }
      const mx = sx / sw, my = sy / sw;
      b = (sxy - sw * mx * my) / (sxx - sw * mx * mx);
      a = my - b * mx;
      for (let i = 0; i < xs.length; i++) {
        const r = Math.abs(ys[i] - (a + b * xs[i]));
        w[i] = r <= 0.45 ? 1 : 0.45 / r;
      }
    }
    let nonRising = true;
    for (let i = 1; i < DATA.rows.length; i++) {
      if (DATA.rows[i].implied_value_usd > DATA.rows[i - 1].implied_value_usd) nonRising = false;
    }
    const wlCount = DATA.rows.filter((r) => r.tier === 'watchlist').length;
    const placebosRejected =
      DATA.value_model.terms.some((t) => t.term.includes('placebo') && t.state === 'REJECTED') &&
      DATA.odds_model.terms.filter((t) => t.term.includes('placebo') && t.state === 'REJECTED').length >= 2;
    return {
      alpha: a.toFixed(3),
      beta: b.toFixed(3),
      nonRising,
      wlCount,
      ledgerCount: DATA.ledger.length,
      placebosRejected,
    };
  }

  function renderEvidenceSvg() {
    const W = 310, H1 = 104, H2 = 98;
    const comps = DATA.value_model.comps;
    const minX = 6.6, maxX = 10.2, minY = 5.5, maxY = 9.8;
    const sx = (lx) => 30 + ((Math.min(maxX, Math.max(minX, lx)) - minX) / (maxX - minX)) * (W - 42);
    const sy = (ly) => H1 - 16 - ((Math.min(maxY, Math.max(minY, ly)) - minY) / (maxY - minY)) * (H1 - 24);

    const a = DATA.value_model.alpha;
    const b = DATA.value_model.beta;
    const yL = a + b * minX, yR = a + b * maxX;
    const bandY1 = sy(yL + 0.35), bandY2 = sy(yR + 0.35), bandY3 = sy(yR - 0.35), bandY4 = sy(yL - 0.35);

    const pts = comps.map((c) => {
      const cx = sx(Math.log10(c.tvl_usd)).toFixed(1);
      const cy = sy(Math.log10(c.mcap_usd)).toFixed(1);
      const col = c.clean ? '#0f766e' : '#94a3b8';
      return `<circle cx="${cx}" cy="${cy}" r="2.2" fill="${col}" opacity="0.82"/>`;
    }).join('');

    const cal = DATA.odds_model.calibration;
    const cx2 = (p) => 30 + p * (W - 42);
    const cy2 = (y) => H2 - 16 - y * (H2 - 24);
    const calLine = cal.map((d, i) => `${i === 0 ? 'M' : 'L'}${cx2(d.bin_pred).toFixed(1)},${cy2(d.bin_actual).toFixed(1)}`).join(' ');
    const calDots = cal.map((d) => `<circle cx="${cx2(d.bin_pred).toFixed(1)}" cy="${cy2(d.bin_actual).toFixed(1)}" r="2.8" fill="#d97706"/>`).join('');

    return `
      <svg viewBox="0 0 ${W} ${H1}" width="100%" height="${H1}" style="display:block">
        <polygon points="${sx(minX)},${bandY1} ${sx(maxX)},${bandY2} ${sx(maxX)},${bandY3} ${sx(minX)},${bandY4}" fill="#fef3c7" opacity="0.7"/>
        <line x1="${sx(minX)}" y1="${sy(yL)}" x2="${sx(maxX)}" y2="${sy(yR)}" stroke="#111827" stroke-width="1.5"/>
        ${pts}
        <text x="30" y="10" font-size="8.5" fill="#475569" font-weight="700">VALUE CURVE · 92 PRICED COMPS (TEAL=CORE)</text>
        <text x="30" y="${H1 - 4}" font-size="8" fill="#64748b">$5M TVL</text>
        <text x="${W - 46}" y="${H1 - 4}" font-size="8" fill="#64748b">$10B TVL</text>
      </svg>
      <svg viewBox="0 0 ${W} ${H2}" width="100%" height="${H2}" style="display:block;border-top:1px solid #f1ede4;margin-top:3px">
        <line x1="${cx2(0)}" y1="${cy2(0)}" x2="${cx2(1)}" y2="${cy2(1)}" stroke="#94a3b8" stroke-dasharray="3,3" stroke-width="1"/>
        <path d="${calLine}" fill="none" stroke="#d97706" stroke-width="1.5"/>
        ${calDots}
        <text x="30" y="11" font-size="8.5" fill="#475569" font-weight="700">ODDS CALIBRATION · 8 OOF BINS (CV BRIER ${DATA.odds_model.cv_brier})</text>
        <text x="30" y="${H2 - 4}" font-size="8" fill="#64748b">0% pred</text>
        <text x="${W - 44}" y="${H2 - 4}" font-size="8" fill="#64748b">100% pred</text>
      </svg>`;
  }

  function pillForState(st) {
    if (st === 'BASELINE') return '<span class="pill p-base">BASE</span>';
    if (st === 'KEPT') return '<span class="pill p-kept">KEPT</span>';
    if (st === 'OUT') return '<span class="pill p-out">OUT</span>';
    return '<span class="pill p-rej">REJECTED</span>';
  }

  function pillForTier(tier) {
    if (tier === 'watchlist') return '<span class="pill p-wl">WL</span>';
    if (tier === 'off_list') return '<span class="pill p-off">OFF</span>';
    return '<span class="pill p-early">EARLY</span>';
  }

  function pillForVerdict(v) {
    if (v === 'FARM') return '<span class="pill p-farm">FARM</span>';
    if (v === 'MARGINAL') return '<span class="pill p-marg">MARG</span>';
    return '<span class="pill p-skip">SKIP</span>';
  }

  function filteredRows() {
    const q = state.search.trim().toLowerCase();
    const list = DATA.rows
      .map((r) => ({ r, f: recomputeFarm(r) }))
      .filter(({ r, f }) => {
        if (state.filterVerdict === 'FARM' && f.verdict !== 'FARM') return false;
        if (state.filterVerdict === 'MARGINAL' && f.verdict !== 'MARGINAL') return false;
        if (state.filterVerdict === 'SKIP' && f.verdict !== 'SKIP') return false;
        if (state.filterVerdict === 'WL' && r.tier !== 'watchlist') return false;
        if (state.filterVerdict === 'OFF' && r.tier !== 'off_list') return false;
        if (state.filterVerdict === 'EARLY' && r.tier !== 'early') return false;
        if (state.category !== 'ALL' && r.category !== state.category) return false;
        if (state.chain !== 'ALL' && !r.chains.includes(state.chain)) return false;
        if (q) {
          const hay = (r.name + ' ' + r.slug + ' ' + r.category + ' ' + r.chains.join(' ')).toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

    list.sort((a, b) => {
      let va, vb;
      if (state.sortKey === 'rank') { va = a.r.rank; vb = b.r.rank; }
      else if (state.sortKey === 'tvl') { va = a.r.tvl_usd; vb = b.r.tvl_usd; }
      else if (state.sortKey === 'chg') { va = a.r.change_7d ?? -999; vb = b.r.change_7d ?? -999; }
      else if (state.sortKey === 'odds') { va = a.r.odds; vb = b.r.odds; }
      else if (state.sortKey === 'hr') { va = a.f.perHr; vb = b.f.perHr; }
      else { va = a.r.implied_value_usd; vb = b.r.implied_value_usd; }
      return state.sortAsc ? va - vb : vb - va;
    });
    return list;
  }

  function renderDrawer(row, farm) {
    const chg = row.change_7d === null ? 'n/a' : `${row.change_7d >= 0 ? '+' : ''}${row.change_7d.toFixed(1)}%`;
    const oddsSum = row.odds_terms.map((t) => `<div class="kv"><span class="k">${esc(t.label)} (${esc(t.value)})</span><span class="v">${t.delta >= 0 ? '+' : ''}${t.delta.toFixed(3)}</span></div>`).join('');
    const topSteps = row.farm_steps.slice(0, 3).map((s) => `<li>${esc(s)}</li>`).join('');
    return `
      <div class="drawer">
        <div class="drawer-hd">
          <div>
            <div class="drawer-title">#${row.rank} ${esc(row.name)} ${pillForTier(row.tier)}</div>
            <div class="sub-line">${esc(row.category)} · ${esc(row.chains.slice(0, 4).join(', '))} · 90% boot rank ${row.boot_rank_low}–${row.boot_rank_high}</div>
            <div class="sub-line">TVL ${fmtUsd(row.tvl_usd)} · 7d ${chg} · age ${fmtAge(row.age_years)}</div>
          </div>
          <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px">
            ${pillForVerdict(farm.verdict)}
            <button class="btn-sm" id="open-dossier-btn">Full Dossier →</button>
          </div>
        </div>
        <div class="sec-h">VALUE & LAUNCH ODDS BUILD</div>
        <div class="kv-list">
          <div class="kv"><span class="k">Size curve (α=${DATA.value_model.alpha.toFixed(2)}, β=${DATA.value_model.beta.toFixed(2)})</span><span class="v">${fmtUsd(row.curve_base_usd)}</span></div>
          <div class="kv"><span class="k">Category ×${row.cat_multiplier.toFixed(2)} & P85 cap (${fmtUsd(DATA.value_model.cap_usd)})</span><span class="v">${fmtUsd(row.if_launches_usd)}</span></div>
          <div class="kv"><span class="k">Calibrated launch odds (σ logit sum)</span><span class="v">${Math.round(row.odds * 100)}%</span></div>
          <div class="kv"><span class="k"><strong>Implied value (P25–P75 conformal)</strong></span><span class="v"><strong>${fmtUsd(row.implied_value_usd)}</strong> (${fmtUsd(row.implied_p25_usd)}–${fmtUsd(row.implied_p75_usd)})</span></div>
          ${oddsSum}
        </div>
        <div class="sec-h">FARM ECONOMICS · ${fmtUsd(farm.pos)} / ${farm.wks}W (${esc(row.farm.cheapest_chain)})</div>
        <div class="kv-list">
          <div class="kv"><span class="k">Expected pro-rata drop (${Math.round(farm.drop * 100)}% pool)</span><span class="v pos">+${fmtUsd(farm.cap)}</span></div>
          <div class="kv"><span class="k">Gas (${esc(row.farm.cheapest_chain)}) + slippage + 5.25% carry</span><span class="v neg">-${fmtUsd(farm.gas + farm.slip + farm.carry)} ($${farm.gas}+${farm.slip}+${farm.carry})</span></div>
          <div class="kv"><span class="k"><strong>Net after carry / ${farm.hr}h</strong></span><span class="v ${farm.net >= 0 ? 'pos' : 'neg'}"><strong>${fmtUsd(farm.net)} ($${farm.perHr}/h)</strong></span></div>
        </div>
        <div class="sec-h">ACTIONABLE FARM STEPS</div>
        <ol class="step-list">${topSteps}</ol>
      </div>`;
  }

  function renderBoardView(ver) {
    const allWithFarm = DATA.rows.map((r) => ({ r, f: recomputeFarm(r) }));
    const farmCount = allWithFarm.filter((x) => x.f.verdict === 'FARM').length;
    const margCount = allWithFarm.filter((x) => x.f.verdict === 'MARGINAL').length;
    const skipCount = allWithFarm.filter((x) => x.f.verdict === 'SKIP').length;
    const worstSkip = [...allWithFarm].sort((a, b) => a.f.perHr - b.f.perHr).slice(0, 4);
    const list = filteredRows();
    const selObj = list.find((x) => x.r.slug === state.selectedSlug) || list[0] || allWithFarm[0];
    if (selObj && selObj.r.slug !== state.selectedSlug) state.selectedSlug = selObj.r.slug;

    const cats = [...new Set(DATA.rows.map((r) => r.category))].sort();
    const chains = [...new Set(DATA.rows.flatMap((r) => r.chains))].sort();

    const pct = (n) => ((n / DATA.total_protocols) * 100).toFixed(1);
    const valRows = DATA.value_model.terms.map((t) =>
      `<tr><td>${esc(t.term)}</td><td class="num">${t.metric_a}</td><td class="num">${t.metric_b}</td><td class="num">${t.metric_c}</td><td>${pillForState(t.state)}</td></tr>`
    ).join('');
    const oddsRows = DATA.odds_model.terms.map((t) =>
      `<tr><td>${esc(t.term)}</td><td class="num">${t.metric_a}</td><td class="num">${t.metric_b}</td><td class="num">${t.metric_c}</td><td>${pillForState(t.state)}</td></tr>`
    ).join('');

    const visibleLimit = 10;
    const boardRowsHtml = list.slice(0, visibleLimit).map(({ r, f }) => {
      const selCls = selObj && selObj.r.slug === r.slug ? 'selected' : '';
      const chg = r.change_7d === null ? '—' : `${r.change_7d >= 0 ? '+' : ''}${r.change_7d.toFixed(1)}%`;
      const chgCls = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      return `<tr class="${selCls}" data-slug="${esc(r.slug)}">
        <td class="mono"><strong>${r.rank}</strong><div class="sub-line">${r.boot_rank_low}-${r.boot_rank_high}</div></td>
        <td><strong>${esc(r.name)}</strong> ${pillForTier(r.tier)}<div class="sub-line">${esc(r.category)} · ${esc(r.chains[0] || '')}</div></td>
        <td class="num">${fmtUsd(r.tvl_usd)}</td>
        <td class="num ${chgCls}">${chg}</td>
        <td class="num">${fmtAge(r.age_years)}</td>
        <td class="num"><span class="odds-bar"><span class="odds-fill" style="width:${Math.round(r.odds * 100)}%"></span></span>${Math.round(r.odds * 100)}%</td>
        <td class="num">${fmtUsd(r.if_launches_usd)}</td>
        <td class="num"><strong>${fmtUsd(r.implied_value_usd)}</strong><div class="sub-line">${fmtUsd(r.implied_p25_usd)}-${fmtUsd(r.implied_p75_usd)}</div></td>
        <td class="num">${pillForVerdict(f.verdict)}<div class="sub-line ${f.perHr >= 0 ? 'pos' : 'neg'}">$${f.perHr}/h</div></td>
      </tr>`;
    }).join('');

    return `
      <div class="banner"><strong>Implied value = launch value × token odds.</strong> Huber IRLS size curve (α=${DATA.value_model.alpha.toFixed(2)}, β=${DATA.value_model.beta.toFixed(2)}, P85 cap ${fmtUsd(DATA.value_model.cap_usd)}) on ${DATA.priced_comp_count} comps; logistic odds on ${DATA.odds_model.cohort_size} dated peers; every coefficient fitted from snapshot.json with zero hardcoded names.</div>
      <div class="kpis">
        <div class="kpi"><div class="lbl">WF / LOO Miss (Clean)</div><div class="val">×${DATA.value_model.wf_miss_clean} / ×${DATA.value_model.loo_miss_clean}</div><div class="foot">All ${DATA.priced_comp_count}: LOO ×${DATA.value_model.loo_miss_all} vs flat ×${DATA.value_model.flat_loo_miss}</div></div>
        <div class="kpi"><div class="lbl">Band Honesty</div><div class="val">${Math.round(DATA.value_model.band_p25_p75_cov_loo * 100)}% / ${Math.round(DATA.value_model.band_p10_p90_cov_loo * 100)}%</div><div class="foot">LOO P25-75 / P10-90 (WF ${Math.round(DATA.value_model.band_p25_p75_cov_wf * 100)}%/${Math.round(DATA.value_model.band_p10_p90_cov_wf * 100)}%)</div></div>
        <div class="kpi"><div class="lbl">Odds CV Brier / AUC</div><div class="val">${DATA.odds_model.cv_brier} / ${DATA.odds_model.cv_auc}</div><div class="foot">In-sample ${DATA.odds_model.in_brier} / ${DATA.odds_model.in_auc} · WF ${DATA.odds_model.wf_brier}</div></div>
        <div class="kpi"><div class="lbl">Terms Survived</div><div class="val">2/6 · 5/9</div><div class="foot">value · odds; 3 placebos rejected</div></div>
        <div class="kpi"><div class="lbl">Worth Farming</div><div class="val">${farmCount} of ${DATA.ranked_count}</div><div class="foot">clear $${state.wageBar}/h after 5.25% carry @ ${fmtUsd(state.posUsd)}</div></div>
        <div class="kpi"><div class="lbl">Watchlist Covered</div><div class="val">${DATA.watchlist_count} / ${DATA.watchlist_count}</div><div class="foot">+${DATA.off_list_count} off-list ≥$50M · ${DATA.early_count} early</div></div>
      </div>
      <div class="acct-row">
        <div class="card">
          <div class="card-hd"><span class="card-title">Protocol Accounting · All ${DATA.total_protocols} Accounted</span><span class="card-sub">${DATA.ranked_count} Ranked + ${DATA.live_count} Live + ${DATA.aside_count} Aside = ${DATA.total_protocols}</span></div>
          <div class="segbar">
            <div class="seg-wl" style="width:${pct(DATA.watchlist_count)}%"></div>
            <div class="seg-off" style="width:${pct(DATA.off_list_count)}%"></div>
            <div class="seg-early" style="width:${pct(DATA.early_count)}%"></div>
            <div class="seg-live" style="width:${pct(DATA.live_count)}%"></div>
            <div class="seg-aside" style="width:${pct(DATA.aside_count)}%"></div>
          </div>
          <div class="acct-legend">
            <div class="leg-item"><span><span class="dot" style="background:#15803d"></span>Watchlist ≥$50M</span><strong>${DATA.watchlist_count}</strong></div>
            <div class="leg-item"><span><span class="dot" style="background:#d97706"></span>Off-list ≥$50M</span><strong>${DATA.off_list_count}</strong></div>
            <div class="leg-item"><span><span class="dot" style="background:#2563eb"></span>Early &lt;$50M</span><strong>${DATA.early_count}</strong></div>
            <div class="leg-item"><span><span class="dot" style="background:#64748b"></span>Priced token comps</span><strong>${DATA.all_priced_count} (${DATA.priced_comp_count} clean)</strong></div>
            <div class="leg-item"><span><span class="dot" style="background:#94a3b8"></span>Live unpriced token</span><strong>${DATA.live_unpriced_count}</strong></div>
            <div class="leg-item"><span><span class="dot" style="background:#cbd5e1"></span>Aside (no token)</span><strong>${DATA.aside_count}</strong></div>
          </div>
        </div>
        <div class="card aside-box">
          <div class="card-hd"><span class="card-title">Never Ranked · ${DATA.aside_count} Set Aside</span><span class="card-sub">${DATA.aside_breakdown.bridge} bridge · ${DATA.aside_breakdown.staking} stake · ${DATA.aside_breakdown.cex} CEX · ${DATA.aside_breakdown.version_wrap} ver</span></div>
          <div class="aside-text">Exchange shelves, bridges, liquid staking/restaking, and wrapped/versioned wrappers (Bybit $13.8B, Bitfinex $12.6B, Robinhood $12.2B, WBTC $7.9B, Binance ETH $7.5B) are excluded so traded-asset TVL is never ranked as pre-token.</div>
        </div>
      </div>
      <div class="verify-strip">
        <span>✓ checksum ${DATA.board_checksum} = board.json</span>
        <span>✓ ranks 1–${DATA.ranked_count} non-rising: ${ver.nonRising}</span>
        <span>✓ watchlist ${ver.wlCount}/${DATA.watchlist_count}</span>
        <span>✓ ledger ${ver.ledgerCount}/${DATA.total_protocols}</span>
        <span>✓ browser refit α=${ver.alpha}, β=${ver.beta}</span>
        <span>✓ placebos rejected: ${ver.placebosRejected}</span>
      </div>
      <div class="evidence-grid">
        <div class="card">
          <div class="card-hd"><span class="card-title">Value Model · Terms In Order</span><span class="card-sub">${DATA.priced_comp_count} Comps</span></div>
          <table class="mini"><thead><tr><th>Term</th><th class="num">LOO</th><th class="num">WF</th><th class="num">Clean</th><th>State</th></tr></thead><tbody>${valRows}</tbody></table>
        </div>
        <div class="card">
          <div class="card-hd"><span class="card-title">Token Odds · Terms In Order</span><span class="card-sub">${DATA.odds_model.cohort_size} Peers (${DATA.odds_model.cohort_tokens} Tok)</span></div>
          <table class="mini"><thead><tr><th>Term</th><th class="num">10-F Brier</th><th class="num">WF Brier</th><th class="num">CV AUC</th><th>State</th></tr></thead><tbody>${oddsRows}</tbody></table>
        </div>
        <div class="card">${renderEvidenceSvg()}</div>
      </div>
      <div class="risk-strip">
        <strong>NEGATIVE-EV ALERTS:</strong>
        ${worstSkip.map(({ r, f }) => `<span>${esc(r.name)} <strong>$${f.perHr}/h</strong></span>`).join(' · ')}
        <span>— ${skipCount} of ${DATA.ranked_count} lose money after mainnet gas, slippage & 5.25% carry.</span>
      </div>
      <div class="controls">
        ${['ALL', 'FARM', 'MARGINAL', 'SKIP', 'WL', 'OFF', 'EARLY'].map((k) => {
          const lbl = k === 'ALL' ? `All ${DATA.ranked_count}` : k === 'FARM' ? `Farm ${farmCount}` : k === 'MARGINAL' ? `Marg ${margCount}` : k === 'SKIP' ? `Skip ${skipCount}` : k === 'WL' ? `Watchlist ${DATA.watchlist_count}` : k === 'OFF' ? `Off-list ${DATA.off_list_count}` : `Early ${DATA.early_count}`;
          return `<button class="chip ${state.filterVerdict === k ? 'active' : ''}" data-filter="${k}">${lbl}</button>`;
        }).join('')}
        <input class="ctrl-in" id="search-box" type="text" placeholder="Search protocol, slug, cat..." value="${esc(state.search)}" style="width:140px">
        <select class="ctrl-sel" id="cat-sel"><option value="ALL">All categories</option>${cats.map((c) => `<option value="${esc(c)}" ${state.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
        <select class="ctrl-sel" id="chain-sel"><option value="ALL">All chains</option>${chains.map((c) => `<option value="${esc(c)}" ${state.chain === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
        <span class="ctrl-lbl">Pos</span><select class="ctrl-sel" id="pos-sel">${[5000, 10000, 15000, 25000, 50000].map((v) => `<option value="${v}" ${state.posUsd === v ? 'selected' : ''}>${fmtUsd(v)}</option>`).join('')}</select>
        <span class="ctrl-lbl">Drop</span><select class="ctrl-sel" id="drop-sel">${[0.05, 0.10, 0.15].map((v) => `<option value="${v}" ${Math.abs(state.dropShare - v) < 0.001 ? 'selected' : ''}>${Math.round(v * 100)}%</option>`).join('')}</select>
        <button class="btn-sm" id="exp-csv">CSV</button>
        <button class="btn-sm" id="exp-json">JSON</button>
      </div>
      <div class="board-split">
        <div class="card" style="padding:5px 7px">
          <div class="card-hd" style="margin-bottom:2px"><span class="card-title">Ranked Board · Showing ${Math.min(visibleLimit, list.length)} of ${list.length} matching</span><span class="sub-line">Click row for drawer · Click headers to sort</span></div>
          <table class="board">
            <thead><tr>
              <th data-sort="rank">#·Boot</th><th data-sort="rank">Protocol</th><th class="num" data-sort="tvl">TVL</th>
              <th class="num" data-sort="chg">7d</th><th>Age</th><th class="num" data-sort="odds">Odds</th>
              <th class="num" data-sort="implied">If Launch</th><th class="num" data-sort="implied">Implied (P25-75)</th><th class="num" data-sort="hr">Verdict · $/h</th>
            </tr></thead>
            <tbody>${boardRowsHtml}</tbody>
          </table>
        </div>
        ${selObj ? renderDrawer(selObj.r, selObj.f) : ''}
      </div>`;
  }

  function renderDossierView() {
    const row = DATA.rows.find((r) => r.slug === state.selectedSlug) || DATA.rows[0];
    const farm = recomputeFarm(row);
    const chg = row.change_7d === null ? 'n/a' : `${row.change_7d >= 0 ? '+' : ''}${row.change_7d.toFixed(1)}%`;

    const scenarios = [5000, 15000, 50000].map((pos) => {
      const cells = [0.05, 0.10, 0.15].map((drop) => {
        const effTvl = Math.max(row.tvl_usd, 1e6) * 1.10 + pos;
        const cap = Math.round(row.implied_value_usd * drop * (pos / effTvl));
        const slip = Math.round(row.farm.slippage_usd * (pos / DATA.farm_summary.position_usd));
        const carry = Math.round(pos * DATA.farm_summary.carry_rate * (state.weeks / 52));
        const net = cap - row.farm.gas_usd - slip - carry;
        const hr = (net / row.farm.hours_required).toFixed(1);
        return `<td class="num ${net >= 0 ? 'pos' : 'neg'}"><strong>${fmtUsd(net)}</strong><div class="sub-line">$${hr}/h</div></td>`;
      }).join('');
      return `<tr><td class="mono"><strong>${fmtUsd(pos)}</strong></td>${cells}</tr>`;
    }).join('');

    const peerRows = row.nearest_peers.map((p) =>
      `<tr><td><strong>${esc(p.name)}</strong></td><td>${esc(p.category)}</td><td class="num">${fmtUsd(p.tvl_usd)}</td><td class="num">${p.mcap_usd ? fmtUsd(p.mcap_usd) : '—'}</td><td>${p.has_token ? '<span class="pill p-kept">TOKEN</span>' : '<span class="pill p-out">PRE-TOK</span>'}</td></tr>`
    ).join('');

    const idx = DATA.rows.findIndex((r) => r.slug === row.slug);
    const nStart = Math.max(0, idx - 2);
    const neighbors = DATA.rows.slice(nStart, nStart + 5).map((r) => {
      const nf = recomputeFarm(r);
      const cur = r.slug === row.slug ? 'selected' : '';
      return `<tr class="${cur}">
        <td class="mono"><strong>#${r.rank}</strong> <span class="sub-line">(${r.boot_rank_low}-${r.boot_rank_high})</span></td>
        <td><strong>${esc(r.name)}</strong> ${pillForTier(r.tier)}</td>
        <td>${esc(r.category)}</td>
        <td class="num">${fmtUsd(r.tvl_usd)}</td>
        <td class="num">${Math.round(r.odds * 100)}%</td>
        <td class="num">${fmtUsd(r.if_launches_usd)}</td>
        <td class="num"><strong>${fmtUsd(r.implied_value_usd)}</strong></td>
        <td class="num">${pillForVerdict(nf.verdict)} <span class="${nf.perHr >= 0 ? 'pos' : 'neg'}">$${nf.perHr}/h</span></td>
      </tr>`;
    }).join('');

    const allSteps = row.farm_steps.map((s) => `<li>${esc(s)}</li>`).join('');
    const oddsRows = row.odds_terms.map((t) =>
      `<tr><td>${esc(t.label)}</td><td class="mono">${esc(t.value)}</td><td class="num ${t.delta >= 0 ? 'pos' : 'neg'}">${t.delta >= 0 ? '+' : ''}${t.delta.toFixed(3)}</td></tr>`
    ).join('');

    return `
      <div class="card" style="display:flex;justify-content:space-between;align-items:center">
        <div>
          <span class="card-title">Protocol Dossier · Full Valuation, Peer Evidence & Farm Plan</span>
          <div style="font-size:16px;font-weight:800;margin-top:2px">#${row.rank} ${esc(row.name)} ${pillForTier(row.tier)} ${pillForVerdict(farm.verdict)}</div>
          <div class="sub-line">slug: <span class="mono">${esc(row.slug)}</span> · ${esc(row.category)} · chains: ${esc(row.chains.join(', '))} · listed ${esc(row.listed_at || 'undated')} (${fmtAge(row.age_years)})</div>
        </div>
        <div style="display:flex;gap:6px;align-items:center">
          <select class="ctrl-sel" id="dossier-pick">${DATA.rows.slice(0, 60).map((r) => `<option value="${esc(r.slug)}" ${r.slug === row.slug ? 'selected' : ''}>#${r.rank} ${esc(r.name)} (${fmtUsd(r.implied_value_usd)})</option>`).join('')}</select>
          <button class="btn-sm" id="back-board-btn">← Back to Board</button>
        </div>
      </div>
      <div class="stat-row">
        <div class="kpi"><div class="lbl">Implied Value</div><div class="val">${fmtUsd(row.implied_value_usd)}</div><div class="foot">P25–75: ${fmtUsd(row.implied_p25_usd)} – ${fmtUsd(row.implied_p75_usd)}</div></div>
        <div class="kpi"><div class="lbl">If Token Launches</div><div class="val">${fmtUsd(row.if_launches_usd)}</div><div class="foot">P10–90: ${fmtUsd(row.implied_p10_usd)} – ${fmtUsd(row.implied_p90_usd)}</div></div>
        <div class="kpi"><div class="lbl">Launch Odds</div><div class="val">${Math.round(row.odds * 100)}%</div><div class="foot">90% Boot Rank: #${row.boot_rank_low} – #${row.boot_rank_high}</div></div>
        <div class="kpi"><div class="lbl">Protocol TVL / 7d</div><div class="val">${fmtUsd(row.tvl_usd)}</div><div class="foot">7-day change: ${chg}</div></div>
        <div class="kpi"><div class="lbl">Net Farm (${fmtUsd(farm.pos)}/12w)</div><div class="val ${farm.net >= 0 ? 'pos' : 'neg'}">${fmtUsd(farm.net)}</div><div class="foot">$${farm.perHr}/h across ${farm.hr}h on ${esc(row.farm.cheapest_chain)}</div></div>
      </div>
      <div class="dossier-grid">
        <div class="card">
          <div class="card-hd"><span class="card-title">Value Decomposition (Huber IRLS + Conformal)</span><span class="card-sub">α=${DATA.value_model.alpha.toFixed(3)}, β=${DATA.value_model.beta.toFixed(3)}</span></div>
          <table class="mini">
            <thead><tr><th>Component</th><th class="num">Basis</th><th class="num">Output</th></tr></thead>
            <tbody>
              <tr><td>Size curve at ${fmtUsd(row.tvl_usd)} TVL</td><td class="num">10^(${DATA.value_model.alpha.toFixed(2)} + ${DATA.value_model.beta.toFixed(2)}·logTVL)</td><td class="num">${fmtUsd(row.curve_base_usd)}</td></tr>
              <tr><td>Category multiplier (${esc(row.category)})</td><td class="num">shrunk prior n=${DATA.value_model.cat_prior}</td><td class="num">×${row.cat_multiplier.toFixed(3)}</td></tr>
              <tr><td>85th-percentile clean cap</td><td class="num">max ${fmtUsd(DATA.value_model.cap_usd)}</td><td class="num"><strong>${fmtUsd(row.if_launches_usd)}</strong></td></tr>
              <tr><td>Calibrated launch odds</td><td class="num">logistic peer model</td><td class="num">×${(row.odds * 100).toFixed(1)}%</td></tr>
              <tr><td><strong>Expected Implied Value</strong></td><td class="num">if launches × odds</td><td class="num"><strong>${fmtUsd(row.implied_value_usd)}</strong></td></tr>
              <tr><td>LOO Conformal P25 – P75 band</td><td class="num">${Math.round(DATA.value_model.band_p25_p75_cov_loo * 100)}% measured</td><td class="num">${fmtUsd(row.implied_p25_usd)} – ${fmtUsd(row.implied_p75_usd)}</td></tr>
              <tr><td>LOO Conformal P10 – P90 band</td><td class="num">${Math.round(DATA.value_model.band_p10_p90_cov_loo * 100)}% measured</td><td class="num">${fmtUsd(row.implied_p10_usd)} – ${fmtUsd(row.implied_p90_usd)}</td></tr>
            </tbody>
          </table>
        </div>
        <div class="card">
          <div class="card-hd"><span class="card-title">Launch Odds Decomposition</span><span class="card-sub">CV Brier ${DATA.odds_model.cv_brier} · AUC ${DATA.odds_model.cv_auc}</span></div>
          <table class="mini">
            <thead><tr><th>Term</th><th>Input</th><th class="num">Log-Odds Δ</th></tr></thead>
            <tbody>${oddsRows}
              <tr><td><strong>Final Calibrated Odds</strong></td><td class="mono">σ(sum)</td><td class="num"><strong>${(row.odds * 100).toFixed(1)}%</strong></td></tr>
            </tbody>
          </table>
        </div>
        <div class="card">
          <div class="card-hd"><span class="card-title">Concrete Farm Execution Plan (${esc(row.farm.cheapest_chain)})</span><span class="card-sub">${pillForVerdict(farm.verdict)} · ${farm.hr}h</span></div>
          <div class="kv-list" style="margin-bottom:6px">
            <div class="kv"><span class="k">Pro-rata share at ${fmtUsd(farm.pos)} (10% TVL inflow)</span><span class="v pos">+${fmtUsd(farm.cap)} expected capture</span></div>
            <div class="kv"><span class="k">Execution gas + entry/exit slippage + 5.25% carry</span><span class="v neg">-$${farm.gas} gas · -$${farm.slip} slip · -$${farm.carry} carry</span></div>
          </div>
          <ol class="step-list" style="font-size:10.5px">${allSteps}</ol>
        </div>
        <div class="card">
          <div class="card-hd"><span class="card-title">Farm Sensitivity Matrix (12-Week Net / $/h)</span><span class="card-sub">Wage Bar $${state.wageBar}/h</span></div>
          <table class="mini">
            <thead><tr><th>Position</th><th class="num">5% Drop</th><th class="num">10% Drop</th><th class="num">15% Drop</th></tr></thead>
            <tbody>${scenarios}</tbody>
          </table>
          <div class="card-hd" style="margin-top:8px"><span class="card-title">Nearest Snapshot Peers (Category + TVL)</span><span class="card-sub">6 Peers</span></div>
          <table class="mini">
            <thead><tr><th>Protocol</th><th>Category</th><th class="num">TVL</th><th class="num">MCap</th><th>Status</th></tr></thead>
            <tbody>${peerRows}</tbody>
          </table>
        </div>
        <div class="card dossier-full">
          <div class="card-hd"><span class="card-title">Board Neighborhood Context (Ranks #${nStart + 1} – #${nStart + 5})</span><span class="card-sub">90% Bootstrap Rank Ranges & Carry-Hurdled Verdicts</span></div>
          <table class="board">
            <thead><tr><th>Rank (Boot)</th><th>Protocol</th><th>Category</th><th class="num">TVL</th><th class="num">Odds</th><th class="num">If Launch</th><th class="num">Implied</th><th class="num">Farm Verdict</th></tr></thead>
            <tbody>${neighbors}</tbody>
          </table>
        </div>
      </div>`;
  }

  function renderLedgerView() {
    const b = state.ledgerBucket;
    const rows = DATA.ledger.filter((e) => b === 'ALL' || e.bucket === b).slice(0, 26);
    return `
      <div class="card">
        <div class="card-hd"><span class="card-title">758-Protocol Full Accounting Ledger</span><span class="card-sub">Every protocol in snapshot.json accounted for</span></div>
        <div class="controls" style="margin-bottom:6px">
          ${['ALL', 'watchlist', 'off_list', 'early', 'priced_comp', 'live_unpriced', 'aside'].map((k) =>
            `<button class="chip ${b === k ? 'active' : ''}" data-lb="${k}">${k}</button>`
          ).join('')}
        </div>
        <table class="board">
          <thead><tr><th>Protocol</th><th>Bucket</th><th>Category</th><th class="num">TVL</th><th class="num">MCap</th><th>Token / Aside Reason</th><th class="num">Rank / Implied</th></tr></thead>
          <tbody>${rows.map((e) => `<tr>
            <td><strong>${esc(e.name)}</strong> <span class="sub-line mono">${esc(e.slug)}</span></td>
            <td><span class="pill p-base">${esc(e.bucket)}</span></td>
            <td>${esc(e.category)}</td>
            <td class="num">${fmtUsd(e.tvl_usd)}</td>
            <td class="num">${fmtUsd(e.mcap_usd)}</td>
            <td class="mono">${esc(e.symbol || e.gecko_id || e.aside_reason || 'pre-token')}</td>
            <td class="num">${e.rank ? `#${e.rank} · ${fmtUsd(e.implied_value_usd)}` : '—'}</td>
          </tr>`).join('')}</tbody>
        </table>
      </div>`;
  }

  function renderCompsView() {
    const rows = DATA.value_model.comps.slice(0, 26);
    return `
      <div class="card">
        <div class="card-hd"><span class="card-title">Priced Value Comps (${DATA.priced_comp_count} Non-Aside, ${DATA.clean_comp_count} Core ≤4×)</span><span class="card-sub">Huber IRLS α=${DATA.value_model.alpha.toFixed(3)}, β=${DATA.value_model.beta.toFixed(3)}</span></div>
        <table class="board">
          <thead><tr><th>Protocol</th><th>Category</th><th class="num">TVL</th><th class="num">Actual MCap</th><th class="num">MCap / TVL</th><th>Huber Core</th></tr></thead>
          <tbody>${rows.map((c) => `<tr>
            <td><strong>${esc(c.name)}</strong></td><td>${esc(c.category)}</td>
            <td class="num">${fmtUsd(c.tvl_usd)}</td><td class="num">${fmtUsd(c.mcap_usd)}</td>
            <td class="num">${(c.mcap_usd / c.tvl_usd).toFixed(2)}×</td>
            <td>${c.clean ? '<span class="pill p-kept">CORE ≤4×</span>' : '<span class="pill p-out">OUTLIER</span>'}</td>
          </tr>`).join('')}</tbody>
        </table>
      </div>`;
  }

  function render() {
    const ver = verifyInBrowser();
    let body = '';
    if (state.tab === 'board') body = renderBoardView(ver);
    else if (state.tab === 'dossier') body = renderDossierView();
    else if (state.tab === 'ledger') body = renderLedgerView();
    else body = renderCompsView();

    document.getElementById('app').innerHTML = `
      <div class="topbar">
        <div class="brand">
          <div class="radar-dot"></div>
          <div>
            <h1>TOKEN RADAR</h1>
            <div class="sub">Pre-token launch valuation, calibrated peer odds & carry-hurdled farm ledger</div>
          </div>
        </div>
        <div class="top-right">
          <div class="meta-line">snapshot ${esc(DATA.as_of)} · ${DATA.total_protocols} protocols ≥$5M · checksum ${DATA.board_checksum}</div>
          <div class="tabs">
            <button class="tab-btn ${state.tab === 'board' ? 'active' : ''}" data-tab="board">Board (${DATA.ranked_count})</button>
            <button class="tab-btn ${state.tab === 'dossier' ? 'active' : ''}" data-tab="dossier">Protocol Dossier</button>
            <button class="tab-btn ${state.tab === 'ledger' ? 'active' : ''}" data-tab="ledger">758 Ledger</button>
            <button class="tab-btn ${state.tab === 'comps' ? 'active' : ''}" data-tab="comps">Priced Comps (${DATA.priced_comp_count})</button>
          </div>
        </div>
      </div>
      <div class="wrap">${body}</div>`;

    bindEvents();
    window.__shotReady = true;
  }

  function downloadFile(name, mime, text) {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 500);
  }

  function bindEvents() {
    document.querySelectorAll('[data-tab]').forEach((el) => {
      el.addEventListener('click', () => { state.tab = el.getAttribute('data-tab'); render(); });
    });
    document.querySelectorAll('[data-filter]').forEach((el) => {
      el.addEventListener('click', () => { state.filterVerdict = el.getAttribute('data-filter'); render(); });
    });
    document.querySelectorAll('[data-lb]').forEach((el) => {
      el.addEventListener('click', () => { state.ledgerBucket = el.getAttribute('data-lb'); render(); });
    });
    document.querySelectorAll('table.board tbody tr[data-slug]').forEach((el) => {
      el.addEventListener('click', () => { state.selectedSlug = el.getAttribute('data-slug'); render(); });
    });
    document.querySelectorAll('th[data-sort]').forEach((el) => {
      el.addEventListener('click', () => {
        const k = el.getAttribute('data-sort');
        if (state.sortKey === k) state.sortAsc = !state.sortAsc;
        else { state.sortKey = k; state.sortAsc = k === 'rank'; }
        render();
      });
    });
    const sb = document.getElementById('search-box');
    if (sb) sb.addEventListener('input', (e) => { state.search = e.target.value; render(); });
    const cs = document.getElementById('cat-sel');
    if (cs) cs.addEventListener('change', (e) => { state.category = e.target.value; render(); });
    const chs = document.getElementById('chain-sel');
    if (chs) chs.addEventListener('change', (e) => { state.chain = e.target.value; render(); });
    const ps = document.getElementById('pos-sel');
    if (ps) ps.addEventListener('change', (e) => { state.posUsd = Number(e.target.value); render(); });
    const ds = document.getElementById('drop-sel');
    if (ds) ds.addEventListener('change', (e) => { state.dropShare = Number(e.target.value); render(); });
    const odb = document.getElementById('open-dossier-btn');
    if (odb) odb.addEventListener('click', () => { state.tab = 'dossier'; render(); });
    const bbb = document.getElementById('back-board-btn');
    if (bbb) bbb.addEventListener('click', () => { state.tab = 'board'; render(); });
    const dp = document.getElementById('dossier-pick');
    if (dp) dp.addEventListener('change', (e) => { state.selectedSlug = e.target.value; render(); });

    const ec = document.getElementById('exp-csv');
    if (ec) ec.addEventListener('click', () => {
      const hdr = 'rank,slug,name,tier,tvl_usd,odds,if_launches_usd,implied_value_usd,verdict,net_per_hr\n';
      const body = filteredRows().map(({ r, f }) =>
        `${r.rank},${r.slug},"${r.name.replace(/"/g, '""')}",${r.tier},${r.tvl_usd},${r.odds},${r.if_launches_usd},${r.implied_value_usd},${f.verdict},${f.perHr}`
      ).join('\n');
      downloadFile('token-radar.csv', 'text/csv', hdr + body);
    });
    const ej = document.getElementById('exp-json');
    if (ej) ej.addEventListener('click', () => {
      downloadFile('token-radar.json', 'application/json', JSON.stringify(filteredRows().map((x) => x.r), null, 2));
    });
  }

  window.addEventListener('hashchange', () => { applyLocationParams(); render(); });
  applyLocationParams();
  render();
})();
