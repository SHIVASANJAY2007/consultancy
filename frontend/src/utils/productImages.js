// Local, zero-latency product illustration generator for Sri Murugan Stores
// Produces tailored, high-contrast packaging artwork per product (with support for custom imageUrl overrides).

const imageCache = new Map();

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function extractSizeBadge(name = '') {
  const m = String(name).match(/(\d+(?:\.\d+)?\s?(?:kg|g|ml|L|m|s|Sticks)|Pack of \d+)/i);
  return m ? m[1].replace(/\s+/g, '') : '';
}

function getTheme(product) {
  const name = String(product?.name || '').toLowerCase();
  const cat = String(product?.category?.name || '').toLowerCase();
  const brand = String(product?.brand?.name || '').toUpperCase().slice(0, 14);

  // Rice & Grains
  if (cat.includes('rice') || name.includes('rice') || name.includes('atta') || name.includes('flour') || name.includes('rava') || name.includes('poha') || name.includes('millet')) {
    if (name.includes('basmati')) return { shape: 'sack', bg1: '#F3E8FF', bg2: '#E9D5FF', main: '#6B21A8', accent: '#F59E0B', light: '#FAF5FF', brand, motif: 'grain' };
    if (name.includes('red rice') || name.includes('mappillai') || name.includes('ragi')) return { shape: 'sack', bg1: '#FEE2E2', bg2: '#FECACA', main: '#991B1B', accent: '#F59E0B', light: '#FEF2F2', brand, motif: 'grain' };
    if (name.includes('atta') || name.includes('sooji') || name.includes('poha')) return { shape: 'pouch', bg1: '#FEF3C7', bg2: '#FDE68A', main: '#B45309', accent: '#F59E0B', light: '#FFFBEB', brand, motif: 'wheat' };
    return { shape: 'sack', bg1: '#ECFDF5', bg2: '#D1FAE5', main: '#166534', accent: '#EAB308', light: '#F0FDF4', brand, motif: 'grain' };
  }

  // Pulses & Lentils
  if (cat.includes('pulses') || name.includes('dal') || name.includes('gram') || name.includes('chana') || name.includes('moong') || name.includes('peanut') || name.includes('karamani')) {
    if (name.includes('urad')) return { shape: 'pouch', bg1: '#F5F5F4', bg2: '#E7E5E4', main: '#44403C', accent: '#D6D3D1', light: '#FAFAF9', brand, motif: 'beans' };
    if (name.includes('green moong')) return { shape: 'pouch', bg1: '#DCFCE7', bg2: '#BBF7D0', main: '#15803D', accent: '#4ADE80', light: '#F0FDF4', brand, motif: 'beans' };
    if (name.includes('masoor')) return { shape: 'pouch', bg1: '#FFE4E6', bg2: '#FECDD3', main: '#BE123C', accent: '#FB7185', light: '#FFF1F2', brand, motif: 'beans' };
    if (name.includes('peanut')) return { shape: 'pouch', bg1: '#FEF3C7', bg2: '#FDE68A', main: '#92400E', accent: '#D97706', light: '#FFFBEB', brand, motif: 'beans' };
    return { shape: 'pouch', bg1: '#FEF9C3', bg2: '#FEF08A', main: '#A16207', accent: '#FACC15', light: '#FEFCE8', brand, motif: 'beans' };
  }

  // Oil & Ghee
  if (cat.includes('oil') || name.includes('oil') || name.includes('ghee')) {
    if (name.includes('ghee')) return { shape: 'jar', bg1: '#FEF3C7', bg2: '#FDE68A', main: '#B45309', accent: '#FBBF24', light: '#FFFBEB', brand, motif: 'drop' };
    if (name.includes('gingelly') || name.includes('idhayam')) return { shape: 'oil_bottle', bg1: '#FCE7F3', bg2: '#FBCFE8', main: '#9D174D', accent: '#F59E0B', light: '#FDF2F8', brand, motif: 'drop' };
    if (name.includes('coconut')) return { shape: 'oil_bottle', bg1: '#E0F2FE', bg2: '#BAE6FD', main: '#0369A1', accent: '#38BDF8', light: '#F0F9FF', brand, motif: 'drop' };
    if (name.includes('castor')) return { shape: 'oil_bottle', bg1: '#ECFCCB', bg2: '#D9F99D', main: '#3F6212', accent: '#84CC16', light: '#F7FEE7', brand, motif: 'drop' };
    return { shape: 'oil_bottle', bg1: '#FEF9C3', bg2: '#FDE047', main: '#CA8A04', accent: '#F59E0B', light: '#FEFCE8', brand, motif: 'drop' };
  }

  // Spices
  if (cat.includes('spices') || name.includes('powder') || name.includes('masala') || name.includes('pepper') || name.includes('cumin') || name.includes('mustard') || name.includes('cardamom') || name.includes('salt') || name.includes('tamarind')) {
    if (name.includes('salt')) return { shape: 'spice_pack', bg1: '#E0F2FE', bg2: '#BAE6FD', main: '#0369A1', accent: '#38BDF8', light: '#F0F9FF', brand, motif: 'spark' };
    if (name.includes('turmeric')) return { shape: 'spice_pack', bg1: '#FEF3C7', bg2: '#FCD34D', main: '#B45309', accent: '#F59E0B', light: '#FFFBEB', brand, motif: 'spice' };
    if (name.includes('chilli')) return { shape: 'spice_pack', bg1: '#FEE2E2', bg2: '#FCA5A5', main: '#B91C1C', accent: '#EF4444', light: '#FEF2F2', brand, motif: 'spice' };
    if (name.includes('coriander') || name.includes('cardamom')) return { shape: 'spice_pack', bg1: '#DCFCE7', bg2: '#86EFAC', main: '#15803D', accent: '#22C55E', light: '#F0FDF4', brand, motif: 'spice' };
    return { shape: 'spice_pack', bg1: '#FFEDD5', bg2: '#FDBA74', main: '#C2410C', accent: '#F97316', light: '#FFF7ED', brand, motif: 'spice' };
  }

  // Snacks
  if (cat.includes('snacks') || name.includes('biscuit') || name.includes('good day') || name.includes('marie') || name.includes('parle') || name.includes('rusk') || name.includes('mixture') || name.includes('murukku') || name.includes('chips') || name.includes('khakhra') || name.includes('milk bikis')) {
    if (name.includes('hide & seek') || name.includes('choco')) return { shape: 'snack_pack', bg1: '#F3E8FF', bg2: '#DDD6FE', main: '#5B21B6', accent: '#78350F', light: '#F5F3FF', brand, motif: 'cookie' };
    if (name.includes('murukku') || name.includes('mixture') || name.includes('chips')) return { shape: 'snack_pack', bg1: '#FFEDD5', bg2: '#FED7AA', main: '#C2410C', accent: '#F59E0B', light: '#FFF7ED', brand, motif: 'swirl' };
    return { shape: 'snack_pack', bg1: '#FEF2F2', bg2: '#FECACA', main: '#DC2626', accent: '#F59E0B', light: '#FEF2F2', brand, motif: 'cookie' };
  }

  // Beverages
  if (cat.includes('beverages') || name.includes('coffee') || name.includes('tea') || name.includes('honey') || name.includes('juice') || name.includes('badam') || name.includes('sarbath')) {
    if (name.includes('honey')) return { shape: 'jar', bg1: '#FEF3C7', bg2: '#FDE68A', main: '#B45309', accent: '#F59E0B', light: '#FFFBEB', brand, motif: 'drop' };
    if (name.includes('juice') || name.includes('sarbath')) return { shape: 'drink_carton', bg1: '#FFEDD5', bg2: '#FDBA74', main: '#EA580C', accent: '#16A34A', light: '#FFF7ED', brand, motif: 'leaf' };
    if (name.includes('tea') || name.includes('roses')) return { shape: 'drink_carton', bg1: '#FFE4E6', bg2: '#FECDD3', main: '#BE123C', accent: '#15803D', light: '#FFF1F2', brand, motif: 'cup' };
    return { shape: 'jar', bg1: '#EFEBE9', bg2: '#D7CCC8', main: '#4E342E', accent: '#D97706', light: '#FAF5F2', brand, motif: 'cup' };
  }

  // Dairy Products
  if (cat.includes('dairy') || name.includes('milk') || name.includes('curd') || name.includes('butter') || name.includes('paneer') || name.includes('cheese') || name.includes('palkova')) {
    if (name.includes('butter') || name.includes('cheese') || name.includes('palkova')) return { shape: 'dairy_box', bg1: '#FEF9C3', bg2: '#FDE047', main: '#CA8A04', accent: '#DC2626', light: '#FEFCE8', brand, motif: 'drop' };
    return { shape: 'dairy_pouch', bg1: '#E0F2FE', bg2: '#BAE6FD', main: '#0284C7', accent: '#16A34A', light: '#F0F9FF', brand, motif: 'drop' };
  }

  // Personal Care
  if (cat.includes('personal') || name.includes('toothpaste') || name.includes('hair') || name.includes('soap') || name.includes('shampoo') || name.includes('rose water') || name.includes('swab') || name.includes('aloe')) {
    if (name.includes('soap')) return { shape: 'soap_bar', bg1: '#ECFDF5', bg2: '#A7F3D0', main: '#047857', accent: '#F59E0B', light: '#F0FDF4', brand, motif: 'spark' };
    if (name.includes('rose')) return { shape: 'care_bottle', bg1: '#FCE7F3', bg2: '#FBCFE8', main: '#BE185D', accent: '#F472B6', light: '#FDF2F8', brand, motif: 'spark' };
    if (name.includes('coconut hair') || name.includes('parachute')) return { shape: 'care_bottle', bg1: '#DBEAFE', bg2: '#93C5FD', main: '#1D4ED8', accent: '#38BDF8', light: '#EFF6FF', brand, motif: 'drop' };
    return { shape: 'care_bottle', bg1: '#DCFCE7', bg2: '#86EFAC', main: '#15803D', accent: '#EF4444', light: '#F0FDF4', brand, motif: 'leaf' };
  }

  // Household Items
  if (cat.includes('household') || name.includes('camphor') || name.includes('agarbathi') || name.includes('sambrani') || name.includes('foil') || name.includes('cling') || name.includes('scrubber') || name.includes('garbage') || name.includes('matchbox') || name.includes('wick')) {
    if (name.includes('camphor') || name.includes('agarbathi') || name.includes('sambrani') || name.includes('wick')) {
      return { shape: 'pooja_box', bg1: '#FEF3C7', bg2: '#FDE68A', main: '#9A3412', accent: '#F59E0B', light: '#FFFBEB', brand, motif: 'flame' };
    }
    return { shape: 'household_roll', bg1: '#F1F5F9', bg2: '#CBD5E1', main: '#334155', accent: '#0EA5E9', light: '#F8FAFC', brand, motif: 'spark' };
  }

  // Cleaning Products
  if (cat.includes('cleaning') || name.includes('surf') || name.includes('vim') || name.includes('cleaner') || name.includes('toilet') || name.includes('glass')) {
    if (name.includes('surf')) return { shape: 'cleaner_pouch', bg1: '#DBEAFE', bg2: '#93C5FD', main: '#1E40AF', accent: '#F97316', light: '#EFF6FF', brand, motif: 'spark' };
    if (name.includes('vim')) return { shape: 'cleaner_bottle', bg1: '#FEF9C3', bg2: '#BEF264', main: '#4D7C0F', accent: '#EAB308', light: '#F7FEE7', brand, motif: 'spark' };
    return { shape: 'cleaner_bottle', bg1: '#CCFBF1', bg2: '#99F6E4', main: '#0F766E', accent: '#14B8A6', light: '#F0FDFA', brand, motif: 'spark' };
  }

  return { shape: 'pouch', bg1: '#F5F2EB', bg2: '#E7E2D8', main: '#1C1917', accent: '#F0C444', light: '#FFFFFF', brand, motif: 'spark' };
}

function renderMotif(motif, color, cx = 140, cy = 104) {
  if (motif === 'grain' || motif === 'wheat') {
    return `
      <g transform="translate(${cx},${cy})" fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round">
        <path d="M0 16 V-14"/>
        <ellipse cx="-6" cy="-7" rx="4" ry="2.2" transform="rotate(-35 -6 -7)" fill="${color}"/>
        <ellipse cx="6" cy="-7" rx="4" ry="2.2" transform="rotate(35 6 -7)" fill="${color}"/>
        <ellipse cx="-6" cy="1" rx="4" ry="2.2" transform="rotate(-35 -6 1)" fill="${color}"/>
        <ellipse cx="6" cy="1" rx="4" ry="2.2" transform="rotate(35 6 1)" fill="${color}"/>
        <ellipse cx="0" cy="-14" rx="3" ry="4.5" fill="${color}"/>
      </g>`;
  }
  if (motif === 'beans') {
    return `
      <g transform="translate(${cx},${cy})" fill="${color}">
        <ellipse cx="-8" cy="-4" rx="5.5" ry="3.8" transform="rotate(-25 -8 -4)"/>
        <ellipse cx="7" cy="-5" rx="5.5" ry="3.8" transform="rotate(20 7 -5)"/>
        <ellipse cx="-3" cy="6" rx="5.5" ry="3.8" transform="rotate(12 -3 6)"/>
        <ellipse cx="9" cy="6" rx="4.5" ry="3.2" transform="rotate(-15 9 6)"/>
      </g>`;
  }
  if (motif === 'drop') {
    return `<path d="M${cx} ${cy - 13} C${cx + 10} ${cy - 1} ${cx + 10} ${cy + 12} ${cx} ${cy + 12} C${cx - 10} ${cy + 12} ${cx - 10} ${cy - 1} ${cx} ${cy - 13} Z" fill="${color}"/>`;
  }
  if (motif === 'flame') {
    return `<path d="M${cx} ${cy - 15} C${cx + 9} ${cy - 4} ${cx + 11} ${cy + 11} ${cx} ${cy + 13} C${cx - 11} ${cy + 11} ${cx - 9} ${cy - 4} ${cx} ${cy - 15} Z" fill="${color}"/><path d="M${cx} ${cy - 4} C${cx + 4} ${cy + 2} ${cx + 4} ${cy + 10} ${cx} ${cy + 10} C${cx - 4} ${cy + 10} ${cx - 4} ${cy + 2} ${cx} ${cy - 4} Z" fill="#FFFBEB"/>`;
  }
  if (motif === 'cookie' || motif === 'swirl') {
    return `<circle cx="${cx}" cy="${cy}" r="12" fill="${color}"/><circle cx="${cx - 4}" cy="${cy - 3}" r="1.6" fill="#FFFBEB"/><circle cx="${cx + 4}" cy="${cy - 2}" r="1.6" fill="#FFFBEB"/><circle cx="${cx}" cy="${cy + 4}" r="1.6" fill="#FFFBEB"/><circle cx="${cx - 4}" cy="${cy + 4}" r="1.3" fill="#FFFBEB"/><circle cx="${cx + 4}" cy="${cy + 4}" r="1.3" fill="#FFFBEB"/>`;
  }
  if (motif === 'cup') {
    return `<g transform="translate(${cx},${cy})" fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round"><path d="M-10 -4 H8 V5 C8 10 4 12 -1 12 C-6 12 -10 10 -10 5 Z" fill="${color}"/><path d="M8 -2 H12 C14 -2 14 5 11 5 H8"/><path d="M-4 -9 Q-2 -13 -4 -16 M2 -9 Q4 -13 2 -16"/></g>`;
  }
  if (motif === 'leaf') {
    return `<path d="M${cx - 10} ${cy + 8} Q${cx - 10} ${cy - 10} ${cx + 11} ${cy - 11} Q${cx + 10} ${cy + 9} ${cx - 10} ${cy + 8} Z" fill="${color}"/>`;
  }
  // spark / spice
  return `<g transform="translate(${cx},${cy})" fill="${color}"><path d="M0 -13 L3.5 -3.5 L13 0 L3.5 3.5 L0 13 L-3.5 3.5 L-13 0 L-3.5 -3.5 Z"/></g>`;
}

function renderPackage(theme, sizeBadge) {
  const { shape, main, accent, light, brand, motif } = theme;
  const brandLabel = escapeXml(brand || 'SMARTMART');
  const sizeText = escapeXml(sizeBadge || '');

  if (shape === 'oil_bottle' || shape === 'care_bottle' || shape === 'cleaner_bottle') {
    return `
      <rect x="122" y="28" width="36" height="14" rx="4" fill="${accent}"/>
      <path d="M126 42 L154 42 L162 56 L176 70 C182 76 184 86 184 96 L184 166 C184 176 176 182 166 182 L114 182 C104 182 96 176 96 166 L96 96 C96 86 98 76 104 70 L118 56 Z" fill="${main}" stroke="rgba(255,255,255,0.45)" stroke-width="2"/>
      <rect x="104" y="84" width="72" height="72" rx="10" fill="${light}"/>
      <rect x="104" y="84" width="72" height="18" rx="6" fill="${accent}"/>
      <text x="140" y="96" text-anchor="middle" font-family="sans-serif" font-size="8.5" font-weight="700" fill="#111827">${brandLabel}</text>
      ${renderMotif(motif, main, 140, 126)}
      ${sizeText ? `<rect x="116" y="142" width="48" height="14" rx="7" fill="${main}"/><text x="140" y="152" text-anchor="middle" font-family="monospace" font-size="8.5" font-weight="700" fill="#FFFFFF">${sizeText}</text>` : ''}
    `;
  }

  if (shape === 'jar') {
    return `
      <rect x="106" y="42" width="68" height="16" rx="5" fill="${accent}"/>
      <rect x="110" y="54" width="60" height="4" fill="rgba(0,0,0,0.18)"/>
      <rect x="94" y="58" width="92" height="122" rx="18" fill="${main}" stroke="rgba(255,255,255,0.5)" stroke-width="2"/>
      <rect x="102" y="82" width="76" height="76" rx="10" fill="${light}"/>
      <text x="140" y="98" text-anchor="middle" font-family="sans-serif" font-size="8.5" font-weight="700" fill="${main}">${brandLabel}</text>
      ${renderMotif(motif, accent, 140, 122)}
      ${sizeText ? `<rect x="116" y="140" width="48" height="14" rx="7" fill="${main}"/><text x="140" y="150" text-anchor="middle" font-family="monospace" font-size="8.5" font-weight="700" fill="#FFFFFF">${sizeText}</text>` : ''}
    `;
  }

  if (shape === 'sack') {
    return `
      <path d="M110 40 Q140 50 170 40 L164 56 L116 56 Z" fill="${accent}"/>
      <rect x="112" y="52" width="56" height="7" rx="3.5" fill="${main}"/>
      <path d="M112 58 L168 58 C184 78 190 124 186 168 C184 178 176 184 164 184 L116 184 C104 184 96 178 94 168 C90 124 96 78 112 58 Z" fill="${main}" stroke="rgba(255,255,255,0.4)" stroke-width="2"/>
      <rect x="102" y="84" width="76" height="78" rx="12" fill="${light}"/>
      <text x="140" y="99" text-anchor="middle" font-family="sans-serif" font-size="8.5" font-weight="700" fill="${main}">${brandLabel}</text>
      ${renderMotif(motif, accent, 140, 125)}
      ${sizeText ? `<rect x="115" y="144" width="50" height="15" rx="7.5" fill="${main}"/><text x="140" y="154.5" text-anchor="middle" font-family="monospace" font-size="8.5" font-weight="700" fill="#FFFFFF">${sizeText}</text>` : ''}
    `;
  }

  if (shape === 'soap_bar') {
    return `
      <rect x="74" y="68" width="132" height="84" rx="22" fill="${main}" stroke="rgba(255,255,255,0.5)" stroke-width="2.5"/>
      <rect x="86" y="79" width="108" height="62" rx="15" fill="${light}"/>
      <text x="140" y="98" text-anchor="middle" font-family="sans-serif" font-size="9" font-weight="700" fill="${main}">${brandLabel}</text>
      ${renderMotif(motif, accent, 140, 118)}
      ${sizeText ? `<text x="140" y="137" text-anchor="middle" font-family="monospace" font-size="9" font-weight="700" fill="${main}">${sizeText}</text>` : ''}
    `;
  }

  if (shape === 'household_roll') {
    return `
      <rect x="84" y="64" width="112" height="92" rx="10" fill="${main}" stroke="rgba(255,255,255,0.45)" stroke-width="2"/>
      <ellipse cx="188" cy="110" rx="10" ry="44" fill="${accent}"/>
      <ellipse cx="188" cy="110" rx="4" ry="18" fill="${light}"/>
      <rect x="94" y="80" width="80" height="60" rx="8" fill="${light}"/>
      <text x="134" y="98" text-anchor="middle" font-family="sans-serif" font-size="8.5" font-weight="700" fill="${main}">${brandLabel}</text>
      ${renderMotif(motif, accent, 134, 118)}
      ${sizeText ? `<text x="134" y="136" text-anchor="middle" font-family="monospace" font-size="8.5" font-weight="700" fill="${main}">${sizeText}</text>` : ''}
    `;
  }

  // Default: modern stand-up pouch / carton / spice box / dairy pack
  const isBox = shape === 'spice_pack' || shape === 'drink_carton' || shape === 'dairy_box' || shape === 'pooja_box';
  return `
    <rect x="90" y="38" width="100" height="142" rx="${isBox ? '10' : '16'}" fill="${main}" stroke="rgba(255,255,255,0.45)" stroke-width="2"/>
    <rect x="90" y="38" width="100" height="14" rx="6" fill="${accent}"/>
    <rect x="100" y="68" width="80" height="92" rx="10" fill="${light}"/>
    <text x="140" y="84" text-anchor="middle" font-family="sans-serif" font-size="8.5" font-weight="700" fill="${main}">${brandLabel}</text>
    ${renderMotif(motif, accent, 140, 116)}
    ${sizeText ? `<rect x="114" y="138" width="52" height="15" rx="7.5" fill="${main}"/><text x="140" y="148.5" text-anchor="middle" font-family="monospace" font-size="8.5" font-weight="700" fill="#FFFFFF">${sizeText}</text>` : ''}
  `;
}

export function getProductImageUrl(product) {
  if (!product) return '';
  if (product.imageUrl && String(product.imageUrl).trim() !== '') {
    return product.imageUrl;
  }
  const cacheKey = `${product.id || ''}:${product.name || ''}:${product.category?.name || ''}:${product.brand?.name || ''}`;
  if (imageCache.has(cacheKey)) {
    return imageCache.get(cacheKey);
  }

  const theme = getTheme(product);
  const sizeBadge = extractSizeBadge(product.name);
  const gradId = `g${Math.abs(String(cacheKey).split('').reduce((a, c) => ((a << 5) - a + c.charCodeAt(0)) | 0, 0))}`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 210" width="280" height="210">
    <defs>
      <linearGradient id="${gradId}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${theme.bg1}"/>
        <stop offset="100%" stop-color="${theme.bg2}"/>
      </linearGradient>
    </defs>
    <rect width="280" height="210" rx="14" fill="url(#${gradId})"/>
    <ellipse cx="140" cy="186" rx="58" ry="9" fill="rgba(11,11,13,0.12)"/>
    ${renderPackage(theme, sizeBadge)}
  </svg>`;

  const uri = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  imageCache.set(cacheKey, uri);
  return uri;
}
