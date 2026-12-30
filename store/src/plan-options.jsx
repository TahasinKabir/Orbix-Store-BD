/* What a buyer adds to a plan: the quantity (accounts, or seats on per-seat plans), the account emails and extras (ready-made email...). The same choices on the product page, in the Plan Details
 * pop-up and at checkout: o = { seats (= the quantity), emails, on: { [addon key]: true } }, kept per product by the page (main.jsx). The server checks and prices them again. */
/* global CFG, money */
import { useEffect, useState } from 'react';
import { HI } from './heroicons.js';
import { customPriced, Ico, minSeats } from './shared.jsx';

export const MAX_SEATS = Number(CFG.maxSeats) || 100;
const NONE = {};
export const seatsOf = (plan, o) => plan && !customPriced(plan) ? Math.min(MAX_SEATS, Math.max(minSeats(plan), Number((o || NONE).seats) || 0)) : 1;
/** Extras offered with this plan: CONFIG.ADDONS in Code.gs, [{ key, name, text, price }] */
const offers = (p, plan) => customPriced(plan) ? [] : (CFG.addons || []).filter(x => x.products.includes(String(p.name || '').trim()));
export const priceOf = list => (list || []).reduce((n, x) => n + Number(x.price), 0);
/** { seats, plan: seats × price, addons: the chosen extras, total } */
export const orderSum = (p, plan, o) => { const seats = seatsOf(plan, o), sum = (Number(plan.price) || 0) * seats, on = (o || NONE).on || NONE, addons = offers(p, plan).filter(x => on[x.key]); return { seats, plan: sum, addons, total: sum + priceOf(addons) }; };

/** − number +. A typed number counts once it is in range; leaving the box corrects it. */
export function QtyStepper({ min = 1, value, onChange, disabled }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const set = n => { const v = Math.min(MAX_SEATS, Math.max(min, n || min)); if (v !== value) onChange(v); setText(String(v)); };
  return (
    <div className="stepper" role="group" aria-label="Quantity">
      <button type="button" aria-label="Decrease quantity" disabled={disabled || value <= min} onClick={() => set(value - 1)}>−</button>
      <input className="tin" inputMode="numeric" aria-label={`Quantity, ${min} to ${MAX_SEATS}`} disabled={disabled} value={text} onFocus={e => e.target.select()}
        onChange={e => { const t = e.target.value.replace(/\D/g, '').slice(0, 3), n = Number(t); setText(t); if (n >= min && n <= MAX_SEATS) onChange(n); }}
        onBlur={() => set(Number(text))} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); set(Number(text)); } }} />
      <button type="button" aria-label="Increase quantity" disabled={disabled || value >= MAX_SEATS} onClick={() => set(value + 1)}>+</button>
    </div>);
}

/** Email boxes that open by themselves. Bigger orders open the rest with + Add email, so 50 accounts are not 50 empty boxes. */
export const SLOTS = 5;
/** One optional email box per account, up to the quantity. value = every box, also those hidden by a lower quantity (they come back when it goes up again). */
export const emailsOf = (value, qty) => (value || []).slice(0, qty).map(x => x.trim().toLowerCase()).filter(Boolean);
export function AccountEmails({ qty, value, onChange, seat }) {
  const list = value || [], shown = Math.min(qty, Math.max(SLOTS, list.length)), word = seat ? 'Seat' : 'Account';
  const set = (i, v) => { const a = Array.from({ length: Math.max(shown, list.length) }, (_, k) => list[k] || ''); a[i] = v; onChange(a); };
  const add = () => { onChange(Array.from({ length: shown + 1 }, (_, k) => list[k] || '')); setTimeout(() => { const e = document.getElementById('accEm' + shown); if (e) e.focus(); }, 30); };
  return (
    <fieldset className="aem"><legend className="flabel">{qty > 1 ? 'Account emails' : 'Account email'} <span className="muted">(optional)</span></legend>
      {Array.from({ length: shown }, (_, i) => <div className="aem-r" key={i}>
        {qty > 1 && <label htmlFor={'accEm' + i}>{word} {i + 1} Email</label>}
        <input id={'accEm' + i} aria-label={qty > 1 ? undefined : 'Account email'} className="tin" type="email" autoComplete="off" placeholder="name@example.com" value={list[i] || ''} onChange={e => set(i, e.target.value)} /></div>)}
      {shown < qty && <button type="button" className="co-add" onClick={add}><Ico d={HI.plus} size={16} sw={2} />Add email</button>}
      <div className="muted small">{qty > 1 ? 'You can leave some empty and send us the remaining emails later.' : 'The email you want the plan on, if you have one.'}</div>
    </fieldset>);
}

export function PlanOptions({ p, plan, o, onChange, className = '' }) {
  const list = offers(p, plan), on = (o || NONE).on || NONE, min = minSeats(plan), seat = !customPriced(plan), n = seatsOf(plan, o);
  if (!list.length && !seat) return null;
  return (
    <div className={'po ' + className}>
      {seat && <div className="seatrow">
        <div><div className="flabel">Quantity</div><div className="muted small">{n} × {money(plan.price)}{plan.perSeat ? ` · seats, min. ${min}` : ''}</div></div>
        <QtyStepper min={min} value={n} onChange={seats => onChange({ seats })} /></div>}
      {list.map(x => <button key={x.key} type="button" role="switch" aria-checked={!!on[x.key]} className={'refswitch' + (on[x.key] ? ' on' : '')} onClick={() => onChange({ on: { ...on, [x.key]: !on[x.key] } })}>
        <span><b>{x.name}</b><small>{x.text ? x.text + ' ' : ''}+{money(x.price)}, one time</small></span><i aria-hidden="true" /></button>)}
    </div>);
}
