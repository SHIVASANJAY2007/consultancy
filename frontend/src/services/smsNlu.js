const TAMIL_RANGE_RE = /[\u0B80-\u0BFF]/;

const TANGLISH_MARKERS = new Set([
  'eduthachu', 'eduthaachu', 'eduthachi', 'eduthutten', 'eduthuten', 'eduthen',
  'yeduthachu', 'yeduthaachu', 'yeduthutten', 'mudinjiduchu', 'mudichachu', 'mudinjichu',
  'pannitten', 'paniten', 'pannunga', 'panunga', 'pannu', 'sollu', 'sollunga', 'solunga',
  'inga', 'enga', 'yenga', 'irukku', 'iruku', 'irukka', 'adutha', 'aduthathu', 'aduthu',
  'munnadi', 'munnaadi', 'pinnadi', 'thirumba', 'thirumbi', 'tirumba', 'marupadiyum',
  'innum', 'ethana', 'yethana', 'eththana', 'evlo', 'evvalavu', 'illa', 'illai', 'ille',
  'venum', 'indha', 'intha', 'andha', 'porul', 'kidaikala', 'kidaikkala', 'kidaikkalai',
  'kedaikala', 'kedaikkala', 'mattum', 'vidu', 'vidunga', 'meedhi', 'baakki', 'aachu',
]);

const SPOKEN_NUMBERS = {
  one: 1, onnu: 1, ondru: 1, 'ஒன்னு': 1, 'ஒன்று': 1,
  two: 2, rendu: 2, irandu: 2, 'ரெண்டு': 2, 'இரண்டு': 2,
  three: 3, moonu: 3, moondru: 3, 'மூணு': 3, 'மூன்று': 3,
  four: 4, naalu: 4, naangu: 4, 'நாலு': 4, 'நான்கு': 4,
  five: 5, anju: 5, aindhu: 5, 'அஞ்சு': 5, 'ஐந்து': 5,
  half: 0.5, paadhi: 0.5, 'பாதி': 0.5,
};

function normalizeTanglish(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s\u0B80-\u0BFF]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizePhonetic(word) {
  return word
    .replace(/^y([aeiou])/, '$1')
    .replace(/aa+/g, 'a')
    .replace(/ee+/g, 'i')
    .replace(/oo+/g, 'u')
    .replace(/th/g, 't')
    .replace(/dh/g, 'd')
    .replace(/kk+/g, 'k')
    .replace(/nn+/g, 'n')
    .replace(/ll+/g, 'l')
    .replace(/pp+/g, 'p');
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let prev = i - 1;
    dp[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const temp = dp[j];
      dp[j] = a[i - 1] === b[j - 1] ? prev : 1 + Math.min(prev, dp[j], dp[j - 1]);
      prev = temp;
    }
  }
  return dp[b.length];
}

function fuzzyHasToken(tokens, targets, maxDist = 2) {
  const normTargets = targets.map(normalizePhonetic);
  for (const tok of tokens) {
    if (tok.length < 4) continue;
    const nt = normalizePhonetic(tok);
    for (const target of normTargets) {
      if (nt === target) return true;
      if (Math.abs(nt.length - target.length) <= maxDist && levenshtein(nt, target) <= maxDist) {
        return true;
      }
    }
  }
  return false;
}

export function detectVoiceLanguage(text, fallbackLang = 'en') {
  const raw = String(text || '');
  if (TAMIL_RANGE_RE.test(raw)) return 'ta';
  const tokens = normalizeTanglish(raw).split(' ').filter(Boolean);
  if (tokens.some((tok) => TANGLISH_MARKERS.has(tok))) return 'tanglish';
  if (
    fuzzyHasToken(
      tokens,
      ['eduthachu', 'eduthutten', 'mudinjiduchu', 'pannunga', 'sollunga', 'thirumba', 'kidaikala', 'aduthathu'],
      2
    )
  ) {
    return 'tanglish';
  }
  if (['en', 'ta', 'tanglish'].includes(fallbackLang)) return fallbackLang;
  return 'en';
}

function extractQuantity(text) {
  const m = String(text || '').match(/(\d+(?:\.\d+)?)/);
  if (m) return Number(m[1]);
  const tokens = normalizeTanglish(text).split(' ');
  for (const tok of tokens) {
    if (SPOKEN_NUMBERS[tok] !== undefined) return SPOKEN_NUMBERS[tok];
  }
  return null;
}

function matchProductInText(text, items = []) {
  const lower = normalizeTanglish(text);
  let best = null;
  let bestScore = 0;

  for (const item of items) {
    const name = normalizeTanglish(item.productName || '');
    const nameTa = normalizeTanglish(item.productNameTa || '');
    const words = name.split(' ').filter((w) => w.length >= 3 && !/^\d+(kg|g|ml|l|pcs|pkt)$/.test(w));
    const taWords = nameTa.split(' ').filter((w) => w.length >= 2);
    let score = 0;
    if (name && lower.includes(name)) score += 12;
    if (nameTa && lower.includes(nameTa)) score += 12;
    for (const w of words) {
      if (lower.includes(w)) score += 2;
    }
    for (const w of taWords) {
      if (lower.includes(w)) score += 2;
    }
    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }
  return bestScore > 0 ? best : null;
}

export function parseSmsCommand(text, items = [], fallbackLang = 'en') {
  const raw = String(text || '').trim();
  const norm = normalizeTanglish(raw);
  const tokens = norm.split(' ').filter(Boolean);
  const language = detectVoiceLanguage(raw, fallbackLang);

  if (!raw) {
    return { intent: 'UNKNOWN', language, confidence: 0 };
  }

  if (
    [
      'where is', 'wheres', 'which rack', 'location of', 'rack location',
      'enga irukku', 'enga iruku', 'yenga irukku', 'yenga iruku', 'enga vechirukku',
      'எங்கே இருக்கு', 'எங்க இருக்கு', 'எங்கே உள்ளது', 'எங்க உள்ளது', 'எந்த ரேக்', 'எங்கே', 'எங்க',
    ].some((k) => norm.includes(k))
  ) {
    const matched = matchProductInText(raw, items);
    return {
      intent: 'FIND_PRODUCT',
      language,
      productId: matched?.productId || null,
      productQuery: raw,
      confidence: 0.94,
    };
  }

  if (
    [
      'how many', 'remaining', 'pending', 'left',
      'ethana', 'yethana', 'eththana', 'innum ethana', 'evlo', 'evvalavu', 'meedhi', 'baakki',
      'எத்தனை', 'மீதி', 'பாக்கி', 'எவ்வளவு',
    ].some((k) => norm.includes(k))
  ) {
    return { intent: 'REMAINING', language, confidence: 0.93 };
  }

  if (
    [
      'unavailable', 'not available', 'out of stock', 'no stock', 'missing', 'not found',
      'illa', 'illai', 'ille', 'kidaikala', 'kidaikkala', 'kidaikkalai', 'kedaikala', 'kedaikkala',
      'இல்லை', 'கிடைக்கவில்லை', 'கிடைக்கல', 'காணோம்',
    ].some((k) => norm.includes(k)) ||
    fuzzyHasToken(tokens, ['kidaikala', 'kidaikkalai', 'unavailable'], 2)
  ) {
    return { intent: 'UNAVAILABLE', language, confidence: 0.92 };
  }

  const qty = extractQuantity(raw);
  if (
    qty !== null &&
    ['partial', 'partially', 'only', 'mattum', 'மட்டும்', 'பாதி', 'half'].some((k) => norm.includes(k))
  ) {
    return {
      intent: 'PARTIAL_COLLECTED',
      language,
      quantity: qty,
      confidence: 0.9,
    };
  }

  if (
    [
      'collected', 'collect', 'picked', 'got it', 'done', 'taken', 'finish', 'ok next',
      'eduthachu', 'eduthaachu', 'eduthachi', 'yeduthachu', 'eduthutten', 'eduthuten', 'eduthen',
      'eduthu aachu', 'eduthuachu', 'mudinjiduchu', 'mudichachu', 'mudinjichu', 'pannitten', 'paniten',
      'எடுத்தாச்சு', 'எடுத்துட்டேன்', 'எடுத்துவிட்டேன்', 'எடுத்து ஆச்சு', 'எடுத்தேன்', 'எடுத்துட்டன்',
      'முடிஞ்சது', 'முடிஞ்சுடுச்சு', 'முடிந்தது', 'ஆச்சு', 'ஆயிடுச்சு',
    ].some((k) => norm.includes(k)) ||
    fuzzyHasToken(tokens, ['eduthachu', 'eduthutten', 'mudinjiduchu', 'collected'], 2)
  ) {
    return { intent: 'COLLECTED', language, confidence: 0.95 };
  }

  if (
    [
      'previous', 'prev', 'go back', 'back',
      'munnadi', 'munnaadi', 'pinnadi',
      'முந்தைய', 'பின்னால்', 'பின்னாடி', 'முன்னாடி',
    ].some((k) => norm.includes(k)) ||
    fuzzyHasToken(tokens, ['previous', 'munnadi'], 2)
  ) {
    return { intent: 'PREVIOUS', language, confidence: 0.92 };
  }

  if (
    [
      'repeat', 'say again', 'again', 'pardon',
      'thirumba', 'thirumbi', 'tirumba', 'marupadiyum', 'sollunga', 'solunga', 'repeat pannunga', 'repeat panunga',
      'மீண்டும்', 'மறுபடியும்', 'திருப்பி', 'சொல்லுங்கள்', 'சொல்லுங்க',
    ].some((k) => norm.includes(k)) ||
    fuzzyHasToken(tokens, ['thirumba', 'marupadiyum', 'sollunga', 'repeat'], 2)
  ) {
    return { intent: 'REPEAT', language, confidence: 0.92 };
  }

  if (['skip', 'pass', 'vidu', 'vidunga', 'தவிர்', 'விடு', 'ஸ்கிப்'].some((k) => norm.includes(k))) {
    return { intent: 'SKIP', language, confidence: 0.9 };
  }

  if (
    ['next', 'adutha', 'aduthathu', 'aduthu', 'அடுத்த', 'அடுத்து'].some((k) => norm.includes(k)) ||
    fuzzyHasToken(tokens, ['adutha', 'aduthathu'], 2)
  ) {
    return { intent: 'NEXT', language, confidence: 0.92 };
  }

  const directMatch = matchProductInText(raw, items);
  if (directMatch) {
    return {
      intent: 'FIND_PRODUCT',
      language,
      productId: directMatch.productId,
      productQuery: raw,
      confidence: 0.85,
    };
  }

  return { intent: 'UNKNOWN', language, confidence: 0.2 };
}

function unitDisplay(unitCode, qty, lang) {
  const count = Number(qty || 0);
  if (lang === 'ta') {
    if (unitCode === 'pkt') return 'பாக்கெட்';
    if (unitCode === 'btl') return 'பாட்டில்';
    if (unitCode === 'box') return 'பெட்டி';
    if (unitCode === 'kg') return 'கிலோ';
    if (unitCode === 'g') return 'கிராம்';
    if (unitCode === 'L') return 'லிட்டர்';
    return 'எண்ணிக்கை';
  }
  if (unitCode === 'pkt') return count === 1 ? 'packet' : 'packets';
  if (unitCode === 'btl') return count === 1 ? 'bottle' : 'bottles';
  if (unitCode === 'box') return count === 1 ? 'box' : 'boxes';
  if (unitCode === 'pcs') return count === 1 ? 'piece' : 'pieces';
  return unitCode || (count === 1 ? 'unit' : 'units');
}

/**
 * Formats rack/position and product strings so Tamil & English TTS pronounce them naturally
 * without stumbling over "Rack number 10", "5kg", "500ml", or abbreviations like "மி.லி".
 */
function formatPositionForTamilSpeech(pos) {
  if (!pos) return '';
  return String(pos)
    .replace(/rack\s*number/gi, 'ரேக் நம்பர்')
    .replace(/rack\s*no\.?/gi, 'ரேக் நம்பர்')
    .replace(/\brack\b/gi, 'ரேக்')
    .replace(/\bshelf\b/gi, 'ஷெல்ஃப்')
    .replace(/\baisle\b/gi, 'வரிசை')
    .replace(/\brow\b/gi, 'வரிசை')
    .replace(/\bgodown\b/gi, 'குடோன்')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatEnglishForSpeech(text) {
  return String(text || '')
    .replace(/(\d+)\s*kg\b/gi, '$1 kg')
    .replace(/(\d+)\s*g\b/gi, '$1 grams')
    .replace(/(\d+)\s*ml\b/gi, '$1 ml')
    .replace(/(\d+)\s*l\b/gi, '$1 litre')
    .replace(/\s*\/\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatTamilForSpeech(text) {
  return String(text || '')
    .replace(/மி\.லி/g, 'மில்லி லிட்டர்')
    .replace(/(\d+)\s*kg\b/gi, '$1 கிலோ')
    .replace(/(\d+)\s*g\b/gi, '$1 கிராம்')
    .replace(/(\d+)\s*ml\b/gi, '$1 மில்லி லிட்டர்')
    .replace(/(\d+)\s*l\b/gi, '$1 லிட்டர்')
    .replace(/\(([^)]*)\)/g, ' $1 ')
    .replace(/\s*\/\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildMissingLocationMessage(item, lang = 'en') {
  const name = lang === 'ta' && item?.productNameTa ? item.productNameTa : (item?.productName || 'this product');
  if (lang === 'ta') {
    return `${name} பொருளுக்கான ரேக் இடம் பதிவு செய்யப்படவில்லை. தயவுசெய்து கைமுறையாகத் தேடவும் அல்லது இருப்பு இடத்தைப் புதுப்பிக்கவும்.`;
  }
  if (lang === 'tanglish') {
    return `${name}-kku registered rack location database-la illa. Please manual-aa locate pannunga illa inventory location update pannunga.`;
  }
  return "I couldn't find a registered rack location for this product. Please locate it manually or update its inventory location.";
}

export function buildSmsSpeech(type, payload = {}, lang = 'en') {
  const item = payload.item;
  const name = lang === 'ta' && item?.productNameTa ? item.productNameTa : (item?.productName || 'product');
  const qty = Number(item?.requiredQty || 0);
  const unitLabel = unitDisplay(item?.unitCode, qty, lang);
  const pos = item?.position;

  switch (type) {
    case 'GREETING': {
      if (lang === 'ta') return 'உங்கள் பில் தயார். பொருட்களை சேகரிக்கலாம்.';
      if (lang === 'tanglish') return 'Unga bill ready aayiduchu. Products collect pannalam.';
      return "Your bill is ready. Let's collect the products.";
    }

    case 'PROMPT_ITEM': {
      if (!item) return '';
      if (!pos) return buildMissingLocationMessage(item, lang);
      const lead = payload.lead || 'first';
      if (lang === 'ta') {
        const prefix = lead === 'great' ? 'நன்று! ' : lead === 'next' ? 'அடுத்து, ' : '';
        return `${prefix}${pos} இடத்திலிருந்து ${qty} ${unitLabel} ${name} எடுக்கவும்.`;
      }
      if (lang === 'tanglish') {
        const prefix = lead === 'great' ? 'Super! Ippo ' : lead === 'next' ? 'Next, ' : '';
        return `${prefix}${pos}-la irundhu ${qty} ${unitLabel} ${item.productName} edunga.`;
      }
      const prefix = lead === 'great' ? 'Great! Now collect ' : lead === 'next' ? 'Next, collect ' : 'Please collect ';
      return `${prefix}${qty} ${unitLabel} of ${name} from ${pos}.`;
    }

    case 'ALL_DONE': {
      if (lang === 'ta') return 'அனைத்து பொருட்களும் வெற்றிகரமாக சேகரிக்கப்பட்டன. உங்கள் ஆர்டர் தயார்.';
      if (lang === 'tanglish') return 'Ella products-um collect aayiduchu. Unga order ready.';
      return 'All products have been collected successfully. Your order is ready.';
    }

    case 'COMPLETED_WITH_ISSUES': {
      const { collectedCount = 0, unavailableCount = 0 } = payload;
      if (lang === 'ta') {
        return `சேகரிப்பு முடிந்தது. ${collectedCount} பொருட்கள் எடுக்கப்பட்டன, ${unavailableCount} பொருட்கள் கிடைக்கவில்லை என குறிக்கப்பட்டது.`;
      }
      if (lang === 'tanglish') {
        return `Picking mudinjiduchu. ${collectedCount} products eduthachu, ${unavailableCount} unavailable-aa mark panniyachu.`;
      }
      return `Picking finished. ${collectedCount} product(s) collected and ${unavailableCount} marked unavailable.`;
    }

    case 'REMAINING': {
      const { remainingCount = 0, totalCount = 0 } = payload;
      if (lang === 'ta') {
        return `மொத்தம் ${totalCount} பொருட்களில் இன்னும் ${remainingCount} பொருட்கள் பாக்கி உள்ளன.`;
      }
      if (lang === 'tanglish') {
        return `Total ${totalCount} products-la innum ${remainingCount} products pending irukku.`;
      }
      return `${remainingCount} product(s) remaining out of ${totalCount}.`;
    }

    case 'FOUND_PRODUCT': {
      if (!item) {
        if (lang === 'ta') return 'அந்தப் பொருள் இந்த பில்லில் இல்லை.';
        if (lang === 'tanglish') return 'Indha product indha bill-la illa.';
        return 'That product is not on this invoice.';
      }
      if (!pos) return buildMissingLocationMessage(item, lang);
      if (lang === 'ta') return `${name} — ${pos} இடத்தில் உள்ளது.`;
      if (lang === 'tanglish') return `${item.productName}, ${pos}-la irukku.`;
      return `${name} is located at ${pos}.`;
    }

    case 'MARKED_UNAVAILABLE': {
      if (lang === 'ta') return `${name} கிடைக்கவில்லை என குறிக்கப்பட்டது.`;
      if (lang === 'tanglish') return `${item.productName} unavailable-aa mark panniyachu.`;
      return `Marked ${name} as unavailable.`;
    }

    case 'PARTIAL_COLLECTED': {
      const cQty = Number(payload.collectedQty ?? item?.collectedQty ?? 0);
      if (lang === 'ta') return `${name}: ${qty} ${unitLabel}-ல் ${cQty} எடுக்கப்பட்டதாக பதிவு செய்யப்பட்டது.`;
      if (lang === 'tanglish') return `${item.productName}: ${qty} ${unitLabel}-la ${cQty} eduthaachu nu save panniyachu.`;
      return `Recorded ${cQty} of ${qty} ${unitLabel} collected for ${name}.`;
    }

    case 'UNKNOWN':
    default: {
      if (lang === 'ta') {
        return 'புரியவில்லை. எடுத்தாச்சு, அடுத்த பொருள், மீண்டும் சொல்லுங்கள் அல்லது பொருள் இல்லை என்று சொல்லுங்கள்.';
      }
      if (lang === 'tanglish') {
        return 'Puriyala. Eduthachu, Next product sollu, Repeat pannunga, illa Product illa nu sollunga.';
      }
      return "Sorry, I didn't catch that. Say Collected, Next product, Repeat location, or Mark unavailable.";
    }
  }
}

/**
 * Builds clean, natural-sounding speech segments!
 * - English (`en`): spoken in Indian/natural English with clean spacing for units.
 * - Tamil (`ta`): spoken in pure natural Tamil (conversational phrasing, Rack -> ரேக் நம்பர்),
 *   switching cleanly to an English segment ONLY if a product lacks a Tamil name.
 * - Tanglish (`tanglish`): displayed as Tanglish on screen, but SPOKEN in natural conversational
 *   Tamil (using Tamil script for Tamil words + English voice only for un-translated English product names)
 *   so an English TTS engine NEVER mangles Romanized words like "aayiduchu" or "edunga"!
 *   If no Tamil voice is available on the device, falls back to clean natural English speech.
 */
export function buildSmsSpeechPlan(type, payload = {}, lang = 'en') {
  const displayText = buildSmsSpeech(type, payload, lang);
  const englishFallbackText = buildSmsSpeech(type, payload, 'en');
  const tanglishFallbackText = formatEnglishForSpeech(buildSmsSpeech(type, payload, 'tanglish'));
  const item = payload.item;
  const qty = Number(item?.requiredQty || 0);
  const hasTamilName = Boolean(item?.productNameTa);
  const taName = hasTamilName ? formatTamilForSpeech(item.productNameTa) : '';
  const enName = formatEnglishForSpeech(item?.productName || 'product');
  const taPos = formatPositionForTamilSpeech(item?.position);
  const taUnit = unitDisplay(item?.unitCode, qty, 'ta');

  if (lang === 'en') {
    const cleanEn = formatEnglishForSpeech(displayText);
    return {
      language: 'en',
      displayText,
      segments: cleanEn ? [{ text: cleanEn, lang: 'en' }] : [],
      fallbackText: cleanEn,
      tanglishText: tanglishFallbackText,
    };
  }

  // Spoken Tamil & conversational Tanglish use natural Tamil script for Tamil words
  const isTanglish = lang === 'tanglish';
  let segments = [];

  switch (type) {
    case 'GREETING':
      segments = [
        {
          text: isTanglish
            ? 'உங்க பில் ரெடி ஆயிடுச்சு. பொருட்கள் எடுக்கலாம்.'
            : 'உங்கள் பில் தயார். பொருட்களை எடுக்கலாம்.',
          lang: 'ta',
        },
      ];
      break;

    case 'PROMPT_ITEM': {
      if (!item) break;
      if (!item.position) {
        if (hasTamilName) {
          segments = [
            {
              text: `${taName} பொருளுக்கு ரேக் இடம் பதிவு செய்யவில்லை. கைமுறையாகத் தேடுங்கள்.`,
              lang: 'ta',
            },
          ];
        } else {
          segments = [
            { text: enName, lang: 'en' },
            { text: 'பொருளுக்கு ரேக் இடம் பதிவு செய்யவில்லை. கைமுறையாகத் தேடுங்கள்.', lang: 'ta' },
          ];
        }
        break;
      }

      const lead = payload.lead || 'first';
      const leadTa =
        lead === 'great'
          ? (isTanglish ? 'சூப்பர்! இப்போ, ' : 'நன்று! ')
          : lead === 'next'
          ? (isTanglish ? 'அடுத்து, ' : 'அடுத்து, ')
          : '';

      if (hasTamilName) {
        const verb = isTanglish ? 'எடுங்க.' : 'எடுக்கவும்.';
        segments = [
          {
            text: `${leadTa}${taPos} இடத்திலிருந்து, ${qty} ${taUnit}, ${taName}, ${verb}`,
            lang: 'ta',
          },
        ];
      } else {
        const verb = isTanglish ? 'எடுங்க.' : 'எடுக்கவும்.';
        segments = [
          { text: `${leadTa}${taPos} இடத்திலிருந்து, ${qty} ${taUnit},`, lang: 'ta' },
          { text: enName, lang: 'en' },
          { text: verb, lang: 'ta' },
        ];
      }
      break;
    }

    case 'ALL_DONE':
      segments = [
        {
          text: isTanglish
            ? 'எல்லா பொருட்களும் எடுத்தாச்சு. உங்க ஆர்டர் ரெடி.'
            : 'அனைத்து பொருட்களும் வெற்றிகரமாக எடுக்கப்பட்டன. உங்கள் ஆர்டர் தயார்.',
          lang: 'ta',
        },
      ];
      break;

    case 'COMPLETED_WITH_ISSUES': {
      const { collectedCount = 0, unavailableCount = 0 } = payload;
      segments = [
        {
          text: `சேகரிப்பு முடிந்தது. ${collectedCount} பொருட்கள் எடுத்தாச்சு, ${unavailableCount} பொருட்கள் இல்லை என்று குறிக்கப்பட்டது.`,
          lang: 'ta',
        },
      ];
      break;
    }

    case 'REMAINING': {
      const { remainingCount = 0, totalCount = 0 } = payload;
      segments = [
        {
          text: isTanglish
            ? `மொத்தம் ${totalCount} பொருட்களில், இன்னும் ${remainingCount} பொருட்கள் பாக்கி இருக்கு.`
            : `மொத்தம் ${totalCount} பொருட்களில், இன்னும் ${remainingCount} பொருட்கள் பாக்கி உள்ளன.`,
          lang: 'ta',
        },
      ];
      break;
    }

    case 'FOUND_PRODUCT': {
      if (!item) {
        segments = [{ text: 'அந்தப் பொருள் இந்த பில்லில் இல்லை.', lang: 'ta' }];
        break;
      }
      if (!item.position) {
        segments = hasTamilName
          ? [{ text: `${taName} பொருளுக்கு ரேக் இடம் பதிவு செய்யவில்லை.`, lang: 'ta' }]
          : [{ text: enName, lang: 'en' }, { text: 'பொருளுக்கு ரேக் இடம் பதிவு செய்யவில்லை.', lang: 'ta' }];
        break;
      }
      segments = hasTamilName
        ? [{ text: `${taName}, ${taPos} இடத்தில் இருக்கு.`, lang: 'ta' }]
        : [{ text: enName, lang: 'en' }, { text: `${taPos} இடத்தில் இருக்கு.`, lang: 'ta' }];
      break;
    }

    case 'MARKED_UNAVAILABLE':
      segments = hasTamilName
        ? [{ text: `${taName} இல்லை என்று குறிக்கப்பட்டது.`, lang: 'ta' }]
        : [{ text: enName, lang: 'en' }, { text: 'இல்லை என்று குறிக்கப்பட்டது.', lang: 'ta' }];
      break;

    case 'PARTIAL_COLLECTED': {
      const cQty = Number(payload.collectedQty ?? item?.collectedQty ?? 0);
      segments = hasTamilName
        ? [{ text: `${taName}, ${cQty} ${taUnit} எடுத்ததாக பதிவு செய்யப்பட்டது.`, lang: 'ta' }]
        : [{ text: enName, lang: 'en' }, { text: `${cQty} ${taUnit} எடுத்ததாக பதிவு செய்யப்பட்டது.`, lang: 'ta' }];
      break;
    }

    case 'UNKNOWN':
    default:
      segments = [
        {
          text: isTanglish
            ? 'புரியல. எடுத்தாச்சு, அடுத்த பொருள், மீண்டும் சொல்லுங்க, அல்லது பொருள் இல்லை என்று சொல்லுங்க.'
            : 'மன்னிக்கவும், புரியவில்லை. எடுத்தாச்சு, அடுத்த பொருள், மீண்டும் சொல்லுங்கள், அல்லது பொருள் இல்லை என்று சொல்லுங்கள்.',
          lang: 'ta',
        },
      ];
      break;
  }

  return {
    language: lang,
    displayText,
    segments,
    fallbackText: formatEnglishForSpeech(englishFallbackText),
    tanglishText: tanglishFallbackText,
  };
}
