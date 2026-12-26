/* Product page (/products/<slug>): banner, tabs, plans, sticky Plan Details and terms. One template for every product:
 * words, specs and terms come from products-config.js, prices from the catalog, button colours from product-brands.js.
 * Styles: "Product page" in legacy/Index.html (.pdp-*), plan rows and buttons shared with the cards (.pc-*). */
import { memo, useEffect, useId, useState } from 'react';
import { productBrand } from './product-brands.js';
import { ProductPlanRow, SubscriptionAction, SubscriptionSummary } from './product-card.jsx';
import { productTabs, productsConfig } from './products-config.js';
import { askHref, durText, ProductLogo, Seg, WaIcon } from './shared.jsx';

const NO_PRICE = { months: 1, isCustomPrice: true };   // a plan with no saved price yet
/** "**bold**" in the terms */
const Rich = ({ text }) => text.split('**').map((x, i) => i % 2 ? <b key={i}>{x}</b> : x);

/** Flowing ribbon, drawn once as vectors. ribbon = [light, main, shade] */
const Ribbon = memo(function Ribbon({ ribbon: [light, main, shade] }) {
  const id = useId();
  const grad = (n, stops, dir = {}) => <linearGradient id={id + n} x1="0" y1="0" x2="1" y2="1" {...dir}>
    {stops.map(([o, c]) => <stop key={o} offset={o} stopColor={c} />)}</linearGradient>;
  const fill = n => `url(#${id}${n})`;
  return (
    <svg className="pdp-ribbon" viewBox="0 0 380 150" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <defs>
        {grad('a', [[0, shade], [.35, main], [.62, light], [1, main]])}
        {grad('b', [[0, shade], [.5, main], [1, shade]], { x1: 1, x2: 0 })}
        {grad('c', [[0, main], [.45, light], [.7, main], [1, shade]], { y2: .3 })}
      </defs>
      {/* back turn, loop, front sweep */}
      <path fill={fill('b')} d="M196 -10C176 24 196 52 236 66C276 80 318 78 336 104C318 112 262 104 222 86C172 64 150 28 164 -10Z" />
      <path fill={fill('a')} d="M390 6C352 2 300 20 270 48C246 70 244 92 262 104C252 82 268 66 296 52C330 34 366 32 390 38Z" />
      <path fill={fill('c')} d="M262 104C282 124 336 116 390 82L390 122C340 152 276 152 250 128C236 114 240 98 250 88C248 94 254 98 262 104Z" />
      <path fill="none" stroke={light} strokeOpacity=".55" strokeWidth="1" d="M390 6C352 2 300 20 270 48C246 70 244 92 262 104C282 124 336 116 390 82" />
    </svg>);
});

const Banner = ({ p, cfg, title, pill }) => (
  <header className="pdp-banner" style={{ '--pdp-glow': cfg.banner.glow }}>
    <Ribbon ribbon={cfg.banner.ribbon} />
    <span className="pdp-tile" aria-hidden="true"><ProductLogo name={p.name} image={p.image} /></span>
    <div className="pdp-id">
      <div className="pdp-title"><h1>{title}</h1><span className="pdp-pill" key={pill}>{pill}</span></div>
      <p>{cfg.subtitle}</p>
    </div>
  </header>);

/** Everything that changes with the plan sits in keyed blocks, so a new plan fades in (150ms, opacity and transform only) */
const PlanDetails = ({ plan, about, cid, onOrder }) => {
  const saved = plan.saved || NO_PRICE;
  return (
    <aside className="pdp-card pdp-sum" aria-label="Plan Details">
      <div className="pdp-strip"><b key={plan.strip} className="pdp-swap">{plan.strip}</b></div>
      <div className="pdp-in">
        <h2>Plan Details</h2>
        <dl key={plan.id} className="pdp-swap">
          {plan.specs.map(([k, v, more]) => <div key={k}><dt>{k}</dt><dd>{v}{more && <small>{more}</small>}</dd></div>)}
        </dl>
        <SubscriptionSummary plan={saved} />
        <SubscriptionAction plan={saved} about={about} cid={cid} onOrder={onOrder} />
        <a className="pdp-wa" target="_blank" rel="noopener noreferrer" href={askHref(about, cid)} aria-label={`Chat with our team about ${about} on WhatsApp`}>
          <WaIcon size={17} />Chat with our team</a>
      </div>
    </aside>);
};

/** first = name of the plan chosen on the product's card, so the page opens on it */
export function ProductPage({ slug, p, loading, first, cid, onBack, onOrder }) {
  const cfg = productsConfig[slug], uid = useId(), group = useId();
  const title = p ? productBrand(p.name).title : '';
  const tabs = p ? productTabs(cfg, p) : [];
  const [tabKey, setTab] = useState(() => {
    const saved = p && p.plans.find(x => x.name === first);
    const t = saved && (tabs.find(x => x.plans.some(y => y.id === first)) || tabs.find(x => x.partOf && x.partOf.test(saved.type || '')));
    return t ? t.key : '';
  });
  const [picks, setPicks] = useState(() => ({ [tabKey]: first }));   // tab → chosen plan, so each tab remembers its own
  useEffect(() => {
    if (!title) return;
    const old = document.title; document.title = `${title} plans & prices in BDT · Orbix`;
    return () => { document.title = old; };
  }, [title]);

  const back = <a className="pdp-back" href="/#products" onClick={onBack}><span aria-hidden="true">←</span> Back to all products</a>;
  if (!tabs.length) return <main className="shell page pdp">{back}
    {loading ? <div className="ph-card" /> : <div className="empty">This product isn't available right now. Message us on WhatsApp and we'll help.</div>}</main>;

  const tab = tabs.find(x => x.key === tabKey) || tabs[0];
  const plan = tab.plans.find(x => x.id === picks[tab.key]) || tab.plans.find(x => x.badge) || tab.plans[0];
  const about = `${title} ${tab.about} (${plan.title})`;
  return (
    <main className="shell page pdp viewfade" style={productBrand(p.name).vars}>
      {back}
      <div className="pdp-grid">
        <div className="pdp-main">
          <Banner p={p} cfg={cfg} title={title} pill={tab.pill} />
          {tabs.length > 1 && <Seg className="pdp-tabs" tabs={uid} aria-label="Account type" value={tab.key} onValueChange={setTab}
            items={tabs.map(t => ({ value: t.key, label: <span>{t.label}{t.labelMore && <i> {t.labelMore}</i>}</span> }))} />}
          <section className="pdp-card pdp-in" {...(tabs.length > 1 ? { id: uid + '-panel', role: 'tabpanel', 'aria-labelledby': uid + '-tab-' + tab.key } : {})}>
            <h2>Choose your subscription</h2>
            <div key={tab.key} className="pc-plans pdp-swap" role="radiogroup" aria-label={`Choose your ${title} subscription`}>
              {tab.plans.map(x => <ProductPlanRow key={x.id} plan={x.saved || NO_PRICE} title={x.title} badge={x.badge} group={group + tab.key} on={x === plan}
                note={x.note.replace('{time}', durText((x.saved || NO_PRICE).months))} onPick={() => setPicks(s => ({ ...s, [tab.key]: x.id }))} />)}
            </div>
          </section>
        </div>
        <PlanDetails plan={plan} about={about} cid={cid} onOrder={() => onOrder(p, plan.saved)} />
        <section className="pdp-card pdp-in pdp-terms">
          <h2>Terms and Conditions</h2>
          <ol key={plan.terms === tab.plans[0].terms ? tab.key : plan.id} className="pdp-swap">{plan.terms.map((x, i) => <li key={i}><Rich text={x} /></li>)}</ol>
        </section>
      </div>
    </main>);
}
