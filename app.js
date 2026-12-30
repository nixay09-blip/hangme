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

const JUNK_WORDS = /\b(karaoke|tribute|lullaby|ringtone|8-bit|piano version|instrumental|made famous|cover|music box|soundalike|workout remix|sped up|slowed|stuti|aarti|bhajan|chalisa|mantra|shloka|podcast|dialogue|mashup|dj remix)\b|स्तुति|आरती|भजन|चालीसा|मंत्र/i;
const REGIONAL_SCRIPT = /[\u0B80-\u0BFF\u0C00-\u0C7F\u0C80-\u0CFF\u0D00-\u0D7F]/;
const BAD_GENRES = /\b(tamil|telugu|malayalam|kannada|devotional|carnatic|regional indian|classical|children|comedy|spoken word|christian|gospel|soundtrack\s*-\s*tamil)\b/i;
const LEGACY_UID = /^u_[a-z0-9]{6,}$/i;
const CACHE_TTL_MS = 1000 * 60 * 60 * 6;
const PRESENCE_TTL_MS = 1000 * 60 * 5;
const VALID_VIBES = ['#LateNight', '#2AMSad', '#Punjabi', '#Indie'];
const VIBE_CATS = ['sad', 'bollywood', 'punjabi', 'indie', 'global'];

// Core helpers (declared first)
const esc = (s) => String(s || '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
const shuffle = (arr) => [...arr].sort(() => Math.random() - 0.5);
const cleanHandle = (raw) => String(raw || '').trim().replace(/^[!@]+/, '').toLowerCase().replace(/[^a-z0-9_.]/g, '');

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

function normalizeGender(g) {
  const s = String(g || '').toLowerCase();
  if (s === 'female' || s === 'other') return s;
  return 'male';
}

// Verified Reels & Spotify Viral Pools (tagged by vibe category)
const VIRAL_POOLS = {
  indie: [
    ["Sahiba", "Aditya Rikhari"], ["Jo Tum Mere Ho", "Anuv Jain"], ["Finding Her", "Kushagra"],
    ["Jhol", "Maanu"], ["Paro", "Aditya Rikhari"], ["Ishq", "Faheem Abdullah"],
    ["Maand", "Bayaan"], ["Husn", "Anuv Jain"], ["Alag Aasmaan", "Anuv Jain"],
    ["Akhiyaan Gulaab", "Mitraz"], ["Nadaniyan", "Akshath"], ["Co2", "Prateek Kuhad"],
    ["Choo Lo", "The Local Train"], ["Faasle", "Aditya Rikhari"], ["Ranjheya Ve", "Zain Zohaib"],
    ["Tere Pyaar Mein", "Kaavish"], ["Baarishein", "Anuv Jain"], ["Kasoor", "Prateek Kuhad"]
  ],
  bollywood: [
    ["Raanjhan", "Parampara Tandon"], ["Aaj Ki Raat", "Sachin-Jigar"], ["Sajni", "Arijit Singh"],
    ["O Maahi", "Arijit Singh"], ["Pehle Bhi Main", "Vishal Mishra"], ["Satranga", "Arijit Singh"],
    ["Chaleya", "Arijit Singh"], ["Ve Kamleya", "Arijit Singh"], ["Apna Bana Le", "Arijit Singh"],
    ["Tu Hai Kahan", "AUR"], ["Kesariya", "Arijit Singh"], ["Tum Se Hi", "Mohit Chauhan"],
    ["Tum Ho", "Mohit Chauhan"], ["Shayad", "Pritam"], ["Kun Faya Kun", "A.R. Rahman"],
    ["Raataan Lambiyan", "Jubin Nautiyal"], ["Heeriye", "Jasleen Royal"], ["Zara Sa", "KK"]
  ],
  punjabi: [
    ["Tauba Tauba", "Karan Aujla"], ["Wavy", "Karan Aujla"], ["Winning Speech", "Karan Aujla"],
    ["Softly", "Karan Aujla"], ["Haseen", "Talwiinder"], ["Khayaal", "Talwiinder"],
    ["Millionaire", "Yo Yo Honey Singh"], ["Qatal", "Guru Randhawa"], ["Hass Hass", "Diljit Dosanjh"],
    ["Lover", "Diljit Dosanjh"], ["With You", "AP Dhillon"], ["Excuses", "AP Dhillon"],
    ["Cheques", "Shubh"], ["One Love", "Shubh"], ["Big Dawgs", "Hanumankind"],
    ["Khatta Flow", "Seedhe Maut"], ["Wishes", "Hasan Raheem"], ["295", "Sidhu Moose Wala"]
  ],
  sad: [
    ["Jo Tum Mere Ho", "Anuv Jain"], ["Finding Her", "Kushagra"], ["Ishq", "Faheem Abdullah"],
    ["Jhol", "Maanu"], ["Raanjhan", "Parampara Tandon"], ["Maand", "Bayaan"],
    ["Husn", "Anuv Jain"], ["Blue", "yung kai"], ["Glimpse of Us", "Joji"],
    ["Apocalypse", "Cigarettes After Sex"], ["Agar Tum Saath Ho", "Arijit Singh"],
    ["Channa Mereya", "Arijit Singh"], ["Kya Mujhe Pyaar Hai", "KK"], ["Tu Hi Haqeeqat", "Pritam"],
    ["Aaoge Tum Kabhi", "The Local Train"], ["Die With A Smile", "Lady Gaga"]
  ],
  global: [
    ["Die With A Smile", "Lady Gaga"], ["APT.", "ROSÉ"], ["Birds of a Feather", "Billie Eilish"],
    ["Timeless", "The Weeknd"], ["Blue", "yung kai"], ["Sailor Song", "Gigi Perez"],
    ["Ordinary", "Alex Warren"], ["Luther", "Kendrick Lamar"], ["Espresso", "Sabrina Carpenter"],
    ["End of Beginning", "Djo"], ["Not Like Us", "Kendrick Lamar"], ["Messy", "Lola Young"],
    ["Good Luck, Babe!", "Chappell Roan"], ["Too Sweet", "Hozier"], ["Beautiful Things", "Benson Boone"],
    ["Snooze", "SZA"], ["Starboy", "The Weeknd"], ["I Wanna Be Yours", "Arctic Monkeys"],
    ["Pink + White", "Frank Ocean"], ["Swim", "Chase Atlantic"], ["Blinding Lights", "The Weeknd"]
  ]
};

// ================= B&W HAND-DRAWN SKETCH AVATAR ENGINE =================
function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function avatarSvg(handle, seed = 0, gender = 'male') {
  const clean = cleanHandle(handle) || 'hangmee';
  const g = normalizeGender(gender);
  const h1 = hashSeed(`${clean}#${seed || 0}`);
  const h2 = hashSeed(`${clean}#${seed || 0}:feat`);
  const ink = '#0a0a0d';
  const paper = '#f7f7f9';

  const hairIdx = h1 % 5;
  const eyeIdx = h2 % 4;
  const mouthIdx = (h2 >> 3) % 4;
  const glassesIdx = (h1 >> 6) % 4; // 0: rect, 1: round, 2/3: none
  const blushOn = ((h2 >> 6) % 3) !== 0;

  // Back hair for long/wavy female or other styles
  let backHair = '';
  if (g === 'female') {
    if (hairIdx === 0) {
      backHair = `<path d="M18 46 C14 66 18 86 24 94 L76 94 C82 86 86 66 82 46 Z" fill="${ink}"/>`;
    } else if (hairIdx === 1) {
      backHair = `<path d="M20 44 C15 62 20 78 28 84 L72 84 C80 78 85 62 80 44 Z" fill="${ink}"/>`;
    } else if (hairIdx === 2) {
      backHair = `<circle cx="50" cy="20" r="14" fill="${ink}"/><path d="M22 46 C18 64 22 76 28 80 L72 80 C78 76 82 64 78 46 Z" fill="${ink}"/>`;
    } else {
      backHair = `<path d="M16 42 C10 66 16 88 26 94 L74 94 C84 88 90 66 84 42 Z" fill="${ink}"/>`;
    }
  } else if (g === 'other' && hairIdx % 2 === 0) {
    backHair = `<path d="M19 48 C17 65 21 78 27 84 L73 84 C79 78 83 65 81 48 Z" fill="${ink}"/>`;
  }

  // Ears + Face contour
  const ears = `<path d="M25 52 C19 52 19 65 26 67" fill="${paper}" stroke="${ink}" stroke-width="3.2" stroke-linecap="round"/>
                <path d="M75 52 C81 52 81 65 74 67" fill="${paper}" stroke="${ink}" stroke-width="3.2" stroke-linecap="round"/>`;
  const face = `<path d="M25 45 C25 72 34 86 50 87 C66 86 75 72 75 45 C75 28 65 21 50 21 C35 21 25 28 25 45 Z" fill="${paper}" stroke="${ink}" stroke-width="3.2" stroke-linejoin="round"/>`;

  // Front hair / bangs (hand-drawn curly/fluffy/swept silhouettes)
  let frontHair = '';
  if (g === 'female') {
    if (hairIdx === 0) {
      frontHair = `<path d="M21 50 C17 30 28 14 50 14 C72 14 83 30 79 50 C75 38 69 32 62 34 C57 28 48 35 42 30 C35 36 27 36 21 50 Z" fill="${ink}"/>`;
    } else if (hairIdx === 1) {
      frontHair = `<path d="M22 48 C19 26 32 13 50 13 C68 13 81 26 78 48 C73 36 66 36 59 38 C53 33 47 33 41 38 C34 36 27 36 22 48 Z" fill="${ink}"/>`;
    } else if (hairIdx === 2) {
      frontHair = `<path d="M23 47 C22 25 34 15 50 15 C66 15 78 25 77 47 C71 34 62 29 50 31 C38 29 29 34 23 47 Z" fill="${ink}"/>`;
    } else if (hairIdx === 3) {
      frontHair = `<path d="M20 50 C18 28 30 13 50 13 C70 13 82 28 80 50 C74 37 64 31 54 36 C49 27 42 34 36 39 C29 35 24 41 20 50 Z" fill="${ink}"/>`;
    } else {
      frontHair = `<path d="M21 49 C16 33 23 18 38 15 C45 11 58 11 65 16 C78 19 84 34 79 49 C74 37 65 34 57 37 C52 31 44 33 38 38 C31 35 25 40 21 49 Z" fill="${ink}"/>`;
    }
  } else {
    if (hairIdx === 0) {
      // Fluffy curly cloud (matches reference!)
      frontHair = `<path d="M22 52 C14 44 15 30 24 24 C25 14 39 9 50 12 C62 8 76 14 77 25 C86 31 86 45 78 52 C74 41 67 35 60 39 C55 31 47 31 42 39 C35 34 27 40 22 52 Z" fill="${ink}"/>`;
    } else if (hairIdx === 1) {
      // Messy side sweep
      frontHair = `<path d="M22 50 C17 34 24 16 44 13 C62 10 78 20 79 38 C81 44 79 49 76 52 C72 39 64 33 52 34 C44 38 35 42 29 41 C26 44 24 47 22 50 Z" fill="${ink}"/>`;
    } else if (hairIdx === 2) {
      // Center curtain bangs
      frontHair = `<path d="M22 51 C18 32 28 14 50 14 C72 14 82 32 78 51 C73 39 65 31 53 33 L50 42 L47 33 C35 31 27 39 22 51 Z" fill="${ink}"/>`;
    } else if (hairIdx === 3) {
      // Clean textured crop
      frontHair = `<path d="M23 48 C21 28 32 14 50 14 C68 14 79 28 77 48 C72 37 64 34 57 36 C52 32 46 32 41 36 C34 34 28 37 23 48 Z" fill="${ink}"/>`;
    } else {
      // Spiky / wolf-cut top
      frontHair = `<path d="M22 50 C16 39 18 25 29 19 C34 11 47 10 55 14 C66 10 77 18 78 28 C84 35 82 46 77 51 C72 39 65 34 58 38 C53 32 46 33 41 38 C34 34 27 39 22 50 Z" fill="${ink}"/>`;
    }
  }

  // Eyebrows
  const brows = `<path d="M32 45 Q38 42 44 45" fill="none" stroke="${ink}" stroke-width="2.8" stroke-linecap="round"/>
                 <path d="M56 45 Q62 42 68 45" fill="none" stroke="${ink}" stroke-width="2.8" stroke-linecap="round"/>`;

  // Eyes
  let eyes = '';
  if (eyeIdx === 0) {
    eyes = `<path d="M33 54 Q39 49 45 54" fill="none" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/>
            <circle cx="39" cy="56" r="3.4" fill="${ink}"/>
            <path d="M55 54 Q61 49 67 54" fill="none" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/>
            <circle cx="61" cy="56" r="3.4" fill="${ink}"/>`;
  } else if (eyeIdx === 1) {
    eyes = `<circle cx="39" cy="55" r="3.4" fill="${ink}"/><circle cx="61" cy="55" r="3.4" fill="${ink}"/>`;
  } else if (eyeIdx === 2) {
    eyes = `<path d="M34 55 Q39 50 44 55" fill="none" stroke="${ink}" stroke-width="2.8" stroke-linecap="round"/>
            <path d="M56 55 Q61 50 66 55" fill="none" stroke="${ink}" stroke-width="2.8" stroke-linecap="round"/>`;
  } else {
    eyes = `<line x1="34" y1="53" x2="44" y2="53" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/>
            <circle cx="39" cy="56" r="2.8" fill="${ink}"/>
            <line x1="56" y1="53" x2="66" y2="53" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/>
            <circle cx="61" cy="56" r="2.8" fill="${ink}"/>`;
  }

  // Glasses (rect like reference, round, or none)
  let glasses = '';
  if (glassesIdx === 0) {
    glasses = `<rect x="29" y="48" width="18" height="14" rx="4" fill="none" stroke="${ink}" stroke-width="2.7"/>
               <rect x="53" y="48" width="18" height="14" rx="4" fill="none" stroke="${ink}" stroke-width="2.7"/>
               <line x1="47" y1="54" x2="53" y2="54" stroke="${ink}" stroke-width="2.7"/>`;
  } else if (glassesIdx === 1) {
    glasses = `<circle cx="38" cy="55" r="8.2" fill="none" stroke="${ink}" stroke-width="2.6"/>
               <circle cx="62" cy="55" r="8.2" fill="none" stroke="${ink}" stroke-width="2.6"/>
               <line x1="46.2" y1="55" x2="53.8" y2="55" stroke="${ink}" stroke-width="2.6"/>`;
  }

  // Minimal vertical nose + signature blush ticks
  const nose = `<path d="M50 56 L49.5 64" fill="none" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/>`;
  const blush = blushOn
    ? `<line x1="31" y1="65" x2="33" y2="68" stroke="${ink}" stroke-width="2.2" stroke-linecap="round"/>
       <line x1="35" y1="65" x2="37" y2="68" stroke="${ink}" stroke-width="2.2" stroke-linecap="round"/>
       <line x1="63" y1="65" x2="65" y2="68" stroke="${ink}" stroke-width="2.2" stroke-linecap="round"/>
       <line x1="67" y1="65" x2="69" y2="68" stroke="${ink}" stroke-width="2.2" stroke-linecap="round"/>`
    : '';

  // Mouth
  let mouth = '';
  if (mouthIdx === 0) {
    mouth = `<path d="M45 73 Q50 74.5 55 73" fill="none" stroke="${ink}" stroke-width="2.8" stroke-linecap="round"/>`;
  } else if (mouthIdx === 1) {
    mouth = `<path d="M43 72 Q50 78 57 72" fill="none" stroke="${ink}" stroke-width="2.8" stroke-linecap="round"/>`;
  } else if (mouthIdx === 2) {
    mouth = `<path d="M44 74 Q51 75 56 71" fill="none" stroke="${ink}" stroke-width="2.8" stroke-linecap="round"/>`;
  } else {
    mouth = `<circle cx="50" cy="73.5" r="2.3" fill="${ink}"/>`;
  }

  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <rect width="100" height="100" fill="${paper}"/>
    ${backHair}${ears}${face}${brows}${eyes}${nose}${blush}${mouth}${glasses}${frontHair}
  </svg>`;
}

// ================= STATE =================
let me = safeJson('hangmee_v2_me', null);
let currentMood = 'trending';
let vibeScores = safeJson('hangmee_vibe_scores', { sad: 2, bollywood: 2, punjabi: 2, indie: 2, global: 2 });
let poolCursors = { sad: 0, bollywood: 0, punjabi: 0, indie: 0, global: 0 };
let shuffledPools = {};
let loadSeq = 0;
let playToken = 0;
let slideStartTime = 0;
let wheelLock = false;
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

// Inline SVGs (zero emojis anywhere)
const mutedSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`;
const soundSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`;
const heartSvg = `<svg class="heart-svg" width="17" height="17" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`;
const bigHeartSvg = `<svg viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`;
const commentSvg = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>`;
const repeatSvg = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>`;
const sendSvg = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>`;
const extArrowSvg = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/></svg>`;
const playSvg = `<svg width="22" height="22" viewBox="0 0 24 24" fill="#fff"><polygon points="6 4 20 12 6 20 6 4"/></svg>`;
const pauseSvg = `<svg width="22" height="22" viewBox="0 0 24 24" fill="#fff"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>`;

function primaryArtist(artist) {
  return String(artist || '').toLowerCase().split(/[,&]|feat\.?|ft\.?| x /i)[0].replace(/[^a-z0-9]/g, '');
}

function songKey(title, artist) {
  const t = String(title || '').toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, '')
    .replace(/\b(feat|ft|from|remastered|single|version|original|lofi|slowed|reverb)\b.*/g, '')
    .replace(/[^a-z0-9]/g, '')
    .replace(/(.)\1+/g, '$1');
  return `${t}::${primaryArtist(artist)}`;
}

function isCleanTrack(title, artist, genre = '') {
  if (!title || !artist) return false;
  if (REGIONAL_SCRIPT.test(title) || REGIONAL_SCRIPT.test(artist)) return false;
  if (JUNK_WORDS.test(`${title} ${artist}`)) return false;
  if (genre && BAD_GENRES.test(genre)) return false;
  return true;
}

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

// ================= VIBE ANALYZER & COMPATIBILITY ALGO =================
function seedVibeScoresFromProfile(vibeTag) {
  const base = { sad: 2, bollywood: 2, punjabi: 2, indie: 2, global: 2 };
  const v = normalizeVibe(vibeTag);
  if (v === '#2AMSad') { base.sad += 5; base.indie += 2; }
  else if (v === '#Punjabi') { base.punjabi += 5; base.bollywood += 2; }
  else if (v === '#Indie') { base.indie += 5; base.sad += 2; }
  else { base.global += 3; base.indie += 3; base.sad += 2; }
  return base;
}

function recordVibeSignal(cat, delta) {
  if (!VIBE_CATS.includes(cat)) return;
  vibeScores[cat] = Math.max(0, Math.min(80, (vibeScores[cat] || 2) + delta));
  localStorage.setItem('hangmee_vibe_scores', JSON.stringify(vibeScores));
  if (me) {
    updateDoc(doc(db, 'users', me.handle), { vibeScores, topVibe: getTopVibeCat() }).catch(() => {});
  }
}

function getTopVibeCat() {
  let best = 'indie', max = -1;
  for (const c of VIBE_CATS) {
    if ((vibeScores[c] || 0) > max) { max = vibeScores[c] || 0; best = c; }
  }
  return best;
}

function getWeightedVibeOrder() {
  return [...VIBE_CATS].sort((a, b) => ((vibeScores[b] || 0) + Math.random() * 2) - ((vibeScores[a] || 0) + Math.random() * 2));
}

function computeCandidatePriority(other) {
  let score = 0;
  const myG = normalizeGender(me?.gender);
  const theirG = normalizeGender(other.gender);

  // Opposite-gender matching boost
  if ((myG === 'male' && theirG === 'female') || (myG === 'female' && theirG === 'male')) {
    score += 55;
  } else if (myG === 'other' || theirG === 'other') {
    score += 28;
  }

  // Vibe compatibility boost
  if (other.topVibe && other.topVibe === getTopVibeCat()) score += 24;
  if (other.vibe && normalizeVibe(other.vibe) === normalizeVibe(me?.vibe)) score += 14;
  if (other.city && me?.city && other.city.toLowerCase() === me.city.toLowerCase()) score += 8;
  return score;
}

function computeMatchPercent(otherHandle, otherVibe, otherTopVibe, otherGender, trackTitle) {
  let pct = 78;
  const myG = normalizeGender(me?.gender);
  const theirG = normalizeGender(otherGender);
  if ((myG === 'male' && theirG === 'female') || (myG === 'female' && theirG === 'male')) pct += 7;
  if (otherTopVibe && otherTopVibe === getTopVibeCat()) pct += 7;
  if (otherVibe && normalizeVibe(otherVibe) === normalizeVibe(me?.vibe)) pct += 4;
  pct += (hashSeed(`${me?.handle}_${otherHandle}_${trackTitle}`) % 4);
  return Math.min(99, pct);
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

// ================= AUDIO & DESKTOP SMOOTH SCROLL =================
audio.addEventListener('play', () => { if (!audio.muted) document.body.classList.add('is-playing'); });
audio.addEventListener('pause', () => document.body.classList.remove('is-playing'));
audio.addEventListener('volumechange', () => {
  document.body.classList.toggle('is-playing', !audio.paused && !audio.muted);
});
audio.addEventListener('ended', () => {
  if (tracks[currentIdx]?.vibeCat) recordVibeSignal(tracks[currentIdx].vibeCat, 3);
  if (autoNext && tracks.length > currentIdx + 1) {
    stepFeed(1);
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
  if (tracks.length > currentIdx + 1) stepFeed(1);
});

const feedEl = document.getElementById('feed');
feedEl.addEventListener('scroll', () => {
  if (tapTimer) { clearTimeout(tapTimer); tapTimer = null; }
}, { passive: true });

// Smooth 1-step-per-flick desktop wheel navigation
if (!isMobile) {
  feedEl.addEventListener('wheel', (e) => {
    if (document.querySelector('.sheet-bg.open')) return;
    if (Math.abs(e.deltaY) < 16) return;
    e.preventDefault();
    if (wheelLock) return;
    wheelLock = true;
    stepFeed(e.deltaY > 0 ? 1 : -1);
    setTimeout(() => { wheelLock = false; }, 380);
  }, { passive: false });
}

window.stepFeed = (dir) => {
  const feed = document.getElementById('feed');
  const nextIdx = Math.max(0, Math.min(tracks.length - 1, currentIdx + dir));
  const target = feed.querySelector(`.slide[data-idx="${nextIdx}"]`);
  if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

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

// ================= AUTH, GENDER & PROFILE =================
function getPickedGender(groupSel) {
  return normalizeGender(document.querySelector(`${groupSel} .seg-btn.active`)?.dataset.val || 'male');
}

window.pickGender = (groupSel, el) => {
  document.querySelectorAll(`${groupSel} .seg-btn`).forEach(b => b.classList.remove('active'));
  el.classList.add('active');
  if (groupSel === '#su-gender') refreshSignupAvatar();
  if (groupSel === '#ep-gender' && me) {
    document.getElementById('ep-avatar-preview').innerHTML = avatarSvg(me.handle, editAvatarSeed, getPickedGender('#ep-gender'));
  }
};

function refreshSignupAvatar() {
  const handle = cleanHandle(document.getElementById('su-handle')?.value) || 'hangmee';
  const gender = getPickedGender('#su-gender');
  const el = document.getElementById('su-avatar-preview');
  if (el) el.innerHTML = avatarSvg(handle, signupAvatarSeed, gender);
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
  const gender = getPickedGender('#su-gender');
  const vibe = normalizeVibe(getPickedVibe('#su-vibes'));

  if (handle.length < 3 || LEGACY_UID.test(handle)) return showToast('Valid !handle daal (min 3 chars)');
  if (pass.length < 4) return showToast('Passcode min 4 chars rakho');

  const btn = document.getElementById('su-btn');
  btn.disabled = true; btn.textContent = 'Creating...';
  try {
    const ref = doc(db, 'users', handle);
    if ((await getDoc(ref)).exists()) return showToast(`!${handle} already taken`);
    const passHash = await hashPass(pass, handle);
    const initScores = seedVibeScoresFromProfile(vibe);
    const userDoc = {
      v: 2, id: handle, handle, name, city, insta, gender, vibe, bio: '',
      avatarSeed: signupAvatarSeed, vibeScores: initScores, topVibe: getTopVibeCat(),
      passHash, likes: [], replays: {}, blocked: [], createdAt: Date.now()
    };
    await setDoc(ref, userDoc);
    enterAppSession(userDoc, true);
    showToast(`Signed in as !${handle}`);
  } catch (e) { showToast('Signup fail hua — Firestore check kar'); }
  finally { btn.disabled = false; btn.textContent = 'Continue'; }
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
  finally { btn.disabled = false; btn.textContent = 'Login'; }
};

function renderTopProfileAvatar() {
  const pBtn = document.getElementById('top-profile-btn');
  if (!me) { pBtn.style.display = 'none'; return; }
  pBtn.innerHTML = avatarSvg(me.handle, me.avatarSeed || 0, me.gender || 'male');
  pBtn.style.display = 'flex';
}

function enterAppSession(userObj, unlockSound = false) {
  updateStreak();
  me = {
    id: userObj.handle, handle: userObj.handle, name: userObj.name || userObj.handle,
    city: userObj.city || 'India', insta: userObj.insta || '',
    gender: normalizeGender(userObj.gender),
    vibe: normalizeVibe(userObj.vibe), bio: userObj.bio || '',
    avatarSeed: Number(userObj.avatarSeed || 0)
  };
  localStorage.setItem('hangmee_v2_me', JSON.stringify(me));
  if (userObj.vibeScores) {
    vibeScores = { ...vibeScores, ...userObj.vibeScores };
    localStorage.setItem('hangmee_vibe_scores', JSON.stringify(vibeScores));
  }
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
      gender: normalizeGender(d.gender || me.gender),
      bio: d.bio ?? me.bio, vibe: normalizeVibe(d.vibe || me.vibe),
      avatarSeed: Number(d.avatarSeed ?? me.avatarSeed ?? 0)
    };
    if (d.vibeScores) {
      vibeScores = { ...vibeScores, ...d.vibeScores };
      localStorage.setItem('hangmee_vibe_scores', JSON.stringify(vibeScores));
    }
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
    gender: getPickedGender('#ep-gender'),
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
  const normGender = normalizeGender(me.gender);
  editAvatarSeed = Number(me.avatarSeed || 0);
  document.getElementById('ep-avatar-preview').innerHTML = avatarSvg(me.handle, editAvatarSeed, normGender);
  document.getElementById('prof-handle-title').textContent = `!${me.handle}`;
  document.getElementById('prof-stats-sub').textContent = `Day ${streakCount} streak · ${normVibe}`;
  document.getElementById('logout-handle').textContent = me.handle;
  document.getElementById('ep-name').value = me.name || '';
  document.getElementById('ep-bio').value = me.bio || '';
  document.getElementById('ep-city').value = me.city || '';
  document.getElementById('ep-insta').value = me.insta || '';
  document.getElementById('ep-pass').value = '';
  document.querySelectorAll('#ep-gender .seg-btn').forEach(b => b.classList.toggle('active', b.dataset.val === normGender));
  document.querySelectorAll('#ep-vibes .chip').forEach(c => c.classList.toggle('selected', c.textContent === normVibe));
  profileBaseline = JSON.stringify(getProfileFormState());
  document.getElementById('unsaved-bar').classList.remove('show');
}

window.shuffleEditAvatar = () => {
  if (!me) return;
  editAvatarSeed = (editAvatarSeed + 1 + Math.floor(Math.random() * 97)) % 10000;
  document.getElementById('ep-avatar-preview').innerHTML = avatarSvg(me.handle, editAvatarSeed, getPickedGender('#ep-gender'));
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
      name, bio: st.bio, city, insta: st.insta, gender: st.gender, vibe: st.vibe,
      avatarSeed: st.avatarSeed, topVibe: getTopVibeCat(), updatedAt: Date.now()
    };
    if (st.pass) updates.passHash = await hashPass(st.pass, me.handle);
    await updateDoc(doc(db, 'users', me.handle), updates);
    me = { ...me, name, bio: st.bio, city, insta: st.insta, gender: st.gender, vibe: st.vibe, avatarSeed: st.avatarSeed };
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

// ================= VIRAL REELS + VIBE-ADAPTIVE FEED ENGINE =================
function resetPools() {
  for (const cat of VIBE_CATS) {
    const recentSet = new Set(recentHistory);
    const pool = VIRAL_POOLS[cat] || [];
    const fresh = pool.filter(([t, a]) => !recentSet.has(songKey(t, a)));
    const old = pool.filter(([t, a]) => recentSet.has(songKey(t, a)));
    shuffledPools[cat] = [...shuffle(fresh), ...shuffle(old)];
    poolCursors[cat] = 0;
  }
}

function takeFromPool(cat, count) {
  if (!shuffledPools[cat]?.length) resetPools();
  const out = [];
  for (let i = 0; i < count; i++) {
    if (poolCursors[cat] >= shuffledPools[cat].length) {
      shuffledPools[cat] = shuffle(VIRAL_POOLS[cat]);
      poolCursors[cat] = 0;
    }
    out.push({ pair: shuffledPools[cat][poolCursors[cat]++], cat });
  }
  return out;
}

async function startSession() {
  resetPools();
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

function mapTrackObj(t, source = 'viral', vibeCat = 'indie', tag = '') {
  const rawArt = t.artworkUrl100 || '';
  const age = daysSince(t.releaseDate);
  return {
    id: String(t.trackId), title: t.trackName, artist: t.artistName,
    art: rawArt.replace('100x100bb', '600x600bb').replace('100x100', '600x600'),
    artSmall: rawArt, preview: t.previewUrl, trackViewUrl: t.trackViewUrl || '',
    releaseDate: t.releaseDate || '', ageDays: age, droppedBy: source, vibeCat,
    tag: tag || (age <= 180 ? 'NEW' : ''), likesCount: 0, replaysCount: 0
  };
}

// Fetches exact original song (blocks regional/devotional/karaoke/covers)
async function fetchExactViralSong([title, artist], vibeCat) {
  const country = vibeCat === 'global' ? 'US' : 'IN';
  const d = await fetchJson(`https://itunes.apple.com/search?term=${encodeURIComponent(`${title} ${artist}`)}&country=${country}&media=music&entity=song&limit=6`);
  const list = (d?.results || []).filter(r => r.previewUrl && isCleanTrack(r.trackName, r.artistName, r.primaryGenreName));
  if (!list.length) return null;
  const tLow = title.toLowerCase().replace(/[^a-z0-9]/g, '');
  const aLow = artist.toLowerCase().split(' ')[0].replace(/[^a-z0-9]/g, '');
  const best = list.find(r =>
    r.trackName.toLowerCase().replace(/[^a-z0-9]/g, '').includes(tLow.slice(0, 6)) &&
    r.artistName.toLowerCase().replace(/[^a-z0-9]/g, '').includes(aLow)
  ) || list.find(r => r.trackName.toLowerCase().replace(/[^a-z0-9]/g, '').includes(tLow.slice(0, 6))) || list[0];
  return mapTrackObj(best, vibeCat === 'global' ? 'global' : 'viral', vibeCat);
}

// Live Charts strictly filtered to remove Tamil/Telugu/Malayalam/Kannada/Devotional tracks
async function fetchCleanLiveCharts(country = 'in', count = 50, vibeCat = 'bollywood') {
  const data = await fetchJson(`https://itunes.apple.com/${country}/rss/topsongs/limit=${count}/json`);
  const entries = data?.feed?.entry || [];
  const out = [];
  for (const e of entries) {
    const id = e?.id?.attributes?.['im:id'];
    const title = e?.['im:name']?.label;
    const artist = e?.['im:artist']?.label;
    const genre = e?.category?.attributes?.term || '';
    if (!isCleanTrack(title, artist, genre)) continue;

    const links = Array.isArray(e?.link) ? e.link : (e?.link ? [e.link] : []);
    const audioLink = links.find(l => l?.attributes?.type?.includes('audio') || l?.attributes?.rel === 'enclosure');
    const pageLink = links.find(l => l?.attributes?.rel === 'alternate');
    const preview = audioLink?.attributes?.href;
    const imgs = Array.isArray(e?.['im:image']) ? e['im:image'] : [];
    const rawImg = imgs[imgs.length - 1]?.label || '';
    const rel = e?.['im:releaseDate']?.label || '';
    if (!id || !preview) continue;

    const age = daysSince(rel);
    const inferredCat = /hip-hop|rap|punjabi/i.test(genre) ? 'punjabi' : (/pop|r&b|alternative/i.test(genre) && country !== 'in' ? 'global' : vibeCat);
    out.push({
      id: String(id), title, artist,
      art: rawImg.replace(/\d+x\d+bb/, '600x600bb'),
      artSmall: rawImg, preview, trackViewUrl: pageLink?.attributes?.href || '',
      releaseDate: rel, ageDays: age, droppedBy: 'charts', vibeCat: inferredCat,
      tag: age <= 180 ? 'NEW' : '', likesCount: 0, replaysCount: 0
    });
  }
  return out;
}

async function fetchVibeAdaptiveBatch(moodRef, size = 6) {
  let picks = [];
  if (moodRef === 'trending') {
    // 65% user's top vibes + 35% viral discovery across other vibes
    const ranked = getWeightedVibeOrder();
    picks = [
      ...takeFromPool(ranked[0], 2),
      ...takeFromPool(ranked[1], 2),
      ...takeFromPool(ranked[2], 1),
      ...takeFromPool(ranked[3], 1)
    ];
  } else {
    picks = takeFromPool(moodRef, size);
  }
  const res = await Promise.all(picks.map(p => fetchExactViralSong(p.pair, p.cat)));
  return diversifyTracks(res.filter(Boolean), 2);
}

function readCache(mood) {
  const raw = safeJson(`hangmee_v6_cache_${mood}`, null);
  if (!raw || (Date.now() - raw.ts) > CACHE_TTL_MS) return [];
  return raw.items || [];
}
function writeCache(mood, items) {
  try {
    if (!items.length) return;
    localStorage.setItem(`hangmee_v6_cache_${mood}`, JSON.stringify({ ts: Date.now(), items: items.slice(0, 20) }));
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
      appendTracks(diversifyTracks(shuffle(cached), 2).slice(0, 6));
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
      appendTracks([mapTrackObj(d.results[0], 'shared', 'indie', 'SHARED')]);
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
        return { ...x, art, docId: d.id, tag: 'DROP', vibeCat: x.vibeCat || 'bollywood' };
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

  // Verified Viral Reels + Clean Live Charts
  let liveList = [];
  if (moodAtStart === 'trending') {
    const [viral, charts] = await Promise.all([
      fetchVibeAdaptiveBatch('trending', 6),
      fetchCleanLiveCharts('in', 35, 'bollywood')
    ]);
    // Verified Reels/Spotify hits first, then filtered live charts
    const freshCharts = charts.filter(c => c.ageDays <= 365);
    liveList = diversifyTracks([...viral, ...shuffle(freshCharts).slice(0, 8)], 2);
  } else if (moodAtStart === 'global') {
    const [viral, usCharts] = await Promise.all([
      fetchVibeAdaptiveBatch('global', 6),
      fetchCleanLiveCharts('us', 35, 'global')
    ]);
    liveList = diversifyTracks([...viral, ...shuffle(usCharts).slice(0, 8)], 2);
  } else {
    liveList = await fetchVibeAdaptiveBatch(moodAtStart, 6);
  }

  if (mySeq !== loadSeq) return;
  if (liveList.length) {
    writeCache(moodAtStart, liveList);
    if (!hasContent) feed.innerHTML = '';
    appendTracks(liveList);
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
    const batch = await fetchVibeAdaptiveBatch(moodAtStart, 6);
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

        <div class="big-heart" id="bheart-${idx}">${bigHeartSvg}</div>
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
              <button class="full-btn" onclick="openFullSong(event, ${idx})"><span>Full song</span>${extArrowSvg}</button>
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
  currentMood = mood;
  await loadInitialFeed();
  resetFeedScrollTop();
};

function activateSlide(idx) {
  // Analyze previous jam engagement for Vibe Algo
  if (currentIdx >= 0 && tracks[currentIdx] && slideStartTime > 0) {
    const secs = (Date.now() - slideStartTime) / 1000;
    const prevCat = tracks[currentIdx].vibeCat;
    if (secs < 2.5) recordVibeSignal(prevCat, -1);
    else if (secs >= 10) recordVibeSignal(prevCat, 2);
  }

  const t = tracks[idx];
  if (!t) return;
  if (tapTimer) { clearTimeout(tapTimer); tapTimer = null; }
  const myToken = ++playToken;
  currentIdx = idx;
  slideStartTime = Date.now();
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
  if (idx >= tracks.length - 3) loadMoreTracks();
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
  if (t.vibeCat) recordVibeSignal(t.vibeCat, 6);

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
    gender: normalizeGender(me.gender), vibe: me.vibe, topVibe: getTopVibeCat(),
    insta: me.insta || '', bio: me.bio || '', avatarSeed: me.avatarSeed || 0,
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

  // Sort active strangers by opposite-gender + vibe compatibility first!
  try {
    unsubs.push(onSnapshot(query(collection(db, 'presence'), limit(35)), (snap) => {
      const cutoff = Date.now() - PRESENCE_TTL_MS;
      liveStrangers = snap.docs.map(d => d.data())
        .filter(u => u.v === 2 && u.handle && !LEGACY_UID.test(u.handle) && u.handle !== me.handle && !blockedUsers.has(u.handle) && (u.updatedAt || 0) > cutoff)
        .sort((a, b) => {
          const diff = computeCandidatePriority(b) - computeCandidatePriority(a);
          return diff !== 0 ? diff : (b.updatedAt || 0) - (a.updatedAt || 0);
        });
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

// ================= LIKE, REPLAY & GENDER/VIBE MATCH PROMPT =================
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
    if (t.vibeCat) recordVibeSignal(t.vibeCat, 5);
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
  if (t.vibeCat) recordVibeSignal(t.vibeCat, 4);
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
      userCity: me.city, userInsta: me.insta || '',
      gender: normalizeGender(me.gender), vibe: me.vibe, topVibe: getTopVibeCat(),
      avatarSeed: me.avatarSeed || 0, type, at: Date.now()
    }, { merge: true });

    const snap = await getDocs(query(collection(db, 'vibes'), where('trackId', '==', t.id)));
    const others = snap.docs.map(d => d.data())
      .filter(v => v.v === 2 && v.handle && !LEGACY_UID.test(v.handle) && v.handle !== me.handle && !blockedUsers.has(v.handle))
      .filter(v => !matches.some(m => (m.users || []).includes(v.handle)))
      .sort((a, b) => {
        const diff = computeCandidatePriority(b) - computeCandidatePriority(a);
        return diff !== 0 ? diff : (b.at || 0) - (a.at || 0);
      });

    if (others.length) {
      const other = others[0];
      const pct = computeMatchPercent(other.handle, other.vibe, other.topVibe, other.gender, t.title);
      pendingMatchCandidate = { other, trackId: t.id, trackTitle: t.title };
      document.getElementById('mp-text').textContent = `!${other.handle} (${pct}% vibe) also liked this`;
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
  createOrOpenMatch(other, trackId, trackTitle, true);
};

window.dismissMatchPrompt = () => {
  pendingMatchCandidate = null;
  clearTimeout(matchPromptTimer);
  document.getElementById('match-prompt')?.classList.remove('show');
};

async function createOrOpenMatch(other, trackId, trackTitle, openNow = false) {
  const otherHandle = other?.handle;
  if (!otherHandle || otherHandle === me.handle || LEGACY_UID.test(otherHandle) || blockedUsers.has(otherHandle)) return;
  const existing = matches.find(m => (m.users || []).includes(otherHandle));
  const roomId = existing ? existing.roomId : [me.handle, otherHandle].sort().join('_');
  const score = computeMatchPercent(otherHandle, other.vibe, other.topVibe, other.gender, trackTitle);
  const matchObj = {
    v: 2, users: [me.handle, otherHandle],
    handles: { [me.handle]: me.handle, [otherHandle]: otherHandle },
    names: { [me.handle]: me.name, [otherHandle]: other.userName || other.name || otherHandle },
    cities: { [me.handle]: me.city, [otherHandle]: other.userCity || other.city || 'India' },
    instas: { [me.handle]: me.insta || '', [otherHandle]: other.userInsta || other.insta || '' },
    genders: { [me.handle]: normalizeGender(me.gender), [otherHandle]: normalizeGender(other.gender) },
    avatarSeeds: { [me.handle]: me.avatarSeed || 0, [otherHandle]: Number(other.avatarSeed || 0) },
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
  document.getElementById('comments-sheet').classList.add('open');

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
                <div class="avatar sm">${avatarSvg(nh, n.avatarSeed || 0, n.gender || 'male')}</div>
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
  createOrOpenMatch(n, t.id, t.title, true);
};

window.postComment = async () => {
  const inp = document.getElementById('comment-input');
  const text = inp.value.trim();
  if (!text || !activeCommentTrack?.track || !me) return;
  inp.value = '';
  if (activeCommentTrack.track.vibeCat) recordVibeSignal(activeCommentTrack.track.vibeCat, 3);
  try {
    await addDoc(collection(db, 'tracks_notes', activeCommentTrack.track.id, 'notes'), {
      v: 2, userId: me.handle, handle: me.handle, userName: me.name,
      userCity: me.city, userInsta: me.insta || '', gender: normalizeGender(me.gender),
      vibe: me.vibe, topVibe: getTopVibeCat(), avatarSeed: me.avatarSeed || 0,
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
          <div class="ring-avatar"><div class="ring-inner">${avatarSvg(u.handle, u.avatarSeed || 0, u.gender || 'male')}</div></div>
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
        const otherGender = m.genders?.[otherId] || 'male';
        const isUnread = m.lastMsgAt && m.lastSender !== me.handle && m.lastMsgAt > (lastReadMap[m.roomId] || 0);
        const subLine = m.lastMsg ? m.lastMsg : `"${m.trackTitle}"`;
        const timeStr = m.lastMsgAt ? formatTime(m.lastMsgAt) : '';
        return `
          <div class="row-card clickable" onclick="openChat(${idx})">
            <div style="display:flex; align-items:center; gap:11px; min-width:0; flex:1;">
              <div class="avatar blurred">${avatarSvg(otherHandle, otherSeed, otherGender)}</div>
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
  createOrOpenMatch(u, u.trackId || 'radar', u.trackTitle || 'Live Jam', true);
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
  const otherGender = m.genders?.[otherId] || 'male';

  markChatRead(m.roomId);
  closeAllSheets(false);
  setActiveNav('nav-radar');
  document.getElementById('chat-name').textContent = `!${otherHandle}`;
  document.getElementById('chat-avatar').innerHTML = avatarSvg(otherHandle, otherSeed, otherGender);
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
  lastSearchResults = (data.results || []).filter(t => t.previewUrl && !JUNK_WORDS.test(t.trackName)).map(t => mapTrackObj(t, me?.handle || 'anon', 'bollywood', 'DROP'));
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
  const topVibe = getTopVibeCat().toUpperCase();
  document.getElementById('r-streak-tag').textContent = `DAY ${streakCount}`;
  document.getElementById('roast-user').textContent = `!${(me?.handle || 'GUEST').toUpperCase()} · ${(me?.city || 'INDIA').toUpperCase()} · ${normalizeVibe(me?.vibe).toUpperCase()}`;
  document.getElementById('r-songs').textContent = played;
  document.getElementById('r-likes').textContent = l;
  document.getElementById('r-replays').textContent = rep;
  document.getElementById('r-matches').textContent = matches.length;
  document.getElementById('r-topvibe').textContent = topVibe;

  let line = 'Thoda scroll kar aur Like/Replay maar, roast yahin print hoga.';
  if (l + rep > 0) {
    if (rep >= 4) line = `Looped ${rep}x already. Same jam repeat karne se unka reply nahi aayega.`;
    else if (l >= 4) line = `${l} likes in one session — poora ${topVibe.toLowerCase()} soundtrack bana raha hai.`;
    else line = `Played ${played} jams, ${l} likes & ${rep}x replays. Vibe leaning ${topVibe}.`;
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
  if (e.key === 'ArrowDown') { e.preventDefault(); stepFeed(1); }
  if (e.key === 'ArrowUp') { e.preventDefault(); stepFeed(-1); }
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
