function buildFoodSvgDataUri({ title, accent, secondary, motif }) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" fill="none">
    <rect width="640" height="360" fill="#EFF1EC"/>
    <circle cx="520" cy="70" r="140" fill="${secondary}" fill-opacity="0.65"/>
    <circle cx="110" cy="310" r="120" fill="${secondary}" fill-opacity="0.45"/>
    <g transform="translate(320 175)">
      <circle cx="0" cy="0" r="106" fill="#FFFFFF" stroke="#102A1C" stroke-opacity="0.08" stroke-width="4"/>
      <circle cx="0" cy="0" r="88" fill="#F8FAF5" stroke="${accent}" stroke-opacity="0.25" stroke-width="2" stroke-dasharray="6 6"/>
      ${motif}
    </g>
    <rect x="28" y="28" width="144" height="28" rx="14" fill="#102A1C" fill-opacity="0.08"/>
    <text x="44" y="47" fill="#102A1C" font-family="Manrope, system-ui, sans-serif" font-size="12" font-weight="600">${title}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const LOCAL_FALLBACKS = {
  thali: buildFoodSvgDataUri({
    title: 'Veg Thali',
    accent: '#15803D',
    secondary: '#DCFCE7',
    motif: `
      <circle cx="-32" cy="-22" r="24" fill="#F59E0B" fill-opacity="0.85"/>
      <circle cx="30" cy="-24" r="22" fill="#15803D" fill-opacity="0.85"/>
      <circle cx="0" cy="24" r="32" fill="#FDE68A"/>
      <circle cx="-38" cy="26" r="14" fill="#EF4444" fill-opacity="0.75"/>
      <circle cx="38" cy="24" r="15" fill="#84CC16" fill-opacity="0.85"/>
    `,
  }),
  biryani: buildFoodSvgDataUri({
    title: 'Spiced Biryani',
    accent: '#D97706',
    secondary: '#FEF3C7',
    motif: `
      <ellipse cx="0" cy="14" rx="64" ry="40" fill="#F59E0B" fill-opacity="0.25"/>
      <path d="M-56 6 C-35 -36, 35 -36, 56 6 Z" fill="#FBBF24"/>
      <circle cx="-18" cy="-8" r="7" fill="#EF4444"/>
      <circle cx="16" cy="-12" r="6" fill="#15803D"/>
      <circle cx="4" cy="4" r="8" fill="#B45309" fill-opacity="0.7"/>
    `,
  }),
  sandwich: buildFoodSvgDataUri({
    title: 'Fresh Sandwich',
    accent: '#15803D',
    secondary: '#DCFCE7',
    motif: `
      <polygon points="-58,34 48,34 -8,-42" fill="#FDE68A" stroke="#D97706" stroke-width="3"/>
      <polygon points="-46,24 38,24 -4,-28" fill="#16A34A" fill-opacity="0.75"/>
      <circle cx="-10" cy="6" r="10" fill="#EF4444" fill-opacity="0.85"/>
    `,
  }),
  idli: buildFoodSvgDataUri({
    title: 'Idli & Sambar',
    accent: '#15803D',
    secondary: '#DCFCE7',
    motif: `
      <circle cx="-26" cy="-18" r="24" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="3"/>
      <circle cx="28" cy="-14" r="24" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="3"/>
      <circle cx="0" cy="28" r="28" fill="#F59E0B" fill-opacity="0.9"/>
      <circle cx="0" cy="28" r="20" fill="#EA580C" fill-opacity="0.75"/>
    `,
  }),
  fruit: buildFoodSvgDataUri({
    title: 'Fresh Fruit Bowl',
    accent: '#15803D',
    secondary: '#DCFCE7',
    motif: `
      <circle cx="-24" cy="-10" r="24" fill="#EF4444" fill-opacity="0.85"/>
      <circle cx="24" cy="-8" r="22" fill="#F59E0B" fill-opacity="0.85"/>
      <circle cx="0" cy="22" r="24" fill="#22C55E" fill-opacity="0.85"/>
      <circle cx="10" cy="-24" r="12" fill="#A855F7" fill-opacity="0.75"/>
    `,
  }),
  paneer: buildFoodSvgDataUri({
    title: 'Paneer Rice',
    accent: '#15803D',
    secondary: '#FEF3C7',
    motif: `
      <circle cx="0" cy="0" r="56" fill="#FDE68A" fill-opacity="0.55"/>
      <rect x="-34" y="-26" width="24" height="24" rx="5" fill="#FFFFFF" stroke="#F59E0B" stroke-width="3"/>
      <rect x="8" y="-20" width="24" height="24" rx="5" fill="#FFFFFF" stroke="#F59E0B" stroke-width="3"/>
      <rect x="-14" y="10" width="26" height="24" rx="5" fill="#FFFFFF" stroke="#F59E0B" stroke-width="3"/>
      <circle cx="28" cy="24" r="8" fill="#15803D"/>
    `,
  }),
};

// Stitch exported food photography URLs with local SVG fallback
export const STITCH_IMAGES = {
  vegThali:
    'https://lh3.googleusercontent.com/aida/ALJJyrCDGX6kEgjcCGbQvu1qgHPkklqux4YW59AtKlVjuf_MiVSF9ryukGZXtNN-rgZkQuzWtaqRc3LOj5z3BTgv3I7i-XPju4n-2ON52At6zEYWupiQ8rnK6Upf5wn401hDJko4FFygsXiSPV6x-1Wuq8OXdDEn784VOiAN1A-6I5pTWRJsdujAUVfQLQ9rfjjr_xo56ajx9g_OIHpHg4jn_xS7vkYlVNJpe42AVTJVGv6BZkoDQ5xA36P9tWNHyw',
  paneerRice:
    'https://lh3.googleusercontent.com/aida/ALJJyrAgyA_NQERHNt4GY4vj65-FV-TjPMgAKmg_q3-fQuNBWLbSFcHiG8AciagHLcnQEqMMAFuXLoCNtxWu9XBnCKJw0ixGHnlDhtVKTxd4TXVJWn7j0AzV1inP8aGtjEZ3XgzrdHkZbFOP20HdHq0P_hSYu5WRuoqBXFEF8xeVN_BdQD9D2hyYduhxAyTEfutGAYts7IO1t6YlCZEF0gluPt2BlM9125VR3lDTO6raOv_DRLnH1odfTeYP6Zc',
  idliSambar:
    'https://lh3.googleusercontent.com/aida/ALJJyrCQsvlzLyBAgOHt-CVglr0X5l5ymrObXNlIVANPf15TUAe8oB6GNvV8fUw-prjaqtMMpFzaVOGaMR3MyyKnXl3-ZLtsnsw14ntz8vfzY8wSUmunQuHlKNihctLFCCagL0kyksl4XTYpWECV2IRfPczUCgcuT-fnyHfHmk_UzlEYukTckcpbKnVhoVKXnyZpPE7QZXOYnWgbC0So1aCu8oV2Pa1zvxR-TQN6V0IuTGWP43H1lv30915ETlI',
};

const PHOTO_MAP = [
  { match: /thali/i, photo: STITCH_IMAGES.vegThali, fallback: LOCAL_FALLBACKS.thali },
  { match: /paneer|rice|curry/i, photo: STITCH_IMAGES.paneerRice, fallback: LOCAL_FALLBACKS.paneer },
  { match: /idli|dosa|sambar|vada/i, photo: STITCH_IMAGES.idliSambar, fallback: LOCAL_FALLBACKS.idli },
  {
    match: /biryani|pulao|pulav/i,
    photo: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=800&q=75',
    fallback: LOCAL_FALLBACKS.biryani,
  },
  {
    match: /sandwich|burger|wrap|roll/i,
    photo: 'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?auto=format&fit=crop&w=800&q=75',
    fallback: LOCAL_FALLBACKS.sandwich,
  },
  {
    match: /fruit|salad|bowl/i,
    photo: 'https://images.unsplash.com/photo-1519996529931-28324d5a630e?auto=format&fit=crop&w=800&q=75',
    fallback: LOCAL_FALLBACKS.fruit,
  },
];

export function getFoodMedia(foodName = '') {
  const entry = PHOTO_MAP.find((item) => item.match.test(foodName));
  if (entry) return entry;
  return { photo: STITCH_IMAGES.vegThali, fallback: LOCAL_FALLBACKS.thali };
}
