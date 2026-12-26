/* How each product looks on its store card. Only looks and words live here: plans, prices and availability always come from
 * the product database (getCatalog). The logo itself is the shared official one (BRAND_ICONS in legacy/Shared.html).
 *
 * A new product needs nothing here: it gets NEUTRAL (grey) with its own logo, category and saved description.
 * To give it a look of its own, add an entry. First match wins, so put "Claude Team" before "Claude".
 *   match     the saved product name            title    name shown to customers, when it differs from the saved one
 *   accent    tick and focus colour             button / buttonText   the main button (text must reach 4.5:1 on it)
 *   glow, mid, end    cover gradient, from the upper right to the lower left
 *   planBg, planLine  the chosen plan's row
 *   logo      the big tilted logo: size and right are in % of the card's width (right < 0 runs off the edge), tilt in degrees
 *   cover     a full logo (file in legacy/store/brands) to show there instead of the symbol (coverLight = for the white theme); the small tile keeps the symbol
 *   light     tick, focus and tint colour in the white theme (4.5:1 on white)   buttonLight   [button, text] there, if the usual one is too pale
 *   showDecorativeLogo   false = no big logo, only the gradient        whiteTileLogo   true = the small logo is drawn in white */
const LOGO = { size: 41, right: 2, tilt: -14, opacity: .8 };
const NEUTRAL = {
  tagline: 'Your subscription, made simple.',
  accent: '#D4D4D8', light: '#3F3F46', buttonLight: ['#3F3F46', '#FFFFFF'], glow: '#52525B', mid: '#27272A', end: '#141414', planBg: '#26262A', planLine: '#71717A', button: '#E4E4E7', buttonText: '#101010',
  logo: { size: 32, right: -6 },   // small and off to the side: names and descriptions typed in admin can be long
};
const CLAUDE = {
  accent: '#D97757', light: '#B4532F', glow: '#A05439', mid: '#40251E', end: '#141414', planBg: '#35241F', planLine: '#A76049', button: '#D97757', buttonText: '#101010',
};
const BRANDS = [
  { match: /netflix/i, tagline: 'Entertainment without limits.', category: 'Movies · Series · Originals',
    accent: '#E50914', light: '#E50914', glow: '#A00815', mid: '#3B0E14', end: '#141414', planBg: '#29191B', planLine: '#A62C38', button: '#E50914', buttonText: '#FFFFFF',
    logo: { size: 45, right: -2, opacity: .85 } },
  { match: /prime\s*video|amazon\s*prime/i, title: 'Prime Video', tagline: 'Discover your next favourite.', category: 'Movies · Series · Originals',
    accent: '#00A8E1', light: '#007FB0', glow: '#076B98', mid: '#092E43', end: '#141414', planBg: '#112C38', planLine: '#247B9B', button: '#00A8E1', buttonText: '#071014',
    showDecorativeLogo: false, whiteTileLogo: true },
  { match: /youtube/i, tagline: 'Every video, ad-free.', category: 'Video · Music · Offline',
    accent: '#FF4E45', light: '#D9150B', glow: '#96201A', mid: '#3A1512', end: '#141414', planBg: '#301B19', planLine: '#A8483F', button: '#D9150B', buttonText: '#FFFFFF',
    logo: { size: 35, right: -6 } },
  { match: /spotify/i, tagline: 'Music for every moment.', category: 'Music · Podcasts · Offline',
    accent: '#1ED760', light: '#14803B', glow: '#14803B', mid: '#113820', end: '#141414', planBg: '#17301F', planLine: '#2C8A4C', button: '#1ED760', buttonText: '#101010', logo: { opacity: .75 } },
  { match: /chat\s*gpt|openai|\bgpt\b/i, tagline: 'Think smarter. Create more.', category: 'AI · Creativity · Productivity',
    accent: '#74D8B6', light: '#16795E', glow: '#16795E', mid: '#123C30', end: '#141414', planBg: '#19352C', planLine: '#459B7E', button: '#74D8B6', buttonText: '#101010', logo: { opacity: .7 } },
  { match: /claude\s*team/i, ...CLAUDE, tagline: 'Claude, built for teams.', category: 'AI · Teams · Collaboration' },
  { match: /^claude$/i, title: 'Claude Individual', ...CLAUDE, tagline: 'Intelligence, thoughtfully designed.', category: 'AI · Research · Productivity', logo: { size: 37, right: -8 } },
  { match: /claude|anthropic/i, ...CLAUDE, tagline: 'Intelligence, thoughtfully designed.', category: 'AI · Research · Productivity', logo: { size: 39, right: -5 } },
  { match: /gemini|google\s*(ai|one)/i, tagline: 'Bring your imagination to life.', category: 'AI · Creativity · Productivity',
    accent: '#8AB4F8', light: '#3B62C4', glow: '#4658AE', mid: '#252B49', end: '#141414', planBg: '#202B40', planLine: '#617FB8', button: '#8AB4F8', buttonText: '#101010', logo: { size: 44, right: 0, opacity: .85 } },
  { match: /eleven\s*labs/i, tagline: 'Give your words a voice.', category: 'AI · Voice · Audio',
    accent: '#E8D9C3', light: '#7A654B', buttonLight: ['#7A654B', '#FFFFFF'], glow: '#7A654B', mid: '#322A21', end: '#141414', planBg: '#2E2922', planLine: '#8C7A62', button: '#E8D9C3', buttonText: '#101010', logo: { size: 38, right: 0, opacity: .65 } },
  { match: /heygen/i, tagline: 'Turn scripts into studio video.', category: 'AI · Video · Avatars',
    accent: '#5CD0FF', light: '#2272B8', glow: '#2B5FA8', mid: '#182C4A', end: '#141414', planBg: '#1A2C3F', planLine: '#4583AC', button: '#5CD0FF', buttonText: '#071014',
    cover: '/assets/brands/heygen-logo-white.svg', coverLight: '/assets/brands/heygen-logo-black.svg', logo: { size: 42, right: 6, tilt: 0, opacity: 1 } },
  { match: /runway/i, tagline: 'Where ideas become film.', category: 'AI · Video · Creativity',
    accent: '#C7D0E0', light: '#4F5C75', buttonLight: ['#4F5C75', '#FFFFFF'], glow: '#4F5C75', mid: '#242A36', end: '#141414', planBg: '#232A35', planLine: '#69778F', button: '#D5DCE8', buttonText: '#101010', logo: { opacity: .65 } },
];

/** A colour for the dark (-d) and the white theme (-l); legacy/Index.html picks one */
const pair = (name, dark, light) => ({ [`--pc-${name}-d`]: dark, [`--pc-${name}-l`]: light });
const tint = (color, pct) => `color-mix(in srgb,${color} ${pct}%,#fff)`;
const found = {};
/** The look of a product, by its saved name (never by id: names are what the shared logo list matches on too) */
export function productBrand(name) {
  const key = String(name || '');
  if (found[key]) return found[key];
  const own = BRANDS.find(x => x.match.test(key)), b = { ...NEUTRAL, logo: own ? null : NEUTRAL.logo, ...own }, logo = { ...LOGO, ...b.logo }, lightBtn = (own || NEUTRAL).buttonLight || [b.button, b.buttonText];
  return found[key] = { ...b, title: b.title || key, vars: {
    ...pair('accent', b.accent, b.light), ...pair('glow', b.glow, tint(b.glow, 42)), ...pair('mid', b.mid, tint(b.glow, 13)), ...pair('end', b.end, '#fff'),
    ...pair('plan', b.planBg, tint(b.light, 8)), ...pair('plan-line', b.planLine, tint(b.light, 60)), ...pair('btn', b.button, lightBtn[0]), ...pair('btn-text', b.buttonText, lightBtn[1]),
    '--pc-logo': logo.size + 'cqw', '--pc-logo-x': logo.right + 'cqw', '--pc-tilt': logo.tilt + 'deg', '--pc-logo-op': logo.opacity,
  } };
}
/** The name customers see. The saved name stays as it is: orders, reviews and history are matched on it. */
export const productTitle = name => productBrand(name).title;
export const PRODUCT_BRANDS = BRANDS.concat(NEUTRAL);
