const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const bar = fs.readFileSync('mobile/src/components/SchoolSwitcherBar.tsx', 'utf8');

test('header (compact) switcher highlights the selected school distinctly from the blue header', () => {
  assert.match(bar, /styles\.compactChip, active && styles\.compactChipActive/);
  assert.match(bar, /styles\.compactChipText, active && styles\.compactChipTextActive/);
  assert.match(bar, /compactChipActive: \{ backgroundColor: Colors\.white/);
  assert.match(bar, /compactChipTextActive: \{ color: Colors\.primary/);
  const compact = bar.slice(bar.indexOf('if (compact)'), bar.indexOf('return (\n    <View style={styles.wrap}>'));
  assert.doesNotMatch(compact, /styles\.chipActive/);
});
