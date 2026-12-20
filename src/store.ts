import { getSupabaseClient } from './supabase.js';

export type MoodInputType = 'text' | 'voice' | 'face' | 'quick';

export interface User {
  user_id: number;
  username: string;
  email: string;
  password: string; // bcrypt hash
  isGuest: boolean;
  created_at: Date;
}

export interface MoodHistoryEntry {
  id: number;
  user_id: number;
  mood: string;
  type: MoodInputType;
  timestamp: Date;
}

export interface FavoriteMovie {
  id: number;
  user_id: number;
  tmdb_movie_id: number;
  movie_title: string;
  movie_poster: string;
  mood_tag: string;
  overview?: string;
  vote_average?: number;
  year?: string;
  saved_at: Date;
}

export interface MoodInsights {
  total: number;
  topMood: string;
  moodCounts: Array<{ mood: string; count: number; percent: number }>;
  typeCounts: Record<MoodInputType, number>;
}

// --- In-memory fallback (used automatically when Supabase env vars are not set) ---
const usersByEmail = new Map<string, User>();
const usersById = new Map<number, User>();
const moodHistory: MoodHistoryEntry[] = [];
const favorites: FavoriteMovie[] = [];

const MAX_MEMORY_ITEMS = 60;
let nextUserId = 1;
let nextHistoryId = 1;
let nextFavoriteId = 1;

export function computeInsights(entries: MoodHistoryEntry[]): MoodInsights {
  const total = entries.length;
  const moodMap = new Map<string, number>();
  const typeCounts: Record<MoodInputType, number> = { face: 0, text: 0, voice: 0, quick: 0 };

  for (const e of entries) {
    moodMap.set(e.mood, (moodMap.get(e.mood) ?? 0) + 1);
    typeCounts[e.type] = (typeCounts[e.type] ?? 0) + 1;
  }

  const moodCounts = Array.from(moodMap.entries())
    .map(([mood, count]) => ({
      mood,
      count,
      percent: total > 0 ? Math.round((count / total) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  return {
    total,
    topMood: moodCounts[0]?.mood ?? 'None yet',
    moodCounts,
    typeCounts,
  };
}

// --- Users ---
export async function findUserByEmail(email: string): Promise<User | undefined> {
  const normalized = email.trim().toLowerCase();
  const supabase = getSupabaseClient();

  if (supabase) {
    const { data, error } = await supabase
      .from('users')
      .select('user_id, username, email, password, created_at')
      .eq('email', normalized)
      .maybeSingle();

    if (error) {
      console.error('Supabase findUserByEmail error:', error);
      throw new Error('Database error while looking up user.', { cause: error });
    }
    if (!data) return undefined;

    return {
      user_id: Number(data.user_id),
      username: String(data.username),
      email: String(data.email),
      password: String(data.password),
      isGuest: false,
      created_at: new Date(data.created_at),
    };
  }

  return usersByEmail.get(normalized);
}

export async function createUser(username: string, email: string, passwordHash: string): Promise<User> {
  const normalizedEmail = email.trim().toLowerCase();
  const cleanName = username.trim();
  const supabase = getSupabaseClient();

  if (supabase) {
    const { data, error } = await supabase
      .from('users')
      .insert({
        username: cleanName,
        email: normalizedEmail,
        password: passwordHash,
      })
      .select('user_id, username, email, password, created_at')
      .single();

    if (error) {
      console.error('Supabase createUser error:', error);
      throw new Error('Database error while creating user.', { cause: error });
    }

    return {
      user_id: Number(data.user_id),
      username: String(data.username),
      email: String(data.email),
      password: String(data.password),
      isGuest: false,
      created_at: new Date(data.created_at),
    };
  }

  const user: User = {
    user_id: nextUserId++,
    username: cleanName,
    email: normalizedEmail,
    password: passwordHash,
    isGuest: false,
    created_at: new Date(),
  };
  usersByEmail.set(normalizedEmail, user);
  usersById.set(user.user_id, user);
  return user;
}

// --- Mood History (registered users) ---
export async function addMoodHistory(userId: number, mood: string, type: MoodInputType): Promise<MoodHistoryEntry> {
  const supabase = getSupabaseClient();

  if (supabase) {
    const { data, error } = await supabase
      .from('user_mood_history')
      .insert({
        user_id: userId,
        mood,
        input_type: type,
      })
      .select('id, user_id, mood, input_type, detected_at')
      .single();

    if (error) {
      console.error('Supabase addMoodHistory error:', error);
      throw new Error('Database error while saving mood history.', { cause: error });
    }

    return {
      id: Number(data.id),
      user_id: Number(data.user_id),
      mood: String(data.mood),
      type: data.input_type as MoodInputType,
      timestamp: new Date(data.detected_at),
    };
  }

  const entry: MoodHistoryEntry = {
    id: nextHistoryId++,
    user_id: userId,
    mood,
    type,
    timestamp: new Date(),
  };
  moodHistory.push(entry);

  const userEntries = moodHistory.filter((e) => e.user_id === userId);
  if (userEntries.length > MAX_MEMORY_ITEMS) {
    const idx = moodHistory.findIndex((e) => e.id === userEntries[0].id);
    if (idx !== -1) moodHistory.splice(idx, 1);
  }
  return entry;
}

export async function getMoodHistoryForUser(userId: number): Promise<MoodHistoryEntry[]> {
  const supabase = getSupabaseClient();

  if (supabase) {
    const { data, error } = await supabase
      .from('user_mood_history')
      .select('id, user_id, mood, input_type, detected_at')
      .eq('user_id', userId)
      .order('detected_at', { ascending: false })
      .limit(100);

    if (error) {
      console.error('Supabase getMoodHistoryForUser error:', error);
      throw new Error('Database error while loading mood history.', { cause: error });
    }

    return (data ?? []).map((row) => ({
      id: Number(row.id),
      user_id: Number(row.user_id),
      mood: String(row.mood),
      type: row.input_type as MoodInputType,
      timestamp: new Date(row.detected_at),
    }));
  }

  return moodHistory
    .filter((entry) => entry.user_id === userId)
    .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
}

export async function getMoodInsightsForUser(userId: number): Promise<MoodInsights> {
  const entries = await getMoodHistoryForUser(userId);
  return computeInsights(entries);
}

// --- Favorites (registered users) ---
export async function findFavorite(userId: number, movieId: number): Promise<FavoriteMovie | undefined> {
  const supabase = getSupabaseClient();

  if (supabase) {
    const { data, error } = await supabase
      .from('user_favorites')
      .select('id, user_id, tmdb_movie_id, movie_title, movie_poster, mood_tag, overview, vote_average, year, saved_at')
      .eq('user_id', userId)
      .eq('tmdb_movie_id', movieId)
      .maybeSingle();

    if (error) {
      console.error('Supabase findFavorite error:', error);
      throw new Error('Database error while checking favorites.', { cause: error });
    }
    if (!data) return undefined;

    return {
      id: Number(data.id),
      user_id: Number(data.user_id),
      tmdb_movie_id: Number(data.tmdb_movie_id),
      movie_title: String(data.movie_title),
      movie_poster: String(data.movie_poster || 'assets/img/no_poster.svg'),
      mood_tag: String(data.mood_tag || 'Unknown'),
      overview: data.overview ? String(data.overview) : undefined,
      vote_average: data.vote_average !== null && data.vote_average !== undefined ? Number(data.vote_average) : undefined,
      year: data.year ? String(data.year) : undefined,
      saved_at: new Date(data.saved_at),
    };
  }

  return favorites.find((fav) => fav.user_id === userId && fav.tmdb_movie_id === movieId);
}

export async function getFavoritesForUser(userId: number): Promise<FavoriteMovie[]> {
  const supabase = getSupabaseClient();

  if (supabase) {
    const { data, error } = await supabase
      .from('user_favorites')
      .select('id, user_id, tmdb_movie_id, movie_title, movie_poster, mood_tag, overview, vote_average, year, saved_at')
      .eq('user_id', userId)
      .order('saved_at', { ascending: false })
      .limit(100);

    if (error) {
      console.error('Supabase getFavoritesForUser error:', error);
      throw new Error('Database error while loading favorites.', { cause: error });
    }

    return (data ?? []).map((row) => ({
      id: Number(row.id),
      user_id: Number(row.user_id),
      tmdb_movie_id: Number(row.tmdb_movie_id),
      movie_title: String(row.movie_title),
      movie_poster: String(row.movie_poster || 'assets/img/no_poster.svg'),
      mood_tag: String(row.mood_tag || 'Unknown'),
      overview: row.overview ? String(row.overview) : undefined,
      vote_average: row.vote_average !== null && row.vote_average !== undefined ? Number(row.vote_average) : undefined,
      year: row.year ? String(row.year) : undefined,
      saved_at: new Date(row.saved_at),
    }));
  }

  return favorites
    .filter((fav) => fav.user_id === userId)
    .sort((a, b) => b.saved_at.getTime() - a.saved_at.getTime());
}

export async function getFavoriteIdsForUser(userId: number): Promise<number[]> {
  const favs = await getFavoritesForUser(userId);
  return favs.map((f) => f.tmdb_movie_id);
}

export async function addFavorite(
  userId: number,
  movieId: number,
  title: string,
  poster: string,
  moodTag: string,
  meta?: { overview?: string; vote_average?: number; year?: string }
): Promise<FavoriteMovie> {
  const cleanPoster = poster || 'assets/img/no_poster.svg';
  const cleanMood = moodTag || 'Unknown';
  const supabase = getSupabaseClient();

  if (supabase) {
    const { data, error } = await supabase
      .from('user_favorites')
      .insert({
        user_id: userId,
        tmdb_movie_id: movieId,
        movie_title: title,
        movie_poster: cleanPoster,
        mood_tag: cleanMood,
        overview: meta?.overview ?? null,
        vote_average: meta?.vote_average ?? null,
        year: meta?.year ?? null,
      })
      .select('id, user_id, tmdb_movie_id, movie_title, movie_poster, mood_tag, overview, vote_average, year, saved_at')
      .single();

    if (error) {
      console.error('Supabase addFavorite error:', error);
      throw new Error('Database error while saving favorite.', { cause: error });
    }

    return {
      id: Number(data.id),
      user_id: Number(data.user_id),
      tmdb_movie_id: Number(data.tmdb_movie_id),
      movie_title: String(data.movie_title),
      movie_poster: String(data.movie_poster || 'assets/img/no_poster.svg'),
      mood_tag: String(data.mood_tag || 'Unknown'),
      overview: data.overview ? String(data.overview) : undefined,
      vote_average: data.vote_average !== null && data.vote_average !== undefined ? Number(data.vote_average) : undefined,
      year: data.year ? String(data.year) : undefined,
      saved_at: new Date(data.saved_at),
    };
  }

  const userFavs = favorites.filter((f) => f.user_id === userId);
  if (userFavs.length >= MAX_MEMORY_ITEMS) {
    const idx = favorites.findIndex((f) => f.id === userFavs[0].id);
    if (idx !== -1) favorites.splice(idx, 1);
  }

  const fav: FavoriteMovie = {
    id: nextFavoriteId++,
    user_id: userId,
    tmdb_movie_id: movieId,
    movie_title: title,
    movie_poster: cleanPoster,
    mood_tag: cleanMood,
    overview: meta?.overview,
    vote_average: meta?.vote_average,
    year: meta?.year,
    saved_at: new Date(),
  };
  favorites.push(fav);
  return fav;
}

export async function removeFavorite(userId: number, movieId: number): Promise<boolean> {
  const supabase = getSupabaseClient();

  if (supabase) {
    const { data, error } = await supabase
      .from('user_favorites')
      .delete()
      .eq('user_id', userId)
      .eq('tmdb_movie_id', movieId)
      .select('id');

    if (error) {
      console.error('Supabase removeFavorite error:', error);
      throw new Error('Database error while removing favorite.', { cause: error });
    }
    return Boolean(data && data.length > 0);
  }

  const idx = favorites.findIndex((fav) => fav.user_id === userId && fav.tmdb_movie_id === movieId);
  if (idx === -1) return false;
  favorites.splice(idx, 1);
  return true;
}
