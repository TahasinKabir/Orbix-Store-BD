/* Small helpers used by the store page (main.jsx), the product cards (product-card.jsx) and product pages (product-page.jsx): plan wording, "Ask" on
 * WhatsApp links, product logos and line icons. Globals (CFG, money, waUrl, WA_SVG, productLogo) come from legacy/Shared.html. */
/* global CFG, money, waUrl, WA_SVG, productLogo */
import { memo, useMemo } from 'react';
import { productTitle } from './product-brands.js';

/** The plan's saved type. Claude's "Ultra (20x)" is only its saved name (older orders use it): Anthropic calls the plan Ultra. */
export const planType = pl => pl && pl.type ? pl.type.replace(/^Ultra \(20x\)/i, 'Ultra') : /shared|people|family/i.test(pl && pl.name || '') ? 'Shared' : 'Personal';
export const durText = m => { m = Number(m) || 1; return m % 12 === 0 ? (m / 12 === 1 ? '1 year' : m / 12 + ' years') : m + (m === 1 ? ' month' : ' months'); };
export const customPriced = pl => !pl || !!pl.isCustomPrice || !(Number(pl.price) > 0);   // a plan with no fixed price is ordered by asking
export const minSeats = pl => pl && pl.perSeat ? Math.max(1, Number(pl.minQuantity) || 1) : 1;
/** "Netflix Full Account", "Claude Team Ultra" (a plan type that repeats the product's last word drops it), and
 *  "Prime Video (3 months)" when the same plan is sold for several lengths */
export const planAbout = (p, pl) => {
  const n = productTitle(p.name); if (!pl) return n;
  const t = planType(pl).replace(/^GPT /i, n === 'ChatGPT' ? '' : '$&'), last = n.split(' ').pop();
  const lengths = (p.plans || []).filter(x => planType(x) === planType(pl)).length > 1 ? ` (${durText(pl.months)})` : '';
  if (t.toLowerCase() === n.toLowerCase()) return n + lengths;
  return n + ' ' + (t.toLowerCase().startsWith(last.toLowerCase() + ' ') ? t.slice(last.length + 1) : t) + lengths;
};

/* "Ask" on WhatsApp: one helper for the floating button, product cards and custom-priced plans. */
const ASK_BRAND = 'Orbix Store';
export const wa = text => waUrl(CFG.whatsapp, text);
const askText = (about, cid) => `Hi ${ASK_BRAND}, I have a question about ${about || 'your plans'}.${cid ? ` (CID: ${cid})` : ''}`;
export const askHref = (about, cid) => wa(askText(about, cid));
export const WaIcon = ({ size = 18 }) => <span className="wa-i" style={{ width: size, height: size }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: WA_SVG }} />;

/** Raw HTML from the shared helpers (brand logos, badges, contact icons) */
export const Html = ({ html, className, as: Tag = 'span' }) => <Tag className={className} dangerouslySetInnerHTML={{ __html: html }} />;
/** The product's logo everywhere on the store (productLogo in Shared.html, the same one the admin and invoices use).
 * size = px tile (28 in lists); without it the page's CSS sizes the tile. Memoized: each draw makes new gradient ids. */
export const ProductLogo = memo(function ProductLogo({ name, image, size }) {
  return <Html as="span" className="iconwrap" html={useMemo(() => productLogo({ name, image }, size), [name, image, size])} />;
});

/* 1.5px Lucide-style line icons */
export const Ico = ({ d, size = 24, sw = 1.5 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d.map((x, i) => typeof x === 'string' ? <path key={i} d={x} /> : x)}
  </svg>);

/** Segmented control. The pill slides with translateX; arrow keys, Home and End move the choice.
 *  tabs = id prefix when it switches panels (role tablist), else it is a radio group. */
export const Seg = memo(function Seg({ items, value, onValueChange, className = '', tabs, ...props }) {
  const at = Math.max(0, items.findIndex(x => x.value === value));
  const onKey = e => {
    const to = { ArrowRight: at + 1, ArrowDown: at + 1, ArrowLeft: at - 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[e.key];
    if (to == null) return;
    e.preventDefault();
    const k = (to + items.length) % items.length;
    onValueChange(items[k].value); e.currentTarget.querySelectorAll('button')[k].focus();
  };
  return <div className={'pseg ' + className} role={tabs ? 'tablist' : 'radiogroup'} onKeyDown={onKey} style={{ '--seg-n': items.length, '--seg-i': at }} {...props}>
    <span className="pseg-pill" aria-hidden="true" />
    {items.map((x, i) => <button key={x.value} type="button" role={tabs ? 'tab' : 'radio'} tabIndex={i === at ? 0 : -1}
      {...(tabs ? { id: tabs + '-tab-' + x.value, 'aria-controls': tabs + '-panel', 'aria-selected': i === at } : { 'aria-checked': i === at })}
      onClick={() => onValueChange(x.value)}>{x.label}</button>)}
  </div>;
});

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Puts a class on <html> while at least one window needs it: om-lock stops the page scrolling, om-dim darkens the strip kept
 *  for the scrollbar, which a dialog cannot cover. */
const holds = {};
export const holdClass = c => { holds[c] = (holds[c] || 0) + 1; document.documentElement.classList.add(c);
  return () => { if (!--holds[c]) document.documentElement.classList.remove(c); }; };

/** "**bold**" in the terms */
export const Rich = ({ text }) => text.split('**').map((x, i) => i % 2 ? <b key={i}>{x}</b> : x);
