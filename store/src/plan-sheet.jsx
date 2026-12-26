/* Plan Details pop-up of the product cards: a bottom sheet on phones and touch screens (drag it down to close), a centred window
 * on desktop. Words and specs come from products-config.js; a product that isn't there shows only what its saved plan holds.
 * Motion is transform + opacity only, run by the browser's compositor (Web Animations). Styles: "Plan Details pop-up" in
 * legacy/Index.html (.ps-*). */
/* global money */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { productBrand } from './product-brands.js';
import { ON_REQUEST, SubscriptionAction, SubscriptionSummary, tabAbout } from './product-card.jsx';
import { PlanOptions } from './plan-options.jsx';
import { ANY_PLAN, badgeOf, includedIn, firstPlan, cardRows, planInfo, vatNote } from './products-config.js';
import { customPriced, durText, holdClass, minSeats, planAbout, planType, ProductLogo, reducedMotion, Rich, Seg } from './shared.jsx';

/* ------------------------------ motion ------------------------------ */
const SHEET_MQ = '(max-width: 640px), (hover: none) and (pointer: coarse)';   // same query as the CSS
const isSheet = () => matchMedia(SHEET_MQ).matches;
const SPRING = { stiffness: 380, damping: 36, mass: .9 };
const STEP = 1000 / 120;
/** Spring from `from` to `to` with a starting speed (px/ms), as one position per 120Hz frame. stopAt ends it once it gets there. */
function springPath(from, to, speed, stopAt) {
  const path = [from], h = STEP / 4000; let x = from - to, v = speed * 1000;
  for (let n = 0; n < 144; n++) {
    for (let i = 0; i < 4; i++) { v += (-SPRING.stiffness * x - SPRING.damping * v) / SPRING.mass * h; x += v * h; }
    if (stopAt && x >= -1) break;
    if (Math.abs(x) < .3 && Math.abs(v) < 12) break;
    path.push(x + to);
  }
  path.push(to);
  return path;
}
const at = y => `translate3d(0,${y}px,0)`;
const yOf = el => new DOMMatrixReadOnly(getComputedStyle(el).transform).m42;
/** Pulling up past the top gives less and less */
const rubber = (d, h) => d >= 0 ? d : -(1 - 1 / (-d * .55 / h + 1)) * h * .35;

/** Opens, closes and drags the card. Returns { leave(done), stop() }. onClose = the person swiped it away. */
function sheetMotion(card, scrim, onClose) {
  let anims = [], y = 0, speed = 0, drag = null, leaving = false;
  const put = v => { y = v; card.style.transform = v ? at(v) : ''; scrim.style.opacity = v > 0 ? String(Math.max(0, 1 - v / card.offsetHeight)) : ''; };
  const halt = () => { anims.forEach(a => a.cancel()); anims = []; };
  /** Runs keyframes on the card and the backdrop together, then done() */
  const play = (frames, opt, dim, done) => {
    halt();
    const a = card.animate(frames, { fill: 'forwards', ...opt });
    anims = [a, scrim.animate({ opacity: dim }, { fill: 'forwards', easing: 'ease-out', duration: opt.duration })];
    a.onfinish = done;
  };
  const glide = (to, v, done) => {
    const path = springPath(y, to, v, to > 0), dim = Number(getComputedStyle(scrim).opacity);
    play({ transform: path.map(at) }, { duration: (path.length - 1) * STEP, easing: 'linear' }, [dim, to > 0 ? 0 : 1], done);
  };
  const rest = () => { halt(); put(0); };

  if (!reducedMotion()) {
    if (isSheet()) { y = card.offsetHeight; scrim.style.opacity = '0'; glide(0, 0, rest); }
    else play([{ opacity: 0, transform: 'translateY(12px) scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.32,.72,0,1)' }, [0, 1], rest);
  }

  /* Drag. A finger on the list scrolls it, unless it is at its top and pulls down; anywhere else on the sheet it always drags. */
  const begin = (px, body, moving) => { drag = { px, body, base: 0, on: false, log: [] }; if (moving) take(px); };
  const take = px => { const now = yOf(card); halt(); put(now); drag.on = true; drag.px = px; drag.base = now; };
  const move = (px, time) => {
    put(rubber(drag.base + px - drag.px, card.offsetHeight));
    drag.log.push([time, y]); if (drag.log.length > 12) drag.log.shift();
  };
  const end = time => {
    const d = drag; drag = null; if (!d || !d.on || leaving) return;
    const log = d.log.filter(x => time - x[0] < 90), a = log[0], b = log[log.length - 1];
    const v = a && b[0] > a[0] ? (b[1] - a[1]) / (b[0] - a[0]) : 0;
    if (y > 0 && (v > .5 || (y > card.offsetHeight * .25 && v > -.2))) { speed = v; onClose(); }
    else if (reducedMotion()) rest(); else glide(0, v, rest);
  };
  const running = () => anims.length > 0;
  const onStart = e => {
    if (leaving || !isSheet()) return;
    if (e.touches.length > 1) { if (drag) end(e.timeStamp); return; }
    begin(e.touches[0].clientY, e.target.closest('.ps-body'), running()); drag.px0 = e.touches[0].clientX;
  };
  const onMove = e => {
    if (!drag || drag.free) return;
    const t = e.touches[0];
    if (!drag.on) {                                   // decided on the first movement: later the browser no longer lets go of a scroll
      const dy = t.clientY - drag.px, dx = t.clientX - drag.px0, b = drag.body;
      if (!dy && !dx) return;
      if (Math.abs(dx) > Math.abs(dy) || (b && b.scrollHeight > b.clientHeight + 1 && !(dy > 0 && b.scrollTop <= 0)) || !e.cancelable) { drag.free = true; return; }
      take(t.clientY);
    }
    e.preventDefault(); move(t.clientY, e.timeStamp);
  };
  const onEnd = e => end(e.timeStamp);
  card.addEventListener('touchstart', onStart, { passive: true });
  card.addEventListener('touchmove', onMove, { passive: false });
  card.addEventListener('touchend', onEnd); card.addEventListener('touchcancel', onEnd);
  /* Mouse and pen: by the handle and header */
  const onDown = e => {
    if (e.pointerType === 'touch' || e.button || leaving || !isSheet() || !e.target.closest('.ps-top') || e.target.closest('button')) return;
    begin(e.clientY, null, false); take(e.clientY); drag.mouse = true; card.setPointerCapture(e.pointerId);
  };
  const onPoint = e => { if (drag && drag.mouse) move(e.clientY, e.timeStamp); };
  const onUp = e => { if (drag && drag.mouse) end(e.timeStamp); };
  card.addEventListener('pointerdown', onDown); card.addEventListener('pointermove', onPoint);
  card.addEventListener('pointerup', onUp); card.addEventListener('pointercancel', onUp);

  return {
    leave(done) {
      leaving = true; drag = null;
      if (reducedMotion()) return done();
      if (isSheet()) { if (running()) { const now = yOf(card), dim = getComputedStyle(scrim).opacity; halt(); put(now); scrim.style.opacity = dim; } glide(card.offsetHeight, speed, done); }
      else play([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(8px) scale(.97)' }], { duration: 160, easing: 'ease-out' }, [1, 0], done);
    },
    stop() {
      halt();
      [['touchstart', onStart], ['touchmove', onMove], ['touchend', onEnd], ['touchcancel', onEnd], ['pointerdown', onDown], ['pointermove', onPoint], ['pointerup', onUp], ['pointercancel', onUp]]
        .forEach(([n, f]) => card.removeEventListener(n, f));
    },
  };
}

/* ------------------------------ content ------------------------------ */
const ICONS = {
  screen: 'M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1ZM8 21h8M12 17v4',
  sound: 'M4 10v4h3.5L12 18V6l-4.5 4H4ZM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11',
  person: 'M12 11.5a3.75 3.75 0 1 0 0-7.5 3.75 3.75 0 0 0 0 7.5ZM5 20a7 7 0 0 1 14 0',
  devices: 'M11 18H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2M7 21h4M15 11h5a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1Z',
  limit: 'M12 21s7.5-3 7.5-9.5V5.5L12 3 4.5 5.5v6C4.5 18 12 21 12 21ZM9 11.8l2.2 2.2L15 10',
  download: 'M12 4v11M7.5 10.8 12 15.3l4.5-4.5M4.5 20h15',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM3 12h18M12 3c2.4 2.6 3.6 5.6 3.6 9S14.4 18.4 12 21c-2.4-2.6-3.6-5.6-3.6-9S9.6 5.6 12 3Z',
  time: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3.2 2',
  seats: 'M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 19.5a6.5 6.5 0 0 1 13 0M15.5 4.9a3.5 3.5 0 0 1 0 6.2M18 14.2a6.5 6.5 0 0 1 3.5 5.3',
  code: 'M8.5 8 4.5 12l4 4M15.5 8l4 4-4 4M13.3 5.5l-2.6 13',
  folder: 'M3.5 7a1.5 1.5 0 0 1 1.5-1.5h4l2 2.5h8a1.5 1.5 0 0 1 1.5 1.5V17a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 17V7Z',
  spark: 'M12 3.5l2 6.5 6.5 2-6.5 2-2 6.5-2-6.5-6.5-2 6.5-2 2-6.5Z',
  chart: 'M5 20v-6M12 20V4M19 20v-10',
  apps: 'M4.5 4.5h5.5v5.5H4.5ZM14 4.5h5.5v5.5H14ZM4.5 14h5.5v5.5H4.5ZM14 14h5.5v5.5H14Z',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM15.3 15.3 20 20',
  chat: 'M5 5h14a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 16h-7l-4.5 4v-4H5a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 5 5Z',
  image: 'M5 4.5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1ZM4 16l4.5-4.5 7.5 8M13.5 16l2.5-2.5 4 4M15 9h.01',
  cloud: 'M7 18.5a4.5 4.5 0 0 1-.5-8.970 6 6 0 0 1 11.6 1.2A3.9 3.9 0 0 1 17.5 18.5H7Z',
  play: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM10 8.5v7l5.5-3.5L10 8.5Z',
  music: 'M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
  mic: 'M12 14.5a3 3 0 0 0 3-3v-5a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3ZM6 11.5a6 6 0 0 0 12 0M12 17.5V21',
  tag: 'M4 4h7.5l8.5 8.5-7.5 7.5L4 11.5V4ZM8 8h.01',
};
const Icon = ({ name }) => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[name]} /></svg>;
export const Tick = () => <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 10.5 3.2 3L15 6.5" /></svg>;

/** What the pop-up shows for a plan */
function sheetWords(p, plan, brand) {
  const info = planInfo(p, plan), seats = minSeats(plan);
  if (info) return { name: info.def.named || info.def.title, pill: info.tab.pill, badge: badgeOf(info.def, plan), quick: info.def.quick || [],
    specs: (info.def.sheet || []).map(r => r.map(v => v && v.replace('{time}', durText(plan.months)))), terms: info.def.terms || [], about: tabAbout(p, info.tab, info.def, plan) };
  const none = !p.plans.length, name = none ? brand.title : planType(plan);
  return { name, pill: none ? brand.category || p.category : name === brand.title ? durText(plan.months) : brand.title, badge: badgeOf(null, plan), quick: [], terms: [], about: planAbout(p, none ? null : plan),
    specs: none ? [] : [['time', 'Duration', durText(plan.months)],
      ...(plan.perSeat ? [['tag', 'Price per seat', customPriced(plan) ? ON_REQUEST : money(plan.price)], ['seats', 'Minimum', seats + (seats === 1 ? ' seat' : ' seats')]] : [])] };
}

/** p = the product (null = closed), k = index of the chosen plan */
export function PlanSheet({ p, k, cid, opts, onOpts, onClose, onPick, onOrder }) {
  const dlg = useRef(null), card = useRef(null), scrim = useRef(null), motion = useRef(null), last = useRef(null);
  const [shown, setShown] = useState(false);
  if (p) last.current = { p, k: k ?? firstPlan(p) };
  const open = !!p;
  if (open && !shown) setShown(true);
  const close = useRef(onClose); close.current = onClose;
  useLayoutEffect(() => {
    if (!shown) return;
    const d = dlg.current; if (!d.open) d.showModal();
    return holdClass('om-lock');
  }, [shown]);
  useLayoutEffect(() => {                             // opened again while closing: it starts over from the bottom
    if (!shown || !open) return;
    const m = motion.current = sheetMotion(card.current, scrim.current, () => close.current());
    return () => { motion.current = null; let over = false;
      const done = () => { if (over) return; over = true; m.stop(); if (!motion.current) { if (dlg.current && dlg.current.open) dlg.current.close(); setShown(false); } };
      if (card.current) m.leave(done); else m.stop(); };
  }, [shown, open]);
  useEffect(() => open ? holdClass('om-dim') : undefined, [open]);
  if (!shown || !last.current) return null;

  const x = last.current.p, brand = productBrand(x.name), plans = x.plans.length ? x.plans : ANY_PLAN;
  const kk = Math.min(last.current.k, plans.length - 1), plan = plans[kk], w = sheetWords(x, plan, brand);
  const info = planInfo(x, plan), inc = includedIn(info && info.def, plan);
  const row = cardRows(x, plans).find(r => r.on.includes(kk)), ask = customPriced(plan);
  return (
    <dialog ref={dlg} role="dialog" className="ps" style={brand.vars} data-open={open || undefined} aria-labelledby="psTitle"
      onCancel={e => { e.preventDefault(); onClose(); }} onClose={() => { if (open) onClose(); }}>
      <div ref={scrim} className="ps-scrim" onClick={onClose} />
      <div ref={card} className="ps-card">
        <div className="ps-top">
          <span className="ps-grip" aria-hidden="true" />
          <div className="ps-head">
            <span className="ps-logo" aria-hidden="true"><ProductLogo name={x.name} image={x.image} /></span>
            <div className="ps-id"><h2 id="psTitle">{w.name} Details</h2><span className="ps-pill">{w.pill}</span>{w.badge && <em className="pdp-badge">{w.badge}</em>}</div>
            <button type="button" className="ps-x" aria-label="Close" onClick={onClose}>
              <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" /></svg></button>
          </div>
        </div>
        <div className="ps-body">
          {row.count > 1 && <Seg className="ps-tiers" aria-label={`Choose your ${row.title} plan`} value={kk} onValueChange={i => onPick(x.productId, i)}
            items={row.on.map(i => ({ value: i, label: (planInfo(x, plans[i]) || { def: { title: planType(plans[i]) } }).def.title }))} />}
          <div key={plan.name || w.name} className="ps-swap">
            <p className="ps-price"><span>Selected Tier —</span> {ask ? <><b>{ON_REQUEST}</b> {vatNote(x, plan)}</> : <><b>{money(plan.price)}</b> / {durText(plan.months).replace(/^1 /, '')}{plan.perSeat ? ' per seat' : ''}</>}</p>
            {w.quick.length > 0 && <ul className="ps-quick">{w.quick.map(q => <li key={q}>{q}</li>)}</ul>}
            <PlanOptions p={x} plan={plan} o={opts[x.productId]} onChange={v => onOpts(x.productId, v)} className="brand" />
            {x.description && !planInfo(x, plan) && <p className="ps-text">{x.description}</p>}
            {w.specs.length > 0 && <><h3>Plan Specifications</h3>
              <dl className="ps-specs">{w.specs.map(([i, l, v, more]) => <div key={l}><Icon name={i} /><dt>{l}</dt><dd>{v}{more && <small>{more}</small>}</dd></div>)}</dl></>}
            {inc && <><h3>{inc.title}</h3>
              <ul className="ps-feats">{inc.items.map(f => <li key={f}><Tick />{f}</li>)}</ul></>}
            {w.terms.length > 0 && <section className="ps-terms"><h3>Terms and Conditions</h3>
              <ol>{w.terms.map((t, i) => <li key={i}><Rich text={t} /></li>)}</ol></section>}
          </div>
        </div>
        <div className="ps-foot">
          <SubscriptionSummary p={x} plan={plan} o={opts[x.productId]} />
          <SubscriptionAction plan={plan} about={w.about} cid={cid} onOrder={() => onOrder(x, plan)} />
          <p className="ps-hint">Swipe down to close</p>
        </div>
      </div>
    </dialog>);
}
