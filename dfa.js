/* ==========================================================================
   dfa.js — the Deterministic Finite Automaton for PREFIX-YY-NNN
   --------------------------------------------------------------------------
   M = (Q, Σ, δ, q0, F)
     Σ = {A–Z, 0–9, -}
     Q = 29 states: q0, qE, qC, qB, (qEL, qEL1..qEL6, qELF), (qCL ...), (qBK ...), qD
     F = {qELF, qCLF, qBKF}
   The transition function δ is stored as an explicit table (see `delta`) and
   is the ONLY thing used to decide acceptance. No regular expression is used.
   ========================================================================== */
(function (root) {
  'use strict';

  /* ---- categories -------------------------------------------------------- */
  const CATEGORIES = {
    EL: { code: 'EL', name: 'Electronics', first: 'E', second: 'L', accept: 'qELF' },
    CL: { code: 'CL', name: 'Clothing',    first: 'C', second: 'L', accept: 'qCLF' },
    BK: { code: 'BK', name: 'Books',       first: 'B', second: 'K', accept: 'qBKF' },
  };
  const CAT_CODES = Object.keys(CATEGORIES);

  /* ---- input symbol classes (columns of the transition table) ------------ */
  // Letters E, C, B, L, K behave differently; every other uppercase letter
  // shares one column ("OTHER"); the ten digits share one column ("DIGIT").
  const SYMBOL_CLASSES = ['E', 'C', 'B', 'L', 'K', 'OTHER', '-', 'DIGIT'];
  const CLASS_LABEL = { OTHER: 'Other letters', DIGIT: 'Digit', '-': '-' };

  /** Map one character to its column, or null if it is not in Σ. */
  function classify(ch) {
    if (ch === '-') return '-';
    if (ch.length === 1 && ch >= '0' && ch <= '9') return 'DIGIT';
    if (ch.length === 1 && ch >= 'A' && ch <= 'Z') return 'ECBLK'.indexOf(ch) >= 0 ? ch : 'OTHER';
    return null; // not in the alphabet Σ
  }

  /* ---- states ------------------------------------------------------------ */
  const STATES = [];
  const EXPECTS = {};   // what the state is waiting for (used in error messages)
  const MEANING = {};   // the "State Meaning" table of the proposal
  const KIND = {};      // which kind of error a failure *in* this state means

  function addState(name, meaning, expects, kind) {
    STATES.push(name);
    MEANING[name] = meaning;
    EXPECTS[name] = expects;
    KIND[name] = kind;
  }

  addState('q0', 'Start; expects E, C, or B.', 'E, C or B (the first letter of EL, CL or BK)', 'prefix');
  addState('qE', 'First symbol E read; expects L to form EL.', 'L (to complete the prefix EL)', 'prefix');
  addState('qC', 'First symbol C read; expects L to form CL.', 'L (to complete the prefix CL)', 'prefix');
  addState('qB', 'First symbol B read; expects K to form BK.', 'K (to complete the prefix BK)', 'prefix');

  CAT_CODES.forEach(function (c) {
    const n = CATEGORIES[c].name;
    addState('q' + c,       'Recognized ' + n + ' prefix; expects the first hyphen.',  'the first hyphen "-"',          'separator');
    addState('q' + c + '1', 'First hyphen read; expects year digit 1.',                'the first year digit (0–9)',    'digits');
    addState('q' + c + '2', 'First year digit read; expects year digit 2.',            'the second year digit (0–9)',   'digits');
    addState('q' + c + '3', 'Two year digits read; expects second hyphen.',            'the second hyphen "-"',         'separator');
    addState('q' + c + '4', 'Second hyphen read; expects serial digit 1.',             'the first serial digit (0–9)',  'digits');
    addState('q' + c + '5', 'First serial digit read; expects serial digit 2.',        'the second serial digit (0–9)', 'digits');
    addState('q' + c + '6', 'Two serial digits read; expects serial digit 3.',         'the third (last) serial digit (0–9)', 'digits');
    addState('q' + c + 'F', 'ACCEPTING — complete ' + n + ' code.',                    'nothing (the code is already complete)', 'extra');
  });
  addState('qD', 'Dead state; every symbol loops back to qD.', 'nothing (dead state)', 'prefix');

  const START = 'q0';
  const DEAD = 'qD';
  const ACCEPTING = CAT_CODES.map(function (c) { return CATEGORIES[c].accept; });

  /* ---- transition function δ : Q × Σ → Q  (total, every cell filled) ------ */
  const delta = {};
  STATES.forEach(function (s) {
    delta[s] = {};
    SYMBOL_CLASSES.forEach(function (k) { delta[s][k] = DEAD; });   // default: dead
  });

  // start and prefix branches
  delta.q0.E = 'qE';
  delta.q0.C = 'qC';
  delta.q0.B = 'qB';
  delta.qE.L = 'qEL';
  delta.qC.L = 'qCL';
  delta.qB.K = 'qBK';

  // one identical lane per category:  -  d  d  -  d  d  d
  CAT_CODES.forEach(function (c) {
    const p = 'q' + c;
    delta[p]['-']          = p + '1';
    delta[p + '1'].DIGIT   = p + '2';
    delta[p + '2'].DIGIT   = p + '3';
    delta[p + '3']['-']    = p + '4';
    delta[p + '4'].DIGIT   = p + '5';
    delta[p + '5'].DIGIT   = p + '6';
    delta[p + '6'].DIGIT   = p + 'F';
    // qXXF keeps the default: every symbol -> qD (extra characters are rejected)
  });

  /* ---- helpers ----------------------------------------------------------- */
  function laneOf(state) {
    if (state === 'qE') return 'EL';
    if (state === 'qC') return 'CL';
    if (state === 'qB') return 'BK';
    const m = /^q(EL|CL|BK)/.exec(state);
    return m ? m[1] : null;
  }

  function show(ch) {
    return ch === ' ' ? '(space)' : '"' + ch + '"';
  }

  /* ---- run the machine on one string ------------------------------------- */
  function run(input) {
    const chars = Array.from(String(input));
    const res = {
      input: String(input),
      steps: [],            // [{index, from, symbol, cls, to}]
      finalState: START,
      accepted: false,
      category: null,       // CATEGORIES entry when accepted
      kind: null,           // alphabet | prefix | separator | digits | incomplete | extra | empty | ok
      failIndex: null,      // index of the symbol that sent the DFA to qD
      reason: '',
    };

    // 1) alphabet check (before DFA processing, as in the proposal)
    const classes = [];
    for (let i = 0; i < chars.length; i++) {
      const k = classify(chars[i]);
      if (k === null) {
        const ch = chars[i];
        let hint = '';
        if (/[a-z]/.test(ch)) hint = ' — only uppercase letters are allowed';
        else if (ch === ' ') hint = ' — spaces are not allowed';
        res.kind = 'alphabet';
        res.failIndex = i;
        res.finalState = null;
        res.reason = 'Character ' + show(ch) + ' at position ' + (i + 1) +
          ' is outside the alphabet Σ' + hint;
        return res;
      }
      classes.push(k);
    }

    // 2) the DFA: one transition per symbol
    let state = START;
    for (let i = 0; i < chars.length; i++) {
      const next = delta[state][classes[i]];
      res.steps.push({ index: i, from: state, symbol: chars[i], cls: classes[i], to: next });
      if (next === DEAD && state !== DEAD && res.failIndex === null) res.failIndex = i;
      state = next;
    }
    res.finalState = state;

    // 3) accept iff the final state is in F
    if (ACCEPTING.indexOf(state) >= 0) {
      const code = state.slice(1, 3);
      res.accepted = true;
      res.category = CATEGORIES[code];
      res.kind = 'ok';
      res.reason = 'Accepted in ' + state + ' — ' + res.category.name + ' (' + code + ')';
      return res;
    }

    if (res.failIndex !== null) {
      const st = res.steps[res.failIndex];
      const pos = res.failIndex + 1;
      res.kind = KIND[st.from];
      if (res.kind === 'extra') {
        res.reason = 'Extra character ' + show(st.symbol) + ' at position ' + pos +
          ' — the code was already complete in ' + st.from;
      } else {
        res.reason = 'At position ' + pos + ' got ' + show(st.symbol) + ' in ' + st.from +
          ' — expected ' + EXPECTS[st.from];
      }
    } else if (chars.length === 0) {
      res.kind = 'empty';
      res.reason = 'Empty input — the DFA never left q0';
    } else {
      res.kind = 'incomplete';
      res.reason = 'Input ended in ' + state + ' (not accepting) — still expected ' + EXPECTS[state];
    }
    return res;
  }

  const DFA = {
    CATEGORIES: CATEGORIES, CAT_CODES: CAT_CODES,
    SYMBOL_CLASSES: SYMBOL_CLASSES, CLASS_LABEL: CLASS_LABEL,
    STATES: STATES, START: START, DEAD: DEAD, ACCEPTING: ACCEPTING,
    MEANING: MEANING, EXPECTS: EXPECTS,
    delta: delta, classify: classify, laneOf: laneOf, run: run,
  };

  root.DFA = DFA;
  if (typeof module !== 'undefined' && module.exports) module.exports = DFA;
})(typeof window !== 'undefined' ? window : globalThis);
