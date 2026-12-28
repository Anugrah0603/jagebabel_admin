/**
 * Smart Search Engine untuk JageBabel Web Admin
 * Mengimplementasikan 5 prinsip search bar modern:
 * 1. Live suggestion + bold match highlighting
 * 2. Typo-tolerant fuzzy matching (Damerau-Levenshtein) + "Maksud kamu?"
 * 3. Grouped results (Laporan, Donasi, Berita, Pengguna, Navigasi/Aksi)
 * 4. Kosong tetap berguna (Terakhir Dicari + Pencarian Populer + Saran Alternatif)
 * 5. Command Palette (Ctrl+K / Cmd+K)
 */

export const BABEL_SEARCH_VOCABULARY: string[] = [
  'Pangkalpinang',
  'Sungailiat',
  'Belitung',
  'Belitung Timur',
  'Bangka',
  'Bangka Barat',
  'Bangka Tengah',
  'Bangka Selatan',
  'Manggar',
  'Toboali',
  'Muntok',
  'Koba',
  'Tanjung Pandan',
  'Tanjung Pendam',
  'Pasir Padi',
  'Sampah',
  'Limbah',
  'Pencemaran Air',
  'Pencemaran Udara',
  'Hutan & Lahan',
  'Ekosistem',
  'Mangrove',
  'Terumbu Karang',
  'Tambang',
  'Pascatambang',
  'Kolong',
  'Drainase',
  'Banjir Rob',
  'Pesisir',
  'Kebakaran',
  'Rehabilitasi',
  'Reboisasi',
  'Restorasi',
  'Edukasi',
];

export const POPULAR_SEARCHES_BY_SCOPE: Record<string, string[]> = {
  global: ['Pangkalpinang', 'Mangrove', 'Sampah', 'Tambang', 'Belitung'],
  laporan: ['Pangkalpinang', 'Sampah', 'Tambang', 'Hutan', 'Belitung'],
  donasi: ['Mangrove', 'Pesisir', 'Hutan', 'Sampah', 'Air'],
  berita: ['Mangrove', 'Pasir Padi', 'Kolong', 'Drainase', 'Belitung'],
  aspirasi: ['Pesisir', 'Mangrove', 'Sampah', 'Pangkalpinang', 'Belitung'],
  pengguna: ['Pangkalpinang', 'Bangka', 'Belitung', 'Admin'],
  peta: ['Pangkalpinang', 'Pantai Pasir Padi', 'Sungailiat', 'Belitung', 'Tambang'],
};

export function normalizeSearchText(input: string): string {
  return (input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Damerau-Levenshtein distance (menangani salah ketik huruf, hilang 1 huruf, tambah 1 huruf, tukar 2 huruf bersebelahan)
 */
export function damerauLevenshtein(a: string, b: string, maxDist = 2): number {
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > maxDist) return maxDist + 1;
  if (a === b) return 0;
  if (la === 0) return lb;
  if (lb === 0) return la;

  const dp: number[][] = Array.from({ length: la + 1 }, () => new Array<number>(lb + 1).fill(0));
  for (let i = 0; i <= la; i++) dp[i][0] = i;
  for (let j = 0; j <= lb; j++) dp[0][j] = j;

  for (let i = 1; i <= la; i++) {
    let rowMin = maxDist + 1;
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,      // deletion
        dp[i][j - 1] + 1,      // insertion
        dp[i - 1][j - 1] + cost // substitution
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1); // transposition
      }
      dp[i][j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
  }
  return dp[la][lb];
}

function allowedTypoDistance(tokenLen: number): number {
  if (tokenLen <= 3) return 0;
  if (tokenLen <= 4) return 1;
  return 2;
}

export interface FuzzyMatchResult {
  matched: boolean;
  score: number;
  usedFuzzy: boolean;
}

/**
 * Mencocokkan query multi-kata dengan daftar field teks secara cepat & toleran typo.
 */
export function fuzzyMatchFields(query: string, fields: Array<string | null | undefined>): FuzzyMatchResult {
  const normQuery = normalizeSearchText(query);
  if (!normQuery) return { matched: true, score: 100, usedFuzzy: false };

  const combined = normalizeSearchText(fields.filter(Boolean).join(' '));
  if (!combined) return { matched: false, score: 0, usedFuzzy: false };

  // 1. Exact phrase match (tercepat & skor tertinggi)
  if (combined.includes(normQuery)) {
    const startsWithBoost = combined.startsWith(normQuery) ? 10 : 0;
    return { matched: true, score: 100 + startsWithBoost, usedFuzzy: false };
  }

  const queryTokens = normQuery.split(' ').filter(Boolean);
  const words = combined.split(/[\s-]+/).filter(Boolean);

  let totalScore = 0;
  let usedFuzzy = false;

  for (const qt of queryTokens) {
    // 2. Substring / prefix match langsung
    if (combined.includes(qt)) {
      totalScore += 80;
      continue;
    }

    // 3. Typo-tolerant token match (Damerau-Levenshtein)
    const maxDist = allowedTypoDistance(qt.length);
    if (maxDist === 0) {
      return { matched: false, score: 0, usedFuzzy: false };
    }

    let bestDist = maxDist + 1;
    for (const w of words) {
      // Cek juga prefix kata panjang (mis. user ketik "pangkl" untuk "pangkalpinang")
      const candidate = w.length > qt.length + 2 ? w.slice(0, qt.length + 1) : w;
      const d = damerauLevenshtein(qt, candidate, maxDist);
      if (d < bestDist) bestDist = d;
      if (bestDist === 1) break;
    }

    if (bestDist <= maxDist) {
      usedFuzzy = true;
      totalScore += bestDist === 1 ? 62 : 48;
    } else {
      return { matched: false, score: 0, usedFuzzy: false };
    }
  }

  return {
    matched: true,
    score: Math.round(totalScore / Math.max(1, queryTokens.length)),
    usedFuzzy,
  };
}

/**
 * Mencari koreksi "Maksud kamu: ...?" ketika query mengandung typo.
 */
export function getDidYouMean(query: string, extraTerms: string[] = []): string | null {
  const normQuery = normalizeSearchText(query);
  if (normQuery.length < 4) return null;

  const vocab = Array.from(new Set([...BABEL_SEARCH_VOCABULARY, ...extraTerms]))
    .map((v) => v.trim())
    .filter((v) => v.length >= 3);

  const tokens = normQuery.split(' ').filter(Boolean);
  if (tokens.length === 0) return null;

  // Cek seluruh frasa dulu
  const exactInVocab = vocab.some((v) => normalizeSearchText(v) === normQuery);
  if (exactInVocab) return null;

  let bestPhrase: { term: string; dist: number } | null = null;
  const phraseMaxDist = normQuery.length >= 5 ? 2 : 1;
  for (const term of vocab) {
    const nt = normalizeSearchText(term);
    if (nt.includes(normQuery)) return null; // sudah prefix valid, bukan typo
    const d = damerauLevenshtein(normQuery, nt, phraseMaxDist);
    if (d > 0 && d <= phraseMaxDist && (!bestPhrase || d < bestPhrase.dist)) {
      bestPhrase = { term, dist: d };
    }
  }
  if (bestPhrase) return bestPhrase.term;

  // Fallback: koreksi per kata
  if (tokens.length > 1) {
    let changed = false;
    const fixedTokens = tokens.map((tk) => {
      if (tk.length < 4) return tk;
      const maxD = allowedTypoDistance(tk.length);
      let best: { word: string; dist: number } | null = null;
      for (const term of vocab) {
        for (const w of term.split(/\s+/)) {
          const nw = normalizeSearchText(w);
          if (nw === tk || nw.startsWith(tk)) return tk;
          const d = damerauLevenshtein(tk, nw, maxD);
          if (d > 0 && d <= maxD && (!best || d < best.dist)) {
            best = { word: w, dist: d };
          }
        }
      }
      if (best) {
        changed = true;
        return best.word;
      }
      return tk;
    });
    if (changed) return fixedTokens.join(' ');
  }

  return null;
}

/**
 * Memecah teks menjadi segmen normal & bold untuk menyorot huruf yang cocok.
 */
export function splitHighlightSegments(
  text: string,
  query: string
): Array<{ text: string; match: boolean }> {
  const q = query.trim();
  if (!q || !text) return [{ text, match: false }];

  const tokens = q
    .split(/\s+/)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .filter((t) => t.length >= 2);
  if (tokens.length === 0) return [{ text, match: false }];

  const regex = new RegExp(`(${tokens.join('|')})`, 'gi');
  const parts = text.split(regex);
  return parts
    .filter((p) => p.length > 0)
    .map((p) => ({
      text: p,
      match: tokens.some((tk) => new RegExp(`^${tk}$`, 'i').test(p)),
    }));
}

// ============================================================================
// RECENT SEARCH HISTORY (localStorage, per scope, maks 5 item)
// ============================================================================
const STORAGE_PREFIX = 'jgb_recent_search_';

export function getRecentSearches(scope: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${scope}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 5)
      : [];
  } catch {
    return [];
  }
}

export function addRecentSearch(scope: string, term: string): string[] {
  const clean = term.trim();
  if (clean.length < 2 || typeof window === 'undefined') return getRecentSearches(scope);
  const prev = getRecentSearches(scope);
  const next = [clean, ...prev.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 5);
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${scope}`, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function removeRecentSearch(scope: string, term: string): string[] {
  const prev = getRecentSearches(scope);
  const next = prev.filter((x) => x.toLowerCase() !== term.toLowerCase());
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(`${STORAGE_PREFIX}${scope}`, JSON.stringify(next));
    } catch {
      // Ignore
    }
  }
  return next;
}
