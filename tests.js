/* ==========================================================================
   tests.js — 40 test cases (the proposal requires at least 30)
   valid: true  -> must be accepted, and category must match
   valid: false -> must be rejected, and `kind` is the expected failure type
   ========================================================================== */
(function (root) {
  'use strict';

  const TEST_CASES = [
    /* ---- valid codes ---- */
    { input: 'EL-26-105', valid: true, category: 'EL', note: 'Electronics (proposal example)' },
    { input: 'CL-25-007', valid: true, category: 'CL', note: 'Clothing (proposal example)' },
    { input: 'BK-24-310', valid: true, category: 'BK', note: 'Books (proposal example)' },
    { input: 'EL-00-000', valid: true, category: 'EL', note: 'All zeros (leading zeros allowed)' },
    { input: 'CL-99-999', valid: true, category: 'CL', note: 'All nines' },
    { input: 'BK-01-001', valid: true, category: 'BK', note: 'Leading zeros' },
    { input: 'EL-12-345', valid: true, category: 'EL', note: 'Ascending digits' },
    { input: 'CL-00-100', valid: true, category: 'CL', note: 'Zero year, round serial' },
    { input: 'BK-99-000', valid: true, category: 'BK', note: 'Zero serial' },
    { input: 'EL-05-050', valid: true, category: 'EL', note: 'Zeros inside fields' },

    /* ---- wrong or unknown prefix ---- */
    { input: 'XX-26-105', valid: false, kind: 'prefix', note: 'Unrecognized prefix (proposal example)' },
    { input: 'CK-26-105', valid: false, kind: 'prefix', note: 'C followed by wrong letter' },
    { input: 'BL-26-105', valid: false, kind: 'prefix', note: 'B followed by wrong letter' },
    { input: 'EB-26-105', valid: false, kind: 'prefix', note: 'E followed by wrong letter' },
    { input: 'ELL-26-105', valid: false, kind: 'separator', note: 'Prefix has an extra letter' },
    { input: 'E-26-105', valid: false, kind: 'prefix', note: 'Prefix too short' },
    { input: '-26-105', valid: false, kind: 'prefix', note: 'Missing prefix' },
    { input: '26-EL-105', valid: false, kind: 'prefix', note: 'Fields in the wrong order' },

    /* ---- wrong characters in digit fields ---- */
    { input: 'EL-2A-105', valid: false, kind: 'digits', note: 'Letter in year field (proposal example)' },
    { input: 'EL-26-1A5', valid: false, kind: 'digits', note: 'Letter in the middle of the serial' },
    { input: 'EL-26-10A', valid: false, kind: 'digits', note: 'Letter at the end of the serial' },
    { input: 'EL-AB-CDE', valid: false, kind: 'digits', note: 'All letters in numeric fields' },

    /* ---- missing characters ---- */
    { input: 'EL-26-10', valid: false, kind: 'incomplete', note: 'Too few serial digits (proposal example)' },
    { input: 'CL-25-00', valid: false, kind: 'incomplete', note: 'Serial one digit short' },
    { input: 'EL-6-105', valid: false, kind: 'digits', note: 'Year has one digit' },
    { input: 'BK-2-1', valid: false, kind: 'digits', note: 'Both fields too short' },
    { input: 'EL', valid: false, kind: 'incomplete', note: 'Prefix only' },
    { input: 'EL-', valid: false, kind: 'incomplete', note: 'Prefix and one hyphen only' },
    { input: '', valid: false, kind: 'empty', note: 'Empty string' },

    /* ---- extra characters ---- */
    { input: 'EL-26-1050', valid: false, kind: 'extra', note: 'Extra serial digit (proposal example)' },
    { input: 'BK-24-3100', valid: false, kind: 'extra', note: 'Four-digit serial' },
    { input: 'EL-26-105-', valid: false, kind: 'extra', note: 'Trailing hyphen' },
    { input: 'EL-266-105', valid: false, kind: 'separator', note: 'Three-digit year' },

    /* ---- separators ---- */
    { input: 'EL26-105', valid: false, kind: 'separator', note: 'First hyphen missing' },
    { input: 'EL-26105', valid: false, kind: 'separator', note: 'Second hyphen missing' },
    { input: 'EL--26-105', valid: false, kind: 'digits', note: 'Doubled hyphen' },

    /* ---- characters outside Σ ---- */
    { input: 'el-26-105', valid: false, kind: 'alphabet', note: 'Lowercase letters' },
    { input: 'EL 26 105', valid: false, kind: 'alphabet', note: 'Spaces instead of hyphens' },
    { input: 'EL-26-105 ', valid: false, kind: 'alphabet', note: 'Trailing space' },
    { input: 'EL_26_105', valid: false, kind: 'alphabet', note: 'Underscores' },
    { input: 'ÉL-26-105', valid: false, kind: 'alphabet', note: 'Non-ASCII letter' },
  ];

  root.TEST_CASES = TEST_CASES;
  if (typeof module !== 'undefined' && module.exports) module.exports = TEST_CASES;
})(typeof window !== 'undefined' ? window : globalThis);
