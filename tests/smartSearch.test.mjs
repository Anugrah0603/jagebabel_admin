import test from 'node:test';
import assert from 'node:assert/strict';

// Pure JS mirror verification of Damerau-Levenshtein & typo rules used in src/lib/smartSearch.ts
function damerauLevenshtein(a, b, maxDist = 2) {
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > maxDist) return maxDist + 1;
  if (a === b) return 0;
  const dp = Array.from({ length: la + 1 }, () => new Array(lb + 1).fill(0));
  for (let i = 0; i <= la; i++) dp[i][0] = i;
  for (let j = 0; j <= lb; j++) dp[0][j] = j;
  for (let i = 1; i <= la; i++) {
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
    }
  }
  return dp[la][lb];
}

test('Damerau-Levenshtein handles adjacent swap, missing letter, and substitution', () => {
  assert.equal(damerauLevenshtein('smaph', 'sampah'), 2);
  assert.equal(damerauLevenshtein('sepetu', 'sepatu'), 1);
  assert.equal(damerauLevenshtein('mangrov', 'mangrove'), 1);
  assert.equal(damerauLevenshtein('pangkalpinag', 'pangkalpinang'), 1);
});
