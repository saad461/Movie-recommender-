import { getGenreForMood } from './moodEngine.js';

export interface MovieItem {
  id: number;
  title: string;
  vote_average: number;
  overview: string;
  year: string;
  genre_label: string;
  poster_path: string;
  poster_full_path: string;
}

const GENRE_LABELS: Record<number, string> = {
  35: 'Comedy',
  18: 'Drama',
  28: 'Action',
  10751: 'Family & Adventure',
  53: 'Thriller',
  10749: 'Romance',
  10752: 'War & History',
};

const GENRE_PALETTES: Record<number, [string, string]> = {
  35: ['#f59e0b', '#ea580c'],     // Comedy - warm amber/orange
  18: ['#3b82f6', '#1e3a8a'],     // Drama - deep blue
  28: ['#dc2626', '#7f1d1d'],     // Action - crimson
  10751: ['#10b981', '#0f766e'],  // Family - emerald/teal
  53: ['#334155', '#0f172a'],     // Thriller - slate/midnight
  10749: ['#ec4899', '#831843'],  // Romance - rose
  10752: ['#6366f1', '#312e81'],  // War/History - indigo
};

type RawMovie = { id: number; title: string; vote_average: number; year: string; overview: string };

const FALLBACK_MOVIES_BY_GENRE: Record<number, RawMovie[]> = {
  35: [
    { id: 120467, title: 'The Grand Budapest Hotel', vote_average: 8.1, year: '2014', overview: 'A legendary concierge and his lobby boy get wrapped up in a theft of a priceless Renaissance painting.' },
    { id: 8363, title: 'Superbad', vote_average: 7.3, year: '2007', overview: 'Two co-dependent high school seniors set out to make the most of their final days before graduation.' },
    { id: 18785, title: 'The Hangover', vote_average: 7.3, year: '2009', overview: 'Three buddies wake up from a bachelor party in Las Vegas with no memory of the previous night.' },
    { id: 490132, title: 'Green Book', vote_average: 8.2, year: '2018', overview: 'A working-class bouncer becomes the driver for an acclaimed classical pianist on a concert tour.' },
    { id: 398818, title: 'Game Night', vote_average: 6.9, year: '2018', overview: 'A group of friends who meet regularly for game nights find themselves trying to solve a real mystery.' },
    { id: 150689, title: 'Knives Out', vote_average: 7.9, year: '2019', overview: 'A detective investigates the death of a patriarch of an eccentric, combative family.' },
    { id: 353486, title: 'Jumanji: Welcome to the Jungle', vote_average: 6.8, year: '2017', overview: 'Four teenagers are sucked into a magical video game and must play to survive and escape.' },
    { id: 19995, title: 'Palm Springs', vote_average: 7.4, year: '2020', overview: 'Two wedding guests find themselves stuck reliving the same sunny California day together.' },
  ],
  18: [
    { id: 278, title: 'The Shawshank Redemption', vote_average: 8.7, year: '1994', overview: 'Two imprisoned men bond over a number of years, finding solace and eventual redemption.' },
    { id: 13, title: 'Forrest Gump', vote_average: 8.5, year: '1994', overview: 'The story of an earnest man whose kindness shapes pivotal moments in history.' },
    { id: 497, title: 'The Green Mile', vote_average: 8.5, year: '1999', overview: 'A death row guard discovers that an inmate possesses a miraculous gift.' },
    { id: 244786, title: 'Whiplash', vote_average: 8.4, year: '2014', overview: 'A promising young drummer enrolls at a cut-throat music conservatory.' },
    { id: 1402, title: 'The Pursuit of Happyness', vote_average: 7.9, year: '2006', overview: 'A struggling salesman takes custody of his son as he begins a life-changing internship.' },
    { id: 334541, title: 'Manchester by the Sea', vote_average: 7.5, year: '2016', overview: 'A quiet janitor returns to his hometown to care for his teenage nephew.' },
    { id: 769, title: 'Good Will Hunting', vote_average: 8.2, year: '1997', overview: 'A gifted janitor at MIT needs help from a therapist to find direction in life.' },
    { id: 398173, title: 'Dead Poets Society', vote_average: 8.3, year: '1989', overview: 'An English teacher inspires his students to seize the day through poetry.' },
  ],
  28: [
    { id: 155, title: 'The Dark Knight', vote_average: 8.5, year: '2008', overview: 'Batman raises the stakes in his war on crime against the Joker.' },
    { id: 76341, title: 'Mad Max: Fury Road', vote_average: 7.6, year: '2015', overview: 'In a stark desert wasteland, rebels flee a tyrant in a high-octane road war.' },
    { id: 245891, title: 'John Wick', vote_average: 7.4, year: '2014', overview: 'A retired hitman returns to the underworld seeking vengeance.' },
    { id: 603, title: 'The Matrix', vote_average: 8.2, year: '1999', overview: 'A hacker discovers the shocking truth about reality and his role in fighting its controllers.' },
    { id: 98, title: 'Gladiator', vote_average: 8.2, year: '2000', overview: 'A betrayed Roman general rises through the ranks of the arena to seek justice.' },
    { id: 293660, title: 'Deadpool', vote_average: 7.6, year: '2016', overview: 'A wisecracking mercenary hunts down the man who nearly destroyed his life.' },
    { id: 361743, title: 'Top Gun: Maverick', vote_average: 8.2, year: '2022', overview: 'After thirty years of service, Maverick trains a detachment of graduates for a specialized mission.' },
    { id: 299534, title: 'Avengers: Endgame', vote_average: 8.3, year: '2019', overview: 'The remaining Avengers assemble once more to reverse a devastating loss.' },
  ],
  10751: [
    { id: 129, title: 'Spirited Away', vote_average: 8.5, year: '2001', overview: 'A young girl enters a magical world of spirits and must find courage to save her family.' },
    { id: 354912, title: 'Coco', vote_average: 8.2, year: '2017', overview: 'An aspiring musician embarks on an extraordinary journey to the Land of the Dead.' },
    { id: 109445, title: 'Frozen', vote_average: 7.2, year: '2013', overview: 'A fearless optimist sets off on an epic journey to end an eternal winter.' },
    { id: 10681, title: 'WALL·E', vote_average: 8.1, year: '2008', overview: 'A small waste-collecting robot embarks on a space journey that decides the fate of humanity.' },
    { id: 150540, title: 'Inside Out', vote_average: 7.9, year: '2015', overview: 'Inside a young girl’s mind, five emotions navigate the challenges of a big move.' },
    { id: 324857, title: 'Spider-Man: Into the Spider-Verse', vote_average: 8.4, year: '2018', overview: 'Teenager Miles Morales becomes Spider-Man and teams up with heroes from other dimensions.' },
    { id: 2062, title: 'Ratatouille', vote_average: 7.8, year: '2007', overview: 'A rat with an extraordinary sense of taste dreams of becoming a renowned Paris chef.' },
    { id: 14160, title: 'Up', vote_average: 8.0, year: '2009', overview: 'A retired balloon salesman ties thousands of balloons to his house to fulfill a lifelong dream.' },
  ],
  53: [
    { id: 27205, title: 'Inception', vote_average: 8.4, year: '2010', overview: 'A skilled thief enters people’s dreams to plant an idea in a target’s subconscious.' },
    { id: 807, title: 'Se7en', vote_average: 8.4, year: '1995', overview: 'Two detectives hunt a serial killer whose crimes mirror the seven deadly sins.' },
    { id: 11324, title: 'Shutter Island', vote_average: 8.2, year: '2010', overview: 'A U.S. Marshal investigates the disappearance of a patient at a remote hospital.' },
    { id: 496243, title: 'Parasite', vote_average: 8.5, year: '2019', overview: 'Greed and class discrimination threaten a newly formed symbiotic relationship between two families.' },
    { id: 210577, title: 'Gone Girl', vote_average: 7.9, year: '2014', overview: 'With his wife’s disappearance dominating the news, a man becomes the prime suspect.' },
    { id: 329865, title: 'Arrival', vote_average: 7.6, year: '2016', overview: 'A linguist works with the military to communicate with alien lifeforms.' },
    { id: 146233, title: 'Prisoners', vote_average: 8.1, year: '2013', overview: 'When two young girls disappear, a desperate father takes matters into his own hands.' },
    { id: 1124, title: 'The Prestige', vote_average: 8.2, year: '2006', overview: 'Two rival magicians engage in a dangerous battle to create the ultimate illusion.' },
  ],
  10749: [
    { id: 313369, title: 'La La Land', vote_average: 7.9, year: '2016', overview: 'An aspiring actress and a dedicated jazz musician fall in love while chasing dreams in Los Angeles.' },
    { id: 4348, title: 'Pride & Prejudice', vote_average: 8.1, year: '2005', overview: 'Sparks fly when spirited Elizabeth Bennet meets single, rich, and proud Mr. Darcy.' },
    { id: 122906, title: 'About Time', vote_average: 7.9, year: '2013', overview: 'A young man learns he can travel in time and uses the gift to improve his life and love.' },
    { id: 19913, title: '(500) Days of Summer', vote_average: 7.3, year: '2009', overview: 'An offbeat romantic comedy about a woman who doesn’t believe true love exists.' },
    { id: 372058, title: 'Your Name.', vote_average: 8.5, year: '2016', overview: 'Two strangers find themselves linked in a bizarre way across time and distance.' },
    { id: 11036, title: 'The Notebook', vote_average: 7.9, year: '2004', overview: 'An elderly man reads the story of a passionate summer romance to a woman in a nursing home.' },
    { id: 76, title: 'Before Sunrise', vote_average: 8.0, year: '1995', overview: 'A young man and woman meet on a train in Europe and spend one unforgettable evening in Vienna.' },
    { id: 152601, title: 'Her', vote_average: 7.9, year: '2013', overview: 'A lonely writer develops an unexpected bond with an intelligent operating system.' },
  ],
  10752: [
    { id: 374720, title: 'Dunkirk', vote_average: 7.5, year: '2017', overview: 'Allied soldiers are surrounded by enemy forces and await evacuation during World War II.' },
    { id: 530915, title: '1917', vote_average: 8.0, year: '2019', overview: 'Two British soldiers race against time across enemy territory to deliver a crucial message.' },
    { id: 857, title: 'Saving Private Ryan', vote_average: 8.2, year: '1998', overview: 'Following the Normandy landings, a squad travels behind enemy lines to find a paratrooper.' },
    { id: 424, title: "Schindler's List", vote_average: 8.6, year: '1993', overview: 'A businessman becomes an unlikely savior for over a thousand people during World War II.' },
    { id: 205596, title: 'The Imitation Game', vote_average: 8.0, year: '2014', overview: 'A mathematician leads a team attempting to crack the Enigma code.' },
    { id: 324786, title: 'Hacksaw Ridge', vote_average: 8.2, year: '2016', overview: 'A conscientious objector serves as a combat medic and saves dozens of lives without carrying a weapon.' },
    { id: 872585, title: 'Oppenheimer', vote_average: 8.1, year: '2023', overview: 'The story of the physicist who led the Manhattan Project during World War II.' },
    { id: 228150, title: 'Fury', vote_average: 7.5, year: '2014', overview: 'A battle-hardened tank crew undertakes a deadly mission behind enemy lines.' },
  ],
};

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapTitle(title: string, maxChars = 16): string[] {
  const words = title.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if ((current + ' ' + word).length <= maxChars) {
      current += ' ' + word;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 4);
}

export function buildPosterSvg(params: {
  title: string;
  genreId: number;
  year?: string;
  rating?: number;
}): string {
  const [c1, c2] = GENRE_PALETTES[params.genreId] ?? ['#4b0082', '#6f42c1'];
  const genreLabel = escapeXml(GENRE_LABELS[params.genreId] ?? 'Featured');
  const yearLabel = escapeXml(params.year || '');
  const ratingLabel = params.rating ? `★ ${Number(params.rating).toFixed(1)}` : '';
  const lines = wrapTitle(params.title.trim() || 'Movie');

  const startY = 345 - (lines.length - 1) * 24;
  const textEls = lines
    .map(
      (line, idx) =>
        `<text x="250" y="${startY + idx * 52}" text-anchor="middle" fill="#ffffff" font-family="Segoe UI, Arial, sans-serif" font-size="40" font-weight="800">${escapeXml(line)}</text>`
    )
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="750" viewBox="0 0 500 750">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${c1}"/>
      <stop offset="100%" stop-color="${c2}"/>
    </linearGradient>
  </defs>
  <rect width="500" height="750" fill="url(#g)"/>
  <circle cx="420" cy="110" r="140" fill="rgba(255,255,255,0.08)"/>
  <circle cx="80" cy="650" r="160" fill="rgba(0,0,0,0.16)"/>
  <rect x="28" y="28" width="444" height="694" rx="22" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="2.5"/>
  <text x="250" y="102" text-anchor="middle" fill="rgba(255,255,255,0.88)" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="700" letter-spacing="3">${genreLabel.toUpperCase()}</text>
  ${textEls}
  <line x1="170" y1="530" x2="330" y2="530" stroke="rgba(255,255,255,0.4)" stroke-width="2"/>
  <text x="250" y="580" text-anchor="middle" fill="#fde047" font-family="Segoe UI, Arial, sans-serif" font-size="26" font-weight="700">${escapeXml(ratingLabel)}</text>
  <text x="250" y="625" text-anchor="middle" fill="rgba(255,255,255,0.8)" font-family="Segoe UI, Arial, sans-serif" font-size="22" font-weight="600">${yearLabel}</text>
  <text x="250" y="685" text-anchor="middle" fill="rgba(255,255,255,0.55)" font-family="Segoe UI, Arial, sans-serif" font-size="15" font-weight="600">AI RECOMMENDER</text>
</svg>`;
}

export function getGenreLabel(genreId: number): string {
  return GENRE_LABELS[genreId] ?? 'Featured';
}

function makeFallbackPosters(movies: RawMovie[], genreId: number, shuffle: boolean): MovieItem[] {
  const list = shuffle ? [...movies].sort(() => Math.random() - 0.5) : movies;
  const genreLabel = getGenreLabel(genreId);
  return list.map((m) => {
    const posterUrl = `/api/poster?title=${encodeURIComponent(m.title)}&genre=${genreId}&year=${encodeURIComponent(m.year)}&rating=${m.vote_average}`;
    return {
      id: m.id,
      title: m.title,
      vote_average: m.vote_average,
      overview: m.overview,
      year: m.year,
      genre_label: genreLabel,
      poster_path: posterUrl,
      poster_full_path: posterUrl,
    };
  });
}

export async function fetchMoviesByMoodOrGenre(options: {
  mood?: string | null;
  genreId?: number | null;
  page?: number;
  shuffleFallback?: boolean;
}): Promise<{
  movies: MovieItem[];
  genreIdUsed: number;
  genreLabel: string;
  apiNotice: string | null;
  source: 'tmdb' | 'fallback';
}> {
  const genreIdUsed = options.mood ? getGenreForMood(options.mood) : Number(options.genreId || 35);
  const genreLabel = getGenreLabel(genreIdUsed);
  const page = Math.max(1, Number(options.page || 1));
  const apiKey = process.env.TMDB_API_KEY?.trim();
  const baseUrl = (process.env.TMDB_BASE_URL || 'https://api.themoviedb.org/3/').replace(/\/?$/, '/');

  if (!apiKey) {
    const sample = FALLBACK_MOVIES_BY_GENRE[genreIdUsed] ?? FALLBACK_MOVIES_BY_GENRE[35];
    return {
      movies: makeFallbackPosters(sample, genreIdUsed, Boolean(options.shuffleFallback)),
      genreIdUsed,
      genreLabel,
      apiNotice: 'Showing curated catalog (no TMDB_API_KEY set yet). Add a free TMDB API key for live posters, trailers, and endless pages.',
      source: 'fallback',
    };
  }

  try {
    const url = new URL('discover/movie', baseUrl);
    url.searchParams.set('api_key', apiKey);
    url.searchParams.set('with_genres', String(genreIdUsed));
    url.searchParams.set('sort_by', 'popularity.desc');
    url.searchParams.set('language', 'en-US');
    url.searchParams.set('page', String(page));
    url.searchParams.set('include_adult', 'false');

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const response = await fetch(url.toString(), { signal: controller.signal });
    clearTimeout(timeout);

    if (!response.ok) {
      throw new Error(`TMDB returned status ${response.status}`);
    }

    const data = (await response.json()) as {
      results?: Array<{
        id: number;
        title: string;
        vote_average?: number;
        overview?: string;
        release_date?: string;
        poster_path?: string | null;
      }>;
    };

    const results: MovieItem[] = (data.results ?? []).map((movie) => {
      const year = movie.release_date ? movie.release_date.slice(0, 4) : '';
      const rating = movie.vote_average ?? 0;
      const poster = movie.poster_path
        ? `https://image.tmdb.org/t/p/w500${movie.poster_path}`
        : `/api/poster?title=${encodeURIComponent(movie.title)}&genre=${genreIdUsed}&year=${encodeURIComponent(year)}&rating=${rating}`;
      return {
        id: movie.id,
        title: movie.title,
        vote_average: rating,
        overview: movie.overview ?? '',
        year,
        genre_label: genreLabel,
        poster_path: poster,
        poster_full_path: poster,
      };
    });

    return {
      movies: results,
      genreIdUsed,
      genreLabel,
      apiNotice: null,
      source: 'tmdb',
    };
  } catch (err) {
    const sample = FALLBACK_MOVIES_BY_GENRE[genreIdUsed] ?? FALLBACK_MOVIES_BY_GENRE[35];
    const message = err instanceof Error ? err.message : 'Upstream TMDB request failed';
    return {
      movies: makeFallbackPosters(sample, genreIdUsed, Boolean(options.shuffleFallback)),
      genreIdUsed,
      genreLabel,
      apiNotice: `Live TMDB fetch unavailable (${message}). Showing curated catalog.`,
      source: 'fallback',
    };
  }
}
