// Token Radar dashboard: renders window.RADAR (from ../data.js) entirely
// offline. No network, no libraries; every number on the page comes from the
// snapshot data the entry generated.

(() => {
  'use strict';

  const data = window.RADAR;
  const root = document.getElementById('board');
  if (!root) return;
  if (!data || !Array.isArray(data.rows)) {
    root.textContent = 'Radar data did not load.';
    root.removeAttribute('aria-busy');
    return;
  }

  const rows = data.rows;
  const live = Array.isArray(data.live) ? data.live : [];
  const cal = data.calibration || {};
  const categoryOf = (item) => item.category || 'Other';

  const state = {
    q: '',
    category: '',
    chain: '',
    scope: 'all',
    minReadiness: 0,
    view: 'pre',
    sortKey: 'implied',
    sortDir: -1,
    p: '',
  };

  // ------------------------------------------------------------- formatting
  const esc = (value) => String(value ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const compactUsd = new Intl.NumberFormat('en-US', {
    style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2,
  });
  const fullUsd = new Intl.NumberFormat('en-US', {
    style: 'currency', currency: 'USD', maximumFractionDigits: 0,
  });
  const money = (value) => (Number.isFinite(value) ? compactUsd.format(value) : '—');
  const moneyFull = (value) => (Number.isFinite(value) ? fullUsd.format(value) : '—');
  const pct = (value) => (Number.isFinite(value)
    ? `${value > 0 ? '+' : ''}${value.toFixed(1)}%` : '—');
  const pctClass = (value) => (!Number.isFinite(value) || value === 0 ? '' : value > 0 ? 'pos' : 'neg');
  const ageText = (value) => (Number.isFinite(value) ? `${value} d` : '—');
  const mult = (value) => (Number.isFinite(value) ? `×${value.toFixed(4)}` : '—');
  const fixed4 = (value) => (Number.isFinite(value) ? value.toFixed(4) : '—');
  const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));

  const uniqueSorted = (values) => [...new Set(values)].sort((a, b) => a.localeCompare(b));
  const categories = uniqueSorted([...rows, ...live].map(categoryOf));
  const chains = uniqueSorted([...rows, ...live].flatMap((item) => item.chains || []));
  const watchlistOnBoard = rows.filter((row) => row.watchlist).length;

  const logValues = rows.map((row) => Math.log10(Math.max(row.implied_value_usd, 1)));
  const logMin = Math.min(...logValues);
  const logMax = Math.max(...logValues);
  const barWidth = (value) => {
    if (logMax === logMin) return 100;
    const share = (Math.log10(Math.max(value, 1)) - logMin) / (logMax - logMin);
    return Math.round(4 + clamp(share, 0, 1) * 96);
  };

  // ---------------------------------------------------------------- skeleton
  const optionList = (values, allLabel) => [
    `<option value="">${esc(allLabel)}</option>`,
    ...values.map((value) => `<option value="${esc(value)}">${esc(value)}</option>`),
  ].join('');

  root.innerHTML = `
    <header class="hero">
      <p class="eyebrow">Pre-token protocols, ranked by implied value</p>
      <h1>Token Radar</h1>
      <p class="hero-meta">Snapshot <strong>${esc(data.as_of)}</strong>
        <span aria-hidden="true">·</span> Model <strong>${esc(data.model_version)}</strong>
        <span aria-hidden="true">·</span> Watchlist floor <strong>${esc(moneyFull(data.floor_usd))}</strong></p>
      <p class="lede">Protocols that record no token yet, priced by a curve fitted on the
        protocols in the same snapshot that already trade. The watchlist is the floor, not the
        ceiling: early candidates below it are ranked on the same board. Open any row for the
        formula breakdown, live peers and a six-step plan for genuine use.</p>
      <dl class="stats">
        <div><dt>Watchlist coverage</dt><dd>${watchlistOnBoard}/${esc(data.watchlist_size)}</dd></div>
        <div><dt>Board rows</dt><dd>${esc(data.board_size)}</dd></div>
        <div><dt>Early candidates</dt><dd>${esc(data.early_size)}</dd></div>
        <div><dt>Calibration sample</dt><dd>${esc(cal.sample_size)}</dd></div>
        <div><dt>Live-token peers</dt><dd>${esc(data.live_size)}</dd></div>
      </dl>
    </header>

    <section class="controls" aria-label="Board controls">
      <div class="view-toggle" role="group" aria-label="Choose board">
        <button type="button" id="viewPre" aria-pressed="true">Pre-token board</button>
        <button type="button" id="viewLive" aria-pressed="false">Live-token peers</button>
      </div>
      <div class="control-grid">
        <label class="control grow">Search
          <input id="q" type="search" placeholder="Name, slug, category or chain" autocomplete="off">
        </label>
        <label class="control">Category
          <select id="category">${optionList(categories, 'All categories')}</select>
        </label>
        <label class="control">Chain
          <select id="chain">${optionList(chains, 'All chains')}</select>
        </label>
        <label class="control">Scope
          <select id="scope">
            <option value="all">Watchlist + early</option>
            <option value="watchlist">Watchlist only</option>
            <option value="early">Early only</option>
          </select>
        </label>
        <label class="control">Minimum readiness
          <span class="range-row">
            <input id="readiness" type="range" min="0" max="100" step="5" value="0">
            <output id="readinessOut" for="readiness">Any</output>
          </span>
        </label>
        <button type="button" id="clearFilters" class="clear-btn">Clear filters</button>
      </div>
      <p id="resultCount" class="result-count" aria-live="polite"></p>
    </section>

    <section id="preSection" aria-label="Pre-token board">
      <div class="table-wrap">
        <table class="board-table">
          <thead><tr>
            <th scope="col" class="num">Rank</th>
            <th scope="col" data-sort-th="name"><button type="button" class="sort-btn" data-sort="name">Protocol <span class="sort-mark" aria-hidden="true"></span></button></th>
            <th scope="col" class="num" data-sort-th="tvl"><button type="button" class="sort-btn" data-sort="tvl">TVL <span class="sort-mark" aria-hidden="true"></span></button></th>
            <th scope="col" class="num" data-sort-th="change"><button type="button" class="sort-btn" data-sort="change">7d <span class="sort-mark" aria-hidden="true"></span></button></th>
            <th scope="col" class="num" data-sort-th="age"><button type="button" class="sort-btn" data-sort="age">Age <span class="sort-mark" aria-hidden="true"></span></button></th>
            <th scope="col" class="num" data-sort-th="implied"><button type="button" class="sort-btn" data-sort="implied">Implied value <span class="sort-mark" aria-hidden="true"></span></button></th>
            <th scope="col" class="num" data-sort-th="readiness"><button type="button" class="sort-btn" data-sort="readiness">Readiness <span class="sort-mark" aria-hidden="true"></span></button></th>
            <th scope="col">Scope</th>
          </tr></thead>
          <tbody id="boardBody"></tbody>
        </table>
      </div>
    </section>

    <section id="liveSection" aria-label="Live-token peers" hidden>
      <div class="table-wrap">
        <table class="board-table live-table">
          <thead><tr>
            <th scope="col" class="num">#</th>
            <th scope="col">Protocol</th>
            <th scope="col" class="num">TVL</th>
            <th scope="col" class="num">7d</th>
            <th scope="col" class="num">Market cap</th>
            <th scope="col" class="num">Mcap / TVL</th>
          </tr></thead>
          <tbody id="liveBody"></tbody>
        </table>
      </div>
    </section>

    <section class="method" aria-labelledby="methodTitle">
      <h2 id="methodTitle">How the ranking is built</h2>
      <p class="formula">ln(value) = ${esc(fixed4(cal.intercept))} + ${esc(fixed4(cal.slope))} × ln(TVL)</p>
      <p>The curve is fitted by weighted least squares on the live-token protocols in this
        snapshot: the <strong>${esc(cal.sample_size)}</strong> in board-eligible categories at
        full weight, bridges and liquid staking/restaking downweighted (their caps track the
        assets they wrap), exchanges excluded, and very large protocols gently downweighted so
        a few giants do not set the curve. A further
        <strong>${esc(cal.trimmed_size)}</strong> eligible protocols whose live cap sits more
        than about 30× above or 20× below the first fit are dropped and the model refitted,
        since those caps are plainly set by something other than TVL; the slope is also shrunk
        weakly toward square-root scaling. Then each pre-token protocol is priced from its
        own TVL. A category residual is added in log space, shrunk toward zero with a shrinkage
        denominator of <strong>${esc(cal.category_shrinkage)}</strong> so a category with few live
        peers stays near the curve instead of chasing one outlier, plus a second, far more
        heavily shrunk category pass on what the first terms leave unexplained. Momentum,
        maturity and chain reach then adjust the result, with their combined correction capped
        at <strong>0.85–1.18</strong>.</p>
      <h3>Five-fold error, four candidates</h3>
      <p>Median absolute log error when each fifth of the live set is priced by a model fitted
        on the other four. Lower is better.</p>
      <ul class="error-list">
        <li><span>This model (curve + category)</span><strong>${esc(fixed4(cal.cv_median_abs_log_error))}</strong></li>
        <li><span>Curve only</span><strong>${esc(fixed4(cal.curve_cv_error))}</strong></li>
        <li><span>Category median mcap/TVL</span><strong>${esc(fixed4(cal.category_median_cv_error))}</strong></li>
        <li><span>Flat 0.25 × TVL</span><strong>${esc(fixed4(cal.flat_cv_median_abs_log_error))}</strong></li>
      </ul>
      <p>The interval beside each implied value runs from
        <strong>${esc(fixed4(cal.interval_low_factor))}×</strong> to
        <strong>${esc(fixed4(cal.interval_high_factor))}×</strong> the estimate: the middle half
        of the five-fold residuals. It is wide because live market caps at a given TVL are wide.</p>
      <h3>Readiness, out of 100</h3>
      <ul class="readiness-list">
        <li><strong>35</strong> size, from log TVL</li>
        <li><strong>25</strong> momentum, 7-day TVL change against the snapshot median of ${esc(pct(cal.median_change_7d))}</li>
        <li><strong>25</strong> maturity, from listing age</li>
        <li><strong>15</strong> chain reach, from the number of chains</li>
      </ul>
      <p class="caveat">TVL is value locked in a protocol, not revenue, fees or users, and an
        implied value is a model estimate, not a price forecast. Recording no token does not
        guarantee that a token or an airdrop will ever launch.</p>
    </section>

    <dialog id="detail" aria-labelledby="detailTitle"><div id="detailBody"></div></dialog>`;

  const el = (id) => document.getElementById(id);
  const qInput = el('q');
  const categorySelect = el('category');
  const chainSelect = el('chain');
  const scopeSelect = el('scope');
  const readinessInput = el('readiness');
  const readinessOut = el('readinessOut');
  const resultCount = el('resultCount');
  const boardBody = el('boardBody');
  const liveBody = el('liveBody');
  const dialog = el('detail');
  const detailBody = el('detailBody');

  // --------------------------------------------------------------- filtering
  function matchesCommon(item) {
    if (state.category && categoryOf(item) !== state.category) return false;
    if (state.chain && !(item.chains || []).includes(state.chain)) return false;
    if (!state.q) return true;
    const haystack = [item.name, item.slug, categoryOf(item), ...(item.chains || [])]
      .join(' ').toLowerCase();
    return state.q.toLowerCase().split(/\s+/).filter(Boolean)
      .every((word) => haystack.includes(word));
  }

  const sortValue = (row) => ({
    implied: row.implied_value_usd,
    name: row.name.toLowerCase(),
    tvl: row.tvl_usd,
    change: row.change_7d,
    age: row.age_days,
    readiness: row.readiness,
  })[state.sortKey];

  function visibleRows() {
    const filtered = rows.filter((row) => matchesCommon(row)
      && (state.scope === 'all' || (state.scope === 'watchlist') === row.watchlist)
      && row.readiness >= state.minReadiness);
    return filtered.sort((a, b) => {
      const av = sortValue(a);
      const bv = sortValue(b);
      if (av === null || av === undefined) return bv === null || bv === undefined ? a.rank - b.rank : 1;
      if (bv === null || bv === undefined) return -1;
      const order = typeof av === 'string' ? av.localeCompare(bv) : av - bv;
      return order === 0 ? a.rank - b.rank : order * state.sortDir;
    });
  }

  const protocolCell = (item) => `
    <span class="protocol-name">${esc(item.name)}</span>
    <span class="protocol-meta">${esc(categoryOf(item))}${item.chains && item.chains.length
      ? ` · ${esc(item.chains.join(', '))}` : ''}</span>`;

  function renderBoard() {
    const visible = visibleRows();
    boardBody.innerHTML = visible.length ? visible.map((row) => `
      <tr data-slug="${esc(row.slug)}" class="${row.watchlist ? 'is-watchlist' : 'is-early'}">
        <td class="num rank">${row.rank}</td>
        <td><button type="button" class="name-btn" data-open="${esc(row.slug)}">${protocolCell(row)}</button></td>
        <td class="num" title="${esc(moneyFull(row.tvl_usd))}">${esc(money(row.tvl_usd))}</td>
        <td class="num ${pctClass(row.change_7d)}">${esc(pct(row.change_7d))}</td>
        <td class="num">${esc(ageText(row.age_days))}</td>
        <td class="num implied">
          <strong title="${esc(moneyFull(row.implied_value_usd))}">${esc(money(row.implied_value_usd))}</strong>
          <span class="interval">${esc(money(row.value_low_usd))} – ${esc(money(row.value_high_usd))}</span>
          <span class="bar" aria-hidden="true"><span style="width:${barWidth(row.implied_value_usd)}%"></span></span>
        </td>
        <td class="num readiness-cell">${row.readiness}
          <span class="meter" aria-hidden="true"><span style="width:${clamp(row.readiness, 0, 100)}%"></span></span>
        </td>
        <td><span class="pill ${row.watchlist ? 'pill-watch' : 'pill-early'}">${row.watchlist ? 'Watchlist' : 'Early'}</span></td>
      </tr>`).join('')
      : '<tr><td colspan="8" class="empty">No pre-token protocols match these filters.</td></tr>';

    document.querySelectorAll('[data-sort-th]').forEach((th) => {
      const active = th.dataset.sortTh === state.sortKey;
      if (active) th.setAttribute('aria-sort', state.sortDir === 1 ? 'ascending' : 'descending');
      else th.removeAttribute('aria-sort');
      const mark = th.querySelector('.sort-mark');
      if (mark) mark.textContent = active ? (state.sortDir === 1 ? '↑' : '↓') : '';
    });
    return visible.length;
  }

  function renderLive() {
    const visible = live
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => matchesCommon(item));
    liveBody.innerHTML = visible.length ? visible.map(({ item, index }) => `
      <tr>
        <td class="num rank">${index + 1}</td>
        <td>${protocolCell(item)}</td>
        <td class="num" title="${esc(moneyFull(item.tvl_usd))}">${esc(money(item.tvl_usd))}</td>
        <td class="num ${pctClass(item.change_7d)}">${esc(pct(item.change_7d))}</td>
        <td class="num" title="${esc(moneyFull(item.mcap_usd))}">${esc(money(item.mcap_usd))}</td>
        <td class="num">${Number.isFinite(item.mcap_tvl) ? item.mcap_tvl.toFixed(2) : '—'}</td>
      </tr>`).join('')
      : '<tr><td colspan="6" class="empty">No live-token peers match these filters.</td></tr>';
    return visible.length;
  }

  function render() {
    const preCount = renderBoard();
    const liveCount = renderLive();
    resultCount.textContent = state.view === 'pre'
      ? `Showing ${preCount} of ${rows.length} pre-token protocols. Select a row for detail.`
      : `Showing ${liveCount} of ${live.length} live-token peers, largest market cap first.`;
  }

  // ------------------------------------------------------------------ detail
  const capitalFor = (row) => (row.tvl_usd >= 5e9 ? 250
    : row.tvl_usd >= 1e9 ? 150 : row.tvl_usd >= 1e8 ? 100 : 50);
  const holdFor = (row) => (!Number.isFinite(row.age_days) ? 30
    : row.age_days < 180 ? 60 : row.age_days < 365 ? 45 : 30);

  function useAction(row, capital, chain) {
    const category = categoryOf(row).toLowerCase();
    const name = row.name;
    if (/lend|cdp|collateral/.test(category)) {
      return `Supply $${capital} of USDC to ${name} on ${chain}, borrow a small amount against it, then repay and keep the supply open.`;
    }
    if (/dex|yield|leveraged farm/.test(category)) {
      return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain}, make one swap through it, and keep the position open.`;
    }
    if (/perpetual|derivative|basis/.test(category)) {
      return `Deposit $${capital} of USDC as margin on ${name}, open one small hedged position, and close it before withdrawing.`;
    }
    if (/curator|allocator/.test(category)) {
      return `Deposit $${capital} into a ${name} vault on ${chain} and keep the vault shares in the same wallet.`;
    }
    if (/rwa/.test(category)) return `Mint or buy $${capital} of ${name}'s yield asset on ${chain} and hold it rather than flipping it.`;
    if (/stable/.test(category)) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain} and keep the receipt.`;
    if (/insurance/.test(category)) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy active.`;
    if (/prediction/.test(category)) return `Fund $${capital} and place one real market position on ${name}, then settle it in the app.`;
    if (/restak|staking/.test(category)) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
    return `Deposit $${capital} of USDC into ${name} on ${chain}, use its main feature once, and keep the position open.`;
  }

  function farmPlan(row) {
    const capital = capitalFor(row);
    const hold = holdFor(row);
    const chain = (row.chains && row.chains[0]) || 'its main chain';
    return [
      {
        title: 'Dedicated wallet',
        action: 'Use one dedicated wallet that holds only the funds you plan to farm, and keep its seed phrase offline.',
        cost: 'under $3 of gas for the first transaction',
        time: '5 minutes',
      },
      {
        title: 'Use the protocol',
        action: useAction(row, capital, chain),
        cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`,
        time: '15 minutes to set up',
      },
      {
        title: 'Weekly genuine activity',
        action: 'Each week make one different genuine action, such as a deposit, borrow, swap, vote or position adjustment; do not spam empty transactions.',
        cost: 'about $2 of gas a week',
        time: '10 minutes a week',
      },
      {
        title: 'Hold',
        action: `Hold the position for at least ${hold} days so the activity spans more than one snapshot.`,
        cost: `the $${capital} stays in the position`,
        time: `${hold} days`,
      },
      {
        title: 'Claim safely',
        action: "Check only the protocol's official points or rewards page, claim only from its published official entry, and never pay or sign a claim you do not understand.",
        cost: 'no fee to check',
        time: '10 minutes',
      },
      {
        title: 'Record and exit',
        action: 'Log the wallet, dates, transactions and costs. Stop and unwind if TVL collapses, the team rules out a token, contract risk appears, or costs pass your budget.',
        cost: 'nothing but the log',
        time: '5 minutes',
      },
    ];
  }

  function peersFor(row) {
    const sameCategory = live.filter((item) => categoryOf(item) === categoryOf(row));
    const pool = sameCategory.length ? sameCategory : live;
    const nearest = [...pool]
      .sort((a, b) => Math.abs(Math.log(Math.max(a.tvl_usd, 1)) - Math.log(Math.max(row.tvl_usd, 1)))
        - Math.abs(Math.log(Math.max(b.tvl_usd, 1)) - Math.log(Math.max(row.tvl_usd, 1)))
        || (b.mcap_usd || 0) - (a.mcap_usd || 0))
      .slice(0, 4);
    return { nearest, sameCategory: sameCategory.length > 0 };
  }

  function openDetail(slug, updateHash = true) {
    const row = rows.find((item) => item.slug === slug);
    if (!row) return;
    state.p = slug;
    if (updateHash) writeHash();

    const correction = clamp(
      row.momentum_multiplier * row.maturity_multiplier * row.chain_multiplier, 0.85, 1.18,
    );
    const { nearest, sameCategory } = peersFor(row);
    const breakdown = [
      ['Base curve value', moneyFull(row.base_value_usd)],
      ['Category multiplier', mult(row.category_multiplier)],
      ['Momentum multiplier', mult(row.momentum_multiplier)],
      ['Maturity multiplier', mult(row.maturity_multiplier)],
      ['Chain multiplier', mult(row.chain_multiplier)],
      ['Capped correction (momentum × maturity × chain, 0.85–1.18)', mult(correction)],
      ['Implied value', moneyFull(row.implied_value_usd)],
      ['Interval', `${moneyFull(row.value_low_usd)} – ${moneyFull(row.value_high_usd)}`],
    ];

    detailBody.innerHTML = `
      <div class="dialog-head">
        <div>
          <p class="eyebrow">Rank ${row.rank} · ${row.watchlist ? 'Watchlist' : 'Early candidate'}</p>
          <h2 id="detailTitle">${esc(row.name)}</h2>
          <p class="protocol-meta">${esc(categoryOf(row))}${row.chains && row.chains.length
            ? ` · ${esc(row.chains.join(', '))}` : ''}</p>
        </div>
        <button type="button" class="close-btn" data-close aria-label="Close detail">×</button>
      </div>
      <dl class="detail-stats">
        <div><dt>TVL</dt><dd>${esc(money(row.tvl_usd))}</dd></div>
        <div><dt>7-day change</dt><dd class="${pctClass(row.change_7d)}">${esc(pct(row.change_7d))}</dd></div>
        <div><dt>Age</dt><dd>${esc(ageText(row.age_days))}</dd></div>
        <div><dt>Listed</dt><dd>${esc(row.listed_at || '—')}</dd></div>
        <div><dt>Readiness</dt><dd>${row.readiness}/100</dd></div>
        <div><dt>Implied value</dt><dd>${esc(money(row.implied_value_usd))}</dd></div>
      </dl>
      <h3>Formula breakdown</h3>
      <p class="equation">base × category × capped correction ≈ implied value, before rounding</p>
      <table class="detail-table"><tbody>
        ${breakdown.map(([label, value]) => `<tr><th scope="row">${esc(label)}</th><td class="num">${esc(value)}</td></tr>`).join('')}
      </tbody></table>
      <h3>Live peers</h3>
      <p>${sameCategory
        ? `The four live-token protocols in ${esc(categoryOf(row))} nearest by TVL.`
        : 'No live-token protocol shares this category, so these are the nearest live peers by TVL.'}</p>
      <div class="table-wrap"><table class="detail-table peer-table">
        <thead><tr><th scope="col">Protocol</th><th scope="col" class="num">TVL</th>
          <th scope="col" class="num">Market cap</th><th scope="col" class="num">Mcap / TVL</th>
          <th scope="col" class="num">7d</th></tr></thead>
        <tbody>${nearest.map((peer) => `<tr>
          <td>${esc(peer.name)}<span class="protocol-meta">${esc(categoryOf(peer))}</span></td>
          <td class="num">${esc(money(peer.tvl_usd))}</td>
          <td class="num">${esc(money(peer.mcap_usd))}</td>
          <td class="num">${Number.isFinite(peer.mcap_tvl) ? peer.mcap_tvl.toFixed(2) : '—'}</td>
          <td class="num ${pctClass(peer.change_7d)}">${esc(pct(peer.change_7d))}</td>
        </tr>`).join('')}</tbody>
      </table></div>
      <h3>Six-step farm plan</h3>
      <ol class="farm-plan">
        ${farmPlan(row).map((step) => `<li>
          <strong>${esc(step.title)}</strong>
          <p>${esc(step.action)}</p>
          <p class="step-meta">Cost: ${esc(step.cost)} · Time: ${esc(step.time)}</p>
        </li>`).join('')}
      </ol>
      <p class="caveat">A plan for genuine use, not a promise: recording no token does not
        guarantee a token or an airdrop will launch.</p>`;

    if (!dialog.open) dialog.showModal();
    const closeButton = detailBody.querySelector('[data-close]');
    if (closeButton) closeButton.focus();
  }

  // -------------------------------------------------------------------- hash
  function writeHash() {
    const params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category) params.set('category', state.category);
    if (state.p) params.set('p', state.p);
    const hash = params.toString();
    history.replaceState(null, '', hash ? `#${hash}` : '#');
  }

  function applyHash() {
    const params = new URLSearchParams(location.hash.replace(/^#/, ''));
    state.q = params.get('q') || '';
    const category = params.get('category') || '';
    state.category = categories.includes(category) ? category : '';
    state.p = params.get('p') || '';
    qInput.value = state.q;
    categorySelect.value = state.category;
    render();
    if (state.p) openDetail(state.p, false);
    else if (dialog.open) dialog.close();
  }

  // ------------------------------------------------------------------ events
  qInput.addEventListener('input', () => {
    state.q = qInput.value.trim();
    writeHash();
    render();
  });
  categorySelect.addEventListener('change', () => {
    state.category = categorySelect.value;
    writeHash();
    render();
  });
  chainSelect.addEventListener('change', () => {
    state.chain = chainSelect.value;
    render();
  });
  scopeSelect.addEventListener('change', () => {
    state.scope = scopeSelect.value;
    render();
  });
  readinessInput.addEventListener('input', () => {
    state.minReadiness = Number(readinessInput.value);
    readinessOut.textContent = state.minReadiness ? `≥ ${state.minReadiness}` : 'Any';
    render();
  });
  el('clearFilters').addEventListener('click', () => {
    Object.assign(state, { q: '', category: '', chain: '', scope: 'all', minReadiness: 0 });
    qInput.value = '';
    categorySelect.value = '';
    chainSelect.value = '';
    scopeSelect.value = 'all';
    readinessInput.value = '0';
    readinessOut.textContent = 'Any';
    writeHash();
    render();
  });

  function setView(view) {
    state.view = view;
    el('viewPre').setAttribute('aria-pressed', String(view === 'pre'));
    el('viewLive').setAttribute('aria-pressed', String(view === 'live'));
    el('preSection').hidden = view !== 'pre';
    el('liveSection').hidden = view !== 'live';
    scopeSelect.disabled = view !== 'pre';
    readinessInput.disabled = view !== 'pre';
    render();
  }
  el('viewPre').addEventListener('click', () => setView('pre'));
  el('viewLive').addEventListener('click', () => setView('live'));

  root.addEventListener('click', (event) => {
    const sortButton = event.target.closest('[data-sort]');
    if (sortButton) {
      const key = sortButton.dataset.sort;
      if (state.sortKey === key) state.sortDir *= -1;
      else {
        state.sortKey = key;
        state.sortDir = key === 'name' ? 1 : -1;
      }
      render();
      return;
    }
    if (event.target.closest('[data-close]')) {
      dialog.close();
      return;
    }
    const rowEl = event.target.closest('tr[data-slug]');
    if (rowEl) openDetail(rowEl.dataset.slug);
  });

  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    if (state.p) {
      state.p = '';
      writeHash();
    }
  });
  window.addEventListener('hashchange', applyHash);

  applyHash();
  root.removeAttribute('aria-busy');
})();
