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

const JUNK_WORDS = /\b(karaoke|tribute|lullaby|ringtone|8-bit|piano version|instrumental|made famous|cover|music box|soundalike|workout remix|sped up|slowed|stuti|aarti|bhajan|chalisa|mantra|shloka|podcast|dialogue|mashup|dj remix|reprise|unplugged cover|acoustic cover)\b|स्तुति|आरती|भजन|चालीसा|मंत्र/i;
const REGIONAL_SCRIPT = /[\u0B80-\u0BFF\u0C00-\u0C7F\u0C80-\u0CFF\u0D00-\u0D7F]/;
const BAD_GENRES = /\b(tamil|telugu|malayalam|kannada|devotional|carnatic|regional indian|classical|children|comedy|spoken word|christian|gospel|soundtrack\s*-\s*tamil)\b/i;
const LEGACY_UID = /^u_[a-z0-9]{6,}$/i;
const CACHE_TTL_MS = 1000 * 60 * 60 * 4;
const PRESENCE_TTL_MS = 1000 * 60 * 5;
const VALID_VIBES = ['#LateNight', '#2AMSad', '#Punjabi', '#Indie', '#DHH'];

// ================= 24 AUTO-EVOLVING MICRO-MOODS =================
const MOOD_DEFS = {
  viral:      { label: 'Viral Reels',    cluster: 'hype',  country: 'IN' },
  indie:      { label: 'Indie Soft',     cluster: 'soft',  country: 'IN' },
  sad:        { label: '2AM Overthink',  cluster: 'emo',   country: 'IN' },
  bollywood:  { label: 'Bollywood',      cluster: 'desi',  country: 'IN' },
  punjabi:    { label: 'Punjabi Flex',   cluster: 'flex',  country: 'IN' },
  dhh:        { label: 'DHH Bars',       cluster: 'flex',  country: 'IN' },
  global:     { label: 'Global Hits',    cluster: 'pop',   country: 'US' },
  heartbreak: { label: 'Heartbreak',     cluster: 'emo',   country: 'IN' },
  drive:      { label: 'Late Drive',     cluster: 'night', country: 'IN' },
  hype:       { label: 'Gym Hype',       cluster: 'flex',  country: 'US' },
  chill:      { label: 'Cozy Chill',     cluster: 'soft',  country: 'US' },
  nostalgia:  { label: '2000s Gold',     cluster: 'desi',  country: 'IN' },
  rnb:        { label: 'Dark R&B',       cluster: 'night', country: 'US' },
  rainy:      { label: 'Rainy Window',   cluster: 'soft',  country: 'IN' },
  villain:    { label: 'Villain Era',    cluster: 'night', country: 'US' },
  mainchar:   { label: 'Main Character', cluster: 'pop',   country: 'US' },
  sufi:       { label: 'Sufi Soul',      cluster: 'desi',  country: 'IN' },
  party:      { label: 'House Party',    cluster: 'hype',  country: 'IN' },
  crush:      { label: 'Soft Crush',     cluster: 'soft',  country: 'IN' },
  gymdesi:    { label: 'Desi Pump',      cluster: 'flex',  country: 'IN' },
  dreamy:     { label: 'Dream Pop',      cluster: 'night', country: 'US' },
  phonk:      { label: 'Night Drift',    cluster: 'flex',  country: 'US' },
  acoustic:   { label: 'Unplugged',      cluster: 'soft',  country: 'IN' },
  sunset:     { label: 'Golden Hour',    cluster: 'pop',   country: 'US' }
};
const VIBE_CATS = Object.keys(MOOD_DEFS);

const MOOD_NEIGHBORS = {
  viral: ['punjabi', 'bollywood', 'global', 'indie'],
  indie: ['crush', 'rainy', 'acoustic', 'chill', 'sad'],
  sad: ['heartbreak', 'rainy', 'indie', 'dreamy', 'acoustic'],
  bollywood: ['nostalgia', 'crush', 'party', 'sufi', 'heartbreak'],
  punjabi: ['gymdesi', 'drive', 'party', 'dhh', 'hype'],
  dhh: ['gymdesi', 'punjabi', 'hype', 'villain', 'phonk'],
  global: ['mainchar', 'sunset', 'rnb', 'viral', 'party'],
  heartbreak: ['sad', 'sufi', 'nostalgia', 'acoustic', 'rainy'],
  drive: ['rnb', 'dreamy', 'phonk', 'punjabi', 'villain'],
  hype: ['phonk', 'gymdesi', 'dhh', 'villain', 'party'],
  chill: ['sunset', 'dreamy', 'indie', 'acoustic', 'rnb'],
  nostalgia: ['bollywood', 'sufi', 'heartbreak', 'crush', 'rainy'],
  rnb: ['drive', 'dreamy', 'villain', 'global', 'chill'],
  rainy: ['indie', 'sad', 'sufi', 'acoustic', 'nostalgia'],
  villain: ['rnb', 'phonk', 'hype', 'dhh', 'drive'],
  mainchar: ['global', 'sunset', 'party', 'dreamy', 'viral'],
  sufi: ['nostalgia', 'rainy', 'heartbreak', 'acoustic', 'bollywood'],
  party: ['bollywood', 'punjabi', 'viral', 'mainchar', 'hype'],
  crush: ['indie', 'bollywood', 'sunset', 'acoustic', 'nostalgia'],
  gymdesi: ['punjabi', 'dhh', 'hype', 'phonk', 'villain'],
  dreamy: ['chill', 'rnb', 'drive', 'sad', 'sunset'],
  phonk: ['hype', 'villain', 'drive', 'gymdesi', 'dhh'],
  acoustic: ['indie', 'rainy', 'crush', 'sufi', 'chill'],
  sunset: ['chill', 'mainchar', 'crush', 'global', 'dreamy']
};

const SPOTIFY_REELS_TOP = [
  ["Sahiba", "Aditya Rikhari", "indie"],
  ["Jo Tum Mere Ho", "Anuv Jain", "indie"],
  ["Finding Her", "Kushagra", "sad"],
  ["Jhol", "Maanu", "indie"],
  ["Raanjhan", "Parampara Tandon", "heartbreak"],
  ["Die With A Smile", "Lady Gaga", "global"],
  ["APT.", "ROSÉ", "global"],
  ["Tauba Tauba", "Karan Aujla", "punjabi"],
  ["Ishq", "Faheem Abdullah", "sad"],
  ["Paro", "Aditya Rikhari", "indie"],
  ["Blue", "yung kai", "chill"],
  ["Wavy", "Karan Aujla", "punjabi"],
  ["Maand", "Bayaan", "indie"],
  ["Timeless", "The Weeknd", "rnb"],
  ["Haseen", "Talwiinder", "drive"],
  ["Aaj Ki Raat", "Sachin-Jigar", "party"],
  ["Birds of a Feather", "Billie Eilish", "global"],
  ["Winning Speech", "Karan Aujla", "gymdesi"],
  ["Khatta Flow", "Seedhe Maut", "dhh"],
  ["Sailor Song", "Gigi Perez", "sad"],
  ["Ordinary", "Alex Warren", "global"],
  ["Sajni", "Arijit Singh", "bollywood"],
  ["Luther", "Kendrick Lamar", "rnb"],
  ["Big Dawgs", "Hanumankind", "dhh"],
  ["Espresso", "Sabrina Carpenter", "mainchar"],
  ["Khayaal", "Talwiinder", "drive"],
  ["Qatal", "Guru Randhawa", "party"],
  ["End of Beginning", "Djo", "sunset"]
];

const VIRAL_POOLS = {
  viral: [
    ["Sahiba", "Aditya Rikhari"], ["Jo Tum Mere Ho", "Anuv Jain"], ["Finding Her", "Kushagra"],
    ["Jhol", "Maanu"], ["Raanjhan", "Parampara Tandon"], ["Die With A Smile", "Lady Gaga"],
    ["APT.", "ROSÉ"], ["Tauba Tauba", "Karan Aujla"], ["Blue", "yung kai"],
    ["Timeless", "The Weeknd"], ["Wavy", "Karan Aujla"], ["Haseen", "Talwiinder"]
  ],
  indie: [
    ["Sahiba", "Aditya Rikhari"], ["Jo Tum Mere Ho", "Anuv Jain"], ["Jhol", "Maanu"],
    ["Paro", "Aditya Rikhari"], ["Maand", "Bayaan"], ["Husn", "Anuv Jain"],
    ["Alag Aasmaan", "Anuv Jain"], ["Akhiyaan Gulaab", "Mitraz"], ["Nadaniyan", "Akshath"],
    ["Co2", "Prateek Kuhad"], ["Choo Lo", "The Local Train"], ["Baarishein", "Anuv Jain"]
  ],
  sad: [
    ["Finding Her", "Kushagra"], ["Ishq", "Faheem Abdullah"], ["Jo Tum Mere Ho", "Anuv Jain"],
    ["Husn", "Anuv Jain"], ["Glimpse of Us", "Joji"], ["Apocalypse", "Cigarettes After Sex"],
    ["Sailor Song", "Gigi Perez"], ["Aaoge Tum Kabhi", "The Local Train"], ["Slow Dancing in the Dark", "Joji"],
    ["Let Down", "Radiohead"], ["No Surprises", "Radiohead"], ["When the Party's Over", "Billie Eilish"]
  ],
  bollywood: [
    ["Sajni", "Arijit Singh"], ["O Maahi", "Arijit Singh"], ["Pehle Bhi Main", "Vishal Mishra"],
    ["Satranga", "Arijit Singh"], ["Chaleya", "Arijit Singh"], ["Ve Kamleya", "Arijit Singh"],
    ["Apna Bana Le", "Arijit Singh"], ["Kesariya", "Arijit Singh"], ["Heeriye", "Jasleen Royal"],
    ["Raataan Lambiyan", "Jubin Nautiyal"], ["Shayad", "Pritam"], ["Tere Vaaste", "Sachin-Jigar"]
  ],
  punjabi: [
    ["Tauba Tauba", "Karan Aujla"], ["Wavy", "Karan Aujla"], ["Softly", "Karan Aujla"],
    ["Hass Hass", "Diljit Dosanjh"], ["Lover", "Diljit Dosanjh"], ["With You", "AP Dhillon"],
    ["Excuses", "AP Dhillon"], ["Cheques", "Shubh"], ["One Love", "Shubh"],
    ["Admiring You", "Karan Aujla"], ["Brown Munde", "AP Dhillon"], ["295", "Sidhu Moose Wala"]
  ],
  dhh: [
    ["Khatta Flow", "Seedhe Maut"], ["Nanchaku", "Seedhe Maut"], ["Lukachuppi", "Seedhe Maut"],
    ["Big Dawgs", "Hanumankind"], ["No Cap", "KR$NA"], ["I Guess", "KR$NA"],
    ["3:59 AM", "DIVINE"], ["Mirchi", "DIVINE"], ["Wishes", "Hasan Raheem"],
    ["Tu Hai Kahan", "AUR"], ["Downers At Dusk", "Talha Anjum"], ["Gumaan", "Young Stunners"]
  ],
  global: [
    ["Die With A Smile", "Lady Gaga"], ["APT.", "ROSÉ"], ["Birds of a Feather", "Billie Eilish"],
    ["Espresso", "Sabrina Carpenter"], ["Ordinary", "Alex Warren"], ["Good Luck, Babe!", "Chappell Roan"],
    ["Too Sweet", "Hozier"], ["Messy", "Lola Young"], ["Beautiful Things", "Benson Boone"],
    ["Blinding Lights", "The Weeknd"], ["As It Was", "Harry Styles"], ["Greedy", "Tate McRae"]
  ],
  heartbreak: [
    ["Raanjhan", "Parampara Tandon"], ["Agar Tum Saath Ho", "Arijit Singh"], ["Channa Mereya", "Arijit Singh"],
    ["Tu Hi Haqeeqat", "Pritam"], ["Tum Ho", "Mohit Chauhan"], ["Phir Bhi Tumko Chaahunga", "Arijit Singh"],
    ["Bekhayali", "Sachet Tandon"], ["Tujhe Bhula Diya", "Vishal-Shekhar"], ["Kabira", "Pritam"],
    ["Khairiyat", "Arijit Singh"], ["Hamari Adhuri Kahani", "Arijit Singh"], ["Ae Dil Hai Mushkil", "Arijit Singh"]
  ],
  drive: [
    ["Haseen", "Talwiinder"], ["Khayaal", "Talwiinder"], ["Starboy", "The Weeknd"],
    ["After Hours", "The Weeknd"], ["Swim", "Chase Atlantic"], ["I Wanna Be Yours", "Arctic Monkeys"],
    ["Sweater Weather", "The Neighbourhood"], ["505", "Arctic Monkeys"], ["Nights", "Frank Ocean"],
    ["Night Changes", "One Direction"], ["Sajna", "Badshah"], ["Insane", "AP Dhillon"]
  ],
  hype: [
    ["Not Like Us", "Kendrick Lamar"], ["FE!N", "Travis Scott"], ["SICKO MODE", "Travis Scott"],
    ["goosebumps", "Travis Scott"], ["HUMBLE.", "Kendrick Lamar"], ["Believer", "Imagine Dragons"],
    ["Till I Collapse", "Eminem"], ["Lose Yourself", "Eminem"], ["Mask Off", "Future"],
    ["God's Plan", "Drake"], ["DNA.", "Kendrick Lamar"], ["Type Shit", "Future"]
  ],
  chill: [
    ["Blue", "yung kai"], ["Pink + White", "Frank Ocean"], ["Here With Me", "d4vd"],
    ["Sunsetz", "Cigarettes After Sex"], ["Let It Happen", "Tame Impala"], ["The Less I Know The Better", "Tame Impala"],
    ["Iktara", "Amit Trivedi"], ["Safarnama", "Lucky Ali"], ["O Sanam", "Lucky Ali"],
    ["Sham", "Amit Trivedi"], ["Khaabon Ke Parinday", "Shankar-Ehsaan-Loy"], ["Sunflower", "Post Malone"]
  ],
  nostalgia: [
    ["Zara Sa", "KK"], ["Kya Mujhe Pyaar Hai", "KK"], ["Tum Se Hi", "Mohit Chauhan"],
    ["Tera Hone Laga Hoon", "Atif Aslam"], ["Pehli Nazar Mein", "Atif Aslam"], ["Khuda Jaane", "KK"],
    ["Pee Loon", "Mohit Chauhan"], ["Ajab Si", "KK"], ["Kal Ho Naa Ho", "Sonu Nigam"],
    ["Main Agar Kahoon", "Sonu Nigam"], ["Subhanallah", "Pritam"], ["Badtameez Dil", "Pritam"]
  ],
  rnb: [
    ["Timeless", "The Weeknd"], ["Luther", "Kendrick Lamar"], ["Snooze", "SZA"],
    ["Kill Bill", "SZA"], ["Die For You", "The Weeknd"], ["Call Out My Name", "The Weeknd"],
    ["One Of The Girls", "The Weeknd"], ["Ivy", "Frank Ocean"], ["Redbone", "Childish Gambino"],
    ["Best Part", "Daniel Caesar"], ["Heartbreak Anniversary", "Giveon"], ["See You Again", "Tyler, The Creator"]
  ],
  rainy: [
    ["Baarishein", "Anuv Jain"], ["Tum Se Hi", "Mohit Chauhan"], ["Iktara", "Amit Trivedi"],
    ["Saibo", "Sachin-Jigar"], ["Bheegi Si Bhaagi Si", "Pritam"], ["Pani Da Rang", "Ayushmann Khurrana"],
    ["Raabta", "Pritam"], ["Kasoor", "Prateek Kuhad"], ["Kaise Hua", "Vishal Mishra"],
    ["Tere Bina", "A.R. Rahman"]
  ],
  villain: [
    ["Starboy", "The Weeknd"], ["The Hills", "The Weeknd"], ["Often", "The Weeknd"],
    ["Reminder", "The Weeknd"], ["Bad Guy", "Billie Eilish"], ["Do I Wanna Know?", "Arctic Monkeys"],
    ["Gangsta's Paradise", "Coolio"], ["Without Me", "Eminem"], ["No Role Modelz", "J. Cole"],
    ["MIDDLE CHILD", "J. Cole"]
  ],
  mainchar: [
    ["Espresso", "Sabrina Carpenter"], ["Levitating", "Dua Lipa"], ["Cruel Summer", "Taylor Swift"],
    ["Good Luck, Babe!", "Chappell Roan"], ["Please Please Please", "Sabrina Carpenter"], ["Paint The Town Red", "Doja Cat"],
    ["Water", "Tyla"], ["Anti-Hero", "Taylor Swift"], ["Positions", "Ariana Grande"],
    ["Starships", "Nicki Minaj"]
  ],
  sufi: [
    ["Kun Faya Kun", "A.R. Rahman"], ["Nadaan Parinde", "A.R. Rahman"], ["Arziyan", "A.R. Rahman"],
    ["Tere Bina", "A.R. Rahman"], ["Khwaja Mere Khwaja", "A.R. Rahman"], ["O Re Piya", "Rahat Fateh Ali Khan"],
    ["Afreen Afreen", "Rahat Fateh Ali Khan"], ["Tajdar-e-Haram", "Atif Aslam"], ["Maula Mere Maula", "Roopkumar Rathod"],
    ["Tere Naina", "Shafqat Amanat Ali"]
  ],
  party: [
    ["Aaj Ki Raat", "Sachin-Jigar"], ["Qatal", "Guru Randhawa"], ["Millionaire", "Yo Yo Honey Singh"],
    ["Kala Chashma", "Badshah"], ["Kar Gayi Chull", "Badshah"], ["London Thumakda", "Amit Trivedi"],
    ["Ghungroo", "Vishal-Shekhar"], ["Nashe Si Chadh Gayi", "Vishal-Shekhar"], ["Badtameez Dil", "Pritam"],
    ["Ilahi", "Pritam"]
  ],
  crush: [
    ["Tera Hone Laga Hoon", "Atif Aslam"], ["Pehli Nazar Mein", "Atif Aslam"], ["Sahiba", "Aditya Rikhari"],
    ["Nadaniyan", "Akshath"], ["Akhiyaan Gulaab", "Mitraz"], ["Gul", "Anuv Jain"],
    ["Tere Pyaar Mein", "Kaavish"], ["Raataan Lambiyan", "Jubin Nautiyal"], ["Heeriye", "Jasleen Royal"],
    ["Maula Mere", "Pritam"]
  ],
  gymdesi: [
    ["Winning Speech", "Karan Aujla"], ["Elevated", "Shubh"], ["King Shit", "Shubh"],
    ["Still Rollin", "Shubh"], ["Cheques", "Shubh"], ["The Last Ride", "Sidhu Moose Wala"],
    ["Levels", "Sidhu Moose Wala"], ["So High", "Sidhu Moose Wala"], ["Aam Jahe Munde", "Parmish Verma"],
    ["295", "Sidhu Moose Wala"]
  ],
  dreamy: [
    ["Apocalypse", "Cigarettes After Sex"], ["K.", "Cigarettes After Sex"], ["Space Song", "Beach House"],
    ["Young and Beautiful", "Lana Del Rey"], ["Summertime Sadness", "Lana Del Rey"], ["Cinnamon Girl", "Lana Del Rey"],
    ["Daddy Issues", "The Neighbourhood"], ["Softcore", "The Neighbourhood"], ["Chamber of Reflection", "Mac DeMarco"],
    ["Borderline", "Tame Impala"]
  ],
  phonk: [
    ["METAMORPHOSIS", "INTERWORLD"], ["MURDER IN MY MIND", "Kordhell"], ["RAVE", "Dxrk ダーク"],
    ["CLOSE EYES", "DVRST"], ["GHOST!", "phonk.me"], ["NEON BLADE", "MoonDeity"],
    ["SAHARA", "Hensonn"], ["VENDETTA!", "MUPP"], ["SHADOW", "ONIMXRU"],
    ["LIVE ANOTHER DAY", "Kordhell"]
  ],
  acoustic: [
    ["Cold/Mess", "Prateek Kuhad"], ["Kasoor", "Prateek Kuhad"], ["Alag Aasmaan", "Anuv Jain"],
    ["Baarishein", "Anuv Jain"], ["Faasle", "Aditya Rikhari"], ["Choo Lo", "The Local Train"],
    ["Kho Gaye Hum Kahan", "Jasleen Royal"], ["Kabira", "Pritam"], ["Ilahi", "Pritam"],
    ["Ranjha", "B Praak"]
  ],
  sunset: [
    ["End of Beginning", "Djo"], ["Golden Hour", "JVKE"], ["Heat Waves", "Glass Animals"],
    ["Daylight", "David Kushner"], ["Until I Found You", "Stephen Sanchez"], ["Dandelions", "Ruth B."],
    ["I Ain't Worried", "OneRepublic"], ["Electric Love", "BØRNS"], ["Riptide", "Vance Joy"],
    ["Counting Stars", "OneRepublic"]
  ]
};

const RADIO_ARTISTS = {
  viral: ["Karan Aujla", "Aditya Rikhari", "Anuv Jain", "Arijit Singh", "The Weeknd", "Talwiinder"],
  indie: ["Aditya Rikhari", "Anuv Jain", "Prateek Kuhad", "Mitraz", "Bayaan", "Maanu", "The Local Train", "Kaavish"],
  sad: ["Anuv Jain", "Faheem Abdullah", "Joji", "Cigarettes After Sex", "Billie Eilish", "Kushagra"],
  bollywood: ["Arijit Singh", "Pritam", "Sachin-Jigar", "Vishal Mishra", "Shreya Ghoshal", "Jubin Nautiyal"],
  punjabi: ["Karan Aujla", "Diljit Dosanjh", "AP Dhillon", "Shubh", "Sidhu Moose Wala", "Arjan Dhillon"],
  dhh: ["Seedhe Maut", "KR$NA", "DIVINE", "Talha Anjum", "Hanumankind", "Hasan Raheem", "Raftaar"],
  global: ["Billie Eilish", "Sabrina Carpenter", "Bruno Mars", "Chappell Roan", "Tate McRae", "Hozier", "Djo"],
  heartbreak: ["Arijit Singh", "Mithoon", "Vishal Mishra", "Atif Aslam", "Mohit Chauhan", "Parampara Tandon"],
  drive: ["Talwiinder", "The Weeknd", "Chase Atlantic", "Arctic Monkeys", "The Neighbourhood", "AP Dhillon"],
  hype: ["Kendrick Lamar", "Travis Scott", "Eminem", "Metro Boomin", "Future", "Drake"],
  chill: ["Tame Impala", "Frank Ocean", "Amit Trivedi", "Lucky Ali", "d4vd", "Mac DeMarco"],
  nostalgia: ["KK", "Atif Aslam", "Mohit Chauhan", "Sonu Nigam", "Pritam", "Vishal-Shekhar"],
  rnb: ["The Weeknd", "SZA", "Frank Ocean", "Daniel Caesar", "Brent Faiyaz", "Giveon"],
  rainy: ["Anuv Jain", "Mohit Chauhan", "Prateek Kuhad", "Sachin-Jigar", "Amit Trivedi"],
  villain: ["The Weeknd", "Billie Eilish", "Arctic Monkeys", "Eminem", "J. Cole"],
  mainchar: ["Sabrina Carpenter", "Dua Lipa", "Taylor Swift", "Doja Cat", "Ariana Grande", "Tyla"],
  sufi: ["A.R. Rahman", "Rahat Fateh Ali Khan", "Atif Aslam", "Shafqat Amanat Ali", "Kailash Kher"],
  party: ["Badshah", "Yo Yo Honey Singh", "Guru Randhawa", "Diljit Dosanjh", "Vishal-Shekhar"],
  crush: ["Atif Aslam", "Aditya Rikhari", "Mitraz", "Anuv Jain", "Jasleen Royal"],
  gymdesi: ["Shubh", "Karan Aujla", "Sidhu Moose Wala", "Parmish Verma", "AP Dhillon"],
  dreamy: ["Cigarettes After Sex", "Lana Del Rey", "Beach House", "The Neighbourhood", "Tame Impala"],
  phonk: ["Kordhell", "INTERWORLD", "DVRST", "MoonDeity", "Hensonn"],
  acoustic: ["Prateek Kuhad", "Anuv Jain", "Aditya Rikhari", "The Local Train", "Jasleen Royal"],
  sunset: ["JVKE", "Glass Animals", "Djo", "Stephen Sanchez", "OneRepublic", "Vance Joy"]
};

const esc = (s) => String(s || '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
const shuffle = (arr) => [...arr].sort(() => Math.random() - 0.5);
const cleanHandle = (raw) => String(raw || '').trim().replace(/^[!@]+/, '').toLowerCase().replace(/[^a-z0-9_.]/g, '');
const buzz = (ms = 12) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} };

function safeJson(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch (e) { return fallback; }
}

// Purge old v4–v9 cache keys so localStorage never bloats
function cleanupLegacyCache() {
  try {
    const dead = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && /^hangmee_v[3-9]_cache_/.test(k)) dead.push(k);
    }
    dead.forEach(k => localStorage.removeItem(k));
  } catch (e) {}
}
cleanupLegacyCache();

// ================= THROTTLED iTUNES REQUEST QUEUE (ZERO 403 RATE LIMIT) =================
const itunesMemCache = new Map();
const itunesQueue = [];
let activeFetches = 0;
let lastFetchStart = 0;

function fetchJson(url, timeoutMs = 8000) {
  if (itunesMemCache.has(url)) return Promise.resolve(itunesMemCache.get(url));
  return new Promise((resolve) => {
    itunesQueue.push({ url, timeoutMs, resolve });
    pumpFetchQueue();
  });
}

function pumpFetchQueue() {
  if (activeFetches >= 2 || !itunesQueue.length) return;
  const gap = Date.now() - lastFetchStart;
  if (gap < 170) {
    setTimeout(pumpFetchQueue, 170 - gap);
    return;
  }
  const job = itunesQueue.shift();
  if (!job) return;
  activeFetches++;
  lastFetchStart = Date.now();

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), job.timeoutMs);
  fetch(job.url, { signal: ctrl.signal })
    .then(r => (r.ok ? r.json() : null))
    .then(data => {
      if (data) {
        if (itunesMemCache.size > 160) itunesMemCache.delete(itunesMemCache.keys().next().value);
        itunesMemCache.set(job.url, data);
      }
      job.resolve(data);
    })
    .catch(() => job.resolve(null))
    .finally(() => {
      clearTimeout(timer);
      activeFetches--;
      pumpFetchQueue();
    });
}

function normalizeVibe(v) {
  if (VALID_VIBES.includes(v)) return v;
  const s = String(v || '').toLowerCase();
  if (s.includes('dhh') || s.includes('hip')) return '#DHH';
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

// ================= SEAMLESS HAND-DRAWN AVATARS (EXISTING USERS 100% PRESERVED) =================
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
const PAPER_BG = ['#f7f7f9', '#f6f3ec', '#eef3f7', '#f5eff4', '#eef5f0', '#f6f1e9', '#f0f0f8', '#f8f0ee'];

function avatarSvg(handle, seed = 0, gender = 'male') {
  const clean = cleanHandle(handle) || 'hangmee';
  const g = normalizeGender(gender);
  const rand = mulberry32(hashSeed(`hm_av_v8::${clean}::${seed || 0}::${g}`));
  const pick = (n) => Math.floor(rand() * n);

  const ink = '#0b0b0f';
  const paper = PAPER_BG[pick(PAPER_BG.length)];
  const hairIdx = pick(6);
  const eyeIdx = pick(8);
  const browIdx = pick(4);
  const mouthIdx = pick(8);
  const glassesIdx = pick(6);
  const outfitIdx = pick(6);
  const cheekIdx = pick(4);
  const accIdx = pick(4);
  const headTilt = (pick(5) - 2) * 1.1;

  let backHair = '';
  if (g === 'female') {
    if (hairIdx === 0) backHair = `<path d="M50 13 C31 13 21 26 20 46 C19 64 21 82 26 94 L74 94 C79 82 81 64 80 46 C79 26 69 13 50 13 Z" fill="${ink}"/>`;
    else if (hairIdx === 1) backHair = `<path d="M50 14 C32 14 22 26 22 45 C22 60 25 72 34 77 L66 77 C75 72 78 60 78 45 C78 26 68 14 50 14 Z" fill="${ink}"/>`;
    else if (hairIdx === 2) backHair = `<circle cx="50" cy="14" r="11" fill="${ink}"/><path d="M50 16 C33 16 25 27 25 45 C25 56 28 66 33 71 L67 71 C72 66 75 56 75 45 C75 27 67 16 50 16 Z" fill="${ink}"/>`;
    else if (hairIdx === 3) backHair = `<path d="M50 13 C31 13 22 25 21 43 C18 54 20 65 25 72 C22 79 24 88 30 93 L70 93 C76 88 78 79 75 72 C80 65 82 54 79 43 C78 25 69 13 50 13 Z" fill="${ink}"/>`;
    else if (hairIdx === 4) backHair = `<circle cx="23" cy="60" r="10.5" fill="${ink}"/><circle cx="77" cy="60" r="10.5" fill="${ink}"/><path d="M50 15 C33 15 25 26 25 44 C25 55 28 65 34 70 L66 70 C72 65 75 55 75 44 C75 26 67 15 50 15 Z" fill="${ink}"/>`;
    else backHair = `<path d="M50 14 C31 14 21 27 20 46 C19 60 22 75 29 84 L71 84 C78 75 81 60 80 46 C79 27 69 14 50 14 Z" fill="${ink}"/>`;
  } else if (g === 'other' && hairIdx < 3) {
    backHair = `<path d="M50 14 C32 14 23 26 23 45 C22 60 25 72 31 79 L69 79 C75 72 78 60 77 45 C77 26 68 14 50 14 Z" fill="${ink}"/>`;
  } else if (g === 'male' && hairIdx === 4) {
    backHair = `<path d="M50 14 C33 14 24 26 24 44 C23 56 26 67 31 73 L69 73 C74 67 77 56 76 44 C76 26 67 14 50 14 Z" fill="${ink}"/>`;
  }

  let outfit = '';
  if (outfitIdx === 0) outfit = `<path d="M18 102 C20 82 32 76 50 76 C68 76 80 82 82 102 Z" fill="${ink}"/><path d="M39 77 Q50 86 61 77" fill="none" stroke="${paper}" stroke-width="2.4" stroke-linecap="round"/><line x1="44" y1="84" x2="44" y2="95" stroke="${paper}" stroke-width="2" stroke-linecap="round"/><line x1="56" y1="84" x2="56" y2="95" stroke="${paper}" stroke-width="2" stroke-linecap="round"/>`;
  else if (outfitIdx === 1) outfit = `<path d="M18 102 C20 82 32 76 50 76 C68 76 80 82 82 102 Z" fill="${paper}" stroke="${ink}" stroke-width="3"/><path d="M39 77 Q50 85 61 77" fill="none" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/>`;
  else if (outfitIdx === 2) outfit = `<path d="M18 102 C20 82 32 76 50 76 C68 76 80 82 82 102 Z" fill="${paper}" stroke="${ink}" stroke-width="3"/><line x1="25" y1="88" x2="75" y2="88" stroke="${ink}" stroke-width="2.4"/><line x1="21" y1="95" x2="79" y2="95" stroke="${ink}" stroke-width="2.4"/>`;
  else if (outfitIdx === 3) outfit = `<path d="M18 102 C20 82 32 76 50 76 C68 76 80 82 82 102 Z" fill="${ink}"/><path d="M41 76 L50 98 L59 76 Z" fill="${paper}"/>`;
  else if (outfitIdx === 4) outfit = `<path d="M18 102 C20 82 32 76 50 76 C68 76 80 82 82 102 Z" fill="${ink}"/><rect x="42" y="70" width="16" height="10" rx="3" fill="${ink}"/>`;
  else outfit = `<path d="M18 102 C20 82 32 76 50 76 C68 76 80 82 82 102 Z" fill="${paper}" stroke="${ink}" stroke-width="3"/><path d="M41 76 L47 85 L50 79 L53 85 L59 76" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/>`;

  const neck = `<path d="M43 68 L43 79 Q50 83 57 79 L57 68 Z" fill="${paper}" stroke="${ink}" stroke-width="2.8" stroke-linejoin="round"/>`;
  const ears = `<path d="M30 46 C25 46 25 57 31 58" fill="${paper}" stroke="${ink}" stroke-width="2.8" stroke-linecap="round"/><path d="M70 46 C75 46 75 57 69 58" fill="${paper}" stroke="${ink}" stroke-width="2.8" stroke-linecap="round"/>`;
  const earrings = (accIdx === 0 && g !== 'male') || accIdx === 1
    ? `<circle cx="28.5" cy="59.5" r="2.1" fill="${ink}"/><circle cx="71.5" cy="59.5" r="2.1" fill="${ink}"/>`
    : '';
  const head = `<path d="M30 42 C30 62 38 73 50 74 C62 73 70 62 70 42 C70 28 62 22 50 22 C38 22 30 28 30 42 Z" fill="${paper}" stroke="${ink}" stroke-width="2.8" stroke-linejoin="round"/>`;

  let frontHair = '';
  if (g === 'female') {
    if (hairIdx === 0) frontHair = `<path d="M27 48 C26 27 36 16 50 16 C64 16 74 27 73 48 C70 38 64 31 52 29 L50 35 L48 29 C36 31 30 38 27 48 Z" fill="${ink}"/>`;
    else if (hairIdx === 1) frontHair = `<path d="M27 46 C26 26 36 16 50 16 C64 16 74 26 73 46 C69 36 64 34 59 36 L55 31 L50 36 L45 31 L41 36 C36 34 31 36 27 46 Z" fill="${ink}"/>`;
    else if (hairIdx === 2) frontHair = `<path d="M27 48 C26 27 36 16 50 16 C64 16 74 27 73 48 C69 35 60 28 45 31 C36 34 31 40 27 48 Z" fill="${ink}"/>`;
    else if (hairIdx === 3) frontHair = `<path d="M26 49 C25 27 35 15 50 15 C65 15 75 27 74 49 C69 37 62 32 54 35 C49 27 43 33 38 37 C32 34 29 40 26 49 Z" fill="${ink}"/>`;
    else if (hairIdx === 4) frontHair = `<path d="M27 47 C27 26 36 16 50 16 C64 16 73 26 73 47 C68 35 61 30 50 30 C39 30 32 35 27 47 Z" fill="${ink}"/>`;
    else frontHair = `<path d="M26 48 C24 30 31 17 44 15 C51 13 60 14 66 19 C74 24 76 36 74 48 C69 37 61 32 53 35 C48 29 41 31 36 36 C31 34 28 40 26 48 Z" fill="${ink}"/>`;
  } else {
    if (hairIdx === 0) frontHair = `<path d="M27 46 C20 39 22 26 30 21 C33 13 44 10 51 13 C60 10 70 15 71 23 C78 28 78 40 73 46 C69 36 63 32 57 35 C53 28 46 28 42 35 C36 31 31 36 27 46 Z" fill="${ink}"/>`;
    else if (hairIdx === 1) frontHair = `<path d="M27 45 C24 30 30 16 46 14 C61 12 73 21 74 36 C75 41 74 44 72 46 C68 36 61 31 51 32 C44 35 37 38 32 37 C29 40 28 43 27 45 Z" fill="${ink}"/>`;
    else if (hairIdx === 2) frontHair = `<path d="M27 46 C25 27 34 15 50 15 C66 15 75 27 73 46 C68 35 61 29 52 31 L50 38 L48 31 C39 29 32 35 27 46 Z" fill="${ink}"/>`;
    else if (hairIdx === 3) frontHair = `<path d="M27 44 C26 26 35 15 50 15 C65 15 74 26 73 44 C68 35 61 32 55 35 L50 29 L45 35 C39 32 32 35 27 44 Z" fill="${ink}"/>`;
    else if (hairIdx === 4) frontHair = `<path d="M26 47 C22 35 25 22 34 18 C39 11 50 11 57 15 C66 12 74 19 75 29 C78 36 76 43 73 47 C68 36 62 32 56 35 C51 29 45 31 40 36 C34 32 29 38 26 47 Z" fill="${ink}"/>`;
    else frontHair = `<path d="M27 43 C26 26 35 16 50 16 C65 16 74 26 73 43 C68 33 60 28 50 28 C40 28 32 33 27 43 Z" fill="${ink}"/>`;
  }

  let brows = '';
  if (browIdx === 0) brows = `<path d="M36 42 Q41 39.5 46 42" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/><path d="M54 42 Q59 39.5 64 42" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/>`;
  else if (browIdx === 1) brows = `<line x1="36" y1="41" x2="45" y2="41.5" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/><line x1="55" y1="41.5" x2="64" y2="41" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/>`;
  else if (browIdx === 2) brows = `<path d="M36 42 Q41 38 45 41" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/><path d="M55 41 Q59 40 64 42" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/>`;
  else brows = `<path d="M36 41 Q41 43 45 41.5" fill="none" stroke="${ink}" stroke-width="2.3" stroke-linecap="round"/><path d="M55 41.5 Q59 43 64 41" fill="none" stroke="${ink}" stroke-width="2.3" stroke-linecap="round"/>`;

  let eyes = '';
  if (eyeIdx === 0) eyes = `<path d="M36 49 Q41 45 46 49" fill="none" stroke="${ink}" stroke-width="2.3" stroke-linecap="round"/><circle cx="41" cy="50.5" r="2.7" fill="${ink}"/><path d="M54 49 Q59 45 64 49" fill="none" stroke="${ink}" stroke-width="2.3" stroke-linecap="round"/><circle cx="59" cy="50.5" r="2.7" fill="${ink}"/>`;
  else if (eyeIdx === 1) eyes = `<circle cx="41" cy="49.5" r="2.8" fill="${ink}"/><circle cx="59" cy="49.5" r="2.8" fill="${ink}"/>`;
  else if (eyeIdx === 2) eyes = `<path d="M37 50 Q41 46 45 50" fill="none" stroke="${ink}" stroke-width="2.5" stroke-linecap="round"/><path d="M55 50 Q59 46 63 50" fill="none" stroke="${ink}" stroke-width="2.5" stroke-linecap="round"/>`;
  else if (eyeIdx === 3) eyes = `<line x1="37" y1="48" x2="45" y2="48" stroke="${ink}" stroke-width="2.3" stroke-linecap="round"/><circle cx="41" cy="50.5" r="2.2" fill="${ink}"/><line x1="55" y1="48" x2="63" y2="48" stroke="${ink}" stroke-width="2.3" stroke-linecap="round"/><circle cx="59" cy="50.5" r="2.2" fill="${ink}"/>`;
  else if (eyeIdx === 4) eyes = `<circle cx="41" cy="49.5" r="2.8" fill="${ink}"/><path d="M55 50 Q59 46.5 63 50" fill="none" stroke="${ink}" stroke-width="2.5" stroke-linecap="round"/>`;
  else if (eyeIdx === 5) eyes = `<ellipse cx="41" cy="49.5" rx="2.4" ry="3.2" fill="${ink}"/><circle cx="40.2" cy="48.4" r="0.9" fill="${paper}"/><ellipse cx="59" cy="49.5" rx="2.4" ry="3.2" fill="${ink}"/><circle cx="58.2" cy="48.4" r="0.9" fill="${paper}"/>`;
  else if (eyeIdx === 6) eyes = `<path d="M36 48 Q41 52 46 48" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/><path d="M54 48 Q59 52 64 48" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/>`;
  else eyes = `<rect x="38.5" y="47" width="5" height="5" rx="2.2" fill="${ink}"/><rect x="56.5" y="47" width="5" height="5" rx="2.2" fill="${ink}"/>`;

  let glasses = '';
  if (glassesIdx === 0) glasses = `<rect x="33.5" y="44.5" width="14.5" height="10.5" rx="3.2" fill="none" stroke="${ink}" stroke-width="2.2"/><rect x="52" y="44.5" width="14.5" height="10.5" rx="3.2" fill="none" stroke="${ink}" stroke-width="2.2"/><line x1="48" y1="49" x2="52" y2="49" stroke="${ink}" stroke-width="2.2"/>`;
  else if (glassesIdx === 1) glasses = `<circle cx="40.8" cy="49.5" r="6.8" fill="none" stroke="${ink}" stroke-width="2.2"/><circle cx="59.2" cy="49.5" r="6.8" fill="none" stroke="${ink}" stroke-width="2.2"/><line x1="47.6" y1="49.5" x2="52.4" y2="49.5" stroke="${ink}" stroke-width="2.2"/>`;
  else if (glassesIdx === 2) glasses = `<rect x="33" y="45" width="15" height="9.5" rx="3" fill="${ink}"/><rect x="52" y="45" width="15" height="9.5" rx="3" fill="${ink}"/><line x1="48" y1="48.5" x2="52" y2="48.5" stroke="${ink}" stroke-width="2.4"/>`;

  const nose = `<path d="M50 50.5 L49.5 56.5" fill="none" stroke="${ink}" stroke-width="2.2" stroke-linecap="round"/>`;
  let cheek = '';
  if (cheekIdx === 0) cheek = `<line x1="34" y1="57" x2="35.5" y2="59.5" stroke="${ink}" stroke-width="1.8" stroke-linecap="round"/><line x1="37.5" y1="57" x2="39" y2="59.5" stroke="${ink}" stroke-width="1.8" stroke-linecap="round"/><line x1="61" y1="57" x2="62.5" y2="59.5" stroke="${ink}" stroke-width="1.8" stroke-linecap="round"/><line x1="64.5" y1="57" x2="66" y2="59.5" stroke="${ink}" stroke-width="1.8" stroke-linecap="round"/>`;
  else if (cheekIdx === 1) cheek = `<circle cx="35" cy="58" r="1.1" fill="${ink}"/><circle cx="38" cy="59.5" r="1.1" fill="${ink}"/><circle cx="62" cy="59.5" r="1.1" fill="${ink}"/><circle cx="65" cy="58" r="1.1" fill="${ink}"/>`;
  else if (cheekIdx === 2) cheek = `<circle cx="61.5" cy="60.5" r="1.3" fill="${ink}"/>`;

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
function buildInitialVibeScores() {
  const s = {};
  for (const c of VIBE_CATS) s[c] = 3.0;
  const hr = new Date().getHours();
  s.viral = 5.5;
  if (hr >= 22 || hr < 5) {
    s.sad += 4.5; s.drive += 4; s.indie += 3.5; s.rnb += 3; s.dreamy += 2.5; s.heartbreak += 2;
  } else if (hr >= 5 && hr < 11) {
    s.chill += 4; s.acoustic += 3.5; s.indie += 3; s.gymdesi += 2.5; s.hype += 2.5; s.sufi += 2;
  } else if (hr >= 11 && hr < 17) {
    s.global += 4; s.bollywood += 3.5; s.mainchar += 3; s.crush += 2.5; s.sunset += 2;
  } else {
    s.punjabi += 4; s.dhh += 3.5; s.sunset += 3.5; s.party += 3; s.indie += 2.5; s.bollywood += 2.5;
  }
  return s;
}

let me = safeJson('hangmee_v2_me', null);
let activeView = 'jams';
let currentMood = 'trending';
let vibeScores = { ...buildInitialVibeScores(), ...safeJson('hangmee_vibe_v10', safeJson('hangmee_vibe_v9', {})) };
let likedArtistsByCat = safeJson('hangmee_liked_artists_v9', {});
let viralDeck = [];
let viralCursor = 0;
let poolCursors = {};
let radioCursors = {};
let shuffledPools = {};
let communityDrops = [];
let dropCursor = 0;
let chartCountries = ['in', 'us', 'gb', 'ae', 'au', 'ca'];
let chartCountryIdx = 0;
let loadSeq = 0;
let playToken = 0;
let slideStartTime = 0;
let slideSettleTimer = null;
let consecutiveFastSkips = 0;
let consecutiveAudioErrors = 0;
let activeAmbientSlot = 'a';
let isRefreshing = false;
let isDropping = false;
let brandTapTimer = null;
let jamsNavTapTimer = null;
let vibeSyncTimer = null;
let lastMoodBarSig = '';

// Desktop trackpad inertia state
let wheelLocked = false;
let wheelReleaseTimer = null;
let wheelAcc = 0;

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
let crewLinks = [];
let userProfileCache = new Map();
let activeCrewTab = 'radar';
let viewedUser = null;
let lastSearchResults = [];
let activeChat = null;
let activeChatMsgCount = 0;
let activeChatRevealed = false;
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
let handlingPopstate = false;

const audio = document.getElementById('audio');
const audioPreload = document.getElementById('audio-preload');

// Inline SVGs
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
const miniPlaySvg = `<svg width="14" height="14" viewBox="0 0 24 24" fill="#fff"><polygon points="6 4 20 12 6 20 6 4"/></svg>`;
const miniPauseSvg = `<svg width="14" height="14" viewBox="0 0 24 24" fill="#fff"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>`;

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
function inferVibeCat(t) {
  const g = String(t?.primaryGenreName || '').toLowerCase();
  const a = String(t?.artistName || '').toLowerCase();
  if (/hip-hop|rap/.test(g)) return /seedhe|kr\$na|divine|talha|hanumankind|raftaar|stan|emiway|karma/.test(a) ? 'dhh' : 'hype';
  if (/r&b|soul/.test(g)) return 'rnb';
  if (/punjabi/.test(g) || /aujla|diljit|dhillon|shubh|moose|talwiinder/.test(a)) return 'punjabi';
  if (/bollywood|indian/.test(g) || /arijit|pritam|sachin|vishal|shreya|atif|kk|mohit/.test(a)) return 'bollywood';
  if (/indie|alternative|singer/.test(g) || /anuv|rikhari|kuhad|bayaan|maanu|mitraz/.test(a)) return 'indie';
  if (/electronic|dance/.test(g)) return 'party';
  return 'global';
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

// ================= PWA SERVICE WORKER, OFFLINE BAR & MOBILE KEYBOARD GUARD =================
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

function updateOnlineBar() {
  document.getElementById('offline-bar')?.classList.toggle('show', !navigator.onLine);
}
window.addEventListener('online', () => { updateOnlineBar(); showToast('Back online'); });
window.addEventListener('offline', updateOnlineBar);
updateOnlineBar();

if (isMobile) {
  document.addEventListener('focusin', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
      document.body.classList.add('kb-open');
    }
  });
  document.addEventListener('focusout', () => {
    setTimeout(() => {
      const tag = document.activeElement?.tagName;
      if (tag !== 'INPUT' && tag !== 'TEXTAREA') document.body.classList.remove('kb-open');
    }, 120);
  });
}

// ================= ANDROID BACK BUTTON (POPSTATE NAVIGATION) =================
function pushNavState(tag) {
  if (handlingPopstate) return;
  try { history.pushState({ hm: tag, t: Date.now() }, ''); } catch (e) {}
}

window.addEventListener('popstate', () => {
  handlingPopstate = true;
  try {
    const prof = document.getElementById('profile-sheet');
    if (prof?.classList.contains('open')) {
      tryCloseProfile();
      return;
    }
    const openOverlay = [...document.querySelectorAll('.sheet-bg.open')].find(s => s.id !== 'auth-modal');
    if (openOverlay) {
      openOverlay.classList.remove('open');
      if (openOverlay.id === 'chat-sheet') activeChat = null;
      return;
    }
    if (activeView !== 'jams') {
      switchView('jams', true);
    }
  } finally {
    handlingPopstate = false;
  }
});

// ================= SEAMLESS DUAL-LAYER COVER BLUR =================
function setAmbientCover(url) {
  const a = document.getElementById('ambient-a');
  const b = document.getElementById('ambient-b');
  if (!a || !b) return;
  const cleanUrl = (url || '').replace(/"/g, '');
  const nextSlot = activeAmbientSlot === 'a' ? 'b' : 'a';
  const nextEl = nextSlot === 'a' ? a : b;
  const curEl = nextSlot === 'a' ? b : a;
  nextEl.style.backgroundImage = cleanUrl ? `url("${cleanUrl}")` : 'none';
  nextEl.classList.add('active');
  curEl.classList.remove('active');
  activeAmbientSlot = nextSlot;
}

// ================= MINI PLAYER + MEDIA SESSION LOCK SCREEN CONTROLS =================
function updateMiniPlayer() {
  const bar = document.getElementById('mini-player');
  if (!bar) return;
  const t = tracks[currentIdx];
  const shouldShow = activeView !== 'jams' && !!t;
  bar.classList.toggle('show', shouldShow);
  if (!t) return;

  const art = document.getElementById('mp-mini-art');
  const nextSrc = t.artSmall || t.art || '';
  if (art && art.getAttribute('src') !== nextSrc) art.src = nextSrc;
  document.getElementById('mp-mini-title').textContent = t.title;
  document.getElementById('mp-mini-artist').textContent = t.artist;
  const playBtn = document.getElementById('mp-mini-play');
  if (playBtn) playBtn.innerHTML = (audio.paused || isMuted) ? miniPlaySvg : miniPauseSvg;
  const muteBtn = document.getElementById('mp-mini-mute');
  if (muteBtn) {
    muteBtn.innerHTML = isMuted ? mutedSvg : soundSvg;
    muteBtn.classList.toggle('active', !isMuted);
  }
}

function updateMediaSession(t) {
  if (!('mediaSession' in navigator) || !t) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: t.title,
      artist: t.artist,
      album: 'hangmee',
      artwork: t.art ? [{ src: t.art, sizes: '600x600', type: 'image/jpeg' }] : []
    });
    navigator.mediaSession.setActionHandler('play', () => {
      if (isMuted) toggleMute();
      else audio.play().catch(() => {});
    });
    navigator.mediaSession.setActionHandler('pause', () => audio.pause());
    navigator.mediaSession.setActionHandler('previoustrack', () => stepFeed(-1));
    navigator.mediaSession.setActionHandler('nexttrack', () => stepFeed(1));
  } catch (e) {}
}

// ================= FULL-SCREEN TAB NAVIGATION & CLEAN DOUBLE-TAP REFRESH =================
window.switchView = (viewName, skipPush = false) => {
  closeOverlays();
  const prevView = activeView;
  activeView = viewName;
  ['jams', 'crew', 'roast', 'drop'].forEach(v => {
    document.getElementById(`view-${v}`)?.classList.toggle('active', v === viewName);
  });
  document.getElementById('nav-feed')?.classList.toggle('active', viewName === 'jams');
  document.getElementById('nav-crew')?.classList.toggle('active', viewName === 'crew');
  document.getElementById('nav-roast')?.classList.toggle('active', viewName === 'roast');
  document.getElementById('nav-drop')?.classList.toggle('active', viewName === 'drop');
  document.getElementById('desk-nav')?.classList.toggle('hidden', viewName !== 'jams');
  updateMiniPlayer();

  if (!skipPush && prevView === 'jams' && viewName !== 'jams') pushNavState(`view:${viewName}`);

  if (viewName === 'crew') {
    if (getIncomingPings().length > 0 && activeCrewTab === 'radar') switchCrewTab('crew');
    else renderCrewSheet();
  }
  if (viewName === 'roast') {
    updateRoast();
    renderVibeDna();
  }
};

window.closeOverlays = () => {
  document.querySelectorAll('.sheet-bg').forEach(s => {
    if (s.id !== 'auth-modal' && s.id !== 'profile-sheet') s.classList.remove('open');
  });
  activeChat = null;
};
window.bgCloseOverlay = (e, id) => {
  if (e.target.id === id) {
    document.getElementById(id)?.classList.remove('open');
    if (id === 'chat-sheet') activeChat = null;
  }
};

async function triggerFullFeedRefresh() {
  if (isRefreshing) return;
  isRefreshing = true;
  buzz(18);
  const pill = document.getElementById('refresh-pill');
  pill?.classList.add('show');

  try { localStorage.removeItem(`hangmee_v10_cache_${currentMood}`); } catch (e) {}
  recentHistory = recentHistory.slice(0, 12);
  resetDecks();
  renderMoodBar();

  await loadInitialFeed(true);
  resetFeedScrollTop();
  setTimeout(() => {
    pill?.classList.remove('show');
    isRefreshing = false;
    showToast('Fresh vibe feed loaded');
  }, 420);
}

// Debounced single-tap vs double-tap (zero scroll-vs-refresh clash!)
window.handleBrandTap = () => {
  if (brandTapTimer) {
    clearTimeout(brandTapTimer);
    brandTapTimer = null;
    if (activeView !== 'jams') switchView('jams');
    triggerFullFeedRefresh();
  } else {
    brandTapTimer = setTimeout(() => {
      brandTapTimer = null;
      if (activeView !== 'jams') switchView('jams');
      else document.getElementById('feed').scrollTo({ top: 0, behavior: 'smooth' });
    }, 250);
  }
};

window.handleJamsNavTap = () => {
  if (activeView !== 'jams') {
    switchView('jams');
    return;
  }
  if (jamsNavTapTimer) {
    clearTimeout(jamsNavTapTimer);
    jamsNavTapTimer = null;
    triggerFullFeedRefresh();
  } else {
    jamsNavTapTimer = setTimeout(() => {
      jamsNavTapTimer = null;
      document.getElementById('feed').scrollTo({ top: 0, behavior: 'smooth' });
    }, 250);
  }
};

// ================= PRO ADAPTIVE ALGO + DIFFED 24-MOOD BAR =================
function seedVibeScoresFromProfile(vibeTag) {
  const base = buildInitialVibeScores();
  const v = normalizeVibe(vibeTag);
  if (v === '#2AMSad') { base.sad += 6; base.heartbreak += 5; base.rainy += 4; base.indie += 3; }
  else if (v === '#Punjabi') { base.punjabi += 6; base.gymdesi += 5; base.party += 3; base.drive += 3; }
  else if (v === '#Indie') { base.indie += 6; base.acoustic += 4; base.crush += 4; base.chill += 3; }
  else if (v === '#DHH') { base.dhh += 6; base.hype += 4; base.gymdesi += 4; base.villain += 3; }
  else { base.drive += 5; base.rnb += 4; base.dreamy += 4; base.indie += 3; }
  return base;
}

function getRankedVibes() {
  return [...VIBE_CATS].sort((a, b) => (vibeScores[b] || 0) - (vibeScores[a] || 0));
}
function getTopVibeCat() {
  return getRankedVibes()[0] || 'indie';
}
function getWeightedVibeOrder() {
  return [...VIBE_CATS].sort((a, b) => ((vibeScores[b] || 0) + Math.random() * 2.2) - ((vibeScores[a] || 0) + Math.random() * 2.2));
}

function getVisibleMoodCats() {
  const ranked = getRankedVibes();
  const active = [];
  for (const cat of ranked) {
    if (active.length >= 8) break;
    if ((vibeScores[cat] || 0) >= 2.0) active.push(cat);
  }
  const topNeighbors = MOOD_NEIGHBORS[ranked[0]] || [];
  for (const n of topNeighbors) {
    if (active.length >= 10) break;
    if (!active.includes(n) && (vibeScores[n] || 0) >= 1.5) active.push(n);
  }
  if (MOOD_DEFS[currentMood] && !active.includes(currentMood)) active.unshift(currentMood);
  return active;
}

// Smart diffed mood bar: never wipes innerHTML unless mood list actually changes!
function renderMoodBar() {
  const bar = document.getElementById('mood-bar');
  if (!bar) return;
  const visible = getVisibleMoodCats();
  const topCat = getTopVibeCat();
  const listSig = visible.join(',');

  if (listSig === lastMoodBarSig && bar.children.length > 0) {
    bar.querySelectorAll('.mood-pill').forEach(btn => {
      const m = btn.dataset.mood;
      btn.classList.toggle('active', m === currentMood);
      btn.classList.toggle('fav-mood', m === topCat);
    });
    return;
  }

  lastMoodBarSig = listSig;
  const pills = [
    { id: 'trending', label: 'For You', fav: false },
    ...visible.map(cat => ({ id: cat, label: MOOD_DEFS[cat].label, fav: cat === topCat })),
    { id: 'drops', label: 'Drops', fav: false }
  ];
  const prevScroll = bar.scrollLeft;
  bar.innerHTML = pills.map(p =>
    `<button class="mood-pill ${currentMood === p.id ? 'active' : ''} ${p.fav ? 'fav-mood' : ''}" data-mood="${p.id}" onclick="selectMood('${p.id}', this)">${esc(p.label)}</button>`
  ).join('');
  bar.scrollLeft = prevScroll;

  const countEl = document.getElementById('algo-mood-count');
  if (countEl) countEl.textContent = `${visible.length} ACTIVE · ${VIBE_CATS.length} TOTAL`;
}

function renderVibeDna() {
  const ranked = getRankedVibes().slice(0, 6);
  const total = Math.max(1, ranked.reduce((sum, c) => sum + Math.max(0.5, vibeScores[c] || 0), 0));
  const html = ranked.map((cat, idx) => {
    const pct = Math.round((Math.max(0.5, vibeScores[cat] || 0) / total) * 100);
    return `
      <div class="dna-row ${idx === 0 ? 'top' : ''}">
        <span class="dna-label">${esc(MOOD_DEFS[cat].label)}</span>
        <div class="dna-track"><div class="dna-fill" style="width:${pct}%"></div></div>
        <span class="dna-pct">${pct}%</span>
      </div>
    `;
  }).join('');

  const pEl = document.getElementById('vibe-dna-profile');
  const rEl = document.getElementById('vibe-dna-roast');
  if (pEl) pEl.innerHTML = html;
  if (rEl) rEl.innerHTML = html;
}

function scheduleVibeCloudSync() {
  if (!me) return;
  clearTimeout(vibeSyncTimer);
  vibeSyncTimer = setTimeout(() => {
    if (!me) return;
    const compact = {};
    for (const c of VIBE_CATS) compact[c] = Math.round((vibeScores[c] || 3) * 10) / 10;
    updateDoc(doc(db, 'users', me.handle), { vibeScores: compact, topVibe: getTopVibeCat() }).catch(() => {});
  }, 10000);
}

window.resetVibeAlgo = () => {
  vibeScores = buildInitialVibeScores();
  likedArtistsByCat = {};
  localStorage.setItem('hangmee_vibe_v10', JSON.stringify(vibeScores));
  localStorage.setItem('hangmee_liked_artists_v9', '{}');
  scheduleVibeCloudSync();
  lastMoodBarSig = '';
  renderMoodBar();
  renderVibeDna();
  updateRoast();
  showToast('Algo reset to fresh state');
};

function rememberLikedArtist(cat, artist) {
  const clean = cleanArtistName(artist);
  if (!clean || clean.length < 2 || !MOOD_DEFS[cat]) return;
  const list = likedArtistsByCat[cat] || [];
  likedArtistsByCat[cat] = [clean, ...list.filter(a => a.toLowerCase() !== clean.toLowerCase())].slice(0, 8);
  localStorage.setItem('hangmee_liked_artists_v9', JSON.stringify(likedArtistsByCat));
}

function recordVibeSignal(cat, delta, artist = '') {
  if (!MOOD_DEFS[cat]) return;
  const prevTop = getTopVibeCat();
  const prevVisible = getVisibleMoodCats();

  for (const c of VIBE_CATS) {
    vibeScores[c] = Math.max(0.5, (vibeScores[c] || 3) * 0.985);
  }
  vibeScores[cat] = Math.max(0.5, Math.min(60, (vibeScores[cat] || 3) + delta));

  const neighbors = MOOD_NEIGHBORS[cat] || [];
  const ripple = delta > 0 ? delta * 0.28 : delta * 0.2;
  for (const n of neighbors) {
    vibeScores[n] = Math.max(0.5, Math.min(60, (vibeScores[n] || 3) + ripple));
  }

  localStorage.setItem('hangmee_vibe_v10', JSON.stringify(vibeScores));
  if (delta >= 5 && artist) rememberLikedArtist(cat, artist);

  const newTop = getTopVibeCat();
  const newVisible = getVisibleMoodCats();
  renderMoodBar();
  renderVibeDna();

  const newlyAdded = newVisible.find(m => !prevVisible.includes(m));
  if (newTop !== prevTop && delta > 0) {
    showToast(`Feed tuned → ${MOOD_DEFS[newTop].label}`);
  } else if (newlyAdded && delta > 0) {
    showToast(`Unlocked mood: ${MOOD_DEFS[newlyAdded].label}`);
  }

  if (currentMood === 'trending' && delta >= 6 && !isLoadingMore && tracks.length - currentIdx < 8) {
    loadMoreTracks(cat);
  }
  scheduleVibeCloudSync();
}

// ================= LIVE USER PROFILE CACHE (FRESH AVATARS IN CREW & CHATS) =================
function fetchFreshProfile(handle) {
  const h = cleanHandle(handle);
  if (!h || userProfileCache.has(h)) return;
  userProfileCache.set(h, null); // in-flight sentinel
  getDoc(doc(db, 'users', h)).then(snap => {
    if (snap.exists()) {
      userProfileCache.set(h, snap.data());
      if (activeView === 'crew') renderCrewSheet();
    }
  }).catch(() => {});
}
function getFreshAvatarMeta(handle, fallbackSeed = 0, fallbackGender = 'male', fallbackCity = 'India') {
  const cached = userProfileCache.get(cleanHandle(handle));
  if (cached) {
    return {
      seed: Number(cached.avatarSeed ?? fallbackSeed),
      gender: normalizeGender(cached.gender || fallbackGender),
      city: cached.city || fallbackCity
    };
  }
  fetchFreshProfile(handle);
  return { seed: Number(fallbackSeed || 0), gender: normalizeGender(fallbackGender), city: fallbackCity };
}

// ================= CREW / PINGS HELPERS =================
function getCrewHandles() {
  const set = new Set();
  for (const l of crewLinks) {
    if (l.status === 'locked') {
      const other = (l.users || []).find(u => u !== me?.handle);
      if (other) set.add(other);
    }
  }
  return set;
}
function getIncomingPings() {
  return crewLinks.filter(l => l.status === 'pending' && l.to === me?.handle && !blockedUsers.has(l.from));
}
function getCrewLinkWith(otherHandle) {
  return crewLinks.find(l => (l.users || []).includes(otherHandle));
}

function updateCrewBadges() {
  const unreadChats = matches.filter(m =>
    m.lastMsgAt && m.lastSender && m.lastSender !== me?.handle && m.lastMsgAt > (lastReadMap[m.roomId] || 0)
  ).length;
  const pingsCnt = getIncomingPings().length;
  const total = unreadChats + pingsCnt;

  const dockBadge = document.getElementById('crew-badge');
  if (dockBadge) {
    dockBadge.textContent = total > 0 ? total : '';
    dockBadge.classList.toggle('show', total > 0);
  }
  const pingsBadge = document.getElementById('pings-count-badge');
  if (pingsBadge) {
    pingsBadge.textContent = pingsCnt;
    pingsBadge.style.display = pingsCnt > 0 ? 'inline-flex' : 'none';
  }
}

window.switchCrewTab = (tab) => {
  activeCrewTab = tab;
  ['radar', 'chats', 'crew'].forEach(t => {
    document.getElementById(`ctab-${t}`)?.classList.toggle('active', t === tab);
    const panel = document.getElementById(`cpanel-${t}`);
    if (panel) panel.style.display = t === tab ? 'block' : 'none';
  });
  renderCrewSheet();
};

function computeCandidatePriority(other) {
  let score = 0;
  const myG = normalizeGender(me?.gender);
  const theirG = normalizeGender(other.gender);
  if ((myG === 'male' && theirG === 'female') || (myG === 'female' && theirG === 'male')) score += 55;
  else if (myG === 'other' || theirG === 'other') score += 28;
  const myTop = getTopVibeCat();
  if (other.topVibe && other.topVibe === myTop) score += 24;
  else if (other.topVibe && MOOD_DEFS[other.topVibe]?.cluster === MOOD_DEFS[myTop]?.cluster) score += 14;
  if (other.vibe && normalizeVibe(other.vibe) === normalizeVibe(me?.vibe)) score += 12;
  if (other.city && me?.city && other.city.toLowerCase() === me.city.toLowerCase()) score += 8;
  return score;
}

function computeMatchPercent(otherHandle, otherVibe, otherTopVibe, otherGender, seedText = '') {
  let pct = 78;
  const myG = normalizeGender(me?.gender);
  const theirG = normalizeGender(otherGender);
  if ((myG === 'male' && theirG === 'female') || (myG === 'female' && theirG === 'male')) pct += 7;
  if (otherTopVibe && otherTopVibe === getTopVibeCat()) pct += 7;
  if (otherVibe && normalizeVibe(otherVibe) === normalizeVibe(me?.vibe)) pct += 4;
  pct += (hashSeed(`${me?.handle}_${otherHandle}_${seedText}`) % 4);
  return Math.min(99, pct);
}

function updateStreak() {
  const today = new Date().toISOString().slice(0, 10);
  const yest = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const saved = safeJson('hangmee_streak', { date: '', count: 0 });
  if (saved.date === today) streakCount = Math.max(1, saved.count);
  else if (saved.date === yest) {
    streakCount = (saved.count || 0) + 1;
    localStorage.setItem('hangmee_streak', JSON.stringify({ date: today, count: streakCount }));
  } else {
    streakCount = 1;
    localStorage.setItem('hangmee_streak', JSON.stringify({ date: today, count: 1 }));
  }
}

// ================= AUDIO, SAFE ERROR GUARD & TRACKPAD INERTIA FIX =================
audio.addEventListener('play', () => {
  consecutiveAudioErrors = 0;
  if (!audio.muted) document.body.classList.add('is-playing');
  updateMiniPlayer();
});
audio.addEventListener('pause', () => {
  document.body.classList.remove('is-playing');
  updateMiniPlayer();
});
audio.addEventListener('volumechange', () => {
  document.body.classList.toggle('is-playing', !audio.paused && !audio.muted);
  updateMiniPlayer();
});
audio.addEventListener('ended', () => {
  const cur = tracks[currentIdx];
  if (cur?.vibeCat) recordVibeSignal(cur.vibeCat, 5, cur.artist);
  if (autoNext && activeView === 'jams' && tracks.length > currentIdx + 1) stepFeed(1);
  else { audio.currentTime = 0; if (!isMuted) audio.play().catch(() => {}); }
});
audio.addEventListener('timeupdate', () => {
  if (!audio.duration) return;
  const bar = document.getElementById(`prog-${currentIdx}`);
  if (bar) bar.style.width = `${(audio.currentTime / audio.duration) * 100}%`;
});
audio.addEventListener('error', () => {
  // Never cascade-skip when offline, muted, or in another tab!
  if (!navigator.onLine || activeView !== 'jams' || isMuted) return;
  consecutiveAudioErrors++;
  if (consecutiveAudioErrors <= 2 && tracks.length > currentIdx + 1) {
    stepFeed(1);
  } else {
    showToast('Preview unavailable — swipe for next jam');
  }
});

const feedEl = document.getElementById('feed');
feedEl.addEventListener('scroll', () => {
  if (tapTimer) { clearTimeout(tapTimer); tapTimer = null; }
}, { passive: true });

// Smart Laptop Trackpad Inertia Guard (1 flick = strictly 1 jam, zero double-skip!)
if (!isMobile) {
  feedEl.addEventListener('wheel', (e) => {
    if (activeView !== 'jams' || document.querySelector('.sheet-bg.open')) return;
    e.preventDefault();

    // Keep extending release timer while touchpad momentum tail is still firing
    clearTimeout(wheelReleaseTimer);
    wheelReleaseTimer = setTimeout(() => {
      wheelLocked = false;
      wheelAcc = 0;
    }, 150);

    if (wheelLocked) return;
    wheelAcc += e.deltaY;
    if (Math.abs(wheelAcc) < 38) return;

    wheelLocked = true;
    const dir = wheelAcc > 0 ? 1 : -1;
    wheelAcc = 0;
    stepFeed(dir);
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
  updateMiniPlayer();
}
updateTopToggles();

window.toggleAutoNext = () => {
  autoNext = !autoNext;
  localStorage.setItem('hangmee_autonext', autoNext ? '1' : '0');
  updateTopToggles();
  buzz(10);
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
window.onCoverErr = (img) => {
  const fb = img.dataset.fallback;
  if (fb && !img.dataset.tried) { img.dataset.tried = '1'; img.src = fb; }
  else img.style.display = 'none';
};

// ================= AUTH & PROFILE (EXISTING USERS 100% UNTOUCHED) =================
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
  buzz(10);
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
    vibeScores = seedVibeScoresFromProfile(vibe);
    localStorage.setItem('hangmee_vibe_v10', JSON.stringify(vibeScores));
    const userDoc = {
      v: 2, id: handle, handle, name, city, insta, gender, vibe, bio: '',
      avatarSeed: signupAvatarSeed, vibeScores, topVibe: getTopVibeCat(),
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
  const svg = me ? avatarSvg(me.handle, me.avatarSeed || 0, me.gender || 'male') : '';
  ['top-profile-btn', 'crew-profile-btn'].forEach(id => {
    const btn = document.getElementById(id);
    if (!btn) return;
    if (!me) { btn.style.display = 'none'; return; }
    btn.innerHTML = svg;
    btn.style.display = 'flex';
  });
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
  if (userObj.vibeScores && typeof userObj.vibeScores === 'object') {
    for (const c of VIBE_CATS) {
      if (typeof userObj.vibeScores[c] === 'number') vibeScores[c] = userObj.vibeScores[c];
    }
    localStorage.setItem('hangmee_vibe_v10', JSON.stringify(vibeScores));
  }
  likes = new Set(userObj.likes || safeJson(`hangmee_likes_${me.handle}`, []));
  replays = userObj.replays || safeJson(`hangmee_replays_${me.handle}`, {});
  if (Array.isArray(userObj.blocked)) {
    blockedUsers = new Set([...blockedUsers, ...userObj.blocked]);
    localStorage.setItem('hangmee_blocked', JSON.stringify([...blockedUsers]));
  }

  renderTopProfileAvatar();
  renderMoodBar();
  document.getElementById('auth-modal').classList.remove('open');
  if (unlockSound) { isMuted = false; audio.muted = false; updateTopToggles(); }
  startSession();

  getDoc(doc(db, 'users', me.handle)).then(snap => {
    if (!snap.exists() || !me) return;
    const d = snap.data();
    me = {
      ...me,
      name: d.name || me.name, city: d.city || me.city, insta: d.insta ?? me.insta,
      gender: normalizeGender(d.gender || me.gender), bio: d.bio ?? me.bio,
      vibe: normalizeVibe(d.vibe || me.vibe), avatarSeed: Number(d.avatarSeed ?? me.avatarSeed ?? 0)
    };
    if (d.vibeScores && typeof d.vibeScores === 'object') {
      for (const c of VIBE_CATS) {
        if (typeof d.vibeScores[c] === 'number') vibeScores[c] = d.vibeScores[c];
      }
      localStorage.setItem('hangmee_vibe_v10', JSON.stringify(vibeScores));
      renderMoodBar();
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
  closeOverlays();
  populateProfileForm();
  renderVibeDna();
  const modal = document.getElementById('profile-sheet');
  modal.classList.add('open');
  pushNavState('profile');
  const inner = modal.querySelector('.sheet');
  if (inner) inner.scrollTop = 0;
};

function populateProfileForm() {
  const normVibe = normalizeVibe(me.vibe);
  const normGender = normalizeGender(me.gender);
  editAvatarSeed = Number(me.avatarSeed || 0);
  document.getElementById('ep-avatar-preview').innerHTML = avatarSvg(me.handle, editAvatarSeed, normGender);
  document.getElementById('prof-handle-title').textContent = `!${me.handle}`;
  document.getElementById('prof-stats-sub').textContent = `Day ${streakCount} streak · ${MOOD_DEFS[getTopVibeCat()].label}`;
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
  buzz(10);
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
  me = null; likes.clear(); replays = {}; matches = []; liveStrangers = []; crewLinks = [];
  localStorage.removeItem('hangmee_v2_me');
  renderTopProfileAvatar();
  updateCrewBadges();
  updateMiniPlayer();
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

// ================= INFINITE FAMOUS/VIRAL + LIVE CHARTS + DROPS ENGINE =================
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

async function fetchCommunityDrops() {
  try {
    const snap = await getDocs(query(collection(db, 'tracks'), orderBy('createdAt', 'desc'), limit(25)));
    const crewSet = getCrewHandles();
    const list = snap.docs.map(d => {
      const x = d.data();
      const art = (x.art || '').replace('500x500', '600x600');
      const isCrew = crewSet.has(cleanHandle(x.droppedBy));
      return {
        ...x, art, docId: d.id,
        tag: isCrew ? 'CREW DROP' : 'LIVE DROP',
        isCrewDrop: isCrew, isAlgo: false,
        vibeCat: MOOD_DEFS[x.vibeCat] ? x.vibeCat : 'bollywood'
      };
    }).filter(x => x.preview && x.id && !blockedUsers.has(cleanHandle(x.droppedBy)));

    communityDrops = [...list.filter(d => d.isCrewDrop), ...list.filter(d => !d.isCrewDrop)];
    dropCursor = 0;
    return communityDrops;
  } catch (e) { return []; }
}

function weaveDropsIntoFeed(items) {
  if (!communityDrops.length || currentMood !== 'trending') return items;
  const out = [];
  for (let i = 0; i < items.length; i++) {
    out.push(items[i]);
    if ((i + 1) % 4 === 0 && dropCursor < communityDrops.length) {
      const drop = communityDrops[dropCursor++];
      if (drop && !seenTrackIds.has(drop.id)) out.push(drop);
    }
  }
  return out;
}

async function startSession() {
  resetDecks();
  renderMoodBar();
  updateRoast();
  setupObserver();
  listenFirestore();
  await loadInitialFeed();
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
  }, { root: feed, threshold: 0.65 });
}

function mapTrackObj(t, source = 'viral', vibeCat = 'indie', tag = '', isAlgo = false) {
  const rawArt = t.artworkUrl100 || '';
  const age = daysSince(t.releaseDate);
  return {
    id: String(t.trackId), title: t.trackName, artist: t.artistName,
    art: rawArt.replace('100x100bb', '600x600bb').replace('100x100', '600x600'),
    artSmall: rawArt, preview: t.previewUrl, trackViewUrl: t.trackViewUrl || '',
    releaseDate: t.releaseDate || '', ageDays: age, droppedBy: source, vibeCat,
    tag: tag || (age <= 180 ? 'NEW' : ''), isAlgo, isCrewDrop: false, likesCount: 0, replaysCount: 0
  };
}

// Accurate exact-title scoring (fixes short titles like "K.", "Blue", "Paro", "295")
async function fetchExactViralSong([title, artist], vibeCat, tag = 'VIRAL REEL', isAlgo = false) {
  const country = MOOD_DEFS[vibeCat]?.country || 'IN';
  const d = await fetchJson(`https://itunes.apple.com/search?term=${encodeURIComponent(`${title} ${artist}`)}&country=${country}&media=music&entity=song&limit=8`);
  const list = (d?.results || []).filter(r => r.previewUrl && isCleanTrack(r.trackName, r.artistName, r.primaryGenreName));
  if (!list.length) return null;

  const norm = (s) => String(s || '').toLowerCase().replace(/\(.*?\)|\[.*?\]/g, '').replace(/[^a-z0-9]/g, '');
  const tNorm = norm(title);
  const aNorm = norm(artist.split(' ')[0]);

  let best = list[0], bestScore = -1;
  for (const r of list) {
    const rt = norm(r.trackName);
    const ra = norm(r.artistName);
    let score = 0;
    if (rt === tNorm) score += 10;
    else if (tNorm.length >= 3 && rt.startsWith(tNorm)) score += 6;
    else if (tNorm.length >= 3 && rt.includes(tNorm)) score += 3;
    if (aNorm.length >= 2 && ra.includes(aNorm)) score += 6;
    if (score > bestScore) { bestScore = score; best = r; }
  }
  return mapTrackObj(best, country === 'US' ? 'global' : 'viral', vibeCat, tag, isAlgo);
}

async function fetchFamousArtistRadio(vibeCat, artistCount = 2, isAlgo = false) {
  const country = MOOD_DEFS[vibeCat]?.country || 'IN';
  const roster = RADIO_ARTISTS[vibeCat] || RADIO_ARTISTS.indie;
  const catLiked = likedArtistsByCat[vibeCat] || [];
  const chosen = [];

  if (isAlgo && catLiked.length && Math.random() < 0.5) {
    chosen.push(catLiked[Math.floor(Math.random() * catLiked.length)]);
  }
  while (chosen.length < artistCount) {
    const idx = (radioCursors[vibeCat] || 0) % roster.length;
    radioCursors[vibeCat] = idx + 1;
    const a = roster[idx];
    if (!chosen.includes(a)) chosen.push(a);
  }

  const label = MOOD_DEFS[vibeCat]?.label || 'Vibe';
  const tag = isAlgo ? `FOR YOUR ${label.toUpperCase()}` : label.toUpperCase();
  const res = await Promise.all(
    chosen.map(async artist => {
      const d = await fetchJson(`https://itunes.apple.com/search?term=${encodeURIComponent(artist)}&country=${country}&media=music&entity=song&limit=8`);
      const aNorm = primaryArtist(artist);
      const items = (d?.results || []).filter(r =>
        r.previewUrl &&
        isCleanTrack(r.trackName, r.artistName, r.primaryGenreName) &&
        primaryArtist(r.artistName).includes(aNorm.slice(0, 4))
      );
      return shuffle(items.slice(0, 5)).slice(0, 3).map(r => mapTrackObj(r, 'radio', vibeCat, tag, isAlgo));
    })
  );
  return diversifyTracks(shuffle(res.flat()), 2);
}

async function fetchCleanLiveCharts(country = 'in', count = 35, vibeCat = 'viral') {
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
    const inferredCat = /hip-hop|rap/i.test(genre) ? (country === 'in' ? 'dhh' : 'hype') : (country !== 'in' ? 'global' : vibeCat);
    out.push({
      id: String(id), title, artist,
      art: rawImg.replace(/\d+x\d+bb/, '600x600bb'),
      artSmall: rawImg, preview, trackViewUrl: pageLink?.attributes?.href || '',
      releaseDate: rel, ageDays: age, droppedBy: 'charts', vibeCat: inferredCat,
      tag: age <= 180 ? 'TRENDING CHART' : 'TOP CHART', isAlgo: false, isCrewDrop: false, likesCount: 0, replaysCount: 0
    });
  }
  return out;
}

// Lean opening batch (4–5 API calls total + live charts blended right from start!)
async function fetchOpeningViralBatch(moodRef, count = 4) {
  if (moodRef === 'trending') {
    const ranked = getRankedVibes();
    const topVibe = ranked[0];
    const picks = [];

    for (let i = 0; i < 2 && viralCursor < viralDeck.length; i++) {
      const [t, a, cat] = viralDeck[viralCursor++];
      picks.push(fetchExactViralSong([t, a], cat, 'VIRAL REEL', false));
    }
    const p1 = shuffledPools[topVibe] || VIRAL_POOLS[topVibe] || [];
    for (let i = 0; i < 2 && p1.length; i++) {
      if ((poolCursors[topVibe] || 0) >= p1.length) poolCursors[topVibe] = 0;
      picks.push(fetchExactViralSong(p1[poolCursors[topVibe]++], topVibe, `FOR YOUR ${MOOD_DEFS[topVibe].label.toUpperCase()}`, true));
    }
    const res = await Promise.all(picks);
    return diversifyTracks(res.filter(Boolean), 2);
  }

  const pool = shuffledPools[moodRef] || VIRAL_POOLS[moodRef] || [];
  const label = MOOD_DEFS[moodRef]?.label || 'VIRAL';
  const picks = [];
  for (let i = 0; i < count && pool.length; i++) {
    if ((poolCursors[moodRef] || 0) >= pool.length) poolCursors[moodRef] = 0;
    picks.push(fetchExactViralSong(pool[poolCursors[moodRef]++], moodRef, label.toUpperCase(), false));
  }
  const res = await Promise.all(picks);
  return diversifyTracks(res.filter(Boolean), 2);
}

function readCache(mood) {
  const raw = safeJson(`hangmee_v10_cache_${mood}`, null);
  if (!raw || (Date.now() - raw.ts) > CACHE_TTL_MS) return [];
  return raw.items || [];
}
function writeCache(mood, items) {
  try {
    if (!items.length) return;
    localStorage.setItem(`hangmee_v10_cache_${mood}`, JSON.stringify({ ts: Date.now(), items: items.slice(0, 16) }));
  } catch (e) {}
}

function renderSkeleton() {
  return `<section class="slide in-view"><div class="skeleton-card"><div class="sk-line w60"></div><div class="sk-line w40"></div></div></section>`;
}
window.retryLoad = () => loadInitialFeed(true);

function resetFeedScrollTop() {
  const feed = document.getElementById('feed');
  feed.scrollTop = 0;
  requestAnimationFrame(() => { feed.scrollTop = 0; });
}

async function loadInitialFeed(skipCache = false) {
  const mySeq = ++loadSeq;
  const moodAtStart = currentMood;
  const feed = document.getElementById('feed');
  tracks = []; seenTrackIds.clear(); seenSongKeys.clear(); currentIdx = -1;
  consecutiveFastSkips = 0; consecutiveAudioErrors = 0;
  dismissMatchPrompt();
  resetFeedScrollTop();

  const sharedId = new URLSearchParams(location.search).get('track');
  let hasContent = false;

  if (!skipCache && !sharedId && moodAtStart !== 'drops') {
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

  if (sharedId && !skipCache) {
    const d = await fetchJson(`https://itunes.apple.com/lookup?id=${encodeURIComponent(sharedId)}&country=IN`);
    if (mySeq !== loadSeq) return;
    if (d?.results?.[0]?.previewUrl) {
      feed.innerHTML = '';
      appendTracks([mapTrackObj(d.results[0], 'shared', inferVibeCat(d.results[0]), 'SHARED', false)]);
      resetFeedScrollTop();
      activateSlide(0);
      hasContent = true;
    }
  }

  if (moodAtStart === 'drops') {
    document.getElementById('new-drop-pill').classList.remove('show');
    const drops = await fetchCommunityDrops();
    if (mySeq !== loadSeq) return;
    feed.innerHTML = '';
    if (!drops.length) {
      feed.innerHTML = `<section class="slide in-view"><div class="skeleton-card" style="justify-content:center; align-items:center; text-align:center; color:var(--muted); font-size:13px;">Abhi koi drop nahi hai. Neeche Drop se add kar.</div></section>`;
      return;
    }
    appendTracks(drops);
    resetFeedScrollTop();
    activateSlide(0);
    return;
  }

  const topCat = moodAtStart === 'trending' ? getTopVibeCat() : moodAtStart;
  const jobs = [
    fetchOpeningViralBatch(moodAtStart, 4),
    fetchFamousArtistRadio(topCat, 2, moodAtStart === 'trending')
  ];
  if (moodAtStart === 'trending') {
    jobs.push(fetchCleanLiveCharts('in', 30, 'viral').then(arr => shuffle(arr).slice(0, 4)));
    jobs.push(fetchCommunityDrops());
  } else if (moodAtStart === 'global' || moodAtStart === 'viral') {
    jobs.push(fetchCleanLiveCharts(moodAtStart === 'global' ? 'us' : 'in', 30, moodAtStart).then(arr => shuffle(arr).slice(0, 4)));
  }

  const results = await Promise.all(jobs);
  if (mySeq !== loadSeq) return;

  const openingViral = results[0] || [];
  const radioBatch = results[1] || [];
  const liveCharts = Array.isArray(results[2]) && moodAtStart !== 'drops' ? results[2] : [];
  const merged = diversifyTracks([...openingViral, ...liveCharts, ...radioBatch], 2);
  const finalBatch = weaveDropsIntoFeed(merged);

  if (finalBatch.length) {
    writeCache(moodAtStart, merged);
    if (!hasContent) feed.innerHTML = '';
    appendTracks(finalBatch);
    if (currentIdx === -1 && tracks.length) {
      resetFeedScrollTop();
      activateSlide(0);
    }
  } else if (!hasContent) {
    feed.innerHTML = `<section class="slide in-view"><div class="skeleton-card" style="justify-content:center; align-items:center; gap:12px;"><span class="sub-muted">Network slow hai — retry kar.</span><button class="glass-pill solid" style="padding:8px 16px;" onclick="retryLoad()">Retry</button></div></section>`;
  }
}

async function loadMoreTracks(boostCat = null) {
  if (isLoadingMore || currentMood === 'drops' || !navigator.onLine) return;
  isLoadingMore = true;
  const mySeq = loadSeq;
  const moodAtStart = currentMood;
  try {
    let batch = [];
    if (moodAtStart === 'trending') {
      const order = getWeightedVibeOrder();
      const targetCat = boostCat || order[0];
      const secondCat = order.find(c => c !== targetCat) || order[1];
      const jobs = [
        fetchFamousArtistRadio(targetCat, 2, true),
        fetchFamousArtistRadio(secondCat, 1, true)
      ];
      if (viralCursor < viralDeck.length) {
        const [t, a, c] = viralDeck[viralCursor++];
        jobs.push(fetchExactViralSong([t, a], c, 'VIRAL REEL', false).then(x => (x ? [x] : [])));
      } else {
        const cc = chartCountries[chartCountryIdx++ % chartCountries.length];
        jobs.push(fetchCleanLiveCharts(cc, 25, targetCat).then(arr => shuffle(arr).slice(0, 4)));
      }
      const res = await Promise.all(jobs);
      batch = weaveDropsIntoFeed(diversifyTracks(res.flat(), 2));
    } else {
      const jobs = [fetchFamousArtistRadio(moodAtStart, 2, false)];
      if (moodAtStart === 'global' || moodAtStart === 'viral') {
        const cc = ['in', 'us', 'gb', 'au'][chartCountryIdx++ % 4];
        jobs.push(fetchCleanLiveCharts(cc, 25, moodAtStart).then(arr => shuffle(arr).slice(0, 4)));
      } else if ((poolCursors[moodAtStart] || 0) < (shuffledPools[moodAtStart]?.length || 0)) {
        jobs.push(fetchOpeningViralBatch(moodAtStart, 2));
      }
      const res = await Promise.all(jobs);
      batch = diversifyTracks(res.flat(), 2);
    }

    if (mySeq !== loadSeq) return;
    const added = appendTracks(batch);
    // Only recycle oldest songs after 45+ unique jams while protecting last 25!
    if (added === 0 && tracks.length >= 45 && tracks.length - currentIdx <= 2) {
      const keepIds = new Set(tracks.slice(-25).map(x => x.id));
      const keepKeys = new Set(tracks.slice(-25).map(x => songKey(x.title, x.artist)));
      seenTrackIds = keepIds;
      seenSongKeys = keepKeys;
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
    const dropHandle = cleanHandle(t.droppedBy);
    const isRealDrop = dropHandle && !['viral', 'global', 'charts', 'shared', 'hangmee', 'radio'].includes(dropHandle);
    const monogram = (t.title || 'H').slice(0, 1).toUpperCase();
    const coverUrl = (t.art || t.artSmall || '').replace('500x500', '600x600');
    const tagClass = t.isCrewDrop ? 'crew' : (t.isAlgo ? 'algo' : '');

    sec.innerHTML = `
      <div class="reel-card" onclick="handleCardTap(event, ${idx})">
        <div class="cover-wrap">
          <div class="cover-fallback">${esc(monogram)}</div>
          <img class="cover" src="${esc(coverUrl)}" data-src="${esc(coverUrl)}" data-fallback="${esc(t.artSmall || '')}" alt="${esc(t.title)}" referrerpolicy="no-referrer" decoding="async" loading="${idx < 3 ? 'eager' : 'lazy'}" onerror="onCoverErr(this)" />
        </div>

        <div class="big-heart" id="bheart-${idx}">${bigHeartSvg}</div>
        <div class="tap-flash" id="flash-${idx}"></div>

        ${t.tag ? `<div class="card-top"><span class="tag-pill ${tagClass}">${esc(t.tag)}</span></div>` : ''}

        <div class="card-meta">
          <div class="meta-text">
            <div class="title-row">
              <div class="track-title">${esc(t.title)}</div>
              <div class="eq"><i></i><i></i><i></i></div>
            </div>
            <div class="track-artist">${esc(t.artist)}</div>

            <div class="meta-foot">
              ${isRealDrop ? `<button class="dropped-pill" onclick="openHandleProfile(event, '${esc(dropHandle)}')">!${esc(dropHandle)}</button>` : ''}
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

// Memory-safe image virtualization (keeps RAM low even after 100+ swipes!)
function recycleSlideImages(activeIdx) {
  const slides = document.querySelectorAll('#feed .slide[data-idx]');
  slides.forEach(s => {
    const i = Number(s.dataset.idx);
    const img = s.querySelector('img.cover');
    if (!img) return;
    if (Math.abs(i - activeIdx) > 8) {
      if (img.getAttribute('src')) img.removeAttribute('src');
    } else if (!img.getAttribute('src') && img.dataset.src) {
      img.style.display = 'block';
      img.src = img.dataset.src;
    }
  });
}

window.selectMood = async (mood, btn) => {
  if (mood === currentMood) { resetFeedScrollTop(); return; }
  if (tapTimer) { clearTimeout(tapTimer); tapTimer = null; }
  currentMood = mood;
  if (MOOD_DEFS[mood]) recordVibeSignal(mood, 4);
  else renderMoodBar();
  const activeBtn = document.querySelector(`.mood-pill[data-mood="${mood}"]`);
  activeBtn?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  await loadInitialFeed();
  resetFeedScrollTop();
};

function activateSlide(idx) {
  if (currentIdx >= 0 && tracks[currentIdx] && slideStartTime > 0) {
    const secs = (Date.now() - slideStartTime) / 1000;
    const prev = tracks[currentIdx];
    if (secs < 2.2) {
      consecutiveFastSkips++;
      recordVibeSignal(prev.vibeCat, -3);
      if (consecutiveFastSkips >= 2 && currentMood === 'trending' && !isLoadingMore) {
        consecutiveFastSkips = 0;
        const alt = getRankedVibes().find(c => c !== prev.vibeCat) || getTopVibeCat();
        loadMoreTracks(alt);
      }
    } else {
      consecutiveFastSkips = 0;
      if (secs >= 12) recordVibeSignal(prev.vibeCat, 4, prev.artist);
      else if (secs >= 5) recordVibeSignal(prev.vibeCat, 2);
    }
  }

  const t = tracks[idx];
  if (!t) return;
  if (tapTimer) { clearTimeout(tapTimer); tapTimer = null; }
  const myToken = ++playToken;
  currentIdx = idx;
  slideStartTime = Date.now();
  playedTrackIds.add(t.id);
  dismissMatchPrompt();

  setAmbientCover(t.artSmall || t.art || '');
  document.querySelectorAll('.slide.playing').forEach(s => s.classList.remove('playing'));
  updateMiniPlayer();
  recycleSlideImages(idx);

  const k = songKey(t.title, t.artist);
  recentHistory = [k, ...recentHistory.filter(x => x !== k)].slice(0, 60);
  localStorage.setItem('hangmee_recent', JSON.stringify(recentHistory));

  // Debounced audio/presence/meta settle (stops garbage calls during fast swipes!)
  clearTimeout(slideSettleTimer);
  slideSettleTimer = setTimeout(() => {
    if (myToken !== playToken || currentIdx !== idx) return;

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

    // Preload next slide's preview audio for zero buffering gap!
    const nextTrack = tracks[idx + 1];
    if (audioPreload && nextTrack?.preview && audioPreload.src !== nextTrack.preview) {
      audioPreload.src = nextTrack.preview;
    }

    updateMediaSession(t);
    hydrateTrackMeta(t, idx, loadSeq);
    updatePresence(t);
    if (idx >= tracks.length - 4) loadMoreTracks();
  }, 150);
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
    const nSnap = await getDocs(query(collection(db, 'tracks_notes', t.id, 'notes'), orderBy('at', 'desc'), limit(30)));
    if (seqAtCall !== loadSeq || tracks[idx]?.id !== t.id) return;
    const valid = nSnap.docs.map(d => d.data()).filter(n => !blockedUsers.has(n.handle));
    const nCnt = document.getElementById(`note-cnt-${idx}`);
    const teaser = document.getElementById(`teaser-${idx}`);
    if (valid.length) {
      if (nCnt) nCnt.textContent = valid.length >= 30 ? '30+' : String(valid.length);
      if (teaser) {
        const latest = valid[0];
        teaser.textContent = `!${latest.handle || 'user'}: "${latest.text}"`;
        teaser.style.display = 'block';
      }
    } else if (teaser) {
      teaser.style.display = 'none';
      teaser.textContent = '';
    }
  } catch (e) {}
}

// ================= FULL SONG SHEET =================
window.openFullSong = (e, idx) => {
  e.stopPropagation();
  const t = tracks[idx];
  if (!t) return;
  activeFullSong = t;
  if (t.vibeCat) recordVibeSignal(t.vibeCat, 9, t.artist);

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

  closeOverlays();
  const sheet = document.getElementById('full-song-sheet');
  sheet.classList.add('open');
  pushNavState('fullsong');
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

function refreshActiveChatReveal() {
  if (!activeChat || !me) return;
  const otherId = (activeChat.users || []).find(u => u !== me.handle);
  const otherInsta = activeChat.instas?.[otherId] || '';
  const isLockedCrew = getCrewHandles().has(otherId);
  activeChatRevealed = isLockedCrew || activeChatMsgCount >= 10;

  document.getElementById('reveal-fill').style.width = `${activeChatRevealed ? 100 : Math.min(100, (activeChatMsgCount / 10) * 100)}%`;
  document.getElementById('chat-avatar').classList.toggle('blurred', !activeChatRevealed);
  document.getElementById('chat-sub').textContent = activeChatRevealed
    ? `${isLockedCrew ? 'Crew' : 'Revealed'} · "${activeChat.trackTitle}"`
    : `${activeChatMsgCount}/10 msgs to reveal · "${activeChat.trackTitle}"`;

  const instaPill = document.getElementById('chat-insta-pill');
  if (activeChatRevealed && otherInsta) {
    instaPill.textContent = `Instagram unlocked: @${otherInsta}`;
    instaPill.classList.add('show');
  } else {
    instaPill.classList.remove('show');
  }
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
      updateCrewBadges();
      if (activeView === 'crew') renderCrewSheet();
    }));
  } catch (e) {}

  try {
    unsubs.push(onSnapshot(query(collection(db, 'crew_links'), where('users', 'array-contains', me.handle)), (snap) => {
      crewLinks = snap.docs.map(d => ({ id: d.id, ...d.data() }))
        .filter(l => {
          const otherId = (l.users || []).find(u => u !== me.handle);
          return otherId && !blockedUsers.has(otherId);
        })
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      updateCrewBadges();
      updateRoast();
      // Live-unlock avatar in open blind chat if friend accepts Ping!
      if (activeChat) refreshActiveChatReveal();
      if (activeView === 'crew') renderCrewSheet();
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
      if (activeView === 'crew') renderCrewSheet();
    }));
  } catch (e) {}
}

window.jumpToTopDrop = () => {
  document.getElementById('new-drop-pill').classList.remove('show');
  switchView('jams');
  const dropPill = document.querySelector('[data-mood="drops"]');
  if (dropPill) selectMood('drops', dropPill);
};

// ================= MINI USER PROFILE + BLIND BLUR LOCK + CREW PING =================
window.openHandleProfile = async (e, handle, keepBlurred = false) => {
  if (e?.stopPropagation) e.stopPropagation();
  const clean = cleanHandle(handle);
  if (!clean || !me) return;
  if (clean === me.handle) { openProfileSheet(); return; }

  try {
    const snap = await getDoc(doc(db, 'users', clean));
    if (snap.exists()) {
      userProfileCache.set(clean, snap.data());
      openUserSheet(snap.data(), keepBlurred);
    } else {
      openUserSheet({ handle: clean, name: clean, city: 'India', gender: 'male', vibe: '#LateNight', topVibe: 'indie', avatarSeed: 0 }, keepBlurred);
    }
  } catch (err) {
    showToast('Profile load nahi hua');
  }
};

function openUserSheet(u, keepBlurred = false) {
  if (!u?.handle || !me) return;
  viewedUser = u;
  const h = cleanHandle(u.handle);
  const topV = MOOD_DEFS[u.topVibe]?.label || normalizeVibe(u.vibe).replace('#', '');
  const compat = computeMatchPercent(h, u.vibe, u.topVibe, u.gender, 'profile');

  const avEl = document.getElementById('us-avatar');
  avEl.innerHTML = avatarSvg(h, u.avatarSeed || 0, u.gender || 'male');
  avEl.classList.toggle('blurred', keepBlurred && !getCrewHandles().has(h));

  document.getElementById('us-handle').textContent = `!${h}`;
  document.getElementById('us-meta').textContent = `${u.name || h} · ${u.city || 'India'}`;
  document.getElementById('us-vibe').textContent = `${topV.toUpperCase()} VIBE`;
  document.getElementById('us-compat').textContent = `${compat}% MATCH`;
  document.getElementById('us-bio').textContent = u.bio || '';

  const link = getCrewLinkWith(h);
  const btn = document.getElementById('us-ping-btn');
  if (link?.status === 'locked') btn.textContent = 'Locked In ✓';
  else if (link?.status === 'pending' && link.to === me.handle) btn.textContent = 'Accept Ping';
  else if (link?.status === 'pending' && link.from === me.handle) btn.textContent = 'Pinged · Cancel';
  else btn.textContent = '+ Ping Crew';

  document.getElementById('user-sheet').classList.add('open');
  pushNavState('user');
}

window.triggerUserPing = async () => {
  if (!viewedUser?.handle || !me) return;
  const otherHandle = cleanHandle(viewedUser.handle);
  const link = getCrewLinkWith(otherHandle);
  const linkId = [me.handle, otherHandle].sort().join('_');
  buzz(14);

  try {
    if (link?.status === 'locked') {
      await deleteDoc(doc(db, 'crew_links', linkId));
      showToast(`Removed !${otherHandle} from Crew`);
    } else if (link?.status === 'pending' && link.to === me.handle) {
      await updateDoc(doc(db, 'crew_links', linkId), { status: 'locked', updatedAt: Date.now() });
      showToast(`Locked in with !${otherHandle}`);
    } else if (link?.status === 'pending' && link.from === me.handle) {
      await deleteDoc(doc(db, 'crew_links', linkId));
      showToast('Ping cancelled');
    } else {
      await setDoc(doc(db, 'crew_links', linkId), {
        users: [me.handle, otherHandle], from: me.handle, to: otherHandle, status: 'pending',
        handles: { [me.handle]: me.handle, [otherHandle]: otherHandle },
        names: { [me.handle]: me.name, [otherHandle]: viewedUser.name || otherHandle },
        cities: { [me.handle]: me.city, [otherHandle]: viewedUser.city || 'India' },
        genders: { [me.handle]: normalizeGender(me.gender), [otherHandle]: normalizeGender(viewedUser.gender) },
        vibes: { [me.handle]: me.vibe, [otherHandle]: viewedUser.vibe || '#LateNight' },
        topVibes: { [me.handle]: getTopVibeCat(), [otherHandle]: viewedUser.topVibe || 'indie' },
        avatarSeeds: { [me.handle]: me.avatarSeed || 0, [otherHandle]: Number(viewedUser.avatarSeed || 0) },
        updatedAt: Date.now()
      }, { merge: true });
      showToast(`Pinged !${otherHandle} to join Crew`);
    }
    document.getElementById('user-sheet').classList.remove('open');
  } catch (e) { showToast('Action fail hua'); }
};

window.triggerUserChat = () => {
  if (!viewedUser?.handle || !me) return;
  document.getElementById('user-sheet').classList.remove('open');
  const curTrack = tracks[currentIdx];
  createOrOpenMatch(viewedUser, curTrack?.id || 'crew', curTrack?.title || 'Vibe Chat', true);
};

window.acceptCrewPing = async (linkId, otherHandle) => {
  buzz(16);
  try {
    await updateDoc(doc(db, 'crew_links', linkId), { status: 'locked', updatedAt: Date.now() });
    showToast(`Locked in with !${otherHandle}`);
  } catch (e) { showToast('Accept fail hua'); }
};

window.declineCrewPing = async (linkId) => {
  try { await deleteDoc(doc(db, 'crew_links', linkId)); showToast('Ping dismissed'); } catch (e) {}
};

window.searchHandle = async () => {
  const h = cleanHandle(document.getElementById('crew-search-input').value);
  const box = document.getElementById('crew-search-res');
  if (h.length < 3) { box.innerHTML = '<div class="sub-muted">Min 3 chars daal (jaise !nixay)</div>'; return; }
  if (h === me?.handle) { box.innerHTML = '<div class="sub-muted">Ye tera hi !handle hai.</div>'; return; }

  box.innerHTML = '<div class="sub-muted">Searching...</div>';
  try {
    const snap = await getDoc(doc(db, 'users', h));
    if (!snap.exists()) { box.innerHTML = `<div class="sub-muted">!${esc(h)} nahi mila.</div>`; return; }
    const u = snap.data();
    userProfileCache.set(h, u);
    window._foundUser = u;
    const link = getCrewLinkWith(h);
    const chipLabel = link?.status === 'locked' ? 'Locked In' : (link?.status === 'pending' ? 'Pending' : '+ Ping');
    const chipCls = link?.status === 'locked' ? 'locked' : 'primary';
    box.innerHTML = `
      <div class="row-card clickable" onclick="openFoundUser()">
        <div style="display:flex; align-items:center; gap:10px; min-width:0;">
          <div class="avatar sm">${avatarSvg(u.handle, u.avatarSeed || 0, u.gender || 'male')}</div>
          <div class="minw0">
            <div class="mono ellipsis" style="font-size:13px; font-weight:700;">!${esc(u.handle)}</div>
            <div class="sub-muted ellipsis">${esc(u.name || u.handle)} · ${esc(u.city || 'India')}</div>
          </div>
        </div>
        <span class="action-chip ${chipCls}">${chipLabel}</span>
      </div>
    `;
  } catch (e) { box.innerHTML = '<div class="sub-muted">Search error.</div>'; }
};
window.openFoundUser = () => { if (window._foundUser) openUserSheet(window._foundUser, false); };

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
    buzz(16);
    popBigHeart(idx);
    const t = tracks[idx];
    if (t && !likes.has(t.id)) likeTrack(e, idx, true);
  } else {
    tapTimer = setTimeout(() => {
      tapTimer = null;
      togglePlay(idx);
    }, 280);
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
    buzz(14);
    likes.add(t.id); btn?.classList.add('liked');
    if (cntEl) cntEl.textContent = cur + 1;
    if (t.vibeCat) recordVibeSignal(t.vibeCat, 8, t.artist);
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
  buzz(12);
  const btn = document.getElementById(`rep-btn-${idx}`);
  const cntEl = document.getElementById(`rep-cnt-${idx}`);
  const cur = Number(cntEl?.textContent || 0);
  if (btn) { btn.classList.remove('spin-once'); void btn.offsetWidth; btn.classList.add('spin-once'); }

  replays[t.id] = (replays[t.id] || 0) + 1;
  if (cntEl) cntEl.textContent = cur + 1;
  if (t.vibeCat) recordVibeSignal(t.vibeCat, 7, t.artist);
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

// Always reuses existing room (legacy or canonical) so chats never split across 2 rooms!
async function createOrOpenMatch(other, trackId, trackTitle, openNow = false) {
  const otherHandle = cleanHandle(other?.handle);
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
    trackId: existing?.trackId || trackId,
    trackTitle: existing?.trackTitle || trackTitle,
    score, roomId, updatedAt: Date.now()
  };
  await setDoc(doc(db, 'matches', roomId), matchObj, { merge: true });
  if (openNow) openChatObj(existing ? { ...existing, ...matchObj } : matchObj);
}

// ================= VIBE NOTES, CREW VIEW & BLIND CHAT =================
window.openComments = (e, idx) => {
  e.stopPropagation();
  const t = tracks[idx];
  if (!t) return;
  activeCommentTrack = { track: t, idx };
  closeOverlays();
  document.getElementById('comments-title').textContent = `Notes · ${t.title}`;
  document.getElementById('comments-sheet').classList.add('open');
  pushNavState('notes');

  if (commentsUnsub) commentsUnsub();
  const box = document.getElementById('comments-list');
  box.innerHTML = '<div style="text-align:center; color:var(--muted); font-size:12px; margin:auto 0;">Loading...</div>';
  commentsUnsub = onSnapshot(query(collection(db, 'tracks_notes', t.id, 'notes'), orderBy('at', 'asc'), limit(40)), (snap) => {
    const list = snap.docs.map(d => d.data()).filter(n => !blockedUsers.has(n.handle));
    const nCnt = document.getElementById(`note-cnt-${idx}`);
    const teaser = document.getElementById(`teaser-${idx}`);
    if (tracks[idx]?.id === t.id) {
      if (nCnt) nCnt.textContent = list.length > 0 ? list.length : '';
      if (teaser) {
        if (list.length) {
          const latest = list[list.length - 1];
          teaser.textContent = `!${latest.handle || 'user'}: "${latest.text}"`;
          teaser.style.display = 'block';
        } else {
          teaser.textContent = '';
          teaser.style.display = 'none';
        }
      }
    }

    box.innerHTML = list.length
      ? list.map(n => {
          const nh = n.handle || cleanHandle(n.userName) || 'user';
          const isMe = (n.handle || n.userId) === me?.handle;
          return `
            <div class="row-card ${!isMe ? 'clickable' : ''}" onclick="${!isMe ? `openHandleProfile(event, '${esc(nh)}')` : ''}">
              <div style="display:flex; align-items:center; gap:10px; min-width:0; flex:1;">
                <div class="avatar sm">${avatarSvg(nh, n.avatarSeed || 0, n.gender || 'male')}</div>
                <div class="minw0">
                  <div class="mono" style="font-size:11.5px; font-weight:700;">!${esc(nh)} <span style="font-family:inherit; font-weight:500; color:var(--muted);">· ${esc(n.userCity || 'India')}</span></div>
                  <div style="font-size:13px; color:rgba(255,255,255,0.92); margin-top:2px;">${esc(n.text)}</div>
                </div>
              </div>
              ${!isMe ? '<span class="action-chip">Vibe</span>' : ''}
            </div>
          `;
        }).join('')
      : '<div style="text-align:center; color:var(--muted); font-size:12.5px; margin:auto 0;">No notes yet. Drop the first one.</div>';
    box.scrollTop = box.scrollHeight;
  });
};

window.postComment = async () => {
  const inp = document.getElementById('comment-input');
  const text = inp.value.trim();
  if (!text || !activeCommentTrack?.track || !me) return;
  inp.value = '';
  if (activeCommentTrack.track.vibeCat) recordVibeSignal(activeCommentTrack.track.vibeCat, 5, activeCommentTrack.track.artist);
  try {
    await addDoc(collection(db, 'tracks_notes', activeCommentTrack.track.id, 'notes'), {
      v: 2, userId: me.handle, handle: me.handle, userName: me.name,
      userCity: me.city, userInsta: me.insta || '', gender: normalizeGender(me.gender),
      vibe: me.vibe, topVibe: getTopVibeCat(), avatarSeed: me.avatarSeed || 0,
      text, at: serverTimestamp()
    });
  } catch (e) { showToast('Post fail hua'); }
};

function renderCrewSheet() {
  const crewSet = getCrewHandles();

  const strip = document.getElementById('live-strangers');
  strip.innerHTML = liveStrangers.length
    ? liveStrangers.map((u, idx) => `
        <div class="stranger-node" onclick="inspectStranger(${idx})">
          <div class="note-bubble">${esc(u.trackTitle || 'Jamming')}</div>
          <div class="ring-avatar"><div class="ring-inner">${avatarSvg(u.handle, u.avatarSeed || 0, u.gender || 'male')}</div></div>
          <div class="mono ellipsis" style="font-size:11px; font-weight:700; max-width:78px;">!${esc(u.handle)}</div>
        </div>
      `).join('')
    : '<div class="sub-muted" style="padding:4px 0;">Koi aur active nahi hai abhi.</div>';

  const chatBox = document.getElementById('matches-list');
  chatBox.innerHTML = matches.length
    ? matches.map((m, idx) => {
        const otherId = m.users.find(u => u !== me.handle);
        const otherHandle = m.handles?.[otherId] || otherId;
        const fresh = getFreshAvatarMeta(otherHandle, m.avatarSeeds?.[otherId], m.genders?.[otherId], m.cities?.[otherId]);
        const isLockedCrew = crewSet.has(otherId);
        const isUnread = m.lastMsgAt && m.lastSender !== me.handle && m.lastMsgAt > (lastReadMap[m.roomId] || 0);
        const subLine = m.lastMsg ? m.lastMsg : `"${m.trackTitle}"`;
        const timeStr = m.lastMsgAt ? formatTime(m.lastMsgAt) : '';
        return `
          <div class="row-card clickable" onclick="openChat(${idx})">
            <div style="display:flex; align-items:center; gap:11px; min-width:0; flex:1;">
              <div class="avatar ${isLockedCrew ? '' : 'blurred'}">${avatarSvg(otherHandle, fresh.seed, fresh.gender)}</div>
              <div class="minw0">
                <div class="mono ellipsis" style="font-size:13px; font-weight:700;">!${esc(otherHandle)} <span style="font-family:inherit; font-weight:500; color:var(--muted);">· ${esc(fresh.city)}</span></div>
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
    : '<div class="row-card sub-muted">Like/Replay karo ya Radar pe kisi ko tap karke vibe start kar.</div>';

  const pings = getIncomingPings();
  const pingsSec = document.getElementById('pings-section');
  const pingsBox = document.getElementById('pings-list');
  if (pings.length) {
    pingsSec.style.display = 'block';
    pingsBox.innerHTML = pings.map(p => {
      const h = p.from;
      const fresh = getFreshAvatarMeta(h, p.avatarSeeds?.[h], p.genders?.[h], p.cities?.[h]);
      return `
        <div class="row-card">
          <div style="display:flex; align-items:center; gap:10px; min-width:0; flex:1; cursor:pointer;" onclick="openHandleProfile(event, '${esc(h)}')">
            <div class="avatar sm">${avatarSvg(h, fresh.seed, fresh.gender)}</div>
            <div class="minw0">
              <div class="mono ellipsis" style="font-size:12.5px; font-weight:700;">!${esc(h)}</div>
              <div class="sub-muted ellipsis">${esc(fresh.city)} · wants to lock in</div>
            </div>
          </div>
          <div style="display:flex; gap:6px; flex-shrink:0;">
            <button class="action-chip primary" onclick="acceptCrewPing('${esc(p.id)}', '${esc(h)}')">Lock In</button>
            <button class="action-chip" onclick="declineCrewPing('${esc(p.id)}')">Nah</button>
          </div>
        </div>
      `;
    }).join('');
  } else {
    pingsSec.style.display = 'none';
  }

  const locked = crewLinks.filter(l => l.status === 'locked');
  const crewBox = document.getElementById('crew-list');
  crewBox.innerHTML = locked.length
    ? locked.map(l => {
        const otherId = l.users.find(u => u !== me.handle);
        const otherHandle = l.handles?.[otherId] || otherId;
        const fresh = getFreshAvatarMeta(otherHandle, l.avatarSeeds?.[otherId], l.genders?.[otherId], l.cities?.[otherId]);
        const liveObj = liveStrangers.find(s => s.handle === otherHandle);
        const statusTxt = liveObj ? `Listening: ${liveObj.trackTitle}` : `${fresh.city} · Locked In`;
        return `
          <div class="row-card clickable" onclick="openHandleProfile(event, '${esc(otherHandle)}')">
            <div style="display:flex; align-items:center; gap:10px; min-width:0; flex:1;">
              <div class="avatar sm">${avatarSvg(otherHandle, fresh.seed, fresh.gender)}</div>
              <div class="minw0">
                <div class="mono ellipsis" style="font-size:13px; font-weight:700;">!${esc(otherHandle)}</div>
                <div class="sub-muted ellipsis">${esc(statusTxt)}</div>
              </div>
            </div>
            <span class="action-chip locked">Crew</span>
          </div>
        `;
      }).join('')
    : '<div class="row-card sub-muted">Abhi tera Crew khali hai. Radar ya !handle search se kisi ko Ping kar.</div>';
}

window.inspectStranger = (idx) => { if (liveStrangers[idx]) openUserSheet(liveStrangers[idx], false); };
window.openChat = (idx) => { if (matches[idx]) openChatObj(matches[idx]); };

// Respect blind chat blur lock when tapping chat header!
window.openActiveChatProfile = () => {
  if (!activeChat || !me) return;
  const otherId = (activeChat.users || []).find(u => u !== me.handle);
  if (otherId) openHandleProfile(null, otherId, !activeChatRevealed);
};

// Clock-skew safe read marker (always clears unread pink dot!)
function markChatRead(roomId, msgTs = 0) {
  const m = matches.find(x => x.roomId === roomId);
  const highest = Math.max(Date.now(), msgTs || 0, m?.lastMsgAt || 0) + 1000;
  lastReadMap[roomId] = highest;
  localStorage.setItem('hangmee_lastread', JSON.stringify(lastReadMap));
  updateCrewBadges();
}

function openChatObj(m) {
  activeChat = m;
  activeChatMsgCount = 0;
  const otherId = m.users.find(u => u !== me.handle);
  const otherHandle = m.handles?.[otherId] || otherId;
  const fresh = getFreshAvatarMeta(otherHandle, m.avatarSeeds?.[otherId], m.genders?.[otherId], m.cities?.[otherId]);

  markChatRead(m.roomId, m.lastMsgAt);
  closeOverlays();
  activeChat = m;
  document.getElementById('chat-name').textContent = `!${otherHandle}`;
  document.getElementById('chat-avatar').innerHTML = avatarSvg(otherHandle, fresh.seed, fresh.gender);
  document.getElementById('chat-sheet').classList.add('open');
  pushNavState('chat');
  refreshActiveChatReveal();

  if (chatUnsub) chatUnsub();
  chatUnsub = onSnapshot(query(collection(db, 'matches', m.roomId, 'messages'), orderBy('at', 'asc')), (snap) => {
    const msgs = snap.docs.map(d => d.data());
    activeChatMsgCount = msgs.length;
    const latestSent = msgs.length ? (msgs[msgs.length - 1].sentAt || 0) : 0;
    markChatRead(m.roomId, latestSent);
    refreshActiveChatReveal();

    const box = document.getElementById('chat-box');
    box.innerHTML = msgs.length
      ? msgs.map(msg => `
          <div class="msg ${msg.senderId === me.handle ? 'me' : 'them'}">
            <div class="msg-head"><span>!${esc(msg.senderHandle || msg.senderId)}</span><span>${esc(formatTime(msg.at || msg.sentAt))}</span></div>
            ${esc(msg.text)}
          </div>
        `).join('')
      : '<div style="text-align:center; color:var(--muted); font-size:12px; margin:auto 0;">10 messages (ya Crew Lock In) ke baad avatar aur Insta unlock hoga.</div>';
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
    // Also clean up crew_links so blocked user is unlinked from Crew!
    const linkId = [me.handle, otherId].sort().join('_');
    deleteDoc(doc(db, 'crew_links', linkId)).catch(() => {});
  }
  try { await deleteDoc(doc(db, 'matches', activeChat.roomId)); } catch (e) {}
  activeChat = null;
  if (chatUnsub) { chatUnsub(); chatUnsub = null; }
  closeOverlays();
  switchView('crew');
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
    markChatRead(activeChat.roomId, now);
  } catch (e) { showToast('Send fail hua'); }
};

// ================= DROP JAM (CLEAN FILTER + TRUE GENRE + ANTI-DUPLICATE) =================
window.searchSong = async () => {
  const q = document.getElementById('search-input').value.trim();
  if (!q) return;
  const box = document.getElementById('search-results');
  box.innerHTML = '<div class="sub-muted" style="padding:8px 0;">Searching...</div>';
  const data = await fetchJson(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&country=IN&media=music&entity=song&limit=10`);
  if (!data) { box.innerHTML = '<div class="sub-muted">Search error — retry kar.</div>'; return; }
  lastSearchResults = (data.results || [])
    .filter(t => t.previewUrl && isCleanTrack(t.trackName, t.artistName, t.primaryGenreName))
    .slice(0, 8)
    .map(t => mapTrackObj(t, me?.handle || 'anon', inferVibeCat(t), 'LIVE DROP', false));
  box.innerHTML = lastSearchResults.length
    ? lastSearchResults.map((t, idx) => `
        <div class="row-card clickable" onclick="dropTrack(${idx}, this)">
          <div style="display:flex; align-items:center; gap:10px; min-width:0;">
            <img class="mini-art" src="${esc(t.artSmall || t.art)}" data-fallback="${esc(t.art)}" alt="" referrerpolicy="no-referrer" onerror="onCoverErr(this)" />
            <div class="minw0">
              <div class="ellipsis" style="font-size:13.5px; font-weight:700;">${esc(t.title)}</div>
              <div class="sub-muted ellipsis">${esc(t.artist)}</div>
            </div>
          </div>
          <button class="action-chip primary" type="button">Drop</button>
        </div>
      `).join('')
    : '<div class="sub-muted">Koi clean song nahi mila.</div>';
};

window.dropTrack = async (idx, cardEl) => {
  if (isDropping) return;
  const t = lastSearchResults[idx];
  if (!t || !me) return;
  isDropping = true;
  const btn = cardEl?.querySelector('button');
  if (btn) { btn.disabled = true; btn.textContent = '...'; }
  buzz(16);
  try {
    await addDoc(collection(db, 'tracks'), {
      ...t, droppedBy: me.handle, droppedCity: me.city, createdAt: serverTimestamp()
    });
    showToast(`Dropped "${t.title}"`);
    switchView('jams');
    const dropPill = document.querySelector('[data-mood="drops"]');
    if (dropPill) selectMood('drops', dropPill);
  } catch (e) {
    showToast('Drop save nahi hua');
    if (btn) { btn.disabled = false; btn.textContent = 'Drop'; }
  } finally {
    isDropping = false;
  }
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
  const top6 = ranked.slice(0, 6);
  const total = Math.max(1, top6.reduce((s, c) => s + Math.max(0.5, vibeScores[c] || 0), 0));
  const topCat = ranked[0];
  const topPct = Math.round((Math.max(0.5, vibeScores[topCat] || 0) / total) * 100);
  const topLabel = `${MOOD_DEFS[topCat].label.toUpperCase()} (${topPct}%)`;

  document.getElementById('r-streak-tag').textContent = `DAY ${streakCount}`;
  document.getElementById('roast-user').textContent = `!${(me?.handle || 'GUEST').toUpperCase()} · ${(me?.city || 'INDIA').toUpperCase()} · ${normalizeVibe(me?.vibe).toUpperCase()}`;
  document.getElementById('r-songs').textContent = played;
  document.getElementById('r-likes').textContent = l;
  document.getElementById('r-replays').textContent = rep;
  document.getElementById('r-crew').textContent = getCrewHandles().size;
  document.getElementById('r-topvibe').textContent = topLabel;

  let line = 'Thoda scroll kar aur Like/Replay maar, roast yahin print hoga.';
  if (l + rep > 0) {
    if (rep >= 4) line = `Looped ${rep}x already. Same jam repeat karne se unka reply nahi aayega.`;
    else if (l >= 4) line = `${l} likes in one session — poora ${MOOD_DEFS[topCat].label.toLowerCase()} soundtrack bana raha hai.`;
    else line = `Played ${played} jams, ${l} likes & ${rep}x replays. Vibe locked on ${MOOD_DEFS[topCat].label}.`;
  }
  document.getElementById('roast-text').textContent = line;
}

window.copyRoast = () => {
  const txt = `hangmee // receipt for !${me?.handle || 'me'}\n${document.getElementById('roast-text').textContent}\nhttps://hangmee.vercel.app`;
  navigator.clipboard.writeText(txt).then(() => showToast('Receipt copied'));
};

// ================= KEYBOARD NAVIGATION =================
window.addEventListener('keydown', (e) => {
  if (activeView !== 'jams' || document.querySelector('.sheet-bg.open') || e.target.tagName === 'INPUT') return;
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
