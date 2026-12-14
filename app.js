import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js';
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  increment,
  onSnapshot,
  setDoc,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';
import { AUTHORIZED_ADMIN_EMAILS, FIREBASE_CONFIG } from './firebase-config.js';
import { transliterateAmharic } from './transliterate.js';

const app = initializeApp(FIREBASE_CONFIG);
const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
const db = FIREBASE_CONFIG.firestoreDatabaseId
  ? getFirestore(app, FIREBASE_CONFIG.firestoreDatabaseId)
  : getFirestore(app);

const LOCAL_CACHE_KEY = 'abyssinia_site_cache_v1';
const GENERIC_ACCESS_DENIED_MSG = 'Access denied. This account is not authorized.';

function handleFirestoreError(error) {
  return new Error(error instanceof Error ? error.message : 'Request could not be completed.');
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'site', 'release'));
  } catch {
    // Silent connectivity check; cached defaults keep public view usable offline
  }
}
void testConnection();

function isAuthorizedEmail(email) {
  if (!email) return false;
  return AUTHORIZED_ADMIN_EMAILS.includes(String(email).trim().toLowerCase());
}

function isVerifiedAdminSession(user = state.user) {
  return Boolean(user && user.emailVerified && isAuthorizedEmail(user.email));
}

function sanitizeHttpsUrl(raw, maxLen = 600) {
  const trimmed = String(raw || '').trim();
  if (!trimmed || trimmed.length > maxLen || /\s/.test(trimmed)) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return '';
    return parsed.href;
  } catch {
    return '';
  }
}

function sanitizeHexColor(raw, fallback) {
  const trimmed = String(raw || '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed : fallback;
}

function sanitizeEmail(raw, fallback = AUTHORIZED_ADMIN_EMAILS[0]) {
  const trimmed = String(raw || '').trim();
  if (!trimmed || trimmed.length > 150) return fallback;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed) ? trimmed : fallback;
}

function sanitizeId(raw, fallback) {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 64);
  return cleaned || fallback;
}

const DEFAULT_RELEASE = {
  apkUrl: '',
  version: '',
  sizeMB: '',
  minAndroid: '',
  downloadsEnabled: true,
};

const DEFAULT_FEATURES = [
  {
    id: 'phonetic',
    glyph: 'ሀ',
    title: 'Phonetic Ethiopic typing',
    text: 'Type "selam" to get ሰላም across all seven vowel orders.',
    accent: 'gold',
    visible: true,
  },
  {
    id: 'themes',
    glyph: 'ቀ',
    title: 'Keyboard themes',
    text: 'Switch between dark, light, and colorful keyboard themes.',
    accent: 'gold',
    visible: true,
  },
  {
    id: 'suggestions',
    glyph: 'ቃ',
    title: 'Word suggestions & auto-correct',
    text: 'Smart predictions and spelling fixes as you type.',
    accent: 'red',
    visible: true,
  },
  {
    id: 'voice',
    glyph: 'ድ',
    title: 'Amharic voice typing',
    text: 'Speak naturally to turn voice into Amharic text.',
    accent: 'green',
    visible: true,
  },
  {
    id: 'stickers',
    glyph: 'ስ',
    title: 'Built-in stickers',
    text: 'Send stickers straight from your keyboard in chat apps.',
    accent: 'gold',
    visible: true,
  },
];

const DEFAULT_THEMES = [
  {
    id: 'forest',
    name: 'Forest Green',
    sampleText: 'ሰላም እንዴት ነህ?',
    bgColor: '#EBF0E8',
    keyBgColor: '#12583F',
    keyTextColor: '#FFFFFF',
    accentColor: '#F2B308',
    previewImage: '',
  },
  {
    id: 'ink',
    name: 'Night Ink',
    sampleText: 'ቡና እንጠጣ',
    bgColor: '#0A1D16',
    keyBgColor: '#214537',
    keyTextColor: '#FFFFFF',
    accentColor: '#D13B2C',
    previewImage: '',
  },
  {
    id: 'paper',
    name: 'Clean Paper',
    sampleText: 'ኢትዮጵያ',
    bgColor: '#FFFFFF',
    keyBgColor: '#EBF0E8',
    keyTextColor: '#0A1D16',
    accentColor: '#0A3528',
    previewImage: '',
  },
  {
    id: 'gold',
    name: 'Gold Accent',
    sampleText: 'አመሰግናለሁ',
    bgColor: '#FFF7DE',
    keyBgColor: '#FFFFFF',
    keyTextColor: '#0A1D16',
    accentColor: '#0A1D16',
    previewImage: '',
  },
];

const DEFAULT_CONTENT = {
  heroHeadline: 'Amharic phonetic keyboard for Android',
  heroText:
    'Type naturally with phonetic Ethiopic letters, custom themes, smart suggestions, voice typing, and stickers.',
  installHeadline: 'Ready to type in Amharic?',
  installText:
    'Open the downloaded APK, allow install if Android prompts, then enable Abyssinia Keyboard in Settings.',
  featuresList: DEFAULT_FEATURES.map((f) => ({ ...f })),
  aboutText: [
    '# About Abyssinia Keyboard',
    '',
    'Abyssinia Keyboard is a native Android keyboard built for everyday Amharic and English messaging.',
    '',
    'We distribute the APK directly from this website so anyone with an Android phone can download and install updates without needing a store account.',
    '',
    '# Questions and feedback',
    '',
    'Send bug reports, device notes, or feature requests using the email link or form below.',
  ].join('\n'),
  contactEmail: AUTHORIZED_ADMIN_EMAILS[0],
  privacyText: [
    '# What stays on your phone',
    '',
    'Abyssinia Keyboard processes what you type on your Android device so you can write messages, notes, and searches in Amharic and English.',
    '',
    '# Permissions the app may ask for',
    '',
    '- Microphone access is optional and only used when you tap the voice typing key.',
    '- Network access is not required for regular typing.',
    '',
    '# What this website collects',
    '',
    '- Clicking Download APK adds 1 to a total download counter. No personal device IDs or IP addresses are stored with that count.',
    '- Sending an email opens your own mail app and goes directly to the support email address.',
    '',
    '# Contact',
    '',
    `If you have questions about this privacy policy, email ${AUTHORIZED_ADMIN_EMAILS[0]}.`,
  ].join('\n'),
};

const DEFAULT_SHOTS = {
  images: [],
  themes: DEFAULT_THEMES.map((t) => ({ ...t })),
  heroImage: '',
};

function sanitizeRelease(raw) {
  return {
    apkUrl: sanitizeHttpsUrl(raw?.apkUrl),
    version: String(raw?.version || '').trim().slice(0, 40),
    sizeMB: String(raw?.sizeMB || '').trim().slice(0, 40),
    minAndroid: String(raw?.minAndroid || '').trim().slice(0, 40),
    downloadsEnabled: raw?.downloadsEnabled !== false,
  };
}

function normalizeFeatures(rawContent) {
  if (Array.isArray(rawContent?.featuresList)) {
    return rawContent.featuresList.slice(0, 12).map((f, idx) => ({
      id: sanitizeId(f?.id, `feat-${idx + 1}`),
      glyph: String(f?.glyph || 'ሀ').trim().slice(0, 16) || 'ሀ',
      title: String(f?.title || 'Feature').trim().slice(0, 120) || 'Feature',
      text: String(f?.text || '').trim().slice(0, 400),
      accent: ['green', 'gold', 'red'].includes(f?.accent) ? f.accent : 'green',
      visible: f?.visible !== false,
    }));
  }
  if (typeof rawContent?.features === 'string' && rawContent.features.trim()) {
    return rawContent.features
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 12)
      .map((line, idx) => {
        const [glyph, title, text] = line.split('|').map((s) => s.trim());
        return {
          id: `feat-${idx + 1}`,
          glyph: (glyph || 'ሀ').slice(0, 16),
          title: (title || 'Feature').slice(0, 120),
          text: (text || '').slice(0, 400),
          accent: ['green', 'gold', 'red'][idx % 3],
          visible: true,
        };
      });
  }
  return DEFAULT_FEATURES.map((f) => ({ ...f }));
}

function sanitizeContent(raw) {
  return {
    heroHeadline:
      String(raw?.heroHeadline || DEFAULT_CONTENT.heroHeadline).trim().slice(0, 180) ||
      DEFAULT_CONTENT.heroHeadline,
    heroText:
      String(raw?.heroText || DEFAULT_CONTENT.heroText).trim().slice(0, 600) ||
      DEFAULT_CONTENT.heroText,
    installHeadline:
      String(raw?.installHeadline || DEFAULT_CONTENT.installHeadline).trim().slice(0, 180) ||
      DEFAULT_CONTENT.installHeadline,
    installText:
      String(raw?.installText || DEFAULT_CONTENT.installText).trim().slice(0, 500) ||
      DEFAULT_CONTENT.installText,
    featuresList: normalizeFeatures(raw || DEFAULT_CONTENT),
    aboutText:
      String(raw?.aboutText || DEFAULT_CONTENT.aboutText).trim().slice(0, 5000) ||
      DEFAULT_CONTENT.aboutText,
    contactEmail: sanitizeEmail(raw?.contactEmail, DEFAULT_CONTENT.contactEmail),
    privacyText:
      String(raw?.privacyText || DEFAULT_CONTENT.privacyText).trim().slice(0, 15000) ||
      DEFAULT_CONTENT.privacyText,
  };
}

function normalizeThemes(rawThemes) {
  if (Array.isArray(rawThemes) && rawThemes.length > 0) {
    return rawThemes.slice(0, 8).map((t, idx) => ({
      id: sanitizeId(t?.id, `theme-${idx + 1}`),
      name: String(t?.name || `Theme ${idx + 1}`).trim().slice(0, 60) || `Theme ${idx + 1}`,
      sampleText: String(t?.sampleText || 'ሰላም').trim().slice(0, 120),
      bgColor: sanitizeHexColor(t?.bgColor, '#EBF0E8'),
      keyBgColor: sanitizeHexColor(t?.keyBgColor, '#12583F'),
      keyTextColor: sanitizeHexColor(t?.keyTextColor, '#FFFFFF'),
      accentColor: sanitizeHexColor(t?.accentColor, '#F2B308'),
      previewImage: sanitizeHttpsUrl(t?.previewImage),
    }));
  }
  return DEFAULT_THEMES.map((t) => ({ ...t }));
}

function sanitizeShots(raw) {
  const images = Array.isArray(raw?.images)
    ? raw.images.map((url) => sanitizeHttpsUrl(url)).filter(Boolean).slice(0, 8)
    : [];
  return {
    images,
    themes: normalizeThemes(raw?.themes),
    heroImage: sanitizeHttpsUrl(raw?.heroImage),
  };
}

function readLocalCache() {
  try {
    const raw = window.localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function writeLocalCache() {
  try {
    window.localStorage.setItem(
      LOCAL_CACHE_KEY,
      JSON.stringify({
        release: sanitizeRelease(state.release),
        content: sanitizeContent(state.content),
        shots: sanitizeShots(state.shots),
        localDownloadCount:
          typeof state.localDownloadCount === 'number' && state.localDownloadCount >= 0
            ? state.localDownloadCount
            : 0,
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

const cached = readLocalCache();

const state = {
  route: parseHashRoute(),
  release: sanitizeRelease(cached?.release || DEFAULT_RELEASE),
  content: sanitizeContent(cached?.content || DEFAULT_CONTENT),
  shots: sanitizeShots(cached?.shots || DEFAULT_SHOTS),
  downloadsCount: null,
  localDownloadCount:
    typeof cached?.localDownloadCount === 'number' && cached.localDownloadCount >= 0
      ? cached.localDownloadCount
      : 0,
  authReady: false,
  user: null,
  demoInput: 'selam',
  toast: null,
  loginModalOpen: false,
  loginModalError: null,
  authSetupGuideOpen: false,
  signingIn: false,
  adminTab: 'apk',
  expandedFeatureIdx: 0,
  adminDirty: false,
  confirmReset: false,
  isSynced: true,
  storageNote: 'Firestore live',
};

let authInFlight = false;
let logoTapCount = 0;
let logoTapTimer = null;

function parseHashRoute() {
  const raw = window.location.hash.replace(/^#/, '') || '/';
  if (raw === '/privacy') return '/privacy';
  if (raw === '/about') return '/about';
  if (raw === '/admin') return '/admin';
  return '/';
}

function hasEthiopic(text) {
  return /[\u1200-\u137F]/.test(text);
}

function clearAdminSessionState() {
  state.user = null;
  state.downloadsCount = null;
  state.adminDirty = false;
  state.confirmReset = false;
  state.expandedFeatureIdx = 0;
}

function el(tag, attrs = null, ...children) {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'className') {
        node.className = String(v);
      } else if (k === 'style' && typeof v === 'object') {
        Object.assign(node.style, v);
      } else if (k === 'value') {
        node.value = String(v);
      } else if (k === 'checked') {
        node.checked = Boolean(v);
      } else if (k === 'disabled') {
        node.disabled = Boolean(v);
      } else if (k === 'hidden') {
        node.hidden = Boolean(v);
      } else if (k === 'selected') {
        node.selected = Boolean(v);
      } else if (k === 'htmlFor') {
        node.htmlFor = String(v);
      } else if (k === 'dataset' && typeof v === 'object') {
        for (const [dk, dv] of Object.entries(v)) {
          node.dataset[dk] = String(dv);
        }
      } else if (v === true) {
        node.setAttribute(k, '');
      } else {
        node.setAttribute(k, String(v));
      }
    }
  }
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    if (child instanceof Node) {
      node.appendChild(child);
    } else {
      node.appendChild(document.createTextNode(String(child)));
    }
  }
  return node;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

const ICON_SPECS = {
  up: { size: 16, strokeWidth: '2.2', shapes: [['path', { d: 'M18 15l-6-6-6 6' }]] },
  down: { size: 16, strokeWidth: '2.2', shapes: [['path', { d: 'M6 9l6 6 6-6' }]] },
  eye: {
    size: 16,
    strokeWidth: '2.1',
    shapes: [
      ['path', { d: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z' }],
      ['circle', { cx: '12', cy: '12', r: '3' }],
    ],
  },
  eyeOff: {
    size: 16,
    strokeWidth: '2.1',
    shapes: [
      ['path', { d: 'M17.94 17.94A10.94 10.94 0 0 1 12 19c-6.5 0-10-7-10-7a18.5 18.5 0 0 1 5.06-5.94' }],
      ['path', { d: 'M9.9 4.24A10.94 10.94 0 0 1 12 4c6.5 0 10 7 10 7a18.5 18.5 0 0 1-2.16 3.19' }],
      ['path', { d: 'M1 1l22 22' }],
    ],
  },
  trash: {
    size: 16,
    strokeWidth: '2.1',
    shapes: [
      ['path', { d: 'M3 6h18' }],
      ['path', { d: 'M8 6V4h8v2' }],
      ['path', { d: 'M19 6l-1 14H6L5 6' }],
    ],
  },
  plus: {
    size: 16,
    strokeWidth: '2.4',
    shapes: [
      ['path', { d: 'M12 5v14' }],
      ['path', { d: 'M5 12h14' }],
    ],
  },
  pkg: {
    size: 17,
    strokeWidth: '2',
    shapes: [
      ['path', { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' }],
      ['polyline', { points: '7 10 12 15 17 10' }],
      ['line', { x1: '12', y1: '15', x2: '12', y2: '3' }],
    ],
  },
  grid: {
    size: 17,
    strokeWidth: '2',
    shapes: [
      ['rect', { x: '3', y: '3', width: '7', height: '7', rx: '1' }],
      ['rect', { x: '14', y: '3', width: '7', height: '7', rx: '1' }],
      ['rect', { x: '14', y: '14', width: '7', height: '7', rx: '1' }],
      ['rect', { x: '3', y: '14', width: '7', height: '7', rx: '1' }],
    ],
  },
  palette: {
    size: 17,
    strokeWidth: '2',
    shapes: [
      ['rect', { x: '3', y: '3', width: '18', height: '18', rx: '2' }],
      ['circle', { cx: '8.5', cy: '8.5', r: '1.5' }],
      ['path', { d: 'M21 15l-5-5L5 21' }],
    ],
  },
  fileText: {
    size: 17,
    strokeWidth: '2',
    shapes: [
      ['path', { d: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z' }],
      ['polyline', { points: '14 2 14 8 20 8' }],
      ['line', { x1: '16', y1: '13', x2: '8', y2: '13' }],
      ['line', { x1: '16', y1: '17', x2: '8', y2: '17' }],
    ],
  },
  external: {
    size: 15,
    strokeWidth: '2.1',
    shapes: [
      ['path', { d: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6' }],
      ['polyline', { points: '15 3 21 3 21 9' }],
      ['line', { x1: '10', y1: '14', x2: '21', y2: '3' }],
    ],
  },
  signout: {
    size: 15,
    strokeWidth: '2.1',
    shapes: [
      ['path', { d: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4' }],
      ['polyline', { points: '16 17 21 12 16 7' }],
      ['line', { x1: '21', y1: '12', x2: '9', y2: '12' }],
    ],
  },
  reset: {
    size: 15,
    strokeWidth: '2.1',
    shapes: [
      ['polyline', { points: '1 4 1 10 7 10' }],
      ['path', { d: 'M3.51 15a9 9 0 1 0 2.13-9.36L1 10' }],
    ],
  },
};

function createSvgIcon(name) {
  const spec = ICON_SPECS[name];
  if (!spec) return document.createTextNode('');
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', String(spec.size));
  svg.setAttribute('height', String(spec.size));
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', spec.strokeWidth);
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  for (const [shapeTag, shapeAttrs] of spec.shapes) {
    const child = document.createElementNS(SVG_NS, shapeTag);
    for (const [k, v] of Object.entries(shapeAttrs)) {
      child.setAttribute(k, v);
    }
    svg.appendChild(child);
  }
  return svg;
}

function renderRichTextNodes(raw) {
  const lines = String(raw || '').split('\n');
  const nodes = [];
  let currentList = null;

  const flushList = () => {
    if (currentList) {
      nodes.push(currentList);
      currentList = null;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      continue;
    }

    if (line.startsWith('# ')) {
      flushList();
      const headingText = line.slice(2).trim();
      nodes.push(el('h2', hasEthiopic(headingText) ? { lang: 'am' } : null, headingText));
    } else if (line.startsWith('- ')) {
      if (!currentList) currentList = el('ul');
      const itemText = line.slice(2).trim();
      currentList.appendChild(el('li', hasEthiopic(itemText) ? { lang: 'am' } : null, itemText));
    } else {
      flushList();
      nodes.push(el('p', hasEthiopic(line) ? { lang: 'am' } : null, line));
    }
  }

  flushList();
  return nodes;
}

function showToast(type, text) {
  state.toast = { type, text: String(text || '') };
  render();
}

function clearToast() {
  state.toast = null;
}

function buildDownloadButton(extraClass = '') {
  const enabled = state.release.downloadsEnabled !== false;
  const apkUrl = sanitizeHttpsUrl(state.release.apkUrl);
  const version = String(state.release.version || '').trim();
  const versionSpan = version ? el('span', { className: 'btn-version' }, version) : null;
  const className = `btn-download ${extraClass}`.trim();

  if (!enabled) {
    return el(
      'a',
      {
        className,
        href: '#/about',
        'aria-disabled': 'true',
        'data-download-paused': 'true',
      },
      'Downloads paused ',
      versionSpan
    );
  }

  if (!apkUrl) {
    return el(
      'a',
      {
        className,
        href: '#/about',
        'aria-disabled': 'true',
        'data-download-pending': 'true',
      },
      'Download APK ',
      versionSpan
    );
  }

  return el(
    'a',
    {
      className,
      href: apkUrl,
      target: '_blank',
      rel: 'noopener noreferrer',
      'data-download-apk': 'true',
    },
    'Download APK ',
    versionSpan
  );
}

function buildReleaseSpecs() {
  const size = String(state.release.sizeMB || '').trim();
  const minAndroid = String(state.release.minAndroid || '').trim();
  if (!size && !minAndroid) return null;

  const items = [];
  if (size) {
    const label = /mb|gb|kb/i.test(size) ? size : `${size} MB`;
    items.push(el('span', null, `Size: ${label}`));
  }
  if (minAndroid) {
    items.push(el('span', null, `Requires: ${minAndroid}`));
  }
  return el('div', { className: 'release-specs' }, items);
}

function renderThemeAndShotFrames() {
  const row1 = ['ሀ', 'ለ', 'ሐ', 'መ', 'ሠ', 'ረ', 'ሰ'];
  const row2 = ['አ', 'በ', 'ገ', 'ደ', 'ሀ', 'ወ', 'ዘ'];

  const uploadedFrames = (state.shots.images || [])
    .map((rawSrc) => sanitizeHttpsUrl(rawSrc))
    .filter(Boolean)
    .map((src, idx) =>
      el(
        'div',
        { className: 'phone-frame' },
        el('img', {
          src,
          alt: `Abyssinia Keyboard screenshot ${idx + 1}`,
          referrerpolicy: 'no-referrer',
        })
      )
    );

  const themeFrames = (state.shots.themes || []).map((theme) => {
    const safePreview = sanitizeHttpsUrl(theme.previewImage);
    if (safePreview) {
      return el(
        'div',
        { className: 'phone-frame' },
        el('img', {
          className: 'mockup-preview-img',
          src: safePreview,
          alt: `${theme.name} keyboard theme preview`,
          referrerpolicy: 'no-referrer',
        }),
        el('div', { className: 'mockup-theme-label' }, theme.name)
      );
    }

    const bgColor = sanitizeHexColor(theme.bgColor, '#EBF0E8');
    const keyBgColor = sanitizeHexColor(theme.keyBgColor, '#12583F');
    const keyTextColor = sanitizeHexColor(theme.keyTextColor, '#FFFFFF');
    const accentColor = sanitizeHexColor(theme.accentColor, '#F2B308');
    const screenColor = bgColor.toUpperCase() === '#0A1D16' ? '#FFFFFF' : '#0A1D16';
    const enterTextColor = accentColor.toUpperCase() === '#F2B308' ? '#0A1D16' : '#FFFFFF';

    const makeKey = (label, isAccent = false) =>
      el(
        'div',
        {
          className: 'mockup-key',
          style: {
            background: isAccent ? accentColor : keyBgColor,
            color: isAccent ? enterTextColor : keyTextColor,
          },
        },
        label
      );

    return el(
      'div',
      { className: 'phone-frame' },
      el(
        'div',
        { className: 'mockup-screen', style: { background: bgColor, color: screenColor } },
        el(
          'div',
          {
            className: 'mockup-message amharic',
            lang: 'am',
            style: { background: 'rgba(255,255,255,0.88)', color: '#0A1D16' },
          },
          theme.sampleText
        ),
        el(
          'div',
          {
            className: 'mockup-keys',
            'aria-hidden': 'true',
            style: { background: 'rgba(10, 29, 22, 0.14)' },
          },
          el('div', { className: 'mockup-key-row' }, row1.map((k) => makeKey(k))),
          el('div', { className: 'mockup-key-row' }, row2.map((k) => makeKey(k))),
          el(
            'div',
            { className: 'mockup-space-row' },
            makeKey('123'),
            makeKey('አማርኛ'),
            makeKey('እሺ', true)
          )
        )
      ),
      el('div', { className: 'mockup-theme-label' }, theme.name)
    );
  });

  return [...uploadedFrames, ...themeFrames];
}

function renderHeader() {
  const route = state.route;
  return [
    el('div', { className: 'flag-stripe', 'aria-hidden': 'true' }),
    el(
      'header',
      { className: 'site-header' },
      el(
        'div',
        { className: 'container header-inner' },
        el(
          'a',
          { className: 'brand-link', href: '#/', id: 'secret-logo-trigger' },
          el('span', { className: 'brand-key', 'aria-hidden': 'true' }, 'አ'),
          el('span', { className: 'brand-name' }, 'Abyssinia Keyboard')
        ),
        el(
          'nav',
          { className: 'nav-links', 'aria-label': 'Primary navigation' },
          el('a', { className: `nav-link ${route === '/' ? 'is-active' : ''}`, href: '#/' }, 'Home'),
          el(
            'a',
            { className: `nav-link ${route === '/privacy' ? 'is-active' : ''}`, href: '#/privacy' },
            'Privacy'
          ),
          el(
            'a',
            { className: `nav-link ${route === '/about' ? 'is-active' : ''}`, href: '#/about' },
            'About'
          )
        )
      )
    ),
  ];
}

function renderFooter() {
  const year = new Date().getFullYear();
  return [
    el('div', { className: 'tilet-band', 'aria-hidden': 'true' }),
    el(
      'footer',
      { className: 'site-footer' },
      el(
        'div',
        { className: 'container footer-inner' },
        el('div', null, `© ${year} Abyssinia Keyboard`),
        el(
          'div',
          { className: 'footer-links' },
          el('a', { className: 'footer-link', href: '#/privacy' }, 'Privacy'),
          el('a', { className: 'footer-link', href: '#/about' }, 'Contact')
        )
      )
    ),
  ];
}

function renderHomePage() {
  const visibleFeatures = (state.content.featuresList || []).filter((f) => f.visible !== false);
  const demoOutput = transliterateAmharic(state.demoInput);
  const enabled = state.release.downloadsEnabled !== false;
  const apkUrl = sanitizeHttpsUrl(state.release.apkUrl);

  let statusLine = null;
  if (!enabled) {
    statusLine = el('p', { className: 'hero-direct-note' }, 'APK downloads are paused.');
  } else if (!apkUrl) {
    statusLine = el(
      'p',
      { className: 'hero-direct-note' },
      'APK link will appear here once published.'
    );
  }

  const safeHeroImage = sanitizeHttpsUrl(state.shots.heroImage);
  const heroImageBlock = safeHeroImage
    ? el('img', {
        className: 'hero-preview-img',
        src: safeHeroImage,
        alt: 'Abyssinia Keyboard Android preview',
        referrerpolicy: 'no-referrer',
      })
    : null;

  return [
    el(
      'section',
      { className: 'hero-band' },
      el(
        'div',
        { className: 'container hero-grid' },
        el(
          'div',
          { className: 'hero-copy' },
          el('h1', { className: 'hero-headline' }, state.content.heroHeadline),
          el('p', { className: 'hero-text' }, state.content.heroText),
          el(
            'div',
            { className: 'hero-actions' },
            buildDownloadButton(),
            buildReleaseSpecs(),
            el('p', { className: 'hero-direct-note' }, 'Direct Android APK · No Play Store needed'),
            statusLine
          )
        ),
        el(
          'div',
          { className: 'hero-visual-stack' },
          heroImageBlock,
          el(
            'div',
            { className: 'demo-panel', 'aria-label': 'Live Amharic phonetic typing demo' },
            el(
              'div',
              null,
              el('label', { className: 'demo-label', htmlFor: 'live-phonetic-input' }, 'Try phonetic typing here'),
              el('input', {
                id: 'live-phonetic-input',
                className: 'demo-input',
                type: 'text',
                value: state.demoInput,
                placeholder: 'Type selam, buna, shai, egna...',
                maxlength: '60',
                autocomplete: 'off',
                spellcheck: 'false',
              })
            ),
            el(
              'div',
              { className: 'demo-output-box' },
              el(
                'output',
                {
                  id: 'live-phonetic-output',
                  className: 'demo-output-text',
                  for: 'live-phonetic-input',
                  lang: 'am',
                },
                demoOutput || 'ሰላም'
              )
            ),
            el(
              'div',
              { className: 'demo-presets' },
              ['selam', 'buna', 'shai', 'choma', 'egna'].map((preset) =>
                el(
                  'button',
                  { type: 'button', className: 'demo-preset-btn', 'data-preset': preset },
                  preset
                )
              )
            )
          )
        )
      )
    ),
    el(
      'section',
      { className: 'features-band', 'aria-labelledby': 'features-heading' },
      el(
        'div',
        { className: 'container' },
        el('h2', { id: 'features-heading', className: 'section-heading' }, 'What is inside Abyssinia Keyboard'),
        el(
          'div',
          { className: 'features-grid' },
          visibleFeatures.map((feat, idx) => {
            const isLead = idx === 0;
            const edgeClass = `edge-${feat.accent || 'green'}`;
            return el(
              'article',
              { className: `feature-card ${isLead ? 'is-lead' : edgeClass}` },
              el('div', { className: 'feature-glyph', 'aria-hidden': 'true', lang: 'am' }, feat.glyph),
              el('h3', { className: 'feature-title' }, feat.title),
              el('p', { className: 'feature-desc' }, feat.text)
            );
          })
        )
      )
    ),
    el(
      'section',
      { className: 'shots-band', 'aria-labelledby': 'shots-heading' },
      el(
        'div',
        { className: 'container' },
        el('h2', { id: 'shots-heading', className: 'shots-heading' }, 'Keyboard themes and previews'),
        el(
          'div',
          { className: 'shots-row', tabindex: '0', 'aria-label': 'Phone screenshots and themes' },
          renderThemeAndShotFrames()
        )
      )
    ),
    el(
      'section',
      { className: 'cta-band', 'aria-labelledby': 'cta-heading' },
      el(
        'div',
        { className: 'container cta-inner' },
        el('h2', { id: 'cta-heading', className: 'cta-headline' }, state.content.installHeadline),
        el('p', { className: 'cta-install-note' }, state.content.installText),
        buildDownloadButton(),
        buildReleaseSpecs()
      )
    ),
  ];
}

function renderPrivacyPage() {
  return el(
    'section',
    { className: 'page-section' },
    el(
      'div',
      { className: 'narrow-container' },
      el(
        'article',
        { className: 'page-card' },
        el('h1', { className: 'page-title' }, 'Privacy Policy'),
        el('div', { className: 'rich-text' }, renderRichTextNodes(state.content.privacyText))
      )
    )
  );
}

function renderAboutPage() {
  const email = sanitizeEmail(state.content.contactEmail, AUTHORIZED_ADMIN_EMAILS[0]);
  return el(
    'section',
    { className: 'page-section' },
    el(
      'div',
      { className: 'narrow-container' },
      el(
        'article',
        { className: 'page-card' },
        el('h1', { className: 'page-title' }, 'About and Contact'),
        el('div', { className: 'rich-text' }, renderRichTextNodes(state.content.aboutText)),
        el(
          'p',
          { style: { marginTop: '20px' } },
          'Email directly: ',
          el('a', { href: `mailto:${encodeURIComponent(email)}` }, el('strong', null, email))
        )
      ),
      el(
        'article',
        { className: 'page-card' },
        el('h2', { style: { fontSize: '26px', marginBottom: '16px' } }, 'Send an email'),
        el(
          'form',
          { id: 'contact-mailto-form', className: 'form-stack' },
          el(
            'div',
            null,
            el('label', { className: 'field-label', htmlFor: 'contact-subject' }, 'Subject'),
            el('input', {
              id: 'contact-subject',
              className: 'field-input',
              type: 'text',
              required: true,
              maxlength: '140',
              placeholder: 'Question about Abyssinia Keyboard',
            })
          ),
          el(
            'div',
            null,
            el('label', { className: 'field-label', htmlFor: 'contact-body' }, 'Message'),
            el('textarea', {
              id: 'contact-body',
              className: 'field-textarea',
              required: true,
              maxlength: '2000',
              placeholder: 'Write your message here...',
            })
          ),
          el('div', null, el('button', { type: 'submit', className: 'btn-download' }, 'Open Email App'))
        )
      )
    )
  );
}

function renderToastNode() {
  if (!state.toast) return null;
  const cls =
    state.toast.type === 'error'
      ? 'toast-error'
      : state.toast.type === 'info'
        ? 'toast-info'
        : 'toast-success';
  return el('div', { className: `toast ${cls}`, role: 'status' }, state.toast.text);
}

function renderAuthSetupGuideNode() {
  return el(
    'div',
    null,
    el(
      'button',
      {
        type: 'button',
        className: 'auth-help-toggle',
        'data-toggle-auth-help': 'true',
        'aria-expanded': state.authSetupGuideOpen ? 'true' : 'false',
      },
      state.authSetupGuideOpen ? 'Hide sign-in troubleshooting' : 'Sign-in troubleshooting'
    ),
    state.authSetupGuideOpen
      ? el(
          'div',
          { className: 'auth-setup-box' },
          el('div', { className: 'auth-setup-title' }, 'Firebase Authentication Providers'),
          el(
            'ol',
            { className: 'auth-setup-steps' },
            el(
              'li',
              null,
              'Open ',
              el('strong', null, 'Firebase Console > Authentication > Sign-in method'),
              '.'
            ),
            el(
              'li',
              null,
              'Ensure ',
              el('strong', null, 'Email/Password'),
              ' and ',
              el('strong', null, 'Google'),
              ' sign-in providers are enabled.'
            ),
            el('li', null, 'Sign in using a verified authorized administrator account.')
          )
        )
      : null
  );
}

function renderLoginModal() {
  if (!state.loginModalOpen) return null;
  const errBox = state.loginModalError
    ? el('div', { className: 'toast toast-error', role: 'alert' }, state.loginModalError)
    : null;

  return el(
    'div',
    { className: 'modal-backdrop', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'admin-modal-title' },
    el(
      'div',
      { className: 'modal-card' },
      el(
        'div',
        { className: 'modal-header' },
        el('h2', { id: 'admin-modal-title', style: { fontSize: '24px' } }, 'Admin sign in'),
        el(
          'button',
          { type: 'button', className: 'modal-close', id: 'close-login-modal', 'aria-label': 'Close admin sign in' },
          'Close'
        )
      ),
      errBox,
      el(
        'div',
        { className: 'form-stack' },
        el(
          'button',
          {
            type: 'button',
            id: 'modal-google-signin',
            className: 'btn-download',
            style: { width: '100%' },
            disabled: state.signingIn,
            'aria-disabled': state.signingIn ? 'true' : null,
          },
          state.signingIn ? 'Signing in...' : 'Sign in with Google'
        ),
        el('hr', { className: 'admin-divider' }),
        el(
          'form',
          { id: 'modal-email-signin-form', className: 'form-stack' },
          el(
            'div',
            null,
            el('label', { className: 'field-label-sm', htmlFor: 'modal-email' }, 'Admin email'),
            el('input', {
              id: 'modal-email',
              className: 'field-input-sm',
              type: 'email',
              required: true,
              autocomplete: 'email',
              placeholder: 'admin@example.com',
              disabled: state.signingIn,
            })
          ),
          el(
            'div',
            null,
            el('label', { className: 'field-label-sm', htmlFor: 'modal-password' }, 'Password'),
            el('input', {
              id: 'modal-password',
              className: 'field-input-sm',
              type: 'password',
              required: true,
              autocomplete: 'current-password',
              disabled: state.signingIn,
            })
          ),
          el(
            'button',
            {
              type: 'submit',
              className: 'btn-secondary',
              style: { width: '100%' },
              disabled: state.signingIn,
            },
            state.signingIn ? 'Signing in...' : 'Sign in with Email'
          )
        )
      ),
      renderAuthSetupGuideNode()
    )
  );
}

function renderApkLivePreviewNodes() {
  const isEnabled = state.release.downloadsEnabled !== false;
  const rawUrl = String(state.release.apkUrl || '').trim();
  const safeUrl = sanitizeHttpsUrl(rawUrl);

  let statusHint = 'Add an HTTPS APK URL to activate the live download link.';
  if (!isEnabled) {
    statusHint = 'Public download buttons are currently paused.';
  } else if (safeUrl) {
    statusHint = 'Visitors will download directly from the configured HTTPS URL.';
  } else if (rawUrl) {
    statusHint = 'URL blocked: only https:// links are permitted.';
  }

  const specsNode = buildReleaseSpecs();

  return [
    el('div', { className: 'admin-preview-label' }, 'Live Homepage CTA Preview'),
    el('div', { style: { pointerEvents: 'none' } }, buildDownloadButton()),
    specsNode ||
      el(
        'div',
        { className: 'admin-preview-note' },
        'Optional size and Android version appear here when filled.'
      ),
    el('div', { className: 'admin-preview-note' }, statusHint),
  ];
}

function renderAdminApkTab() {
  const enabled = state.release.downloadsEnabled !== false;
  return el(
    'div',
    { role: 'tabpanel' },
    el(
      'div',
      { className: 'admin-pane-head' },
      el('h2', { className: 'admin-pane-title' }, 'APK Release'),
      el('span', { className: 'admin-pane-count' }, enabled ? 'Active on live site' : 'Paused on live site')
    ),
    el(
      'div',
      { className: 'admin-split' },
      el(
        'div',
        { className: 'form-stack' },
        el(
          'label',
          { className: 'admin-switch-row', htmlFor: 'rel-enabled' },
          el(
            'div',
            null,
            el('div', { className: 'admin-switch-title' }, 'Public APK Downloads'),
            el(
              'div',
              { className: `admin-switch-state ${enabled ? '' : 'is-paused'}` },
              enabled ? 'Enabled' : 'Paused'
            )
          ),
          el(
            'span',
            { className: 'admin-switch-control' },
            el('input', { id: 'rel-enabled', type: 'checkbox', checked: enabled }),
            el('span', { className: 'admin-switch-track', 'aria-hidden': 'true' })
          )
        ),
        el(
          'div',
          null,
          el('label', { className: 'field-label-sm', htmlFor: 'rel-url' }, 'APK Download URL (HTTPS only)'),
          el('input', {
            id: 'rel-url',
            className: 'field-input-sm',
            type: 'url',
            maxlength: '600',
            placeholder: 'https://example.com/abyssinia-keyboard.apk',
            value: state.release.apkUrl,
          })
        ),
        el(
          'div',
          { className: 'admin-grid-2' },
          el(
            'div',
            null,
            el('label', { className: 'field-label-sm', htmlFor: 'rel-version' }, 'Version'),
            el('input', {
              id: 'rel-version',
              className: 'field-input-sm',
              type: 'text',
              maxlength: '40',
              placeholder: '1.0.0',
              value: state.release.version,
            })
          ),
          el(
            'div',
            null,
            el('label', { className: 'field-label-sm', htmlFor: 'rel-size' }, 'File size (optional)'),
            el('input', {
              id: 'rel-size',
              className: 'field-input-sm',
              type: 'text',
              maxlength: '40',
              placeholder: '14 MB',
              value: state.release.sizeMB,
            })
          )
        ),
        el(
          'div',
          null,
          el('label', { className: 'field-label-sm', htmlFor: 'rel-android' }, 'Minimum Android (optional)'),
          el('input', {
            id: 'rel-android',
            className: 'field-input-sm',
            type: 'text',
            maxlength: '40',
            placeholder: 'Android 8.0+',
            value: state.release.minAndroid,
          })
        )
      ),
      el('div', { id: 'admin-apk-live-preview', className: 'admin-preview-panel' }, renderApkLivePreviewNodes())
    )
  );
}

function renderAdminFeaturesTab() {
  const list = state.content.featuresList || [];
  return el(
    'div',
    { role: 'tabpanel' },
    el(
      'div',
      { className: 'admin-pane-head' },
      el(
        'div',
        { style: { display: 'flex', alignItems: 'baseline', gap: '12px' } },
        el('h2', { className: 'admin-pane-title' }, 'Features'),
        el('span', { className: 'admin-pane-count' }, `${list.length} of 12`)
      ),
      el(
        'button',
        { type: 'button', id: 'add-feature-btn', className: 'admin-btn-sm is-primary' },
        createSvgIcon('plus'),
        el('span', null, 'Add feature')
      )
    ),
    list.length === 0
      ? el(
          'div',
          { className: 'admin-empty-box' },
          el('div', null, 'No feature cards configured yet.'),
          el(
            'button',
            { type: 'button', id: 'add-first-feature-btn', className: 'admin-btn-sm is-primary' },
            'Add first feature'
          )
        )
      : el(
          'div',
          { className: 'admin-list', id: 'admin-features-editor' },
          list.map((feat, idx, arr) => {
            const chipClass =
              feat.accent === 'gold' ? 'is-gold' : feat.accent === 'red' ? 'is-red' : '';
            const isVisible = feat.visible !== false;
            const isExpanded = state.expandedFeatureIdx === idx;
            return el(
              'div',
              {
                className: `admin-list-item ${isVisible ? '' : 'is-hidden-row'}`,
                'data-feat-idx': idx,
              },
              el(
                'div',
                { className: 'admin-list-row' },
                el(
                  'button',
                  {
                    type: 'button',
                    className: 'admin-list-row-main',
                    'data-feat-expand': idx,
                    'aria-expanded': isExpanded ? 'true' : 'false',
                  },
                  el(
                    'span',
                    { className: `admin-glyph-chip ${chipClass}`, 'data-feat-preview-glyph': idx },
                    feat.glyph || 'ሀ'
                  ),
                  el(
                    'span',
                    { className: 'admin-row-text' },
                    el(
                      'span',
                      { className: 'admin-row-title', 'data-feat-preview-title': idx },
                      feat.title || 'Untitled feature'
                    ),
                    el(
                      'span',
                      { className: 'admin-row-sub', 'data-feat-preview-text': idx },
                      `${isVisible ? '' : '[Hidden] '}${feat.text || 'No description'}`
                    )
                  )
                ),
                el(
                  'div',
                  { className: 'admin-item-actions' },
                  el(
                    'button',
                    {
                      type: 'button',
                      className: 'admin-icon-btn',
                      'data-feat-up': idx,
                      disabled: idx === 0,
                      'aria-label': 'Move up',
                      title: 'Move up',
                    },
                    createSvgIcon('up')
                  ),
                  el(
                    'button',
                    {
                      type: 'button',
                      className: 'admin-icon-btn',
                      'data-feat-down': idx,
                      disabled: idx === arr.length - 1,
                      'aria-label': 'Move down',
                      title: 'Move down',
                    },
                    createSvgIcon('down')
                  ),
                  el(
                    'button',
                    {
                      type: 'button',
                      className: `admin-icon-btn ${isVisible ? 'is-on' : ''}`,
                      'data-feat-toggle': idx,
                      'aria-label': isVisible ? 'Hide feature' : 'Show feature',
                      title: isVisible ? 'Visible on site' : 'Hidden on site',
                    },
                    createSvgIcon(isVisible ? 'eye' : 'eyeOff')
                  ),
                  el(
                    'button',
                    {
                      type: 'button',
                      className: 'admin-icon-btn is-danger',
                      'data-feat-del': idx,
                      'aria-label': 'Delete feature',
                      title: 'Delete',
                    },
                    createSvgIcon('trash')
                  ),
                  el(
                    'button',
                    {
                      type: 'button',
                      className: `admin-icon-btn ${isExpanded ? 'is-on' : ''}`,
                      'data-feat-expand': idx,
                      'aria-label': isExpanded ? 'Collapse' : 'Edit',
                      title: isExpanded ? 'Collapse' : 'Edit',
                    },
                    createSvgIcon(isExpanded ? 'up' : 'down')
                  )
                )
              ),
              isExpanded
                ? el(
                    'div',
                    { className: 'admin-row-drawer' },
                    el(
                      'div',
                      { className: 'admin-grid-2' },
                      el(
                        'div',
                        null,
                        el('label', { className: 'field-label-sm', htmlFor: `feat-title-${idx}` }, 'Title'),
                        el('input', {
                          id: `feat-title-${idx}`,
                          className: 'field-input-sm',
                          type: 'text',
                          maxlength: '120',
                          value: feat.title,
                          'data-feat-field': 'title',
                          'data-idx': idx,
                        })
                      ),
                      el(
                        'div',
                        { className: 'admin-grid-2' },
                        el(
                          'div',
                          null,
                          el('label', { className: 'field-label-sm', htmlFor: `feat-glyph-${idx}` }, 'Fidel badge'),
                          el('input', {
                            id: `feat-glyph-${idx}`,
                            className: 'field-input-sm',
                            type: 'text',
                            maxlength: '16',
                            value: feat.glyph,
                            'data-feat-field': 'glyph',
                            'data-idx': idx,
                          })
                        ),
                        el(
                          'div',
                          null,
                          el('label', { className: 'field-label-sm', htmlFor: `feat-accent-${idx}` }, 'Accent'),
                          el(
                            'select',
                            {
                              id: `feat-accent-${idx}`,
                              className: 'field-select-sm',
                              'data-feat-field': 'accent',
                              'data-idx': idx,
                            },
                            el('option', { value: 'green', selected: feat.accent === 'green' }, 'Green'),
                            el('option', { value: 'gold', selected: feat.accent === 'gold' }, 'Gold'),
                            el('option', { value: 'red', selected: feat.accent === 'red' }, 'Red')
                          )
                        )
                      )
                    ),
                    el(
                      'div',
                      null,
                      el('label', { className: 'field-label-sm', htmlFor: `feat-text-${idx}` }, 'Description'),
                      el('textarea', {
                        id: `feat-text-${idx}`,
                        className: 'field-textarea-sm',
                        maxlength: '400',
                        value: feat.text,
                        'data-feat-field': 'text',
                        'data-idx': idx,
                      })
                    )
                  )
                : null
            );
          })
        )
  );
}

function renderThemeMiniPreviewNodes(theme) {
  const safePreview = sanitizeHttpsUrl(theme.previewImage);
  if (safePreview) {
    return [
      el('img', {
        src: safePreview,
        alt: theme.name,
        referrerpolicy: 'no-referrer',
        style: { width: '100%', height: '92px', objectFit: 'cover', borderRadius: '10px', display: 'block' },
      }),
    ];
  }

  const keyBg = sanitizeHexColor(theme.keyBgColor, '#12583F');
  const keyText = sanitizeHexColor(theme.keyTextColor, '#FFFFFF');
  const accent = sanitizeHexColor(theme.accentColor, '#F2B308');
  const enterTextColor = accent.toUpperCase() === '#F2B308' ? '#0A1D16' : '#FFFFFF';

  const makeMiniKey = (label, isAccent = false) =>
    el(
      'div',
      {
        className: 'admin-theme-mini-key',
        style: {
          background: isAccent ? accent : keyBg,
          color: isAccent ? enterTextColor : keyText,
        },
      },
      label
    );

  return [
    el('div', { className: 'admin-theme-mini-msg amharic', lang: 'am' }, theme.sampleText || 'ሰላም'),
    el(
      'div',
      { className: 'admin-theme-mini-keys', 'aria-hidden': 'true' },
      makeMiniKey('ሀ'),
      makeMiniKey('ለ'),
      makeMiniKey('መ'),
      makeMiniKey('እሺ', true)
    ),
  ];
}

function renderAdminThemesTab() {
  const safeHeroImage = sanitizeHttpsUrl(state.shots.heroImage);
  const safeShots = (state.shots.images || [])
    .map((url) => sanitizeHttpsUrl(url))
    .filter(Boolean);

  return el(
    'div',
    { role: 'tabpanel' },
    el(
      'div',
      { className: 'admin-pane-head' },
      el(
        'div',
        { style: { display: 'flex', alignItems: 'baseline', gap: '12px' } },
        el('h2', { className: 'admin-pane-title' }, 'Themes & Media'),
        el('span', { className: 'admin-pane-count' }, `${state.shots.themes.length} of 8 themes`)
      ),
      el(
        'button',
        { type: 'button', id: 'add-theme-btn', className: 'admin-btn-sm is-primary' },
        createSvgIcon('plus'),
        el('span', null, 'Add theme')
      )
    ),
    el(
      'div',
      { className: 'admin-theme-grid' },
      state.shots.themes.map((theme, idx) => {
        const bgColor = sanitizeHexColor(theme.bgColor, '#EBF0E8');
        const keyBgColor = sanitizeHexColor(theme.keyBgColor, '#12583F');
        const keyTextColor = sanitizeHexColor(theme.keyTextColor, '#FFFFFF');
        const accentColor = sanitizeHexColor(theme.accentColor, '#F2B308');

        return el(
          'div',
          { className: 'admin-theme-card' },
          el(
            'div',
            {
              className: 'admin-theme-mini-kbd',
              'data-theme-preview': idx,
              style: { background: bgColor },
            },
            renderThemeMiniPreviewNodes(theme)
          ),
          el(
            'div',
            { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' } },
            el('strong', { style: { fontSize: '15px' }, 'data-theme-preview-name': idx }, theme.name),
            el(
              'button',
              {
                type: 'button',
                className: 'admin-icon-btn is-danger',
                'data-theme-del': idx,
                'aria-label': 'Remove theme',
                title: 'Remove',
              },
              createSvgIcon('trash')
            )
          ),
          el(
            'div',
            { className: 'admin-grid-2' },
            el(
              'div',
              null,
              el('label', { className: 'field-label-sm', htmlFor: `theme-name-${idx}` }, 'Name'),
              el('input', {
                id: `theme-name-${idx}`,
                className: 'field-input-sm',
                type: 'text',
                maxlength: '60',
                value: theme.name,
                'data-theme-field': 'name',
                'data-idx': idx,
              })
            ),
            el(
              'div',
              null,
              el('label', { className: 'field-label-sm', htmlFor: `theme-sample-${idx}` }, 'Preview text'),
              el('input', {
                id: `theme-sample-${idx}`,
                className: 'field-input-sm',
                type: 'text',
                maxlength: '120',
                value: theme.sampleText,
                'data-theme-field': 'sampleText',
                'data-idx': idx,
              })
            )
          ),
          el(
            'div',
            { className: 'color-grid' },
            el(
              'label',
              { className: 'color-field' },
              el('input', { type: 'color', value: bgColor, 'data-theme-field': 'bgColor', 'data-idx': idx }),
              el('span', null, 'Screen')
            ),
            el(
              'label',
              { className: 'color-field' },
              el('input', { type: 'color', value: keyBgColor, 'data-theme-field': 'keyBgColor', 'data-idx': idx }),
              el('span', null, 'Keys')
            ),
            el(
              'label',
              { className: 'color-field' },
              el('input', { type: 'color', value: keyTextColor, 'data-theme-field': 'keyTextColor', 'data-idx': idx }),
              el('span', null, 'Text')
            ),
            el(
              'label',
              { className: 'color-field' },
              el('input', { type: 'color', value: accentColor, 'data-theme-field': 'accentColor', 'data-idx': idx }),
              el('span', null, 'Enter')
            )
          ),
          el(
            'div',
            null,
            el(
              'label',
              { className: 'field-label-sm', htmlFor: `theme-img-url-${idx}` },
              'Custom HTTPS image URL (optional)'
            ),
            el('input', {
              id: `theme-img-url-${idx}`,
              className: 'field-input-sm',
              type: 'url',
              maxlength: '600',
              placeholder: 'https://example.com/theme-preview.png (blank = live colors)',
              value: theme.previewImage,
              'data-theme-field': 'previewImage',
              'data-idx': idx,
            })
          )
        );
      })
    ),
    el(
      'div',
      { className: 'admin-media-section' },
      el(
        'div',
        { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' } },
        el('h3', { className: 'admin-settings-heading' }, 'Hero Preview Image (HTTPS)'),
        state.shots.heroImage
          ? el(
              'button',
              {
                type: 'button',
                id: 'clear-hero-image-btn',
                className: 'admin-icon-btn is-danger',
                'aria-label': 'Clear hero image',
                title: 'Clear',
              },
              createSvgIcon('trash'),
              el('span', null, 'Clear')
            )
          : null
      ),
      el(
        'div',
        { className: 'admin-hero-row' },
        safeHeroImage
          ? el('img', {
              src: safeHeroImage,
              alt: 'Hero preview',
              className: 'admin-hero-thumb',
              referrerpolicy: 'no-referrer',
            })
          : null,
        el('input', {
          id: 'hero-image-url',
          className: 'field-input-sm',
          style: { flex: '1 1 220px' },
          type: 'url',
          maxlength: '600',
          placeholder: 'https://example.com/hero-preview.png',
          value: state.shots.heroImage,
        })
      )
    ),
    el(
      'div',
      { className: 'admin-media-section' },
      el(
        'div',
        { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' } },
        el(
          'div',
          { style: { display: 'flex', alignItems: 'baseline', gap: '10px' } },
          el('h3', { className: 'admin-settings-heading' }, 'Gallery Screenshots (HTTPS)'),
          el('span', { className: 'admin-pane-count' }, `${safeShots.length} of 8`)
        ),
        el(
          'div',
          { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', flex: '1 1 280px', maxWidth: '480px' } },
          el('input', {
            id: 'shot-url-input',
            className: 'field-input-sm',
            style: { flex: '1 1 200px' },
            type: 'url',
            maxlength: '600',
            placeholder: 'https://example.com/screenshot.png',
          }),
          el(
            'button',
            { type: 'button', id: 'add-shot-url-btn', className: 'admin-btn-sm is-primary' },
            createSvgIcon('plus'),
            el('span', null, 'Add screenshot')
          )
        )
      ),
      safeShots.length > 0
        ? el(
            'div',
            { className: 'admin-shots-list' },
            safeShots.map((src, idx) =>
              el(
                'div',
                { className: 'admin-shot-item' },
                el('img', {
                  src,
                  alt: `Screenshot ${idx + 1}`,
                  referrerpolicy: 'no-referrer',
                }),
                el(
                  'button',
                  {
                    type: 'button',
                    className: 'admin-icon-btn is-danger',
                    style: { width: '100%' },
                    'data-remove-shot': idx,
                  },
                  createSvgIcon('trash'),
                  el('span', null, 'Remove')
                )
              )
            )
          )
        : el(
            'div',
            { className: 'admin-empty-box' },
            el(
              'div',
              null,
              'No gallery screenshots added yet. Add up to 8 HTTPS image URLs to display above the theme gallery.'
            )
          )
    )
  );
}

function renderAdminSettingsTab() {
  return el(
    'div',
    { role: 'tabpanel' },
    el(
      'div',
      { className: 'admin-pane-head' },
      el('h2', { className: 'admin-pane-title' }, 'Site Copy & Legal')
    ),
    el(
      'div',
      { className: 'admin-settings-group' },
      el('h3', { className: 'admin-settings-heading' }, 'Landing Page Copy'),
      el(
        'div',
        null,
        el('label', { className: 'field-label-sm', htmlFor: 'cnt-headline' }, 'Hero headline'),
        el('input', {
          id: 'cnt-headline',
          className: 'field-input-sm',
          type: 'text',
          maxlength: '180',
          value: state.content.heroHeadline,
        })
      ),
      el(
        'div',
        null,
        el('label', { className: 'field-label-sm', htmlFor: 'cnt-hero-text' }, 'Hero subtitle'),
        el('textarea', {
          id: 'cnt-hero-text',
          className: 'field-textarea-sm',
          maxlength: '600',
          value: state.content.heroText,
        })
      ),
      el(
        'div',
        { className: 'admin-grid-2' },
        el(
          'div',
          null,
          el('label', { className: 'field-label-sm', htmlFor: 'cnt-install-headline' }, 'Bottom install headline'),
          el('input', {
            id: 'cnt-install-headline',
            className: 'field-input-sm',
            type: 'text',
            maxlength: '180',
            value: state.content.installHeadline,
          })
        ),
        el(
          'div',
          null,
          el('label', { className: 'field-label-sm', htmlFor: 'cnt-install-text' }, 'Bottom install instructions'),
          el('input', {
            id: 'cnt-install-text',
            className: 'field-input-sm',
            type: 'text',
            maxlength: '500',
            value: state.content.installText,
          })
        )
      )
    ),
    el(
      'div',
      { className: 'admin-settings-group' },
      el('h3', { className: 'admin-settings-heading' }, 'About & Support'),
      el(
        'div',
        null,
        el('label', { className: 'field-label-sm', htmlFor: 'cnt-email' }, 'Contact email'),
        el('input', {
          id: 'cnt-email',
          className: 'field-input-sm',
          type: 'email',
          maxlength: '150',
          value: state.content.contactEmail,
        })
      ),
      el(
        'div',
        null,
        el('label', { className: 'field-label-sm', htmlFor: 'cnt-about' }, 'About page (# heading, - bullet item)'),
        el('textarea', {
          id: 'cnt-about',
          className: 'field-textarea-sm',
          style: { minHeight: '130px' },
          maxlength: '5000',
          value: state.content.aboutText,
        })
      )
    ),
    el(
      'div',
      { className: 'admin-settings-group' },
      el('h3', { className: 'admin-settings-heading' }, 'Privacy Policy'),
      el(
        'div',
        null,
        el('label', { className: 'field-label-sm', htmlFor: 'cnt-privacy' }, 'Privacy policy (# heading, - bullet item)'),
        el('textarea', {
          id: 'cnt-privacy',
          className: 'field-textarea-sm',
          style: { minHeight: '200px' },
          maxlength: '15000',
          value: state.content.privacyText,
        })
      )
    )
  );
}

function renderAdminPage() {
  if (!state.authReady) {
    return el(
      'section',
      { className: 'page-section' },
      el(
        'div',
        { className: 'narrow-container' },
        el('div', { className: 'page-card' }, 'Checking administrator session...')
      )
    );
  }

  if (!state.user || !isAuthorizedEmail(state.user.email)) {
    return el(
      'section',
      { className: 'page-section' },
      el(
        'div',
        { className: 'narrow-container' },
        renderToastNode(),
        el(
          'article',
          { className: 'page-card' },
          el('h1', { className: 'page-title' }, 'Admin sign in'),
          el(
            'div',
            { className: 'form-stack' },
            el(
              'button',
              {
                type: 'button',
                id: 'admin-google-signin',
                className: 'btn-download',
                disabled: state.signingIn,
                'aria-disabled': state.signingIn ? 'true' : null,
              },
              state.signingIn ? 'Signing in...' : 'Sign in with Google'
            ),
            el('hr', { className: 'admin-divider' }),
            el(
              'form',
              { id: 'admin-login-form', className: 'form-stack' },
              el(
                'div',
                { className: 'admin-grid-2' },
                el(
                  'div',
                  null,
                  el('label', { className: 'field-label-sm', htmlFor: 'admin-login-email' }, 'Email'),
                  el('input', {
                    id: 'admin-login-email',
                    className: 'field-input-sm',
                    type: 'email',
                    required: true,
                    autocomplete: 'email',
                    placeholder: 'admin@example.com',
                    disabled: state.signingIn,
                  })
                ),
                el(
                  'div',
                  null,
                  el('label', { className: 'field-label-sm', htmlFor: 'admin-login-password' }, 'Password'),
                  el('input', {
                    id: 'admin-login-password',
                    className: 'field-input-sm',
                    type: 'password',
                    required: true,
                    autocomplete: 'current-password',
                    disabled: state.signingIn,
                  })
                )
              ),
              el(
                'div',
                null,
                el(
                  'button',
                  { type: 'submit', className: 'btn-secondary', disabled: state.signingIn },
                  state.signingIn ? 'Signing in...' : 'Sign in with Email'
                )
              )
            )
          ),
          renderAuthSetupGuideNode()
        )
      )
    );
  }

  if (!state.user.emailVerified) {
    return el(
      'section',
      { className: 'page-section' },
      el(
        'div',
        { className: 'narrow-container' },
        renderToastNode(),
        el(
          'article',
          { className: 'page-card' },
          el('h1', { className: 'page-title' }, 'Verify admin email'),
          el(
            'p',
            { style: { marginBottom: '16px' } },
            'Verify your account email to enable administrator access.'
          ),
          el(
            'div',
            { style: { display: 'flex', flexWrap: 'wrap', gap: '10px' } },
            el('button', { type: 'button', id: 'admin-verify-btn', className: 'btn-download' }, 'Send verification email'),
            el('button', { type: 'button', id: 'admin-reload-user-btn', className: 'btn-secondary' }, 'I verified my email'),
            el('button', { type: 'button', id: 'admin-signout-btn', className: 'btn-secondary' }, 'Sign out')
          )
        )
      )
    );
  }

  const countText =
    state.downloadsCount === null
      ? `${state.localDownloadCount.toLocaleString()} (local)`
      : state.downloadsCount.toLocaleString();

  let activeTabNode;
  if (state.adminTab === 'features') {
    activeTabNode = renderAdminFeaturesTab();
  } else if (state.adminTab === 'themes') {
    activeTabNode = renderAdminThemesTab();
  } else if (state.adminTab === 'settings') {
    activeTabNode = renderAdminSettingsTab();
  } else {
    activeTabNode = renderAdminApkTab();
  }

  return el(
    'section',
    { className: 'admin-section-wrap' },
    el(
      'div',
      { className: 'container' },
      renderToastNode(),
      el(
        'div',
        { className: 'admin-workspace' },
        el(
          'div',
          { className: 'admin-header-bar' },
          el(
            'div',
            { className: 'admin-header-left' },
            el(
              'div',
              { className: 'admin-header-title-row' },
              el('h1', { className: 'admin-title-sm' }, 'Admin Console')
            ),
            el(
              'div',
              { className: 'admin-meta-line' },
              el('span', null, state.user.email || 'Authorized Admin'),
              el('span', { className: 'admin-meta-sep', 'aria-hidden': 'true' }),
              el(
                'span',
                { className: `admin-sync-text ${state.isSynced ? '' : 'is-local'}` },
                state.storageNote
              )
            )
          ),
          el(
            'div',
            { className: 'admin-header-right' },
            el(
              'div',
              { className: 'admin-kpi-inline' },
              el('span', { className: 'admin-kpi-num' }, countText),
              el('span', { className: 'admin-kpi-label' }, 'downloads')
            ),
            el(
              'span',
              { id: 'admin-dirty-indicator', className: 'admin-dirty-label', hidden: !state.adminDirty },
              'Unsaved changes'
            ),
            el('button', { type: 'button', id: 'admin-save-all-btn', className: 'btn-save-compact' }, 'Save changes')
          )
        ),
        el(
          'div',
          { className: 'admin-body' },
          el(
            'aside',
            { className: 'admin-sidebar', 'aria-label': 'Admin navigation' },
            el(
              'nav',
              { className: 'admin-nav-list', role: 'tablist', 'aria-label': 'Admin sections' },
              [
                ['apk', 'pkg', 'APK Release'],
                ['features', 'grid', 'Features'],
                ['themes', 'palette', 'Themes & Media'],
                ['settings', 'fileText', 'Site Copy & Legal'],
              ].map(([tabId, iconName, label]) =>
                el(
                  'button',
                  {
                    type: 'button',
                    role: 'tab',
                    className: `admin-nav-btn ${state.adminTab === tabId ? 'is-active' : ''}`,
                    'aria-selected': state.adminTab === tabId ? 'true' : 'false',
                    'data-admin-tab': tabId,
                  },
                  createSvgIcon(iconName),
                  el('span', null, label)
                )
              )
            ),
            el(
              'div',
              { className: 'admin-sidebar-footer' },
              el(
                'a',
                { href: '#/', className: 'admin-utility-link' },
                createSvgIcon('external'),
                el('span', null, 'View live site')
              ),
              state.confirmReset
                ? [
                    el(
                      'button',
                      { type: 'button', id: 'confirm-reset-btn', className: 'admin-utility-link is-danger' },
                      'Confirm reset'
                    ),
                    el('button', { type: 'button', id: 'cancel-reset-btn', className: 'admin-utility-link' }, 'Cancel'),
                  ]
                : el(
                    'button',
                    { type: 'button', id: 'reset-defaults-btn', className: 'admin-utility-link' },
                    createSvgIcon('reset'),
                    el('span', null, 'Reset defaults')
                  ),
              el(
                'button',
                { type: 'button', id: 'admin-signout-btn', className: 'admin-utility-link is-danger' },
                createSvgIcon('signout'),
                el('span', null, 'Sign out')
              )
            )
          ),
          el('div', { className: 'admin-main' }, activeTabNode)
        )
      )
    )
  );
}

async function persistAllAdminChanges() {
  if (!isVerifiedAdminSession()) {
    showToast('error', GENERIC_ACCESS_DENIED_MSG);
    return;
  }

  const rawApkUrl = String(state.release.apkUrl || '').trim();
  const safeApkUrl = rawApkUrl ? sanitizeHttpsUrl(rawApkUrl) : '';
  if (rawApkUrl && !safeApkUrl) {
    state.adminTab = 'apk';
    showToast('error', 'APK URL must be a valid https:// link.');
    return;
  }

  const rawHeroImg = String(state.shots.heroImage || '').trim();
  const safeHeroImg = rawHeroImg ? sanitizeHttpsUrl(rawHeroImg) : '';
  if (rawHeroImg && !safeHeroImg) {
    state.adminTab = 'themes';
    showToast('error', 'Hero preview image URL must be a valid https:// link.');
    return;
  }

  const themes = state.shots.themes || [];
  for (const t of themes) {
    const rawPreview = String(t?.previewImage || '').trim();
    if (rawPreview && !sanitizeHttpsUrl(rawPreview)) {
      state.adminTab = 'themes';
      showToast('error', `Theme "${t.name || 'Custom'}" image URL must use https://.`);
      return;
    }
  }

  const releasePayload = sanitizeRelease({
    ...state.release,
    apkUrl: safeApkUrl,
  });

  const contentPayload = sanitizeContent(state.content);
  const shotsPayload = sanitizeShots({
    ...state.shots,
    heroImage: safeHeroImg,
  });

  state.release = releasePayload;
  state.content = contentPayload;
  state.shots = shotsPayload;
  state.adminDirty = false;
  writeLocalCache();

  try {
    await Promise.all([
      setDoc(doc(db, 'site', 'release'), releasePayload),
      setDoc(doc(db, 'site', 'content'), contentPayload),
      setDoc(doc(db, 'site', 'shots'), shotsPayload),
    ]);
    state.isSynced = true;
    state.storageNote = 'Firestore live';
    showToast('success', 'Saved. Live site updated.');
  } catch (err) {
    handleFirestoreError(err);
    state.isSynced = false;
    state.storageNote = 'Local cache';
    showToast('info', 'Saved locally in this browser.');
  }
}

function setAuthError(msg, fromModal) {
  if (fromModal) {
    state.loginModalError = msg;
    render();
  } else if (msg) {
    showToast('error', msg);
  }
}

function formatAuthError(err, method) {
  const code = err && typeof err === 'object' && 'code' in err ? String(err.code) : '';
  if (code === 'auth/operation-not-allowed') {
    state.authSetupGuideOpen = true;
    return method === 'email'
      ? 'Email/Password sign-in is disabled in Firebase Console. Enable it under Authentication > Sign-in method, or use Sign in with Google.'
      : 'Google sign-in is disabled in Firebase Console. Enable it under Authentication > Sign-in method.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'Incorrect email or password.';
  }
  if (code === 'auth/invalid-email') {
    return 'Enter a valid email address.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many sign-in attempts. Wait a moment and try again.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error. Check your connection and try again.';
  }
  if (code === 'auth/user-disabled') {
    return 'This account is disabled.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Sign-in window was closed before completing.';
  }
  return method === 'google'
    ? 'Google sign-in could not be completed. Try again.'
    : 'Email sign-in could not be completed. Try again.';
}

async function handleGoogleAdminSignIn(fromModal = false) {
  if (authInFlight || state.signingIn) return;
  authInFlight = true;
  state.signingIn = true;
  state.loginModalError = null;
  clearToast();
  render();

  try {
    const cred = await signInWithPopup(auth, googleProvider);
    const email = cred.user?.email || '';
    if (!isAuthorizedEmail(email)) {
      await signOut(auth).catch(() => {});
      clearAdminSessionState();
      setAuthError(GENERIC_ACCESS_DENIED_MSG, fromModal);
      return;
    }
    state.loginModalOpen = false;
    state.loginModalError = null;
    window.location.hash = '#/admin';
  } catch (err) {
    const code = err && typeof err === 'object' && 'code' in err ? String(err.code) : '';
    if (code === 'auth/popup-blocked') {
      try {
        window.sessionStorage.setItem('abyssinia_redirect_pending', '1');
        await signInWithRedirect(auth, googleProvider);
        return;
      } catch (redirectErr) {
        setAuthError(formatAuthError(redirectErr, 'google'), fromModal);
      }
    } else if (code === 'auth/cancelled-popup-request') {
      setAuthError(null, fromModal);
    } else if (code === 'auth/popup-closed-by-user') {
      const closedMsg = formatAuthError(err, 'google');
      if (fromModal) {
        state.loginModalError = closedMsg;
      } else {
        state.toast = { type: 'info', text: closedMsg };
      }
    } else {
      setAuthError(formatAuthError(err, 'google'), fromModal);
    }
  } finally {
    authInFlight = false;
    state.signingIn = false;
    render();
  }
}

async function handleEmailAdminSignIn(email, password, fromModal = false) {
  if (authInFlight || state.signingIn) return;
  if (!isAuthorizedEmail(email)) {
    clearAdminSessionState();
    setAuthError(GENERIC_ACCESS_DENIED_MSG, fromModal);
    return;
  }

  authInFlight = true;
  state.signingIn = true;
  state.loginModalError = null;
  clearToast();
  render();

  try {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    if (!isAuthorizedEmail(cred.user?.email)) {
      await signOut(auth).catch(() => {});
      clearAdminSessionState();
      setAuthError(GENERIC_ACCESS_DENIED_MSG, fromModal);
      return;
    }
    state.loginModalOpen = false;
    state.loginModalError = null;
    window.location.hash = '#/admin';
  } catch (err) {
    setAuthError(formatAuthError(err, 'email'), fromModal);
  } finally {
    authInFlight = false;
    state.signingIn = false;
    render();
  }
}

function attachListeners() {
  // 7-click secret logo trigger
  const logoLink = document.getElementById('secret-logo-trigger');
  if (logoLink) {
    logoLink.addEventListener('click', (e) => {
      logoTapCount += 1;
      if (logoTapTimer) window.clearTimeout(logoTapTimer);
      logoTapTimer = window.setTimeout(() => {
        logoTapCount = 0;
      }, 2500);

      if (logoTapCount >= 7) {
        e.preventDefault();
        logoTapCount = 0;
        if (state.user && isAuthorizedEmail(state.user.email)) {
          window.location.hash = '#/admin';
        } else {
          state.loginModalOpen = true;
          state.loginModalError = null;
          render();
        }
      }
    });
  }

  // Modal listeners
  const closeModalBtn = document.getElementById('close-login-modal');
  if (closeModalBtn) {
    closeModalBtn.addEventListener('click', () => {
      state.loginModalOpen = false;
      state.loginModalError = null;
      render();
    });
  }

  const modalGoogleBtn = document.getElementById('modal-google-signin');
  if (modalGoogleBtn) {
    modalGoogleBtn.addEventListener('click', () => void handleGoogleAdminSignIn(true));
  }

  const modalEmailForm = document.getElementById('modal-email-signin-form');
  if (modalEmailForm) {
    modalEmailForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const email = document.getElementById('modal-email').value.trim();
      const password = document.getElementById('modal-password').value;
      void handleEmailAdminSignIn(email, password, true);
    });
  }

  // Live phonetic demo
  const demoInput = document.getElementById('live-phonetic-input');
  const demoOutput = document.getElementById('live-phonetic-output');
  if (demoInput && demoOutput) {
    demoInput.addEventListener('input', (e) => {
      state.demoInput = e.target.value;
      const converted = transliterateAmharic(state.demoInput);
      demoOutput.textContent = converted || 'ሰላም';
    });
  }

  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.getAttribute('data-preset') || '';
      state.demoInput = val;
      if (demoInput && demoOutput) {
        demoInput.value = val;
        demoOutput.textContent = transliterateAmharic(val);
        demoInput.focus();
      }
    });
  });

  // Download tracking
  document.querySelectorAll('[data-download-apk]').forEach((link) => {
    link.addEventListener('click', () => {
      state.localDownloadCount += 1;
      writeLocalCache();
      setDoc(doc(db, 'stats', 'downloads'), { count: increment(1) }, { merge: true }).catch(
        (error) => {
          handleFirestoreError(error);
        }
      );
    });
  });

  document.querySelectorAll('[data-download-pending], [data-download-paused]').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      window.location.hash = '#/about';
    });
  });

  // Contact mailto form
  const mailtoForm = document.getElementById('contact-mailto-form');
  if (mailtoForm) {
    mailtoForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const subject = document.getElementById('contact-subject').value.trim();
      const body = document.getElementById('contact-body').value.trim();
      const to = sanitizeEmail(state.content.contactEmail, AUTHORIZED_ADMIN_EMAILS[0]);
      const mailtoUrl = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      window.location.href = mailtoUrl;
    });
  }

  // Admin Login View
  const adminGoogleBtn = document.getElementById('admin-google-signin');
  if (adminGoogleBtn) {
    adminGoogleBtn.addEventListener('click', () => void handleGoogleAdminSignIn(false));
  }

  const loginForm = document.getElementById('admin-login-form');
  if (loginForm) {
    loginForm.addEventListener('submit', (e) => {
      e.preventDefault();
      clearToast();
      const email = document.getElementById('admin-login-email').value.trim();
      const password = document.getElementById('admin-login-password').value;
      void handleEmailAdminSignIn(email, password, false);
    });
  }

  const signoutBtn = document.getElementById('admin-signout-btn');
  if (signoutBtn) {
    signoutBtn.addEventListener('click', async () => {
      clearToast();
      clearAdminSessionState();
      await signOut(auth).catch(() => {});
      render();
    });
  }

  const verifyBtn = document.getElementById('admin-verify-btn');
  if (verifyBtn && state.user) {
    verifyBtn.addEventListener('click', async () => {
      try {
        await sendEmailVerification(state.user);
        showToast('info', 'Verification email sent. Check your inbox and click the link.');
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Could not send verification email.');
      }
    });
  }

  const reloadUserBtn = document.getElementById('admin-reload-user-btn');
  if (reloadUserBtn && state.user) {
    reloadUserBtn.addEventListener('click', async () => {
      try {
        await reload(state.user);
        await state.user.getIdToken(true);
        state.user = auth.currentUser;
        await loadAdminStats();
        render();
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Could not refresh status.');
      }
    });
  }

  document.querySelectorAll('[data-toggle-auth-help]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.authSetupGuideOpen = !state.authSetupGuideOpen;
      render();
    });
  });

  // Gate all admin editor listeners behind a verified admin session
  if (!isVerifiedAdminSession()) return;

  document.querySelectorAll('[data-admin-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextTab = btn.getAttribute('data-admin-tab');
      if (nextTab && ['apk', 'features', 'themes', 'settings'].includes(nextTab)) {
        state.adminTab = nextTab;
        render();
      }
    });
  });

  const markDirty = () => {
    if (!state.adminDirty) {
      state.adminDirty = true;
      const ind = document.getElementById('admin-dirty-indicator');
      if (ind) ind.removeAttribute('hidden');
    }
  };

  // Live bindings for APK & Settings tabs
  const relEnabled = document.getElementById('rel-enabled');
  if (relEnabled) {
    relEnabled.addEventListener('change', () => {
      state.release.downloadsEnabled = relEnabled.checked;
      state.adminDirty = true;
      render();
    });
  }
  [
    ['rel-url', 'apkUrl'],
    ['rel-version', 'version'],
    ['rel-size', 'sizeMB'],
    ['rel-android', 'minAndroid'],
  ].forEach(([id, key]) => {
    const inputEl = document.getElementById(id);
    if (inputEl) {
      inputEl.addEventListener('input', () => {
        state.release[key] = inputEl.value;
        markDirty();
        const preview = document.getElementById('admin-apk-live-preview');
        if (preview) {
          preview.replaceChildren(...renderApkLivePreviewNodes());
        }
      });
    }
  });

  [
    ['cnt-headline', 'heroHeadline'],
    ['cnt-hero-text', 'heroText'],
    ['cnt-install-headline', 'installHeadline'],
    ['cnt-install-text', 'installText'],
    ['cnt-email', 'contactEmail'],
    ['cnt-about', 'aboutText'],
    ['cnt-privacy', 'privacyText'],
  ].forEach(([id, key]) => {
    const inputEl = document.getElementById(id);
    if (inputEl) {
      inputEl.addEventListener('input', () => {
        state.content[key] = inputEl.value;
        markDirty();
      });
    }
  });

  // Feature item inline edits + live row preview
  document.querySelectorAll('[data-feat-expand]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-feat-expand'));
      state.expandedFeatureIdx = state.expandedFeatureIdx === idx ? -1 : idx;
      render();
    });
  });

  document.querySelectorAll('[data-feat-field]').forEach((inputEl) => {
    inputEl.addEventListener('input', () => {
      const idx = Number(inputEl.getAttribute('data-idx'));
      const field = inputEl.getAttribute('data-feat-field');
      const feat = state.content.featuresList[idx];
      if (!feat || !field) return;
      if (field === 'accent') {
        feat.accent = ['green', 'gold', 'red'].includes(inputEl.value) ? inputEl.value : 'green';
      } else if (field === 'title' || field === 'text' || field === 'glyph') {
        feat[field] = inputEl.value;
      }
      markDirty();

      if (field === 'title') {
        const titleEl = document.querySelector(`[data-feat-preview-title="${idx}"]`);
        if (titleEl) titleEl.textContent = inputEl.value || 'Untitled feature';
      } else if (field === 'text') {
        const textEl = document.querySelector(`[data-feat-preview-text="${idx}"]`);
        if (textEl) {
          const prefix = feat.visible === false ? '[Hidden] ' : '';
          textEl.textContent = `${prefix}${inputEl.value || 'No description'}`;
        }
      } else if (field === 'glyph' || field === 'accent') {
        const glyphEl = document.querySelector(`[data-feat-preview-glyph="${idx}"]`);
        if (glyphEl) {
          glyphEl.textContent = feat.glyph || 'ሀ';
          glyphEl.className = `admin-glyph-chip ${
            feat.accent === 'gold' ? 'is-gold' : feat.accent === 'red' ? 'is-red' : ''
          }`;
        }
      }
    });
  });

  document.querySelectorAll('[data-feat-up]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-feat-up'));
      if (idx > 0) {
        const list = state.content.featuresList;
        [list[idx - 1], list[idx]] = [list[idx], list[idx - 1]];
        if (state.expandedFeatureIdx === idx) state.expandedFeatureIdx = idx - 1;
        else if (state.expandedFeatureIdx === idx - 1) state.expandedFeatureIdx = idx;
        state.adminDirty = true;
        render();
      }
    });
  });

  document.querySelectorAll('[data-feat-down]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-feat-down'));
      const list = state.content.featuresList;
      if (idx < list.length - 1) {
        [list[idx], list[idx + 1]] = [list[idx + 1], list[idx]];
        if (state.expandedFeatureIdx === idx) state.expandedFeatureIdx = idx + 1;
        else if (state.expandedFeatureIdx === idx + 1) state.expandedFeatureIdx = idx;
        state.adminDirty = true;
        render();
      }
    });
  });

  document.querySelectorAll('[data-feat-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-feat-toggle'));
      const item = state.content.featuresList[idx];
      if (item) {
        item.visible = item.visible === false;
        state.adminDirty = true;
        render();
      }
    });
  });

  document.querySelectorAll('[data-feat-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-feat-del'));
      state.content.featuresList = state.content.featuresList.filter((_, i) => i !== idx);
      if (state.expandedFeatureIdx === idx) state.expandedFeatureIdx = -1;
      else if (state.expandedFeatureIdx > idx) state.expandedFeatureIdx -= 1;
      state.adminDirty = true;
      render();
    });
  });

  const addFeatureHandler = () => {
    if (state.content.featuresList.length >= 12) {
      showToast('error', 'Maximum of 12 feature cards reached.');
      return;
    }
    state.content.featuresList.push({
      id: `feat-${Date.now()}`,
      glyph: 'ሀ',
      title: 'New feature',
      text: 'Describe this keyboard feature in one clear sentence.',
      accent: 'green',
      visible: true,
    });
    state.expandedFeatureIdx = state.content.featuresList.length - 1;
    state.adminDirty = true;
    render();
  };

  const addFeatureBtn = document.getElementById('add-feature-btn');
  if (addFeatureBtn) addFeatureBtn.addEventListener('click', addFeatureHandler);
  const addFirstFeatureBtn = document.getElementById('add-first-feature-btn');
  if (addFirstFeatureBtn) addFirstFeatureBtn.addEventListener('click', addFeatureHandler);

  // Hero Image & Theme Preview Cards
  const heroUrlInput = document.getElementById('hero-image-url');
  if (heroUrlInput) {
    heroUrlInput.addEventListener('input', () => {
      state.shots.heroImage = heroUrlInput.value.trim();
      markDirty();
    });
  }

  const clearHeroBtn = document.getElementById('clear-hero-image-btn');
  if (clearHeroBtn) {
    clearHeroBtn.addEventListener('click', () => {
      state.shots.heroImage = '';
      state.adminDirty = true;
      render();
    });
  }

  document.querySelectorAll('[data-theme-field]').forEach((inputEl) => {
    inputEl.addEventListener('input', () => {
      const idx = Number(inputEl.getAttribute('data-idx'));
      const field = inputEl.getAttribute('data-theme-field');
      const theme = state.shots.themes[idx];
      if (!theme || !field) return;
      if (['bgColor', 'keyBgColor', 'keyTextColor', 'accentColor'].includes(field)) {
        theme[field] = sanitizeHexColor(inputEl.value, theme[field]);
      } else if (['name', 'sampleText', 'previewImage'].includes(field)) {
        theme[field] = inputEl.value;
      }
      markDirty();
      if (field === 'name') {
        const nameEl = document.querySelector(`[data-theme-preview-name="${idx}"]`);
        if (nameEl) nameEl.textContent = inputEl.value || 'Theme';
      }
      const previewEl = document.querySelector(`[data-theme-preview="${idx}"]`);
      if (previewEl) {
        previewEl.style.background = sanitizeHexColor(theme.bgColor, '#EBF0E8');
        previewEl.replaceChildren(...renderThemeMiniPreviewNodes(theme));
      }
    });
  });

  document.querySelectorAll('[data-theme-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-theme-del'));
      state.shots.themes = state.shots.themes.filter((_, i) => i !== idx);
      state.adminDirty = true;
      render();
    });
  });

  const addThemeBtn = document.getElementById('add-theme-btn');
  if (addThemeBtn) {
    addThemeBtn.addEventListener('click', () => {
      if (state.shots.themes.length >= 8) {
        showToast('error', 'Maximum of 8 theme preview cards reached.');
        return;
      }
      state.shots.themes.push({
        id: `theme-${Date.now()}`,
        name: 'Custom Theme',
        sampleText: 'ሰላም',
        bgColor: '#EBF0E8',
        keyBgColor: '#12583F',
        keyTextColor: '#FFFFFF',
        accentColor: '#F2B308',
        previewImage: '',
      });
      state.adminDirty = true;
      render();
    });
  }

  const addShotUrlBtn = document.getElementById('add-shot-url-btn');
  const shotUrlInput = document.getElementById('shot-url-input');
  if (addShotUrlBtn && shotUrlInput) {
    addShotUrlBtn.addEventListener('click', () => {
      if (state.shots.images.length >= 8) {
        showToast('error', 'Maximum of 8 screenshots reached.');
        return;
      }
      const safeUrl = sanitizeHttpsUrl(shotUrlInput.value);
      if (!safeUrl) {
        showToast('error', 'Screenshot URL must be a valid https:// link.');
        return;
      }
      state.shots.images = [...state.shots.images, safeUrl].slice(0, 8);
      state.adminDirty = true;
      render();
    });
  }

  document.querySelectorAll('[data-remove-shot]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-remove-shot'));
      state.shots.images = state.shots.images.filter((_, i) => i !== idx);
      state.adminDirty = true;
      render();
    });
  });

  // Unified Save Bar
  const saveAllBtn = document.getElementById('admin-save-all-btn');
  if (saveAllBtn) {
    saveAllBtn.addEventListener('click', () => void persistAllAdminChanges());
  }

  // Quick Reset Defaults
  const resetDefaultsBtn = document.getElementById('reset-defaults-btn');
  if (resetDefaultsBtn) {
    resetDefaultsBtn.addEventListener('click', () => {
      state.confirmReset = true;
      render();
    });
  }

  const cancelResetBtn = document.getElementById('cancel-reset-btn');
  if (cancelResetBtn) {
    cancelResetBtn.addEventListener('click', () => {
      state.confirmReset = false;
      render();
    });
  }

  const confirmResetBtn = document.getElementById('confirm-reset-btn');
  if (confirmResetBtn) {
    confirmResetBtn.addEventListener('click', async () => {
      if (!isVerifiedAdminSession()) return;
      state.confirmReset = false;
      state.adminDirty = false;
      state.release = sanitizeRelease(DEFAULT_RELEASE);
      state.content = sanitizeContent(DEFAULT_CONTENT);
      state.shots = sanitizeShots(DEFAULT_SHOTS);
      writeLocalCache();
      try {
        await Promise.all([
          setDoc(doc(db, 'site', 'release'), state.release),
          setDoc(doc(db, 'site', 'content'), state.content),
          setDoc(doc(db, 'site', 'shots'), state.shots),
        ]);
        state.isSynced = true;
        state.storageNote = 'Firestore live';
        showToast('success', 'Reset to defaults and synced live.');
      } catch (err) {
        handleFirestoreError(err);
        state.isSynced = false;
        state.storageNote = 'Local cache';
        showToast('info', 'Reset locally in this browser.');
      }
    });
  }
}

function render() {
  const root = document.getElementById('app');
  if (!root) return;

  let pageNodes;
  if (state.route === '/privacy') {
    pageNodes = renderPrivacyPage();
  } else if (state.route === '/about') {
    pageNodes = renderAboutPage();
  } else if (state.route === '/admin') {
    pageNodes = renderAdminPage();
  } else {
    pageNodes = renderHomePage();
  }

  const children = [
    ...renderHeader(),
    el('main', null, pageNodes),
    ...renderFooter(),
  ];
  const modalNode = renderLoginModal();
  if (modalNode) children.push(modalNode);

  root.replaceChildren(...children);
  attachListeners();
}

async function loadAdminStats() {
  if (!isVerifiedAdminSession()) {
    state.downloadsCount = null;
    return;
  }
  try {
    const snap = await getDoc(doc(db, 'stats', 'downloads'));
    state.downloadsCount =
      snap.exists() && typeof snap.data().count === 'number' ? snap.data().count : 0;
  } catch (err) {
    handleFirestoreError(err);
  }
}

function subscribePublicDocs() {
  onSnapshot(
    doc(db, 'site', 'release'),
    (snap) => {
      if (state.route === '/admin' && state.adminDirty) return;
      if (snap.exists()) {
        state.release = sanitizeRelease(snap.data());
        writeLocalCache();
        render();
      }
    },
    (err) => {
      handleFirestoreError(err);
    }
  );

  onSnapshot(
    doc(db, 'site', 'content'),
    (snap) => {
      if (state.route === '/admin' && state.adminDirty) return;
      if (snap.exists()) {
        state.content = sanitizeContent(snap.data());
        writeLocalCache();
        render();
      }
    },
    (err) => {
      handleFirestoreError(err);
    }
  );

  onSnapshot(
    doc(db, 'site', 'shots'),
    (snap) => {
      if (state.route === '/admin' && state.adminDirty) return;
      if (snap.exists()) {
        state.shots = sanitizeShots(snap.data());
        writeLocalCache();
        render();
      }
    },
    (err) => {
      handleFirestoreError(err);
    }
  );
}

window.addEventListener('hashchange', () => {
  state.route = parseHashRoute();
  clearToast();
  render();
  window.scrollTo(0, 0);
});

async function handleRedirectCompletion() {
  try {
    const result = await getRedirectResult(auth);
    const wasPending = window.sessionStorage.getItem('abyssinia_redirect_pending') === '1';
    if (wasPending) {
      window.sessionStorage.removeItem('abyssinia_redirect_pending');
    }
    if (result?.user) {
      if (!isAuthorizedEmail(result.user.email)) {
        await signOut(auth).catch(() => {});
        clearAdminSessionState();
        state.loginModalOpen = true;
        state.loginModalError = GENERIC_ACCESS_DENIED_MSG;
      } else {
        state.loginModalOpen = false;
        state.loginModalError = null;
        window.location.hash = '#/admin';
      }
      render();
    }
  } catch (err) {
    const code = err && typeof err === 'object' && 'code' in err ? String(err.code) : '';
    if (code && code !== 'auth/cancelled-popup-request' && code !== 'auth/popup-closed-by-user') {
      showToast('error', formatAuthError(err, 'google'));
    }
  }
}

onAuthStateChanged(auth, async (user) => {
  if (user && !isAuthorizedEmail(user.email)) {
    await signOut(auth).catch(() => {});
    clearAdminSessionState();
    state.authReady = true;
    state.loginModalError = GENERIC_ACCESS_DENIED_MSG;
    render();
    return;
  }

  state.user = user;
  state.authReady = true;
  if (user && isAuthorizedEmail(user.email) && user.emailVerified) {
    await loadAdminStats();
  } else {
    state.downloadsCount = null;
  }
  render();
});

void handleRedirectCompletion();
subscribePublicDocs();
render();
