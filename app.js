/* ==========================================================================
   app.js — user interface. All validation is delegated to DFA.run() (dfa.js).
   ========================================================================== */
(function () {
  'use strict';

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // show spaces visibly so rejected inputs like "EL-26-105 " make sense
  const vis = (s) => (s === '' ? '<span class="none">(empty)</span>' : esc(s).replace(/ /g, '<span class="sp">␣</span>'));
  const catClass = (code) => code.toLowerCase();
  const SVGNS = 'http://www.w3.org/2000/svg';

  const KIND_LABEL = {
    alphabet:   'Character outside Σ',
    prefix:     'Bad or missing prefix',
    separator:  'Hyphen missing / misplaced',
    digits:     'Digit field error',
    incomplete: 'Code too short',
    extra:      'Extra characters',
    empty:      'Empty input',
  };

  const SAMPLE = [
    'EL-26-105', 'CL-25-007', 'BK-24-310', 'EL-00-000', 'CL-99-999', 'BK-01-001',
    'EL-26-105', 'EL-12-345', 'CL-25-007', 'BK-07-777', 'CL-18-420', 'EL-31-002',
    'XX-26-105', 'EL-2A-105', 'EL-26-10', 'EL-26-1050', 'el-26-105', 'EL 26 105',
    'EL26-105', 'EL-26105', 'CK-26-105', 'BK-2-1', 'ELL-26-105', 'CL-25-00',
    'BK-24-3100', 'EL-26-105-', 'EL', 'BK-AB-CDE', 'ÉL-26-105', 'CL-60-999',
  ].join('\n');

  /* ------------------------------------------------------------------ state */
  let results = [];
  let filter = 'all';
  let query = '';
  let selectedN = null;

  /* ============================================================ 1. BATCH ==== */
  function parseCodes(text) {
    const trim = $('#opt-trim').checked;
    const split = $('#opt-split').checked;
    let parts = text.split(split ? /\r?\n|[,;]/ : /\r?\n/);
    parts = parts.map((p) => (trim ? p.trim() : p.replace(/\r$/, '')));
    return parts.filter((p) => p.length > 0);
  }

  function classifyAll() {
    const codes = parseCodes($('#codes').value);
    const firstSeen = {};
    results = codes.map((code, i) => {
      const r = DFA.run(code);
      r.n = i + 1;
      r.dupOf = null;
      if (r.accepted) {
        if (firstSeen[code] !== undefined) r.dupOf = firstSeen[code];
        else firstSeen[code] = r.n;
      }
      return r;
    });
    selectedN = null;
    renderSummary();
    renderResults();
  }

  function renderSummary() {
    const box = $('#summary');
    if (!results.length) {
      box.innerHTML = '<div class="empty">No codes classified yet.<br>Type or paste codes, or press <b>Load sample</b>.</div>';
      return;
    }
    const total = results.length;
    const valid = results.filter((r) => r.accepted).length;
    const dups = results.filter((r) => r.dupOf).length;
    const cat = { EL: 0, CL: 0, BK: 0 };
    const kinds = {};
    results.forEach((r) => {
      if (r.accepted) cat[r.category.code]++;
      else kinds[r.kind] = (kinds[r.kind] || 0) + 1;
    });

    const bar = (cls, label, n, of) =>
      '<div class="bar-row ' + cls + '"><span>' + esc(label) + '</span>' +
      '<div class="track"><div class="fill" style="width:' + (of ? (n / of) * 100 : 0) + '%"></div></div>' +
      '<span class="n">' + n + '</span></div>';

    let html = '<div class="tiles">' +
      '<div class="tile"><div class="v">' + total + '</div><div class="l">Codes read</div></div>' +
      '<div class="tile ok"><div class="v">' + valid + '</div><div class="l">Valid</div></div>' +
      '<div class="tile bad"><div class="v">' + (total - valid) + '</div><div class="l">Invalid</div></div>' +
      '<div class="tile"><div class="v">' + dups + '</div><div class="l">Duplicates</div></div></div>';

    html += '<div class="sum-h">Valid codes by category</div>';
    DFA.CAT_CODES.forEach((c) => {
      html += bar(catClass(c), c + ' · ' + DFA.CATEGORIES[c].name, cat[c], Math.max(valid, 1));
    });

    html += '<div class="sum-h">Why codes were rejected</div>';
    const kindKeys = Object.keys(kinds).sort((a, b) => kinds[b] - kinds[a]);
    if (!kindKeys.length) html += '<div class="none">Nothing was rejected.</div>';
    kindKeys.forEach((k) => { html += bar('bad', KIND_LABEL[k] || k, kinds[k], total - valid); });

    box.innerHTML = html;
  }

  /* =========================================================== 2. RESULTS === */
  function visibleResults() {
    const q = query.trim().toLowerCase();
    return results.filter((r) => {
      if (filter === 'valid' && !r.accepted) return false;
      if (filter === 'invalid' && r.accepted) return false;
      if ((filter === 'EL' || filter === 'CL' || filter === 'BK') && !(r.accepted && r.category.code === filter)) return false;
      if (q && r.input.toLowerCase().indexOf(q) < 0 && r.reason.toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
  }

  function renderResults() {
    const tb = $('#results-table tbody');
    const rows = visibleResults();
    if (!rows.length) {
      tb.innerHTML = '<tr><td colspan="7" class="none" style="text-align:center;padding:26px">' +
        (results.length ? 'No results match this filter.' : 'No results yet.') + '</td></tr>';
      return;
    }
    tb.innerHTML = rows.map((r) => {
      const status = r.accepted ? '<span class="pill ok">VALID</span>' : '<span class="pill bad">INVALID</span>';
      const dup = r.dupOf ? '<span class="pill dup">duplicate of #' + r.dupOf + '</span>' : '';
      const cat = r.accepted
        ? '<span class="pill ' + catClass(r.category.code) + '">' + r.category.code + ' · ' + esc(r.category.name) + '</span>'
        : '<span class="none">—</span>';
      return '<tr data-n="' + r.n + '"' + (r.n === selectedN ? ' class="sel"' : '') + '>' +
        '<td class="mono none">' + r.n + '</td>' +
        '<td class="code">' + vis(r.input) + '</td>' +
        '<td>' + status + dup + '</td>' +
        '<td>' + cat + '</td>' +
        '<td class="mono">' + (r.finalState === null ? '<span class="none">not run</span>' : r.finalState) + '</td>' +
        '<td class="why">' + esc(r.reason) + '</td>' +
        '<td><button type="button" class="trace-btn">Trace</button></td></tr>';
    }).join('');
  }

  function exportCsv() {
    if (!results.length) return;
    const q = (v) => '"' + String(v).replace(/"/g, '""') + '"';
    const lines = ['n,code,status,category,final_state,reason,duplicate_of'];
    results.forEach((r) => {
      lines.push([
        r.n, q(r.input), r.accepted ? 'valid' : 'invalid',
        r.accepted ? r.category.code : '', r.finalState === null ? '' : r.finalState,
        q(r.reason), r.dupOf || '',
      ].join(','));
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'product-code-results.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  /* ======================================================== 3. DIAGRAM ====== */
  const R = 26;
  const LANE_Y = { EL: 80, CL: 215, BK: 350 };
  const POS = { q0: { x: 60, y: 215 }, qD: { x: 530, y: 440 } };
  const nodeEls = {};   // state -> <g>
  const edgeEls = {};   // "from>to" -> <g>

  function svg(tag, attrs, parent) {
    const el = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach((k) => el.setAttribute(k, attrs[k]));
    if (parent) parent.appendChild(el);
    return el;
  }

  function buildDiagram() {
    const root = $('#diagram');
    root.innerHTML = '';

    const defs = svg('defs', {}, root);
    [['arr', 'var(--muted)'], ['arr-on', 'var(--ink)']].forEach((m) => {
      const mk = svg('marker', { id: m[0], viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' }, defs);
      svg('path', { d: 'M0,0 L10,5 L0,10 z', style: 'fill:' + m[1] }, mk);
    });

    // positions
    const lane = ['qE', 'qEL', 'qEL1', 'qEL2', 'qEL3', 'qEL4', 'qEL5', 'qEL6', 'qELF'];
    DFA.CAT_CODES.forEach((c) => {
      lane.forEach((tpl, j) => {
        let name = tpl;
        if (j === 0) name = 'q' + DFA.CATEGORIES[c].first;
        else name = tpl.replace('EL', c);
        POS[name] = { x: 170 + j * 100, y: LANE_Y[c] };
      });
      svg('text', { x: 170 - 26, y: LANE_Y[c] - 44, class: 'lane-label ' + c }, root).textContent =
        c + ' · ' + DFA.CATEGORIES[c].name.toUpperCase();
    });

    // edges
    const edges = [];
    DFA.CAT_CODES.forEach((c) => {
      const f = DFA.CATEGORIES[c].first, s = DFA.CATEGORIES[c].second, p = 'q' + c;
      edges.push(['q0', 'q' + f, f]);
      edges.push(['q' + f, p, s]);
      edges.push([p, p + '1', '-']);
      edges.push([p + '1', p + '2', 'digit']);
      edges.push([p + '2', p + '3', 'digit']);
      edges.push([p + '3', p + '4', '-']);
      edges.push([p + '4', p + '5', 'digit']);
      edges.push([p + '5', p + '6', 'digit']);
      edges.push([p + '6', p + 'F', 'digit']);
    });
    const edgeLayer = svg('g', {}, root);
    edges.forEach((e) => {
      const a = POS[e[0]], b = POS[e[1]];
      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
      const ux = dx / len, uy = dy / len;
      const g = svg('g', { class: 'edge' }, edgeLayer);
      svg('line', {
        x1: a.x + ux * R, y1: a.y + uy * R, x2: b.x - ux * (R + 2), y2: b.y - uy * (R + 2),
        'marker-end': 'url(#arr)',
      }, g);
      let lx = (a.x + b.x) / 2, ly = (a.y + b.y) / 2 - 8;
      if (dy < 0) { lx -= 12; ly += 2; } else if (dy > 0) { lx -= 12; ly += 22; }
      svg('text', { x: lx, y: ly }, g).textContent = e[2];
      edgeEls[e[0] + '>' + e[1]] = g;
    });

    // dead edge (drawn on demand)
    const deadG = svg('g', { id: 'dead-edge', style: 'display:none' }, root);
    svg('line', { class: 'dead-edge', 'marker-end': 'url(#arr)' }, deadG);
    svg('text', { class: 'dead-label' }, deadG);

    // nodes
    const nodeLayer = svg('g', {}, root);
    DFA.STATES.forEach((s) => {
      const p = POS[s];
      const lane = DFA.laneOf(s);
      const cls = ['node'];
      if (lane) cls.push(lane);
      if (s === DFA.START) cls.push('start');
      if (s === DFA.DEAD) cls.push('dead');
      const g = svg('g', { class: cls.join(' '), transform: 'translate(' + p.x + ',' + p.y + ')' }, nodeLayer);
      const r = s === DFA.DEAD ? 22 : R;
      svg('circle', { class: 'base', r: r }, g);
      if (DFA.ACCEPTING.indexOf(s) >= 0) svg('circle', { r: r - 5, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.4, style: 'color:var(--muted)' }, g);
      svg('text', { y: 1 }, g).textContent = s.replace('q', 'q') ;
      nodeEls[s] = g;
    });
    // subscripts-like label tweak: keep plain text, small enough for 4-5 chars
    $$('#diagram .node text').forEach((t) => { if (t.textContent.length > 4) t.setAttribute('font-size', '11'); });

    // start arrow into q0
    const a = POS.q0;
    svg('line', { x1: a.x - 52, y1: a.y, x2: a.x - R - 2, y2: a.y, class: 'dead-edge', style: 'stroke:var(--ink);stroke-dasharray:none;stroke-width:1.6', 'marker-end': 'url(#arr-on)' }, root);
    svg('text', { x: a.x - 54, y: a.y + 22, class: 'legend' }, root).textContent = 'start';

    // legend
    svg('text', { x: 700, y: 436, class: 'legend' }, root).textContent = 'qD: every other symbol, from every state';
    svg('text', { x: 700, y: 454, class: 'legend' }, root).textContent = 'goes here and loops on all symbols.';
  }

  function updateDiagram(run, k) {
    Object.keys(nodeEls).forEach((s) => nodeEls[s].classList.remove('visited', 'active', 'accepted'));
    Object.keys(edgeEls).forEach((e) => {
      edgeEls[e].classList.remove('on');
      edgeEls[e].querySelector('line').setAttribute('marker-end', 'url(#arr)');
    });
    const dead = $('#dead-edge');
    dead.style.display = 'none';

    let cur = DFA.START;
    if (run && run.finalState !== null) {
      for (let i = 0; i < k; i++) {
        const st = run.steps[i];
        nodeEls[st.from].classList.add('visited');
        if (st.to === DFA.DEAD) {
          if (st.from !== DFA.DEAD) {
            const a = POS[st.from], b = POS.qD;
            const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
            const ln = dead.querySelector('line');
            ln.setAttribute('x1', a.x + (dx / len) * R); ln.setAttribute('y1', a.y + (dy / len) * R);
            ln.setAttribute('x2', b.x - (dx / len) * 24); ln.setAttribute('y2', b.y - (dy / len) * 24);
            const tx = dead.querySelector('text');
            tx.setAttribute('x', a.x + dx * 0.55 + 14); tx.setAttribute('y', a.y + dy * 0.55);
            tx.textContent = st.symbol === ' ' ? '␣' : st.symbol;
            dead.style.display = '';
          }
        } else {
          const e = edgeEls[st.from + '>' + st.to];
          if (e) { e.classList.add('on'); e.querySelector('line').setAttribute('marker-end', 'url(#arr-on)'); }
        }
        cur = st.to;
      }
    }
    nodeEls[cur].classList.add('active');
    if (run && run.accepted && k === run.steps.length) nodeEls[cur].classList.add('accepted');
  }

  /* =================================================== 3b. INSPECTOR LOGIC === */
  const insp = { run: null, k: 0, timer: null };

  function stopPlay() {
    if (insp.timer) { clearInterval(insp.timer); insp.timer = null; }
    $('#st-play').textContent = '▶ Play';
  }

  function setInspector(text, k) {
    stopPlay();
    insp.run = DFA.run(text);
    const n = insp.run.steps.length;
    insp.k = Math.max(0, Math.min(k === undefined ? n : k, n));
    renderInspector();
  }

  function renderInspector() {
    const run = insp.run, k = insp.k;
    const n = run.steps.length;
    const failedAlphabet = run.kind === 'alphabet';

    // characters
    const chars = Array.from(run.input);
    const box = $('#chars');
    if (!chars.length) {
      box.innerHTML = '<span class="none">(empty input)</span>';
    } else {
      box.innerHTML = chars.map((c, i) => {
        let cls = 'ch pending';
        if (failedAlphabet) cls = i === run.failIndex ? 'ch dead' : 'ch';
        else if (i < k) {
          cls = 'ch done';
          if (i === k - 1) cls += ' cur';
          if (i === run.failIndex) cls += ' dead';
        }
        return '<span class="' + cls + '">' + (c === ' ' ? '␣' : esc(c)) + '</span>';
      }).join('');
    }

    // status line
    const st = $('#status');
    st.className = 'status';
    let msg;
    if (failedAlphabet) {
      st.classList.add('bad');
      msg = '<b>Rejected before the DFA runs.</b> ' + esc(run.reason);
    } else if (k === 0 && n > 0) {
      msg = 'Machine is in <b>q0</b> and has read nothing yet. Press <b>Play</b> or <b>▶|</b> to read the first symbol.';
    } else {
      // at the end of a rejected run, show the transition that actually failed
      // (not the later qD -> qD loops)
      const last = k > 0
        ? (k === n && run.failIndex !== null ? run.steps[run.failIndex] : run.steps[k - 1])
        : null;
      const tr = last
        ? 'Read <b>' + (last.symbol === ' ' ? '␣' : esc(last.symbol)) + '</b> (column ' +
          esc(DFA.CLASS_LABEL[last.cls] || last.cls) + '): δ(' + last.from + ', ' + (last.symbol === ' ' ? '␣' : esc(last.symbol)) + ') = <b>' + last.to + '</b>.'
        : '';
      if (k === n) {
        st.classList.add(run.accepted ? 'ok' : 'bad');
        msg = (tr ? tr + ' ' : '') + '<b>' + (run.accepted ? 'ACCEPT' : 'REJECT') + '</b> — ' + esc(run.reason);
      } else {
        msg = tr;
      }
    }
    st.innerHTML = msg;

    // controls
    $('#st-reset').disabled = $('#st-prev').disabled = k === 0;
    $('#st-next').disabled = $('#st-end').disabled = k >= n;
    $('#st-play').disabled = failedAlphabet;

    updateDiagram(failedAlphabet ? null : run, failedAlphabet ? 0 : k);
    highlightTable(failedAlphabet ? null : run, k);
  }

  function togglePlay() {
    if (insp.timer) { stopPlay(); return; }
    const n = insp.run.steps.length;
    if (!n) return;
    if (insp.k >= n) insp.k = 0;
    renderInspector();
    $('#st-play').textContent = '❚❚ Pause';
    insp.timer = setInterval(() => {
      if (insp.k >= insp.run.steps.length) { stopPlay(); return; }
      insp.k++;
      renderInspector();
      if (insp.k >= insp.run.steps.length) stopPlay();
    }, 650);
  }

  function inspectCode(text, play) {
    $('#insp-input').value = text;
    setInspector(text, 0);
    $('#inspector').scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (play) setTimeout(togglePlay, 350);
  }

  /* ================================================= 4. TRANSITION TABLE ==== */
  const cellEls = {};
  const rowEls = {};

  function buildDeltaTable() {
    const t = $('#delta-table');
    let h = '<thead><tr><th>δ</th>' + DFA.SYMBOL_CLASSES.map((c) =>
      '<th>' + esc(DFA.CLASS_LABEL[c] || c) + '</th>').join('') + '</tr></thead><tbody>';
    DFA.STATES.forEach((s) => {
      const lane = DFA.laneOf(s);
      const label = (s === DFA.START ? '→ ' : '') + (DFA.ACCEPTING.indexOf(s) >= 0 ? '* ' : '') + s;
      h += '<tr data-state="' + s + '"' + (lane ? ' class="lane-' + lane + '"' : '') + '><td title="' + esc(DFA.MEANING[s]) + '">' + label + '</td>' +
        DFA.SYMBOL_CLASSES.map((c) => {
          const to = DFA.delta[s][c];
          return '<td data-cls="' + esc(c) + '"' + (to === DFA.DEAD ? ' class="dead"' : '') + '>' + to + '</td>';
        }).join('') + '</tr>';
    });
    t.innerHTML = h + '</tbody>';
    $$('#delta-table tbody tr').forEach((tr) => {
      rowEls[tr.dataset.state] = tr;
      $$('td[data-cls]', tr).forEach((td) => { cellEls[tr.dataset.state + '|' + td.dataset.cls] = td; });
    });
  }

  function highlightTable(run, k) {
    $$('#delta-table .row-on').forEach((e) => e.classList.remove('row-on'));
    $$('#delta-table .cell-on').forEach((e) => e.classList.remove('cell-on'));
    if (!run || k === 0) return;
    const st = run.steps[k - 1];
    if (rowEls[st.from]) rowEls[st.from].classList.add('row-on');
    const c = cellEls[st.from + '|' + st.cls];
    if (c) c.classList.add('cell-on');
  }

  /* ============================================================ 5. TESTS ==== */
  function runTests() {
    const tb = $('#test-table tbody');
    let pass = 0;
    tb.innerHTML = TEST_CASES.map((t, i) => {
      const r = DFA.run(t.input);
      const ok = r.accepted === t.valid && (t.valid ? r.category.code === t.category : r.kind === t.kind);
      if (ok) pass++;
      const exp = t.valid ? 'Accept — ' + DFA.CATEGORIES[t.category].name : 'Reject — ' + t.kind;
      const act = r.accepted ? 'Accept — ' + r.category.name : 'Reject — ' + r.kind;
      return '<tr class="' + (ok ? '' : 'fail') + '"><td class="mono none">' + (i + 1) + '</td>' +
        '<td class="code">' + vis(t.input) + '</td><td>' + esc(t.note) + '</td>' +
        '<td>' + esc(exp) + '</td><td>' + esc(act) + '</td>' +
        '<td class="mono">' + (r.finalState === null ? '<span class="none">not run</span>' : r.finalState) + '</td>' +
        '<td><span class="pill ' + (ok ? 'ok' : 'bad') + '">' + (ok ? 'PASS' : 'FAIL') + '</span></td></tr>';
    }).join('');
    const s = $('#test-sum');
    s.textContent = pass + ' / ' + TEST_CASES.length + ' tests passed';
    s.className = 'test-sum ' + (pass === TEST_CASES.length ? 'ok' : 'bad');
  }

  /* ========================================================== WIRING ======= */
  function init() {
    buildDiagram();
    buildDeltaTable();

    $('#btn-run').addEventListener('click', classifyAll);
    $('#btn-sample').addEventListener('click', () => { $('#codes').value = SAMPLE; classifyAll(); });
    $('#btn-clear').addEventListener('click', () => { $('#codes').value = ''; classifyAll(); });
    $('#opt-trim').addEventListener('change', classifyAll);
    $('#opt-split').addEventListener('change', classifyAll);
    $('#codes').addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') classifyAll(); });
    $('#file').addEventListener('change', (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => { $('#codes').value = String(reader.result); classifyAll(); };
      reader.readAsText(f);
      e.target.value = '';
    });

    $$('.chip').forEach((b) => b.addEventListener('click', () => {
      filter = b.dataset.filter;
      $$('.chip').forEach((x) => x.classList.toggle('on', x === b));
      renderResults();
    }));
    $('#search').addEventListener('input', (e) => { query = e.target.value; renderResults(); });
    $('#btn-csv').addEventListener('click', exportCsv);

    $('#results-table tbody').addEventListener('click', (e) => {
      const tr = e.target.closest('tr[data-n]');
      if (!tr) return;
      selectedN = Number(tr.dataset.n);
      const r = results.find((x) => x.n === selectedN);
      renderResults();
      if (r) inspectCode(r.input, true);
    });

    $('#insp-input').addEventListener('input', (e) => setInspector(e.target.value));
    $('#st-reset').addEventListener('click', () => { stopPlay(); insp.k = 0; renderInspector(); });
    $('#st-prev').addEventListener('click', () => { stopPlay(); insp.k = Math.max(0, insp.k - 1); renderInspector(); });
    $('#st-next').addEventListener('click', () => { stopPlay(); insp.k = Math.min(insp.run.steps.length, insp.k + 1); renderInspector(); });
    $('#st-end').addEventListener('click', () => { stopPlay(); insp.k = insp.run.steps.length; renderInspector(); });
    $('#st-play').addEventListener('click', togglePlay);

    $('#btn-tests').addEventListener('click', runTests);

    // initial content so the page is alive on first load
    $('#codes').value = SAMPLE;
    classifyAll();
    setInspector($('#insp-input').value, 0);
    runTests();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
