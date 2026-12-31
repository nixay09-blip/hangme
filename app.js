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
const VIBE_LABELS = { sad: '2AM Sad', bollywood: 'Bollywood', punjabi: 'Punjabi', indie: 'Indie', global: 'Global' };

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

// Verified Reels & Spotify Viral Opening Hits (guaranteed viral first impressions)
const SPOTIFY_REELS_TOP = [
  ["Sahiba", "Aditya Rikhari", "indie"],
  ["Jo Tum Mere Ho", "Anuv Jain", "indie"],
  ["Finding Her", "Kushagra", "sad"],
  ["Jhol", "Maanu", "indie"],
  ["Raanjhan", "Parampara Tandon", "bollywood"],
  ["Die With A Smile", "Lady Gaga", "global"],
  ["APT.", "ROSÉ", "global"],
  ["Tauba Tauba", "Karan Aujla", "punjabi"],
  ["Ishq", "Faheem Abdullah", "sad"],
  ["Paro", "Aditya Rikhari", "indie"],
  ["Blue", "yung kai", "global"],
  ["Wavy", "Karan Aujla", "punjabi"],
  ["Maand", "Bayaan", "indie"],
  ["Timeless", "The Weeknd", "global"],
  ["Haseen", "Talwiinder", "punjabi"],
  ["Aaj Ki Raat", "Sachin-Jigar", "bollywood"],
  ["Birds of a Feather", "Billie Eilish", "global"],
  ["Winning Speech", "Karan Aujla", "punjabi"],
  ["Husn", "Anuv Jain", "sad"],
  ["Sailor Song", "Gigi Perez", "global"],
  ["Ordinary", "Alex Warren", "global"],
  ["Sajni", "Arijit Singh", "bollywood"],
  ["Luther", "Kendrick Lamar", "global"],
  ["Qatal", "Guru Randhawa", "punjabi"]
];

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

// Endless artist radio roster (feeds infinite discovery forever after curated hits)
const RADIO_ARTISTS = {
  indie: [
    "Aditya Rikhari", "Anuv Jain", "Prateek Kuhad", "Mitraz", "Bayaan", "Maanu",
    "The Local Train", "Kaavish", "Hasan Raheem", "Zaeden", "Osho Jain", "Ritviz",
    "When Chai Met Toast", "Taba Chake", "Bharat Chauhan", "Vayu", "Abdul Hannan", "AUR"
  ],
  bollywood: [
    "Arijit Singh", "Pritam", "Sachin-Jigar", "Vishal Mishra", "A.R. Rahman", "Mohit Chauhan",
    "Shreya Ghoshal", "Atif Aslam", "KK", "Jubin Nautiyal", "Amit Trivedi", "Vishal-Shekhar",
    "Sachet-Parampara", "Armaan Malik", "Darshan Raval", "Mithoon", "Sunidhi Chauhan", "Sonu Nigam"
  ],
  punjabi: [
    "Karan Aujla", "Diljit Dosanjh", "AP Dhillon", "Shubh", "Talwiinder", "Seedhe Maut",
    "Guru Randhawa", "Sidhu Moose Wala", "KR$NA", "DIVINE", "Hanumankind", "The PropheC",
    "Arjan Dhillon", "Prem Dhillon", "Harrdy Sandhu", "Amrinder Gill", "King", "Raftaar"
  ],
  sad: [
    "Anuv Jain", "Faheem Abdullah", "Arijit Singh", "Joji", "Cigarettes After Sex", "Vishal Mishra",
    "KK", "Prateek Kuhad", "Bayaan", "Maanu", "Atif Aslam", "Billie Eilish",
    "The Neighbourhood", "Lana Del Rey", "Frank Ocean", "Mithoon", "Jubin Nautiyal", "yung kai"
  ],
  global: [
    "The Weeknd", "Billie Eilish", "Sabrina Carpenter", "Kendrick Lamar", "Bruno Mars", "SZA",
    "Arctic Monkeys", "Frank Ocean", "Chase Atlantic", "Tame Impala", "Tate McRae", "Chappell Roan",
    "Travis Scott", "Drake", "Post Malone", "Dua Lipa", "Hozier", "Lana Del Rey", "Djo", "Gracie Abrams"
  ]
};

// ================= 200,000+ UNIQUE HAND-DRAWN BUST PORTRAIT AVATARS =================
function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(a) {
  return function () {
    let t = (a += 0x6D2B79F5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PAPER_BG = ['#f7f7f9', '#f5f2eb', '#eef3f7', '#f5eff4', '#eef5f0', '#f6f1e9', '#f0f0f8', '#f8f0ee'];

function avatarSvg(handle, seed = 0, gender = 'male') {
  const clean = cleanHandle(handle) || 'hangmee';
  const g = normalizeGender(gender);
  const rand = mulberry32(hashSeed(`hm_av_v7::${clean}::${seed || 0}::${g}`));
  const pick = (n) => Math.floor(rand() * n);

  const ink = '#0b0b0f';
  const paper = PAPER_BG[pick(PAPER_BG.length)];
  const hairIdx = pick(6);
  const eyeIdx = pick(8);
  const browIdx = pick(4);
  const mouthIdx = pick(8);
  const glassesIdx = pick(6);
  const outfitIdx = pick(6);
  const cheekIdx = pick(4); // 0: ticks, 1: dots/freckles, 2: mole, 3: clean
  const accIdx = pick(4);   // earrings / hair clip / none
  const headTilt = (pick(7) - 3) * 1.1;

  // Back hair layer
  let backHair = '';
  if (g === 'female') {
    if (hairIdx === 0) backHair = `<path d="M23 44 C18 66 20 84 26 92 L74 92 C80 84 82 66 77 44 Z" fill="${ink}"/>`;
    else if (hairIdx === 1) backHair = `<path d="M25 44 C21 60 23 73 30 78 L70 78 C77 73 79 60 75 44 Z" fill="${ink}"/>`;
    else if (hairIdx === 2) backHair = `<circle cx="50" cy="18" r="11" fill="${ink}"/><path d="M26 42 C24 58 27 70 33 74 L67 74 C73 70 76 58 74 42 Z" fill="${ink}"/>`;
    else if (hairIdx === 3) backHair = `<circle cx="24" cy="46" r="10" fill="${ink}"/><circle cx="76" cy="46" r="10" fill="${ink}"/>`;
    else if (hairIdx === 4) backHair = `<path d="M21 42 C14 64 17 86 24 94 L76 94 C83 86 86 64 79 42 Z" fill="${ink}"/>`;
    else backHair = `<path d="M24 44 C19 64 23 80 30 86 L70 86 C77 80 81 64 76 44 Z" fill="${ink}"/>`;
  } else if (g === 'other' && hairIdx < 3) {
    backHair = `<path d="M24 46 C21 63 24 76 30 82 L70 82 C76 76 79 63 76 46 Z" fill="${ink}"/>`;
  }

  // Shoulders & Outfit (proper portrait bust framing)
  let outfit = '';
  if (outfitIdx === 0) {
    // Hoodie
    outfit = `<path d="M18 102 C20 82 32 76 50 76 C68 76 80 82 82 102 Z" fill="${ink}"/>
              <path d="M39 77 Q50 86 61 77" fill="none" stroke="${paper}" stroke-width="2.4" stroke-linecap="round"/>
              <line x1="44" y1="84" x2="44" y2="95" stroke="${paper}" stroke-width="2" stroke-linecap="round"/>
              <line x1="56" y1="84" x2="56" y2="95" stroke="${paper}" stroke-width="2" stroke-linecap="round"/>`;
  } else if (outfitIdx === 1) {
    // Clean crewneck outline
    outfit = `<path d="M18 102 C20 82 32 76 50 76 C68 76 80 82 82 102 Z" fill="${paper}" stroke="${ink}" stroke-width="3"/>
              <path d="M39 77 Q50 85 61 77" fill="none" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/>`;
  } else if (outfitIdx === 2) {
    // Striped tee
    outfit = `<path d="M18 102 C20 82 32 76 50 76 C68 76 80 82 82 102 Z" fill="${paper}" stroke="${ink}" stroke-width="3"/>
              <line x1="25" y1="88" x2="75" y2="88" stroke="${ink}" stroke-width="2.4"/>
              <line x1="21" y1="95" x2="79" y2="95" stroke="${ink}" stroke-width="2.4"/>`;
  } else if (outfitIdx === 3) {
    // Jacket + tee
    outfit = `<path d="M18 102 C20 82 32 76 50 76 C68 76 80 82 82 102 Z" fill="${ink}"/>
              <path d="M41 76 L50 98 L59 76 Z" fill="${paper}"/>`;
  } else if (outfitIdx === 4) {
    // Turtleneck
    outfit = `<path d="M18 102 C20 82 32 76 50 76 C68 76 80 82 82 102 Z" fill="${ink}"/>
              <rect x="42" y="70" width="16" height="10" rx="3" fill="${ink}"/>`;
  } else {
    // Collared shirt
    outfit = `<path d="M18 102 C20 82 32 76 50 76 C68 76 80 82 82 102 Z" fill="${paper}" stroke="${ink}" stroke-width="3"/>
              <path d="M41 76 L47 85 L50 79 L53 85 L59 76" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/>`;
  }

  // Neck + Ears + Head
  const neck = `<path d="M43 68 L43 79 Q50 83 57 79 L57 68 Z" fill="${paper}" stroke="${ink}" stroke-width="2.8" stroke-linejoin="round"/>`;
  const ears = `<path d="M30 46 C25 46 25 57 31 58" fill="${paper}" stroke="${ink}" stroke-width="2.8" stroke-linecap="round"/>
                <path d="M70 46 C75 46 75 57 69 58" fill="${paper}" stroke="${ink}" stroke-width="2.8" stroke-linecap="round"/>`;
  const earrings = (accIdx === 0 && g !== 'male') || accIdx === 1
    ? `<circle cx="28.5" cy="59.5" r="2.1" fill="${ink}"/><circle cx="71.5" cy="59.5" r="2.1" fill="${ink}"/>`
    : '';
  const head = `<path d="M30 42 C30 62 38 73 50 74 C62 73 70 62 70 42 C70 28 62 22 50 22 C38 22 30 28 30 42 Z" fill="${paper}" stroke="${ink}" stroke-width="2.8" stroke-linejoin="round"/>`;

  // Front Hair (distinct hand-drawn silhouettes)
  let frontHair = '';
  if (g === 'female') {
    if (hairIdx === 0) frontHair = `<path d="M27 46 C25 27 35 16 50 16 C65 16 75 27 73 46 C69 36 62 31 54 34 C49 27 42 33 37 37 C32 34 29 39 27 46 Z" fill="${ink}"/>`;
    else if (hairIdx === 1) frontHair = `<path d="M27 44 C26 25 36 16 50 16 C64 16 74 25 73 44 C68 35 61 34 55 36 L50 29 L45 36 C39 34 32 35 27 44 Z" fill="${ink}"/>`;
    else if (hairIdx === 2) frontHair = `<path d="M28 43 C28 24 37 16 50 16 C63 16 72 24 72 43 C67 32 59 29 50 30 C41 29 33 32 28 43 Z" fill="${ink}"/>`;
    else if (hairIdx === 3) frontHair = `<path d="M27 45 C25 26 35 15 50 15 C65 15 75 26 73 45 C68 36 62 35 56 36 C52 30 47 30 43 36 C37 35 32 36 27 45 Z" fill="${ink}"/>`;
    else if (hairIdx === 4) frontHair = `<path d="M26 46 C23 30 31 15 50 15 C69 15 77 30 74 46 C68 34 58 28 46 31 C38 35 32 38 26 46 Z" fill="${ink}"/>`;
    else frontHair = `<path d="M27 45 C24 31 30 18 42 16 C48 13 57 13 62 17 C72 20 76 32 73 45 C68 35 60 32 52 35 C47 29 41 31 36 36 C31 34 29 39 27 45 Z" fill="${ink}"/>`;
  } else {
    if (hairIdx === 0) frontHair = `<path d="M27 46 C21 39 22 27 30 22 C32 14 43 11 50 14 C59 10 70 15 71 23 C78 28 78 40 73 46 C69 36 63 32 57 35 C53 28 46 28 42 35 C36 31 31 36 27 46 Z" fill="${ink}"/>`;
    else if (hairIdx === 1) frontHair = `<path d="M27 45 C24 31 30 17 46 15 C61 13 73 21 74 36 C75 41 74 44 72 46 C68 36 61 31 51 32 C44 35 37 38 32 37 C29 40 28 43 27 45 Z" fill="${ink}"/>`;
    else if (hairIdx === 2) frontHair = `<path d="M27 45 C25 28 34 15 50 15 C66 15 75 28 73 45 C68 35 62 29 52 31 L50 38 L48 31 C38 29 32 35 27 45 Z" fill="${ink}"/>`;
    else if (hairIdx === 3) frontHair = `<path d="M28 43 C27 26 36 16 50 16 C64 16 73 26 72 43 C68 34 61 32 55 34 C51 30 47 30 43 34 C37 32 32 34 28 43 Z" fill="${ink}"/>`;
    else if (hairIdx === 4) frontHair = `<path d="M27 44 C22 35 25 23 34 19 C38 12 49 12 56 16 C65 13 73 20 74 28 C78 34 76 42 72 45 C68 36 62 32 56 35 C51 30 46 31 41 35 C36 32 31 36 27 44 Z" fill="${ink}"/>`;
    else frontHair = `<path d="M28 42 C27 28 35 17 50 17 C65 17 73 28 72 42 C68 33 60 28 50 28 C40 28 32 33 28 42 Z" fill="${ink}"/>`;
  }

  // Brows
  let brows = '';
  if (browIdx === 0) brows = `<path d="M36 42 Q41 39.5 46 42" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/><path d="M54 42 Q59 39.5 64 42" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/>`;
  else if (browIdx === 1) brows = `<line x1="36" y1="41" x2="45" y2="41.5" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/><line x1="55" y1="41.5" x2="64" y2="41" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/>`;
  else if (browIdx === 2) brows = `<path d="M36 42 Q41 38 45 41" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/><path d="M55 41 Q59 40 64 42" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/>`;
  else brows = `<path d="M36 41 Q41 43 45 41.5" fill="none" stroke="${ink}" stroke-width="2.3" stroke-linecap="round"/><path d="M55 41.5 Q59 43 64 41" fill="none" stroke="${ink}" stroke-width="2.3" stroke-linecap="round"/>`;

  // Eyes (8 distinct styles)
  let eyes = '';
  if (eyeIdx === 0) {
    eyes = `<path d="M36 49 Q41 45 46 49" fill="none" stroke="${ink}" stroke-width="2.3" stroke-linecap="round"/><circle cx="41" cy="50.5" r="2.7" fill="${ink}"/>
            <path d="M54 49 Q59 45 64 49" fill="none" stroke="${ink}" stroke-width="2.3" stroke-linecap="round"/><circle cx="59" cy="50.5" r="2.7" fill="${ink}"/>`;
  } else if (eyeIdx === 1) {
    eyes = `<circle cx="41" cy="49.5" r="2.8" fill="${ink}"/><circle cx="59" cy="49.5" r="2.8" fill="${ink}"/>`;
  } else if (eyeIdx === 2) {
    eyes = `<path d="M37 50 Q41 46 45 50" fill="none" stroke="${ink}" stroke-width="2.5" stroke-linecap="round"/><path d="M55 50 Q59 46 63 50" fill="none" stroke="${ink}" stroke-width="2.5" stroke-linecap="round"/>`;
  } else if (eyeIdx === 3) {
    eyes = `<line x1="37" y1="48" x2="45" y2="48" stroke="${ink}" stroke-width="2.3" stroke-linecap="round"/><circle cx="41" cy="50.5" r="2.2" fill="${ink}"/>
            <line x1="55" y1="48" x2="63" y2="48" stroke="${ink}" stroke-width="2.3" stroke-linecap="round"/><circle cx="59" cy="50.5" r="2.2" fill="${ink}"/>`;
  } else if (eyeIdx === 4) {
    eyes = `<circle cx="41" cy="49.5" r="2.8" fill="${ink}"/><path d="M55 50 Q59 46.5 63 50" fill="none" stroke="${ink}" stroke-width="2.5" stroke-linecap="round"/>`;
  } else if (eyeIdx === 5) {
    eyes = `<ellipse cx="41" cy="49.5" rx="2.4" ry="3.2" fill="${ink}"/><circle cx="40.2" cy="48.4" r="0.9" fill="${paper}"/>
            <ellipse cx="59" cy="49.5" rx="2.4" ry="3.2" fill="${ink}"/><circle cx="58.2" cy="48.4" r="0.9" fill="${paper}"/>`;
  } else if (eyeIdx === 6) {
    eyes = `<path d="M36 48 Q41 52 46 48" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/><path d="M54 48 Q59 52 64 48" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/>`;
  } else {
    eyes = `<rect x="38.5" y="47" width="5" height="5" rx="2.2" fill="${ink}"/><rect x="56.5" y="47" width="5" height="5" rx="2.2" fill="${ink}"/>`;
  }

  // Eyewear (6 styles: rect, round, shades, thick, half, none)
  let glasses = '';
  if (glassesIdx === 0) {
    glasses = `<rect x="33.5" y="44.5" width="14.5" height="10.5" rx="3.2" fill="none" stroke="${ink}" stroke-width="2.2"/>
               <rect x="52" y="44.5" width="14.5" height="10.5" rx="3.2" fill="none" stroke="${ink}" stroke-width="2.2"/>
               <line x1="48" y1="49" x2="52" y2="49" stroke="${ink}" stroke-width="2.2"/>`;
  } else if (glassesIdx === 1) {
    glasses = `<circle cx="40.8" cy="49.5" r="6.8" fill="none" stroke="${ink}" stroke-width="2.2"/>
               <circle cx="59.2" cy="49.5" r="6.8" fill="none" stroke="${ink}" stroke-width="2.2"/>
               <line x1="47.6" y1="49.5" x2="52.4" y2="49.5" stroke="${ink}" stroke-width="2.2"/>`;
  } else if (glassesIdx === 2) {
    glasses = `<rect x="33" y="45" width="15" height="9.5" rx="3" fill="${ink}"/>
               <rect x="52" y="45" width="15" height="9.5" rx="3" fill="${ink}"/>
               <line x1="48" y1="48.5" x2="52" y2="48.5" stroke="${ink}" stroke-width="2.4"/>`;
  }

  // Nose + Cheek detail
  const nose = `<path d="M50 50.5 L49.5 56.5" fill="none" stroke="${ink}" stroke-width="2.2" stroke-linecap="round"/>`;
  let cheek = '';
  if (cheekIdx === 0) {
    cheek = `<line x1="34" y1="57" x2="35.5" y2="59.5" stroke="${ink}" stroke-width="1.8" stroke-linecap="round"/>
             <line x1="37.5" y1="57" x2="39" y2="59.5" stroke="${ink}" stroke-width="1.8" stroke-linecap="round"/>
             <line x1="61" y1="57" x2="62.5" y2="59.5" stroke="${ink}" stroke-width="1.8" stroke-linecap="round"/>
             <line x1="64.5" y1="57" x2="66" y2="59.5" stroke="${ink}" stroke-width="1.8" stroke-linecap="round"/>`;
  } else if (cheekIdx === 1) {
    cheek = `<circle cx="35" cy="58" r="1.1" fill="${ink}"/><circle cx="38" cy="59.5" r="1.1" fill="${ink}"/>
             <circle cx="62" cy="59.5" r="1.1" fill="${ink}"/><circle cx="65" cy="58" r="1.1" fill="${ink}"/>`;
  } else if (cheekIdx === 2) {
    cheek = `<circle cx="61.5" cy="60.5" r="1.3" fill="${ink}"/>`;
  }

  // Mouth (8 styles)
  let mouth = '';
  if (mouthIdx === 0) mouth = `<path d="M46 63 Q50 64.5 54 63" fill="none" stroke="${ink}" stroke-width="2.3" stroke-linecap="round"/>`;
  else if (mouthIdx === 1) mouth = `<path d="M44 62 Q50 67.5 56 62" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/>`;
  else if (mouthIdx === 2) mouth = `<path d="M45 64 Q51 64.5 55 61.5" fill="none" stroke="${ink}" stroke-width="2.3" stroke-linecap="round"/>`;
  else if (mouthIdx === 3) mouth = `<line x1="46" y1="63.5" x2="54" y2="63.5" stroke="${ink}" stroke-width="2.3" stroke-linecap="round"/>`;
  else if (mouthIdx === 4) mouth = `<circle cx="50" cy="63.5" r="2.1" fill="${ink}"/>`;
  else if (mouthIdx === 5) mouth = `<path d="M45 62.5 Q50 67 55 62.5 Z" fill="${ink}"/>`;
  else if (mouthIdx === 6) mouth = `<path d="M45 63 Q47.5 65 50 63 Q52.5 65 55 63" fill="none" stroke="${ink}" stroke-width="2.2" stroke-linecap="round"/>`;
  else mouth = `<path d="M46 64.5 Q50 62 54 64.5" fill="none" stroke="${ink}" stroke-width="2.3" stroke-linecap="round"/>`;

  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <rect width="100" height="100" fill="${paper}"/>
    ${outfit}${neck}
    <g transform="rotate(${headTilt.toFixed(1)} 50 55)">
      ${backHair}${ears}${earrings}${head}${brows}${eyes}${nose}${cheek}${mouth}${glasses}${frontHair}
    </g>
  </svg>`;
}

// ================= STATE =================
let me = safeJson('hangmee_v2_me', null);
let currentMood = 'trending';
let vibeScores = safeJson('hangmee_vibe_scores', { sad: 3, bollywood: 3, punjabi: 3, indie: 3, global: 3 });
let likedArtists = safeJson('hangmee_liked_artists', []);
let viralDeck = [];
let viralCursor = 0;
let poolCursors = { sad: 0, bollywood: 0, punjabi: 0, indie: 0, global: 0 };
let radioCursors = { sad: 0, bollywood: 0, punjabi: 0, indie: 0, global: 0 };
let chartCountries = ['in', 'us', 'gb', 'ae', 'au', 'ca'];
let chartCountryIdx = 0;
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
let signupAvatarSeed = Math.floor(Math.random() * 99999);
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

// Inline SVGs (zero emojis)
const mutedSvg = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>`;
const soundSvg = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`;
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

function cleanArtistName(artist) {
  return String(artist || '').split(/[,&]|feat\.?|ft\.?/i)[0].trim();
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

// ================= VISIBLE ADAPTIVE VIBE ALGO + DYNAMIC MOOD BAR =================
function seedVibeScoresFromProfile(vibeTag) {
  const base = { sad: 3, bollywood: 3, punjabi: 3, indie: 3, global: 3 };
  const v = normalizeVibe(vibeTag);
  if (v === '#2AMSad') { base.sad += 6; base.indie += 2; }
  else if (v === '#Punjabi') { base.punjabi += 6; base.bollywood += 2; }
  else if (v === '#Indie') { base.indie += 6; base.sad += 2; }
  else { base.global += 4; base.indie += 3; base.sad += 2; }
  return base;
}

function getRankedVibes() {
  return [...VIBE_CATS].sort((a, b) => (vibeScores[b] || 0) - (vibeScores[a] || 0));
}

function getTopVibeCat() {
  return getRankedVibes()[0] || 'indie';
}

function getWeightedVibeOrder() {
  return [...VIBE_CATS].sort((a, b) => ((vibeScores[b] || 0) + Math.random() * 2.5) - ((vibeScores[a] || 0) + Math.random() * 2.5));
}

function reorderMoodBar() {
  const bar = document.getElementById('mood-bar');
  if (!bar) return;
  const forYou = bar.querySelector('[data-mood="trending"]');
  const drops = bar.querySelector('[data-mood="drops"]');
  const ranked = getRankedVibes();
  const topCat = ranked[0];

  for (const cat of ranked) {
    const btn = bar.querySelector(`[data-mood="${cat}"]`);
    if (btn && drops) {
      btn.classList.toggle('fav-mood', cat === topCat);
      bar.insertBefore(btn, drops);
    }
  }
  if (forYou && bar.firstElementChild !== forYou) bar.prepend(forYou);
}

function renderVibeDna() {
  const el = document.getElementById('vibe-dna-profile');
  if (!el) return;
  const ranked = getRankedVibes();
  const total = Math.max(1, ranked.reduce((sum, c) => sum + Math.max(1, vibeScores[c] || 0), 0));
  el.innerHTML = ranked.map((cat, idx) => {
    const pct = Math.round((Math.max(1, vibeScores[cat] || 0) / total) * 100);
    return `
      <div class="dna-row ${idx === 0 ? 'top' : ''}">
        <span class="dna-label">${esc(VIBE_LABELS[cat])}</span>
        <div class="dna-track"><div class="dna-fill" style="width:${pct}%"></div></div>
        <span class="dna-pct">${pct}%</span>
      </div>
    `;
  }).join('');
}

window.resetVibeAlgo = () => {
  vibeScores = { sad: 3, bollywood: 3, punjabi: 3, indie: 3, global: 3 };
  likedArtists = [];
  localStorage.setItem('hangmee_vibe_scores', JSON.stringify(vibeScores));
  localStorage.setItem('hangmee_liked_artists', '[]');
  if (me) updateDoc(doc(db, 'users', me.handle), { vibeScores, topVibe: getTopVibeCat() }).catch(() => {});
  reorderMoodBar();
  renderVibeDna();
  updateRoast();
  showToast('Vibe algo reset');
};

function rememberLikedArtist(artist) {
  const clean = cleanArtistName(artist);
  if (!clean || clean.length < 2) return;
  likedArtists = [clean, ...likedArtists.filter(a => a.toLowerCase() !== clean.toLowerCase())].slice(0, 12);
  localStorage.setItem('hangmee_liked_artists', JSON.stringify(likedArtists));
}

function recordVibeSignal(cat, delta, artist = '') {
  if (!VIBE_CATS.includes(cat)) return;
  const prevTop = getTopVibeCat();
  vibeScores[cat] = Math.max(1, Math.min(90, (vibeScores[cat] || 3) + delta));
  localStorage.setItem('hangmee_vibe_scores', JSON.stringify(vibeScores));
  if (delta >= 4 && artist) rememberLikedArtist(artist);

  const newTop = getTopVibeCat();
  reorderMoodBar();
  renderVibeDna();

  // Visually inform user when algo adapts to their new dominant vibe
  if (newTop !== prevTop && delta > 0) {
    showToast(`Feed tuned to ${VIBE_LABELS[newTop]} vibe`);
  }
  // If user is on For You and strongly liked/replayed, prefetch a fresh adapted batch
  if (currentMood === 'trending' && delta >= 5 && !isLoadingMore) {
    loadMoreTracks(cat);
  }
  if (me) {
    updateDoc(doc(db, 'users', me.handle), { vibeScores, topVibe: newTop }).catch(() => {});
  }
}

function computeCandidatePriority(other) {
  let score = 0;
  const myG = normalizeGender(me?.gender);
  const theirG = normalizeGender(other.gender);

  if ((myG === 'male' && theirG === 'female') || (myG === 'female' && theirG === 'male')) score += 55;
  else if (myG === 'other' || theirG === 'other') score += 28;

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
  const cur = tracks[currentIdx];
  if (cur?.vibeCat) recordVibeSignal(cur.vibeCat, 4, cur.artist);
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

if (!isMobile) {
  feedEl.addEventListener('wheel', (e) => {
    if (document.querySelector('.sheet-bg.open')) return;
    if (Math.abs(e.deltaY) < 16) return;
    e.preventDefault();
    if (wheelLock) return;
    wheelLock = true;
    stepFeed(e.deltaY > 0 ? 1 : -1);
    setTimeout(() => { wheelLock = false; }, 360);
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
  signupAvatarSeed = (signupAvatarSeed + 1 + Math.floor(Math.random() * 997)) % 100000;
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
    vibeScores = initScores;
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
  reorderMoodBar();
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
    reorderMoodBar();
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
  renderVibeDna();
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
  document.getElementById('prof-stats-sub').textContent = `Day ${streakCount} streak · ${VIBE_LABELS[getTopVibeCat()]}`;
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
  editAvatarSeed = (editAvatarSeed + 1 + Math.floor(Math.random() * 997)) % 100000;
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

// ================= TRUE INFINITE VIRAL + RADIO DISCOVERY ENGINE =================
function resetDecks() {
  const recentSet = new Set(recentHistory);
  const freshViral = SPOTIFY_REELS_TOP.filter(([t, a]) => !recentSet.has(songKey(t, a)));
  const oldViral = SPOTIFY_REELS_TOP.filter(([t, a]) => recentSet.has(songKey(t, a)));
  viralDeck = [...shuffle(freshViral), ...shuffle(oldViral)];
  viralCursor = 0;

  for (const cat of VIBE_CATS) {
    const pool = VIRAL_POOLS[cat] || [];
    const f = pool.filter(([t, a]) => !recentSet.has(songKey(t, a)));
    const o = pool.filter(([t, a]) => recentSet.has(songKey(t, a)));
    shuffledPools[cat] = [...shuffle(f), ...shuffle(o)];
    poolCursors[cat] = 0;
    radioCursors[cat] = Math.floor(Math.random() * (RADIO_ARTISTS[cat]?.length || 1));
  }
}

async function startSession() {
  resetDecks();
  reorderMoodBar();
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

function mapTrackObj(t, source = 'viral', vibeCat = 'indie', tag = '', isAlgo = false) {
  const rawArt = t.artworkUrl100 || '';
  const age = daysSince(t.releaseDate);
  return {
    id: String(t.trackId), title: t.trackName, artist: t.artistName,
    art: rawArt.replace('100x100bb', '600x600bb').replace('100x100', '600x600'),
    artSmall: rawArt, preview: t.previewUrl, trackViewUrl: t.trackViewUrl || '',
    releaseDate: t.releaseDate || '', ageDays: age, droppedBy: source, vibeCat,
    tag: tag || (age <= 180 ? 'NEW' : ''), isAlgo, likesCount: 0, replaysCount: 0
  };
}

async function fetchExactViralSong([title, artist], vibeCat, tag = 'VIRAL REEL', isAlgo = false) {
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
  return mapTrackObj(best, vibeCat === 'global' ? 'global' : 'viral', vibeCat, tag, isAlgo);
}

// Endless Artist-Radio Discovery (pulls deep catalog tracks for infinite scrolling!)
async function fetchArtistRadioBatch(vibeCat, artistCount = 3, isAlgo = false) {
  const country = vibeCat === 'global' ? 'US' : 'IN';
  const roster = RADIO_ARTISTS[vibeCat] || RADIO_ARTISTS.indie;
  const chosen = [];

  // Mix in user's liked artists on For You
  if (isAlgo && likedArtists.length && Math.random() < 0.6) {
    chosen.push(likedArtists[Math.floor(Math.random() * likedArtists.length)]);
  }
  while (chosen.length < artistCount) {
    const idx = radioCursors[vibeCat] % roster.length;
    radioCursors[vibeCat]++;
    const a = roster[idx];
    if (!chosen.includes(a)) chosen.push(a);
  }

  const tag = isAlgo ? `FOR YOUR ${VIBE_LABELS[vibeCat].toUpperCase()} VIBE` : VIBE_LABELS[vibeCat].toUpperCase();
  const res = await Promise.all(
    chosen.map(async artist => {
      const d = await fetchJson(`https://itunes.apple.com/search?term=${encodeURIComponent(artist)}&country=${country}&media=music&entity=song&limit=15`);
      const items = (d?.results || []).filter(r => r.previewUrl && isCleanTrack(r.trackName, r.artistName, r.primaryGenreName));
      return shuffle(items).slice(0, 4).map(r => mapTrackObj(r, 'radio', vibeCat, tag, isAlgo));
    })
  );
  return diversifyTracks(shuffle(res.flat()), 2);
}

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
    const inferredCat = /hip-hop|rap|punjabi/i.test(genre) ? 'punjabi' : (country !== 'in' ? 'global' : vibeCat);
    out.push({
      id: String(id), title, artist,
      art: rawImg.replace(/\d+x\d+bb/, '600x600bb'),
      artSmall: rawImg, preview, trackViewUrl: pageLink?.attributes?.href || '',
      releaseDate: rel, ageDays: age, droppedBy: 'charts', vibeCat: inferredCat,
      tag: age <= 180 ? 'NEW CHART' : 'TOP CHART', isAlgo: false, likesCount: 0, replaysCount: 0
    });
  }
  return out;
}

// Curated Viral Batch (for opening cards)
async function fetchOpeningViralBatch(moodRef, count = 6) {
  if (moodRef === 'trending') {
    const topVibe = getTopVibeCat();
    const picks = [];
    // 4 guaranteed Spotify/Reels viral tracks + 2 tailored specifically to user's top vibe
    for (let i = 0; i < 4 && viralCursor < viralDeck.length; i++) {
      const [t, a, cat] = viralDeck[viralCursor++];
      picks.push(fetchExactViralSong([t, a], cat, 'VIRAL REEL', false));
    }
    const vibePool = shuffledPools[topVibe] || VIRAL_POOLS[topVibe];
    for (let i = 0; i < 2; i++) {
      if (poolCursors[topVibe] >= vibePool.length) poolCursors[topVibe] = 0;
      const pair = vibePool[poolCursors[topVibe]++];
      picks.push(fetchExactViralSong(pair, topVibe, `FOR YOUR ${VIBE_LABELS[topVibe].toUpperCase()} VIBE`, true));
    }
    const res = await Promise.all(picks);
    return diversifyTracks(res.filter(Boolean), 2);
  }

  const pool = shuffledPools[moodRef] || VIRAL_POOLS[moodRef] || [];
  const picks = [];
  for (let i = 0; i < count && pool.length; i++) {
    if (poolCursors[moodRef] >= pool.length) poolCursors[moodRef] = 0;
    picks.push(fetchExactViralSong(pool[poolCursors[moodRef]++], moodRef, 'VIRAL REEL', false));
  }
  const res = await Promise.all(picks);
  return diversifyTracks(res.filter(Boolean), 2);
}

function readCache(mood) {
  const raw = safeJson(`hangmee_v7_cache_${mood}`, null);
  if (!raw || (Date.now() - raw.ts) > CACHE_TTL_MS) return [];
  return raw.items || [];
}
function writeCache(mood, items) {
  try {
    if (!items.length) return;
    localStorage.setItem(`hangmee_v7_cache_${mood}`, JSON.stringify({ ts: Date.now(), items: items.slice(0, 16) }));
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
      appendTracks([mapTrackObj(d.results[0], 'shared', 'indie', 'SHARED', false)]);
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
        return { ...x, art, docId: d.id, tag: 'DROP', isAlgo: false, vibeCat: x.vibeCat || 'bollywood' };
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

  // Opening load: Guaranteed Reels/Spotify viral hits + live radio/charts
  const topCat = moodAtStart === 'trending' ? getTopVibeCat() : moodAtStart;
  const [openingViral, radioBatch] = await Promise.all([
    fetchOpeningViralBatch(moodAtStart, 6),
    fetchArtistRadioBatch(topCat, 3, moodAtStart === 'trending')
  ]);

  const combined = diversifyTracks([...openingViral, ...radioBatch], 2);

  if (mySeq !== loadSeq) return;
  if (combined.length) {
    writeCache(moodAtStart, combined);
    if (!hasContent) feed.innerHTML = '';
    appendTracks(combined);
    if (currentIdx === -1 && tracks.length) {
      resetFeedScrollTop();
      activateSlide(0);
    }
  } else if (!hasContent) {
    feed.innerHTML = `<section class="slide in-view"><div class="skeleton-card" style="justify-content:center; align-items:center; gap:12px;"><span class="sub-muted">Network slow hai — retry kar.</span><button class="glass-pill solid" style="padding:8px 16px;" onclick="retryLoad()">Retry</button></div></section>`;
  }
}

// Truly Endless Infinite Loader (curated -> vibe-weighted artist radio -> multi-country charts)
async function loadMoreTracks(boostCat = null) {
  if (isLoadingMore || currentMood === 'drops') return;
  isLoadingMore = true;
  const mySeq = loadSeq;
  const moodAtStart = currentMood;
  try {
    let batch = [];
    if (moodAtStart === 'trending') {
      const targetCat = boostCat || getWeightedVibeOrder()[0];
      const secondCat = getWeightedVibeOrder()[1];
      const jobs = [
        fetchArtistRadioBatch(targetCat, 3, true),
        fetchArtistRadioBatch(secondCat, 2, true)
      ];
      // Also sprinkle remaining curated viral hits or multi-country live charts
      if (viralCursor < viralDeck.length) {
        const [t, a, c] = viralDeck[viralCursor++];
        jobs.push(fetchExactViralSong([t, a], c, 'VIRAL REEL', false).then(x => (x ? [x] : [])));
      } else {
        const cc = chartCountries[chartCountryIdx++ % chartCountries.length];
        jobs.push(fetchCleanLiveCharts(cc, 25, targetCat).then(arr => shuffle(arr).slice(0, 4)));
      }
      const res = await Promise.all(jobs);
      batch = diversifyTracks(res.flat(), 2);
    } else {
      const jobs = [fetchArtistRadioBatch(moodAtStart, 3, false)];
      if (moodAtStart === 'global') {
        const cc = ['us', 'gb', 'au', 'ca'][chartCountryIdx++ % 4];
        jobs.push(fetchCleanLiveCharts(cc, 25, 'global').then(arr => shuffle(arr).slice(0, 4)));
      } else if (poolCursors[moodAtStart] < (shuffledPools[moodAtStart]?.length || 0)) {
        jobs.push(fetchOpeningViralBatch(moodAtStart, 3));
      }
      const res = await Promise.all(jobs);
      batch = diversifyTracks(res.flat(), 2);
    }

    if (mySeq !== loadSeq) return;
    let added = appendTracks(batch);
    if (added === 0) {
      // If user has scrolled through 100+ unique tracks, reset dedupe so feed stays truly infinite
      seenSongKeys.clear();
      seenTrackIds.clear();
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
    const isRealDrop = t.droppedBy && !['viral', 'global', 'charts', 'shared', 'hangmee', 'radio'].includes(t.droppedBy);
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

        ${t.tag ? `<div class="card-top"><span class="tag-pill ${t.isAlgo ? 'algo' : ''}">${esc(t.tag)}</span></div>` : ''}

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
  if (VIBE_CATS.includes(mood)) recordVibeSignal(mood, 3);
  document.querySelectorAll('.mood-pill').forEach(p => p.classList.remove('active'));
  btn.classList.add('active');
  btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  currentMood = mood;
  await loadInitialFeed();
  resetFeedScrollTop();
};

function activateSlide(idx) {
  if (currentIdx >= 0 && tracks[currentIdx] && slideStartTime > 0) {
    const secs = (Date.now() - slideStartTime) / 1000;
    const prev = tracks[currentIdx];
    if (secs < 2.5) recordVibeSignal(prev.vibeCat, -2);
    else if (secs >= 8) recordVibeSignal(prev.vibeCat, 3, prev.artist);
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
  if (t.vibeCat) recordVibeSignal(t.vibeCat, 7, t.artist);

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
  const dropPill = document.querySelector('[data-mood="drops"]');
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

// ================= LIKE, REPLAY & MATCH PROMPT =================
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
    if (t.vibeCat) recordVibeSignal(t.vibeCat, 6, t.artist);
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
  if (t.vibeCat) recordVibeSignal(t.vibeCat, 5, t.artist);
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
  if (activeCommentTrack.track.vibeCat) recordVibeSignal(activeCommentTrack.track.vibeCat, 4, activeCommentTrack.track.artist);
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
  lastSearchResults = (data.results || []).filter(t => t.previewUrl && !JUNK_WORDS.test(t.trackName)).map(t => mapTrackObj(t, me?.handle || 'anon', 'bollywood', 'DROP', false));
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
    const dropPill = document.querySelector('[data-mood="drops"]');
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
  const ranked = getRankedVibes();
  const total = Math.max(1, ranked.reduce((s, c) => s + Math.max(1, vibeScores[c] || 0), 0));
  const topCat = ranked[0];
  const topPct = Math.round((Math.max(1, vibeScores[topCat] || 0) / total) * 100);
  const topLabel = `${VIBE_LABELS[topCat].toUpperCase()} (${topPct}%)`;

  document.getElementById('r-streak-tag').textContent = `DAY ${streakCount}`;
  document.getElementById('roast-user').textContent = `!${(me?.handle || 'GUEST').toUpperCase()} · ${(me?.city || 'INDIA').toUpperCase()} · ${normalizeVibe(me?.vibe).toUpperCase()}`;
  document.getElementById('r-songs').textContent = played;
  document.getElementById('r-likes').textContent = l;
  document.getElementById('r-replays').textContent = rep;
  document.getElementById('r-matches').textContent = matches.length;
  document.getElementById('r-topvibe').textContent = topLabel;

  let line = 'Thoda scroll kar aur Like/Replay maar, roast yahin print hoga.';
  if (l + rep > 0) {
    if (rep >= 4) line = `Looped ${rep}x already. Same jam repeat karne se unka reply nahi aayega.`;
    else if (l >= 4) line = `${l} likes in one session — poora ${VIBE_LABELS[topCat].toLowerCase()} soundtrack bana raha hai.`;
    else line = `Played ${played} jams, ${l} likes & ${rep}x replays. Vibe leaning ${VIBE_LABELS[topCat]}.`;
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
