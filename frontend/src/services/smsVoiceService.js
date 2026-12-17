import { parseSmsCommand } from './smsNlu.js';
import { SUPABASE_FUNCTION_URL, SUPABASE_PUBLISHABLE_KEY } from './supabaseClient.js';

const VOICE_AI_BASE = (import.meta.env.VITE_VOICE_AI_URL || 'http://127.0.0.1:8001').replace(/\/$/, '');

let lastHealthCheck = { checkedAt: 0, online: false, engines: null };
let inflightHealthCheck = null;
const ttsAudioCache = new Map();
const inflightTtsRequests = new Map();
const MAX_TTS_CACHE_SIZE = 120;

function getFreshVoices() {
  if (typeof window === 'undefined' || !window.speechSynthesis) return [];
  return window.speechSynthesis.getVoices() || [];
}

if (typeof window !== 'undefined' && window.speechSynthesis) {
  getFreshVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged', () => {
    getFreshVoices();
  });
}

function scoreVoice(voice, targetLang) {
  const name = String(voice.name || '').toLowerCase();
  const lang = String(voice.lang || '').toLowerCase();
  const baseLang = targetLang.slice(0, 2).toLowerCase();

  let score = 0;
  if (lang === targetLang.toLowerCase()) score += 60;
  else if (lang.startsWith(baseLang)) score += 35;
  else return -999;

  if (name.includes('natural') || name.includes('neural')) score += 120;
  if (name.includes('google')) score += 95;
  if (name.includes('online')) score += 45;
  if (name.includes('pallavi') || name.includes('valluvar') || name.includes('neerja') || name.includes('prabhat')) {
    score += 40;
  }
  if (name.includes('espeak') || name.includes('david') || name.includes('zira') || name.includes('mark')) {
    score -= 40;
  }
  if (voice.localService === false) score += 15;
  return score;
}

export function selectBestBrowserVoice(targetLang = 'en-IN', preferredVoiceName = '') {
  const voices = getFreshVoices();
  if (!voices.length) return null;

  if (preferredVoiceName) {
    const manual = voices.find((v) => v.name === preferredVoiceName);
    if (manual) return manual;
  }

  let best = null;
  let bestScore = -999;
  for (const v of voices) {
    const s = scoreVoice(v, targetLang);
    if (s > bestScore) {
      bestScore = s;
      best = v;
    }
  }
  if (best) return best;

  if (targetLang.startsWith('en')) {
    return voices.find((v) => String(v.lang || '').toLowerCase().startsWith('en')) || voices[0];
  }
  return null;
}

export function getAvailableVoicesSummary() {
  const voices = getFreshVoices();
  return {
    voicesLoaded: voices.length > 0,
    hasTamilVoice: voices.some((v) => String(v.lang || '').toLowerCase().startsWith('ta')),
    bestTamilVoice: selectBestBrowserVoice('ta-IN')?.name || null,
    bestEnglishVoice: selectBestBrowserVoice('en-IN')?.name || null,
  };
}

export async function checkLocalVoiceAiHealth(force = false) {
  const now = Date.now();
  const ttl = lastHealthCheck.online ? 25000 : 5000;
  if (!force && lastHealthCheck.checkedAt > 0 && now - lastHealthCheck.checkedAt < ttl) {
    return lastHealthCheck;
  }
  if (inflightHealthCheck) {
    return inflightHealthCheck;
  }

  inflightHealthCheck = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 450);
    try {
      const res = await fetch(`${VOICE_AI_BASE}/health`, { signal: controller.signal });
      if (!res.ok) throw new Error('Health check failed');
      const json = await res.json();
      lastHealthCheck = {
        checkedAt: Date.now(),
        online: json?.status === 'ok',
        engines: json?.engines || null,
      };
    } catch {
      lastHealthCheck = { checkedAt: Date.now(), online: false, engines: null };
    } finally {
      clearTimeout(timer);
      inflightHealthCheck = null;
    }
    return lastHealthCheck;
  })();

  return inflightHealthCheck;
}

async function getFastVoiceAiHealth() {
  if (lastHealthCheck.checkedAt > 0) {
    const now = Date.now();
    const ttl = lastHealthCheck.online ? 25000 : 5000;
    if (now - lastHealthCheck.checkedAt >= ttl && !inflightHealthCheck) {
      checkLocalVoiceAiHealth(true).catch(() => {});
    }
    return lastHealthCheck;
  }
  return checkLocalVoiceAiHealth(false);
}

export async function understandCommandWithFallback(text, items = [], languageHint = 'en') {
  const localParsed = parseSmsCommand(text, items, languageHint);
  if (localParsed.intent !== 'UNKNOWN') {
    return { ...localParsed, engine: 'browser-rules' };
  }

  const health = await checkLocalVoiceAiHealth();
  if (health.online) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2500);
      const res = await fetch(`${VOICE_AI_BASE}/nlu`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          items: items.map((it) => ({
            productId: it.productId,
            productName: it.productName,
            productNameTa: it.productNameTa || null,
            position: it.position || null,
          })),
          languageHint,
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        if (data?.intent) return data;
      }
    } catch {
      // Fall back to deterministic in-browser NLU
    }
  }
  return { ...localParsed, engine: 'browser-rules' };
}

export async function transcribeWithLocalWhisper(audioBlob, languageHint = 'en') {
  const form = new FormData();
  form.append('audio', audioBlob, 'command.webm');
  if (languageHint === 'en' || languageHint === 'ta') {
    form.append('language', languageHint);
  }
  const res = await fetch(`${VOICE_AI_BASE}/stt`, {
    method: 'POST',
    body: form,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || 'Local Faster-Whisper STT failed');
  }
  return res.json();
}

let activeAudio = null;
let speechCancelToken = 0;

function cacheTtsBlob(key, blob) {
  if (!blob || !blob.size) return;
  if (ttsAudioCache.has(key)) ttsAudioCache.delete(key);
  ttsAudioCache.set(key, blob);
  if (ttsAudioCache.size > MAX_TTS_CACHE_SIZE) {
    const oldestKey = ttsAudioCache.keys().next().value;
    if (oldestKey) ttsAudioCache.delete(oldestKey);
  }
}

async function fetchTtsAudioBlob(text, lang) {
  const cleanText = String(text || '').trim();
  if (!cleanText) return null;
  const cacheKey = `${lang}::${cleanText}`;
  const cached = ttsAudioCache.get(cacheKey);
  if (cached) return cached;
  if (inflightTtsRequests.has(cacheKey)) {
    return inflightTtsRequests.get(cacheKey);
  }

  const reqPromise = (async () => {
    const res = await fetch(`${VOICE_AI_BASE}/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: cleanText, language: lang }),
    });
    if (!res.ok) throw new Error(`TTS HTTP ${res.status}`);
    const blob = await res.blob();
    if (!blob.size) throw new Error('Empty TTS audio');
    cacheTtsBlob(cacheKey, blob);
    return blob;
  })().finally(() => {
    inflightTtsRequests.delete(cacheKey);
  });

  inflightTtsRequests.set(cacheKey, reqPromise);
  return reqPromise;
}

async function fetchOnlineTtsAudioBlob(text, lang) {
  const cleanText = String(text || '').trim();
  if (!cleanText || !SUPABASE_FUNCTION_URL) return null;
  const cacheKey = `cloud::${lang}::${cleanText}`;
  const cached = ttsAudioCache.get(cacheKey);
  if (cached) return cached;
  if (inflightTtsRequests.has(cacheKey)) {
    return inflightTtsRequests.get(cacheKey);
  }

  const reqPromise = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (SUPABASE_PUBLISHABLE_KEY) headers.apikey = SUPABASE_PUBLISHABLE_KEY;
      const res = await fetch(`${SUPABASE_FUNCTION_URL}/voice/tts`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ text: cleanText, language: lang === 'en' ? 'en' : 'ta' }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`Cloud TTS HTTP ${res.status}`);
      const blob = await res.blob();
      if (!blob.size) throw new Error('Empty Cloud TTS audio');
      cacheTtsBlob(cacheKey, blob);
      return blob;
    } finally {
      clearTimeout(timer);
      inflightTtsRequests.delete(cacheKey);
    }
  })();

  inflightTtsRequests.set(cacheKey, reqPromise);
  return reqPromise;
}

async function playAudioBlob(blob, myToken) {
  if (!blob || myToken !== speechCancelToken) return false;
  const url = URL.createObjectURL(blob);
  await new Promise((resolve) => {
    const audio = new Audio(url);
    activeAudio = audio;
    let settled = false;
    const cleanup = () => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      if (activeAudio === audio) activeAudio = null;
      resolve();
    };
    audio.onended = cleanup;
    audio.onerror = cleanup;
    audio.play().catch(cleanup);
  });
  return true;
}

export function stopSpeaking() {
  speechCancelToken += 1;
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio = null;
    } catch {
      // ignore
    }
  }
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    window.speechSynthesis.cancel();
  }
}

async function speakViaLocalAi(text, lang, myToken) {
  const blob = await fetchTtsAudioBlob(text, lang);
  return playAudioBlob(blob, myToken);
}

async function speakViaOnlineTts(text, lang, myToken) {
  const blob = await fetchOnlineTtsAudioBlob(text, lang);
  return playAudioBlob(blob, myToken);
}

function speakBrowserUtterance(text, targetLang, rate, myToken) {
  if (typeof window === 'undefined' || !window.speechSynthesis || !text || myToken !== speechCancelToken) {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    let settled = false;
    let safetyTimer = null;
    const done = () => {
      if (settled) return;
      settled = true;
      if (safetyTimer) clearTimeout(safetyTimer);
      resolve();
    };

    const startNow = () => {
      if (myToken !== speechCancelToken) {
        done();
        return;
      }
      const utter = new SpeechSynthesisUtterance(text);
      const voice = selectBestBrowserVoice(targetLang);
      utter.lang = voice?.lang || targetLang;
      if (voice) utter.voice = voice;
      utter.rate = rate;
      utter.pitch = 1.0;
      utter.onend = done;
      utter.onerror = done;
      safetyTimer = setTimeout(done, Math.min(14000, Math.max(2500, text.length * 105)));
      window.speechSynthesis.speak(utter);
    };

    // Chromium drops utterances if speak() runs in the same tick right after cancel()
    if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
      setTimeout(startNow, 55);
    } else {
      startNow();
    }
  });
}

export async function prefetchSpeechPlan(plan) {
  if (!plan?.segments?.length) return;
  const segments = plan.segments.filter((s) => s?.text?.trim());
  if (!segments.length) return;

  const needsTamil = segments.some((s) => s.lang === 'ta') || plan.language === 'ta' || plan.language === 'tanglish';
  const health = await getFastVoiceAiHealth();
  if (health.online) {
    if (needsTamil && (health.engines?.indic_tts || health.engines?.edge_tts)) {
      const combinedTa = segments.map((s) => s.text.trim()).join(', ');
      fetchTtsAudioBlob(combinedTa, 'ta').catch(() => {});
      return;
    }
    if (!needsTamil && (health.engines?.piper || health.engines?.edge_tts)) {
      const combinedEn = segments.map((s) => s.text.trim()).join(' ');
      fetchTtsAudioBlob(combinedEn, 'en').catch(() => {});
      return;
    }
  }

  // Online Cloud TTS prefetch when local voice-ai is unavailable
  const combined = segments.map((s) => s.text.trim()).join(needsTamil ? ', ' : ' ');
  fetchOnlineTtsAudioBlob(combined, needsTamil ? 'ta' : 'en').catch(() => {});
}

/**
 * Speaks a structured speech plan ({ language, displayText, segments, fallbackText, tanglishText }).
 * Priority for Tamil/Tanglish:
 *   1. Local voice-ai neural TTS (single combined request, cached & prefetched)
 *   2. Online Supabase Edge Cloud TTS (/voice/tts) for crisp Tamil/English without local Python
 *   3. Browser installed Tamil voice (ta-IN / Microsoft Pallavi / Google தமிழ்)
 *   4. Romanized Tanglish phrasing via en-IN (never silently swaps Tamil/Tanglish to English)
 */
export async function speakSpeechPlan(plan, { muted = false } = {}) {
  if (muted || !plan) return;
  stopSpeaking();
  const myToken = speechCancelToken;

  const segments = (plan.segments || []).filter((s) => s?.text?.trim());
  if (!segments.length) return;

  const health = await getFastVoiceAiHealth();
  if (myToken !== speechCancelToken) return;

  const hasLocalTamilTts = health.online && (health.engines?.indic_tts || health.engines?.edge_tts);
  const hasLocalEnTts = health.online && (health.engines?.piper || health.engines?.edge_tts);
  const { hasTamilVoice } = getAvailableVoicesSummary();

  const needsTamilVoice =
    segments.some((s) => s.lang === 'ta') || plan.language === 'ta' || plan.language === 'tanglish';

  if (needsTamilVoice) {
    const combinedTa = segments.map((s) => s.text.trim()).join(', ');
    if (hasLocalTamilTts) {
      try {
        const ok = await speakViaLocalAi(combinedTa, 'ta', myToken);
        if (ok) return;
      } catch {
        // Fall through to online Cloud TTS / browser voice
      }
    }

    if (myToken !== speechCancelToken) return;

    try {
      const okOnline = await speakViaOnlineTts(combinedTa, 'ta', myToken);
      if (okOnline) return;
    } catch {
      // Fall through to browser Tamil voice or Tanglish fallback
    }

    if (myToken !== speechCancelToken) return;

    if (hasTamilVoice) {
      for (const seg of segments) {
        if (myToken !== speechCancelToken) break;
        const isTa = seg.lang === 'ta';
        await speakBrowserUtterance(seg.text, isTa ? 'ta-IN' : 'en-IN', isTa ? 0.92 : 0.96, myToken);
      }
      return;
    }

    const tanglishFallback =
      plan.tanglishText ||
      (plan.displayText && !/[\u0B80-\u0BFF]/.test(plan.displayText) ? plan.displayText : '') ||
      plan.fallbackText;
    if (tanglishFallback) {
      await speakBrowserUtterance(tanglishFallback, 'en-IN', 0.86, myToken);
    }
    return;
  }

  const combinedEn = segments.map((s) => s.text.trim()).join(' ');
  if (hasLocalEnTts && combinedEn) {
    try {
      const ok = await speakViaLocalAi(combinedEn, 'en', myToken);
      if (ok) return;
    } catch {
      // Fall back to browser English voice
    }
  }
  if (myToken !== speechCancelToken || !combinedEn) return;
  await speakBrowserUtterance(combinedEn, 'en-IN', 0.96, myToken);
}

export async function speakText(text, language = 'en', { muted = false, fallbackSpeechText = '' } = {}) {
  return speakSpeechPlan(
    {
      displayText: text,
      segments: [{ text, lang: language === 'ta' ? 'ta' : 'en' }],
      fallbackText: fallbackSpeechText,
    },
    { muted }
  );
}

export function isBrowserSpeechRecognitionSupported() {
  if (typeof window === 'undefined') return false;
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function startBrowserSpeechRecognition({
  language = 'en',
  onInterim,
  onTranscript,
  onError,
  onEnd,
}) {
  const Ctor = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
  if (!Ctor) {
    onError?.(new Error('Browser speech recognition is not supported. Use local Faster-Whisper or type commands below.'));
    return null;
  }
  const recognition = new Ctor();
  recognition.lang = language === 'ta' ? 'ta-IN' : 'en-IN';
  recognition.interimResults = true;
  recognition.continuous = false;
  recognition.maxAlternatives = 3;

  let handledFinal = false;

  recognition.onresult = (event) => {
    const result = event.results?.[event.results.length - 1];
    if (!result) return;
    const transcripts = Array.from(result, (alt) => alt.transcript).filter(Boolean);
    const primary = transcripts[0] || '';
    if (!result.isFinal) {
      onInterim?.(primary);
      return;
    }
    if (handledFinal) return;
    handledFinal = true;
    onTranscript?.(primary, transcripts);
  };

  recognition.onerror = (event) => {
    if (event.error === 'no-speech' || event.error === 'aborted') {
      onEnd?.();
      return;
    }
    onError?.(new Error(event.error || 'Speech recognition error'));
  };

  recognition.onend = () => {
    onEnd?.();
  };

  recognition.start();
  return recognition;
}
