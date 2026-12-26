/* What a buyer adds to a plan: seats (per-seat plans) and the ready-made email. The same choices on the product page, in the Plan Details
 * pop-up and at checkout: o = { seats, email }, kept per product by the page (main.jsx). The server checks and prices them again. */
/* global CFG, money */
import { useEffect, useState } from 'react';
import { customPriced, minSeats } from './shared.jsx';

export const MAX_SEATS = Number(CFG.maxSeats) || 100;
const NONE = {};
export const seatsOf = (plan, o) => plan && plan.perSeat ? Math.min(MAX_SEATS, Math.max(minSeats(plan), Number((o || NONE).seats) || 0)) : 1;
/** Price of the ready-made email with this plan, 0 = not offered */
export const emailOffer = (p, plan) => { const x = CFG.readyEmail; return x && !customPriced(plan) && x.products.includes(String(p.name || '').trim()) ? Number(x.price) || 0 : 0; };
/** { seats, plan: seats × price, email: 0 or its price, total } */
export const orderSum = (p, plan, o) => { const seats = seatsOf(plan, o), sum = (Number(plan.price) || 0) * seats, email = (o || NONE).email ? emailOffer(p, plan) : 0; return { seats, plan: sum, email, total: sum + email }; };

/** − number +. A typed number counts once it is in range; leaving the box corrects it. */
function SeatStepper({ min, value, onChange }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const set = n => { const v = Math.min(MAX_SEATS, Math.max(min, n || min)); onChange(v); setText(String(v)); };
  return (
    <div className="stepper" role="group" aria-label="Seats">
      <button type="button" aria-label="Fewer seats" disabled={value <= min} onClick={() => set(value - 1)}>−</button>
      <input className="tin" inputMode="numeric" aria-label={`Seats, ${min} to ${MAX_SEATS}`} value={text} onFocus={e => e.target.select()}
        onChange={e => { const t = e.target.value.replace(/\D/g, '').slice(0, 3), n = Number(t); setText(t); if (n >= min && n <= MAX_SEATS) onChange(n); }}
        onBlur={() => set(Number(text))} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); set(Number(text)); } }} />
      <button type="button" aria-label="More seats" disabled={value >= MAX_SEATS} onClick={() => set(value + 1)}>+</button>
    </div>);
}

export function PlanOptions({ p, plan, o, onChange, className = '' }) {
  const email = emailOffer(p, plan), on = !!(email && o && o.email), min = minSeats(plan), seat = plan.perSeat && !customPriced(plan);
  if (!email && !seat) return null;
  return (
    <div className={'po ' + className}>
      {seat && <div className="seatrow">
        <div><div className="flabel">Seats</div><div className="muted small">{min} to {MAX_SEATS} · {money(plan.price)} each</div></div>
        <SeatStepper min={min} value={seatsOf(plan, o)} onChange={seats => onChange({ seats })} /></div>}
      {email > 0 && <button type="button" role="switch" aria-checked={on} className={'refswitch' + (on ? ' on' : '')} onClick={() => onChange({ email: !on })}>
        <span><b>Ready-made email</b><small>We provide the email. +{money(email)}, one time</small></span><i aria-hidden="true" /></button>}
    </div>);
}
