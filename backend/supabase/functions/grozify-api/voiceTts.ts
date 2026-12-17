const ttsCache = new Map<string, Uint8Array>();
const MAX_TTS_CACHE = 200;

function splitSpeechChunks(text: string, maxLen = 175): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];

  const chunks: string[] = [];
  let remaining = clean;
  while (remaining.length > maxLen) {
    let splitAt = -1;
    for (const sep of [". ", ", ", "; ", " - ", " "]) {
      const idx = remaining.lastIndexOf(sep, maxLen);
      if (idx > 25) {
        splitAt = idx + sep.length;
        break;
      }
    }
    if (splitAt <= 0) splitAt = maxLen;
    chunks.push(remaining.slice(0, splitAt).trim());
    remaining = remaining.slice(splitAt).trim();
  }
  if (remaining) chunks.push(remaining);
  return chunks.filter(Boolean);
}

function concatUint8Arrays(arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((sum, arr) => sum + arr.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const arr of arrays) {
    out.set(arr, offset);
    offset += arr.byteLength;
  }
  return out;
}

export async function synthesizeOnlineSpeech(text: string, language = "en"): Promise<Uint8Array> {
  const clean = String(text || "").replace(/\s+/g, " ").trim().slice(0, 700);
  if (!clean) {
    throw new Error("Text is required for speech synthesis.");
  }

  const normalizedLang = String(language || "en").toLowerCase();
  const tl = normalizedLang === "ta" || normalizedLang === "tanglish" ? "ta" : "en-IN";
  const cacheKey = `${tl}::${clean}`;

  const hit = ttsCache.get(cacheKey);
  if (hit) {
    ttsCache.delete(cacheKey);
    ttsCache.set(cacheKey, hit);
    return hit;
  }

  const chunks = splitSpeechChunks(clean, 175);
  const buffers = await Promise.all(
    chunks.map(async (chunk) => {
      const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(chunk)}`;
      const res = await fetch(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          "Referer": "https://translate.google.com/",
        },
      });
      if (!res.ok) {
        throw new Error(`Online TTS upstream returned HTTP ${res.status}`);
      }
      const arrBuf = await res.arrayBuffer();
      if (!arrBuf.byteLength) {
        throw new Error("Online TTS returned empty audio stream");
      }
      return new Uint8Array(arrBuf);
    })
  );

  const audio = concatUint8Arrays(buffers);
  ttsCache.set(cacheKey, audio);
  if (ttsCache.size > MAX_TTS_CACHE) {
    const oldest = ttsCache.keys().next().value;
    if (oldest) ttsCache.delete(oldest);
  }
  return audio;
}
