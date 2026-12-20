import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import cookieSession from 'cookie-session';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  addFavorite,
  addMoodHistory,
  computeInsights,
  createUser,
  findFavorite,
  findUserByEmail,
  getFavoriteIdsForUser,
  getFavoritesForUser,
  getMoodHistoryForUser,
  getMoodInsightsForUser,
  removeFavorite,
  type FavoriteMovie,
  type MoodHistoryEntry,
  type MoodInputType,
  type MoodInsights,
} from './src/store.js';
import {
  detectMoodFromFace,
  detectMoodFromText,
  detectMoodFromVoice,
  getGenreForMood,
  MOOD_GENRE_MAP,
} from './src/moodEngine.js';
import { buildPosterSvg, fetchMoviesByMoodOrGenre } from './src/movies.js';
import { isSupabaseConfigured } from './src/supabase.js';

interface CompactGuestHistory {
  m: string; // mood
  t: MoodInputType; // type
  ts: number; // epoch ms
}

interface CompactGuestFavorite {
  id: number;
  ti: string; // title
  p: string; // poster
  m: string; // mood
  r?: number; // rating
  y?: string; // year
}

interface AppSession {
  user_id?: number;
  username?: string;
  email?: string;
  is_guest?: boolean;
  registration_success?: string;
  last_detected_mood?: string;
  mood_detection_method?: MoodInputType;
  guest_history?: CompactGuestHistory[];
  guest_favorites?: CompactGuestFavorite[];
}

function getSession(req: Request): AppSession {
  const s = (req as unknown as { session?: AppSession | null }).session;
  if (!s) {
    const fresh: AppSession = {};
    (req as unknown as { session: AppSession }).session = fresh;
    return fresh;
  }
  return s;
}

function resolveProjectRoot(): string {
  const cwdCandidate = process.cwd();
  if (fs.existsSync(path.join(cwdCandidate, 'views'))) {
    return cwdCandidate;
  }
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const parent = path.resolve(__dirname, '..');
  if (fs.existsSync(path.join(parent, 'views'))) {
    return parent;
  }
  return __dirname;
}

const projectRoot = resolveProjectRoot();
const app = express();
const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';

const MAX_GUEST_COOKIE_ITEMS = 12;

const QUICK_MOODS = [
  { name: 'Happy', icon: 'bi-emoji-laughing-fill', color: 'warning', genre: 'Comedy' },
  { name: 'Sad', icon: 'bi-emoji-sad-fill', color: 'info', genre: 'Drama' },
  { name: 'Angry', icon: 'bi-fire', color: 'danger', genre: 'Action' },
  { name: 'Excited', icon: 'bi-stars', color: 'success', genre: 'Family & Adventure' },
  { name: 'Anxious', icon: 'bi-lightning-charge-fill', color: 'secondary', genre: 'Thriller' },
  { name: 'Relaxed', icon: 'bi-cup-hot-fill', color: 'primary', genre: 'Romance' },
  { name: 'Neutral', icon: 'bi-compass-fill', color: 'dark', genre: 'War & History' },
];

const VALID_MOOD_NAMES = Object.keys(MOOD_GENRE_MAP).filter((m) => m !== 'Default');

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.set('view engine', 'ejs');
app.set('views', path.join(projectRoot, 'views'));

// Lightweight security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Stateless signed cookie-session (Vercel serverless safe + iframe friendly)
const sessionSecret = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
app.use(
  cookieSession({
    name: 'moodai_session',
    keys: [sessionSecret],
    maxAge: 1000 * 60 * 60 * 24 * 7, // 7 days
    httpOnly: true,
    sameSite: 'lax',
  })
);

// Enable cross-site iframe cookies automatically over HTTPS (AI Studio preview / Vercel)
app.use((req, _res, next) => {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const sessionOpts = (req as unknown as { sessionOptions?: { sameSite?: string; secure?: boolean } }).sessionOptions;
  if (isHttps && sessionOpts) {
    sessionOpts.sameSite = 'none';
    sessionOpts.secure = true;
  }
  next();
});

app.use(
  '/assets',
  express.static(path.join(projectRoot, 'public', 'assets'), {
    maxAge: '1d',
  })
);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

function startGuestSession(req: Request): void {
  const s = getSession(req);
  s.user_id = 0;
  s.username = 'Guest';
  s.email = 'guest@local';
  s.is_guest = true;
  s.guest_history = s.guest_history ?? [];
  s.guest_favorites = s.guest_favorites ?? [];
}

function ensureGuestSession(req: Request, _res: Response, next: NextFunction): void {
  const s = getSession(req);
  if (s.user_id === undefined) {
    startGuestSession(req);
  }
  next();
}

function isGuestUser(req: Request): boolean {
  const s = getSession(req);
  return Boolean(s.is_guest) || !s.user_id;
}

// --- Unified Guest (cookie) / Registered (Supabase or memory) data helpers ---
async function recordMood(req: Request, mood: string, type: MoodInputType): Promise<void> {
  const s = getSession(req);
  s.last_detected_mood = mood;
  s.mood_detection_method = type;

  if (isGuestUser(req)) {
    const list = Array.isArray(s.guest_history) ? s.guest_history : [];
    list.unshift({ m: mood, t: type, ts: Date.now() });
    s.guest_history = list.slice(0, MAX_GUEST_COOKIE_ITEMS);
    return;
  }

  await addMoodHistory(s.user_id!, mood, type);
}

async function loadHistory(req: Request): Promise<MoodHistoryEntry[]> {
  const s = getSession(req);
  if (isGuestUser(req)) {
    const list = Array.isArray(s.guest_history) ? s.guest_history : [];
    return list.map((item, idx) => ({
      id: idx + 1,
      user_id: 0,
      mood: item.m,
      type: item.t,
      timestamp: new Date(item.ts),
    }));
  }
  return getMoodHistoryForUser(s.user_id!);
}

async function loadInsights(req: Request): Promise<MoodInsights> {
  const s = getSession(req);
  if (isGuestUser(req)) {
    return computeInsights(await loadHistory(req));
  }
  return getMoodInsightsForUser(s.user_id!);
}

async function loadFavorites(req: Request): Promise<FavoriteMovie[]> {
  const s = getSession(req);
  if (isGuestUser(req)) {
    const list = Array.isArray(s.guest_favorites) ? s.guest_favorites : [];
    return list.map((item, idx) => ({
      id: idx + 1,
      user_id: 0,
      tmdb_movie_id: item.id,
      movie_title: item.ti,
      movie_poster: item.p,
      mood_tag: item.m,
      vote_average: item.r,
      year: item.y,
      saved_at: new Date(),
    }));
  }
  return getFavoritesForUser(s.user_id!);
}

async function loadFavoriteIds(req: Request): Promise<number[]> {
  const s = getSession(req);
  if (isGuestUser(req)) {
    const list = Array.isArray(s.guest_favorites) ? s.guest_favorites : [];
    return list.map((f) => f.id);
  }
  return getFavoriteIdsForUser(s.user_id!);
}

async function saveFavoriteForReq(
  req: Request,
  movieId: number,
  title: string,
  poster: string,
  mood: string,
  meta?: { overview?: string; vote_average?: number; year?: string }
): Promise<'added' | 'exists'> {
  const s = getSession(req);
  if (isGuestUser(req)) {
    const list = Array.isArray(s.guest_favorites) ? s.guest_favorites : [];
    if (list.some((f) => f.id === movieId)) return 'exists';
    list.unshift({
      id: movieId,
      ti: title.slice(0, 80),
      p: poster.slice(0, 220),
      m: mood.slice(0, 24),
      r: meta?.vote_average,
      y: meta?.year,
    });
    s.guest_favorites = list.slice(0, MAX_GUEST_COOKIE_ITEMS);
    return 'added';
  }

  const existing = await findFavorite(s.user_id!, movieId);
  if (existing) return 'exists';
  await addFavorite(s.user_id!, movieId, title, poster, mood, meta);
  return 'added';
}

async function removeFavoriteForReq(req: Request, movieId: number): Promise<boolean> {
  const s = getSession(req);
  if (isGuestUser(req)) {
    const list = Array.isArray(s.guest_favorites) ? s.guest_favorites : [];
    const next = list.filter((f) => f.id !== movieId);
    if (next.length === list.length) return false;
    s.guest_favorites = next;
    return true;
  }
  return removeFavorite(s.user_id!, movieId);
}

function formatDate(date: Date): string {
  return date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}

function formatTime(date: Date): string {
  return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

function getMoodIconClass(mood: string): string {
  const icons: Record<string, string> = {
    happy: 'bi-emoji-laughing-fill text-warning',
    sad: 'bi-emoji-sad-fill text-info',
    angry: 'bi-emoji-expressionless-fill text-danger',
    anxious: 'bi-emoji-frown-fill text-secondary',
    relaxed: 'bi-emoji-smile-fill text-success',
    excited: 'bi-emoji-heart-eyes-fill text-primary',
    neutral: 'bi-emoji-neutral-fill text-muted',
  };
  return icons[mood.toLowerCase()] ?? 'bi-question-circle text-dark';
}

function getTypeBadgeClass(type: string): string {
  const classes: Record<string, string> = {
    face: 'bg-info',
    text: 'bg-warning text-dark',
    voice: 'bg-success',
    quick: 'bg-primary',
  };
  return classes[type.toLowerCase()] ?? 'bg-secondary';
}

function getMoodColorClass(mood: string): string {
  const colors: Record<string, string> = {
    happy: 'text-warning',
    sad: 'text-info',
    angry: 'text-danger',
    anxious: 'text-secondary',
    relaxed: 'text-primary',
    excited: 'text-success',
    neutral: 'text-muted',
  };
  return colors[mood.toLowerCase()] ?? 'text-secondary';
}

function navLocals(req: Request, currentPage: string) {
  const s = getSession(req);
  return {
    currentPage,
    currentYear: new Date().getFullYear(),
    isGuest: isGuestUser(req),
    userName: s.username || 'Guest',
    navLinks: [
      { label: 'Dashboard', url: 'dashboard.php', icon: 'bi-speedometer2' },
      { label: 'Face Mood', url: 'mood_face.php', icon: 'bi-camera-video' },
      { label: 'Text Mood', url: 'mood_text.php', icon: 'bi-pencil-square' },
      { label: 'Voice Mood', url: 'mood_voice.php', icon: 'bi-mic' },
      { label: 'History', url: 'history.php', icon: 'bi-clock-history' },
      { label: 'Favorites', url: 'favorites.php', icon: 'bi-heart-fill' },
    ],
  };
}

function normalizeMood(raw?: string | null): string | null {
  if (!raw) return null;
  const formatted = raw.trim().charAt(0).toUpperCase() + raw.trim().slice(1).toLowerCase();
  return VALID_MOOD_NAMES.includes(formatted) ? formatted : null;
}

// --- Default Entry: load whole website directly in Guest Mode ---
app.get(['/', '/index.php', '/index', '/dashboard.php', '/dashboard'], ensureGuestSession, async (req, res) => {
  try {
    const [insights, favs] = await Promise.all([loadInsights(req), loadFavorites(req)]);
    res.render('dashboard', {
      ...navLocals(req, 'dashboard.php'),
      pageTitle: 'Mood-Based Movie Recommendation System',
      quickMoods: QUICK_MOODS,
      stats: {
        totalScans: insights.total,
        topMood: insights.topMood,
        favCount: favs.length,
      },
    });
  } catch (err) {
    console.error('Dashboard load error:', err);
    res.render('dashboard', {
      ...navLocals(req, 'dashboard.php'),
      pageTitle: 'Mood-Based Movie Recommendation System',
      quickMoods: QUICK_MOODS,
      stats: { totalScans: 0, topMood: 'None yet', favCount: 0 },
    });
  }
});

app.get('/welcome', (_req, res) => {
  res.render('index', { quickMoods: QUICK_MOODS });
});

app.all(['/guest', '/guest-login'], async (req, res) => {
  startGuestSession(req);
  const moodParam = typeof req.query.mood === 'string' ? normalizeMood(req.query.mood) : null;
  if (moodParam) {
    await recordMood(req, moodParam, 'quick');
    res.redirect(`/recommendation.php?mood=${encodeURIComponent(moodParam)}`);
    return;
  }
  res.redirect('/dashboard.php');
});

app.get(['/login.php', '/login'], (req, res) => {
  const s = getSession(req);
  const registrationSuccessMessage = s.registration_success || '';
  delete s.registration_success;
  res.render('login', {
    registration_success_message: registrationSuccessMessage,
    error_message: '',
    email: '',
  });
});

app.post(['/login.php', '/login'], async (req, res) => {
  const email = String(req.body.email ?? '').trim();
  const password = String(req.body.password ?? '');

  if (!email) {
    res.render('login', { registration_success_message: '', error_message: 'Email is required.', email });
    return;
  }
  if (!password) {
    res.render('login', { registration_success_message: '', error_message: 'Password is required.', email });
    return;
  }

  try {
    const user = await findUserByEmail(email);
    const valid = user ? await bcrypt.compare(password, user.password) : false;

    if (!user || !valid) {
      res.render('login', {
        registration_success_message: '',
        error_message: 'Invalid email or password. Please try again.',
        email,
      });
      return;
    }

    const s = getSession(req);
    s.user_id = user.user_id;
    s.username = user.username;
    s.email = user.email;
    s.is_guest = false;
    delete s.guest_history;
    delete s.guest_favorites;

    res.redirect('/dashboard.php');
  } catch (err) {
    console.error('Login error:', err);
    res.render('login', {
      registration_success_message: '',
      error_message: 'A system error occurred. Please try again later.',
      email,
    });
  }
});

app.get(['/register.php', '/register'], (_req, res) => {
  res.render('register', { error_message: '', name: '', email: '' });
});

app.post(['/register.php', '/register'], async (req, res) => {
  const name = String(req.body.name ?? '').trim();
  const email = String(req.body.email ?? '').trim();
  const password = String(req.body.password ?? '');
  const confirmPassword = String(req.body.confirm_password ?? '');

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!name || !email || !password || !confirmPassword) {
    res.render('register', { error_message: 'All fields are required.', name, email });
    return;
  }
  if (!emailRegex.test(email)) {
    res.render('register', { error_message: 'Invalid email format.', name, email });
    return;
  }
  if (password.length < 8) {
    res.render('register', { error_message: 'Password must be at least 8 characters long.', name, email });
    return;
  }
  if (password !== confirmPassword) {
    res.render('register', { error_message: 'Password and Confirm Password do not match.', name, email });
    return;
  }

  try {
    if (await findUserByEmail(email)) {
      res.render('register', {
        error_message: 'This email is already registered. Try logging in.',
        name,
        email,
      });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    await createUser(name, email, passwordHash);

    const s = getSession(req);
    s.registration_success = 'Account created successfully! Please log in.';
    res.redirect('/login.php');
  } catch (err) {
    console.error('Registration error:', err);
    res.render('register', {
      error_message: 'A system error occurred during registration. Please try again.',
      name,
      email,
    });
  }
});

app.get(['/logout.php', '/logout'], (req, res) => {
  (req as unknown as { session: null }).session = null;
  res.redirect('/');
});

// One-tap mood picker route
app.get('/quick-mood/:mood', ensureGuestSession, async (req, res) => {
  const validMood = normalizeMood(req.params.mood);
  if (!validMood) {
    res.redirect('/dashboard.php');
    return;
  }
  try {
    await recordMood(req, validMood, 'quick');
  } catch (err) {
    console.error('Quick mood save error:', err);
  }
  res.redirect(`/recommendation.php?mood=${encodeURIComponent(validMood)}`);
});

// Surprise Me random mood picker
app.get('/surprise', ensureGuestSession, async (req, res) => {
  const randomMood = VALID_MOOD_NAMES[Math.floor(Math.random() * VALID_MOOD_NAMES.length)];
  try {
    await recordMood(req, randomMood, 'quick');
  } catch (err) {
    console.error('Surprise mood save error:', err);
  }
  res.redirect(`/recommendation.php?mood=${encodeURIComponent(randomMood)}&surprise=1`);
});

app.get(['/mood_face.php', '/mood_face'], ensureGuestSession, (req, res) => {
  res.render('mood_face', {
    ...navLocals(req, 'mood_face.php'),
    pageTitle: 'Face Mood Detection - MoodAI Rec.',
  });
});

app.get(['/mood_text.php', '/mood_text'], ensureGuestSession, (req, res) => {
  res.render('mood_text', {
    ...navLocals(req, 'mood_text.php'),
    pageTitle: 'Text Mood Detection - MoodAI Rec.',
  });
});

app.get(['/mood_voice.php', '/mood_voice'], ensureGuestSession, (req, res) => {
  res.render('mood_voice', {
    ...navLocals(req, 'mood_voice.php'),
    pageTitle: 'Voice Mood Detection - MoodAI Rec.',
  });
});

app.get(['/recommendation.php', '/recommendation'], ensureGuestSession, async (req, res) => {
  const s = getSession(req);
  const queryMood = typeof req.query.mood === 'string' ? normalizeMood(req.query.mood) : null;
  if (queryMood) {
    try {
      await recordMood(req, queryMood, 'quick');
    } catch (err) {
      console.error('Record mood error:', err);
    }
  }

  const lastMood = s.last_detected_mood;
  const detectionMethod = s.mood_detection_method || 'quick';
  const page = Math.max(1, Number(req.query.page || 1));
  const isSurprise = req.query.surprise === '1';

  if (!lastMood) {
    res.redirect('/dashboard.php');
    return;
  }

  const [{ movies, genreLabel, apiNotice, source }, favoriteIds] = await Promise.all([
    fetchMoviesByMoodOrGenre({
      mood: lastMood,
      page,
      shuffleFallback: isSurprise || page > 1,
    }),
    loadFavoriteIds(req).catch(() => [] as number[]),
  ]);

  const spotlightMovie = movies.length > 0 ? movies[Math.floor(Math.random() * movies.length)] : null;

  res.render('recommendation', {
    ...navLocals(req, 'recommendation.php'),
    pageTitle: 'Recommended Movies - MoodAI Rec.',
    lastDetectedMood: lastMood,
    detectionMethod,
    genreLabel,
    apiError: apiNotice,
    source,
    page,
    isSurprise,
    quickMoods: QUICK_MOODS,
    recommendedMovies: movies,
    favoriteIds,
    spotlightMovie,
  });
});

app.get(['/history.php', '/history'], ensureGuestSession, async (req, res) => {
  try {
    const rawRecords = await loadHistory(req);
    const records = rawRecords.map((record) => ({
      ...record,
      iconClass: getMoodIconClass(record.mood),
      badgeClass: getTypeBadgeClass(record.type),
      typeLabel: record.type.charAt(0).toUpperCase() + record.type.slice(1),
      dateLabel: formatDate(record.timestamp),
      timeLabel: formatTime(record.timestamp),
    }));
    const insights = computeInsights(rawRecords);

    res.render('history', {
      ...navLocals(req, 'history.php'),
      pageTitle: 'Mood History - MoodAI Rec.',
      moodHistory: records,
      insights,
    });
  } catch (err) {
    console.error('History load error:', err);
    res.render('history', {
      ...navLocals(req, 'history.php'),
      pageTitle: 'Mood History - MoodAI Rec.',
      moodHistory: [],
      insights: computeInsights([]),
    });
  }
});

app.get(['/favorites.php', '/favorites'], ensureGuestSession, async (req, res) => {
  try {
    const favs = await loadFavorites(req);
    const favoriteMovies = favs.map((fav) => ({
      ...fav,
      moodColorClass: getMoodColorClass(fav.mood_tag),
    }));

    res.render('favorites', {
      ...navLocals(req, 'favorites.php'),
      pageTitle: 'Favorite Movies - MoodAI Rec.',
      favoriteMovies,
    });
  } catch (err) {
    console.error('Favorites load error:', err);
    res.render('favorites', {
      ...navLocals(req, 'favorites.php'),
      pageTitle: 'Favorite Movies - MoodAI Rec.',
      favoriteMovies: [],
    });
  }
});

// --- API Endpoints ---
app.get('/api/poster', (req, res) => {
  const title = typeof req.query.title === 'string' ? req.query.title.slice(0, 80) : 'Movie';
  const genreId = Number(req.query.genre || 35);
  const year = typeof req.query.year === 'string' ? req.query.year.slice(0, 10) : '';
  const rating = Number(req.query.rating || 0);

  const svg = buildPosterSvg({ title, genreId, year, rating });
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send(svg);
});

app.post(['/api/detect_mood_api.php', '/api/detect_mood_api'], ensureGuestSession, upload.single('audio_file'), async (req, res) => {
  const inputType = String(req.body?.type || 'text') as MoodInputType;
  let detectedMood = 'Neutral';
  let confidence = 0;

  if (inputType === 'text') {
    const text = String(req.body?.text ?? '').trim();
    if (!text) {
      res.status(400).json({ status: 'error', message: 'No text provided.' });
      return;
    }
    const result = detectMoodFromText(text);
    detectedMood = result.mood;
    confidence = result.confidence;
  } else if (inputType === 'voice') {
    if (!req.file) {
      res.status(400).json({ status: 'error', message: 'No valid audio file uploaded.' });
      return;
    }
    const transcript = typeof req.body?.transcript === 'string' ? req.body.transcript : undefined;
    const result = detectMoodFromVoice(req.file.buffer, transcript);
    detectedMood = result.mood;
    confidence = result.confidence;
  } else if (inputType === 'face') {
    const imageData = String(req.body?.image_data ?? '');
    if (!imageData) {
      res.status(400).json({ status: 'error', message: 'No image data provided.' });
      return;
    }
    const result = detectMoodFromFace(imageData);
    detectedMood = result.mood;
    confidence = result.confidence;
  } else if (inputType === 'quick') {
    const validMood = normalizeMood(String(req.body?.mood ?? ''));
    if (!validMood) {
      res.status(400).json({ status: 'error', message: 'Invalid mood selected.' });
      return;
    }
    detectedMood = validMood;
    confidence = 1.0;
  } else {
    res.status(400).json({
      status: 'error',
      message: 'Invalid detection type. Use "text", "voice", "face", or "quick".',
    });
    return;
  }

  try {
    await recordMood(req, detectedMood, inputType);
  } catch (err) {
    console.error('detect_mood save error:', err);
  }

  res.json({
    status: 'success',
    mood: detectedMood,
    confidence,
    redirect_url: `recommendation.php?mood=${encodeURIComponent(detectedMood)}`,
  });
});

app.get(['/api/get_movies_api.php', '/api/get_movies_api'], async (req, res) => {
  const mood = typeof req.query.mood === 'string' ? req.query.mood : null;
  const genreParam = typeof req.query.genre === 'string' ? Number(req.query.genre) : null;
  const page = Math.max(1, Number(req.query.page || 1));

  if (!mood && !genreParam) {
    res.status(400).json({ status: 'error', message: 'Missing "mood" or "genre" parameter.' });
    return;
  }

  const { movies, genreIdUsed, genreLabel, apiNotice, source } = await fetchMoviesByMoodOrGenre({
    mood,
    genreId: genreParam,
    page,
    shuffleFallback: page > 1,
  });

  res.json({
    status: 'success',
    page,
    results: movies,
    mood_used: mood,
    genre_id_used: genreIdUsed,
    genre_label: genreLabel,
    source,
    notice: apiNotice,
  });
});

app.post(['/api/save_favorite.php', '/api/save_favorite'], ensureGuestSession, async (req, res) => {
  const s = getSession(req);
  const movieId = Number(req.body?.movie_id);
  const title = String(req.body?.title ?? '').trim();
  const poster = String(req.body?.poster ?? 'assets/img/no_poster.svg').trim();
  const mood = String(req.body?.mood ?? s.last_detected_mood ?? 'Unknown').trim();
  const overview = typeof req.body?.overview === 'string' ? req.body.overview.trim() : undefined;
  const year = typeof req.body?.year === 'string' ? req.body.year.trim() : undefined;
  const voteAverage = req.body?.vote_average !== undefined ? Number(req.body.vote_average) : undefined;

  if (!movieId || !title) {
    res.status(400).json({ status: 'error', message: 'Missing movie_id or title.' });
    return;
  }

  try {
    const status = await saveFavoriteForReq(req, movieId, title, poster, mood, {
      overview,
      year,
      vote_average: Number.isFinite(voteAverage) ? voteAverage : undefined,
    });

    if (status === 'exists') {
      res.json({ status: 'info', message: 'Movie is already in your favorites.' });
      return;
    }
    res.json({ status: 'success', message: 'Movie added to favorites!' });
  } catch (err) {
    console.error('save_favorite error:', err);
    res.status(500).json({ status: 'error', message: 'Database error while saving favorite.' });
  }
});

app.post(['/api/remove_favorite.php', '/api/remove_favorite'], ensureGuestSession, async (req, res) => {
  const movieId = Number(req.body?.movie_id);
  if (!movieId) {
    res.status(400).json({ status: 'error', message: 'Missing movie_id.' });
    return;
  }

  try {
    const removed = await removeFavoriteForReq(req, movieId);
    if (removed) {
      res.json({ status: 'success', message: 'Movie removed from favorites.' });
    } else {
      res.status(404).json({ status: 'error', message: 'Movie not found in favorites.' });
    }
  } catch (err) {
    console.error('remove_favorite error:', err);
    res.status(500).json({ status: 'error', message: 'Database error while removing favorite.' });
  }
});

app.get(['/api/health', '/health'], (_req, res) => {
  res.json({
    status: 'active',
    service: 'MoodAI Node.js Backend',
    tmdbConfigured: Boolean(process.env.TMDB_API_KEY?.trim()),
    supabaseConfigured: isSupabaseConfigured(),
    runtime: process.env.VERCEL ? 'vercel' : 'node',
  });
});

app.get('/genre', (req, res) => {
  const mood = typeof req.query.mood === 'string' ? req.query.mood : 'Default';
  res.json({ mood, genre_id: getGenreForMood(mood) });
});

// Start HTTP server locally / in AI Studio; export app for Vercel serverless
if (!process.env.VERCEL) {
  app.listen(PORT, HOST, () => {
    console.log(`Mood-Based Movie Recommendation System running on http://${HOST}:${PORT}`);
  });
}

export default app;
