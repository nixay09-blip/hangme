import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore, collection, doc, getDoc, setDoc, addDoc, getDocs, updateDoc, deleteDoc,
  onSnapshot, query, where, orderBy, limit, serverTimestamp, increment
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCDS9hs5IMRpUJvRs5GFomhvnb-MAzcleg",
  authDomain: "hangmee-8f31c.firebaseapp.com",
  projectId: "hangmee-8f31c",
  storageBucket: "hangmee-8f31c.firebasestorage.app",
  messagingSenderId: "449955699511",
  appId: "1:449955699511:web:dea625cd100c08694c18b2",
  measurementId: "G-HHH2NX06LR"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

const JUNK_WORDS = /\b(karaoke|tribute|lullaby|ringtone|8-bit|piano version|instrumental|made famous|cover|music box|soundalike|workout remix|sped up|slowed|stuti|aarti|bhajan|chalisa|mantra|shloka|podcast|dialogue)\b|स्तुति|आरती|भजन|चालीसा|मंत्र/i;
const LEGACY_UID = /^u_[a-z0-9]{6,}$/i;
const CACHE_TTL_MS = 1000 * 60 * 60 * 6;
const PRESENCE_TTL_MS = 1000 * 60 * 5;
const VALID_VIBES = ['#LateNight', '#2AMSad', '#Punjabi', '#Indie'];

function safeJson(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch (e) { return fallback; }
}

async function fetchJson(url, timeoutMs = 8000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function normalizeVibe(v) {
  if (VALID_VIBES.includes(v)) return v;
  const s = String(v || '').toLowerCase();
  if (s.includes('indie')) return '#Indie';
  if (s.includes('punjabi')) return '#Punjabi';
  if (s.includes('sad')) return '#2AMSad';
  return '#LateNight';
}

function getDynamicQueries(mood) {
  const Y = new Date().getFullYear();
  const map = {
    trending: [
      `arijit singh`, `karan aujla`, `anuv jain`, `aditya rikhari`,
      `diljit dosanjh`, `sachin-jigar`, `vishal mishra`, `talwiinder`,
      `the weeknd`, `pritam`, `ap dhillon`, `shreya ghoshal`, `mitraz`
    ],
    global: [
      `the weeknd`, `billie eilish`, `sabrina carpenter`, `kendrick lamar`,
      `bruno mars`, `sza`, `tate mcrae`, `chappell roan`, `lady gaga`,
      `frank ocean`, `arctic monkeys`, `chase atlantic`, `tame impala`
    ],
    sad: [
      `arijit singh sad`, `anuv jain`, `aditya rikhari`, `faheem abdullah`,
      `bayaan`, `maanu`, `joji`, `cigarettes after sex`, `vishal mishra`,
      `prateek kuhad`, `kushagra`, `kaavish`, `kk`
    ],
    bollywood: [
      `arijit singh`, `pritam`, `sachin-jigar`, `vishal mishra`,
      `sachet-parampara`, `shreya ghoshal`, `a.r. rahman`, `mohit chauhan`,
      `atif aslam`, `jubin nautiyal`, `amit trivedi`, `vishal-shekhar`
    ],
    punjabi: [
      `karan aujla`, `diljit dosanjh`, `ap dhillon`, `shubh`,
      `seedhe maut`, `talwiinder`, `guru randhawa`, `hanumankind`,
      `divine`, `kr$na`, `hasan raheem`, `sidhu moose wala`, `prophec`
    ],
    indie: [
      `aditya rikhari`, `anuv jain`, `mitraz`, `akshath`, `bayaan`,
      `maanu`, `ritviz`, `prateek kuhad`, `the local train`,
      `when chai met toast`, `kaavish`, `zaeden`, `osho jain`, `hasan raheem`
    ]
  };
  return (map[mood] || map.trending).map((q, i) => (i % 3 === 0 ? `${q} ${Y}` : q));
}

// ================= MINIMAL GEOMETRIC GRADIENT IDENTITY BADGES =================
const BADGE_PALETTES = [
  ['#09090f', '#ff3b6b', '#ff8a5b'],
  ['#081210', '#4ade80', '#2dd4bf'],
  ['#0b0d1f', '#818cf8', '#38bdf8'],
  ['#160b1c', '#e879f9', '#f43f5e'],
  ['#171108', '#fbbf24', '#fb7185'],
  ['#08141c', '#22d3ee', '#6366f1'],
  ['#140d1f', '#a78bfa', '#34d399'],
  ['#1a0d10', '#f87171', '#facc15']
];

let svgIdSeq = 0;

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function avatarSvg(handle, seed = 0) {
  const clean = cleanHandle(handle) || 'hangmee';
  const key = `${clean}#${seed || 0}`;
  const h1 = hashSeed(key);
  const h2 = hashSeed(key + ':geo');
  const [bg, c1, c2] = BADGE_PALETTES[h1 % BADGE_PALETTES.length];
  const uid = `hm${++svgIdSeq}`;
  const pattern = h1 % 4;
  const cx1 = 16 + (h1 % 32);
  const cy1 = 16 + ((h1 >> 4) % 32);
  const cx2 = 16 + (h2 % 32);
  const cy2 = 16 + ((h2 >> 5) % 32);
  const rot = (h2 % 6) * 30;
  const letter = clean.slice(0, 1).toUpperCase();

  let geo = '';
  if (pattern === 0) {
    geo = `<circle cx="${cx1}" cy="${cy1}" r="26" fill="url(#${uid}a)" opacity="0.9"/>
           <circle cx="${cx2}" cy="${cy2}" r="18" fill="${c2}" opacity="0.55"/>
           <circle cx="32" cy="32" r="22" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="1.2"/>`;
  } else if (pattern === 1) {
    geo = `<rect x="-8" y="-8" width="80" height="80" fill="url(#${uid}a)" opacity="0.88"/>
           <polygon points="32,8 56,52 8,52" fill="${bg}" opacity="0.38" transform="rotate(${rot} 32 32)"/>`;
  } else if (pattern === 2) {
    geo = `<circle cx="${cx1}" cy="${cy1}" r="30" fill="url(#${uid}a)" opacity="0.92"/>
           <rect x="14" y="14" width="36" height="36" rx="10" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="1.4" transform="rotate(${rot} 32 32)"/>`;
  } else {
    geo = `<rect width="64" height="64" fill="url(#${uid}a)"/>
           <circle cx="${cx2}" cy="${cy2}" r="24" fill="${bg}" opacity="0.45"/>
           <line x1="0" y1="${cy1}" x2="64" y2="${64 - cy1}" stroke="rgba(255,255,255,0.22)" stroke-width="1.3"/>`;
  }

  return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs>
      <linearGradient id="${uid}a" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${c1}"/>
        <stop offset="100%" stop-color="${c2}"/>
      </linearGradient>
    </defs>
    <rect width="64" height="64" fill="${bg}"/>
    ${geo}
    <text x="32" y="38.5" text-anchor="middle" fill="#ffffff" font-family="JetBrains Mono, monospace" font-size="21" font-weight="800" style="text-shadow:0 2px 8px rgba(0,0,0,0.45)">${esc(letter)}</text>
  </svg>`;
}

// ================= STATE =================
let me = safeJson('hangmee_v2_me', null);
let currentMood = 'trending';
let queryDeck = [];
let queryPtr = 0;
let loadSeq = 0;
let playToken = 0;
let seenTrackIds = new Set();
let seenSongKeys = new Set();
let playedTrackIds = new Set();
let recentHistory = safeJson('hangmee_recent', []);
let blockedUsers = new Set(safeJson('hangmee_blocked', []));
let lastReadMap = safeJson('hangmee_lastread', {});
let autoNext = localStorage.getItem('hangmee_autonext') === '1';
let streakCount = 1;
let signupAvatarSeed = Math.floor(Math.random() * 999);
let editAvatarSeed = 0;
let profileBaseline = null;
let tracks = [];
let currentIdx = -1;
let isMuted = true;
let isLoadingMore = false;
let likes = new Set();
let replays = {};
let matches = [];
let liveStrangers = [];
let lastSearchResults = [];
let activeChat = null;
let activeCommentTrack = null;
let activeFullSong = null;
let pendingMatchCandidate = null;
let matchPromptTimer = null;
let presenceInterval = null;
let unsubs = [];
let chatUnsub = null;
let commentsUnsub = null;
let toastAction = null;
let tapTimer = null;
let observer = null;
let handleCheckTimer = null;
const audio = document.getElementById('audio');

// SVGs (outline heart when unliked via .heart-svg)
const mutedSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`;
const soundSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`;
const heartSvg = `<svg class="heart-svg" width="17" height="17" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`;
const commentSvg = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>`;
const repeatSvg = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>`;
const sendSvg = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>`;
const playSvg = `<svg width="22" height="22" viewBox="0 0 24 24" fill="#fff"><polygon points="6 4 20 12 6 20 6 4"/></svg>`;
const pauseSvg = `<svg width="22" height="22" viewBox="0 0 24 24" fill="#fff"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>`;

const esc = (s) => String(s || '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
const shuffle = (arr) => [...arr].sort(() => Math.random() - 0.5);
const cleanHandle = (raw) => String(raw || '').trim().replace(/^[!@]+/, '').toLowerCase().replace(/[^a-z0-9_.]/g, '');

function primaryArtist(artist) {
  return String(artist || '').toLowerCase().split(/[,&]|feat\.?|ft\.?| x /i)[0].replace(/[^a-z0-9]/g, '');
}

// Strict dedupe key (also catches spelling dupes like Paro vs Paaro)
function songKey(title, artist) {
  const t = String(title || '').toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, '')
    .replace(/\b(feat|ft|from|remastered|single|version|original|lofi|slowed|reverb)\b.*/g, '')
    .replace(/[^a-z0-9]/g, '')
    .replace(/(.)\1+/g, '$1');
  return `${t}::${primaryArtist(artist)}`;
}

// Spread artists so same artist never repeats back-to-back & cap max 2 per batch
function diversifyTracks(list, maxPerArtist = 2) {
  const counts = {};
  const capped = [];
  for (const t of list) {
    const a = primaryArtist(t.artist) || 'x';
    counts[a] = (counts[a] || 0) + 1;
    if (counts[a] <= maxPerArtist) capped.push(t);
  }
  const result = [];
  const pool = [...capped];
  let lastA = tracks[tracks.length - 1] ? primaryArtist(tracks[tracks.length - 1].artist) : '';
  while (pool.length) {
    let pick = pool.findIndex(item => primaryArtist(item.artist) !== lastA);
    if (pick === -1) pick = 0;
    const [chosen] = pool.splice(pick, 1);
    result.push(chosen);
    lastA = primaryArtist(chosen.artist);
  }
  return result;
}

function daysSince(iso) {
  const ts = Date.parse(iso || '');
  if (!ts || Number.isNaN(ts)) return 9999;
  return (Date.now() - ts) / 86400000;
}

function formatTime(ts) {
  if (!ts) return '';
  const d = typeof ts.toDate === 'function' ? ts.toDate() : new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

async function hashPass(pass, handle) {
  const str = `hangmee::${handle}::${pass}`;
  if (window.crypto?.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return 'fb_' + (h >>> 0).toString(16);
}

function updateStreak() {
  const today = new Date().toISOString().slice(0, 10);
  const yest = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const saved = safeJson('hangmee_streak', { date: '', count: 0 });
  if (saved.date === today) {
    streakCount = Math.max(1, saved.count);
  } else if (saved.date === yest) {
    streakCount = (saved.count || 0) + 1;
    localStorage.setItem('hangmee_streak', JSON.stringify({ date: today, count: streakCount }));
  } else {
    streakCount = 1;
    localStorage.setItem('hangmee_streak', JSON.stringify({ date: today, count: 1 }));
  }
}

// Audio listeners
audio.addEventListener('play', () => { if (!audio.muted) document.body.classList.add('is-playing'); });
audio.addEventListener('pause', () => document.body.classList.remove('is-playing'));
audio.addEventListener('volumechange', () => {
  document.body.classList.toggle('is-playing', !audio.paused && !audio.muted);
});
audio.addEventListener('ended', () => {
  if (autoNext && tracks.length > currentIdx + 1) {
    const feed = document.getElementById('feed');
    feed.scrollBy({ top: feed.clientHeight, behavior: 'smooth' });
  } else {
    audio.currentTime = 0;
    if (!isMuted) audio.play().catch(() => {});
  }
});
audio.addEventListener('timeupdate', () => {
  if (!audio.duration) return;
  const bar = document.getElementById(`prog-${currentIdx}`);
  if (bar) bar.style.width = `${(audio.currentTime / audio.duration) * 100}%`;
});
audio.addEventListener('error', () => {
  if (tracks.length > currentIdx + 1) {
    const feed = document.getElementById('feed');
    feed.scrollBy({ top: feed.clientHeight, behavior: 'smooth' });
  }
});

document.getElementById('feed').addEventListener('scroll', () => {
  if (tapTimer) { clearTimeout(tapTimer); tapTimer = null; }
}, { passive: true });

function updateTopToggles() {
  const mBtn = document.getElementById('mute-btn');
  document.getElementById('mute-icon').innerHTML = isMuted ? mutedSvg : soundSvg;
  mBtn.classList.toggle('active', !isMuted);
  document.getElementById('auto-next-btn').classList.toggle('active', autoNext);
}
updateTopToggles();

window.toggleAutoNext = () => {
  autoNext = !autoNext;
  localStorage.setItem('hangmee_autonext', autoNext ? '1' : '0');
  updateTopToggles();
  showToast(autoNext ? 'Auto-next on' : 'Loop mode on');
};

function showToast(msg, onClick = null) {
  const t = document.getElementById('toast');
  t.textContent = msg; toastAction = onClick;
  t.classList.add('show');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => { t.classList.remove('show'); toastAction = null; }, 2600);
}
window.onToastClick = () => { if (toastAction) { toastAction(); document.getElementById('toast').classList.remove('show'); } };
window.scrollToTopJam = () => document.getElementById('feed').scrollTo({ top: 0, behavior: 'smooth' });

window.onCoverErr = (img) => {
  const fb = img.dataset.fallback;
  if (fb && !img.dataset.tried) { img.dataset.tried = '1'; img.src = fb; }
  else img.style.display = 'none';
};

// ================= AUTH & PROFILE =================
function refreshSignupAvatar() {
  const handle = cleanHandle(document.getElementById('su-handle')?.value) || 'hangmee';
  const el = document.getElementById('su-avatar-preview');
  if (el) el.innerHTML = avatarSvg(handle, signupAvatarSeed);
}
refreshSignupAvatar();

window.shuffleSignupAvatar = () => {
  signupAvatarSeed = (signupAvatarSeed + 1 + Math.floor(Math.random() * 97)) % 10000;
  refreshSignupAvatar();
};

window.pickVibe = (groupSel, el) => {
  document.querySelectorAll(`${groupSel} .chip`).forEach(c => c.classList.remove('selected'));
  el.classList.add('selected');
};
const getPickedVibe = (groupSel) => document.querySelector(`${groupSel} .chip.selected`)?.textContent || '#LateNight';

window.switchAuthTab = (tab) => {
  document.getElementById('tab-signup').classList.toggle('active', tab === 'signup');
  document.getElementById('tab-login').classList.toggle('active', tab === 'login');
  document.getElementById('form-signup').style.display = tab === 'signup' ? 'block' : 'none';
  document.getElementById('form-login').style.display = tab === 'login' ? 'block' : 'none';
  document.getElementById('li-err').textContent = '';
};

window.onHandleInput = () => {
  const inp = document.getElementById('su-handle');
  const cleaned = cleanHandle(inp.value);
  if (inp.value !== cleaned) inp.value = cleaned;
  refreshSignupAvatar();
  const st = document.getElementById('su-status');
  clearTimeout(handleCheckTimer);
  if (cleaned.length < 3) { st.className = 'handle-status'; st.textContent = '3-18 chars (a-z, 0-9, _, .)'; return; }
  if (LEGACY_UID.test(cleaned)) { st.className = 'handle-status err'; st.textContent = 'Invalid format'; return; }
  st.className = 'handle-status'; st.textContent = `Checking !${cleaned}...`;
  handleCheckTimer = setTimeout(async () => {
    try {
      const snap = await getDoc(doc(db, 'users', cleaned));
      if (cleanHandle(inp.value) !== cleaned) return;
      if (snap.exists()) { st.className = 'handle-status err'; st.textContent = `!${cleaned} taken — Login or pick another`; }
      else { st.className = 'handle-status ok'; st.textContent = `!${cleaned} available`; }
    } catch (e) { st.className = 'handle-status err'; st.textContent = 'Network error'; }
  }, 300);
};

window.submitSignup = async () => {
  const handle = cleanHandle(document.getElementById('su-handle').value);
  const pass = document.getElementById('su-pass').value;
  const name = document.getElementById('su-name').value.trim() || handle;
  const city = document.getElementById('su-city').value.trim() || 'India';
  const insta = document.getElementById('su-insta').value.trim().replace(/^@/, '');
  const vibe = normalizeVibe(getPickedVibe('#su-vibes'));

  if (handle.length < 3 || LEGACY_UID.test(handle)) return showToast('Valid !handle daal (min 3 chars)');
  if (pass.length < 4) return showToast('Passcode min 4 chars rakho');

  const btn = document.getElementById('su-btn');
  btn.disabled = true; btn.textContent = 'Creating...';
  try {
    const ref = doc(db, 'users', handle);
    if ((await getDoc(ref)).exists()) return showToast(`!${handle} already taken`);
    const passHash = await hashPass(pass, handle);
    const userDoc = {
      v: 2, id: handle, handle, name, city, insta, vibe, bio: '',
      avatarSeed: signupAvatarSeed, passHash, likes: [], replays: {}, blocked: [], createdAt: Date.now()
    };
    await setDoc(ref, userDoc);
    enterAppSession(userDoc, true);
    showToast(`Signed in as !${handle}`);
  } catch (e) { showToast('Signup fail hua — Firestore check kar'); }
  finally { btn.disabled = false; btn.textContent = 'Continue →'; }
};

window.submitLogin = async () => {
  const handle = cleanHandle(document.getElementById('li-handle').value);
  const pass = document.getElementById('li-pass').value;
  const err = document.getElementById('li-err');
  err.textContent = '';
  if (handle.length < 3 || !pass) { err.textContent = 'Handle aur passcode dono daal'; return; }
  const btn = document.getElementById('li-btn');
  btn.disabled = true; btn.textContent = 'Logging in...';
  try {
    const snap = await getDoc(doc(db, 'users', handle));
    if (!snap.exists()) { err.textContent = `!${handle} nahi mila`; return; }
    const data = snap.data();
    if (data.passHash !== await hashPass(pass, handle)) { err.textContent = 'Galat passcode'; return; }
    enterAppSession(data, true);
    showToast(`Back as !${handle}`);
  } catch (e) { err.textContent = 'Login failed'; }
  finally { btn.disabled = false; btn.textContent = 'Login →'; }
};

function renderTopProfileAvatar() {
  const pBtn = document.getElementById('top-profile-btn');
  if (!me) { pBtn.style.display = 'none'; return; }
  pBtn.innerHTML = avatarSvg(me.handle, me.avatarSeed || 0);
  pBtn.style.display = 'flex';
}

function enterAppSession(userObj, unlockSound = false) {
  updateStreak();
  me = {
    id: userObj.handle, handle: userObj.handle, name: userObj.name || userObj.handle,
    city: userObj.city || 'India', insta: userObj.insta || '',
    vibe: normalizeVibe(userObj.vibe), bio: userObj.bio || '',
    avatarSeed: Number(userObj.avatarSeed || 0)
  };
  localStorage.setItem('hangmee_v2_me', JSON.stringify(me));
  likes = new Set(userObj.likes || safeJson(`hangmee_likes_${me.handle}`, []));
  replays = userObj.replays || safeJson(`hangmee_replays_${me.handle}`, {});
  if (Array.isArray(userObj.blocked)) {
    blockedUsers = new Set([...blockedUsers, ...userObj.blocked]);
    localStorage.setItem('hangmee_blocked', JSON.stringify([...blockedUsers]));
  }

  renderTopProfileAvatar();
  document.getElementById('auth-modal').classList.remove('open');
  if (unlockSound) { isMuted = false; audio.muted = false; updateTopToggles(); }
  startSession();

  getDoc(doc(db, 'users', me.handle)).then(snap => {
    if (!snap.exists() || !me) return;
    const d = snap.data();
    me = {
      ...me, name: d.name || me.name, city: d.city || me.city, insta: d.insta ?? me.insta,
      bio: d.bio ?? me.bio, vibe: normalizeVibe(d.vibe || me.vibe),
      avatarSeed: Number(d.avatarSeed ?? me.avatarSeed ?? 0)
    };
    localStorage.setItem('hangmee_v2_me', JSON.stringify(me));
    renderTopProfileAvatar();
    updateRoast();
  }).catch(() => {});
}

function getProfileFormState() {
  return {
    name: document.getElementById('ep-name').value.trim(),
    bio: document.getElementById('ep-bio').value.trim(),
    city: document.getElementById('ep-city').value.trim(),
    insta: document.getElementById('ep-insta').value.trim().replace(/^@/, ''),
    vibe: getPickedVibe('#ep-vibes'),
    avatarSeed: editAvatarSeed,
    pass: document.getElementById('ep-pass').value
  };
}

window.openProfileSheet = () => {
  if (!me) return;
  closeAllSheets(false);
  populateProfileForm();
  const modal = document.getElementById('profile-sheet');
  modal.classList.add('open');
  const inner = modal.querySelector('.sheet');
  if (inner) inner.scrollTop = 0;
};

function populateProfileForm() {
  const normVibe = normalizeVibe(me.vibe);
  editAvatarSeed = Number(me.avatarSeed || 0);
  document.getElementById('ep-avatar-preview').innerHTML = avatarSvg(me.handle, editAvatarSeed);
  document.getElementById('prof-handle-title').textContent = `!${me.handle}`;
  document.getElementById('prof-stats-sub').textContent = `Day ${streakCount} streak · ${normVibe}`;
  document.getElementById('logout-handle').textContent = me.handle;
  document.getElementById('ep-name').value = me.name || '';
  document.getElementById('ep-bio').value = me.bio || '';
  document.getElementById('ep-city').value = me.city || '';
  document.getElementById('ep-insta').value = me.insta || '';
  document.getElementById('ep-pass').value = '';
  document.querySelectorAll('#ep-vibes .chip').forEach(c => c.classList.toggle('selected', c.textContent === normVibe));
  profileBaseline = JSON.stringify(getProfileFormState());
  document.getElementById('unsaved-bar').classList.remove('show');
}

window.shuffleEditAvatar = () => {
  if (!me) return;
  editAvatarSeed = (editAvatarSeed + 1 + Math.floor(Math.random() * 97)) % 10000;
  document.getElementById('ep-avatar-preview').innerHTML = avatarSvg(me.handle, editAvatarSeed);
  checkDirty();
};

function isProfileDirty() {
  if (!me || !profileBaseline) return false;
  return JSON.stringify(getProfileFormState()) !== profileBaseline;
}

window.checkDirty = () => document.getElementById('unsaved-bar').classList.toggle('show', isProfileDirty());
window.discardProfileEdits = () => { populateProfileForm(); showToast('Discarded'); };
window.discardAndCloseProfile = () => {
  populateProfileForm();
  document.getElementById('profile-sheet').classList.remove('open');
};
window.tryCloseProfile = () => {
  if (isProfileDirty()) {
    document.getElementById('unsaved-bar').classList.add('show');
    showToast('Unsaved changes — Save ya Discard kar');
    return;
  }
  document.getElementById('profile-sheet').classList.remove('open');
};
window.bgCloseProfile = (e) => { if (e.target.id === 'profile-sheet') tryCloseProfile(); };

window.saveProfileEdits = async () => {
  if (!me) return;
  const st = getProfileFormState();
  const name = st.name || me.handle;
  const city = st.city || 'India';
  if (st.pass && st.pass.length < 4) return showToast('Passcode min 4 chars rakho');

  const btn = document.getElementById('ep-save-btn');
  btn.disabled = true; btn.textContent = 'Saving...';
  try {
    const updates = {
      name, bio: st.bio, city, insta: st.insta, vibe: st.vibe,
      avatarSeed: st.avatarSeed, updatedAt: Date.now()
    };
    if (st.pass) updates.passHash = await hashPass(st.pass, me.handle);
    await updateDoc(doc(db, 'users', me.handle), updates);
    me = { ...me, name, bio: st.bio, city, insta: st.insta, vibe: st.vibe, avatarSeed: st.avatarSeed };
    localStorage.setItem('hangmee_v2_me', JSON.stringify(me));
    renderTopProfileAvatar();
    document.getElementById('ep-pass').value = '';
    profileBaseline = JSON.stringify(getProfileFormState());
    document.getElementById('unsaved-bar').classList.remove('show');
    document.getElementById('profile-sheet').classList.remove('open');
    updatePresence(tracks[currentIdx]);
    updateRoast();
    showToast('Profile saved');
  } catch (e) { showToast('Save fail hua'); }
  finally { btn.disabled = false; btn.textContent = 'Save'; }
};

window.logoutUser = () => {
  clearPresence();
  if (presenceInterval) { clearInterval(presenceInterval); presenceInterval = null; }
  unsubs.forEach(u => { try { u(); } catch (e) {} }); unsubs = [];
  if (chatUnsub) { chatUnsub(); chatUnsub = null; }
  if (commentsUnsub) { commentsUnsub(); commentsUnsub = null; }
  audio.pause(); audio.src = '';
  document.body.classList.remove('is-playing');
  dismissMatchPrompt();
  document.getElementById('new-drop-pill').classList.remove('show');
  me = null; likes.clear(); replays = {}; matches = []; liveStrangers = [];
  localStorage.removeItem('hangmee_v2_me');
  renderTopProfileAvatar();
  document.getElementById('match-badge').classList.remove('show');
  document.querySelectorAll('.sheet-bg').forEach(s => s.classList.remove('open'));
  document.getElementById('li-handle').value = ''; document.getElementById('li-pass').value = '';
  switchAuthTab('login');
  document.getElementById('auth-modal').classList.add('open');
  showToast('Logged out');
};

function clearPresence() {
  if (me?.handle) deleteDoc(doc(db, 'presence', me.handle)).catch(() => {});
}
document.addEventListener('visibilitychange', () => {
  if (!me) return;
  if (document.hidden) clearPresence();
  else if (tracks[currentIdx]) updatePresence(tracks[currentIdx]);
});
window.addEventListener('pagehide', clearPresence);

// ================= FRESHNESS-FIRST INFINITE JAMS ENGINE =================
function resetQueryDeck(mood) {
  currentMood = mood;
  queryDeck = shuffle(getDynamicQueries(mood));
  queryPtr = 0;
}

async function startSession() {
  resetQueryDeck('trending');
  updateRoast();
  setupObserver();
  await loadInitialFeed();
  listenFirestore();
  if (presenceInterval) clearInterval(presenceInterval);
  presenceInterval = setInterval(() => {
    if (!document.hidden && tracks[currentIdx]) updatePresence(tracks[currentIdx]);
  }, 120000);
}

function setupObserver() {
  const feed = document.getElementById('feed');
  if (observer) observer.disconnect();
  observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      const slide = entry.target;
      const idx = Number(slide.dataset.idx);
      slide.classList.toggle('in-view', entry.isIntersecting);
      if (entry.isIntersecting && idx !== currentIdx) activateSlide(idx);
    });
  }, { root: feed, threshold: 0.62 });
}

// Always use reliable Apple CDN 600x600 size (500x500 can 404 on some tracks!)
function mapSearchTrack(t, source = 'viral', tag = '') {
  const rawArt = t.artworkUrl100 || '';
  const age = daysSince(t.releaseDate);
  return {
    id: String(t.trackId), title: t.trackName, artist: t.artistName,
    art: rawArt.replace('100x100bb', '600x600bb').replace('100x100', '600x600'),
    artSmall: rawArt, preview: t.previewUrl, trackViewUrl: t.trackViewUrl || '',
    releaseDate: t.releaseDate || '', ageDays: age, droppedBy: source,
    tag: tag || (age <= 150 ? 'NEW' : ''), likesCount: 0, replaysCount: 0
  };
}

function parseRssEntries(entries, source) {
  const out = [];
  for (const e of (entries || [])) {
    const id = e?.id?.attributes?.['im:id'];
    const title = e?.['im:name']?.label;
    const artist = e?.['im:artist']?.label;
    const links = Array.isArray(e?.link) ? e.link : (e?.link ? [e.link] : []);
    const audioLink = links.find(l => l?.attributes?.type?.includes('audio') || l?.attributes?.rel === 'enclosure');
    const pageLink = links.find(l => l?.attributes?.rel === 'alternate');
    const preview = audioLink?.attributes?.href;
    const imgs = Array.isArray(e?.['im:image']) ? e['im:image'] : [];
    const rawImg = imgs[imgs.length - 1]?.label || '';
    const rel = e?.['im:releaseDate']?.label || '';
    if (!id || !title || !artist || !preview) continue;
    if (JUNK_WORDS.test(`${title} ${artist}`)) continue;

    const age = daysSince(rel);
    out.push({
      id: String(id), title, artist,
      art: rawImg.replace(/\d+x\d+bb/, '600x600bb'),
      artSmall: rawImg, preview, trackViewUrl: pageLink?.attributes?.href || '',
      releaseDate: rel, ageDays: age, droppedBy: source,
      tag: age <= 150 ? 'NEW' : '', likesCount: 0, replaysCount: 0
    });
  }
  return out;
}

function prioritizeFresh(list) {
  const recentSet = new Set(recentHistory);
  const b1 = [], b2 = [], b3 = [], heard = [];
  for (const s of list) {
    const k = songKey(s.title, s.artist);
    if (recentSet.has(k)) { heard.push(s); continue; }
    const age = s.ageDays ?? daysSince(s.releaseDate);
    if (age <= 270) b1.push(s);
    else if (age <= 730) b2.push(s);
    else b3.push(s);
  }
  return diversifyTracks([...shuffle(b1), ...shuffle(b2), ...shuffle(b3), ...shuffle(heard)], 2);
}

async function fetchLiveCharts(country = 'in', count = 50, source = 'charts') {
  const data = await fetchJson(`https://itunes.apple.com/${country}/rss/topsongs/limit=${count}/json`);
  return prioritizeFresh(parseRssEntries(data?.feed?.entry, source));
}

async function fetchFreshSearchBatch(moodRef, queryCount = 3) {
  const country = moodRef === 'global' ? 'US' : 'IN';
  const picked = [];
  for (let i = 0; i < queryCount; i++) {
    if (queryPtr >= queryDeck.length) { queryDeck = shuffle(getDynamicQueries(moodRef)); queryPtr = 0; }
    picked.push(queryDeck[queryPtr++]);
  }
  const res = await Promise.all(
    picked.map(async q => {
      const d = await fetchJson(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&country=${country}&media=music&entity=song&limit=10`);
      return (d?.results || []).filter(r => r.previewUrl && r.trackName && !JUNK_WORDS.test(`${r.trackName} ${r.artistName}`));
    })
  );
  return prioritizeFresh(res.flat().map(t => mapSearchTrack(t, moodRef === 'global' ? 'global' : 'viral')));
}

function readCache(mood) {
  const raw = safeJson(`hangmee_v5_cache_${mood}`, null);
  if (!raw || (Date.now() - raw.ts) > CACHE_TTL_MS) return [];
  return raw.items || [];
}
function writeCache(mood, items) {
  try {
    if (!items.length) return;
    localStorage.setItem(`hangmee_v5_cache_${mood}`, JSON.stringify({ ts: Date.now(), items: items.slice(0, 24) }));
  } catch (e) {}
}

function renderSkeleton() {
  return `<section class="slide in-view"><div class="skeleton-card"><div class="sk-line w60"></div><div class="sk-line w40"></div></div></section>`;
}
window.retryLoad = () => loadInitialFeed();

function resetFeedScrollTop() {
  const feed = document.getElementById('feed');
  feed.scrollTop = 0;
  requestAnimationFrame(() => { feed.scrollTop = 0; });
}

async function loadInitialFeed() {
  const mySeq = ++loadSeq;
  const moodAtStart = currentMood;
  const feed = document.getElementById('feed');
  tracks = []; seenTrackIds.clear(); seenSongKeys.clear(); currentIdx = -1;
  dismissMatchPrompt();
  resetFeedScrollTop();

  const sharedId = new URLSearchParams(location.search).get('track');
  let hasContent = false;

  if (!sharedId && moodAtStart !== 'drops') {
    const cached = readCache(moodAtStart);
    if (cached.length) {
      feed.innerHTML = '';
      appendTracks(prioritizeFresh(cached).slice(0, 8));
      resetFeedScrollTop();
      activateSlide(0);
      hasContent = true;
    }
  }
  if (!hasContent) feed.innerHTML = renderSkeleton();

  if (sharedId) {
    const d = await fetchJson(`https://itunes.apple.com/lookup?id=${encodeURIComponent(sharedId)}&country=IN`);
    if (mySeq !== loadSeq) return;
    if (d?.results?.[0]?.previewUrl) {
      feed.innerHTML = '';
      appendTracks([mapSearchTrack(d.results[0], 'shared', 'SHARED')]);
      resetFeedScrollTop();
      activateSlide(0);
      hasContent = true;
    }
  }

  if (moodAtStart === 'drops') {
    document.getElementById('new-drop-pill').classList.remove('show');
    try {
      const snap = await getDocs(query(collection(db, 'tracks'), orderBy('createdAt', 'desc'), limit(25)));
      if (mySeq !== loadSeq) return;
      const drops = snap.docs.map(d => {
        const x = d.data();
        const art = (x.art || '').replace('500x500', '600x600');
        return { ...x, art, docId: d.id, tag: 'DROP' };
      }).filter(x => x.preview && x.id);
      feed.innerHTML = '';
      if (!drops.length) {
        feed.innerHTML = `<section class="slide in-view"><div class="skeleton-card" style="justify-content:center; align-items:center; text-align:center; color:var(--muted); font-size:13px;">Abhi koi drop nahi hai. Neeche Drop se add kar.</div></section>`;
        return;
      }
      appendTracks(drops);
      resetFeedScrollTop();
      activateSlide(0);
    } catch (e) {
      feed.innerHTML = `<section class="slide in-view"><div class="skeleton-card" style="justify-content:center; align-items:center; gap:12px;"><span class="sub-muted">Drops load nahi hue.</span><button class="glass-pill solid" style="padding:8px 16px;" onclick="retryLoad()">Retry</button></div></section>`;
    }
    return;
  }

  let liveList = [];
  if (moodAtStart === 'trending') {
    const [inCharts, freshYr] = await Promise.all([fetchLiveCharts('in', 50, 'viral'), fetchFreshSearchBatch('trending', 3)]);
    liveList = prioritizeFresh([...inCharts, ...freshYr]);
  } else if (moodAtStart === 'global') {
    const [us, gb] = await Promise.all([fetchLiveCharts('us', 40, 'global'), fetchLiveCharts('gb', 20, 'global')]);
    liveList = prioritizeFresh([...us, ...gb]);
  } else {
    liveList = await fetchFreshSearchBatch(moodAtStart, 3);
  }

  if (mySeq !== loadSeq) return;
  if (liveList.length) {
    writeCache(moodAtStart, liveList);
    if (!hasContent) feed.innerHTML = '';
    appendTracks(liveList.slice(0, 18));
    if (currentIdx === -1 && tracks.length) {
      resetFeedScrollTop();
      activateSlide(0);
    }
  } else if (!hasContent) {
    feed.innerHTML = `<section class="slide in-view"><div class="skeleton-card" style="justify-content:center; align-items:center; gap:12px;"><span class="sub-muted">Network slow hai — retry kar.</span><button class="glass-pill solid" style="padding:8px 16px;" onclick="retryLoad()">Retry</button></div></section>`;
  }
}

async function loadMoreTracks() {
  if (isLoadingMore || currentMood === 'drops') return;
  isLoadingMore = true;
  const mySeq = loadSeq;
  const moodAtStart = currentMood;
  try {
    let batch = [];
    if (moodAtStart === 'trending' && tracks.length < 70) {
      const [ae, dyn] = await Promise.all([fetchLiveCharts('ae', 25, 'viral'), fetchFreshSearchBatch('trending', 3)]);
      batch = prioritizeFresh([...dyn, ...ae]);
    } else if (moodAtStart === 'global' && tracks.length < 70) {
      const [au, dyn] = await Promise.all([fetchLiveCharts('au', 25, 'global'), fetchFreshSearchBatch('global', 3)]);
      batch = prioritizeFresh([...dyn, ...au]);
    } else {
      batch = await fetchFreshSearchBatch(moodAtStart, 3);
    }

    if (mySeq !== loadSeq) return;
    const added = appendTracks(batch);
    if (added === 0 && tracks.length - currentIdx <= 2) {
      seenSongKeys.clear(); seenTrackIds.clear();
      appendTracks(batch);
    }
  } finally { isLoadingMore = false; }
}

function appendTracks(newItems) {
  const feed = document.getElementById('feed');
  const frag = document.createDocumentFragment();
  const addedSlides = [];

  for (const t of newItems) {
    if (!t?.id || !t?.preview) continue;
    const k = songKey(t.title, t.artist);
    if (seenTrackIds.has(t.id) || seenSongKeys.has(k)) continue;
    seenTrackIds.add(t.id); seenSongKeys.add(k);

    const idx = tracks.length;
    tracks.push(t);
    const sec = document.createElement('section');
    sec.className = 'slide' + (idx === 0 ? ' in-view' : '');
    sec.dataset.idx = String(idx);

    const isLiked = likes.has(t.id);
    const likeCnt = Math.max(t.likesCount || 0, isLiked ? 1 : 0);
    const repCnt = Math.max(t.replaysCount || 0, replays[t.id] || 0);
    const isRealDrop = t.droppedBy && !['viral', 'global', 'charts', 'shared', 'hangmee'].includes(t.droppedBy);
    const monogram = (t.title || 'H').slice(0, 1).toUpperCase();
    const coverUrl = (t.art || t.artSmall || '').replace('500x500', '600x600');

    sec.innerHTML = `
      <div class="reel-card" onclick="handleCardTap(event, ${idx})">
        <div class="cover-wrap">
          <div class="cover-fallback">${esc(monogram)}</div>
          <img class="cover" src="${esc(coverUrl)}" data-fallback="${esc(t.artSmall || '')}" alt="${esc(t.title)}" referrerpolicy="no-referrer" decoding="async" loading="${idx < 3 ? 'eager' : 'lazy'}" onerror="onCoverErr(this)" />
        </div>

        <div class="big-heart" id="bheart-${idx}">♥</div>
        <div class="tap-flash" id="flash-${idx}"></div>

        ${t.tag ? `<div class="card-top"><span class="tag-pill">${esc(t.tag)}</span></div>` : ''}

        <div class="card-meta">
          <div class="meta-text">
            <div class="title-row">
              <div class="track-title">${esc(t.title)}</div>
              <div class="eq"><i></i><i></i><i></i></div>
            </div>
            <div class="track-artist">${esc(t.artist)}</div>

            <div class="meta-foot">
              ${isRealDrop ? `<span class="dropped-pill">!${esc(cleanHandle(t.droppedBy))}</span>` : ''}
              <button class="full-btn" onclick="openFullSong(event, ${idx})">Full song ↗</button>
            </div>
            <div class="note-teaser" id="teaser-${idx}" onclick="openComments(event, ${idx})" style="display:none;"></div>
          </div>

          <div class="card-actions">
            <div class="act-wrap">
              <button class="rail-btn ${isLiked ? 'liked' : ''}" id="like-btn-${idx}" onclick="likeTrack(event, ${idx})">${heartSvg}</button>
              <div class="rail-count" id="like-cnt-${idx}">${likeCnt > 0 ? likeCnt : ''}</div>
            </div>
            <div class="act-wrap">
              <button class="rail-btn" onclick="openComments(event, ${idx})">${commentSvg}</button>
              <div class="rail-count" id="note-cnt-${idx}"></div>
            </div>
            <div class="act-wrap">
              <button class="rail-btn" id="rep-btn-${idx}" onclick="replayTrack(event, ${idx})">${repeatSvg}</button>
              <div class="rail-count" id="rep-cnt-${idx}">${repCnt > 0 ? repCnt : ''}</div>
            </div>
            <div class="act-wrap">
              <button class="rail-btn" onclick="shareTrack(event, ${idx})">${sendSvg}</button>
            </div>
          </div>
        </div>

        <div class="scrubber" onclick="seekAudio(event)">
          <div class="scrubber-bg"><div class="card-progress" id="prog-${idx}"></div></div>
        </div>
      </div>
    `;
    frag.appendChild(sec);
    addedSlides.push(sec);
  }

  feed.appendChild(frag);
  addedSlides.forEach(s => observer.observe(s));
  return addedSlides.length;
}

window.selectMood = async (mood, btn) => {
  if (mood === currentMood) { resetFeedScrollTop(); return; }
  if (tapTimer) { clearTimeout(tapTimer); tapTimer = null; }
  document.querySelectorAll('.mood-pill').forEach(p => p.classList.remove('active'));
  btn.classList.add('active');
  btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  resetQueryDeck(mood);
  await loadInitialFeed();
  resetFeedScrollTop();
};

function activateSlide(idx) {
  const t = tracks[idx];
  if (!t) return;
  if (tapTimer) { clearTimeout(tapTimer); tapTimer = null; }
  const myToken = ++playToken;
  currentIdx = idx;
  playedTrackIds.add(t.id);
  dismissMatchPrompt();

  const bgUrl = (t.artSmall || t.art || '').replace(/"/g, '');
  document.getElementById('ambient-bg').style.backgroundImage = bgUrl ? `url("${bgUrl}")` : 'none';
  document.querySelectorAll('.slide.playing').forEach(s => s.classList.remove('playing'));

  const k = songKey(t.title, t.artist);
  recentHistory = [k, ...recentHistory.filter(x => x !== k)].slice(0, 60);
  localStorage.setItem('hangmee_recent', JSON.stringify(recentHistory));

  if (audio.src !== t.preview) audio.src = t.preview;
  audio.muted = isMuted;
  if (!isMuted) {
    audio.play().then(() => {
      if (myToken !== playToken || currentIdx !== idx) return;
      document.querySelector(`.slide[data-idx="${idx}"]`)?.classList.add('playing');
    }).catch(() => {
      if (myToken !== playToken) return;
      isMuted = true; updateTopToggles(); document.body.classList.remove('is-playing');
    });
  }

  hydrateTrackMeta(t, idx, loadSeq);
  updatePresence(t);
  if (idx >= tracks.length - 4) loadMoreTracks();
}

async function hydrateTrackMeta(t, idx, seqAtCall) {
  try {
    const statSnap = await getDoc(doc(db, 'jams_stats', t.id));
    if (seqAtCall !== loadSeq || tracks[idx]?.id !== t.id) return;
    if (statSnap.exists()) {
      const s = statSnap.data();
      const lEl = document.getElementById(`like-cnt-${idx}`);
      const rEl = document.getElementById(`rep-cnt-${idx}`);
      const lVal = Math.max(0, s.likes || 0, likes.has(t.id) ? 1 : 0);
      const rVal = Math.max(0, s.replays || 0, replays[t.id] || 0);
      if (lEl) lEl.textContent = lVal > 0 ? lVal : '';
      if (rEl) rEl.textContent = rVal > 0 ? rVal : '';
    }
  } catch (e) {}

  try {
    const nSnap = await getDocs(query(collection(db, 'tracks_notes', t.id, 'notes'), orderBy('at', 'desc'), limit(5)));
    if (seqAtCall !== loadSeq || tracks[idx]?.id !== t.id) return;
    const valid = nSnap.docs.map(d => d.data()).filter(n => !blockedUsers.has(n.handle));
    const nCnt = document.getElementById(`note-cnt-${idx}`);
    const teaser = document.getElementById(`teaser-${idx}`);
    if (valid.length) {
      if (nCnt) nCnt.textContent = valid.length;
      if (teaser) {
        const latest = valid[0];
        teaser.textContent = `!${latest.handle || 'user'}: "${latest.text}"`;
        teaser.style.display = 'block';
      }
    }
  } catch (e) {}
}

// ================= FULL SONG SHEET =================
window.openFullSong = (e, idx) => {
  e.stopPropagation();
  const t = tracks[idx];
  if (!t) return;
  activeFullSong = t;

  audio.pause();
  document.querySelector(`.slide[data-idx="${currentIdx}"]`)?.classList.remove('playing');

  const q = encodeURIComponent(`${t.title} ${t.artist}`);
  const artEl = document.getElementById('fs-art');
  artEl.style.display = 'block';
  artEl.dataset.tried = '';
  artEl.dataset.fallback = t.artSmall || '';
  artEl.onerror = () => onCoverErr(artEl);
  artEl.src = (t.art || t.artSmall || '').replace('500x500', '600x600');

  document.getElementById('fs-title').textContent = t.title;
  document.getElementById('fs-artist').textContent = t.artist;
  document.getElementById('fs-ytm').href = `https://music.youtube.com/search?q=${q}`;
  document.getElementById('fs-spotify').href = `https://open.spotify.com/search/${q}`;
  document.getElementById('fs-yt').href = `https://www.youtube.com/results?search_query=${q}`;
  document.getElementById('fs-apple').href = t.trackViewUrl || `https://music.apple.com/in/search?term=${q}`;

  closeAllSheets(false);
  const sheet = document.getElementById('full-song-sheet');
  sheet.classList.add('open');
  const inner = sheet.querySelector('.sheet');
  if (inner) inner.scrollTop = 0;
};

window.copyCurrentFullSongLink = () => {
  if (!activeFullSong) return;
  const url = `https://hangmee.vercel.app/?track=${encodeURIComponent(activeFullSong.id)}`;
  navigator.clipboard.writeText(url).then(() => showToast('Link copied'));
};

// ================= PRESENCE & FIRESTORE LISTENERS =================
function updatePresence(t) {
  if (!me || !t) return;
  setDoc(doc(db, 'presence', me.handle), {
    v: 2, userId: me.handle, handle: me.handle, name: me.name, city: me.city,
    vibe: me.vibe, insta: me.insta || '', bio: me.bio || '',
    avatarSeed: me.avatarSeed || 0,
    trackId: t.id, trackTitle: t.title, trackArtist: t.artist,
    updatedAt: Date.now()
  }, { merge: true }).catch(() => {});
}

function getUnreadCount() {
  return matches.filter(m =>
    m.lastMsgAt && m.lastSender && m.lastSender !== me?.handle && m.lastMsgAt > (lastReadMap[m.roomId] || 0)
  ).length;
}

function updateRadarBadge() {
  const unread = getUnreadCount();
  const b = document.getElementById('match-badge');
  b.textContent = unread > 0 ? unread : '';
  b.classList.toggle('show', unread > 0);
}

function listenFirestore() {
  unsubs.forEach(u => { try { u(); } catch (e) {} }); unsubs = [];

  let dropsReady = false;
  const knownDropIds = new Set();
  try {
    unsubs.push(onSnapshot(query(collection(db, 'tracks'), orderBy('createdAt', 'desc'), limit(10)), (snap) => {
      if (!dropsReady) {
        snap.docs.forEach(d => knownDropIds.add(d.id));
        dropsReady = true;
        return;
      }
      let hasNewFromOther = false;
      for (const ch of snap.docChanges()) {
        if (ch.type === 'added' && !knownDropIds.has(ch.doc.id)) {
          knownDropIds.add(ch.doc.id);
          const data = ch.doc.data();
          if (data?.droppedBy && data.droppedBy !== me?.handle) hasNewFromOther = true;
        }
      }
      if (hasNewFromOther && currentMood !== 'drops') {
        document.getElementById('new-drop-pill').classList.add('show');
      }
    }));
  } catch (e) {}

  // Deduplicate matches per user so Radar only shows ONE clean thread per person!
  try {
    unsubs.push(onSnapshot(query(collection(db, 'matches'), where('users', 'array-contains', me.handle)), (snap) => {
      const raw = snap.docs.map(d => ({ id: d.id, ...d.data() }))
        .filter(m => {
          const otherId = (m.users || []).find(u => u !== me.handle);
          return otherId && !LEGACY_UID.test(otherId) && otherId !== me.handle && !blockedUsers.has(otherId);
        })
        .sort((a, b) => (b.lastMsgAt || b.updatedAt || 0) - (a.lastMsgAt || a.updatedAt || 0));

      const byUser = new Map();
      for (const m of raw) {
        const otherId = m.users.find(u => u !== me.handle);
        if (!byUser.has(otherId)) byUser.set(otherId, m);
      }
      matches = [...byUser.values()];
      updateRadarBadge();
      if (document.getElementById('radar-sheet').classList.contains('open')) renderRadar();
    }));
  } catch (e) {}

  try {
    unsubs.push(onSnapshot(query(collection(db, 'presence'), limit(30)), (snap) => {
      const cutoff = Date.now() - PRESENCE_TTL_MS;
      liveStrangers = snap.docs.map(d => d.data())
        .filter(u => u.v === 2 && u.handle && !LEGACY_UID.test(u.handle) && u.handle !== me.handle && !blockedUsers.has(u.handle) && (u.updatedAt || 0) > cutoff)
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      if (document.getElementById('radar-sheet').classList.contains('open')) renderRadar();
    }));
  } catch (e) {}
}

window.jumpToTopDrop = () => {
  document.getElementById('new-drop-pill').classList.remove('show');
  const dropPill = [...document.querySelectorAll('.mood-pill')].find(b => b.textContent.trim() === 'Drops');
  if (dropPill) selectMood('drops', dropPill);
};

// ================= TAP, DOUBLE-TAP, PLAYBACK =================
function flashCenterIcon(idx, playing) {
  const el = document.getElementById(`flash-${idx}`);
  if (!el) return;
  el.innerHTML = playing ? playSvg : pauseSvg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 360);
}

function popBigHeart(idx) {
  const h = document.getElementById(`bheart-${idx}`);
  if (!h) return;
  h.classList.remove('pop'); void h.offsetWidth; h.classList.add('pop');
}

// Clean 300ms double-tap detection (never toggles pause on double-tap!)
window.handleCardTap = (e, idx) => {
  if (tapTimer) {
    clearTimeout(tapTimer);
    tapTimer = null;
    popBigHeart(idx);
    const t = tracks[idx];
    if (t && !likes.has(t.id)) likeTrack(e, idx, true);
  } else {
    tapTimer = setTimeout(() => {
      tapTimer = null;
      togglePlay(idx);
    }, 300);
  }
};

window.togglePlay = (idx = currentIdx) => {
  const slide = document.querySelector(`.slide[data-idx="${idx}"]`);
  if (isMuted) {
    isMuted = false; audio.muted = false; updateTopToggles();
    audio.play().then(() => { slide?.classList.add('playing'); flashCenterIcon(idx, true); }).catch(() => {});
    return;
  }
  if (audio.paused) {
    audio.play().then(() => { slide?.classList.add('playing'); flashCenterIcon(idx, true); }).catch(() => {});
  } else {
    audio.pause(); slide?.classList.remove('playing'); flashCenterIcon(idx, false);
  }
};

window.toggleMute = () => {
  isMuted = !isMuted; audio.muted = isMuted; updateTopToggles();
  const slide = document.querySelector(`.slide[data-idx="${currentIdx}"]`);
  if (!isMuted) audio.play().then(() => slide?.classList.add('playing')).catch(() => {});
  else slide?.classList.remove('playing');
};

window.seekAudio = (e) => {
  e.stopPropagation();
  if (!audio.duration) return;
  const r = e.currentTarget.getBoundingClientRect();
  audio.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * audio.duration;
};

// ================= LIKE, REPLAY & OPT-IN MATCH PROMPT =================
function syncUserStatsToCloud() {
  if (!me) return;
  localStorage.setItem(`hangmee_likes_${me.handle}`, JSON.stringify([...likes]));
  localStorage.setItem(`hangmee_replays_${me.handle}`, JSON.stringify(replays));
  updateDoc(doc(db, 'users', me.handle), { likes: [...likes].slice(-120), replays }).catch(() => {});
}

window.likeTrack = async (e, idx, forceLike = false) => {
  if (e?.stopPropagation) e.stopPropagation();
  const t = tracks[idx];
  if (!t || !me) return;
  const btn = document.getElementById(`like-btn-${idx}`);
  const cntEl = document.getElementById(`like-cnt-${idx}`);
  const cur = Number(cntEl?.textContent || 0);

  if (likes.has(t.id) && !forceLike) {
    likes.delete(t.id); btn?.classList.remove('liked');
    const next = Math.max(0, cur - 1);
    if (cntEl) cntEl.textContent = next > 0 ? next : '';
    if (cur > 0) setDoc(doc(db, 'jams_stats', t.id), { likes: increment(-1) }, { merge: true }).catch(() => {});
  } else {
    likes.add(t.id); btn?.classList.add('liked');
    if (cntEl) cntEl.textContent = cur + 1;
    setDoc(doc(db, 'jams_stats', t.id), { likes: increment(1) }, { merge: true }).catch(() => {});
    await recordVibeAndPrompt(t, 'like');
  }
  syncUserStatsToCloud();
  updateRoast();
};

window.replayTrack = async (e, idx) => {
  e.stopPropagation();
  const t = tracks[idx];
  if (!t || !me) return;
  const btn = document.getElementById(`rep-btn-${idx}`);
  const cntEl = document.getElementById(`rep-cnt-${idx}`);
  const cur = Number(cntEl?.textContent || 0);
  if (btn) { btn.classList.remove('spin-once'); void btn.offsetWidth; btn.classList.add('spin-once'); }

  replays[t.id] = (replays[t.id] || 0) + 1;
  if (cntEl) cntEl.textContent = cur + 1;
  audio.currentTime = 0;
  if (!isMuted) audio.play().catch(() => {});

  setDoc(doc(db, 'jams_stats', t.id), { replays: increment(1) }, { merge: true }).catch(() => {});
  if (replays[t.id] >= 2) await recordVibeAndPrompt(t, 'replay');
  syncUserStatsToCloud();
  updateRoast();
};

async function recordVibeAndPrompt(t, type) {
  if (!me) return;
  try {
    await setDoc(doc(db, 'vibes', `${t.id}_${me.handle}`), {
      v: 2, trackId: t.id, trackTitle: t.title,
      userId: me.handle, handle: me.handle, userName: me.name,
      userCity: me.city, userInsta: me.insta || '', avatarSeed: me.avatarSeed || 0,
      type, at: Date.now()
    }, { merge: true });

    const snap = await getDocs(query(collection(db, 'vibes'), where('trackId', '==', t.id)));
    const others = snap.docs.map(d => d.data())
      .filter(v => v.v === 2 && v.handle && !LEGACY_UID.test(v.handle) && v.handle !== me.handle && !blockedUsers.has(v.handle))
      .filter(v => !matches.some(m => (m.users || []).includes(v.handle)))
      .sort((a, b) => (b.at || 0) - (a.at || 0));

    if (others.length) {
      const other = others[0];
      pendingMatchCandidate = { other, trackId: t.id, trackTitle: t.title };
      document.getElementById('mp-text').textContent = `!${other.handle} also vibed on this`;
      document.getElementById('match-prompt').classList.add('show');
      clearTimeout(matchPromptTimer);
      matchPromptTimer = setTimeout(dismissMatchPrompt, 6500);
    }
  } catch (e) {}
}

window.acceptMatchPrompt = () => {
  if (!pendingMatchCandidate) return;
  const { other, trackId, trackTitle } = pendingMatchCandidate;
  dismissMatchPrompt();
  createOrOpenMatch(other.handle, other.userName || other.handle, other.userCity, other.userInsta, other.avatarSeed || 0, trackId, trackTitle, true);
};

window.dismissMatchPrompt = () => {
  pendingMatchCandidate = null;
  clearTimeout(matchPromptTimer);
  document.getElementById('match-prompt')?.classList.remove('show');
};

// One clean persistent room per pair of users (no duplicate Radar threads!)
async function createOrOpenMatch(otherHandle, otherName, otherCity, otherInsta, otherSeed, trackId, trackTitle, openNow = false) {
  if (!otherHandle || otherHandle === me.handle || LEGACY_UID.test(otherHandle) || blockedUsers.has(otherHandle)) return;
  const existing = matches.find(m => (m.users || []).includes(otherHandle));
  const roomId = existing ? existing.roomId : [me.handle, otherHandle].sort().join('_');
  const score = 85 + ((me.handle.length + otherHandle.length + (trackTitle || '').length) % 14);
  const matchObj = {
    v: 2, users: [me.handle, otherHandle],
    handles: { [me.handle]: me.handle, [otherHandle]: otherHandle },
    names: { [me.handle]: me.name, [otherHandle]: otherName || otherHandle },
    cities: { [me.handle]: me.city, [otherHandle]: otherCity || 'India' },
    instas: { [me.handle]: me.insta || '', [otherHandle]: otherInsta || '' },
    avatarSeeds: { [me.handle]: me.avatarSeed || 0, [otherHandle]: Number(otherSeed || 0) },
    trackId, trackTitle, score, roomId, updatedAt: Date.now()
  };
  await setDoc(doc(db, 'matches', roomId), matchObj, { merge: true });
  if (openNow) openChatObj(matchObj);
}

// ================= VIBE NOTES, RADAR, BLIND CHAT =================
window.openComments = (e, idx) => {
  e.stopPropagation();
  const t = tracks[idx];
  if (!t) return;
  activeCommentTrack = { track: t, idx };
  closeAllSheets(false);
  document.getElementById('comments-title').textContent = `Notes · ${t.title}`;
  const sheet = document.getElementById('comments-sheet');
  sheet.classList.add('open');

  if (commentsUnsub) commentsUnsub();
  const box = document.getElementById('comments-list');
  box.innerHTML = '<div style="text-align:center; color:var(--muted); font-size:12px; margin:auto 0;">Loading...</div>';
  commentsUnsub = onSnapshot(query(collection(db, 'tracks_notes', t.id, 'notes'), orderBy('at', 'asc'), limit(40)), (snap) => {
    const list = snap.docs.map(d => d.data()).filter(n => !blockedUsers.has(n.handle));
    window._lastNotes = list;

    const nCnt = document.getElementById(`note-cnt-${idx}`);
    const teaser = document.getElementById(`teaser-${idx}`);
    if (tracks[idx]?.id === t.id) {
      if (nCnt) nCnt.textContent = list.length > 0 ? list.length : '';
      if (teaser && list.length) {
        const latest = list[list.length - 1];
        teaser.textContent = `!${latest.handle || 'user'}: "${latest.text}"`;
        teaser.style.display = 'block';
      }
    }

    box.innerHTML = list.length
      ? list.map((n, i) => {
          const nh = n.handle || cleanHandle(n.userName) || 'user';
          const isMe = (n.handle || n.userId) === me?.handle;
          return `
            <div class="row-card ${!isMe ? 'clickable' : ''}" onclick="${!isMe ? `connectFromNote(${i})` : ''}">
              <div style="display:flex; align-items:center; gap:10px; min-width:0; flex:1;">
                <div class="avatar sm">${avatarSvg(nh, n.avatarSeed || 0)}</div>
                <div class="minw0">
                  <div class="mono" style="font-size:11.5px; font-weight:700;">!${esc(nh)} <span style="font-family:inherit; font-weight:500; color:var(--muted);">· ${esc(n.userCity || 'India')}</span></div>
                  <div style="font-size:13px; color:rgba(255,255,255,0.92); margin-top:2px;">${esc(n.text)}</div>
                </div>
              </div>
              ${!isMe ? '<span style="font-size:10.5px; font-weight:700; padding:5px 9px; border-radius:999px; background:rgba(255,255,255,0.12); flex-shrink:0;">Chat</span>' : ''}
            </div>
          `;
        }).join('')
      : '<div style="text-align:center; color:var(--muted); font-size:12.5px; margin:auto 0;">No notes yet. Drop the first one.</div>';
    box.scrollTop = box.scrollHeight;
  });
};

window.connectFromNote = (i) => {
  const n = window._lastNotes?.[i];
  if (!n || !activeCommentTrack?.track || !me || !n.handle) return;
  const t = activeCommentTrack.track;
  createOrOpenMatch(n.handle, n.userName || n.handle, n.userCity, n.userInsta || '', n.avatarSeed || 0, t.id, t.title, true);
};

window.postComment = async () => {
  const inp = document.getElementById('comment-input');
  const text = inp.value.trim();
  if (!text || !activeCommentTrack?.track || !me) return;
  inp.value = '';
  try {
    await addDoc(collection(db, 'tracks_notes', activeCommentTrack.track.id, 'notes'), {
      v: 2, userId: me.handle, handle: me.handle, userName: me.name,
      userCity: me.city, userInsta: me.insta || '', avatarSeed: me.avatarSeed || 0,
      text, at: serverTimestamp()
    });
  } catch (e) { showToast('Post fail hua'); }
};

function renderRadar() {
  const strip = document.getElementById('live-strangers');
  strip.innerHTML = liveStrangers.length
    ? liveStrangers.map((u, idx) => `
        <div class="stranger-node" onclick="connectStranger(${idx})">
          <div class="note-bubble">${esc(u.trackTitle || 'Jamming')}</div>
          <div class="ring-avatar"><div class="ring-inner">${avatarSvg(u.handle, u.avatarSeed || 0)}</div></div>
          <div class="mono ellipsis" style="font-size:11px; font-weight:700; max-width:78px;">!${esc(u.handle)}</div>
        </div>
      `).join('')
    : '<div class="sub-muted" style="padding:4px 0;">Koi aur active nahi hai abhi.</div>';

  const box = document.getElementById('matches-list');
  box.innerHTML = matches.length
    ? matches.map((m, idx) => {
        const otherId = m.users.find(u => u !== me.handle);
        const otherHandle = m.handles?.[otherId] || otherId;
        const otherCity = m.cities?.[otherId] || 'India';
        const otherSeed = m.avatarSeeds?.[otherId] || 0;
        const isUnread = m.lastMsgAt && m.lastSender !== me.handle && m.lastMsgAt > (lastReadMap[m.roomId] || 0);
        const subLine = m.lastMsg ? m.lastMsg : `"${m.trackTitle}"`;
        const timeStr = m.lastMsgAt ? formatTime(m.lastMsgAt) : '';
        return `
          <div class="row-card clickable" onclick="openChat(${idx})">
            <div style="display:flex; align-items:center; gap:11px; min-width:0; flex:1;">
              <div class="avatar blurred">${avatarSvg(otherHandle, otherSeed)}</div>
              <div class="minw0">
                <div class="mono ellipsis" style="font-size:13px; font-weight:700;">!${esc(otherHandle)} <span style="font-family:inherit; font-weight:500; color:var(--muted);">· ${esc(otherCity)}</span></div>
                <div class="sub-muted ellipsis" style="margin-top:2px;">${esc(subLine)}</div>
              </div>
            </div>
            <div style="display:flex; flex-direction:column; align-items:flex-end; gap:5px; flex-shrink:0;">
              <span class="mono" style="font-size:10px; color:var(--muted);">${esc(timeStr || `${m.score || 90}%`)}</span>
              ${isUnread ? '<span class="unread-dot"></span>' : ''}
            </div>
          </div>
        `;
      }).join('')
    : '<div class="row-card sub-muted">Like/Replay karo ya active user pe tap karo chat start karne ke liye.</div>';
}

window.connectStranger = (idx) => {
  const u = liveStrangers[idx];
  if (!u || !me) return;
  createOrOpenMatch(u.handle, u.name || u.handle, u.city, u.insta || '', u.avatarSeed || 0, u.trackId || 'radar', u.trackTitle || 'Live Jam', true);
};

window.openChat = (idx) => { if (matches[idx]) openChatObj(matches[idx]); };

function markChatRead(roomId) {
  lastReadMap[roomId] = Date.now();
  localStorage.setItem('hangmee_lastread', JSON.stringify(lastReadMap));
  updateRadarBadge();
}

function openChatObj(m) {
  activeChat = m;
  const otherId = m.users.find(u => u !== me.handle);
  const otherHandle = m.handles?.[otherId] || otherId;
  const otherInsta = m.instas?.[otherId] || '';
  const otherSeed = m.avatarSeeds?.[otherId] || 0;

  markChatRead(m.roomId);
  closeAllSheets(false);
  setActiveNav('nav-radar');
  document.getElementById('chat-name').textContent = `!${otherHandle}`;
  document.getElementById('chat-avatar').innerHTML = avatarSvg(otherHandle, otherSeed);
  document.getElementById('chat-sub').textContent = `"${m.trackTitle}"`;
  document.getElementById('chat-sheet').classList.add('open');

  if (chatUnsub) chatUnsub();
  chatUnsub = onSnapshot(query(collection(db, 'matches', m.roomId, 'messages'), orderBy('at', 'asc')), (snap) => {
    const msgs = snap.docs.map(d => d.data());
    markChatRead(m.roomId);

    const revealed = msgs.length >= 10;
    document.getElementById('reveal-fill').style.width = `${Math.min(100, (msgs.length / 10) * 100)}%`;
    document.getElementById('chat-avatar').classList.toggle('blurred', !revealed);
    document.getElementById('chat-sub').textContent = revealed
      ? `Revealed · "${m.trackTitle}"`
      : `${msgs.length}/10 msgs to reveal · "${m.trackTitle}"`;

    const instaPill = document.getElementById('chat-insta-pill');
    if (revealed && otherInsta) { instaPill.textContent = `Instagram unlocked: @${otherInsta}`; instaPill.classList.add('show'); }
    else instaPill.classList.remove('show');

    const box = document.getElementById('chat-box');
    box.innerHTML = msgs.length
      ? msgs.map(msg => `
          <div class="msg ${msg.senderId === me.handle ? 'me' : 'them'}">
            <div class="msg-head"><span>!${esc(msg.senderHandle || msg.senderId)}</span><span>${esc(formatTime(msg.at || msg.sentAt))}</span></div>
            ${esc(msg.text)}
          </div>
        `).join('')
      : '<div style="text-align:center; color:var(--muted); font-size:12px; margin:auto 0;">10 messages ke baad avatar aur Insta unlock hoga.</div>';
    box.scrollTop = box.scrollHeight;
  });
}

window.blockActiveChat = async () => {
  if (!activeChat || !me) return;
  const otherId = (activeChat.users || []).find(u => u !== me.handle);
  if (otherId) {
    blockedUsers.add(otherId);
    localStorage.setItem('hangmee_blocked', JSON.stringify([...blockedUsers]));
    updateDoc(doc(db, 'users', me.handle), { blocked: [...blockedUsers] }).catch(() => {});
  }
  try { await deleteDoc(doc(db, 'matches', activeChat.roomId)); } catch (e) {}
  activeChat = null;
  if (chatUnsub) { chatUnsub(); chatUnsub = null; }
  openSheet('radar-sheet', 'nav-radar');
  showToast(otherId ? `Blocked !${otherId}` : 'Removed');
};

window.sendMsg = async () => {
  const inp = document.getElementById('chat-input');
  const text = inp.value.trim();
  if (!text || !activeChat || !me) return;
  inp.value = '';
  const now = Date.now();
  try {
    await addDoc(collection(db, 'matches', activeChat.roomId, 'messages'), {
      senderId: me.handle, senderHandle: me.handle, senderName: me.name, text, sentAt: now, at: serverTimestamp()
    });
    updateDoc(doc(db, 'matches', activeChat.roomId), {
      lastMsg: text.slice(0, 80), lastMsgAt: now, lastSender: me.handle, updatedAt: now
    }).catch(() => {});
    markChatRead(activeChat.roomId);
  } catch (e) { showToast('Send fail hua'); }
};

// ================= DROP JAM, SHARE & ROAST =================
window.searchSong = async () => {
  const q = document.getElementById('search-input').value.trim();
  if (!q) return;
  const box = document.getElementById('search-results');
  box.innerHTML = '<div class="sub-muted" style="padding:8px 0;">Searching...</div>';
  const data = await fetchJson(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&country=IN&media=music&entity=song&limit=6`);
  if (!data) { box.innerHTML = '<div class="sub-muted">Search error — retry kar.</div>'; return; }
  lastSearchResults = (data.results || []).filter(t => t.previewUrl && !JUNK_WORDS.test(t.trackName)).map(t => mapSearchTrack(t, me?.handle || 'anon', 'DROP'));
  box.innerHTML = lastSearchResults.length
    ? lastSearchResults.map((t, idx) => `
        <div class="row-card clickable" onclick="dropTrack(${idx})">
          <div style="display:flex; align-items:center; gap:10px; min-width:0;">
            <img class="mini-art" src="${esc(t.artSmall || t.art)}" data-fallback="${esc(t.art)}" alt="" referrerpolicy="no-referrer" onerror="onCoverErr(this)" />
            <div class="minw0">
              <div class="ellipsis" style="font-size:13.5px; font-weight:700;">${esc(t.title)}</div>
              <div class="sub-muted ellipsis">${esc(t.artist)}</div>
            </div>
          </div>
          <span style="font-size:11px; font-weight:800; padding:6px 10px; border-radius:999px; background:#fff; color:#09090b; flex-shrink:0;">Drop</span>
        </div>
      `).join('')
    : '<div class="sub-muted">Koi song nahi mila.</div>';
};

window.dropTrack = async (idx) => {
  const t = lastSearchResults[idx];
  if (!t || !me) return;
  closeAllSheets();
  try {
    await addDoc(collection(db, 'tracks'), {
      ...t, droppedBy: me.handle, droppedCity: me.city, createdAt: serverTimestamp()
    });
    showToast(`Dropped "${t.title}"`);
    const dropPill = [...document.querySelectorAll('.mood-pill')].find(b => b.textContent.trim() === 'Drops');
    if (dropPill) selectMood('drops', dropPill);
  } catch (e) { showToast('Drop save nahi hua'); }
};

window.shareTrack = async (e, idx) => {
  e.stopPropagation();
  const t = tracks[idx];
  if (!t) return;
  const url = `https://hangmee.vercel.app/?track=${encodeURIComponent(t.id)}`;
  if (navigator.share) { try { await navigator.share({ title: `${t.title} — hangmee`, text: `${t.title} by ${t.artist}`, url }); return; } catch (err) {} }
  navigator.clipboard.writeText(url).then(() => showToast('Jam link copied'));
};

window.shareApp = async () => {
  const url = 'https://hangmee.vercel.app';
  if (navigator.share) { try { await navigator.share({ title: 'hangmee', text: 'Claim your !handle on hangmee', url }); return; } catch (e) {} }
  navigator.clipboard.writeText(url).then(() => showToast('Link copied'));
};

function updateRoast() {
  const rep = Object.values(replays).reduce((a, b) => a + b, 0);
  const l = likes.size;
  const played = Math.max(1, playedTrackIds.size);
  document.getElementById('r-streak-tag').textContent = `DAY ${streakCount}`;
  document.getElementById('roast-user').textContent = `!${(me?.handle || 'GUEST').toUpperCase()} · ${(me?.city || 'INDIA').toUpperCase()} · ${normalizeVibe(me?.vibe).toUpperCase()}`;
  document.getElementById('r-songs').textContent = played;
  document.getElementById('r-likes').textContent = l;
  document.getElementById('r-replays').textContent = rep;
  document.getElementById('r-matches').textContent = matches.length;

  let line = 'Thoda scroll kar aur Like/Replay maar, roast yahin print hoga.';
  if (l + rep > 0) {
    if (rep >= 4) line = `Looped ${rep}× already. Same jam repeat karne se unka reply nahi aayega.`;
    else if (l >= 4) line = `${l} likes in one session — poora situationship soundtrack bana raha hai.`;
    else line = `Played ${played} jams, ${l} likes & ${rep}× replays. Day ${streakCount} streak active.`;
  }
  document.getElementById('roast-text').textContent = line;
}

window.copyRoast = () => {
  const txt = `hangmee // receipt for !${me?.handle || 'me'}\n${document.getElementById('roast-text').textContent}\nhttps://hangmee.vercel.app`;
  navigator.clipboard.writeText(txt).then(() => showToast('Receipt copied'));
};

// ================= SHEET NAV & KEYBOARD =================
function setActiveNav(navId) {
  document.querySelectorAll('.dock-btn').forEach(b => b.classList.remove('active'));
  document.getElementById(navId || 'nav-feed')?.classList.add('active');
}
window.openSheet = (id, navId) => {
  closeAllSheets(false);
  const el = document.getElementById(id);
  el.classList.add('open');
  const inner = el.querySelector('.sheet');
  if (inner) inner.scrollTop = 0;
  if (navId) setActiveNav(navId);
  if (id === 'radar-sheet') renderRadar();
  if (id === 'roast-sheet') updateRoast();
};
window.closeAllSheets = (resetNav = true) => {
  document.querySelectorAll('.sheet-bg').forEach(s => { if (s.id !== 'auth-modal' && s.id !== 'profile-sheet') s.classList.remove('open'); });
  if (resetNav) setActiveNav('nav-feed');
};
window.bgClose = (e, id) => { if (e.target.id === id) closeAllSheets(); };

window.addEventListener('keydown', (e) => {
  if (document.querySelector('.sheet-bg.open') || e.target.tagName === 'INPUT') return;
  const feed = document.getElementById('feed');
  if (e.key === 'ArrowDown') { e.preventDefault(); feed.scrollBy({ top: feed.clientHeight, behavior: 'smooth' }); }
  if (e.key === 'ArrowUp') { e.preventDefault(); feed.scrollBy({ top: -feed.clientHeight, behavior: 'smooth' }); }
  if (e.key === ' ') { e.preventDefault(); togglePlay(); }
});

// ================= SAFE BOOT =================
try {
  if (!me?.handle) document.getElementById('auth-modal').classList.add('open');
  else enterAppSession(me, false);
} catch (e) {
  localStorage.removeItem('hangmee_v2_me');
  document.getElementById('auth-modal').classList.add('open');
}
