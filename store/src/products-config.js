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
 *   page    products that share one page: the slugs whose tabs it shows, each tab selling its own product. title = the banner's name then
 *   tabs    label     on the switcher (a single tab needs none)       pill   next to the name in the banner
 *           about     how a WhatsApp message names the tab
 *     plans   type      which saved plan (its plan type in Admin → Products)
 *             title     name shown             note   small line; {time} = the saved plan's length
 *             strip     header of Plan Details badge  e.g. 'Most Popular'
 *             specs     [label, value, small line under it (optional)]
 *             terms     numbered list; **bold**
 *             quick     the pop-up's small badges      sheet   its spec grid: [icon (plan-sheet.jsx), label, value, small line]
 *             (facts() below writes specs and sheet from one list; {time} works there too)
 *             included  { title, items }: a list with ticks, instead of the features saved in admin
 *     cardRow (also on a single plan) name of the one row that stands for this tab's plans on the store's product card ("Starts from" the cheapest);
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
/** The last term of every Netflix plan: wording only, no price, total or invoice uses it. */
const NETFLIX_VAT = '**15% VAT** is added to the price.';
const PERSONAL_TERMS = [
  'Full private account access with customizable profiles.',
  'Simultaneous streaming and download limits apply according to the selected tier (Mobile / Basic / Standard / Premium).',
  'Only people within your household may use the account per Netflix\'s terms.',
  NETFLIX_VAT,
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

// Claude: the plan lists of claude.com/pricing as the owner sent them (Dec 27 2026; no Enterprise), and Max's 5x from support.claude.com
const CLAUDE_OFFICIAL = 'We only sell **official Claude accounts**.';   // the owner's words; doesn't say Orbix is a partner
const CLAUDE_PERSONAL = CLAUDE_OFFICIAL + ' **Personal only**.';   // Pro, Max and Ultra; Team is for several people
const OFFICIAL_ROW = ['limit', 'Account', 'Official Claude account'];
const PERSONAL_ROW = [...OFFICIAL_ROW, 'Personal, not shared'];
const CLAUDE_LIMITS = 'Usage limits apply. How fast you reach a limit depends on the model you use, how long your chats are, and how large your files are.';
const CLAUDE_TERMS = ['Whether you can use Claude Duet depends on the **country your plan is billed in**.', 'Anthropic can change its plans and limits.', ADDRESS('Claude')];
const CLAUDE_MORE = { title: 'Everything in Pro, plus', items: ['Recommended for Claude Code and long-running tasks', 'Early access to advanced Claude features', 'Priority access at high traffic times'] };
const TEAM_SIZE = ['seats', 'Team Size', '2 to 100 users'];
const TEAM_ADMIN = ['tag', 'Admin', 'Central billing and SSO'];
const TEAM = { quick: ['Claude Code', 'Admin controls'], terms: [CLAUDE_OFFICIAL, 'Usage limits apply, and they count for each seat.', ...CLAUDE_TERMS],
  included: { title: "What's included", items: ['Claude Duet', 'Claude Code', 'Claude Design, Slides, and Docs', 'Claude Data and Motion', 'Claude Science', 'Connect Microsoft 365, @Claude, and more',
    'Enterprise search across your organization', 'Central billing and administration', 'Single sign-on (SSO)', 'Admin controls for remote and local connectors',
    'Enterprise deployment for the Claude desktop app', 'No model training on your content by default', 'Mix and match seat types'],
    card: ['Claude Duet', 'Claude Code', 'Design, Slides, Docs', 'Data and Motion', 'Claude Science', 'Microsoft 365, @Claude', 'Enterprise search', 'Central billing', 'Single sign-on (SSO)', 'Admin controls',
      'Desktop deployment', 'No training by default', 'Mix seat types'] } };   // card = the same 13 in short, under the plans on the store card
const CLAUDE_PAGE = { title: 'Claude', page: ['claude', 'claude-team'] };
// ChatGPT: Plus and Pro from OpenAI's upgrade page as the owner sent it (Dec 27 2026); Go from chatgpt.com/pricing and help.openai.com (ads)
const GPT_DOTS = 'Dots have extended usage for a **limited time**.';
const GPT_LIMITS = 'Usage limits are set by OpenAI and can change.';
// ChatGPT Pro 100 = the owner's screenshot. 200 / 500: chatgpt.com/pricing (all Pro levels) and openai.com/index/devday-2026-recap (25x, Ultrafast,
// computer use on 500). Storage is only confirmed for 100, and OpenAI's usage number for 200 couldn't be read, so neither is written.
const MAX_MEMORY = ['cloud', 'Memory', 'Maximum'];
const gptPro = (level, usage, extra, quick, items) => facts(new RegExp(`^(gpt |chatgpt )?pro ${level}$`, 'i'), 'GPT Pro ' + level, '{time} · ' + usage[2] + (level === 200 ? '' : ' usage'),
  [['spark', 'Models', 'Most capable', "OpenAI's frontier Pro model"], usage, extra, ['screen', 'Ads', 'No ads']],
  { named: 'ChatGPT Pro ' + level, cardRow: 'GPT Pro', vat: 15, quick: ['Frontier Pro model', ...quick], terms: ['The price is **on request**, and **15% VAT** is added to it.', GPT_LIMITS, GPT_DOTS, ADDRESS('ChatGPT')],
    included: { title: "What's included", items: ["OpenAI's most capable frontier Pro model", ...items, 'Early access to new tools and models', 'No ads'] } });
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
export const ANY_PLAN = [{ type: 'All plans', note: 'Ask for the latest options', isCustomPrice: true }];   // a product with no saved plans yet
const ANY = /^all plans$/i;   // stands in while a product has no saved plans

export const productsConfig = {
  claude: { match: /^claude$/i, ...CLAUDE_PAGE, tabs: [{ key: 'individual', label: 'Individual', pill: 'Individual', plans: [
    facts(/^pro$/i, 'Pro', '{time} · Research, code, and organize', [PERSONAL_ROW, ['chart', 'Usage', 'Higher limits than Free'], ['spark', 'Best For', 'Research, code, and organize']],
      { named: 'Claude Pro', quick: ['Claude Code', 'More models'], terms: [CLAUDE_PERSONAL, CLAUDE_LIMITS, ...CLAUDE_TERMS],
        included: { title: 'Everything in Free, and', items: ['Claude Duet, a proactive agent for your best work', 'Claude Code directly in your codebase', 'Claude Data', 'Higher usage limits', 'Access to more Claude models'] } }),
    facts(/^max( \(?5x\)?)?$/i, 'Max (5x)', '{time} · 5x Pro usage', [PERSONAL_ROW, ['chart', 'Usage', '5x Pro', 'every 5 hours and every week'], ['spark', 'Best For', 'Claude Code and long-running tasks']],
      { named: 'Claude Max (5x)', quick: ['5x Pro usage', 'Priority access'], terms: [CLAUDE_PERSONAL, CLAUDE_LIMITS, ...CLAUDE_TERMS], included: CLAUDE_MORE }),
    facts(/^(ultra|max)( \(?20x\)?)$|^ultra$/i, 'Ultra', '{time} · Up to 10x Pro usage', [PERSONAL_ROW, ['chart', 'Usage', 'Up to 10x Pro', 'every week'], ['time', '5-hour Limit', 'None', 'for verified accounts'], ['spark', 'Best For', 'Claude Code and long-running tasks']],
      { named: 'Claude Ultra', quick: ['Up to 10x Pro usage', 'Priority access'], terms: [CLAUDE_PERSONAL, CLAUDE_LIMITS, 'The 5-hour limit is removed only for **verified accounts**.', ...CLAUDE_TERMS],
        included: { ...CLAUDE_MORE, items: ['Up to 10x Pro usage every week', ...CLAUDE_MORE.items] } }),
  ] }] },
  // Team Max and Team Ultra: how they match Anthropic's Standard and Premium seats is the owner's to say, so no usage is written for them
  'claude-team': { match: /^claude team$/i, ...CLAUDE_PAGE, tabs: [{ key: 'team', label: 'Team', pill: 'Team · 2 to 100 users', plans: [
    facts(/^team( \(per seat\))?$/i, 'Team (per seat)', '{time}', [OFFICIAL_ROW, ['chart', 'Usage', 'More than Pro', 'for each seat'], TEAM_SIZE, TEAM_ADMIN], { named: 'Claude Team', ...TEAM }),
    facts(/^team max( \(?5x\)?)?$/i, 'Team Max (5x)', '{time}', [OFFICIAL_ROW, TEAM_SIZE, TEAM_ADMIN], { named: 'Claude Team Max (5x)', ...TEAM }),
    facts(/^team ultra$/i, 'Team Ultra', '{time}', [OFFICIAL_ROW, TEAM_SIZE, TEAM_ADMIN], { named: 'Claude Team Ultra', ...TEAM }),
  ] }] },
  chatgpt: { match: /^chat\s*gpt$/i, tabs: single('Individual plans', [
    facts(/^(gpt |chatgpt )?go$/i, 'GPT Go', '{time} · More than Free', [['chat', 'Text Chats', 'Unlimited', 'Abuse guardrails apply'], ['image', 'Uploads & Images', 'More than Free'], ['spark', 'Memory', 'Longer than Free'], ['screen', 'Ads', 'May include ads']],
      { named: 'ChatGPT Go', quick: ['More chats', 'More images'], terms: [GPT_LIMITS, 'OpenAI may show **ads** on the Go plan.', ADDRESS('ChatGPT')] }),
    facts(/^(gpt |chatgpt )?plus$/i, 'GPT Plus', '{time} · Advanced capabilities', [['spark', 'Models', 'Advanced', 'for complex tasks'], ['cloud', 'Storage', '20 GB', 'with expanded memory'], ['code', 'Codex', INCLUDED, 'to automate coding'], ['screen', 'Ads', 'No ads']],
      { named: 'ChatGPT Plus', quick: ['Advanced models', 'Codex', 'No Ads'], terms: [GPT_LIMITS, GPT_DOTS, ADDRESS('ChatGPT')],
        included: { title: "What's included", items: ['Advanced models for complex tasks', 'Dots, your proactive assistant', 'Higher quality image creation', 'Agentic actions across apps and files', 'Codex to automate coding',
          'Expanded memory and 20 GB of storage', 'Larger projects to organize your work', 'Tools for personal finance and data analysis', 'No ads'] } }),
    // Pro is sold at OpenAI's three levels. 100, 200 and 500 are level names (US dollars a month at OpenAI), never an Orbix price: no $ sign here.
    gptPro(100, ['chart', 'Usage', 'More than Plus', 'every week'], ['cloud', 'Storage', '100 GB', 'with maximum memory'], ['100 GB'],
      ['Dots that can take on more', 'More weekly usage than Plus', 'Maximum memory and 100 GB of storage']),
    gptPro(200, ['chart', 'Usage', 'More than Pro 100', 'every week'], MAX_MEMORY, ['More usage'],
      ['More weekly usage than Pro 100', 'Dots that can take on more', 'Maximum memory']),
    gptPro(500, ['chart', 'Usage', '25x Plus', "OpenAI's highest"], ['time', 'Speed', 'Ultrafast', 'in Codex and ChatGPT Work'], ['25x Plus usage', 'Ultrafast'],
      ['25x the usage of Plus', 'Ultrafast speed in Codex and ChatGPT Work', 'Computer use in Codex and ChatGPT Work', 'Dots that can take on more', 'Maximum memory']),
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
            'This plan **does not include TV** support.', NETFLIX_VAT] },
        { title: 'Single Screen', type: /^single screen$/i, note: '{time} · Private Profile', badge: 'Most Popular', strip: SHARED.strip,
          specs: [...SHARED.specs, ['Supported devices', 'Mobile, tablet, computer/laptop', 'No TV'], ...SHARED.limits()],
          quick: SHARED.quick, sheet: SHARED.sheet('Mobile, tablet, computer/laptop', 'No TV'),
          terms: ['Single Screen allows ' + ONE_PROFILE,
            'At a time, a maximum of **2 devices** can be logged in (e.g., 1 phone and 1 laptop).',
            'Single Screen **does not include TV** support.', NETFLIX_VAT] },
        { title: 'TV Plan', type: /^tv( plan)?$/i, note: '{time} · Smart TV + Mobile', strip: SHARED.strip,
          specs: [...SHARED.specs, ['Supported devices', 'Smart TV, computer, mobile, tablet'], ...SHARED.limits()],
          quick: SHARED.quick, sheet: SHARED.sheet('Smart TV, computer, mobile, tablet'),
          terms: ['Allows ' + ONE_PROFILE, 'At a time, a maximum of **2 devices** can be logged in (includes TV).', NETFLIX_VAT] },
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
export const productOrder = [/^claude$/i, /^claude team$/i, /^chat\s*gpt$/i, /^netflix$/i, /^(amazon )?prime video$/i, /^youtube premium$/i, /^spotify/i];
const orderOf = p => { const i = productOrder.findIndex(re => re.test(String(p.name || '').trim())); return i < 0 ? productOrder.length : i; };
export const sortProducts = list => list.map((p, i) => [orderOf(p), i, p]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);

const pageOf = name => Object.entries(productsConfig).find(([, c]) => c.match.test(String(name || '').trim()));
/** '/products/netflix' for a product that has a page, else '' */
export const productPath = name => { const f = pageOf(name); return f ? '/products/' + f[0] : ''; };

/** Every tab of a page with the product it sells (p), also when the page is shared by several products */
export function pageTabs(slug, catalog) {
  return (productsConfig[slug].page || [slug]).flatMap(s => {
    const cfg = productsConfig[s], p = catalog.find(x => cfg.match.test(String(x.name || '').trim()));
    return p ? productTabs(cfg, p.plans.length ? p : { ...p, plans: ANY_PLAN }).map(t => ({ ...t, slug: s, p })) : [];   // nothing saved yet: one "on request" plan
  });
}
/** What a plan includes: { title, items } or null */
export const includedIn = (def, saved) => def && def.included || (saved && saved.features && saved.features.length ? { title: "What's included", items: saved.features } : null);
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
/** The rows of the product's card: [{ i, on: [plan indexes], title, count }]. i = the plan the row picks. Plans with the same cardRow (on
 *  the plan or its tab) become one row (title, count) on the cheapest; the exact plan is picked in the Plan Details pop-up. */
export function cardRows(p, plans) {
  const f = pageOf(p.name), rows = [], groups = new Map();
  const price = i => plans[i].isCustomPrice || !(Number(plans[i].price) > 0) ? Infinity : Number(plans[i].price);
  plans.forEach((x, i) => {
    const info = f && planInfo(p, x), name = info && (info.def.cardRow || info.tab.cardRow);
    const row = name && groups.get(name);
    if (row) { row.on.push(i); row.count++; row.title = name; if (price(i) < price(row.i)) row.i = i; return; }
    const one = { i, on: [i], count: 1 }; rows.push(one); if (name) groups.set(name, one);
  });
  return rows;
}
/** "Shared Screens · TV Plan" for a saved plan at checkout; '' when the product has no page or the plan isn't on it */
export function planOnPage(p, saved) {
  const x = planInfo(p, saved); return x ? (x.tab.label && !x.def.title.startsWith(x.tab.label) ? x.tab.label + ' · ' : '') + x.def.title : '';
}
/** A plan's badge: the one written here, else the one saved in admin. "Popular" always reads "Most Popular". */
export const badgeOf = (def, saved) => { const b = def && def.badge || saved && saved.badge || ''; return /popular/i.test(b) ? 'Most Popular' : b; };
/** Index of the plan a product opens on: the first one with a badge, else the first plan. A badged plan without a fixed price is skipped. */
export const firstPlan = p => Math.max(0, p.plans.findIndex(x => Number(x.price) > 0 && !x.isCustomPrice && badgeOf((planInfo(p, x) || {}).def, x)));
/** "+ 15% VAT" beside a plan's price, wording only (no total or invoice uses it); '' for most plans */
export const vatNote = (p, saved) => { const f = p && planInfo(p, saved); return f && f.def.vat ? `+ ${f.def.vat}% VAT` : ''; };
/** { tab, def }: what this file says about a saved plan, or null */
export function planInfo(p, saved) {
  const f = pageOf(p.name), type = String(saved && saved.type || '').trim();
  if (f) for (const tab of f[1].tabs) for (const def of tab.plans) if (def.type.test(type)) return { tab, def };
  return null;
}
