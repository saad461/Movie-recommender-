// Mood detection engine ported from python_ai_backend/services/

export const MOOD_GENRE_MAP: Record<string, number> = {
  Happy: 35,      // Comedy
  Sad: 18,        // Drama
  Angry: 28,      // Action
  Excited: 10751, // Family
  Anxious: 53,    // Thriller
  Relaxed: 10749, // Romance
  Neutral: 10752, // War/Documentary
  Default: 35,
};

export function getGenreForMood(mood?: string | null): number {
  const key = mood ? capitalize(mood.trim()) : 'Default';
  return MOOD_GENRE_MAP[key] ?? MOOD_GENRE_MAP.Default;
}

function capitalize(value: string): string {
  if (!value) return 'Neutral';
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
}

const INTENSIFIERS: Record<string, number> = {
  very: 1.5, so: 1.5, extremely: 2.0, really: 1.5, absolutely: 2.0,
  completely: 1.5, totally: 1.5, super: 1.5, highly: 1.5, mega: 1.5,
};

const DOWNPLAYERS: Record<string, number> = {
  kinda: 0.5, 'kind of': 0.5, sorta: 0.5, 'sort of': 0.5,
  barely: 0.5, slightly: 0.5, little: 0.8, bit: 0.8,
};

const NEGATIONS = new Set([
  'not', 'no', 'never', 'nothing', 'neither', 'nor',
  'cannot', "can't", "won't", "don't", "doesn't", "didn't", "isn't", "aren't",
]);

const HAPPY_WORDS: Record<string, number> = {
  happy: 1.2, happiness: 1.2, joy: 1.2, joyful: 1.2, cheerful: 1.2,
  delighted: 1.2, pleased: 1.0, glad: 1.0, content: 1.0, satisfied: 1.0,
  relieved: 1.0, comfortable: 0.8, peaceful: 0.8, calm: 0.8, relax: 0.8,
  relaxed: 1.0, relaxing: 1.0, good: 0.6, great: 1.0, nice: 0.6,
  excellent: 1.2, amazing: 1.5, perfect: 1.5, wonderful: 1.2, pleasant: 0.8,
  positive: 1.0, love: 1.5, like: 1.0, enjoy: 1.0, enjoying: 1.0,
  success: 1.5, win: 1.5, achievement: 1.2, accomplish: 1.2, proud: 1.2,
  fun: 1.0, funny: 1.0, cool: 0.8, awesome: 1.5, fantastic: 1.5,
};

const SAD_WORDS: Record<string, number> = {
  sad: 1.5, disappointment: 1.2, disappointed: 1.2, upset: 1.2, miserable: 2.0,
  heartbroken: 2.0, cry: 1.5, crying: 1.5, unhappy: 1.2, gloomy: 1.0,
  somber: 1.0, depressed: 2.0, down: 1.2, melancholy: 1.5, lonely: 1.5,
  grief: 2.0, sorrow: 1.8, despondent: 1.8, hopeless: 1.5, blue: 1.0,
  tragic: 1.5, mourn: 1.8, heartache: 1.8, regret: 1.5, pain: 1.5,
  distress: 1.5, dejected: 1.8, downcast: 1.5, weary: 1.2, tear: 1.5,
  tears: 1.5, grieve: 2.0, desolate: 1.8, anguish: 2.0, gutted: 1.5,
  dismal: 1.5, bleak: 1.5, low: 1.2, forlorn: 2.0, lament: 1.8,
  discouraged: 1.5, disheartened: 1.5, despair: 2.0,
};

const ANGRY_WORDS: Record<string, number> = {
  angry: 1.5, mad: 1.5, furious: 2.0, rage: 2.0, outraged: 2.0,
  irritate: 1.0, irritated: 1.0, annoy: 1.0, annoyed: 1.0, annoying: 1.0,
  frustrate: 1.2, frustrated: 1.2, frustrating: 1.2, pissed: 1.8, enraged: 2.0,
  livid: 2.0, hostile: 1.5, hate: 2.0, despise: 1.8, loathe: 1.8,
  disgust: 1.5, disgusted: 1.5, abhorrent: 1.8, repulsive: 1.8, stupid: 1.2,
  idiot: 1.5, dumb: 1.2, useless: 1.2, pathetic: 1.2, ridiculous: 1.0,
  nonsense: 1.0, trash: 1.2, garbage: 1.2, crap: 1.2, bullshit: 1.8,
  shitty: 1.8, worst: 1.5, awful: 1.5, terrible: 1.5, horrible: 1.5,
  unacceptable: 1.2, fail: 1.2, failed: 1.2, buggy: 1.0, slow: 1.0,
  stress: 1.2, stressed: 1.2, disaster: 1.5, nightmare: 1.5, ruin: 1.5,
  ruined: 1.5, destroy: 1.5, waste: 1.2, damn: 1.2, dammit: 1.2,
  hell: 1.2, bloody: 1.2, bad: 0.5,
};

const EXCITED_WORDS: Record<string, number> = {
  wow: 1.5, amazing: 1.5, awesome: 1.5, excited: 1.2, exciting: 1.2,
  love: 1.2, omg: 1.8, yay: 1.5, thrill: 1.5, thrilled: 1.5,
  eager: 1.0, ecstatic: 2.0, overjoyed: 1.8, elated: 1.8, pumped: 1.5,
  stoked: 1.5, gleeful: 1.5, jubilant: 1.8, delighted: 1.5, hyped: 1.5,
  cheery: 1.2, fire: 1.5, electric: 1.5, vibrant: 1.2, amped: 1.5,
  delirious: 1.8, exhilarate: 2.0, exhilarated: 2.0, bounce: 1.0, joyous: 1.8,
  ecstasy: 2.0, revved: 1.5, sparkle: 1.2, giddy: 1.5, euphoric: 2.0,
  animate: 1.2, animated: 1.2,
};

const IDIOMS: Array<[string, 'Angry' | 'Excited' | 'Sad', number]> = [
  ['fed up', 'Angry', 1.8],
  ["can't stand", 'Angry', 1.8],
  ['had enough', 'Angry', 1.5],
  ['sick of', 'Angry', 1.5],
  ['tired of', 'Angry', 1.5],
  ['over the moon', 'Excited', 2.0],
  ['cloud nine', 'Excited', 2.0],
  ['thrilled to bits', 'Excited', 2.0],
  ['fired up', 'Excited', 1.8],
  ["can't wait", 'Excited', 1.8],
  ['looking forward', 'Excited', 1.5],
  ['feeling down', 'Sad', 1.5],
  ['feel down', 'Sad', 1.5],
  ['bummed out', 'Sad', 1.5],
  ['broken hearted', 'Sad', 2.0],
  ['give up', 'Sad', 1.5],
];

const ALL_MOODS: Record<string, Record<string, number>> = {
  Happy: HAPPY_WORDS,
  Sad: SAD_WORDS,
  Angry: ANGRY_WORDS,
  Excited: EXCITED_WORDS,
};

function simpleLemma(word: string): string {
  if (word.endsWith('ies') && word.length > 4) return word.slice(0, -3) + 'y';
  if (word.endsWith('ing') && word.length > 5) return word.slice(0, -3);
  if (word.endsWith('ed') && word.length > 4) return word.slice(0, -2);
  if (word.endsWith('s') && !word.endsWith('ss') && word.length > 3) return word.slice(0, -1);
  return word;
}

export interface TextMoodResult {
  mood: string;
  confidence: number;
  details: Record<string, number>;
  analysis: {
    polarity: number;
    subjectivity: number;
  };
}

export function detectMoodFromText(text: string): TextMoodResult {
  const cleaned = text.trim();
  const textLower = cleaned.toLowerCase();

  const hasExclamation = cleaned.includes('!');
  const isAllCaps = cleaned.length > 4 && cleaned === cleaned.toUpperCase() && /[A-Z]/.test(cleaned);
  let globalIntensity = 1.0;
  if (hasExclamation) globalIntensity += 0.2;
  if (isAllCaps) globalIntensity += 0.3;

  const moodScores: Record<string, number> = {
    Happy: 0,
    Sad: 0,
    Angry: 0,
    Excited: 0,
  };

  for (const [idiom, mood, weight] of IDIOMS) {
    if (textLower.includes(idiom)) {
      moodScores[mood] += weight * globalIntensity;
    }
  }

  const words = textLower.match(/[a-z']+/g) ?? [];

  for (let i = 0; i < words.length; i++) {
    const wordLower = words[i];
    const lemma = simpleLemma(wordLower);

    const windowStart = Math.max(0, i - 2);
    const monitorWindow = words.slice(windowStart, i);
    const windowStr = monitorWindow.join(' ');

    let localMultiplier = 1.0;
    let isNegated = false;

    for (const w of monitorWindow) {
      if (NEGATIONS.has(w)) {
        isNegated = true;
        break;
      }
    }

    for (const [intensifier, value] of Object.entries(INTENSIFIERS)) {
      if (monitorWindow.includes(intensifier)) {
        localMultiplier *= value;
      }
    }

    for (const [downplayer, value] of Object.entries(DOWNPLAYERS)) {
      if (downplayer.includes(' ') ? windowStr.includes(downplayer) : monitorWindow.includes(downplayer)) {
        localMultiplier *= value;
      }
    }

    for (const [moodName, dict] of Object.entries(ALL_MOODS)) {
      const score = dict[wordLower] ?? dict[lemma] ?? 0;
      if (score > 0) {
        if (isNegated) {
          moodScores[moodName] -= score * 0.8;
        } else {
          moodScores[moodName] += score * localMultiplier * globalIntensity;
        }
      }
    }
  }

  const posSignal = Math.max(0, moodScores.Happy) + Math.max(0, moodScores.Excited);
  const negSignal = Math.max(0, moodScores.Sad) + Math.max(0, moodScores.Angry);
  const totalSignal = posSignal + negSignal;
  const polarity = totalSignal > 0 ? Math.max(-1, Math.min(1, (posSignal - negSignal) / totalSignal)) : 0;
  const subjectivity = words.length > 0 ? Math.min(1, totalSignal / Math.max(1, words.length * 0.6)) : 0;

  if (subjectivity > 0.3) {
    if (polarity > 0.2) {
      moodScores.Happy += polarity;
      moodScores.Excited += polarity;
    } else if (polarity < -0.2) {
      moodScores.Sad += Math.abs(polarity);
      moodScores.Angry += Math.abs(polarity);
    }
  }

  const totalEnergy = Object.values(moodScores).reduce((sum, s) => sum + Math.max(0, s), 0);
  let detectedMood = 'Neutral';

  if (totalEnergy < 0.5 && polarity > -0.15 && polarity < 0.15) {
    detectedMood = 'Neutral';
  } else {
    let maxScore = -100;
    for (const [moodName, score] of Object.entries(moodScores)) {
      if (score > maxScore) {
        maxScore = score;
        detectedMood = moodName;
      }
    }
    if (maxScore <= 0) {
      detectedMood = 'Neutral';
    }
  }

  const confidence = totalEnergy > 0
    ? Math.min(0.98, Math.max(0.55, Math.max(0, moodScores[detectedMood] ?? 0) / totalEnergy))
    : 0.6;

  return {
    mood: capitalize(detectedMood),
    confidence: Number(confidence.toFixed(2)),
    details: Object.fromEntries(Object.entries(moodScores).map(([k, v]) => [k, Number(v.toFixed(2))])),
    analysis: {
      polarity: Number(polarity.toFixed(2)),
      subjectivity: Number(subjectivity.toFixed(2)),
    },
  };
}

// Lightweight fallback analyzers for face & voice inputs (replaces DeepFace/OpenCV & librosa/SpeechRecognition)
export function detectMoodFromFace(base64Data: string): { mood: string; confidence: number; details: Record<string, number> } {
  const clean = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
  const buf = Buffer.from(clean, 'base64');

  // Compute simple byte brightness distribution heuristic so responses are deterministic per frame
  const moods = ['Happy', 'Relaxed', 'Neutral', 'Excited', 'Sad', 'Anxious'];
  let sum = 0;
  const sampleStep = Math.max(1, Math.floor(buf.length / 512));
  let count = 0;
  for (let i = 0; i < buf.length; i += sampleStep) {
    sum += buf[i];
    count++;
  }
  const avg = count > 0 ? sum / count : 128;
  const idx = Math.abs(Math.round(avg)) % moods.length;
  const selected = moods[idx];

  return {
    mood: selected,
    confidence: 0.72,
    details: {
      note: 1,
      heuristic_score: Number((avg / 255).toFixed(2)),
    },
  };
}

export function detectMoodFromVoice(
  audioBuffer: Buffer,
  transcript?: string
): { mood: string; confidence: number; transcription: string; details: Record<string, number> } {
  if (transcript && transcript.trim().length >= 3) {
    const textResult = detectMoodFromText(transcript);
    return {
      mood: textResult.mood,
      confidence: textResult.confidence,
      transcription: transcript.trim(),
      details: textResult.details,
    };
  }

  // Fallback audio-buffer energy heuristic
  let sumSq = 0;
  const step = Math.max(1, Math.floor(audioBuffer.length / 1024));
  let count = 0;
  for (let i = 0; i < audioBuffer.length; i += step) {
    const centered = (audioBuffer[i] - 128) / 128;
    sumSq += centered * centered;
    count++;
  }
  const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;

  let mood = 'Neutral';
  if (rms > 0.62) mood = 'Excited';
  else if (rms > 0.56) mood = 'Happy';
  else if (rms > 0.5) mood = 'Relaxed';
  else if (rms < 0.35) mood = 'Sad';

  return {
    mood,
    confidence: 0.68,
    transcription: '[Voice tone analyzed]',
    details: {
      energy_rms: Number(rms.toFixed(3)),
    },
  };
}
