import { SUPABASE_FUNCTION_URL, SUPABASE_PUBLISHABLE_KEY } from '../services/supabaseClient.js';

/**
 * Unified Voice Assistant for Sri Murugan Stores (matching DHARSHAN rack-announcement
 * UX and working seamlessly both online via Cloud TTS and offline via Web Speech API).
 */

const voiceAudioCache = new Map();
const MAX_AUDIO_CACHE = 100;
let activeCloudAudio = null;
let activeSpeakSeq = 0;

function stopActiveVoicePlayback() {
  activeSpeakSeq += 1;
  if (activeCloudAudio) {
    try {
      activeCloudAudio.pause();
      activeCloudAudio = null;
    } catch {
      // ignore
    }
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

function formatPositionForTamil(pos) {
  return String(pos || '')
    .replace(/rack\s*number/gi, 'ரேக் எண்')
    .replace(/rack\s*no\.?/gi, 'ரேக் எண்')
    .replace(/\brack\b/gi, 'ரேக்')
    .replace(/\bshelf\b/gi, 'ஷெல்ஃப்')
    .replace(/\baisle\b/gi, 'வரிசை')
    .replace(/\sgodown\b/gi, ' குடோன்')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildRackAnnouncement(product, { lang = 'en', productNameFn } = {}) {
  if (!product) return '';
  const displayName =
    lang === 'ta'
      ? product.nameTa || (productNameFn ? productNameFn(product) : product.name)
      : product.name || (productNameFn ? productNameFn(product) : 'Product');

  const position = String(product.position || '').trim();
  const rack = String(product.rack || '').trim();
  const rackNo = String(product.rackNo || '').trim();
  const cleanRack = rack.replace(/^rack\s*/i, '');

  if (lang === 'ta') {
    if (position) {
      return `${displayName}, ${formatPositionForTamil(position)}-ல் வைக்கப்பட்டுள்ளது. அங்கிருந்து பொருளை எடுத்துக்கொள்ளலாம்.`;
    }
    if (cleanRack && rackNo) {
      return `${displayName}, ரேக் ${cleanRack}, ரேக் எண் ${rackNo}-ல் வைக்கப்பட்டுள்ளது. அங்கிருந்து பொருளை எடுத்துக்கொள்ளலாம்.`;
    }
    if (cleanRack) {
      return `${displayName}, ரேக் ${cleanRack}-ல் வைக்கப்பட்டுள்ளது. அங்கிருந்து பொருளை எடுத்துக்கொள்ளலாம்.`;
    }
    if (rackNo) {
      return `${displayName}, ரேக் எண் ${rackNo}-ல் வைக்கப்பட்டுள்ளது. அங்கிருந்து பொருளை எடுத்துக்கொள்ளலாம்.`;
    }
    return `${displayName} சேர்க்கப்பட்டது. ரேக் இடம் இன்னும் அமைக்கப்படவில்லை.`;
  }

  if (position) {
    return `${displayName} is placed in ${position}. You can take the product from there.`;
  }
  if (cleanRack && rackNo) {
    return `${displayName} is placed in Rack ${cleanRack}, the rack number is ${rackNo}. You can take the product from there.`;
  }
  if (cleanRack) {
    return `${displayName} is placed in Rack ${cleanRack}. You can take the product from there.`;
  }
  if (rackNo) {
    return `${displayName} is placed in rack number ${rackNo}. You can take the product from there.`;
  }
  return `${displayName} added. Storage rack location is not assigned yet.`;
}

function getPreferredCloudTtsUrl() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return '';
  if (!SUPABASE_FUNCTION_URL || !SUPABASE_PUBLISHABLE_KEY) return '';
  return `${SUPABASE_FUNCTION_URL}/voice/tts`;
}

async function playOnlineCloudTts(message, lang, seqToken) {
  const endpoint = getPreferredCloudTtsUrl();
  if (!endpoint) return false;

  const key = `${lang}::${message}`;
  let blob = voiceAudioCache.get(key);
  if (!blob) {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_PUBLISHABLE_KEY,
      },
      body: JSON.stringify({ text: message, language: lang }),
    });
    if (!res.ok) return false;
    blob = await res.blob();
    if (!blob?.size) return false;
    voiceAudioCache.set(key, blob);
    if (voiceAudioCache.size > MAX_AUDIO_CACHE) {
      const oldest = voiceAudioCache.keys().next().value;
      if (oldest) voiceAudioCache.delete(oldest);
    }
  }

  if (seqToken !== activeSpeakSeq) return true;
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  activeCloudAudio = audio;
  const cleanup = () => {
    URL.revokeObjectURL(url);
    if (activeCloudAudio === audio) activeCloudAudio = null;
  };
  audio.onended = cleanup;
  audio.onerror = cleanup;
  await audio.play().catch(cleanup);
  return true;
}

export function speakVoiceMessage(message, { lang = 'en' } = {}) {
  if (!message || typeof window === 'undefined') return;
  stopActiveVoicePlayback();
  const seqToken = activeSpeakSeq;

  const targetLang = lang === 'ta' ? 'ta-IN' : 'en-IN';
  const prefix = lang === 'ta' ? 'ta' : 'en';
  const hasSynth = 'speechSynthesis' in window;
  const voices = hasSynth ? (window.speechSynthesis.getVoices?.() || []) : [];
  const exactVoice = voices.find((v) => v.lang?.toLowerCase() === targetLang.toLowerCase());
  const partialVoice = voices.find((v) => v.lang?.toLowerCase().startsWith(prefix));
  const nativeVoice = exactVoice || partialVoice || null;

  // Prefer online Cloud Neural/Natural TTS for Tamil when browser lacks a native Tamil voice (e.g. Windows Chrome)
  const shouldUseCloudFirst =
    Boolean(getPreferredCloudTtsUrl()) &&
    (lang === 'ta' ? !nativeVoice || nativeVoice.localService === false : !hasSynth);

  if (shouldUseCloudFirst) {
    playOnlineCloudTts(message, lang, seqToken)
      .then((ok) => {
        if (ok || seqToken !== activeSpeakSeq || !hasSynth) return;
        const utterance = new SpeechSynthesisUtterance(message);
        utterance.lang = targetLang;
        utterance.rate = 0.96;
        if (nativeVoice) utterance.voice = nativeVoice;
        window.speechSynthesis.speak(utterance);
      })
      .catch(() => {
        if (seqToken !== activeSpeakSeq || !hasSynth) return;
        const utterance = new SpeechSynthesisUtterance(message);
        utterance.lang = targetLang;
        utterance.rate = 0.96;
        if (nativeVoice) utterance.voice = nativeVoice;
        window.speechSynthesis.speak(utterance);
      });
    return;
  }

  if (hasSynth) {
    try {
      const utterance = new SpeechSynthesisUtterance(message);
      utterance.lang = targetLang;
      utterance.rate = 0.96;
      utterance.pitch = 1;
      if (nativeVoice) {
        utterance.voice = nativeVoice;
      }
      window.speechSynthesis.speak(utterance);
    } catch {
      if (getPreferredCloudTtsUrl()) {
        playOnlineCloudTts(message, lang, seqToken).catch(() => {});
      }
    }
  } else if (getPreferredCloudTtsUrl()) {
    playOnlineCloudTts(message, lang, seqToken).catch(() => {});
  }
}

export function announceProductLocation(product, { lang = 'en', productNameFn } = {}) {
  const message = buildRackAnnouncement(product, { lang, productNameFn });
  if (!message) return '';
  speakVoiceMessage(message, { lang });
  return message;
}
