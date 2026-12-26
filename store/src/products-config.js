/* productsConfig: everything the product pages (/products/<slug>, product-page.jsx) and the Plan Details pop-up (plan-sheet.jsx)
 * show, except prices.
 *
 * Prices are NOT written here. Each plan finds its saved plan in the catalog (Admin → Products) by `type`, and the page shows and
 * orders that one, so a price changed in admin is right on the card, on this page and at checkout. A new price needs no code.
 *
 * To give another product a page, add an entry: its card then links to /products/<slug> by itself.
 *   slug = the key      match     the saved product name
 *   subtitle  line under the name in the banner; without it the tagline and category from product-brands.js
 *   banner  glow = tint behind the ribbon, ribbon = [light, main, shade] of the ribbon; without it the brand's colours from
 *           product-brands.js, which also holds the button and tick colours
 *   tabs    label     on the switcher (a single tab needs none)       pill   next to the name in the banner
 *           about     how a WhatsApp message names the tab
 *     plans   type      which saved plan (its plan type in Admin → Products)
 *             title     name shown             note   small line; {time} = the saved plan's length
 *             strip     header of Plan Details badge  e.g. 'Most Popular'
 *             specs     [label, value, small line under it (optional)]
 *             terms     numbered list; **bold**
 *             quick     the pop-up's small badges      sheet   its spec grid: [icon (plan-sheet.jsx), label, value, small line]
 *             (facts() below writes specs and sheet from one list; {time} works there too)
 *     cardRow name of the one row that stands for this tab's plans on the store's product card ("Starts from" the cheapest);
 *             without it the card lists each plan
 *     partOf  a saved plan that stands for the whole tab: a plan of this tab that isn't saved on its own yet shows "On request"
 *             (without it, or once it is gone, plans that aren't saved are left out)
 *
 * A plan saved in admin that isn't written here still shows, with its length and saved features.
 * WRITE ONLY WHAT IS TRUE: official facts come from the brand's own site (checked Dec 27 2026, sources next to each product). How Orbix
 * sells a plan (shared or private, device limits, region, ban rules) comes from the owner. Leave a row out rather than guess. */

const SHARED = {   // the same USA Premium account behind both shared plans
  strip: 'Premium 4K + HDR · USA Account',
  specs: [
    ['Account Region', 'USA Account', 'Official $26.99/mo Plan'],
    ['Ads', 'No ads', 'Ad-free streaming'],
    ['Video & Sound Quality', 'Best', '4K Ultra HD + HDR'],
    ['Spatial Audio', 'Included'],
  ],
  limits: (logins = 'Max 2 devices', profile = '1 dedicated profile') => [
    ['Devices logged in', logins, '1 screen streaming at a time'],
    ['Profile', profile],
  ],
  quick: ['4K Ultra HD', 'No Ads', 'Spatial Audio'],
  sheet: (devices, more, limit = 'Max 2 devices logged in', profile = '1 dedicated profile') => [
    ['screen', 'Resolution', '4K Ultra HD + HDR'],
    ['sound', 'Spatial Audio', 'Included'],
    ['person', 'Profile', profile],
    ['devices', 'Supported Devices', devices, more],
    ['limit', 'Device Limit', limit, '1 screen streaming at a time'],
    ['globe', 'Account Region', 'USA Account', 'Official $26.99/mo Plan'],
  ],
};
const ONE_PROFILE = 'streaming on **one assigned profile only**. Using two different profiles or accounts will result in an immediate **admin ban**.';
const PERSONAL_TERMS = [
  'Full private account access with customizable profiles.',
  'Simultaneous streaming and download limits apply according to the selected tier (Mobile / Basic / Standard / Premium).',
  'Only people within your household may use the account per Netflix\'s terms.',
];
const devices = n => n + (n === 1 ? ' device' : ' devices');
const tier = (title, official, short, quality, resolution, supported, streams, downloads, more = {}) => ({
  title, type: new RegExp('^((full account|personal)\\s*[-·:]?\\s*)?' + title + '$', 'i'),   // saved as "Mobile" or "Full Account Mobile"
  note: `${short} · {time} · Official ${official}`, strip: `${title} · ${more.strip || short}`, badge: more.badge,
  specs: [
    ['Video & Sound Quality', quality],
    ['Resolution', resolution],
    ...(more.spatial ? [['Spatial Audio', 'Included']] : []),
    ['Supported devices', supported],
    ['Simultaneous devices', devices(streams)],
    ['Download devices', devices(downloads)],
  ],
  quick: [more.strip || short, quality + ' quality', ...(more.spatial ? ['Spatial Audio'] : [])],
  sheet: [
    ['screen', 'Resolution', resolution],
    ...(more.spatial ? [['sound', 'Spatial Audio', 'Included']] : []),
    ['person', 'Profile', 'Customizable profiles'],
    ['devices', 'Supported Devices', supported],
    ['limit', 'Device Limit', devices(streams), 'streaming at the same time'],
    ['download', 'Downloads', devices(downloads)],
  ],
  terms: PERSONAL_TERMS,
});
const ALL_SCREENS = 'TV, computer, mobile, tablet';

/* ---- the other products: one list of facts per plan ---- */
const facts = (type, title, note, rows, more = {}) => ({ type, title, note, strip: more.named || title, specs: rows.map(r => r.slice(1)), sheet: rows, terms: [], ...more });
const single = (pill, plans) => [{ key: 'plans', pill, plans }];
const INCLUDED = 'Included';
const ADDRESS = name => `Your **billing address** is needed with your first ${name} order.`;

// claude.com/pricing, claude.com/changelog/ultra-plan, support.claude.com (Max plan, Team plan)
const CLAUDE_TERMS = ['Usage limits are set by Anthropic and vary with the model, chat length and file size.', ADDRESS('Claude')];
const CLAUDE_CODE = ['code', 'Claude Code', INCLUDED];
const CLAUDE_FIRST = ['spark', 'Priority Access', 'New models and features'];
const TEAM_TOOLS = [CLAUDE_CODE, ['limit', 'Admin Tools', 'Central billing, SSO and admin controls'], ['search', 'Enterprise Search', INCLUDED]];
// chatgpt.com/pricing, help.openai.com (ads)
const GPT_LIMITS = 'Usage limits are set by OpenAI and can change.';
// one.google.com/about/google-ai-plans, gemini.google/subscriptions
const GOOGLE_TERMS = ['Usage limits are set by Google. They refresh every 5 hours until a weekly limit is reached.'];
const DOCS = ['folder', 'Gemini in Google Apps', 'Docs, Sheets, Slides and Drive'];
const storage = v => ['cloud', 'Storage', v, 'Gmail, Drive and Photos'];
// support.google.com/youtube: 6308116 (benefits), 6308288 (downloads), 7361503 (streams), 15976004 and 7507349 (members)
const YOUTUBE = [['screen', 'Ads', 'No ads on videos'], ['download', 'Offline Downloads', INCLUDED, 'Up to 10 devices'], ['play', 'Background Play', INCLUDED], ['music', 'YouTube Music', INCLUDED]];
const youtube = (type, title, note, accounts, streams, terms) => facts(type, title, note,
  [['person', 'Accounts', accounts], ...(streams ? [['devices', 'Streams', streams]] : []), ...YOUTUBE], { named: 'YouTube Premium ' + title, quick: ['Ad-free', 'Offline', 'YouTube Music'], terms });
const YT_HOME = ['Everyone in the plan must live in the **same household**, per YouTube\'s terms.', 'Nobody in the plan can have changed Google family group in the last **12 months**.'];
// spotify.com/bd-en/premium
const spotify = (type, title, note, accounts, terms = []) => facts(type, title, note, [['person', 'Accounts', accounts], ['screen', 'Ads', 'Ad-free music'], ['sound', 'Audio Quality', 'Up to 320 kbps'], ['download', 'Offline Downloads', INCLUDED]],
  { named: 'Spotify ' + title, quick: ['Ad-free', 'Offline'], terms });
// elevenlabs.io/pricing
const eleven = (type, title, credits, audio, cloning) => facts(type, title, `{time} · ${credits} credits`, [['spark', 'Credits', credits + ' per month'], ['sound', 'Audio Quality', ...audio], ['mic', 'Voice Cloning', cloning], ['limit', 'Commercial License', INCLUDED]],
  { named: 'ElevenLabs ' + title, quick: [credits + ' credits', 'Commercial use'] });
const ANY = /^all plans$/i;   // stands in while a product has no saved plans

export const productsConfig = {
  claude: { match: /^claude$/i, tabs: single('For one person', [
    facts(/^pro$/i, 'Pro', '{time} · Claude Code included', [['chart', 'Usage', 'More than Free', '5-hour and weekly limits'], CLAUDE_CODE, ['folder', 'Projects', INCLUDED], ['apps', 'Works With', 'Chrome and Microsoft 365']],
      { named: 'Claude Pro', quick: ['Claude Code', 'Projects'], terms: CLAUDE_TERMS }),
    facts(/^max( \(?5x\)?)?$/i, 'Max (5x)', '{time} · 5x Pro usage', [['chart', 'Usage', '5x Pro', 'every 5 hours and every week'], CLAUDE_CODE, CLAUDE_FIRST, ['folder', 'Everything in Pro', INCLUDED]],
      { named: 'Claude Max (5x)', quick: ['5x Pro usage', 'Claude Code'], terms: CLAUDE_TERMS }),
    facts(/^(ultra|max)( \(?20x\)?)$|^ultra$/i, 'Ultra (20x)', '{time} · Highest usage', [['chart', 'Usage', '10x Pro every week', 'The plan formerly called Max 20x'], ['time', '5-hour Limit', 'None', 'for verified accounts'], CLAUDE_CODE, CLAUDE_FIRST],
      { named: 'Claude Ultra (20x)', quick: ['Highest usage', 'Claude Code'], terms: CLAUDE_TERMS }),
  ]) },
  'claude-team': { match: /^claude team$/i, tabs: single('Team plans', [
    facts(/^team( \(per seat\))?$/i, 'Team (per seat)', '{time}', [['chart', 'Usage', '1.25x Pro per session', 'for each member, plus a weekly limit'], ['seats', 'Members', '2 or more'], ...TEAM_TOOLS],
      { named: 'Claude Team', quick: ['Claude Code', 'Admin tools'], terms: CLAUDE_TERMS }),
    ...['Team Max (5x)', 'Team Ultra'].map(t => facts(new RegExp('^' + t.replace(/[()]/g, '\\$&') + '$', 'i'), t, '{time}', TEAM_TOOLS, { named: 'Claude ' + t, quick: ['Claude Code', 'Admin tools'], terms: CLAUDE_TERMS })),
  ]) },
  chatgpt: { match: /^chat\s*gpt$/i, tabs: single('Individual plans', [
    facts(/^(gpt |chatgpt )?go$/i, 'GPT Go', '{time} · More than Free', [['chat', 'Text Chats', 'Unlimited', 'Abuse guardrails apply'], ['image', 'Uploads & Images', 'More than Free'], ['spark', 'Memory', 'Longer than Free'], ['screen', 'Ads', 'May include ads']],
      { named: 'ChatGPT Go', quick: ['More chats', 'More images'], terms: [GPT_LIMITS, 'OpenAI may show **ads** on the Go plan.', ADDRESS('ChatGPT')] }),
    facts(/^(gpt |chatgpt )?plus$/i, 'GPT Plus', '{time} · Advanced reasoning', [['spark', 'Models', 'Advanced reasoning'], ['search', 'Deep Research', 'Expanded'], ['image', 'Uploads & Images', 'More than Go'], ['code', 'Codex', 'Expanded access', 'Desktop, web and mobile'], ['chat', 'Memory & Context', 'Expanded'], ['screen', 'Ads', 'No ads']],
      { named: 'ChatGPT Plus', quick: ['Advanced reasoning', 'Codex', 'No Ads'], terms: [GPT_LIMITS, ADDRESS('ChatGPT')] }),
  ]) },
  gemini: { match: /^(gemini|google ai)/i, tabs: single('Google AI plans', [
    facts(/^google ai plus$/i, 'Google AI Plus', '{time} · 400 GB storage', [['chart', 'Gemini Usage', '2x Free'], storage('400 GB'), ['spark', 'Deep Research', INCLUDED], ['folder', 'Gemini in Gmail', INCLUDED]], { quick: ['2x Free usage', '400 GB'], terms: GOOGLE_TERMS }),
    facts(/^google ai pro \(shared\)$/i, 'Google AI Pro (Shared)', '{time} · Shared account', [['seats', 'Account', 'Shared'], DOCS, ['time', 'Duration', '{time}']], { quick: ['Shared account'], terms: GOOGLE_TERMS }),   // limits and storage depend on how it is shared
    facts(/^google ai pro( \(personal\))?$/i, 'Google AI Pro (Personal)', '{time} · 5 TB storage', [['person', 'Account', 'Personal'], ['chart', 'Gemini Usage', '4x Free'], storage('5 TB'), DOCS], { quick: ['4x Free usage', '5 TB'], terms: GOOGLE_TERMS }),
    facts(/^google ai ultra \(?5x\)?$/i, 'Google AI Ultra 5x', '{time} · 5x Pro usage', [['chart', 'Gemini Usage', '5x Google AI Pro'], storage('20 TB'), DOCS, ['spark', 'Everything in Pro', INCLUDED]], { quick: ['5x Pro usage', '20 TB'], terms: GOOGLE_TERMS }),
    facts(/^google ai ultra \(?20x\)?$/i, 'Google AI Ultra 20x', '{time} · 20x Pro usage', [['chart', 'Gemini Usage', '20x Google AI Pro'], storage('20 TB or more'), DOCS, ['spark', 'Everything in Pro', INCLUDED]], { quick: ['20x Pro usage', '20 TB+'], terms: GOOGLE_TERMS }),
  ]) },
  'prime-video': { match: /^(amazon )?prime video$/i, tabs: single('Streaming plans', [   // devices, quality and profiles depend on which kind of account Orbix sells: ask the owner
    facts(/^prime video$/i, 'Prime Video', '{time}', [['time', 'Duration', '{time}'], ['play', 'What You Watch', 'Movies, series and originals']]),
  ]) },
  'youtube-premium': { match: /^youtube premium$/i, tabs: single('Ad-free · Offline · Music', [
    youtube(/^student$/i, 'Student', '{time} · 1 verified student', '1 student account', '', ['For full-time students at an approved college or university. YouTube checks this **every year**.']),
    youtube(/^individual$/i, 'Individual', '{time} · 1 account', '1 account', '1 at a time', ['For **one person**. The account can\'t be shared, per YouTube\'s terms.']),
    youtube(/^two-person$/i, 'Two-person', '{time} · 2 accounts', '2 accounts', '2 at the same time', YT_HOME),
    youtube(/^family$/i, 'Family', '{time} · Up to 6 accounts', 'Up to 6 accounts', '6 at the same time', YT_HOME),
  ]) },
  spotify: { match: /^spotify/i, tabs: single('Ad-free · Offline', [
    spotify(/^student$/i, 'Student', '{time} · 1 verified student', '1 student account', ['For students at an eligible college or university. Spotify **verifies** this.']),
    spotify(/^individual$/i, 'Individual', '{time} · 1 account', '1 account'),
    spotify(/^duo$/i, 'Duo', '{time} · 2 accounts', '2 accounts', ['For couples who live at the **same address**, per Spotify\'s terms.']),
    spotify(/^family$/i, 'Family', '{time} · Up to 6 accounts', 'Up to 6 accounts', ['For family members who live at the **same address**, per Spotify\'s terms.']),
  ]) },
  elevenlabs: { match: /^elevenlabs$/i, tabs: single('Commercial license', [
    eleven(/^starter$/i, 'Starter', '30k', ['128 kbps'], 'Instant'),
    eleven(/^creator$/i, 'Creator', '121k', ['Up to 192 kbps'], 'Instant and Professional'),
    eleven(/^pro$/i, 'Pro', '600k', ['Up to 192 kbps', '44.1 kHz PCM via API'], 'Instant and Professional'),
  ]) },
  // heygen.com/pricing
  heygen: { match: /^heygen$/i, tabs: single('AI video', [
    facts(ANY, 'All plans', 'Ask for the latest options', [['tag', 'Official Plans', 'Creator, Pro, Business, Enterprise'], ['screen', 'Video Export', '1080p or higher', 'on paid plans'], ['globe', 'Languages', '175+', 'on paid plans'], ['limit', 'HeyGen Branding', 'Removed', 'on paid plans']], { named: 'HeyGen', strip: 'HeyGen · Price on request' }),
  ]) },
  // runway.com/pricing
  runway: { match: /^runway$/i, tabs: single('AI video', [
    facts(ANY, 'All plans', 'Ask for the latest options', [['tag', 'Official Plans', 'Standard, Pro, Max'], ['spark', 'Credits', '625 to 9,500 per month', 'depending on the plan'], ['screen', '4K Upscaling', INCLUDED, 'on paid plans'], ['limit', 'Watermarks', 'None', 'on paid plans']], { named: 'Runway', strip: 'Runway · Price on request' }),
  ]) },
  netflix: {
    match: /^netflix$/i,
    subtitle: 'Entertainment without limits · Movies · Series · Originals',
    banner: { glow: '#7A0A12', ribbon: ['#FF4A52', '#D40C17', '#5E0309'] },
    tabs: [
      { key: 'shared', label: 'Shared Screens', pill: 'USA Account · Premium 4K + HDR', about: 'Shared Screens', plans: [
        { title: 'Shared Profile', type: /^shared (profile|account)$/i, note: '{time} · 1 Profile (2 Users)', strip: SHARED.strip,
          specs: [...SHARED.specs, ['Supported devices', 'Mobile, tablet, computer/laptop', 'No TV'], ...SHARED.limits('1 device per user', '1 shared profile (2 users)')],
          quick: SHARED.quick, sheet: SHARED.sheet('Mobile, tablet, computer/laptop', 'No TV', '1 device per user', '1 shared profile (2 users)'),
          terms: ['This plan provides **1 shared profile used by 2 users**. Switching to or streaming on any other profile will result in an immediate **admin ban**.',
            'Each user can log in on **1 device** at a time. Do not change the profile name, PIN, or account password.',
            'This plan **does not include TV** support.'] },
        { title: 'Single Screen', type: /^single screen$/i, note: '{time} · Private Profile', badge: 'Most Popular', strip: SHARED.strip,
          specs: [...SHARED.specs, ['Supported devices', 'Mobile, tablet, computer/laptop', 'No TV'], ...SHARED.limits()],
          quick: SHARED.quick, sheet: SHARED.sheet('Mobile, tablet, computer/laptop', 'No TV'),
          terms: ['Single Screen allows ' + ONE_PROFILE,
            'At a time, a maximum of **2 devices** can be logged in (e.g., 1 phone and 1 laptop).',
            'Single Screen **does not include TV** support.'] },
        { title: 'TV Plan', type: /^tv( plan)?$/i, note: '{time} · Smart TV + Mobile', strip: SHARED.strip,
          specs: [...SHARED.specs, ['Supported devices', 'Smart TV, computer, mobile, tablet'], ...SHARED.limits()],
          quick: SHARED.quick, sheet: SHARED.sheet('Smart TV, computer, mobile, tablet'),
          terms: ['Allows ' + ONE_PROFILE, 'At a time, a maximum of **2 devices** can be logged in (includes TV).'] },
      ] },
      { key: 'personal', label: 'Personal Plan', labelMore: '(Full Account)', pill: 'Personal Full Account', about: 'Personal Full Account', cardRow: 'Full Account', partOf: /^full account$/i, plans: [
        tier('Mobile', '$2.99', '480p', 'Fair', '480p', 'Mobile phone & tablet', 1, 1),
        tier('Basic', '$3.99', '720p HD', 'Good', '720p (HD)', ALL_SCREENS, 1, 1),
        tier('Standard', '$7.99', '1080p Full HD', 'Great', '1080p (Full HD)', ALL_SCREENS, 2, 2),
        tier('Premium', '$9.99', '4K + HDR', 'Best', '4K (Ultra HD) + HDR', ALL_SCREENS, 4, 6, { badge: 'Most Popular', spatial: true }),
      ] },
    ],
  },
};

/** The store's product order (every tab, search and the pickers fed by the catalog), by saved name. Products not listed here follow
 *  in the order they are saved in (the products' `sort` value, which admin has no field for). */
export const productOrder = [/^claude$/i, /^chat\s*gpt$/i, /^netflix$/i, /^(amazon )?prime video$/i, /^youtube premium$/i, /^spotify/i];
const orderOf = p => { const i = productOrder.findIndex(re => re.test(String(p.name || '').trim())); return i < 0 ? productOrder.length : i; };
export const sortProducts = list => list.map((p, i) => [orderOf(p), i, p]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);

const pageOf = name => Object.entries(productsConfig).find(([, c]) => c.match.test(String(name || '').trim()));
/** '/products/netflix' for a product that has a page, else '' */
export const productPath = name => { const f = pageOf(name); return f ? '/products/' + f[0] : ''; };

/** The page's tabs with each plan joined to its saved plan. saved = the catalog plan (null = not saved on its own: ask for the price).
 *  A type sold for several lengths gives one row per length. Tabs with nothing to sell are left out. */
export function productTabs(cfg, p) {
  const typeOf = x => String(x.type || '').trim();
  const known = x => cfg.tabs.some(t => (t.partOf && t.partOf.test(typeOf(x))) || t.plans.some(d => d.type.test(typeOf(x))));
  const others = p.plans.filter(x => !known(x)).map(saved => ({ ...facts(null, typeOf(saved) || saved.name, '{time}', [['time', 'Duration', '{time}']]), saved, id: saved.name }));   // saved in admin, not written here
  return cfg.tabs.map((t, i) => {
    const ask = !!t.partOf && p.plans.some(x => t.partOf.test(typeOf(x)));
    const plans = t.plans.flatMap(d => {
      const own = p.plans.filter(x => d.type.test(typeOf(x)));
      return own.length ? own.map(saved => ({ ...d, saved, id: saved.name })) : ask ? [{ ...d, saved: null, id: d.title }] : [];
    });
    return { ...t, plans: i ? plans : plans.concat(others) };
  }).filter(t => t.plans.length);
}
/** The product as the store sells it: once every plan of a `partOf` tab is saved on its own, the general plan is no longer offered.
 *  It stays saved for admin, so older orders with it can still be opened and renewed. */
export function storePlans(p) {
  const f = pageOf(p.name); if (!f) return p;
  const typed = re => p.plans.some(x => re.test(String(x.type || '').trim()));
  const gone = f[1].tabs.filter(t => t.partOf && t.plans.every(d => typed(d.type))).map(t => t.partOf);
  return gone.length ? { ...p, plans: p.plans.filter(x => !gone.some(re => re.test(String(x.type || '').trim()))) } : p;
}
/** The rows of the product's card: [{ i, on: [plan indexes], title, count }]. i = the plan the row picks. A tab with a cardRow becomes
 *  one row (title, count) on its cheapest plan; the exact plan is picked in the Plan Details pop-up. */
export function cardRows(p, plans) {
  const f = pageOf(p.name), rows = [], groups = new Map();
  const price = i => plans[i].isCustomPrice || !(Number(plans[i].price) > 0) ? Infinity : Number(plans[i].price);
  plans.forEach((x, i) => {
    const tab = f && f[1].tabs.find(t => t.cardRow && t.plans.some(d => d.type.test(String(x.type || '').trim())));
    const row = tab && groups.get(tab);
    if (row) { row.on.push(i); row.count++; row.title = tab.cardRow; if (price(i) < price(row.i)) row.i = i; return; }
    const one = { i, on: [i], count: 1 }; rows.push(one); if (tab) groups.set(tab, one);
  });
  return rows;
}
/** "Shared Screens · TV Plan" for a saved plan at checkout; '' when the product has no page or the plan isn't on it */
export function planOnPage(p, saved) {
  const x = planInfo(p, saved); return x ? (x.tab.label ? x.tab.label + ' · ' : '') + x.def.title : '';
}
/** Index of the plan a product opens on: the first one with a badge written here ("Most Popular"), else the first plan */
export const firstPlan = p => Math.max(0, p.plans.findIndex(x => { const f = planInfo(p, x); return f && f.def.badge; }));
/** { tab, def }: what this file says about a saved plan, or null */
export function planInfo(p, saved) {
  const f = pageOf(p.name), type = String(saved && saved.type || '').trim();
  if (f) for (const tab of f[1].tabs) for (const def of tab.plans) if (def.type.test(type)) return { tab, def };
  return null;
}
