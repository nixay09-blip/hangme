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
const isMobile = window.matchMedia('(max-width: 768px)').matches;

const JUNK_WORDS = /\b(karaoke|tribute|lullaby|ringtone|8-bit|piano version|instrumental|made famous|cover|music box|soundalike|workout remix|sped up|slowed)\b/i;
const LEGACY_UID = /^u_[a-z0-9]{6,}$/i;
const CACHE_TTL_MS = 1000 * 60 * 60 * 6; // Auto-refresh viral cache every 6 hours

// Dynamic year-aware search queries (automatically updates from 2026 -> 2027 -> 2028+)
function getDynamicQueries(mood) {
  const Y = new Date().getFullYear();
  const prevY = Y - 1;
  const map = {
    trending: [
      `hindi viral ${Y}`, `punjabi hits ${Y}`, `bollywood latest ${Y}`, `india top songs ${Y}`,
      `anuv jain ${Y}`, `karan aujla ${Y}`, `arijit singh ${Y}`, `aditya rikhari ${Y}`,
      `diljit dosanjh ${Y}`, `talwiinder ${Y}`, `vishal mishra ${Y}`, `hindi hits ${prevY}`
    ],
    global: [
      `pop hits ${Y}`, `viral hits ${Y}`, `hip hop ${Y}`, `the weeknd ${Y}`,
      `billie eilish ${Y}`, `sabrina carpenter ${Y}`, `kendrick lamar ${Y}`,
      `bruno mars ${Y}`, `sza ${Y}`, `tate mcrae ${Y}`, `chappell roan ${Y}`, `global viral ${prevY}`
    ],
    sad: [
      `hindi sad ${Y}`, `arijit singh sad ${Y}`, `anuv jain`, `aditya rikhari`,
      `faheem abdullah`, `bayaan`, `maanu`, `joji ${Y}`, `cigarettes after sex`,
      `vishal mishra sad`, `prateek kuhad`, `bollywood heartbreak ${Y}`
    ],
    bollywood: [
      `bollywood ${Y}`, `hindi film songs ${Y}`, `arijit singh ${Y}`, `pritam ${Y}`,
      `sachin jigar ${Y}`, `vishal mishra ${Y}`, `sachet parampara ${Y}`,
      `shreya ghoshal ${Y}`, `ar rahman ${Y}`, `bollywood hits ${prevY}`
    ],
    punjabi: [
      `punjabi ${Y}`, `karan aujla ${Y}`, `diljit dosanjh ${Y}`, `ap dhillon ${Y}`,
      `shubh ${Y}`, `seedhe maut ${Y}`, `talwiinder ${Y}`, `guru randhawa ${Y}`,
      `hanumankind ${Y}`, `indian hip hop ${Y}`, `divine ${Y}`, `kr$na ${Y}`
    ],
    indie: [
      `indian indie ${Y}`, `aditya rikhari`, `anuv jain`, `mitraz`, `akshath`,
      `hasan raheem ${Y}`, `bayaan`, `maanu`, `ritviz ${Y}`, `prateek kuhad`,
      `the local train`, `when chai met toast`, `kaavish`
    ]
  };
  return map[mood] || map.trending;
}

// State
let me = JSON.parse(localStorage.getItem('hangmee_v2_me') || 'null');
let currentMood = 'trending';
let queryDeck = [];
let queryPtr = 0;
let loadSeq = 0;
let seenTrackIds = new Set();
let seenSongKeys = new Set();
let recentHistory = JSON.parse(localStorage.getItem('hangmee_recent') || '[]');
let tracks = [];
let currentIdx = -1;
let songsScrolled = 1;
let isMuted = true;
let isLoadingMore = false;
let likes = new Set();
let replays = {};
let matches = [];
let liveStrangers = [];
let lastSearchResults = [];
let activeChat = null;
let activeCommentTrack = null;
let unsubs = [];
let chatUnsub = null;
let commentsUnsub = null;
let toastAction = null;
let tapTimer = null;
let observer = null;
let handleCheckTimer = null;
const audio = document.getElementById('audio');

// Sync playing state with body so custom !★ logo reacts to the beat!
audio.addEventListener('play', () => { if (!audio.muted) document.body.classList.add('is-playing'); });
audio.addEventListener('pause', () => document.body.classList.remove('is-playing'));
audio.addEventListener('volumechange', () => {
  document.body.classList.toggle('is-playing', !audio.paused && !audio.muted);
});

// SVGs
const mutedSvg = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`;
const soundSvg = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`;
const heartSvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>`;
const commentSvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>`;
const repeatSvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>`;
const sendSvg = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>`;
const playSvg = `<svg width="24" height="24" viewBox="0 0 24 24" fill="#fff"><polygon points="6 4 20 12 6 20 6 4"/></svg>`;
const pauseSvg = `<svg width="24" height="24" viewBox="0 0 24 24" fill="#fff"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>`;
const loaderLogoSvg = `<svg class="hm-logo xl" viewBox="0 0 92 122"><path class="logo-stem" d="M54 11C64 12 68 21 64 34C60 47 57 57 55 65C53 72 41 73 37 66C33 59 35 46 39 33C43 19 45 10 54 11Z"/><path class="logo-star" d="M45 76C49 76 51 82 55 84C60 86 65 86 64 91C63 96 58 98 57 103C56 108 57 113 52 114C47 115 44 110 40 110C36 110 33 116 28 113C24 110 27 104 26 99C25 94 20 91 22 86C24 82 30 84 34 82C38 80 41 76 45 76Z"/></svg>`;

const esc = (s) => String(s || '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
const shuffle = (arr) => [...arr].sort(() => Math.random() - 0.5);
const cleanHandle = (raw) => String(raw || '').trim().replace(/^[!@]+/, '').toLowerCase().replace(/[^a-z0-9_.]/g, '');

function songKey(title, artist) {
  const t = String(title || '').toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, '')
    .replace(/\b(feat|ft|from|remastered|single|version|original|lofi|slowed|reverb)\b.*/g, '')
    .replace(/[^a-z0-9]/g, '');
  const a = String(artist || '').toLowerCase().split(/[,&]|feat/)[0].replace(/[^a-z0-9]/g, '');
  return `${t}::${a}`;
}

function formatMonthYear(iso) {
  const ts = Date.parse(iso || '');
  if (!ts || Number.isNaN(ts)) return '';
  const d = new Date(ts);
  const months = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
  return `${months[d.getMonth()]} ${d.getFullYear()}`;
}

function isRecentRelease(iso, days = 120) {
  const ts = Date.parse(iso || '');
  if (!ts || Number.isNaN(ts)) return false;
  return (Date.now() - ts) <= days * 86400000;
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

// Desktop Visualizer Only (Mobile stays 60fps!)
if (!isMobile) {
  const canvas = document.getElementById('viz');
  const ctx = canvas.getContext('2d');
  const resizeViz = () => { canvas.width = innerWidth; canvas.height = innerHeight; };
  resizeViz(); addEventListener('resize', resizeViz);
  let ph = 0;
  (function drawViz() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const cx = canvas.width / 2, cy = canvas.height / 2;
    const active = !audio.paused && !isMuted;
    ph += active ? 0.05 : 0.01;
    for (let i = 0; i < 3; i++) {
      const base = Math.min(cx, cy) * (0.45 + i * 0.16);
      const wave = active ? Math.sin(ph * (1.7 + i * 0.35)) * 18 : Math.sin(ph + i) * 3;
      ctx.beginPath();
      ctx.arc(cx, cy, base + wave, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,255,255,${active ? 0.095 - i * 0.025 : 0.032})`;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    requestAnimationFrame(drawViz);
  })();
}

function updateMuteUI() {
  document.getElementById('mute-icon').innerHTML = isMuted ? mutedSvg : soundSvg;
  document.getElementById('mute-label').textContent = isMuted ? 'Tap Sound' : 'Sound On';
}
updateMuteUI();

function showToast(msg, onClick = null) {
  const t = document.getElementById('toast');
  t.textContent = msg; toastAction = onClick;
  t.classList.add('show');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => { t.classList.remove('show'); toastAction = null; }, 2800);
}
window.onToastClick = () => { if (toastAction) { toastAction(); document.getElementById('toast').classList.remove('show'); } };
window.scrollToTopJam = () => document.getElementById('feed').scrollTo({ top: 0, behavior: 'smooth' });

// ================= AUTH & PROFILE =================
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
  const st = document.getElementById('su-status');
  clearTimeout(handleCheckTimer);
  if (cleaned.length < 3) { st.className = 'handle-status'; st.textContent = 'Min 3 chars (a-z, 0-9, _, .)'; return; }
  if (LEGACY_UID.test(cleaned)) { st.className = 'handle-status err'; st.textContent = 'Pick a cooler handle bro!'; return; }
  st.className = 'handle-status'; st.textContent = `Checking !${cleaned}...`;
  handleCheckTimer = setTimeout(async () => {
    try {
      const snap = await getDoc(doc(db, 'users', cleaned));
      if (cleanHandle(inp.value) !== cleaned) return;
      if (snap.exists()) { st.className = 'handle-status err'; st.textContent = `✕ !${cleaned} already taken — Login or pick another`; }
      else { st.className = 'handle-status ok'; st.textContent = `✓ !${cleaned} is available!`; }
    } catch (e) { st.className = 'handle-status err'; st.textContent = 'Network issue — check internet'; }
  }, 300);
};

window.submitSignup = async () => {
  const handle = cleanHandle(document.getElementById('su-handle').value);
  const pass = document.getElementById('su-pass').value;
  const name = document.getElementById('su-name').value.trim() || handle;
  const city = document.getElementById('su-city').value.trim() || 'India';
  const insta = document.getElementById('su-insta').value.trim().replace(/^@/, '');
  const vibe = getPickedVibe('#su-vibes');

  if (handle.length < 3 || LEGACY_UID.test(handle)) return showToast('Valid !handle daal (min 3 chars)!');
  if (pass.length < 4) return showToast('Passcode min 4 chars rakho!');

  const btn = document.getElementById('su-btn');
  btn.disabled = true; btn.textContent = 'Claiming !handle...';
  try {
    const ref = doc(db, 'users', handle);
    if ((await getDoc(ref)).exists()) return showToast(`!${handle} already taken — Login try kar!`);
    const passHash = await hashPass(pass, handle);
    const userDoc = { v: 2, id: handle, handle, name, city, insta, vibe, bio: '', passHash, likes: [], replays: {}, createdAt: Date.now() };
    await setDoc(ref, userDoc);
    enterAppSession(userDoc, true);
    showToast(`Welcome !${handle} 🔥`);
  } catch (e) { showToast('Signup error — Firestore check kar!'); }
  finally { btn.disabled = false; btn.textContent = 'Create Account →'; }
};

window.submitLogin = async () => {
  const handle = cleanHandle(document.getElementById('li-handle').value);
  const pass = document.getElementById('li-pass').value;
  const err = document.getElementById('li-err');
  err.textContent = '';
  if (handle.length < 3 || !pass) { err.textContent = 'Handle aur passcode dono daal!'; return; }
  const btn = document.getElementById('li-btn');
  btn.disabled = true; btn.textContent = 'Logging in...';
  try {
    const snap = await getDoc(doc(db, 'users', handle));
    if (!snap.exists()) { err.textContent = `!${handle} nahi mila — Create !handle try kar.`; return; }
    const data = snap.data();
    if (data.passHash !== await hashPass(pass, handle)) { err.textContent = 'Galat passcode bro!'; return; }
    enterAppSession(data, true);
    showToast(`Welcome back !${handle} 👋`);
  } catch (e) { err.textContent = 'Login failed — internet check kar.'; }
  finally { btn.disabled = false; btn.textContent = 'Login to hangmee →'; }
};

function enterAppSession(userObj, unlockSound = false) {
  me = {
    id: userObj.handle, handle: userObj.handle, name: userObj.name || userObj.handle,
    city: userObj.city || 'India', insta: userObj.insta || '',
    vibe: userObj.vibe || '#LateNight', bio: userObj.bio || ''
  };
  localStorage.setItem('hangmee_v2_me', JSON.stringify(me));
  likes = new Set(userObj.likes || JSON.parse(localStorage.getItem(`hangmee_likes_${me.handle}`) || '[]'));
  replays = userObj.replays || JSON.parse(localStorage.getItem(`hangmee_replays_${me.handle}`) || '{}');
  const chip = document.getElementById('top-user-chip');
  chip.textContent = `!${me.handle}`; chip.style.display = 'inline-block';
  document.getElementById('auth-modal').classList.remove('open');
  if (unlockSound) { isMuted = false; audio.muted = false; updateMuteUI(); }
  startSession();
}

window.openProfileSheet = () => {
  if (!me) return;
  closeAllSheets(false);
  populateProfileForm();
  document.getElementById('profile-sheet').classList.add('open');
};

function populateProfileForm() {
  document.getElementById('prof-handle-title').textContent = `!${me.handle}`;
  document.getElementById('logout-handle').textContent = me.handle;
  document.getElementById('ep-name').value = me.name || '';
  document.getElementById('ep-bio').value = me.bio || '';
  document.getElementById('ep-city').value = me.city || '';
  document.getElementById('ep-insta').value = me.insta || '';
  document.getElementById('ep-pass').value = '';
  document.querySelectorAll('#ep-vibes .chip').forEach(c => c.classList.toggle('selected', c.textContent === (me.vibe || '#LateNight')));
  document.getElementById('unsaved-bar').classList.remove('show');
}

function isProfileDirty() {
  if (!me) return false;
  return (
    document.getElementById('ep-name').value.trim() !== (me.name || '') ||
    document.getElementById('ep-bio').value.trim() !== (me.bio || '') ||
    document.getElementById('ep-city').value.trim() !== (me.city || '') ||
    document.getElementById('ep-insta').value.trim().replace(/^@/, '') !== (me.insta || '') ||
    getPickedVibe('#ep-vibes') !== (me.vibe || '#LateNight') ||
    document.getElementById('ep-pass').value.length > 0
  );
}

window.checkDirty = () => document.getElementById('unsaved-bar').classList.toggle('show', isProfileDirty());
window.discardProfileEdits = () => { populateProfileForm(); showToast('Changes discarded'); };
window.tryCloseProfile = () => {
  if (isProfileDirty()) { document.getElementById('unsaved-bar').classList.add('show'); showToast('Save ya Discard daba pehle!'); return; }
  document.getElementById('profile-sheet').classList.remove('open');
};
window.bgCloseProfile = (e) => { if (e.target.id === 'profile-sheet') tryCloseProfile(); };

window.saveProfileEdits = async () => {
  if (!me) return;
  const name = document.getElementById('ep-name').value.trim() || me.handle;
  const bio = document.getElementById('ep-bio').value.trim();
  const city = document.getElementById('ep-city').value.trim() || 'India';
  const insta = document.getElementById('ep-insta').value.trim().replace(/^@/, '');
  const vibe = getPickedVibe('#ep-vibes');
  const newPass = document.getElementById('ep-pass').value;
  if (newPass && newPass.length < 4) return showToast('Naya passcode min 4 chars rakho!');

  const btn = document.getElementById('ep-save-btn');
  btn.disabled = true; btn.textContent = 'Saving...';
  try {
    const updates = { name, bio, city, insta, vibe, updatedAt: Date.now() };
    if (newPass) updates.passHash = await hashPass(newPass, me.handle);
    await updateDoc(doc(db, 'users', me.handle), updates);
    me = { ...me, name, bio, city, insta, vibe };
    localStorage.setItem('hangmee_v2_me', JSON.stringify(me));
    document.getElementById('ep-pass').value = '';
    document.getElementById('unsaved-bar').classList.remove('show');
    document.getElementById('profile-sheet').classList.remove('open');
    updatePresence(tracks[currentIdx]);
    updateRoast();
    showToast(`!${me.handle} updated ✓`);
  } catch (e) { showToast('Save fail hua — retry kar!'); }
  finally { btn.disabled = false; btn.textContent = 'Save Changes'; }
};

window.logoutUser = () => {
  if (me) deleteDoc(doc(db, 'presence', me.handle)).catch(() => {});
  unsubs.forEach(u => { try { u(); } catch (e) {} }); unsubs = [];
  if (chatUnsub) { chatUnsub(); chatUnsub = null; }
  if (commentsUnsub) { commentsUnsub(); commentsUnsub = null; }
  audio.pause(); audio.src = '';
  document.body.classList.remove('is-playing');
  me = null; likes.clear(); replays = {}; matches = []; liveStrangers = [];
  localStorage.removeItem('hangmee_v2_me');
  document.getElementById('top-user-chip').style.display = 'none';
  document.getElementById('match-badge').classList.remove('show');
  document.querySelectorAll('.sheet-bg').forEach(s => s.classList.remove('open'));
  document.getElementById('li-handle').value = ''; document.getElementById('li-pass').value = '';
  switchAuthTab('login');
  document.getElementById('auth-modal').classList.add('open');
  showToast('Logged out cleanly');
};

if (!me?.handle) document.getElementById('auth-modal').classList.add('open');
else enterAppSession(me, false);

// ================= LIVE AUTO-UPDATING VIRAL JAMS ENGINE =================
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

function mapItunesSearchTrack(t, droppedBy = 'viral', fallbackBadge = 'VIRAL JAM') {
  const rawArt = t.artworkUrl100 || '';
  const fresh = isRecentRelease(t.releaseDate, 120);
  return {
    id: String(t.trackId),
    title: t.trackName,
    artist: t.artistName,
    art: rawArt.replace('100x100', isMobile ? '400x400' : '600x600'),
    artSmall: rawArt,
    preview: t.previewUrl,
    releaseDate: t.releaseDate || '',
    dateLabel: formatMonthYear(t.releaseDate),
    isFresh: fresh,
    droppedBy,
    badge: fresh ? 'NEW VIRAL 🔥' : fallbackBadge,
    likesCount: 0, replaysCount: 0
  };
}

// Parse Live Apple Music RSS Charts (1 fast request = 50 REAL daily viral songs!)
function parseRssEntries(entries, droppedBy, baseBadge) {
  const out = [];
  for (const e of (entries || [])) {
    const id = e?.id?.attributes?.['im:id'];
    const title = e?.['im:name']?.label;
    const artist = e?.['im:artist']?.label;
    const links = Array.isArray(e?.link) ? e.link : (e?.link ? [e.link] : []);
    const audioLink = links.find(l => l?.attributes?.type?.includes('audio') || l?.attributes?.rel === 'enclosure');
    const preview = audioLink?.attributes?.href;
    const imgs = Array.isArray(e?.['im:image']) ? e['im:image'] : [];
    const rawImg = imgs[imgs.length - 1]?.label || '';
    const rel = e?.['im:releaseDate']?.label || '';
    if (!id || !title || !artist || !preview) continue;
    if (JUNK_WORDS.test(`${title} ${artist}`)) continue;

    const fresh = isRecentRelease(rel, 120);
    out.push({
      id: String(id),
      title, artist,
      art: rawImg.replace(/\d+x\d+bb/, isMobile ? '400x400bb' : '600x600bb'),
      artSmall: rawImg,
      preview,
      releaseDate: rel,
      dateLabel: formatMonthYear(rel),
      isFresh: fresh,
      droppedBy,
      badge: fresh ? 'NEW VIRAL 🔥' : baseBadge,
      likesCount: 0, replaysCount: 0
    });
  }
  return out;
}

// Fetch Live Daily Charts (updates automatically in Oct-Dec 2026, 2027, 2028...)
async function fetchLiveCharts(country = 'in', count = 50, droppedBy = 'charts', badge = 'TOP CHART 🔥') {
  try {
    const data = await fetch(`https://itunes.apple.com/${country}/rss/topsongs/limit=${count}/json`).then(r => r.json());
    const parsed = parseRssEntries(data?.feed?.entry, droppedBy, badge);
    // Prioritize newest releases (last 4 months: Oct-Dec 2026 right now!) at the top, while keeping fresh variety
    const recentSet = new Set(recentHistory);
    const superFresh = shuffle(parsed.filter(s => s.isFresh && !recentSet.has(songKey(s.title, s.artist))));
    const chartFresh = shuffle(parsed.filter(s => !s.isFresh && !recentSet.has(songKey(s.title, s.artist))));
    const rest = shuffle(parsed.filter(s => recentSet.has(songKey(s.title, s.artist))));
    return [...superFresh, ...chartFresh, ...rest];
  } catch (e) {
    return [];
  }
}

// Dynamic Year-Aware Search (sorted newest first!)
async function fetchFreshSearchBatch(moodRef, queryCount = 2) {
  const badgeMap = { trending: 'VIRAL JAM', global: 'GLOBAL HIT', sad: '2AM SAD', bollywood: 'BOLLYWOOD', punjabi: 'PUNJABI & DHH', indie: 'INDIE CHILL' };
  const badge = badgeMap[moodRef] || 'VIRAL JAM';
  const country = moodRef === 'global' ? 'US' : 'IN';
  const picked = [];
  for (let i = 0; i < queryCount; i++) {
    if (queryPtr >= queryDeck.length) { queryDeck = shuffle(getDynamicQueries(moodRef)); queryPtr = 0; }
    picked.push(queryDeck[queryPtr++]);
  }
  const res = await Promise.all(
    picked.map(q =>
      fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&country=${country}&media=music&entity=song&limit=12`)
        .then(r => r.json())
        .then(d => (d.results || []).filter(r => r.previewUrl && r.trackName && !JUNK_WORDS.test(`${r.trackName} ${r.artistName}`)))
        .catch(() => [])
    )
  );
  const all = res.flat().map(t => mapItunesSearchTrack(t, moodRef === 'global' ? 'global' : 'viral', badge));
  // Sort newest releases first with light randomness
  const recentSet = new Set(recentHistory);
  const newest = shuffle(all.filter(s => s.isFresh && !recentSet.has(songKey(s.title, s.artist))));
  const others = shuffle(all.filter(s => !s.isFresh && !recentSet.has(songKey(s.title, s.artist))));
  const heard = shuffle(all.filter(s => recentSet.has(songKey(s.title, s.artist))));
  return [...newest, ...others, ...heard];
}

function readCache(mood) {
  try {
    const raw = JSON.parse(localStorage.getItem(`hangmee_v3_cache_${mood}`) || 'null');
    if (!raw || (Date.now() - raw.ts) > CACHE_TTL_MS) return [];
    return raw.items || [];
  } catch (e) { return []; }
}

function writeCache(mood, items) {
  try {
    if (!items.length) return;
    localStorage.setItem(`hangmee_v3_cache_${mood}`, JSON.stringify({ ts: Date.now(), items: items.slice(0, 24) }));
  } catch (e) {}
}

async function loadInitialFeed() {
  const mySeq = ++loadSeq;
  const moodAtStart = currentMood;
  const feed = document.getElementById('feed');
  tracks = []; seenTrackIds.clear(); seenSongKeys.clear(); currentIdx = -1;

  const sharedId = new URLSearchParams(location.search).get('track');

  // 1. Instant 0ms render from 6-hour live cache
  let hasContent = false;
  if (!sharedId && moodAtStart !== 'drops') {
    const cached = readCache(moodAtStart);
    if (cached.length) {
      const recentSet = new Set(recentHistory);
      const ordered = [...shuffle(cached.filter(s => !recentSet.has(songKey(s.title, s.artist)))), ...shuffle(cached.filter(s => recentSet.has(songKey(s.title, s.artist))))];
      feed.innerHTML = '';
      appendTracks(ordered.slice(0, 8));
      activateSlide(0);
      hasContent = true;
    }
  }

  if (!hasContent) {
    feed.innerHTML = `<div class="feed-loader">${loaderLogoSvg}<span>tuning live viral jams...</span></div>`;
  }

  // 2. Shared song (?track=)
  if (sharedId) {
    try {
      const d = await fetch(`https://itunes.apple.com/lookup?id=${encodeURIComponent(sharedId)}&country=IN`).then(r => r.json());
      if (mySeq !== loadSeq) return;
      if (d.results?.[0]?.previewUrl) {
        feed.innerHTML = '';
        appendTracks([mapItunesSearchTrack(d.results[0], 'shared', 'SHARED JAM')]);
        activateSlide(0);
        hasContent = true;
      }
    } catch (e) {}
  }

  // 3. Live Drops tab
  if (moodAtStart === 'drops') {
    try {
      const snap = await getDocs(query(collection(db, 'tracks'), orderBy('createdAt', 'desc'), limit(25)));
      if (mySeq !== loadSeq) return;
      const drops = snap.docs.map(d => ({ ...d.data(), docId: d.id, badge: 'LIVE DROP' })).filter(x => x.preview && x.id);
      feed.innerHTML = '';
      if (!drops.length) {
        feed.innerHTML = '<div class="feed-loader"><span>Abhi koi live drop nahi hai — neeche Drop daba ke pehla jam daal!</span></div>';
        return;
      }
      appendTracks(drops);
      activateSlide(0);
    } catch (e) {}
    return;
  }

  // 4. Fetch Live Auto-Updating Charts / Dynamic Mood Jams
  let liveList = [];
  if (moodAtStart === 'trending') {
    // 1 single fast request gets 50 live India Top viral songs right now!
    liveList = await fetchLiveCharts('in', 50, 'viral', 'TOP CHART 🔥');
    if (liveList.length < 10) {
      const fallback = await fetchFreshSearchBatch('trending', 2);
      liveList.push(...fallback);
    }
  } else if (moodAtStart === 'global') {
    const [us, gb] = await Promise.all([
      fetchLiveCharts('us', 40, 'global', 'GLOBAL HIT 🌍'),
      fetchLiveCharts('gb', 25, 'global', 'UK CHART 🌍')
    ]);
    liveList = [...us, ...gb];
    if (liveList.length < 10) liveList.push(...(await fetchFreshSearchBatch('global', 2)));
  } else {
    liveList = await fetchFreshSearchBatch(moodAtStart, 2);
  }

  if (mySeq !== loadSeq) return;
  if (liveList.length) {
    writeCache(moodAtStart, liveList);
    if (!hasContent) feed.innerHTML = '';
    appendTracks(liveList.slice(0, 18));
    if (currentIdx === -1 && tracks.length) activateSlide(0);
  } else if (!hasContent) {
    feed.innerHTML = `<div class="feed-loader">${loaderLogoSvg}<span>Net slow hai bro, load nahi hua.</span><button class="glass-pill solid" style="margin-top:8px;" onclick="location.reload()">Retry</button></div>`;
  }
}

async function loadMoreTracks() {
  if (isLoadingMore || currentMood === 'drops') return;
  isLoadingMore = true;
  const mySeq = loadSeq;
  const moodAtStart = currentMood;
  try {
    let batch = [];
    // If trending/global user scrolled past live India/US top 50, pull live AU/CA/AE charts + fresh current-year searches!
    if (moodAtStart === 'trending' && tracks.length < 70) {
      const [ae, dyn] = await Promise.all([fetchLiveCharts('ae', 25, 'viral', 'VIRAL JAM 🔥'), fetchFreshSearchBatch('trending', 2)]);
      batch = [...dyn, ...ae];
    } else if (moodAtStart === 'global' && tracks.length < 70) {
      const [au, dyn] = await Promise.all([fetchLiveCharts('au', 25, 'global', 'GLOBAL HIT 🌍'), fetchFreshSearchBatch('global', 2)]);
      batch = [...dyn, ...au];
    } else {
      batch = await fetchFreshSearchBatch(moodAtStart, 2);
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
    const likeDisp = Math.max(t.likesCount || 0, isLiked ? 1 : 0);
    const repDisp = Math.max(t.replaysCount || 0, replays[t.id] || 0);
    const handleLabel = cleanHandle(t.droppedBy || 'hangmee') || 'hangmee';
    const vinylImg = t.artSmall || t.art;

    sec.innerHTML = `
      <div class="reel-card" onmousemove="tiltCard(event, this)" onmouseleave="resetTilt(this)" onclick="handleCardTap(event, ${idx})">
        <img class="cover" src="${esc(t.art)}" alt="${esc(t.title)}" decoding="async" loading="${idx < 2 ? 'eager' : 'lazy'}" />
        <div class="spotlight"></div>
        <div class="big-heart" id="bheart-${idx}">♥</div>
        <div class="tap-flash" id="flash-${idx}"></div>

        <div class="card-top">
          <div class="vibe-badge ${t.isFresh ? 'fresh' : ''}"><i></i>${esc(t.badge || 'VIRAL JAM')}</div>
          <div class="vinyl"><img src="${esc(vinylImg)}" alt="" decoding="async" /></div>
        </div>

        <div class="card-meta">
          <div class="meta-text">
            <div class="title-row">
              <div class="track-title">${esc(t.title)}</div>
              <div class="eq"><i></i><i></i><i></i></div>
            </div>
            <div class="track-artist">${esc(t.artist)}</div>
            <div class="meta-pills">
              <span class="dropped-pill">!${esc(handleLabel)}</span>
              ${t.dateLabel ? `<span class="date-pill">${esc(t.dateLabel)}</span>` : ''}
            </div>
          </div>

          <div class="card-actions">
            <div class="act-wrap">
              <button class="rail-btn ${isLiked ? 'liked' : ''}" id="like-btn-${idx}" onclick="likeTrack(event, ${idx})">${heartSvg}</button>
              <div class="rail-count" id="like-cnt-${idx}">${likeDisp}</div>
            </div>
            <div class="act-wrap">
              <button class="rail-btn" onclick="openComments(event, ${idx})">${commentSvg}</button>
              <div class="rail-count">Notes</div>
            </div>
            <div class="act-wrap">
              <button class="rail-btn" id="rep-btn-${idx}" onclick="replayTrack(event, ${idx})">${repeatSvg}</button>
              <div class="rail-count" id="rep-cnt-${idx}">${repDisp}</div>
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
  if (mood === currentMood) return;
  document.querySelectorAll('.mood-pill').forEach(p => p.classList.remove('active'));
  btn.classList.add('active');
  btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  resetQueryDeck(mood);
  await loadInitialFeed();
  document.getElementById('feed').scrollTo({ top: 0 });
};

function activateSlide(idx) {
  const t = tracks[idx];
  if (!t) return;
  currentIdx = idx;
  songsScrolled = Math.max(songsScrolled, idx + 1);
  const bgUrl = (t.artSmall || t.art).replace(/"/g, '');
  document.getElementById('ambient-bg').style.backgroundImage = `url("${bgUrl}")`;
  document.querySelectorAll('.slide.playing').forEach(s => s.classList.remove('playing'));

  const k = songKey(t.title, t.artist);
  recentHistory = [k, ...recentHistory.filter(x => x !== k)].slice(0, 60);
  localStorage.setItem('hangmee_recent', JSON.stringify(recentHistory));

  if (audio.src !== t.preview) audio.src = t.preview;
  audio.muted = isMuted;
  if (!isMuted) {
    audio.play().then(() => document.querySelector(`.slide[data-idx="${idx}"]`)?.classList.add('playing'))
      .catch(() => { isMuted = true; updateMuteUI(); document.body.classList.remove('is-playing'); });
  }
  updatePresence(t);
  if (idx >= tracks.length - 4) loadMoreTracks();
}

audio.addEventListener('error', () => {
  if (tracks.length > currentIdx + 1) document.getElementById('feed').scrollBy({ top: innerHeight, behavior: 'smooth' });
});

function updatePresence(t) {
  if (!me || !t) return;
  setDoc(doc(db, 'presence', me.handle), {
    v: 2, userId: me.handle, handle: me.handle, name: me.name, city: me.city,
    vibe: me.vibe || '#LateNight', insta: me.insta || '', bio: me.bio || '',
    trackId: t.id, trackTitle: t.title, trackArtist: t.artist, trackArt: t.art,
    updatedAt: Date.now()
  }, { merge: true }).catch(() => {});
}

function listenFirestore() {
  unsubs.forEach(u => { try { u(); } catch (e) {} }); unsubs = [];

  let firstTrackSnap = true;
  try {
    unsubs.push(onSnapshot(query(collection(db, 'tracks'), orderBy('createdAt', 'desc'), limit(3)), (snap) => {
      if (firstTrackSnap) { firstTrackSnap = false; return; }
      const fresh = snap.docs.map(d => ({ ...d.data(), docId: d.id })).filter(t => t.id && !seenTrackIds.has(t.id));
      if (fresh.length) document.getElementById('new-drop-pill').classList.add('show');
    }));
  } catch (e) {}

  try {
    unsubs.push(onSnapshot(query(collection(db, 'matches'), where('users', 'array-contains', me.handle)), (snap) => {
      matches = snap.docs.map(d => ({ id: d.id, ...d.data() }))
        .filter(m => {
          const otherId = (m.users || []).find(u => u !== me.handle);
          return otherId && !LEGACY_UID.test(otherId) && otherId !== me.handle;
        })
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      const b = document.getElementById('match-badge');
      b.textContent = matches.length;
      b.classList.toggle('show', matches.length > 0);
      if (document.getElementById('radar-sheet').classList.contains('open')) renderRadar();
    }));
  } catch (e) {}

  try {
    unsubs.push(onSnapshot(query(collection(db, 'presence'), limit(30)), (snap) => {
      const cutoff = Date.now() - 1000 * 60 * 30;
      liveStrangers = snap.docs.map(d => d.data())
        .filter(u => u.v === 2 && u.handle && !LEGACY_UID.test(u.handle) && u.handle !== me.handle && (u.updatedAt || 0) > cutoff)
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      if (document.getElementById('radar-sheet').classList.contains('open')) renderRadar();
    }));
  } catch (e) {}
}

window.jumpToTopDrop = () => {
  document.getElementById('new-drop-pill').classList.remove('show');
  const dropPill = [...document.querySelectorAll('.mood-pill')].find(b => b.textContent.includes('Live Drops'));
  if (dropPill) selectMood('drops', dropPill);
};

// ================= DOUBLE-TAP LIKE WITHOUT PAUSING =================
window.tiltCard = (e, el) => {
  if (isMobile || !el.closest('.slide.in-view')) return;
  const r = el.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width;
  const y = (e.clientY - r.top) / r.height;
  el.style.transform = `scale(1) rotateY(${(x - 0.5) * 8}deg) rotateX(${-(y - 0.5) * 8}deg)`;
  const spot = el.querySelector('.spotlight');
  if (spot) { spot.style.setProperty('--mx', `${x * 100}%`); spot.style.setProperty('--my', `${y * 100}%`); }
};
window.resetTilt = (el) => { if (!isMobile) el.style.transform = ''; };

function flashCenterIcon(idx, playing) {
  const el = document.getElementById(`flash-${idx}`);
  if (!el) return;
  el.innerHTML = playing ? playSvg : pauseSvg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 380);
}

function popBigHeart(idx) {
  const h = document.getElementById(`bheart-${idx}`);
  if (!h) return;
  h.classList.remove('pop'); void h.offsetWidth; h.classList.add('pop');
}

window.handleCardTap = (e, idx) => {
  if (tapTimer) {
    clearTimeout(tapTimer);
    tapTimer = null;
    popBigHeart(idx);
    const t = tracks[idx];
    if (t && !likes.has(t.id)) likeTrack(e, idx, true);
    else spawnHearts(e.clientX, e.clientY);
  } else {
    tapTimer = setTimeout(() => {
      tapTimer = null;
      togglePlay(idx);
    }, 240);
  }
};

window.togglePlay = (idx = currentIdx) => {
  if (isMuted) { isMuted = false; audio.muted = false; updateMuteUI(); }
  const slide = document.querySelector(`.slide[data-idx="${idx}"]`);
  if (audio.paused) {
    audio.play().then(() => { slide?.classList.add('playing'); flashCenterIcon(idx, true); }).catch(() => {});
  } else {
    audio.pause(); slide?.classList.remove('playing'); flashCenterIcon(idx, false);
  }
};

window.toggleMute = () => {
  isMuted = !isMuted; audio.muted = isMuted; updateMuteUI();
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

audio.addEventListener('timeupdate', () => {
  if (!audio.duration) return;
  const bar = document.getElementById(`prog-${currentIdx}`);
  if (bar) bar.style.width = `${(audio.currentTime / audio.duration) * 100}%`;
});

function spawnHearts(x, y) {
  const count = isMobile ? 4 : 6;
  for (let i = 0; i < count; i++) {
    const el = document.createElement('div');
    el.className = 'burst'; el.textContent = '♥';
    el.style.left = `${x}px`; el.style.top = `${y}px`;
    el.style.setProperty('--dx', `${(Math.random() - 0.5) * 100}px`);
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 800);
  }
}

function syncUserStatsToCloud() {
  if (!me) return;
  localStorage.setItem(`hangmee_likes_${me.handle}`, JSON.stringify([...likes]));
  localStorage.setItem(`hangmee_replays_${me.handle}`, JSON.stringify(replays));
  updateDoc(doc(db, 'users', me.handle), { likes: [...likes].slice(-120), replays }).catch(() => {});
}

window.likeTrack = async (e, idx, forceLike = false) => {
  e.stopPropagation();
  const t = tracks[idx];
  if (!t || !me) return;
  const btn = document.getElementById(`like-btn-${idx}`);
  const cntEl = document.getElementById(`like-cnt-${idx}`);

  if (likes.has(t.id) && !forceLike) {
    likes.delete(t.id); btn?.classList.remove('liked');
    if (cntEl) cntEl.textContent = Math.max(0, Number(cntEl.textContent) - 1);
  } else {
    likes.add(t.id); btn?.classList.add('liked');
    if (cntEl) cntEl.textContent = Number(cntEl.textContent) + 1;
    spawnHearts(e.clientX || innerWidth / 2, e.clientY || innerHeight / 2);
    if (t.docId) updateDoc(doc(db, 'tracks', t.docId), { likesCount: increment(1) }).catch(() => {});
    await recordVibeAndMatch(t, 'like');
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
  if (btn) { btn.classList.remove('spin-once'); void btn.offsetWidth; btn.classList.add('spin-once'); }
  replays[t.id] = (replays[t.id] || 0) + 1;
  if (cntEl) cntEl.textContent = Number(cntEl.textContent) + 1;
  audio.currentTime = 0;
  if (!isMuted) audio.play().catch(() => {});
  if (t.docId) updateDoc(doc(db, 'tracks', t.docId), { replaysCount: increment(1) }).catch(() => {});
  if (replays[t.id] >= 2) await recordVibeAndMatch(t, 'replay');
  syncUserStatsToCloud();
  updateRoast();
};

async function recordVibeAndMatch(t, type) {
  if (!me) return;
  try {
    await setDoc(doc(db, 'vibes', `${t.id}_${me.handle}`), {
      v: 2, trackId: t.id, trackTitle: t.title, trackArt: t.art,
      userId: me.handle, handle: me.handle, userName: me.name,
      userCity: me.city, userInsta: me.insta || '', type, at: Date.now()
    }, { merge: true });

    const snap = await getDocs(query(collection(db, 'vibes'), where('trackId', '==', t.id)));
    const others = snap.docs.map(d => d.data())
      .filter(v => v.v === 2 && v.handle && !LEGACY_UID.test(v.handle) && v.handle !== me.handle)
      .sort((a, b) => (b.at || 0) - (a.at || 0));

    if (others.length) {
      const other = others.find(o => !matches.some(m => m.roomId === [me.handle, o.handle].sort().join('_') + '_' + t.id)) || others[0];
      await createOrOpenMatch(other.handle, other.userName || other.handle, other.userCity, other.userInsta, t.id, t.title, false);
    }
  } catch (e) {}
}

async function createOrOpenMatch(otherHandle, otherName, otherCity, otherInsta, trackId, trackTitle, openNow = false) {
  if (!otherHandle || otherHandle === me.handle || LEGACY_UID.test(otherHandle)) return;
  const roomId = [me.handle, otherHandle].sort().join('_') + '_' + trackId;
  const score = 85 + ((me.handle.length + otherHandle.length + (trackTitle || '').length) % 14);
  const matchObj = {
    v: 2, users: [me.handle, otherHandle],
    handles: { [me.handle]: me.handle, [otherHandle]: otherHandle },
    names: { [me.handle]: me.name, [otherHandle]: otherName || otherHandle },
    cities: { [me.handle]: me.city, [otherHandle]: otherCity || 'India' },
    instas: { [me.handle]: me.insta || '', [otherHandle]: otherInsta || '' },
    trackId, trackTitle, score, roomId, updatedAt: Date.now()
  };
  await setDoc(doc(db, 'matches', roomId), matchObj, { merge: true });
  if (openNow) openChatObj(matchObj);
  else showToast(`⚡ Match: !${otherHandle} (${score}%) · Tap to chat`, () => openChatObj(matchObj));
}

// ================= VIBE NOTES, RADAR, BLIND CHAT =================
window.openComments = (e, idx) => {
  e.stopPropagation();
  const t = tracks[idx];
  if (!t) return;
  activeCommentTrack = t;
  closeAllSheets(false);
  document.getElementById('comments-title').textContent = `Notes · ${t.title}`;
  document.getElementById('comments-sheet').classList.add('open');

  if (commentsUnsub) commentsUnsub();
  const box = document.getElementById('comments-list');
  box.innerHTML = '<div style="text-align:center; color:var(--muted); font-size:12px; margin:auto 0;">Loading notes...</div>';
  commentsUnsub = onSnapshot(query(collection(db, 'tracks_notes', t.id, 'notes'), orderBy('at', 'asc'), limit(40)), (snap) => {
    const list = snap.docs.map(d => d.data());
    window._lastNotes = list;
    box.innerHTML = list.length
      ? list.map((n, i) => {
          const nh = n.handle || cleanHandle(n.userName) || 'stranger';
          const isMe = (n.handle || n.userId) === me?.handle;
          return `
            <div class="row-card ${!isMe ? 'clickable' : ''}" onclick="${!isMe ? `connectFromNote(${i})` : ''}">
              <div style="min-width:0;">
                <div class="mono" style="font-size:12px; font-weight:700;">!${esc(nh)} <span style="font-family:inherit; font-weight:500; color:var(--muted);">· ${esc(n.userCity || 'India')}</span></div>
                <div style="font-size:13px; color:rgba(255,255,255,0.92); margin-top:3px;">${esc(n.text)}</div>
              </div>
              ${!isMe ? '<span style="font-size:10.5px; font-weight:800; padding:5px 9px; border-radius:999px; background:rgba(255,255,255,0.14); flex-shrink:0;">Vibe →</span>' : ''}
            </div>
          `;
        }).join('')
      : '<div style="text-align:center; color:var(--muted); font-size:12.5px; margin:auto 0;">First note drop kar — strangers padh ke seedha connect kar sakte hain!</div>';
    box.scrollTop = box.scrollHeight;
  });
};

window.connectFromNote = (i) => {
  const n = window._lastNotes?.[i];
  if (!n || !activeCommentTrack || !me || !n.handle) return;
  createOrOpenMatch(n.handle, n.userName || n.handle, n.userCity, n.userInsta || '', activeCommentTrack.id, activeCommentTrack.title, true);
};

window.postComment = async () => {
  const inp = document.getElementById('comment-input');
  const text = inp.value.trim();
  if (!text || !activeCommentTrack || !me) return;
  inp.value = '';
  try {
    await addDoc(collection(db, 'tracks_notes', activeCommentTrack.id, 'notes'), {
      v: 2, userId: me.handle, handle: me.handle, userName: me.name,
      userCity: me.city, userInsta: me.insta || '', text, at: serverTimestamp()
    });
  } catch (e) { showToast('Post fail hua, retry kar!'); }
};

function renderRadar() {
  const strip = document.getElementById('live-strangers');
  strip.innerHTML = liveStrangers.length
    ? liveStrangers.map((u, idx) => `
        <div class="stranger-node" onclick="connectStranger(${idx})">
          <div class="note-bubble">🎵 ${esc(u.trackTitle || 'Jamming')}</div>
          <div class="ring-avatar"><div class="ring-inner">${esc(u.handle.slice(0, 1).toUpperCase())}</div></div>
          <div class="mono" style="font-size:11px; font-weight:700; max-width:82px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">!${esc(u.handle)}</div>
        </div>
      `).join('')
    : '<div style="font-size:12px; color:var(--muted); padding:6px 0;">Abhi koi aur live nahi hai — link share kar friends ya strangers ko!</div>';

  const box = document.getElementById('matches-list');
  box.innerHTML = matches.length
    ? matches.map((m, idx) => {
        const otherId = m.users.find(u => u !== me.handle);
        const otherHandle = m.handles?.[otherId] || otherId;
        const otherCity = m.cities?.[otherId] || 'India';
        return `
          <div class="row-card clickable" onclick="openChat(${idx})">
            <div style="display:flex; align-items:center; gap:12px; min-width:0;">
              <div class="avatar blurred">${esc(otherHandle.slice(0, 1).toUpperCase())}</div>
              <div style="min-width:0;">
                <div class="mono" style="font-size:13.5px; font-weight:700;">!${esc(otherHandle)} <span style="font-family:inherit; font-weight:500; color:var(--muted);">· ${esc(otherCity)}</span></div>
                <div style="font-size:11.5px; color:var(--muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">"${esc(m.trackTitle)}"</div>
              </div>
            </div>
            <span class="mono" style="font-size:12px; font-weight:700; flex-shrink:0;">${m.score || 92}% →</span>
          </div>
        `;
      }).join('')
    : '<div class="row-card" style="color:var(--muted); font-size:13px; line-height:1.5;">Same viral jam Like / 2× Replay karo ya upar live stranger pe tap karo — Blind Chat yahin khulega!</div>';
}

window.connectStranger = (idx) => {
  const u = liveStrangers[idx];
  if (!u || !me) return;
  createOrOpenMatch(u.handle, u.name || u.handle, u.city, u.insta || '', u.trackId || 'radar', u.trackTitle || 'Live Jam', true);
};

window.openChat = (idx) => { if (matches[idx]) openChatObj(matches[idx]); };

function openChatObj(m) {
  activeChat = m;
  const otherId = m.users.find(u => u !== me.handle);
  const otherHandle = m.handles?.[otherId] || otherId;
  const otherInsta = m.instas?.[otherId] || '';

  closeAllSheets(false);
  setActiveNav('nav-radar');
  document.getElementById('chat-name').textContent = `!${otherHandle}`;
  document.getElementById('chat-avatar').textContent = otherHandle.slice(0, 1).toUpperCase();
  document.getElementById('chat-sub').textContent = `"${m.trackTitle}"`;
  document.getElementById('chat-sheet').classList.add('open');

  if (chatUnsub) chatUnsub();
  chatUnsub = onSnapshot(query(collection(db, 'matches', m.roomId, 'messages'), orderBy('at', 'asc')), (snap) => {
    const msgs = snap.docs.map(d => d.data());
    const revealed = msgs.length >= 10;
    document.getElementById('reveal-fill').style.width = `${Math.min(100, (msgs.length / 10) * 100)}%`;
    document.getElementById('chat-avatar').classList.toggle('blurred', !revealed);
    document.getElementById('chat-sub').textContent = revealed
      ? `Revealed! · "${m.trackTitle}"`
      : `${msgs.length}/10 msgs to unblur · "${m.trackTitle}"`;

    const instaPill = document.getElementById('chat-insta-pill');
    if (revealed && otherInsta) { instaPill.textContent = `🎉 Instagram unlocked: @${otherInsta}`; instaPill.classList.add('show'); }
    else instaPill.classList.remove('show');

    const box = document.getElementById('chat-box');
    box.innerHTML = msgs.length
      ? msgs.map(msg => `<div class="msg ${msg.senderId === me.handle ? 'me' : 'them'}"><small>!${esc(msg.senderHandle || msg.senderId)}</small>${esc(msg.text)}</div>`).join('')
      : '<div style="text-align:center; color:var(--muted); font-size:12px; margin:auto 0;">Say hi! 10 messages ke baad avatar & Insta unlock hoga.</div>';
    box.scrollTop = box.scrollHeight;
  });
}

window.unmatchActiveChat = async () => {
  if (!activeChat) return;
  try {
    await deleteDoc(doc(db, 'matches', activeChat.roomId));
    activeChat = null;
    if (chatUnsub) { chatUnsub(); chatUnsub = null; }
    openSheet('radar-sheet', 'nav-radar');
    showToast('Chat removed');
  } catch (e) { showToast('Remove fail hua'); }
};

window.sendMsg = async () => {
  const inp = document.getElementById('chat-input');
  const text = inp.value.trim();
  if (!text || !activeChat || !me) return;
  inp.value = '';
  try {
    await addDoc(collection(db, 'matches', activeChat.roomId, 'messages'), {
      senderId: me.handle, senderHandle: me.handle, senderName: me.name, text, at: serverTimestamp()
    });
  } catch (e) { showToast('Send fail hua, retry kar!'); }
};

// ================= DROP JAM, SHARE & ROAST =================
window.searchSong = async () => {
  const q = document.getElementById('search-input').value.trim();
  if (!q) return;
  const box = document.getElementById('search-results');
  box.innerHTML = '<div style="font-size:12.5px; color:var(--muted); padding:8px 0;">Searching...</div>';
  try {
    const data = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&country=IN&media=music&entity=song&limit=6`).then(r => r.json());
    lastSearchResults = (data.results || []).filter(t => t.previewUrl && !JUNK_WORDS.test(t.trackName)).map(t => mapItunesSearchTrack(t, me?.handle || 'anon', 'LIVE DROP'));
    box.innerHTML = lastSearchResults.length
      ? lastSearchResults.map((t, idx) => `
          <div class="row-card clickable" onclick="dropTrack(${idx})">
            <div style="display:flex; align-items:center; gap:10px; min-width:0;">
              <img class="mini-art" src="${esc(t.artSmall || t.art)}" alt="" />
              <div style="min-width:0;">
                <div style="font-size:13.5px; font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(t.title)}</div>
                <div style="font-size:11.5px; color:var(--muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(t.artist)}</div>
              </div>
            </div>
            <span style="font-size:11px; font-weight:800; padding:6px 10px; border-radius:999px; background:#fff; color:#09090b; flex-shrink:0;">DROP</span>
          </div>
        `).join('')
      : '<div style="font-size:12.5px; color:var(--muted);">Koi song nahi mila, dusra search kar.</div>';
  } catch (e) { box.innerHTML = '<div style="font-size:12.5px; color:var(--muted);">Search error — net check kar.</div>'; }
};

window.dropTrack = async (idx) => {
  const t = lastSearchResults[idx];
  if (!t || !me) return;
  closeAllSheets();
  try {
    await addDoc(collection(db, 'tracks'), {
      ...t, droppedBy: me.handle, droppedCity: me.city, likesCount: 0, replaysCount: 0, createdAt: serverTimestamp()
    });
    showToast(`!${me.handle} dropped "${t.title}" 🔥`);
    const dropPill = [...document.querySelectorAll('.mood-pill')].find(b => b.textContent.includes('Live Drops'));
    if (dropPill) selectMood('drops', dropPill);
  } catch (e) { showToast('Drop save nahi hua — Firestore check kar!'); }
};

window.shareTrack = async (e, idx) => {
  e.stopPropagation();
  const t = tracks[idx];
  if (!t) return;
  const url = `https://hangmee.vercel.app/?track=${encodeURIComponent(t.id)}`;
  if (navigator.share) { try { await navigator.share({ title: `${t.title} on hangmee`, text: `Sun "${t.title}" by ${t.artist} on hangmee!`, url }); return; } catch (err) {} }
  navigator.clipboard.writeText(url).then(() => showToast('Jam link copied! 🚀'));
};

window.shareApp = async () => {
  const url = 'https://hangmee.vercel.app';
  if (navigator.share) { try { await navigator.share({ title: 'hangmee', text: 'Claim your !handle on hangmee — jams sunke strangers ko dost banao!', url }); return; } catch (e) {} }
  navigator.clipboard.writeText(url).then(() => showToast('hangmee link copied! 🚀'));
};

function updateRoast() {
  const rep = Object.values(replays).reduce((a, b) => a + b, 0);
  const l = likes.size;
  document.getElementById('roast-user').textContent = `!${(me?.handle || 'GUEST').toUpperCase()} · ${(me?.city || 'INDIA').toUpperCase()} · ${me?.vibe || '#LATENIGHT'}`;
  document.getElementById('r-songs').textContent = songsScrolled;
  document.getElementById('r-likes').textContent = l;
  document.getElementById('r-replays').textContent = rep;
  document.getElementById('r-matches').textContent = matches.length;

  let line = 'Thoda scroll kar aur Like/Replay maar bro, tera music roast yahin print hoga.';
  if (l + rep > 0) {
    if (rep >= 4) line = `Looped ${rep}× already?? Certified 2 AM overthinker. Same jam repeat karne se unka reply nahi aayega bro.`;
    else if (l >= 4) line = `${l} likes in one session — tu playlist nahi, poora situationship soundtrack bana raha hai.`;
    else line = `Played ${songsScrolled} jams, ${l} likes & ${rep}× replays. Pure main-character energy!`;
  }
  document.getElementById('roast-text').textContent = line;
}

window.copyRoast = () => {
  const txt = `hangmee // receipt for !${me?.handle || 'me'}\n${document.getElementById('roast-text').textContent}\nClaim yours: https://hangmee.vercel.app`;
  navigator.clipboard.writeText(txt).then(() => showToast('Roast copied!'));
};

function setActiveNav(navId) {
  document.querySelectorAll('.dock-btn').forEach(b => b.classList.remove('active'));
  document.getElementById(navId || 'nav-feed')?.classList.add('active');
}
window.openSheet = (id, navId) => {
  closeAllSheets(false);
  document.getElementById(id).classList.add('open');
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
  if (e.key === 'ArrowDown') { e.preventDefault(); feed.scrollBy({ top: innerHeight, behavior: 'smooth' }); }
  if (e.key === 'ArrowUp') { e.preventDefault(); feed.scrollBy({ top: -innerHeight, behavior: 'smooth' }); }
  if (e.key === ' ') { e.preventDefault(); togglePlay(); }
});
