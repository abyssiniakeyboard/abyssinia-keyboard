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

const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
};

function handleFirestoreError(error, operationType, path) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  return new Error(errInfo.error);
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

function isAuthorizedEmail(email) {
  if (!email) return false;
  return AUTHORIZED_ADMIN_EMAILS.includes(String(email).trim().toLowerCase());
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
    text: 'Type "selam" to get ሰላም, with support for all seven vowel orders.',
    accent: 'gold',
    visible: true,
  },
  {
    id: 'themes',
    glyph: 'ቀ',
    title: 'Many keyboard themes',
    text: 'Pick from light, dark, and colorful keyboard themes that suit your screen.',
    accent: 'gold',
    visible: true,
  },
  {
    id: 'suggestions',
    glyph: 'ቃ',
    title: 'Word suggestions and auto-correct',
    text: 'Get helpful word suggestions and automatic spelling fixes as you type.',
    accent: 'red',
    visible: true,
  },
  {
    id: 'voice',
    glyph: 'ድ',
    title: 'Voice typing',
    text: 'Speak in Amharic to turn your voice into text when your hands are busy.',
    accent: 'green',
    visible: true,
  },
  {
    id: 'stickers',
    glyph: 'ስ',
    title: 'Sticker sending',
    text: 'Send stickers right from the keyboard inside your favorite chat apps.',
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
  heroHeadline: 'Type Amharic naturally on your Android phone',
  heroText:
    'Abyssinia Keyboard brings phonetic Ethiopic typing, custom themes, word suggestions, voice typing, and stickers straight to your Android device.',
  installHeadline: 'Install Abyssinia Keyboard on your Android phone',
  installText:
    'Open the APK, allow install from this source if Android asks, then enable Abyssinia Keyboard in Settings.',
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

function readLocalCache() {
  try {
    const raw = window.localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function writeLocalCache() {
  try {
    window.localStorage.setItem(
      LOCAL_CACHE_KEY,
      JSON.stringify({
        release: state.release,
        content: state.content,
        shots: state.shots,
        localDownloadCount: state.localDownloadCount,
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

function normalizeFeatures(rawContent) {
  if (Array.isArray(rawContent?.featuresList) && rawContent.featuresList.length > 0) {
    return rawContent.featuresList.map((f, idx) => ({
      id: String(f.id || `feat-${idx + 1}`).slice(0, 64),
      glyph: String(f.glyph || 'ሀ').slice(0, 16),
      title: String(f.title || 'Feature').slice(0, 120),
      text: String(f.text || '').slice(0, 400),
      accent: ['green', 'gold', 'red'].includes(f.accent) ? f.accent : 'green',
      visible: f.visible !== false,
    }));
  }
  if (typeof rawContent?.features === 'string' && rawContent.features.trim()) {
    return rawContent.features
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line, idx) => {
        const [glyph, title, text] = line.split('|').map((s) => s.trim());
        return {
          id: `feat-${idx + 1}`,
          glyph: glyph || 'ሀ',
          title: title || 'Feature',
          text: text || '',
          accent: ['green', 'gold', 'red'][idx % 3],
          visible: true,
        };
      });
  }
  return DEFAULT_FEATURES.map((f) => ({ ...f }));
}

function normalizeThemes(rawThemes) {
  if (Array.isArray(rawThemes) && rawThemes.length > 0) {
    return rawThemes.map((t, idx) => ({
      id: String(t.id || `theme-${idx + 1}`).slice(0, 64),
      name: String(t.name || `Theme ${idx + 1}`).slice(0, 60),
      sampleText: String(t.sampleText || 'ሰላም').slice(0, 120),
      bgColor: String(t.bgColor || '#EBF0E8').slice(0, 20),
      keyBgColor: String(t.keyBgColor || '#12583F').slice(0, 20),
      keyTextColor: String(t.keyTextColor || '#FFFFFF').slice(0, 20),
      accentColor: String(t.accentColor || '#F2B308').slice(0, 20),
      previewImage: String(t.previewImage || ''),
    }));
  }
  return DEFAULT_THEMES.map((t) => ({ ...t }));
}

const cached = readLocalCache();

const state = {
  route: parseHashRoute(),
  release: { ...DEFAULT_RELEASE, ...(cached?.release || {}) },
  content: {
    ...DEFAULT_CONTENT,
    ...(cached?.content || {}),
    featuresList: normalizeFeatures(cached?.content || DEFAULT_CONTENT),
  },
  shots: {
    images: Array.isArray(cached?.shots?.images) ? cached.shots.images : [],
    themes: normalizeThemes(cached?.shots?.themes),
    heroImage: typeof cached?.shots?.heroImage === 'string' ? cached.shots.heroImage : '',
  },
  downloadsCount: null,
  localDownloadCount: typeof cached?.localDownloadCount === 'number' ? cached.localDownloadCount : 0,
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

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function hasEthiopic(text) {
  return /[\u1200-\u137F]/.test(text);
}

function renderRichText(raw) {
  const lines = String(raw || '').split('\n');
  let html = '';
  let inList = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (inList) {
        html += '</ul>';
        inList = false;
      }
      continue;
    }

    if (line.startsWith('# ')) {
      if (inList) {
        html += '</ul>';
        inList = false;
      }
      const headingText = line.slice(2).trim();
      const langAttr = hasEthiopic(headingText) ? ' lang="am"' : '';
      html += `<h2${langAttr}>${escapeHtml(headingText)}</h2>`;
    } else if (line.startsWith('- ')) {
      if (!inList) {
        html += '<ul>';
        inList = true;
      }
      const itemText = line.slice(2).trim();
      const langAttr = hasEthiopic(itemText) ? ' lang="am"' : '';
      html += `<li${langAttr}>${escapeHtml(itemText)}</li>`;
    } else {
      if (inList) {
        html += '</ul>';
        inList = false;
      }
      const langAttr = hasEthiopic(line) ? ' lang="am"' : '';
      html += `<p${langAttr}>${escapeHtml(line)}</p>`;
    }
  }

  if (inList) {
    html += '</ul>';
  }
  return html;
}

function showToast(type, text) {
  state.toast = { type, text };
  render();
}

function clearToast() {
  state.toast = null;
}

function buildDownloadButton(extraClass = '') {
  const enabled = state.release.downloadsEnabled !== false;
  const apkUrl = state.release.apkUrl.trim();
  const version = state.release.version.trim();
  const versionHtml = version
    ? `<span class="btn-version">${escapeHtml(version)}</span>`
    : '';

  if (!enabled) {
    return `<a class="btn-download ${extraClass}" href="#/about" aria-disabled="true" data-download-paused="true">Downloads paused ${versionHtml}</a>`;
  }

  if (!apkUrl) {
    return `<a class="btn-download ${extraClass}" href="#/about" aria-disabled="true" data-download-pending="true">Download APK ${versionHtml}</a>`;
  }

  return `<a class="btn-download ${extraClass}" href="${escapeHtml(apkUrl)}" target="_blank" rel="noopener" data-download-apk="true">Download APK ${versionHtml}</a>`;
}

function buildReleaseSpecs() {
  const size = state.release.sizeMB.trim();
  const minAndroid = state.release.minAndroid.trim();
  if (!size && !minAndroid) return '';

  const items = [];
  if (size) {
    const label = /mb|gb|kb/i.test(size) ? size : `${size} MB`;
    items.push(`<span>Size: ${escapeHtml(label)}</span>`);
  }
  if (minAndroid) {
    items.push(`<span>Requires: ${escapeHtml(minAndroid)}</span>`);
  }
  return `<div class="release-specs">${items.join('')}</div>`;
}

function renderThemeAndShotFrames() {
  const row1 = ['ሀ', 'ለ', 'ሐ', 'መ', 'ሠ', 'ረ', 'ሰ'];
  const row2 = ['አ', 'በ', 'ገ', 'ደ', 'ሀ', 'ወ', 'ዘ'];

  const uploadedFrames = (state.shots.images || []).map(
    (src, idx) => `
    <div class="phone-frame">
      <img src="${escapeHtml(src)}" alt="Abyssinia Keyboard screenshot ${idx + 1}" />
    </div>`
  );

  const themeFrames = (state.shots.themes || []).map((theme) => {
    if (theme.previewImage) {
      return `
        <div class="phone-frame">
          <img class="mockup-preview-img" src="${escapeHtml(theme.previewImage)}" alt="${escapeHtml(theme.name)} keyboard theme preview" />
          <div class="mockup-theme-label">${escapeHtml(theme.name)}</div>
        </div>
      `;
    }

    return `
      <div class="phone-frame">
        <div class="mockup-screen" style="background: ${escapeHtml(theme.bgColor)}; color: ${escapeHtml(theme.keyTextColor === '#FFFFFF' && theme.bgColor === '#FFFFFF' ? '#0A1D16' : theme.bgColor === '#0A1D16' ? '#FFFFFF' : '#0A1D16')};">
          <div class="mockup-message amharic" lang="am" style="background: rgba(255,255,255,0.88); color: #0A1D16;">${escapeHtml(theme.sampleText)}</div>
          <div class="mockup-keys" aria-hidden="true" style="background: rgba(10, 29, 22, 0.14);">
            <div class="mockup-key-row">
              ${row1
                .map(
                  (k) =>
                    `<div class="mockup-key" style="background: ${escapeHtml(theme.keyBgColor)}; color: ${escapeHtml(theme.keyTextColor)};">${k}</div>`
                )
                .join('')}
            </div>
            <div class="mockup-key-row">
              ${row2
                .map(
                  (k) =>
                    `<div class="mockup-key" style="background: ${escapeHtml(theme.keyBgColor)}; color: ${escapeHtml(theme.keyTextColor)};">${k}</div>`
                )
                .join('')}
            </div>
            <div class="mockup-space-row">
              <div class="mockup-key" style="background: ${escapeHtml(theme.keyBgColor)}; color: ${escapeHtml(theme.keyTextColor)};">123</div>
              <div class="mockup-key" style="background: ${escapeHtml(theme.keyBgColor)}; color: ${escapeHtml(theme.keyTextColor)};">አማርኛ</div>
              <div class="mockup-key" style="background: ${escapeHtml(theme.accentColor)}; color: ${theme.accentColor.toUpperCase() === '#F2B308' ? '#0A1D16' : '#FFFFFF'};">እሺ</div>
            </div>
          </div>
        </div>
        <div class="mockup-theme-label">${escapeHtml(theme.name)}</div>
      </div>
    `;
  });

  return [...uploadedFrames, ...themeFrames].join('');
}

function renderHeader() {
  const route = state.route;
  return `
    <div class="flag-stripe" aria-hidden="true"></div>
    <header class="site-header">
      <div class="container header-inner">
        <a class="brand-link" href="#/" id="secret-logo-trigger">
          <span class="brand-key" aria-hidden="true">አ</span>
          <span class="brand-name">Abyssinia Keyboard</span>
        </a>
        <nav class="nav-links" aria-label="Primary navigation">
          <a class="nav-link ${route === '/' ? 'is-active' : ''}" href="#/">Home</a>
          <a class="nav-link ${route === '/privacy' ? 'is-active' : ''}" href="#/privacy">Privacy</a>
          <a class="nav-link ${route === '/about' ? 'is-active' : ''}" href="#/about">About</a>
        </nav>
      </div>
    </header>
  `;
}

function renderFooter() {
  const year = new Date().getFullYear();
  return `
    <div class="tilet-band" aria-hidden="true"></div>
    <footer class="site-footer">
      <div class="container footer-inner">
        <div>© ${year} Abyssinia Keyboard</div>
        <div class="footer-links">
          <a class="footer-link" href="#/privacy">Privacy</a>
          <a class="footer-link" href="#/about">Contact</a>
        </div>
      </div>
    </footer>
  `;
}

function renderHomePage() {
  const visibleFeatures = (state.content.featuresList || []).filter((f) => f.visible !== false);
  const demoOutput = transliterateAmharic(state.demoInput);
  const enabled = state.release.downloadsEnabled !== false;
  const apkUrl = state.release.apkUrl.trim();

  let statusLine = '';
  if (!enabled) {
    statusLine = '<p class="hero-direct-note">APK downloads are temporarily paused.</p>';
  } else if (!apkUrl) {
    statusLine =
      '<p class="hero-direct-note">APK download link will appear here once published by the site administrator.</p>';
  }

  const heroImageBlock = state.shots.heroImage
    ? `<img class="hero-preview-img" src="${escapeHtml(state.shots.heroImage)}" alt="Abyssinia Keyboard Android preview" />`
    : '';

  return `
    <section class="hero-band">
      <div class="hero-watermark" aria-hidden="true">አ</div>
      <div class="container hero-grid">
        <div class="hero-copy">
          <h1 class="hero-headline">${escapeHtml(state.content.heroHeadline)}</h1>
          <p class="hero-text">${escapeHtml(state.content.heroText)}</p>
          <div class="hero-actions">
            ${buildDownloadButton()}
            ${buildReleaseSpecs()}
            <p class="hero-direct-note">Direct APK download. No Play Store needed.</p>
            ${statusLine}
          </div>
        </div>

        <div class="hero-visual-stack">
          ${heroImageBlock}
          <div class="demo-panel" aria-label="Live Amharic phonetic typing demo">
            <div>
              <label class="demo-label" for="live-phonetic-input">Try phonetic typing here</label>
              <input
                id="live-phonetic-input"
                class="demo-input"
                type="text"
                value="${escapeHtml(state.demoInput)}"
                placeholder="Type selam, buna, shai, egna..."
                maxlength="60"
                autocomplete="off"
                spellcheck="false"
              />
            </div>

            <div class="demo-output-box">
              <output id="live-phonetic-output" class="demo-output-text" for="live-phonetic-input" lang="am">
                ${escapeHtml(demoOutput || 'ሰላም')}
              </output>
            </div>

            <div class="demo-presets">
              <button type="button" class="demo-preset-btn" data-preset="selam">selam</button>
              <button type="button" class="demo-preset-btn" data-preset="buna">buna</button>
              <button type="button" class="demo-preset-btn" data-preset="shai">shai</button>
              <button type="button" class="demo-preset-btn" data-preset="choma">choma</button>
              <button type="button" class="demo-preset-btn" data-preset="egna">egna</button>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="features-band" aria-labelledby="features-heading">
      <div class="container">
        <h2 id="features-heading" class="section-heading">What is inside Abyssinia Keyboard</h2>
        <div class="features-grid">
          ${visibleFeatures
            .map((feat, idx) => {
              const isLead = idx === 0;
              const edgeClass = `edge-${feat.accent || 'green'}`;
              return `
                <article class="feature-card ${isLead ? 'is-lead' : edgeClass}">
                  <div class="feature-glyph" aria-hidden="true" lang="am">${escapeHtml(feat.glyph)}</div>
                  <h3 class="feature-title">${escapeHtml(feat.title)}</h3>
                  <p class="feature-desc">${escapeHtml(feat.text)}</p>
                </article>`;
            })
            .join('')}
        </div>
      </div>
    </section>

    <section class="shots-band" aria-labelledby="shots-heading">
      <div class="container">
        <h2 id="shots-heading" class="shots-heading">Keyboard themes and previews</h2>
        <div class="shots-row" tabindex="0" aria-label="Phone screenshots and themes">
          ${renderThemeAndShotFrames()}
        </div>
      </div>
    </section>

    <section class="cta-band" aria-labelledby="cta-heading">
      <div class="container cta-inner">
        <h2 id="cta-heading" class="cta-headline">${escapeHtml(state.content.installHeadline)}</h2>
        <p class="cta-install-note">${escapeHtml(state.content.installText)}</p>
        ${buildDownloadButton()}
        ${buildReleaseSpecs()}
      </div>
    </section>
  `;
}

function renderPrivacyPage() {
  return `
    <section class="page-section">
      <div class="narrow-container">
        <article class="page-card">
          <h1 class="page-title">Privacy Policy</h1>
          <div class="rich-text">
            ${renderRichText(state.content.privacyText)}
          </div>
        </article>
      </div>
    </section>
  `;
}

function renderAboutPage() {
  const email = state.content.contactEmail.trim() || AUTHORIZED_ADMIN_EMAILS[0];
  return `
    <section class="page-section">
      <div class="narrow-container">
        <article class="page-card">
          <h1 class="page-title">About and Contact</h1>
          <div class="rich-text">
            ${renderRichText(state.content.aboutText)}
          </div>
          <p style="margin-top: 20px;">
            Email directly: <a href="mailto:${escapeHtml(email)}"><strong>${escapeHtml(email)}</strong></a>
          </p>
        </article>

        <article class="page-card">
          <h2 style="font-size: 26px; margin-bottom: 16px;">Send an email</h2>
          <form id="contact-mailto-form" class="form-stack">
            <div>
              <label class="field-label" for="contact-subject">Subject</label>
              <input id="contact-subject" class="field-input" type="text" required maxlength="140" placeholder="Question about Abyssinia Keyboard" />
            </div>
            <div>
              <label class="field-label" for="contact-body">Message</label>
              <textarea id="contact-body" class="field-textarea" required maxlength="2000" placeholder="Write your message here..."></textarea>
            </div>
            <div>
              <button type="submit" class="btn-download">Open Email App</button>
            </div>
          </form>
        </article>
      </div>
    </section>
  `;
}

function renderToast() {
  if (!state.toast) return '';
  const cls =
    state.toast.type === 'error'
      ? 'toast-error'
      : state.toast.type === 'info'
        ? 'toast-info'
        : 'toast-success';
  return `<div class="toast ${cls}" role="status">${escapeHtml(state.toast.text)}</div>`;
}

function renderAuthSetupGuide() {
  return `
    <div>
      <button type="button" class="auth-help-toggle" data-toggle-auth-help aria-expanded="${state.authSetupGuideOpen ? 'true' : 'false'}">
        ${state.authSetupGuideOpen ? 'Hide Firebase sign-in setup steps' : 'How to enable Email or Google sign-in'}
      </button>
      ${
        state.authSetupGuideOpen
          ? `<div class="auth-setup-box">
              <div class="auth-setup-title">Enable sign-in in Firebase Console</div>
              <ol class="auth-setup-steps">
                <li>Open <strong>Firebase Console &gt; Authentication &gt; Sign-in method</strong>.</li>
                <li>Enable <strong>Email/Password</strong> (and <strong>Google</strong>) and save.</li>
                <li>Under <strong>Authentication &gt; Users</strong>, add your authorized email.</li>
              </ol>
            </div>`
          : ''
      }
    </div>
  `;
}

function renderLoginModal() {
  if (!state.loginModalOpen) return '';
  const errHtml = state.loginModalError
    ? `<div class="toast toast-error" role="alert">${escapeHtml(state.loginModalError)}</div>`
    : '';

  return `
    <div class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="admin-modal-title">
      <div class="modal-card">
        <div class="modal-header">
          <h2 id="admin-modal-title" style="font-size: 24px;">Admin sign in</h2>
          <button type="button" class="modal-close" id="close-login-modal" aria-label="Close admin sign in">Close</button>
        </div>
        ${errHtml}
        <div class="form-stack">
          <button type="button" id="modal-google-signin" class="btn-download" style="width: 100%;" ${state.signingIn ? 'disabled aria-disabled="true"' : ''}>
            ${state.signingIn ? 'Signing in...' : 'Sign in with Google'}
          </button>
          <hr class="admin-divider" />
          <form id="modal-email-signin-form" class="form-stack">
            <div>
              <label class="field-label-sm" for="modal-email">Admin email</label>
              <input id="modal-email" class="field-input-sm" type="email" required autocomplete="email" placeholder="abyssiniakeyboard@gmail.com" ${state.signingIn ? 'disabled' : ''} />
            </div>
            <div>
              <label class="field-label-sm" for="modal-password">Password</label>
              <input id="modal-password" class="field-input-sm" type="password" required autocomplete="current-password" ${state.signingIn ? 'disabled' : ''} />
            </div>
            <button type="submit" class="btn-secondary" style="width: 100%;" ${state.signingIn ? 'disabled' : ''}>
              ${state.signingIn ? 'Signing in...' : 'Sign in with Email'}
            </button>
          </form>
        </div>
        ${renderAuthSetupGuide()}
      </div>
    </div>
  `;
}

const ICONS = {
  up: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 15l-6-6-6 6"/></svg>',
  down: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
  eye: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeOff: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-6.5 0-10-7-10-7a18.5 18.5 0 0 1 5.06-5.94"/><path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c6.5 0 10 7 10 7a18.5 18.5 0 0 1-2.16 3.19"/><path d="M1 1l22 22"/></svg>',
  trash: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>',
  plus: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg>',
  pkg: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
  grid: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/></svg>',
  palette: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>',
  fileText: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
  external: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>',
  signout: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>',
  reset: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>',
};

function renderApkLivePreviewHtml() {
  const isEnabled = state.release.downloadsEnabled !== false;
  const hasUrl = Boolean(String(state.release.apkUrl || '').trim());
  const statusHint = !isEnabled
    ? 'Public download buttons are currently paused.'
    : hasUrl
      ? 'Visitors will download directly from the configured URL.'
      : 'Add an HTTPS APK URL to activate the live download link.';
  const specsHtml = buildReleaseSpecs();

  return `
    <div class="admin-preview-label">Live Homepage CTA Preview</div>
    <div style="pointer-events: none;">
      ${buildDownloadButton()}
    </div>
    ${specsHtml || '<div class="admin-preview-note">Optional size and Android version appear here when filled.</div>'}
    <div class="admin-preview-note">${escapeHtml(statusHint)}</div>
  `;
}

function renderAdminApkTab() {
  const enabled = state.release.downloadsEnabled !== false;
  return `
    <div role="tabpanel">
      <div class="admin-pane-head">
        <h2 class="admin-pane-title">APK Release</h2>
        <span class="admin-pane-count">${enabled ? 'Active on live site' : 'Paused on live site'}</span>
      </div>
      <div class="admin-split">
        <div class="form-stack">
          <label class="admin-switch-row" for="rel-enabled">
            <div>
              <div class="admin-switch-title">Public APK Downloads</div>
              <div class="admin-switch-state ${enabled ? '' : 'is-paused'}">${enabled ? 'Enabled' : 'Paused'}</div>
            </div>
            <span class="admin-switch-control">
              <input id="rel-enabled" type="checkbox" ${enabled ? 'checked' : ''} />
              <span class="admin-switch-track" aria-hidden="true"></span>
            </span>
          </label>
          <div>
            <label class="field-label-sm" for="rel-url">APK Download URL (HTTPS)</label>
            <input id="rel-url" class="field-input-sm" type="url" maxlength="600" placeholder="https://example.com/abyssinia-keyboard.apk" value="${escapeHtml(state.release.apkUrl)}" />
          </div>
          <div class="admin-grid-2">
            <div>
              <label class="field-label-sm" for="rel-version">Version</label>
              <input id="rel-version" class="field-input-sm" type="text" maxlength="40" placeholder="1.0.0" value="${escapeHtml(state.release.version)}" />
            </div>
            <div>
              <label class="field-label-sm" for="rel-size">File size (optional)</label>
              <input id="rel-size" class="field-input-sm" type="text" maxlength="40" placeholder="14 MB" value="${escapeHtml(state.release.sizeMB)}" />
            </div>
          </div>
          <div>
            <label class="field-label-sm" for="rel-android">Minimum Android (optional)</label>
            <input id="rel-android" class="field-input-sm" type="text" maxlength="40" placeholder="Android 8.0+" value="${escapeHtml(state.release.minAndroid)}" />
          </div>
        </div>

        <div id="admin-apk-live-preview" class="admin-preview-panel">
          ${renderApkLivePreviewHtml()}
        </div>
      </div>
    </div>
  `;
}

function renderAdminFeaturesTab() {
  const list = state.content.featuresList || [];
  return `
    <div role="tabpanel">
      <div class="admin-pane-head">
        <div style="display: flex; align-items: baseline; gap: 12px;">
          <h2 class="admin-pane-title">Features</h2>
          <span class="admin-pane-count">${list.length} of 12</span>
        </div>
        <button type="button" id="add-feature-btn" class="admin-btn-sm is-primary">
          ${ICONS.plus}
          <span>Add feature</span>
        </button>
      </div>

      ${
        list.length === 0
          ? `<div class="admin-empty-box">
              <div>No feature cards configured yet.</div>
              <button type="button" id="add-first-feature-btn" class="admin-btn-sm is-primary">Add first feature</button>
            </div>`
          : `<div class="admin-list" id="admin-features-editor">
              ${list
                .map((feat, idx, arr) => {
                  const chipClass =
                    feat.accent === 'gold' ? 'is-gold' : feat.accent === 'red' ? 'is-red' : '';
                  const isVisible = feat.visible !== false;
                  const isExpanded = state.expandedFeatureIdx === idx;
                  return `
                    <div class="admin-list-item ${isVisible ? '' : 'is-hidden-row'}" data-feat-idx="${idx}">
                      <div class="admin-list-row">
                        <button type="button" class="admin-list-row-main" data-feat-expand="${idx}" aria-expanded="${isExpanded ? 'true' : 'false'}">
                          <span class="admin-glyph-chip ${chipClass}" data-feat-preview-glyph="${idx}">${escapeHtml(feat.glyph || 'ሀ')}</span>
                          <span class="admin-row-text">
                            <span class="admin-row-title" data-feat-preview-title="${idx}">${escapeHtml(feat.title || 'Untitled feature')}</span>
                            <span class="admin-row-sub" data-feat-preview-text="${idx}">${isVisible ? '' : '[Hidden] '}${escapeHtml(feat.text || 'No description')}</span>
                          </span>
                        </button>
                        <div class="admin-item-actions">
                          <button type="button" class="admin-icon-btn" data-feat-up="${idx}" ${idx === 0 ? 'disabled' : ''} aria-label="Move up" title="Move up">${ICONS.up}</button>
                          <button type="button" class="admin-icon-btn" data-feat-down="${idx}" ${idx === arr.length - 1 ? 'disabled' : ''} aria-label="Move down" title="Move down">${ICONS.down}</button>
                          <button type="button" class="admin-icon-btn ${isVisible ? 'is-on' : ''}" data-feat-toggle="${idx}" aria-label="${isVisible ? 'Hide feature' : 'Show feature'}" title="${isVisible ? 'Visible on site' : 'Hidden on site'}">
                            ${isVisible ? ICONS.eye : ICONS.eyeOff}
                          </button>
                          <button type="button" class="admin-icon-btn is-danger" data-feat-del="${idx}" aria-label="Delete feature" title="Delete">${ICONS.trash}</button>
                          <button type="button" class="admin-icon-btn ${isExpanded ? 'is-on' : ''}" data-feat-expand="${idx}" aria-label="${isExpanded ? 'Collapse' : 'Edit'}" title="${isExpanded ? 'Collapse' : 'Edit'}">
                            ${isExpanded ? ICONS.up : ICONS.down}
                          </button>
                        </div>
                      </div>
                      ${
                        isExpanded
                          ? `<div class="admin-row-drawer">
                              <div class="admin-grid-2">
                                <div>
                                  <label class="field-label-sm" for="feat-title-${idx}">Title</label>
                                  <input id="feat-title-${idx}" class="field-input-sm" type="text" maxlength="120" value="${escapeHtml(feat.title)}" data-feat-field="title" data-idx="${idx}" />
                                </div>
                                <div class="admin-grid-2">
                                  <div>
                                    <label class="field-label-sm" for="feat-glyph-${idx}">Fidel badge</label>
                                    <input id="feat-glyph-${idx}" class="field-input-sm" type="text" maxlength="16" value="${escapeHtml(feat.glyph)}" data-feat-field="glyph" data-idx="${idx}" />
                                  </div>
                                  <div>
                                    <label class="field-label-sm" for="feat-accent-${idx}">Accent</label>
                                    <select id="feat-accent-${idx}" class="field-select-sm" data-feat-field="accent" data-idx="${idx}">
                                      <option value="green" ${feat.accent === 'green' ? 'selected' : ''}>Green</option>
                                      <option value="gold" ${feat.accent === 'gold' ? 'selected' : ''}>Gold</option>
                                      <option value="red" ${feat.accent === 'red' ? 'selected' : ''}>Red</option>
                                    </select>
                                  </div>
                                </div>
                              </div>
                              <div>
                                <label class="field-label-sm" for="feat-text-${idx}">Description</label>
                                <textarea id="feat-text-${idx}" class="field-textarea-sm" maxlength="400" data-feat-field="text" data-idx="${idx}">${escapeHtml(feat.text)}</textarea>
                              </div>
                            </div>`
                          : ''
                      }
                    </div>
                  `;
                })
                .join('')}
            </div>`
      }
    </div>
  `;
}

function renderThemeMiniPreviewInner(theme) {
  if (theme.previewImage) {
    return `<img src="${escapeHtml(theme.previewImage)}" alt="${escapeHtml(theme.name)}" style="width: 100%; height: 92px; object-fit: cover; border-radius: 10px; display: block;" />`;
  }
  const enterTextColor =
    String(theme.accentColor || '').toUpperCase() === '#F2B308' ? '#0A1D16' : '#FFFFFF';
  return `
    <div class="admin-theme-mini-msg amharic" lang="am">${escapeHtml(theme.sampleText || 'ሰላም')}</div>
    <div class="admin-theme-mini-keys" aria-hidden="true">
      <div class="admin-theme-mini-key" style="background: ${escapeHtml(theme.keyBgColor)}; color: ${escapeHtml(theme.keyTextColor)};">ሀ</div>
      <div class="admin-theme-mini-key" style="background: ${escapeHtml(theme.keyBgColor)}; color: ${escapeHtml(theme.keyTextColor)};">ለ</div>
      <div class="admin-theme-mini-key" style="background: ${escapeHtml(theme.keyBgColor)}; color: ${escapeHtml(theme.keyTextColor)};">መ</div>
      <div class="admin-theme-mini-key" style="background: ${escapeHtml(theme.accentColor)}; color: ${enterTextColor};">እሺ</div>
    </div>
  `;
}

function renderAdminThemesTab() {
  return `
    <div role="tabpanel">
      <div class="admin-pane-head">
        <div style="display: flex; align-items: baseline; gap: 12px;">
          <h2 class="admin-pane-title">Themes &amp; Media</h2>
          <span class="admin-pane-count">${state.shots.themes.length} of 8 themes</span>
        </div>
        <button type="button" id="add-theme-btn" class="admin-btn-sm is-primary">
          ${ICONS.plus}
          <span>Add theme</span>
        </button>
      </div>

      <div class="admin-theme-grid">
        ${state.shots.themes
          .map(
            (theme, idx) => `
          <div class="admin-theme-card">
            <div class="admin-theme-mini-kbd" data-theme-preview="${idx}" style="background: ${escapeHtml(theme.bgColor)};">
              ${renderThemeMiniPreviewInner(theme)}
            </div>
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px;">
              <strong style="font-size: 15px;" data-theme-preview-name="${idx}">${escapeHtml(theme.name)}</strong>
              <button type="button" class="admin-icon-btn is-danger" data-theme-del="${idx}" aria-label="Remove theme" title="Remove">${ICONS.trash}</button>
            </div>
            <div class="admin-grid-2">
              <div>
                <label class="field-label-sm" for="theme-name-${idx}">Name</label>
                <input id="theme-name-${idx}" class="field-input-sm" type="text" maxlength="60" value="${escapeHtml(theme.name)}" data-theme-field="name" data-idx="${idx}" />
              </div>
              <div>
                <label class="field-label-sm" for="theme-sample-${idx}">Preview text</label>
                <input id="theme-sample-${idx}" class="field-input-sm" type="text" maxlength="120" value="${escapeHtml(theme.sampleText)}" data-theme-field="sampleText" data-idx="${idx}" />
              </div>
            </div>
            <div class="color-grid">
              <label class="color-field">
                <input type="color" value="${escapeHtml(theme.bgColor)}" data-theme-field="bgColor" data-idx="${idx}" />
                <span>Screen</span>
              </label>
              <label class="color-field">
                <input type="color" value="${escapeHtml(theme.keyBgColor)}" data-theme-field="keyBgColor" data-idx="${idx}" />
                <span>Keys</span>
              </label>
              <label class="color-field">
                <input type="color" value="${escapeHtml(theme.keyTextColor)}" data-theme-field="keyTextColor" data-idx="${idx}" />
                <span>Text</span>
              </label>
              <label class="color-field">
                <input type="color" value="${escapeHtml(theme.accentColor)}" data-theme-field="accentColor" data-idx="${idx}" />
                <span>Enter</span>
              </label>
            </div>
            <div>
              <label class="field-label-sm" for="theme-img-url-${idx}">Custom image URL (optional)</label>
              <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                <input id="theme-img-url-${idx}" class="field-input-sm" style="flex: 1 1 140px;" type="text" placeholder="Leave blank for live keyboard colors" value="${escapeHtml(theme.previewImage)}" data-theme-field="previewImage" data-idx="${idx}" />
                <label class="admin-btn-sm" style="cursor: pointer;">
                  <span>Upload</span>
                  <input type="file" accept="image/*" data-theme-file="${idx}" hidden />
                </label>
              </div>
            </div>
          </div>
        `
          )
          .join('')}
      </div>

      <div class="admin-media-section">
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;">
          <h3 class="admin-settings-heading">Hero Preview Image</h3>
          ${
            state.shots.heroImage
              ? `<button type="button" id="clear-hero-image-btn" class="admin-icon-btn is-danger" aria-label="Clear hero image" title="Clear">${ICONS.trash}<span>Clear</span></button>`
              : ''
          }
        </div>
        <div class="admin-hero-row">
          ${
            state.shots.heroImage
              ? `<img src="${escapeHtml(state.shots.heroImage)}" alt="Hero preview" class="admin-hero-thumb" />`
              : ''
          }
          <input id="hero-image-url" class="field-input-sm" style="flex: 1 1 220px;" type="text" placeholder="Paste HTTPS image URL or upload file" value="${escapeHtml(state.shots.heroImage)}" />
          <label class="admin-btn-sm" style="cursor: pointer;">
            <span>Upload</span>
            <input id="hero-image-file" type="file" accept="image/*" hidden />
          </label>
        </div>
      </div>

      <div class="admin-media-section">
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;">
          <div style="display: flex; align-items: baseline; gap: 10px;">
            <h3 class="admin-settings-heading">Gallery Screenshots</h3>
            <span class="admin-pane-count">${state.shots.images.length} of 8</span>
          </div>
          <label class="admin-btn-sm is-primary" style="cursor: pointer;">
            ${ICONS.plus}
            <span>Upload screenshots</span>
            <input id="shot-upload-input" type="file" accept="image/*" multiple hidden />
          </label>
        </div>
        ${
          state.shots.images.length > 0
            ? `<div class="admin-shots-list">
                ${state.shots.images
                  .map(
                    (src, idx) => `
                  <div class="admin-shot-item">
                    <img src="${escapeHtml(src)}" alt="Screenshot ${idx + 1}" />
                    <button type="button" class="admin-icon-btn is-danger" style="width: 100%;" data-remove-shot="${idx}">
                      ${ICONS.trash}
                      <span>Remove</span>
                    </button>
                  </div>`
                  )
                  .join('')}
              </div>`
            : `<div class="admin-empty-box">
                <div>No gallery screenshots uploaded yet. Upload up to 8 phone previews to display them above the theme gallery.</div>
              </div>`
        }
      </div>
    </div>
  `;
}

function renderAdminSettingsTab() {
  return `
    <div role="tabpanel">
      <div class="admin-pane-head">
        <h2 class="admin-pane-title">Site Copy &amp; Legal</h2>
      </div>

      <div class="admin-settings-group">
        <h3 class="admin-settings-heading">Landing Page Copy</h3>
        <div>
          <label class="field-label-sm" for="cnt-headline">Hero headline</label>
          <input id="cnt-headline" class="field-input-sm" type="text" maxlength="180" value="${escapeHtml(state.content.heroHeadline)}" />
        </div>
        <div>
          <label class="field-label-sm" for="cnt-hero-text">Hero subtitle</label>
          <textarea id="cnt-hero-text" class="field-textarea-sm" maxlength="600">${escapeHtml(state.content.heroText)}</textarea>
        </div>
        <div class="admin-grid-2">
          <div>
            <label class="field-label-sm" for="cnt-install-headline">Bottom install headline</label>
            <input id="cnt-install-headline" class="field-input-sm" type="text" maxlength="180" value="${escapeHtml(state.content.installHeadline)}" />
          </div>
          <div>
            <label class="field-label-sm" for="cnt-install-text">Bottom install instructions</label>
            <input id="cnt-install-text" class="field-input-sm" type="text" maxlength="500" value="${escapeHtml(state.content.installText)}" />
          </div>
        </div>
      </div>

      <div class="admin-settings-group">
        <h3 class="admin-settings-heading">About &amp; Support</h3>
        <div>
          <label class="field-label-sm" for="cnt-email">Contact email</label>
          <input id="cnt-email" class="field-input-sm" type="email" maxlength="150" value="${escapeHtml(state.content.contactEmail)}" />
        </div>
        <div>
          <label class="field-label-sm" for="cnt-about">About page (# heading, - bullet item)</label>
          <textarea id="cnt-about" class="field-textarea-sm" style="min-height: 130px;" maxlength="5000">${escapeHtml(state.content.aboutText)}</textarea>
        </div>
      </div>

      <div class="admin-settings-group">
        <h3 class="admin-settings-heading">Privacy Policy</h3>
        <div>
          <label class="field-label-sm" for="cnt-privacy">Privacy policy (# heading, - bullet item)</label>
          <textarea id="cnt-privacy" class="field-textarea-sm" style="min-height: 200px;" maxlength="15000">${escapeHtml(state.content.privacyText)}</textarea>
        </div>
      </div>
    </div>
  `;
}

function renderAdminPage() {
  if (!state.authReady) {
    return `
      <section class="page-section">
        <div class="narrow-container">
          <div class="page-card">Checking administrator session...</div>
        </div>
      </section>
    `;
  }

  if (!state.user) {
    return `
      <section class="page-section">
        <div class="narrow-container">
          ${renderToast()}
          <article class="page-card">
            <h1 class="page-title">Admin sign in</h1>
            <div class="form-stack">
              <button type="button" id="admin-google-signin" class="btn-download" ${state.signingIn ? 'disabled aria-disabled="true"' : ''}>
                ${state.signingIn ? 'Signing in...' : 'Sign in with Google'}
              </button>
              <hr class="admin-divider" />
              <form id="admin-login-form" class="form-stack">
                <div class="admin-grid-2">
                  <div>
                    <label class="field-label-sm" for="admin-login-email">Email</label>
                    <input id="admin-login-email" class="field-input-sm" type="email" required autocomplete="email" placeholder="abyssiniakeyboard@gmail.com" ${state.signingIn ? 'disabled' : ''} />
                  </div>
                  <div>
                    <label class="field-label-sm" for="admin-login-password">Password</label>
                    <input id="admin-login-password" class="field-input-sm" type="password" required autocomplete="current-password" ${state.signingIn ? 'disabled' : ''} />
                  </div>
                </div>
                <div>
                  <button type="submit" class="btn-secondary" ${state.signingIn ? 'disabled' : ''}>
                    ${state.signingIn ? 'Signing in...' : 'Sign in with Email'}
                  </button>
                </div>
              </form>
            </div>
            ${renderAuthSetupGuide()}
          </article>
        </div>
      </section>
    `;
  }

  if (!isAuthorizedEmail(state.user.email)) {
    return `
      <section class="page-section">
        <div class="narrow-container">
          <article class="page-card">
            <h1 class="page-title">Access denied</h1>
            <p style="margin-bottom: 16px;">
              <strong>${escapeHtml(state.user.email || 'This account')}</strong> is not an authorized administrator email.
            </p>
            <button type="button" id="admin-signout-btn" class="btn-secondary">Sign out</button>
          </article>
        </div>
      </section>
    `;
  }

  if (!state.user.emailVerified) {
    return `
      <section class="page-section">
        <div class="narrow-container">
          ${renderToast()}
          <article class="page-card">
            <h1 class="page-title">Verify admin email</h1>
            <p style="margin-bottom: 16px;">
              Verify <strong>${escapeHtml(state.user.email)}</strong> to enable Firestore writes.
            </p>
            <div style="display: flex; flex-wrap: wrap; gap: 10px;">
              <button type="button" id="admin-verify-btn" class="btn-download">Send verification email</button>
              <button type="button" id="admin-reload-user-btn" class="btn-secondary">I verified my email</button>
              <button type="button" id="admin-signout-btn" class="btn-secondary">Sign out</button>
            </div>
          </article>
        </div>
      </section>
    `;
  }

  const countText =
    state.downloadsCount === null
      ? `${state.localDownloadCount.toLocaleString()} (local)`
      : state.downloadsCount.toLocaleString();

  let activeTabHtml = '';
  if (state.adminTab === 'features') {
    activeTabHtml = renderAdminFeaturesTab();
  } else if (state.adminTab === 'themes') {
    activeTabHtml = renderAdminThemesTab();
  } else if (state.adminTab === 'settings') {
    activeTabHtml = renderAdminSettingsTab();
  } else {
    activeTabHtml = renderAdminApkTab();
  }

  return `
    <section class="admin-section-wrap">
      <div class="container">
        ${renderToast()}
        <div class="admin-workspace">
          <div class="admin-header-bar">
            <div class="admin-header-left">
              <div class="admin-header-title-row">
                <h1 class="admin-title-sm">Admin Console</h1>
              </div>
              <div class="admin-meta-line">
                <span>${escapeHtml(state.user.email)}</span>
                <span class="admin-meta-sep" aria-hidden="true"></span>
                <span class="admin-sync-text ${state.isSynced ? '' : 'is-local'}">${escapeHtml(state.storageNote)}</span>
              </div>
            </div>

            <div class="admin-header-right">
              <div class="admin-kpi-inline">
                <span class="admin-kpi-num">${escapeHtml(countText)}</span>
                <span class="admin-kpi-label">downloads</span>
              </div>
              <span id="admin-dirty-indicator" class="admin-dirty-label" ${state.adminDirty ? '' : 'hidden'}>Unsaved changes</span>
              <button type="button" id="admin-save-all-btn" class="btn-save-compact">Save changes</button>
            </div>
          </div>

          <div class="admin-body">
            <aside class="admin-sidebar" aria-label="Admin navigation">
              <nav class="admin-nav-list" role="tablist" aria-label="Admin sections">
                <button type="button" role="tab" class="admin-nav-btn ${state.adminTab === 'apk' ? 'is-active' : ''}" aria-selected="${state.adminTab === 'apk'}" data-admin-tab="apk">
                  ${ICONS.pkg}
                  <span>APK Release</span>
                </button>
                <button type="button" role="tab" class="admin-nav-btn ${state.adminTab === 'features' ? 'is-active' : ''}" aria-selected="${state.adminTab === 'features'}" data-admin-tab="features">
                  ${ICONS.grid}
                  <span>Features</span>
                </button>
                <button type="button" role="tab" class="admin-nav-btn ${state.adminTab === 'themes' ? 'is-active' : ''}" aria-selected="${state.adminTab === 'themes'}" data-admin-tab="themes">
                  ${ICONS.palette}
                  <span>Themes &amp; Media</span>
                </button>
                <button type="button" role="tab" class="admin-nav-btn ${state.adminTab === 'settings' ? 'is-active' : ''}" aria-selected="${state.adminTab === 'settings'}" data-admin-tab="settings">
                  ${ICONS.fileText}
                  <span>Site Copy &amp; Legal</span>
                </button>
              </nav>

              <div class="admin-sidebar-footer">
                <a href="#/" class="admin-utility-link">
                  ${ICONS.external}
                  <span>View live site</span>
                </a>
                ${
                  state.confirmReset
                    ? `<button type="button" id="confirm-reset-btn" class="admin-utility-link is-danger">Confirm reset</button>
                       <button type="button" id="cancel-reset-btn" class="admin-utility-link">Cancel</button>`
                    : `<button type="button" id="reset-defaults-btn" class="admin-utility-link">
                         ${ICONS.reset}
                         <span>Reset defaults</span>
                       </button>`
                }
                <button type="button" id="admin-signout-btn" class="admin-utility-link is-danger">
                  ${ICONS.signout}
                  <span>Sign out</span>
                </button>
              </div>
            </aside>

            <div class="admin-main">
              ${activeTabHtml}
            </div>
          </div>
        </div>
      </div>
    </section>
  `;
}

function resizeImageToJpegDataUrl(file, targetWidth = 600) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported image format.'));
      img.onload = () => {
        const scale = Math.min(1, targetWidth / img.width);
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

async function persistAllAdminChanges() {
  const apkUrl = String(state.release.apkUrl || '').trim();
  if (apkUrl && !/^https?:\/\/.+/.test(apkUrl)) {
    state.adminTab = 'apk';
    showToast('error', 'APK URL must start with https:// or http://.');
    return;
  }

  const releasePayload = {
    apkUrl,
    version: String(state.release.version || '').trim(),
    sizeMB: String(state.release.sizeMB || '').trim(),
    minAndroid: String(state.release.minAndroid || '').trim(),
    downloadsEnabled: state.release.downloadsEnabled !== false,
  };

  const sanitizedFeatures = (state.content.featuresList || []).slice(0, 12).map((f, idx) => ({
    id: String(f.id || `feat-${idx + 1}`).slice(0, 64),
    glyph: String(f.glyph || 'ሀ').trim().slice(0, 16) || 'ሀ',
    title: String(f.title || 'Feature').trim().slice(0, 120) || 'Feature',
    text: String(f.text || '').trim().slice(0, 400),
    accent: ['green', 'gold', 'red'].includes(f.accent) ? f.accent : 'green',
    visible: f.visible !== false,
  }));

  const contentPayload = {
    heroHeadline: String(state.content.heroHeadline || DEFAULT_CONTENT.heroHeadline).trim(),
    heroText: String(state.content.heroText || DEFAULT_CONTENT.heroText).trim(),
    installHeadline: String(state.content.installHeadline || DEFAULT_CONTENT.installHeadline).trim(),
    installText: String(state.content.installText || DEFAULT_CONTENT.installText).trim(),
    featuresList: sanitizedFeatures,
    aboutText: String(state.content.aboutText || DEFAULT_CONTENT.aboutText).trim(),
    contactEmail: String(state.content.contactEmail || DEFAULT_CONTENT.contactEmail).trim(),
    privacyText: String(state.content.privacyText || DEFAULT_CONTENT.privacyText).trim(),
  };

  const shotsPayload = {
    images: (state.shots.images || []).slice(0, 8),
    themes: (state.shots.themes || []).slice(0, 8),
    heroImage: String(state.shots.heroImage || '').trim(),
  };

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
    handleFirestoreError(err, OperationType.WRITE, 'site/all');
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
    return 'Enter a valid administrator email address.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many sign-in attempts. Wait a moment and try again.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error. Check your connection and try again.';
  }
  if (code === 'auth/user-disabled') {
    return 'This administrator account is disabled in Firebase.';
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
      setAuthError(
        'Access denied. Only abyssiniakeyboard@gmail.com or natanimplus@gmail.com may sign in.',
        fromModal
      );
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
    setAuthError(
      'Access denied. Only abyssiniakeyboard@gmail.com or natanimplus@gmail.com may sign in.',
      fromModal
    );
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
      setAuthError(
        'Access denied. Only abyssiniakeyboard@gmail.com or natanimplus@gmail.com may sign in.',
        fromModal
      );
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
      setDoc(
        doc(db, 'stats', 'downloads'),
        { count: increment(1) },
        { merge: true }
      ).catch((error) => {
        handleFirestoreError(error, OperationType.WRITE, 'stats/downloads');
      });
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
      const to = state.content.contactEmail.trim() || AUTHORIZED_ADMIN_EMAILS[0];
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
      await signOut(auth);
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

  // Live bindings for APK & Settings tabs so edits persist across tab switches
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
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', () => {
        state.release[key] = el.value;
        markDirty();
        const preview = document.getElementById('admin-apk-live-preview');
        if (preview) {
          preview.innerHTML = renderApkLivePreviewHtml();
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
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', () => {
        state.content[key] = el.value;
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

  document.querySelectorAll('[data-feat-field]').forEach((el) => {
    el.addEventListener('input', () => {
      const idx = Number(el.getAttribute('data-idx'));
      const field = el.getAttribute('data-feat-field');
      const feat = state.content.featuresList[idx];
      if (!feat || !field) return;
      feat[field] = el.value;
      markDirty();

      if (field === 'title') {
        const titleEl = document.querySelector(`[data-feat-preview-title="${idx}"]`);
        if (titleEl) titleEl.textContent = el.value || 'Untitled feature';
      } else if (field === 'text') {
        const textEl = document.querySelector(`[data-feat-preview-text="${idx}"]`);
        if (textEl) {
          const prefix = feat.visible === false ? '[Hidden] ' : '';
          textEl.textContent = `${prefix}${el.value || 'No description'}`;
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

  const heroFileInput = document.getElementById('hero-image-file');
  if (heroFileInput) {
    heroFileInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        state.shots.heroImage = await resizeImageToJpegDataUrl(file, 600);
        state.adminDirty = true;
        render();
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Image upload failed.');
      }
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

  document.querySelectorAll('[data-theme-field]').forEach((el) => {
    el.addEventListener('input', () => {
      const idx = Number(el.getAttribute('data-idx'));
      const field = el.getAttribute('data-theme-field');
      const theme = state.shots.themes[idx];
      if (!theme || !field) return;
      theme[field] = el.value;
      markDirty();
      if (field === 'name') {
        const nameEl = document.querySelector(`[data-theme-preview-name="${idx}"]`);
        if (nameEl) nameEl.textContent = el.value || 'Theme';
      }
      const previewEl = document.querySelector(`[data-theme-preview="${idx}"]`);
      if (previewEl) {
        previewEl.style.background = theme.bgColor;
        previewEl.innerHTML = renderThemeMiniPreviewInner(theme);
      }
    });
  });

  document.querySelectorAll('[data-theme-file]').forEach((el) => {
    el.addEventListener('change', async (e) => {
      const idx = Number(el.getAttribute('data-theme-file'));
      const file = e.target.files?.[0];
      if (!file || !state.shots.themes[idx]) return;
      try {
        state.shots.themes[idx].previewImage = await resizeImageToJpegDataUrl(file, 500);
        state.adminDirty = true;
        render();
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Theme image failed.');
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

  const shotUploadInput = document.getElementById('shot-upload-input');
  if (shotUploadInput) {
    shotUploadInput.addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []);
      if (files.length === 0) return;
      const remaining = Math.max(0, 8 - state.shots.images.length);
      if (remaining === 0) {
        showToast('error', 'Maximum of 8 screenshots reached.');
        return;
      }
      try {
        const converted = await Promise.all(
          files.slice(0, remaining).map((f) => resizeImageToJpegDataUrl(f, 600))
        );
        state.shots.images = [...state.shots.images, ...converted].slice(0, 8);
        state.adminDirty = true;
        render();
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Could not process screenshot.');
      }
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
      state.confirmReset = false;
      state.adminDirty = false;
      state.release = { ...DEFAULT_RELEASE };
      state.content = {
        ...DEFAULT_CONTENT,
        featuresList: DEFAULT_FEATURES.map((f) => ({ ...f })),
      };
      state.shots = {
        images: [],
        themes: DEFAULT_THEMES.map((t) => ({ ...t })),
        heroImage: '',
      };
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
        handleFirestoreError(err, OperationType.WRITE, 'site/reset');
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

  let pageHtml = '';
  if (state.route === '/privacy') {
    pageHtml = renderPrivacyPage();
  } else if (state.route === '/about') {
    pageHtml = renderAboutPage();
  } else if (state.route === '/admin') {
    pageHtml = renderAdminPage();
  } else {
    pageHtml = renderHomePage();
  }

  root.innerHTML = `
    ${renderHeader()}
    <main>${pageHtml}</main>
    ${renderFooter()}
    ${renderLoginModal()}
  `;

  attachListeners();
}

async function loadAdminStats() {
  if (!state.user || !state.user.emailVerified || !isAuthorizedEmail(state.user.email)) {
    state.downloadsCount = null;
    return;
  }
  try {
    const snap = await getDoc(doc(db, 'stats', 'downloads'));
    state.downloadsCount =
      snap.exists() && typeof snap.data().count === 'number' ? snap.data().count : 0;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'stats/downloads');
  }
}

function subscribePublicDocs() {
  onSnapshot(
    doc(db, 'site', 'release'),
    (snap) => {
      if (state.route === '/admin' && state.adminDirty) return;
      if (snap.exists()) {
        state.release = { ...DEFAULT_RELEASE, ...snap.data() };
        writeLocalCache();
        render();
      }
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, 'site/release');
    }
  );

  onSnapshot(
    doc(db, 'site', 'content'),
    (snap) => {
      if (state.route === '/admin' && state.adminDirty) return;
      if (snap.exists()) {
        const data = snap.data();
        state.content = {
          ...DEFAULT_CONTENT,
          ...data,
          featuresList: normalizeFeatures(data),
        };
        writeLocalCache();
        render();
      }
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, 'site/content');
    }
  );

  onSnapshot(
    doc(db, 'site', 'shots'),
    (snap) => {
      if (state.route === '/admin' && state.adminDirty) return;
      if (snap.exists()) {
        const data = snap.data();
        state.shots = {
          images: Array.isArray(data.images) ? data.images : [],
          themes: normalizeThemes(data.themes),
          heroImage: typeof data.heroImage === 'string' ? data.heroImage : '',
        };
        writeLocalCache();
        render();
      }
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, 'site/shots');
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
        state.loginModalOpen = true;
        state.loginModalError =
          'Access denied. Only abyssiniakeyboard@gmail.com or natanimplus@gmail.com may sign in.';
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
    state.user = null;
    state.downloadsCount = null;
    state.authReady = true;
    state.loginModalError =
      'Access denied. Only abyssiniakeyboard@gmail.com or natanimplus@gmail.com may open the Admin Panel.';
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
