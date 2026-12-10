import { dossier } from "./dossier.js";

const state = {
  board: [...dossier.board],
  detail: dossier.detail,
  filtered: [],
  view: "board",
  search: "",
  categoryFilter: "",
  verdictFilter: "",
  sortBy: "implied",
  sortDir: "desc",
  watchlistOnly: false,
  page: 1,
  pageSize: 50,
  selectedSlug: null
};

const elements = {
  boardBody: document.getElementById("board-body"),
  filteredBody: document.getElementById("filtered-body"),
  detailContent: document.getElementById("detail-content"),
  search: document.getElementById("search"),
  filterCategory: document.getElementById("filter-category"),
  filterVerdict: document.getElementById("filter-verdict"),
  sortBy: document.getElementById("sort-by"),
  btnWatchlist: document.getElementById("btn-watchlist"),
  btnReset: document.getElementById("btn-reset"),
  btnBack: document.getElementById("back-board"),
  btnBackFiltered: document.getElementById("back-filtered"),
  btnPrev: document.getElementById("prev-page"),
  btnNext: document.getElementById("next-page"),
  pageInfo: document.getElementById("page-info"),
  statProtocols: document.getElementById("stat-protocols"),
  statWatchlist: document.getElementById("stat-watchlist"),
  statUpdated: document.getElementById("stat-updated"),
  boardView: document.getElementById("board-view"),
  detailView: document.getElementById("detail-view"),
  filteredView: document.getElementById("filtered-view"),
  filteredTitle: document.getElementById("filtered-title"),
  rowTemplate: document.getElementById("row-template")
};

const VERDICT_COLORS = {
  profitable: { bg: "var(--accent-dim)", fg: "var(--accent)", border: "var(--accent)" },
  marginal: { bg: "var(--warn-dim)", fg: "var(--warn)", border: "var(--warn)" },
  avoid: { bg: "var(--danger-dim)", fg: "var(--danger)", border: "var(--danger)" }
};

function fmtNum(n) {
  if (n >= 1e9) return (n / 1e9).toFixed(2) + "B";
  if (n >= 1e6) return (n / 1e6).toFixed(2) + "M";
  if (n >= 1e3) return (n / 1e3).toFixed(1) + "K";
  return n.toLocaleString();
}

function fmtPct(n) {
  const sign = n > 0 ? "+" : "";
  return sign + n.toFixed(2) + "%";
}

function getFarmVerdict(evPerHour) {
  if (evPerHour > 100) return "profitable";
  if (evPerHour > 10) return "marginal";
  return "avoid";
}

function renderRow(row, isDetail = false) {
  const tpl = elements.rowTemplate.content.cloneNode(true);
  const tr = tpl.querySelector(".protocol-row");
  tr.dataset.slug = row.slug;

  if (isDetail) {
    tr.classList.add("selected");
  }

  tr.querySelector(".col-rank").textContent = row.rank;
  tr.querySelector(".protocol-name").textContent = row.name;
  tr.querySelector(".protocol-slug").textContent = row.slug;
  tr.querySelector(".col-category").textContent = row.category;
  tr.querySelector(".col-tvl").textContent = "$" + fmtNum(row.tvl);

  const growthEl = tr.querySelector(".col-growth");
  growthEl.textContent = fmtPct(row.change_7d);
  growthEl.classList.toggle("positive", row.change_7d > 0);
  growthEl.classList.toggle("negative", row.change_7d < 0);

  tr.querySelector(".implied-main").textContent = "$" + fmtNum(row.implied_value_usd);
  tr.querySelector(".implied-range").textContent = "$" + fmtNum(row.implied_value_low) + " – $" + fmtNum(row.implied_value_high);

  tr.querySelector(".odds-main").textContent = row.peer_odds_pct.toFixed(2) + "%";
  tr.querySelector(".odds-range").textContent = row.rank_low + "–" + row.rank_high + " rank CI";

  const farmEl = tr.querySelector(".col-farm");
  const ev = row.farm_ev_per_hour || 0;
  farmEl.textContent = ev > 0 ? "$" + fmtNum(ev) + "/hr" : "—";
  farmEl.style.color = ev > 100 ? "var(--accent)" : ev > 10 ? "var(--warn)" : "var(--fg-muted)";

  const badge = tr.querySelector(".verdict-badge");
  const verdict = getFarmVerdict(ev);
  badge.textContent = verdict.charAt(0).toUpperCase() + verdict.slice(1);
  badge.className = "verdict-badge " + verdict;

  tr.addEventListener("click", () => showDetail(row.slug));
  return tr;
}

function renderBoard() {
  const filtered = getFilteredBoard();
  const totalPages = Math.ceil(filtered.length / state.pageSize) || 1;
  state.page = Math.min(state.page, totalPages);
  const start = (state.page - 1) * state.pageSize;
  const pageRows = filtered.slice(start, start + state.pageSize);

  elements.boardBody.innerHTML = "";
  pageRows.forEach(row => elements.boardBody.appendChild(renderRow(row, row.slug === state.selectedSlug)));

  elements.pageInfo.textContent = `Page ${state.page} / ${totalPages} (${filtered.length} protocols)`;
  elements.btnPrev.disabled = state.page <= 1;
  elements.btnNext.disabled = state.page >= totalPages;

  updateSortHeaders();
}

function renderFiltered() {
  elements.filteredBody.innerHTML = "";
  state.filtered.forEach(row => elements.filteredBody.appendChild(renderRow(row)));
}

function getFilteredBoard() {
  let rows = [...state.board];

  if (state.search) {
    const q = state.search.toLowerCase();
    rows = rows.filter(r =>
      r.name.toLowerCase().includes(q) ||
      r.slug.toLowerCase().includes(q) ||
      r.category.toLowerCase().includes(q)
    );
  }

  if (state.categoryFilter) {
    rows = rows.filter(r => r.category === state.categoryFilter);
  }

  if (state.verdictFilter) {
    rows = rows.filter(r => getFarmVerdict(r.farm_ev_per_hour || 0) === state.verdictFilter);
  }

  if (state.watchlistOnly) {
    const watchSet = new Set(dossier.watchlist);
    rows = rows.filter(r => watchSet.has(r.slug));
  }

  rows.sort((a, b) => {
    let av = a[state.sortBy], bv = b[state.sortBy];
    if (state.sortBy === "implied") { av = a.implied_value_usd; bv = b.implied_value_usd; }
    if (state.sortBy === "tvl") { av = a.tvl; bv = b.tvl; }
    if (state.sortBy === "growth") { av = a.change_7d; bv = b.change_7d; }
    if (state.sortBy === "odds") { av = a.peer_odds_pct; bv = b.peer_odds_pct; }
    if (state.sortBy === "farm") { av = a.farm_ev_per_hour || 0; bv = b.farm_ev_per_hour || 0; }
    if (state.sortBy === "rank") { av = a.rank; bv = b.rank; }
    if (typeof av === "string") { av = av.toLowerCase(); bv = bv.toLowerCase(); }
    const cmp = av < bv ? -1 : av > bv ? 1 : 0;
    return state.sortDir === "desc" ? -cmp : cmp;
  });

  rows.forEach((r, i) => r.rank = i + 1);
  return rows;
}

function updateSortHeaders() {
  document.querySelectorAll(".board th[data-sort]").forEach(th => {
    th.classList.remove("sorted-asc", "sorted-desc");
    if (th.dataset.sort === state.sortBy) {
      th.classList.add(state.sortDir === "asc" ? "sorted-asc" : "sorted-desc");
    }
  });
}

function showDetail(slug) {
  const detail = state.detail[slug];
  if (!detail) return;

  state.selectedSlug = slug;
  state.view = "detail";
  switchView("detail");
  renderBoard();

  elements.detailContent.innerHTML = `
    <div class="detail">
      <aside class="detail-card">
        <header class="detail-header">
          <div>
            <h1 class="detail-name">${detail.name}</h1>
            <div class="detail-meta">
              <span>${detail.category}</span>
              <span>${detail.chains.join(" · ")}</span>
              <span>${detail.age_days} days since listing</span>
            </div>
          </div>
          <span class="detail-tag">${detail.verdict?.charAt(0).toUpperCase() + detail.verdict?.slice(1) || "—"}</span>
        </header>

        <section class="detail-section">
          <h3>Implied Valuation</h3>
          <div class="value-grid">
            <div class="value-item">
              <div class="value-label">Implied Value</div>
              <div class="value-data">$${fmtNum(detail.implied_value_usd)}</div>
            </div>
            <div class="value-item">
              <div class="value-label">90% CI</div>
              <div class="value-data">$${fmtNum(detail.implied_value_low)} – $${fmtNum(detail.implied_value_high)}</div>
            </div>
            <div class="value-item">
              <div class="value-label">Rank</div>
              <div class="value-data">#${detail.rank} (${detail.rank_low}–${detail.rank_high})</div>
            </div>
            <div class="value-item">
              <div class="value-label">Launch Odds</div>
              <div class="value-data info">${detail.peer_odds_pct.toFixed(2)}% (${detail.peer_odds_low.toFixed(1)}–${detail.peer_odds_high.toFixed(1)}%)</div>
            </div>
            <div class="value-item">
              <div class="value-label">TVL</div>
              <div class="value-data">$${fmtNum(detail.tvl_usd)}</div>
            </div>
            <div class="value-item">
              <div class="value-label">7d Growth</div>
              <div class="value-data ${detail.change_7d > 0 ? "positive" : "negative"}">${fmtPct(detail.change_7d)}</div>
            </div>
          </div>
        </section>

        <section class="detail-section">
          <h3>Value Components</h3>
          <div class="value-grid">
            ${Object.entries(detail.value_components).map(([k, v]) => `
              <div class="value-item">
                <div class="value-label">${k.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase())}</div>
                <div class="value-data">${v.toFixed(2)}x</div>
              </div>
            `).join("")}
          </div>
        </section>

        <section class="detail-section">
          <h3>Farm Plan</h3>
          <div class="farm-plan">
            ${detail.farm_plan.steps.map(step => `
              <div class="farm-step">
                <span class="step-action">${step.action}</span>
                <div class="step-metrics">
                  <span class="step-metric">Cost: $${step.cost_usd.toLocaleString()}</span>
                  <span class="step-metric">Time: ${step.time_hours}h</span>
                  <span class="step-metric">Exp. Reward: $${fmtNum(step.expected_reward_usd)}</span>
                  <span class="step-conf ${step.confidence > 0.7 ? "high" : step.confidence > 0.4 ? "med" : "low"}" title="Confidence: ${Math.round(step.confidence * 100)}%"></span>
                </div>
              </div>
            `).join("")}
            <div class="farm-summary">
              <div class="farm-summary-item">
                <span class="farm-summary-label">Net EV/hr</span>
                <span class="farm-summary-value ${detail.farm_plan.verdict}">$${detail.farm_plan.net_ev_per_hour.toFixed(0)}</span>
              </div>
              <div class="farm-summary-item">
                <span class="farm-summary-label">Total Cost</span>
                <span class="farm-summary-value">$${detail.farm_plan.total_cost_usd.toLocaleString()}</span>
              </div>
              <div class="farm-summary-item">
                <span class="farm-summary-label">Total Time</span>
                <span class="farm-summary-value">${detail.farm_plan.total_time_hours}h</span>
              </div>
              <div class="farm-summary-item">
                <span class="farm-summary-label">Verdict</span>
                <span class="farm-summary-value ${detail.farm_plan.verdict}">${detail.farm_plan.verdict.charAt(0).toUpperCase() + detail.farm_plan.verdict.slice(1)}</span>
              </div>
            </div>
          </div>
        </section>
      </aside>

      <div class="detail-main">
        <section class="detail-panel">
          <h3>Evidence Strip</h3>
          <div class="evidence-list">
            ${detail.evidence.map(e => `
              <div class="evidence-item">
                <span class="evidence-label">${e.label}</span>
                <span class="evidence-value">${e.value}</span>
                <span class="evidence-source">${e.source}</span>
              </div>
            `).join("")}
          </div>
        </section>
      </div>
    </div>
  `;
}

function showFiltered(title, rows) {
  state.filtered = rows;
  state.view = "filtered";
  switchView("filtered");
  elements.filteredTitle.textContent = title;
  renderFiltered();
}

function switchView(view) {
  ["boardView", "detailView", "filteredView"].forEach(v => {
    elements[v].classList.toggle("hidden", v !== view + "View");
    elements[v].setAttribute("aria-hidden", v !== view + "View");
  });
}

function updateStats() {
  elements.statProtocols.textContent = `${state.board.length} protocols`;
  elements.statWatchlist.textContent = `${dossier.watchlist.length} watchlist`;
  elements.statUpdated.textContent = `Updated 2026-11-14`;
}

function populateCategories() {
  const cats = [...new Set(state.board.map(r => r.category))].sort();
  elements.filterCategory.innerHTML = '<option value="">All Categories</option>' +
    cats.map(c => `<option value="${c}">${c}</option>`).join("");
}

function handleSearch() {
  state.search = elements.search.value.trim();
  state.page = 1;
  renderBoard();
}

function handleCategoryFilter() {
  state.categoryFilter = elements.filterCategory.value;
  state.page = 1;
  renderBoard();
}

function handleVerdictFilter() {
  state.verdictFilter = elements.filterVerdict.value;
  state.page = 1;
  renderBoard();
}

function handleSort() {
  const [col, dir] = elements.sortBy.value.split("-");
  state.sortBy = col;
  state.sortDir = dir || "desc";
  renderBoard();
}

function handleWatchlist() {
  state.watchlistOnly = !state.watchlistOnly;
  elements.btnWatchlist.classList.toggle("primary", state.watchlistOnly);
  elements.btnWatchlist.classList.toggle("secondary", !state.watchlistOnly);
  state.page = 1;
  renderBoard();
}

function handleReset() {
  state.search = "";
  state.categoryFilter = "";
  state.verdictFilter = "";
  state.watchlistOnly = false;
  state.sortBy = "implied";
  state.sortDir = "desc";
  state.page = 1;
  elements.search.value = "";
  elements.filterCategory.value = "";
  elements.filterVerdict.value = "";
  elements.sortBy.value = "implied";
  elements.btnWatchlist.classList.remove("primary");
  elements.btnWatchlist.classList.add("secondary");
  renderBoard();
}

function handlePrevPage() {
  if (state.page > 1) { state.page--; renderBoard(); }
}

function handleNextPage() {
  const filtered = getFilteredBoard();
  const totalPages = Math.ceil(filtered.length / state.pageSize) || 1;
  if (state.page < totalPages) { state.page++; renderBoard(); }
}

function handleBackBoard() {
  state.selectedSlug = null;
  state.view = "board";
  switchView("board");
  renderBoard();
}

function init() {
  updateStats();
  populateCategories();
  renderBoard();

  elements.search.addEventListener("input", handleSearch);
  elements.filterCategory.addEventListener("change", handleCategoryFilter);
  elements.filterVerdict.addEventListener("change", handleVerdictFilter);
  elements.sortBy.addEventListener("change", handleSort);
  elements.btnWatchlist.addEventListener("click", handleWatchlist);
  elements.btnReset.addEventListener("click", handleReset);
  elements.btnPrev.addEventListener("click", handlePrevPage);
  elements.btnNext.addEventListener("click", handleNextPage);
  elements.btnBack.addEventListener("click", handleBackBoard);
  elements.btnBackFiltered.addEventListener("click", handleBackBoard);

  document.querySelectorAll(".board th[data-sort]").forEach(th => {
    th.addEventListener("click", () => {
      const col = th.dataset.sort;
      if (state.sortBy === col) {
        state.sortDir = state.sortDir === "asc" ? "desc" : "asc";
      } else {
        state.sortBy = col;
        state.sortDir = "desc";
      }
      elements.sortBy.value = state.sortBy + "-" + state.sortDir;
      renderBoard();
    });
  });
}

document.addEventListener("DOMContentLoaded", init);