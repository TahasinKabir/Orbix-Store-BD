/* Product card on the store (#products): cinematic brand cover, plan rows, total, main button, WhatsApp link.
 * One card for every product. Colours and words come from product-brands.js, plans and prices from the catalog.
 * Styles: "Product cards" in legacy/Index.html. */
/* global money, brandMark */
import { memo, useId, useState } from 'react';
import { productBrand } from './product-brands.js';
import { ANY_PLAN, badgeOf, cardRows, planInfo, vatNote } from './products-config.js';
import { orderSum } from './plan-options.jsx';
import { askHref, customPriced, durText, minSeats, planAbout, planType, ProductLogo, WaIcon } from './shared.jsx';

const SHOW_PLANS = 4;    // a product with more plans than this first shows FIRST_PLANS and a "more plans" button, so rows of cards stay even
const FIRST_PLANS = 3;
export const ON_REQUEST = 'On request';

const ProductCover = memo(function ProductCover({ p, brand, onDetail }) {
  return (
    <div className="pc-cover" onClick={() => onDetail(p)}>
      {brand.showDecorativeLogo !== false && (brandMark(p.name) || p.image) && <span className="pc-mark" aria-hidden="true">
        {brand.cover ? <><img className="dark" src={brand.cover} alt="" loading="lazy" /><img className="light" src={brand.coverLight} alt="" loading="lazy" /></> : <ProductLogo name={p.name} image={p.image} />}</span>}
      <span className={'pc-tile' + (brand.whiteTileLogo ? ' white' : '')} aria-hidden="true"><ProductLogo name={p.name} image={p.image} /></span>
      <h3 className="pc-name">{brand.title}</h3>
      <p className="pc-tag">{brand.match ? brand.tagline : p.description || brand.tagline}</p>
      <p className="pc-cat">{brand.category || p.category}</p>
    </div>);
});

/** One plan (cards and product pages). title, note and badge replace the saved plan's own words;
 *  from = the row stands for several plans and shows the lowest price;
 *  onOpen = a tap (also on the chosen plan), Enter or Space opens its details. Arrow keys only move the choice.
 *  A native radio covers the whole row, so tapping anywhere, arrow keys and screen readers all work the browser's own way. */
export function ProductPlanRow({ plan, title, note, badge, vat, from, group, on, onPick, onOpen }) {
  const seats = minSeats(plan);
  return (
    <label className="pc-plan">
      <input type="radio" name={group} checked={on} onChange={onPick}
        {...(onOpen ? { onClick: e => { if (e.detail > 0) onOpen(); }, onKeyDown: e => { if (e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); if (!on) onPick(); onOpen(); }, 'aria-haspopup': 'dialog' } : {})} />
      <span className="pc-plan-l"><b>{badge ? <span className="pdp-named">{title || planType(plan)}</span> : title || planType(plan)}{badge && <em className="pdp-badge">{badge}</em>}</b>
        <small>{note || plan.note || durText(plan.months)}{plan.perSeat ? ` · min. ${seats} seat${seats === 1 ? '' : 's'}` : ''}</small></span>
      <span className="pc-plan-p">{from && !customPriced(plan) ? <small className="pc-from">Starts from </small> : null}{customPriced(plan) ? ON_REQUEST : money(plan.price)}{plan.perSeat && !customPriced(plan) ? <small>/seat</small> : null}{vat && <small className="pc-vat">{vat}</small>}</span>
      <svg className="pc-dot" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
        <circle className="off" cx="8" cy="8" r="7" /><g className="on"><circle cx="8" cy="8" r="6.4" /><path d="m5.3 8.2 1.9 1.8 3.5-3.8" /></g></svg>
    </label>);
}

/** A plan's name, small line and badge as written in products-config.js: the same on the card and on the product's page */
export const planWords = (def, plan) => ({ title: def.title, badge: badgeOf(def, plan), note: def.note.replace('{time}', durText(plan.months)) });
/** How a WhatsApp message names a plan of a tab: "Netflix Shared Screens (TV Plan)", "Prime Video (3 months)" */
export const tabAbout = (p, tab, def, plan) => tab.about ? `${productBrand(p.name).title} ${tab.about} (${def.title})` : planAbout(p, p.plans.length ? plan : null);
/** The words of a card row; a plan that isn't in products-config.js keeps its saved ones */
const rowWords = (p, plan, r) => {
  if (r.count > 1) return { title: r.title, from: true, note: `${durText(plan.months)} · ${r.count} plans` };
  const info = planInfo(p, plan); return info ? planWords(info.def, plan) : { badge: badgeOf(null, plan) };
};
function SubscriptionPlanSelector({ p, title, plans, rows, k, onPick, onOpen }) {
  const id = useId(), [all, setAll] = useState(false);
  const long = rows.length > SHOW_PLANS;
  const shown = (r, n) => all || !long || n < FIRST_PLANS || r.on.includes(k);   // the chosen plan is never hidden
  const more = rows.filter((r, n) => !shown(r, n)).length;
  return (<>
    <div className="pc-head"><h4 id={id}>Choose your subscription</h4>
      <button type="button" className="pc-details" onClick={onOpen} aria-label={'Details of ' + title} aria-haspopup="dialog">Details</button></div>
    <div className="pc-plans" role="radiogroup" aria-label={'Choose your ' + title + ' subscription'}>
      {rows.map((r, n) => shown(r, n) && <ProductPlanRow key={r.on[0]} plan={plans[r.i]} group={id} on={r.on.includes(k)} onPick={() => onPick(r.i)} onOpen={onOpen} vat={vatNote(p, plans[r.i])} {...rowWords(p, plans[r.i], r)} />)}
    </div>
    {long && (all || more > 0) && <button type="button" className="pc-more" aria-expanded={all} onClick={() => setAll(!all)}>
      {all ? 'Show fewer plans' : `Show ${more} more plan${more === 1 ? '' : 's'}`}</button>}
  </>);
}

export const SubscriptionSummary = ({ p, plan, o, from }) => {
  const { seats, addons, total } = orderSum(p, plan, o), ask = customPriced(plan), vat = vatNote(p, plan);
  return (
    <div className="pc-sum"><span>{from && !ask ? 'Starts from' : 'Subscription total'}{seats > 1 && !ask ? <small>{seats} {plan.perSeat ? 'seats' : 'accounts'}</small> : null}{addons.map(x => <small key={x.key}>+ {x.name}</small>)}</span>
      <b className={ask ? 'pc-req' : ''} aria-live="polite">{ask ? ON_REQUEST : money(total)}{vat && <small className="pc-vat">{vat}</small>}</b></div>);
};

const Check = () => <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m3 8.4 3.2 3.1L13 4.8" /></svg>;
const Arrow = () => <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4" /></svg>;
/** Fixed price: opens the order form with this plan. No fixed price: asks on WhatsApp about this plan. */
export const SubscriptionAction = ({ plan, about, cid, onOrder }) => customPriced(plan)
  ? <a className="pc-btn" target="_blank" rel="noopener noreferrer" href={askHref(about, cid)} aria-label={`Request pricing for ${about} on WhatsApp`}><span>Request pricing</span><Arrow /></a>
  : <button type="button" className="pc-btn" onClick={onOrder} aria-label={`Subscribe now: ${about}`}><span>Subscribe now</span><Arrow /></button>;

/** Main button of a row that stands for several plans: the exact one is picked in the pop-up */
const ChoosePlan = ({ about, onOpen }) => <button type="button" className="pc-btn" onClick={onOpen} aria-haspopup="dialog" aria-label={`Choose your ${about} plan`}>
  <span>Choose your plan</span><Arrow /></button>;
const ProductSupportLink = ({ about, cid }) => <a className="pc-help" target="_blank" rel="noopener noreferrer" href={askHref(about, cid)}
  aria-label={`Chat with our team about ${about} on WhatsApp`}><WaIcon size={15} />Chat with our team</a>;

/** onDetail = the cover (product page or window), onOpen = the Plan Details pop-up, away = it is open over this card,
 *  o = seats and extras chosen for this product (plan-options.jsx).
 *  k = index of the chosen plan (kept by the page, so the details window and the card always agree) */
export const ProductCard = memo(function ProductCard({ p, k, onPick, onOrder, onDetail, onOpen, away, cid, o }) {
  const brand = productBrand(p.name), plans = p.plans.length ? p.plans : ANY_PLAN, rows = cardRows(p, plans);
  const row = rows.find(r => r.on.includes(k)) || rows[0], several = row.count > 1, plan = plans[row.i];   // several: the exact plan is picked in the pop-up
  const info = planInfo(p, plan), feats = info && info.def.included && info.def.included.card;   // short feature list, only where products-config.js has one
  const about = several ? `${brand.title} ${row.title.replace(/^GPT /, '')}` : planAbout(p, p.plans.length ? plan : null);
  return (
    <article className="pcard" style={brand.vars} data-reveal="" data-stagger="" data-away={away || undefined}>
      <ProductCover p={p} brand={brand} onDetail={onDetail} />
      <div className="pc-body">
        <SubscriptionPlanSelector p={p} title={brand.title} plans={plans} rows={rows} k={k} onPick={i => onPick(p.productId, i)} onOpen={() => onOpen(p.productId)} />
        {feats && <ul className="pc-feats" aria-label={'Included in ' + brand.title}>{feats.map(f => <li key={f}><Check />{f}</li>)}</ul>}
        <div className="pc-foot">
          <SubscriptionSummary p={p} plan={plan} o={o} from={several} />
          {several ? <ChoosePlan about={about} onOpen={() => onOpen(p.productId)} />
            : <SubscriptionAction plan={plan} about={about} cid={cid} onOrder={() => onOrder(p, plan)} />}
          <ProductSupportLink about={about} cid={cid} />
        </div>
      </div>
    </article>);
});
