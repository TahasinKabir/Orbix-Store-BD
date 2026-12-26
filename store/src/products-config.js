/* productsConfig: everything the product pages (/products/<slug>, product-page.jsx) and the Plan Details pop-up (plan-sheet.jsx)
 * show, except prices.
 *
 * Prices are NOT written here. Each plan finds its saved plan in the catalog (Admin → Products) by `type`, and the page shows and
 * orders that one, so a price changed in admin is right on the card, on this page and at checkout. A new price needs no code.
 *
 * To give another product a page, add an entry: its card then links to /products/<slug> by itself.
 *   slug = the key      match     the saved product name          subtitle   line under the name in the banner
 *   banner  glow = tint behind the ribbon, ribbon = [light, main, shade] of the ribbon. Button and tick colours: product-brands.js
 *   tabs    label     on the switcher        pill   next to the name in the banner       about   how a WhatsApp message names it
 *     plans   type      which saved plan (its plan type in Admin → Products)
 *             title     name shown             note   small line; {time} = the saved plan's length
 *             strip     header of Plan Details badge  e.g. 'Most Popular'
 *             specs     [label, value, small line under it (optional)]
 *             terms     numbered list; **bold**
 *             quick     the pop-up's small badges      sheet   its spec grid: [icon (plan-sheet.jsx), label, value, small line]
 *     cardRow name of the one row that stands for this tab's plans on the store's product card ("Starts from" the cheapest);
 *             without it the card lists each plan
 *     partOf  a saved plan that stands for the whole tab: a plan of this tab that isn't saved on its own yet shows "On request"
 *             (without it, or once it is gone, plans that aren't saved are left out) */

const SHARED = {   // the same USA Premium account behind both shared plans
  strip: 'Premium 4K + HDR · USA Account',
  specs: [
    ['Account Region', 'USA Account', 'Official $26.99/mo Plan'],
    ['Ads', 'No ads', 'Ad-free streaming'],
    ['Video & Sound Quality', 'Best', '4K Ultra HD + HDR'],
    ['Spatial Audio', 'Included'],
  ],
  limits: [
    ['Devices logged in', 'Max 2 devices', '1 screen streaming at a time'],
    ['Profile', '1 dedicated profile'],
  ],
  quick: ['4K Ultra HD', 'No Ads', 'Spatial Audio'],
  sheet: (devices, more) => [
    ['screen', 'Resolution', '4K Ultra HD + HDR'],
    ['sound', 'Spatial Audio', 'Included'],
    ['person', 'Profile', '1 dedicated profile'],
    ['devices', 'Supported Devices', devices, more],
    ['limit', 'Device Limit', 'Max 2 devices logged in', '1 screen streaming at a time'],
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

export const productsConfig = {
  netflix: {
    match: /^netflix$/i,
    subtitle: 'Entertainment without limits · Movies · Series · Originals',
    banner: { glow: '#7A0A12', ribbon: ['#FF4A52', '#D40C17', '#5E0309'] },
    tabs: [
      { key: 'shared', label: 'Shared Screens', pill: 'USA Account · Premium 4K + HDR', about: 'Shared Screens', plans: [
        { title: 'Single Screen', type: /^single screen$/i, note: '{time} · Private Profile', badge: 'Most Popular', strip: SHARED.strip,
          specs: [...SHARED.specs, ['Supported devices', 'Mobile, tablet, computer/laptop', 'No TV'], ...SHARED.limits],
          quick: SHARED.quick, sheet: SHARED.sheet('Mobile, tablet, computer/laptop', 'No TV'),
          terms: ['Single Screen allows ' + ONE_PROFILE,
            'At a time, a maximum of **2 devices** can be logged in (e.g., 1 phone and 1 laptop).',
            'Single Screen **does not include TV** support.'] },
        { title: 'TV Plan', type: /^tv( plan)?$/i, note: '{time} · Smart TV + Mobile', strip: SHARED.strip,
          specs: [...SHARED.specs, ['Supported devices', 'Smart TV, computer, mobile, tablet'], ...SHARED.limits],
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
  return cfg.tabs.map(t => {
    const ask = !!t.partOf && p.plans.some(x => t.partOf.test(typeOf(x)));
    const plans = t.plans.flatMap(d => {
      const own = p.plans.filter(x => d.type.test(typeOf(x)));
      return own.length ? own.map(saved => ({ ...d, saved, id: saved.name })) : ask ? [{ ...d, saved: null, id: d.title }] : [];
    });
    return { ...t, plans };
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
  const x = planInfo(p, saved); return x ? x.tab.label + ' · ' + x.def.title : '';
}
/** { tab, def }: what this file says about a saved plan, or null */
export function planInfo(p, saved) {
  const f = pageOf(p.name), type = String(saved && saved.type || '').trim();
  if (f) for (const tab of f[1].tabs) for (const def of tab.plans) if (def.type.test(type)) return { tab, def };
  return null;
}
