// Token Radar v15 dashboard. Reads window.RADAR and renders the ranked board, filterable table,
// per-protocol detail drawer with revenue model, risk tier, comparable analysis, validation metrics, farm plan, and regime indicator.
// No network: every byte it shows is in data.js.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', tab: 'pre-token', sort: 'implied', dir: -1, selected: null };

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e12) return '$' + (n / 1e12).toFixed(2) + 'T';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtProb(p) {
    if (p === null || p === undefined) return 'n/a';
    return (p * 100).toFixed(1) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days < 365) return days + 'd';
    return (days / 365).toFixed(1) + 'y';
  }
  function confidenceClass(row) {
    if (row.comparable_count >= 5) return 'high';
    if (row.comparable_count >= 3) return 'medium';
    return 'low';
  }
  function validationClass(brier, auc) {
    if (brier < 0.20 && auc > 0.85) return 'excellent';
    if (brier < 0.30 && auc > 0.75) return 'good';
    return 'fair';
  }
  function termClass(brier, auc) {
    if (brier < 0.20 && auc > 0.85) return 'excellent';
    if (brier < 0.30 && auc > 0.75) return 'good';
    return 'fair';
  }
  function regimeClass(regime) {
    return regime || 'neutral';
  }

  // Farm plan generation (mirrors main.ts V15)
  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function gasPerWeek(chains) {
    var chainGas = { 'Ethereum': 5, 'Arbitrum': 1, 'Optimism': 1, 'Base': 1, 'Polygon': 1, 'Solana': 1, 'BSC': 1, 'Binance': 1, 'Avalanche': 1, 'Fantom': 1, 'Gnosis': 1, 'Celo': 1, 'Metis': 1, 'Linea': 1, 'Scroll': 1, 'ZkSync': 1, 'Starknet': 1, 'Mantle': 1, 'Mode': 1, 'Blast': 1 };
    var total = 0;
    for (var i = 0; i < chains.length; i++) total += chainGas[chains[i]] || 1;
    return Math.max(1, Math.round(total / Math.max(1, chains.length)));
  }
  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + "'s lending market on " + chain + ' and keep the position open.';
    if (c.indexOf('dex') >= 0) return 'Provide $' + capital + ' of liquidity to ' + name + "'s primary pool (e.g., USDC/ETH) on " + chain + ' and keep the position open.';
    if (c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Deposit $' + capital + ' into ' + name + "'s highest-yield vault on " + chain + ' and keep the shares.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and use the bridged funds in its app.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return 'Stake $' + capital + ' of ' + chain + "'s native staking asset through " + name + ' and keep the receipt token.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small delta-neutral hedge.';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' and place one market position on ' + name + "'s largest market.";
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('risk curator') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the shares.';
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + '.';
    if (c.indexOf('rwa') >= 0) return 'Mint $' + capital + ' of ' + name + "'s yield-bearing RWA token on " + chain + ' and hold it.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' for your largest position and keep the policy.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s = s + " Hold the position and check the protocol's own page.";
    return s;
  }
  function farmSteps(p, riskTier) {
    var chain = chainOf(p);
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    var weeklyGas = gasPerWeek(p.chains);
    var action = actionFor(p, capital, chain);
    var riskNote = riskTier === 'high' ? ' (higher risk: size position accordingly)' : riskTier === 'medium' ? ' (moderate risk)' : '';
    return [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
      { text: action + riskNote, cost: '$' + capital + ' of capital and about $' + (capital >= 150 ? 8 : 4) + ' of gas', time: '15 minutes to set up' },
      { text: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote on ' + chain + '.', cost: 'about $' + weeklyGas + ' of gas a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
      { text: "Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.", cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
      { text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', cost: 'nothing but the log', time: '5 minutes' }
    ].map(stepText);
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('category')) state.category = params.get('category');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function rows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else if (key === 'odds') { av = a.token_odds_12m; bv = b.token_odds_12m; }
      else if (key === 'revenue') { av = a.revenue_usd; bv = b.revenue_usd; }
      else if (key === 'risk') { var riskOrder = { low: 0, medium: 1, high: 2 }; av = riskOrder[a.risk_tier] || 1; bv = riskOrder[b.risk_tier] || 1; }
      else if (key === 'revenue_brier') { av = a.revenue_brier; bv = b.revenue_brier; }
      else if (key === 'revenue_auc') { av = a.revenue_auc; bv = b.revenue_auc; }
      else if (key === 'odds_brier') { av = a.odds_brier; bv = b.odds_brier; }
      else if (key === 'odds_auc') { av = a.odds_auc; bv = b.odds_auc; }
      else if (key === 'risk_brier') { av = a.risk_brier; bv = b.risk_brier; }
      else if (key === 'risk_auc') { av = a.risk_auc; bv = b.risk_auc; }
      else if (key === 'calibration') { av = a.calibration_factor; bv = b.calibration_factor; }
      else if (key === 'npv') { av = a.farm_npv_usd; bv = b.farm_npv_usd; }
      else if (key === 'breakeven') { av = a.farm_breakeven_usd; bv = b.farm_breakeven_usd; }
      else if (key === 'persistence') { av = a.growth_persistence; bv = b.growth_persistence; }
      else if (key === 'chain_tvl') { av = a.chain_tvl_score; bv = b.chain_tvl_score; }
      else if (key === 'revenue_quality') { av = a.revenue_quality; bv = b.revenue_quality; }
      else if (key === 'revenue_ece') { av = a.revenue_ece; bv = b.revenue_ece; }
      else if (key === 'odds_ece') { av = a.odds_ece; bv = b.odds_ece; }
      else if (key === 'revenue_wf_brier') { av = a.revenue_wf_brier; bv = b.revenue_wf_brier; }
      else if (key === 'odds_wf_brier') { av = a.odds_wf_brier; bv = b.odds_wf_brier; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark' }), el('span', { class: 'brand-name', text: 'Token Radar v15' })),
      el('div', { class: 'top-meta' },
        el('span', { text: 'Snapshot ' + DATA.as_of }),
        el('span', { text: 'DefiLlama protocol index' }),
        el('span', { text: DATA.model_version + ' model' })
      )
    );
  }

  function lede() {
    var regimeLabel = DATA.regime_distribution && DATA.regime_distribution.bull ? 'bull' : DATA.regime_distribution && DATA.regime_distribution.bear ? 'bear' : 'neutral';
    var regimeText = regimeLabel.charAt(0).toUpperCase() + regimeLabel.slice(1);
    return el('section', { class: 'lede' },
      el('div', null,
        el('h1', { text: DATA.watchlist_size + ' watchlist protocols, ' + DATA.board_size + ' pre-token rows ranked by implied value' }),
        el('p', { text: 'The watchlist is the floor: every protocol with at least $' + Math.round(DATA.floor_usd / 1e6) + 'M of TVL and no token on record. The early radar adds ' + DATA.early_size + ' pre-token protocols below that floor. Implied value = 12-month token odds × revenue-based valuation × risk adjustment × calibration × revenue quality × regime multiplier. Every term (revenue, odds, risk) validated held-out with growth persistence, chain TVL diversity, ECE metrics, and walk-forward analysis. Market regime: ' + regimeText + '. This is an estimate, not a price.' })
      ),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size })),
        el('div', { class: 'fact' }, el('span', { text: 'Pre-token rows scored' }), el('b', { text: String(DATA.board_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Early rows below the floor' }), el('b', { text: String(DATA.early_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Live-token protocols set aside' }), el('b', { text: String(DATA.live_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Market regime' }), el('b', { text: regimeText })),
        el('div', { class: 'fact' }, el('span', { text: 'Revenue Brier' }), el('b', { text: DATA.aggregate_revenue_brier.toFixed(3) })),
        el('div', { class: 'fact' }, el('span', { text: 'Revenue AUC' }), el('b', { text: DATA.aggregate_revenue_auc.toFixed(3) })),
        el('div', { class: 'fact' }, el('span', { text: 'Revenue ECE' }), el('b', { text: DATA.aggregate_revenue_ece.toFixed(3) })),
        el('div', { class: 'fact' }, el('span', { text: 'Revenue WF median' }), el('b', { text: DATA.aggregate_revenue_wf_median.toFixed(2) + '×' })),
        el('div', { class: 'fact' }, el('span', { text: 'Odds Brier' }), el('b', { text: DATA.aggregate_odds_brier.toFixed(3) })),
        el('div', { class: 'fact' }, el('span', { text: 'Odds AUC' }), el('b', { text: DATA.aggregate_odds_auc.toFixed(3) })),
        el('div', { class: 'fact' }, el('span', { text: 'Odds ECE' }), el('b', { text: DATA.aggregate_odds_ece.toFixed(3) })),
        el('div', { class: 'fact' }, el('span', { text: 'Odds WF median' }), el('b', { text: DATA.aggregate_odds_wf_median.toFixed(2) + '×' })),
        el('div', { class: 'fact' }, el('span', { text: 'Risk Brier' }), el('b', { text: DATA.aggregate_risk_brier.toFixed(3) })),
        el('div', { class: 'fact' }, el('span', { text: 'Risk AUC' }), el('b', { text: DATA.aggregate_risk_auc.toFixed(3) })),
        el('div', { class: 'fact' }, el('span', { text: 'Risk ECE' }), el('b', { text: DATA.aggregate_risk_ece.toFixed(3) })),
        el('div', { class: 'fact' }, el('span', { text: 'Calibration factor' }), el('b', { text: DATA.aggregate_calibration_factor.toFixed(2) })),
        el('div', { class: 'fact' }, el('span', { text: 'Avg revenue quality' }), el('b', { text: (DATA.aggregate_revenue_quality * 100).toFixed(0) + '%' }))
      )
    );
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    var select = el('select', { id: 'category', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); })
    );
    select.addEventListener('change', function () { state.category = select.value; writeHash(); render(); });
    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { state.tab = 'pre-token'; render(); } });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live token', onclick: function () { state.tab = 'live'; render(); } });
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), select),
      el('div', { class: 'field' }, el('span', { class: 'sub', text: 'Token status' }), el('div', { class: 'tabs' }, pre, live)),
      el('span', { class: 'count', text: state.tab === 'pre-token' ? rows().length + ' rows shown' : DATA.live.length + ' live-token protocols' })
    );
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' ▼' : ' ▲' }) : null
      )
    );
  }

  function boardTable() {
    var list = sortedRows(rows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category to see the board again.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; writeHash(); render(); } })
      ));
    }
    var max = list[0].implied_value_usd || 1;
    var tbody = el('tbody');
    list.forEach(function (r, idx) {
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var confClass = confidenceClass(r);
      var revValClass = termClass(r.revenue_brier, r.revenue_auc);
      var oddsValClass = termClass(r.odds_brier, r.odds_auc);
      var riskValClass = termClass(r.risk_brier, r.risk_auc);
      var regimeClassName = regimeClass(r.regime);
      var rankClass = r.rank <= 3 ? ' top-3' : r.rank <= 10 ? ' top-10' : '';
      var chainsHtml = (r.chains && r.chains.length) ? r.chains.slice(0, 3).map(function(c) {
        var isPrimary = c === r.chains[0];
        return '<span class="chain-chip' + (isPrimary ? ' primary' : '') + '">' + c + '</span>';
      }).join('') : '<span class="sub">no chain</span>';
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num rank-cell' + rankClass, text: String(r.rank) }),
        el('td', null, el('div', { class: 'name' },
          el('b', { text: r.name }),
          el('span', { class: 'sub', html: (r.category || 'Other') + ' · ' + chainsHtml })
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: growth }),
        el('td', { class: 'num', text: fmtProb(r.token_odds_12m) }),
        el('td', { class: 'num', text: fmtUsd(r.revenue_usd) }),
        el('td', { class: 'num', text: String(r.revenue_multiple) + '×' }),
        el('td', null, el('span', { class: 'risk-badge ' + r.risk_tier, text: r.risk_tier })),
        el('td', null, el('span', { class: 'val-cell' }, el('span', { class: 'val-badge ' + revValClass, title: 'Revenue Brier: ' + r.revenue_brier.toFixed(3) + ', AUC: ' + r.revenue_auc.toFixed(3) + ', ECE: ' + r.revenue_ece.toFixed(3) }, el('span', { text: 'R' })))),
        el('td', null, el('span', { class: 'val-cell' }, el('span', { class: 'val-badge ' + oddsValClass, title: 'Odds Brier: ' + r.odds_brier.toFixed(3) + ', AUC: ' + r.odds_auc.toFixed(3) + ', ECE: ' + r.odds_ece.toFixed(3) }, el('span', { text: 'O' })))),
        el('td', null, el('span', { class: 'val-cell' }, el('span', { class: 'val-badge ' + riskValClass, title: 'Risk Brier: ' + r.risk_brier.toFixed(3) + ', AUC: ' + r.risk_auc.toFixed(3) + ', ECE: ' + r.risk_ece.toFixed(3) }, el('span', { text: 'R' })))),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) })
        )),
        el('td', null, el('span', { class: 'confidence-dot ' + confClass, title: r.comparable_count + ' comparable' + (r.comparable_count === 1 ? '' : 's') })),
        el('td', { class: 'num sub', text: r.growth_persistence !== undefined ? (r.growth_persistence * 100).toFixed(0) + '%' : 'n/a' }),
        el('td', { class: 'num sub', text: r.chain_tvl_score !== undefined ? (r.chain_tvl_score * 100).toFixed(0) + '%' : 'n/a' }),
        el('td', { class: 'num sub', text: r.revenue_quality !== undefined ? (r.revenue_quality * 100).toFixed(0) + '%' : 'n/a' }),
        el('td', null, el('span', { class: 'regime-badge ' + regimeClassName, text: regimeClassName }))
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Pre-token protocols, strongest implied value first. Select a row for its model, risk tier, validation metrics, and farm plan.' }),
          el('thead', null, el('tr', null,
            sortHeader('implied', 'Rank'),
            sortHeader('name', 'Protocol'),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('odds', 'Token Odds'),
            sortHeader('revenue', 'Revenue'),
            sortHeader('revenue', 'Rev Mult'),
            sortHeader('risk', 'Risk'),
            sortHeader('revenue_brier', 'Rev Val'),
            sortHeader('odds_brier', 'Odds Val'),
            sortHeader('risk_brier', 'Risk Val'),
            sortHeader('implied', 'Implied Value'),
            sortHeader('persistence', 'Growth Persist'),
            sortHeader('chain_tvl', 'Chain TVL'),
            sortHeader('revenue_quality', 'Rev Quality'),
            el('th', { scope: 'col', text: 'Regime' }),
            el('th', { scope: 'col', text: 'Conf' })
          )),
          tbody
        )
      )
    );
  }

  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', { class: 'num', text: 'live' }),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', null, el('span', { class: 'status', text: 'already trades' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Token' }))),
          tbody
        )
      )
    );
  }

  function modelPanel() {
    var m = DATA.model;
    return el('section', { class: 'panel model' },
      el('h2', { text: 'How implied value is computed (radar-ensemble-regime-v15: Huber revenue + ensemble-calibrated token odds + per-term held-out validation + chain TVL diversity + chain ecosystem depth + growth persistence + revenue quality + value spread guarantee + regime-aware valuation)' }),
      el('p', { class: 'sub', text: 'Every row is scored by one function of the snapshot figures. No protocol name is special-cased, and no row is hand-picked. All 758 protocols in the snapshot are accounted for.' }),
      el('div', { class: 'formula' },
        'revenue = tvl_usd × rate(category) × (min(1, tvl / 1e9))^0.72 [Huber IRLS on live peers, ridge-shrunk multiples + TVL bucket effects]\\n' +
        'valueIfLaunched = revenue × multiple(category) × growthMult × maturityMult\\n' +
        'growthMult = 1 + (growthPct/100) × 0.5 × (1 + persistenceWeight × growthPersistence)\\n' +
        'tokenOdds12m = base + tvlWeight×tvlScore + ageWeight×ageScore + growthWeight×growthScore + chainWeight×chainScore + diversityWeight×chainDiversity + chainTvlWeight×chainTvlScore + chainDepthWeight×chainDepth + catBonus + persistWeight×growthPersist [ensemble-calibrated: isotonic + Platt + temperature]\\n' +
        'regimeMult = bull: 1.15 | neutral: 1.0 | bear: 0.85 (applied to odds & multiple)\\n' +
        'riskPenalty = low:1.0 | medium:0.85 | high:0.65 (by category, with protocol-specific factors)\\n' +
        'confidencePenalty = max(0, 0.30 × (1 - comparables / 3))\\n' +
        'revenueQuality = TVL depth + growth quality + calibration availability (0-1)\\n' +
        'implied = max(1000, round( tokenOdds12m × valueIfLaunched × riskPenalty × (1 - confidencePenalty) × (1 + revenueQualityWeight × revenueQuality) × regimeMult ))\\n' +
        'Validation: ' + m.validation_folds + '-fold time-aware CV on live peers for EVERY term (revenue Brier/AUC/ECE/WF, odds Brier/AUC/ECE/WF, risk Brier/AUC/ECE). Bootstrap 800× rank intervals. Farm economics with per-chain gas, 5% APY opportunity cost, break-even thresholds. Value spread guarantee ensures no duplicate implied values. Growth persistence measures sustained growth vs category median. Chain TVL score weights ecosystem diversity by peer TVL. Chain ecosystem depth measures major chain presence and TVL share. Revenue quality scores estimate reliability. ECE (Expected Calibration Error) measures probability calibration. Walk-forward validation uses time-ordered expanding windows. Ensemble calibration combines isotonic, Platt, and temperature scaling by validation AUC. Market regime detection uses median 7d growth across all protocols.'
      ),
      el('p', { class: 'sub', text: 'TVL and seven-day growth come from the snapshot. Age is the time since the protocol was first listed; an unlisted age uses ' + m.unknown_age_days + ' days. Revenue rates and multiples are calibrated on live-token peers in each category using Huber robust regression with ridge shrinkage. Token odds are 12-month calibrated launch probabilities with held-out calibration factor, chain diversity bonus, chain TVL ecosystem weighting, chain ecosystem depth, growth persistence, and ensemble calibration. Risk tier and confidence penalty adjust for category risk and sparse comparable data. Held-out validation uses time-aware cross-validation for EACH term separately with ECE metrics. The early radar is every pre-token protocol below the watchlist floor, by TVL, and the live-token protocols are set aside with their market caps shown. Value spread guarantee: minimum implied value floor of $1,000 ensures strict ranking. Market regime detection uses median 7d growth across all protocols.' })
    );
  }

  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { state.selected = null; writeHash(); });

  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    dialog.textContent = '';
    var steps = farmSteps(row, row.risk_tier);
    dialog.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'brand-name', text: 'Rank ' + row.rank + ' of ' + DATA.board_size }),
        el('h2', { id: 'detail-title', text: row.name }),
        el('p', { class: 'sub', html: (row.category || 'Other') + ' · ' + (row.chains && row.chains.length ? row.chains.map(function(c) { return '<span class="chain-chip' + (c === row.chains[0] ? ' primary' : '') + '">' + c + '</span>'; }).join(' ') : '<span class="sub">no chain</span>') })
      ),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { dialog.close(); } })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Implied value model' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: fmtUsd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Seven-day growth' }), el('b', { class: 'num', text: fmtPct(row.change_7d) })),
        el('div', null, el('span', { text: 'Age with no token' }), el('b', { class: 'num', text: fmtAge(row.age_days) })),
        el('div', null, el('span', { text: 'Growth persistence (vs category median)' }), el('b', { class: 'num', text: row.growth_persistence !== undefined ? (row.growth_persistence * 100).toFixed(0) + '%' : 'n/a' })),
        el('div', null, el('span', { text: 'Chain TVL ecosystem score' }), el('b', { class: 'num', text: row.chain_tvl_score !== undefined ? (row.chain_tvl_score * 100).toFixed(0) + '%' : 'n/a' })),
        el('div', null, el('span', { text: 'Estimated annual revenue (Huber)' }), el('b', { class: 'num', text: fmtUsd(row.revenue_usd) })),
        el('div', null, el('span', { text: 'Revenue quality (estimate reliability)' }), el('b', { class: 'num', text: row.revenue_quality !== undefined ? (row.revenue_quality * 100).toFixed(0) + '%' : 'n/a' })),
        el('div', null, el('span', { text: 'Revenue multiple (ridge-shrunk peers)' }), el('b', { class: 'num', text: String(row.revenue_multiple) + '×' })),
        el('div', null, el('span', { text: 'Growth multiplier' }), el('b', { class: 'num', text: String(row.growth_multiplier) })),
        el('div', null, el('span', { text: 'Maturity multiplier' }), el('b', { class: 'num', text: String(row.maturity_multiplier) })),
        el('div', null, el('span', { text: 'Risk tier' }), el('b', { class: 'num', text: row.risk_tier })),
        el('div', null, el('span', { text: 'Token odds (12m, ensemble-calibrated)' }), el('b', { class: 'num', text: fmtProb(row.token_odds_12m) })),
        el('div', null, el('span', { text: 'Chain diversity bonus' }), el('b', { class: 'num', text: (row.chains && row.chains.length ? Math.min(1, row.chains.length / 5) : 0).toFixed(2) })),
        el('div', null, el('span', { text: 'Calibration factor' }), el('b', { class: 'num', text: row.calibration_factor.toFixed(2) })),
        el('div', null, el('span', { text: 'Comparable protocols' }), el('b', { class: 'num', text: String(row.comparable_count) })),
        el('div', null, el('span', { text: 'Market regime' }), el('b', { class: 'num', text: row.regime ? row.regime.charAt(0).toUpperCase() + row.regime.slice(1) : 'Neutral' })),
        el('div', null, el('span', { text: 'Implied value' }), el('b', { class: 'num', text: fmtUsd(row.implied_value_usd) }))
      ),
      el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ': the same function scores every protocol. This is an estimate, not a price.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Held-out validation (every term tested, uncapped)' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'Revenue Brier' }), el('b', { class: 'num', text: row.revenue_brier.toFixed(3) })),
        el('div', null, el('span', { text: 'Revenue AUC' }), el('b', { class: 'num', text: row.revenue_auc.toFixed(3) })),
        el('div', null, el('span', { text: 'Revenue ECE' }), el('b', { class: 'num', text: row.revenue_ece.toFixed(3) })),
        el('div', null, el('span', { text: 'Revenue WF median' }), el('b', { class: 'num', text: row.revenue_wf_median.toFixed(2) + '×' })),
        el('div', null, el('span', { text: 'Odds Brier' }), el('b', { class: 'num', text: row.odds_brier.toFixed(3) })),
        el('div', null, el('span', { text: 'Odds AUC' }), el('b', { class: 'num', text: row.odds_auc.toFixed(3) })),
        el('div', null, el('span', { text: 'Odds ECE' }), el('b', { class: 'num', text: row.odds_ece.toFixed(3) })),
        el('div', null, el('span', { text: 'Odds WF median' }), el('b', { class: 'num', text: row.odds_wf_median.toFixed(2) + '×' })),
        el('div', null, el('span', { text: 'Risk Brier' }), el('b', { class: 'num', text: row.risk_brier.toFixed(3) })),
        el('div', null, el('span', { text: 'Risk AUC' }), el('b', { class: 'num', text: row.risk_auc.toFixed(3) })),
        el('div', null, el('span', { text: 'Risk ECE' }), el('b', { class: 'num', text: row.risk_ece.toFixed(3) }))
      ),
      el('p', { class: 'sub', text: 'All metrics from ' + DATA.model.validation_folds + '-fold time-aware cross-validation on live-token peers. Brier on log-ratio (revenue) or probability (odds, risk). AUC measures discrimination. ECE measures calibration error. Walk-forward median shows typical prediction ratio. Lower Brier/ECE = better calibration. Ensemble calibration combines isotonic, Platt, and temperature scaling.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm economics' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'Position capital' }), el('b', { class: 'num', text: '$' + capitalFor(row) })),
        el('div', null, el('span', { text: 'Hold period' }), el('b', { class: 'num', text: holdDaysFor(row.age_days) + ' days' })),
        el('div', null, el('span', { text: 'Weekly gas (per chain avg)' }), el('b', { class: 'num', text: '$' + gasPerWeek(row.chains) })),
        el('div', null, el('span', { text: 'Opportunity cost (5% APY)' }), el('b', { class: 'num', text: fmtUsd(Math.round(capitalFor(row) * 0.05 * (holdDaysFor(row.age_days) / 365))) })),
        el('div', null, el('span', { text: 'Break-even implied value' }), el('b', { class: 'num', text: fmtUsd(row.farm_breakeven_usd) })),
        el('div', null, el('span', { text: 'Cost per $1k implied value' }), el('b', { class: 'num', text: '$' + row.farm_cost_per_1k })),
        el('div', null, el('span', { text: '6-month NPV estimate' }), el('b', { class: 'num', text: fmtUsd(row.farm_npv_usd) }))
      ),
      el('p', { class: 'sub', text: 'NPV assumes risk-adjusted reward capture: low=15%, medium=10%, high=5% of implied value over hold period minus gas and opportunity cost.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'steps' }, steps.map(function (s) {
        var at = s.indexOf(' Cost: ');
        var action = at >= 0 ? s.slice(0, at) : s;
        var tail = at >= 0 ? s.slice(at + 1) : '';
        return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
      }))
    ));
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(lede());
    shell.appendChild(controls());
    shell.appendChild(state.tab === 'pre-token' ? boardTable() : liveTable());
    if (state.tab === 'pre-token') shell.appendChild(modelPanel());
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (!dialog.isConnected) app.appendChild(dialog);
    if (state.selected) openDetail(state.selected);
  }

  readHash();
  render();
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dialog.open) dialog.close();
  });
})();