// Real-time Latin-to-Ethiopic phonetic transliteration engine.
// Consonant + e / u / i / a / E / (none) / o yields orders 1 through 7.
// Supports digraphs: sh, ch, gn, zh (plus ts).

const VOWEL_ORDER = {
  e: 0, // 1st order (ግዕዝ)
  u: 1, // 2nd order (ካዕብ)
  i: 2, // 3rd order (ሣልስ)
  a: 3, // 4th order (ራብዕ)
  E: 4, // 5th order (ኃምስ)
  o: 6, // 7th order (ሳብዕ)
};

const CONSONANT_BASE = {
  h: 0x1200, // ሀ
  l: 0x1208, // ለ
  H: 0x1210, // ሐ
  m: 0x1218, // መ
  r: 0x1228, // ረ
  s: 0x1230, // ሰ
  S: 0x1238, // ሸ
  q: 0x1240, // ቀ
  b: 0x1260, // በ
  v: 0x1268, // ቨ
  t: 0x1270, // ተ
  c: 0x1278, // ቸ
  n: 0x1290, // ነ
  N: 0x1298, // ኘ
  k: 0x12a8, // ከ
  w: 0x12c8, // ወ
  z: 0x12d8, // ዘ
  Z: 0x12e0, // ዠ
  y: 0x12e8, // የ
  d: 0x12f0, // ደ
  j: 0x1300, // ጀ
  g: 0x1308, // ገ
  T: 0x1320, // ጠ
  C: 0x1328, // ጨ
  P: 0x1330, // ጰ
  x: 0x1338, // ጸ
  f: 0x1348, // ፈ
  p: 0x1350, // ፐ
};

const STANDALONE_VOWEL = {
  e: 'አ',
  u: 'ኡ',
  i: 'ኢ',
  a: 'ኣ',
  E: 'ኤ',
  o: 'ኦ',
};

export function transliterateAmharic(input) {
  if (!input) return '';
  let out = '';
  let i = 0;

  while (i < input.length) {
    const ch = input[i];
    const nextTwo = input.slice(i, i + 2).toLowerCase();

    let base = null;
    let step = 1;

    if (nextTwo === 'sh') {
      base = CONSONANT_BASE.S; // ሸ
      step = 2;
    } else if (nextTwo === 'ch') {
      base = CONSONANT_BASE.c; // ቸ
      step = 2;
    } else if (nextTwo === 'gn') {
      base = CONSONANT_BASE.N; // ኘ
      step = 2;
    } else if (nextTwo === 'zh') {
      base = CONSONANT_BASE.Z; // ዠ
      step = 2;
    } else if (nextTwo === 'ts') {
      base = CONSONANT_BASE.x; // ጸ
      step = 2;
    } else if (CONSONANT_BASE[ch] !== undefined) {
      base = CONSONANT_BASE[ch];
      step = 1;
    }

    if (base !== null) {
      const vowelChar = input[i + step];
      if (vowelChar && VOWEL_ORDER[vowelChar] !== undefined) {
        out += String.fromCodePoint(base + VOWEL_ORDER[vowelChar]);
        i += step + 1;
      } else {
        // 6th order (ሳድስ) when consonant has no following vowel
        out += String.fromCodePoint(base + 5);
        i += step;
      }
      continue;
    }

    if (STANDALONE_VOWEL[ch]) {
      out += STANDALONE_VOWEL[ch];
      i += 1;
      continue;
    }

    if (ch === '.') {
      out += '።';
    } else if (ch === ',') {
      out += '፣';
    } else {
      out += ch;
    }
    i += 1;
  }

  return out;
}
