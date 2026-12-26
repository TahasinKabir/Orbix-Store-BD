/* Issue Tracker page (/issues): report a problem, get an Issue ID, and chat with Orbix Support Team on the website.
 * Server: lib/issues.js. A WhatsApp number finds its issues (ID, product, status); a chat opens only with its private key. The key is saved on this
 * device (ISSUES_KEY) and in the private link /issues/ISS-001#key; it is taken out of the address bar as soon as the page has read it. */
/* global errMsg, toast */
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Ico, ProductLogo, reducedMotion, wa } from './shared.jsx';
import { HI } from './heroicons.js';

const ISSUES_KEY = 'orbix_issues';
const ID_RX = /^(ISS|CHAT)-\d{1,9}$/i, isChat = id => /^CHAT/i.test(id), KEY_RX = /^[\w-]{16,64}$/;
export const ISSUES_PATH = /^\/issues(?:\/([^/]*))?\/?$/i;
export const pathIssue = () => { const m = location.pathname.match(ISSUES_PATH), id = m && String(m[1] || '').toUpperCase(); return id && ID_RX.test(id) ? id : ''; };

/* ---------- issues and personal chats kept on this device: [{ id, key, who }], newest first. who = the number a personal chat belongs to ---------- */
export const readIssues = () => { try { const l = JSON.parse(localStorage.getItem(ISSUES_KEY) || '[]'); return Array.isArray(l) ? l.filter(x => x && ID_RX.test(x.id) && KEY_RX.test(x.key)) : []; } catch (e) { return []; } };
let memory = [];                                      // browsers that block storage: kept while the page is open
const allIssues = () => { const l = readIssues(); return l.concat(memory.filter(m => !l.some(x => x.id === m.id))); };
function keepIssue(id, key, who) {
  const l = [{ id, key, who }, ...allIssues().filter(x => x.id !== id)].slice(0, 50);
  try { localStorage.setItem(ISSUES_KEY, JSON.stringify(l)); } catch (e) { memory = l; }
}
const keyOf = id => (allIssues().find(x => x.id === id) || {}).key || '';
const local = p => String(p || '').replace(/\D/g, '').slice(-10);
const chatOf = phone => (allIssues().find(x => isChat(x.id) && x.who && x.who === local(phone)) || {}).id || '';
const linkOf = id => `${location.origin}/issues/${id}#${keyOf(id)}`;
/** Opening a private link saves its key on this device and hides it from the address bar */
export function takeIssueLink() {
  const id = pathIssue(), key = location.hash.slice(1);
  if (!id || !key) return;
  if (KEY_RX.test(key)) keepIssue(id, key);
  history.replaceState(history.state, '', location.pathname + location.search);
}

async function call(path, { key, body } = {}) {
  const r = await fetch('/api/issues' + path, { method: body ? 'POST' : 'GET', cache: 'no-store',
    headers: { ...(key ? { 'X-Issue-Key': key } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body) });
  const d = await r.json().catch(() => null);
  if (!d || !d.ok) throw Object.assign(new Error(d && d.error || 'Orbix could not be reached. Check your connection and try again.'), { status: r.status, id: d && d.id });
  return d;
}
const loadMine = async () => { const items = allIssues(); return items.length ? (await call('/mine', { body: { items } })).issues : []; };

/** New replies: a dot for one, a number for more */
export const News = ({ n }) => n > 1 ? <i className="is-count" role="img" aria-label={n + ' new messages'}>{n > 99 ? '99+' : n}</i> : <i className="is-dot" role="img" aria-label="New message" />;
/** Unread replies for the dots in the menus, [issues, this customer's personal chat]: when the store opens, every 30 s, and once a chat was read */
export function useIssueNews(paused, phone) {
  const [n, setN] = useState(0), [c, setC] = useState(0);
  useEffect(() => {
    let on = true;
    const look = () => { if (!document.hidden && allIssues().length) loadMine().then(l => { if (!on) return;
      const u = l.filter(x => x.unread), mine = chatOf(phone), count = l => l.reduce((s, x) => s + Math.max(1, x.unreadN || 0), 0); setN(count(u.filter(x => !isChat(x.id)))); setC(count(u.filter(x => x.id === mine))); }, () => {}); };
    const first = setTimeout(look, 1500), t = setInterval(look, 30000);
    window.addEventListener('orbix_read', look);
    return () => { on = false; clearTimeout(first); clearInterval(t); window.removeEventListener('orbix_read', look); };
  }, [phone]);
  return [paused ? 0 : n, c];
}

/** Runs fn now and every `ms` while the page is in front */
function usePoll(fn, ms) {
  const f = useRef(fn); f.current = fn;
  useEffect(() => {
    let busy = false;
    const go = async () => { if (busy || document.hidden) return; busy = true; try { await f.current(); } finally { busy = false; } };
    go();
    const t = setInterval(go, ms); document.addEventListener('visibilitychange', go);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', go); };
  }, [ms]);
}

/* ---------- attachments: pictures are made smaller here before sending (at most 1600 px, JPEG), which also drops their location data ---------- */
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url;
    await img.decode().catch(() => { throw new Error('This picture could not be read. Use a JPG, PNG or WebP picture.'); });
    const draw = (max, q) => {
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', q);
    };
    let out = draw(1600, .85); if (out.length > 1.9e6) out = draw(1200, .7);
    return out;
  } finally { URL.revokeObjectURL(url); }
}
const size = n => n < 1e6 ? Math.max(1, Math.round(n / 1000)) + ' KB' : (n / 1e6).toFixed(1) + ' MB';
/** A chosen file, ready to send: { name, data, image } or { name, data, size } */
async function readFile(f) {
  if (/^image\//.test(f.type)) return { name: f.name || 'picture.jpg', image: true, data: await shrink(f) };
  if (!/\.(pdf|docx|xlsx|txt|csv)$/i.test(f.name)) throw new Error('You can send pictures, PDF, Word (.docx), Excel (.xlsx), TXT and CSV files.');
  if (f.size > 3e6) throw new Error('That file is too large. Please use one under 3 MB.');
  if (!f.size) throw new Error('That file is empty.');
  return { name: f.name, size: f.size, data: await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('That file could not be read.')); r.readAsDataURL(f); }) };
}
function useFile() {
  const [file, setFile] = useState(null), [err, setErr] = useState('');
  const input = useRef(null);
  const take = async f => { setErr(''); if (!f) return; try { setFile(await readFile(f)); } catch (e) { setErr(errMsg(e)); } };
  const onPaste = e => { const f = [...(e.clipboardData && e.clipboardData.files || [])][0]; if (f) { e.preventDefault(); take(f); } };
  const field = <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,.pdf,.docx,.xlsx,.txt,.csv" hidden onChange={e => { take(e.target.files[0]); e.target.value = ''; }} />;
  return { file, body: file ? { name: file.name, data: file.data } : undefined, err, field, onPaste, open: () => input.current.click(), clear: () => { setFile(null); setErr(''); } };
}
const CLIP = ['m18.375 12.739-7.693 7.693a4.5 4.5 0 0 1-6.364-6.364l10.94-10.94A3 3 0 1 1 19.5 7.372L8.552 18.32m.009-.01-.01.01m5.699-9.941-7.81 7.81a1.5 1.5 0 0 0 2.112 2.13'];
const SEND = ['M6 12 3.269 3.125A59.769 59.769 0 0 1 21.485 12 59.768 59.768 0 0 1 3.27 20.875L5.999 12Zm0 0h7.5'];
const X = ['M6 18 18 6M6 6l12 12'];
const FILE = ['M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z'];
const Chip = ({ s }) => !s.file ? null : <div className={'is-shot' + (s.file.image ? '' : ' doc')}>
  {s.file.image ? <img src={s.file.data} alt="Your picture" /> : <><span className="is-fi"><Ico d={FILE} size={19} /></span><span><b>{s.file.name}</b><small>{size(s.file.size)}</small></span></>}
  <button type="button" onClick={s.clear} aria-label={'Remove ' + s.file.name}><Ico d={X} size={14} sw={2} /></button></div>;

/* ---------- small pieces ---------- */
const ST = { Open: 'open', 'In Progress': 'prog', Resolved: 'done' };
const Status = ({ s }) => <span className={'is-st ' + (ST[s] || '')}><i aria-hidden="true" />{s}</span>;
const Err = ({ children }) => children ? <div className="msg err" role="alert">{children}</div> : null;
const ago = iso => { const s = Math.max(0, (Date.now() - new Date(iso)) / 1000);
  return s < 60 ? 'just now' : s < 3600 ? Math.floor(s / 60) + 'm ago' : s < 86400 ? Math.floor(s / 3600) + 'h ago' : s < 7 * 86400 ? Math.floor(s / 86400) + 'd ago' : new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); };
const left = iso => { const h = Math.ceil((new Date(iso) - Date.now()) / 36e5), d = Math.round(h / 24); return h <= 1 ? 'within an hour' : h < 24 ? `in ${h} hours` : `in ${d} day${d === 1 ? '' : 's'}`; };
const clock = iso => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const day = iso => { const d = new Date(iso); return d.toDateString() === new Date().toDateString() ? 'Today' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); };
async function copy(text, say) {
  try { await navigator.clipboard.writeText(text); toast(say); }
  catch (e) { window.prompt('Copy this:', text); }
}

/* ---------- a company asks for the official invoice of an order: an issue like any other, with its own chat ---------- */
let made = '';                                        // reported on this visit: its chat opens with the "We got it" note
/** co = { cid, name, orders: [{ id, text }] } when the company is known (signed in, or found in the Company portal); else it is asked for */
export function InvoiceForm({ co, onOpen, children }) {
  const [company, setCompany] = useState(''), [order, setOrder] = useState(co && co.orders[0] ? co.orders[0].id : ''), [name, setName] = useState(co ? co.name : ''), [note, setNote] = useState('');
  const [err, setErr] = useState(''), [open, setOpen] = useState(''), [busy, setBusy] = useState(false);
  const submit = async e => {
    e.preventDefault(); if (busy) return;
    setOpen('');
    if (!co && !company.trim()) return setErr('Enter your company CID or phone number.');
    if (!order.trim()) return setErr('Enter the Order ID this invoice is for.');
    if (name.trim().length < 2) return setErr('Enter the company name to put on the invoice.');
    setErr(''); setBusy(true);
    try { const d = await call('/invoice', { body: { company: co ? co.cid : company, order, name, note } }); keepIssue(d.id, d.key); made = d.id; onOpen(d.id); }
    catch (x) { setErr(errMsg(x)); if (x.id && keyOf(x.id)) setOpen(x.id); setBusy(false); }
  };
  if (co && !co.orders.length) return <p className="muted">There are no orders on {co.name} yet. You can ask for an invoice once you have ordered.</p>;
  return <form className="is-inv" onSubmit={submit} noValidate>
    {co ? <><label className="flabel" htmlFor="ivOrder">Order</label>
        <select id="ivOrder" className="is-in" value={order} onChange={e => setOrder(e.target.value)}>{co.orders.map(o => <option key={o.id} value={o.id}>{o.id}{o.text ? ' · ' + o.text : ''}</option>)}</select></>
      : <><label className="flabel" htmlFor="ivCo">Company CID or phone number</label>
        <input id="ivCo" className="is-in" autoComplete="off" placeholder="e.g. CID-2603D or 017XXXXXXXX" value={company} onChange={e => setCompany(e.target.value)} />
        <label className="flabel" htmlFor="ivOrder">Order ID</label>
        <input id="ivOrder" className="is-in" autoComplete="off" placeholder="OID-…" value={order} onChange={e => setOrder(e.target.value)} /></>}
    <label className="flabel" htmlFor="ivName">Company name on the invoice</label>
    <input id="ivName" className="is-in" autoComplete="organization" maxLength={120} value={name} onChange={e => setName(e.target.value)} />
    <label className="flabel" htmlFor="ivNote">Note <span className="muted">(optional)</span></label>
    <textarea id="ivNote" className="is-in" rows={3} maxLength={1000} placeholder="For example: a BIN number or billing address to add." value={note} onChange={e => setNote(e.target.value)} />
    {children}
    <Err>{err}</Err>
    {open && <button type="button" className="btn line" onClick={() => onOpen(open)}>Open {open}</button>}
    <button type="submit" className="btn lg" disabled={busy}>{busy ? 'Sending…' : 'Request invoice'}</button>
    <p className="muted small is-note">You get an Issue ID, and Orbix Support Team sends the invoice in its chat.</p>
  </form>;
}

/* ---------- report form ---------- */
function Report({ catalog, Picker, phone, co, onDone, onOpen }) {
  const [type, setType] = useState('problem');
  const [number, setNumber] = useState(phone || ''), touched = useRef(false);
  useEffect(() => { if (phone && !touched.current) setNumber(phone); }, [phone]);   // the account arrives a moment after the page
  const [product, setProduct] = useState(''), [text, setText] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const s = useFile();
  const items = (catalog || []).map(p => ({ key: p.name, name: p.name, image: p.image, category: p.category }));
  const submit = async e => {
    e.preventDefault(); if (busy) return;
    if (number.replace(/\D/g, '').length < 10) return setErr('Enter your WhatsApp number, for example 017XXXXXXXX.');
    if (text.trim().length < 5) return setErr('Tell us what went wrong in a few words.');
    setErr(''); setBusy(true);
    try { const d = await call('', { body: { whatsapp: number, product, message: text, file: s.body } }); keepIssue(d.id, d.key); onDone(d.id); }
    catch (x) { setErr(errMsg(x)); setBusy(false); }
  };
  const head = <><h2>{type === 'invoice' ? 'Request an official invoice' : 'Report an issue'}</h2>
    <fieldset className="is-type"><legend className="flabel">What is it about?</legend>{[['problem', 'A problem'], ['invoice', 'Official invoice']].map(([v, l]) =>
      <label key={v} className={type === v ? 'on' : ''}><input type="radio" name="isType" checked={type === v} onChange={() => setType(v)} />{l}</label>)}</fieldset></>;
  if (type === 'invoice') return <div className="card is-form">{head}
    <InvoiceForm key={co ? co.cid : ''} co={co} onOpen={onOpen}><p className="muted small is-note">For company accounts. For a personal order, log in and open My Orders to see your invoices.</p></InvoiceForm></div>;
  return <form className="card is-form" onSubmit={submit} noValidate>
    {head}
    <label className="flabel" htmlFor="isPhone">WhatsApp number</label>
    <input id="isPhone" className="is-in" type="tel" inputMode="tel" autoComplete="tel" placeholder="017XXXXXXXX" value={number} onChange={e => { touched.current = true; setNumber(e.target.value); }} />
    <div className="is-lab"><span className="flabel" id="isProdL">Product <span className="muted">(optional)</span></span>
      {product && <button type="button" className="is-link" onClick={() => setProduct('')}>Clear</button>}</div>
    <Picker id="isProd" labelId="isProdL" items={items} value={product} onPick={setProduct} />
    <label className="flabel" htmlFor="isText">What went wrong?</label>
    <textarea id="isText" className="is-in" rows={5} maxLength={2000} value={text} onChange={e => setText(e.target.value)} onPaste={s.onPaste} placeholder="For example: I can't log in to my Netflix profile since this morning." />
    {s.field}<Chip s={s} />
    {!s.file && <button type="button" className="is-attach" onClick={s.open}><Ico d={CLIP} size={18} />Add a picture or file <span className="muted">(optional)</span></button>}
    <p className="muted small is-note">Never send a password or a payment PIN.</p>
    <Err>{err || s.err}</Err>
    <button type="submit" className="btn lg" disabled={busy}>{busy ? 'Sending…' : 'Send issue'}</button>
  </form>;
}

/* ---------- issues on this device, and issues found by WhatsApp number ---------- */
/** x comes from /mine (this device: with the last message) or from /find (by number: no message, its chat may not open here) */
const InvTag = ({ x }) => <span className="is-inv-t"><Ico d={FILE} size={13} />Official invoice{x.order && <span className="mono"> · {x.order}</span>}</span>;
const Row = ({ x, onOpen }) => <button type="button" className={'is-row' + (x.unread ? ' unread' : '')} onClick={() => onOpen(x.id)}>
  <span className="is-r1"><b className="mono">{x.id}</b><Status s={x.status} /><span className="is-ago">{ago(x.updated)}</span></span>
  {x.deletes && <span className="is-del">Deletes {left(x.deletes)}</span>}
  {(x.topic || x.product) && <span className="is-r2">{x.topic === 'invoice' && <InvTag x={x} />}{x.product && <><ProductLogo name={x.product} size={18} />{x.product}</>}</span>}
  <span className="is-r3">{x.unread && <News n={x.unreadN} />}<span>{x.preview === undefined ? 'Reported from another device' : (x.previewFrom === 'support' ? 'Orbix Support Team: ' : '') + x.preview}</span></span>
</button>;
function Mine({ onOpen, phone, look, setLook }) {
  const [list, setList] = useState(null), [number, setNumber] = useState(look ? look.number : phone || ''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const touched = useRef(!!look);
  usePoll(() => loadMine().then(l => setList(l.filter(x => !isChat(x.id))), () => setList(l => l || [])), 10000);
  const find = async n => {
    if (n.replace(/\D/g, '').length < 10) return setErr('Enter your WhatsApp number, for example 017XXXXXXXX.');
    setErr(''); setBusy(true);
    try { setLook({ number: n.trim(), issues: (await call('/find', { body: { whatsapp: n } })).issues }); }
    catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  };
  useEffect(() => { if (phone && !touched.current) { touched.current = true; setNumber(phone); find(phone); } }, [phone]);   // signed in: found without typing
  const clear = () => { setLook(null); setNumber(''); setErr(''); };
  const own = new Map((list || []).map(x => [x.id, x])), rows = look ? look.issues.map(x => own.get(x.id) || x) : list;
  return <section className="is-mine" aria-labelledby="isMineH">
    <h2 id="isMineH">Your issues</h2>
    <form className="is-find" noValidate onSubmit={e => { e.preventDefault(); if (!busy) find(number); }}>
      <label className="flabel" htmlFor="isFind">Find by WhatsApp number</label>
      <div><input id="isFind" className="is-in" type="tel" inputMode="tel" autoComplete="tel" placeholder="017XXXXXXXX" value={number} onChange={e => { touched.current = true; setNumber(e.target.value); }} />
        <button type="submit" className="btn" disabled={busy}>{busy ? 'Finding…' : 'Find'}</button></div>
      <Err>{err}</Err>
    </form>
    {look && <div className="is-found" role="status"><span>{look.issues.length ? `${look.issues.length} ${look.issues.length === 1 ? 'issue' : 'issues'} for ${look.number}` : `No issues found for ${look.number}`}</span>
      <button type="button" className="is-link" onClick={clear}>Clear</button></div>}
    {!rows ? <div className="is-list"><div className="is-row"><span className="sk" style={{ width: '60%', height: 14 }} /></div></div>
      : rows.length ? <div className="is-list">{rows.map(x => <Row key={x.id} x={x} onOpen={onOpen} />)}</div>
      : <div className="is-none muted">{look ? 'Check the number, or report a new issue with it.' : 'Issues you report from this device show up here, with every reply from Orbix Support Team.'}</div>}
  </section>;
}

/* ---------- one conversation ---------- */
const Pic = memo(function Pic({ id, n, onReady }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let url = '', on = true;
    fetch(`/api/issues/${id}/file/${n}`, { headers: { 'X-Issue-Key': keyOf(id) } }).then(r => r.ok ? r.blob() : Promise.reject()).then(b => { if (on) setSrc(url = URL.createObjectURL(b)); }, () => {});
    return () => { on = false; if (url) URL.revokeObjectURL(url); };
  }, [id, n]);
  return src ? <a href={src} target="_blank" rel="noopener" className="is-pic" aria-label="Open picture"><img src={src} alt="Picture" onLoad={onReady} /></a> : <span className="is-pic wait sk" />;
});
async function save(id, f) {
  try {
    const r = await fetch(`/api/issues/${id}/file/${f.id}`, { headers: { 'X-Issue-Key': keyOf(id) } }); if (!r.ok) throw new Error('This file could not be downloaded. Please try again.');
    const a = document.createElement('a'), u = URL.createObjectURL(await r.blob()); a.href = u; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000);
  } catch (e) { toast(errMsg(e)); }
}
/** One tick: saved on the server. Two: Orbix Support Team has had the chat open since. */
const Tick = ({ seen }) => <span className={'is-tick' + (seen ? ' seen' : '')} role="img" aria-label={seen ? 'Seen' : 'Delivered'} title={seen ? 'Seen' : 'Delivered'}>
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m2 12.5 4.5 4.5L16 7" /><path className="t2" d="m11 16 1 1 9.5-10" /></svg></span>;
const Bubble = memo(function Bubble({ id, m, first, seen, onReady }) {
  return <>{first && <div className="is-day">{day(m.at)}</div>}
    {m.from === 'system' ? <div className="is-sys">{m.text} · {clock(m.at)}</div>
      : <div className={'is-m ' + (m.from === 'customer' ? 'me' : 'them')}>
        {m.from === 'support' && <small className="is-by">Orbix Support Team</small>}
        <div className="is-b">{m.image && <Pic id={id} n={m.image} onReady={onReady} />}{m.file && <button type="button" className="is-file" title={'Download ' + m.file.name} onClick={() => save(id, m.file)}><span className="is-fi"><Ico d={FILE} size={19} /></span><span><b>{m.file.name}</b><small>{m.file.type.toUpperCase()} · {size(m.file.size)}</small></span></button>}{m.text && <p>{m.text}</p>}</div>
        <small>{clock(m.at)}{m.from === 'customer' && <Tick seen={seen} />}</small></div>}</>;
});
/** inside = shown in the customer's profile, without its own back button */
function Thread({ id, isNew, onBack, inside }) {
  const chat = isChat(id);
  const [issue, setIssue] = useState(null), [msgs, setMsgs] = useState(null), [gone, setGone] = useState(false), [err, setErr] = useState('');
  const [text, setText] = useState(''), [busy, setBusy] = useState(false);
  const s = useFile(), log = useRef(null), ta = useRef(null), last = useRef(0), low = useRef(true);
  const load = useCallback(async () => {
    if (!keyOf(id)) return setGone(true);
    try {
      const d = await call(`/${id}?after=${last.current}`, { key: keyOf(id) });
      setIssue(o => o && o.status === d.issue.status && o.updated === d.issue.updated && o.seen === d.issue.seen ? o : d.issue); setGone(false);
      setMsgs(l => { const have = new Set((l || []).map(m => m.id)), add = d.messages.filter(m => !have.has(m.id)); return l && !add.length ? l : (l || []).concat(add); });
      if (chat && !(allIssues().find(x => x.id === id) || {}).who) keepIssue(id, keyOf(id), local(d.issue.phone));   // opened with a private link
      if (d.messages.some(m => m.from !== 'customer')) window.dispatchEvent(new Event('orbix_read'));
      if (d.messages.length) last.current = Math.max(last.current, d.messages[d.messages.length - 1].id);
    } catch (e) { if (e.status === 404) setGone(true); else if (!last.current) setErr(errMsg(e)); }
  }, [id, chat]);
  usePoll(load, 2000);
  const down = useCallback(() => { const l = log.current; if (l && low.current) l.scrollTop = l.scrollHeight; }, []);
  useLayoutEffect(down, [msgs, s.file, down]);
  useLayoutEffect(() => { const t = ta.current; if (t) { t.style.height = 'auto'; t.style.height = Math.min(150, t.scrollHeight + 2) + 'px'; } }, [text, gone]);
  const send = async e => {
    e.preventDefault(); if (busy || (!text.trim() && !s.file)) return;
    setBusy(true); setErr('');
    try { await call(`/${id}/reply`, { key: keyOf(id), body: { message: text, file: s.body } }); setText(''); s.clear(); low.current = true; await load(); }
    catch (x) { setErr(errMsg(x)); } finally { setBusy(false); ta.current && ta.current.focus({ preventScroll: true }); }
  };
  const back = inside ? null : <button className="back" type="button" onClick={onBack}><Ico d={HI.back} size={16} sw={2} />{chat ? 'Back to store' : 'All issues'}</button>;
  if (gone) return <>{back}<div className="card is-gone"><h2>This chat can't be opened here</h2><p className="muted">{chat ? 'To keep your messages private, a personal chat opens only on the device that started it, or with its private link. Ask us on WhatsApp for a new link.' : `To keep your messages private, ${id} opens only on the device that reported it, or with its private link. Resolved issues are deleted after 7 days. You can also continue on WhatsApp.`}</p>
    <a className="btn line" target="_blank" rel="noopener noreferrer" href={wa(`Hi Orbix Store, ${chat ? 'please send me the link to my personal chat.' : `I need help with my issue ${id}.`}`)}>Continue on WhatsApp</a></div></>;
  return <>{back}
    {isNew && <div className="is-ok" role="status"><div><b>We got it. Your Issue ID is {id}.</b><span>Orbix Support Team will reply right here. This chat is saved on this device. To open it on another one, keep its private link.</span></div>
      <button type="button" className="btn line sm" onClick={() => copy(linkOf(id), 'Private link copied')}>Copy private link</button></div>}
    <div className="card is-chat">
      <header><div>{chat ? <b className="is-name">Personal chat</b> : <><button type="button" className="is-id mono" title="Copy Issue ID" onClick={() => copy(id, 'Copied: ' + id)}>{id}</button>{issue && <Status s={issue.status} />}</>}</div>
        {issue && (issue.topic || issue.product) && <span className="is-r2">{issue.topic === 'invoice' && <InvTag x={issue} />}{issue.product && <><ProductLogo name={issue.product} size={18} />{issue.product}</>}</span>}
        {!isNew && <button type="button" className="is-link" title="Anyone with this link can read this chat" onClick={() => copy(linkOf(id), 'Private link copied. Anyone with it can read this chat.')}>Copy private link</button>}</header>
      <div className="is-log" ref={log} role="log" aria-label="Messages" tabIndex={0} onScroll={e => { const l = e.currentTarget; low.current = l.scrollHeight - l.scrollTop - l.clientHeight < 80; }}>
        {msgs ? msgs.map((m, i) => <Bubble key={m.id} id={id} m={m} first={!i || day(msgs[i - 1].at) !== day(m.at)} seen={!!issue && m.id <= issue.seen} onReady={down} />) : <div className="is-wait muted">Loading messages…</div>}
      </div>
      {issue && issue.status === 'Resolved' && issue.deletes && <div className="is-end" role="status"><b>Resolved.</b> This chat and its files will be deleted {left(issue.deletes)}. {issue.topic === 'invoice' ? 'Download your invoice before then. ' : ''}Still need help? Send a message and it opens again.</div>}
      <form onSubmit={send}>
        <Chip s={s} /><Err>{err || s.err}</Err>
        <div className="is-bar">{s.field}
          <button type="button" className="is-round" onClick={s.open} aria-label="Add a picture or file" title="Add a picture or file"><Ico d={CLIP} size={20} /></button>
          <textarea ref={ta} rows={1} maxLength={2000} placeholder="Write a message…" aria-label="Write a message" value={text} onChange={e => setText(e.target.value)} onPaste={s.onPaste}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia('(pointer:fine)').matches) { e.preventDefault(); e.currentTarget.form.requestSubmit(); } }} />
          <button type="submit" className="is-round send" disabled={busy || (!text.trim() && !s.file)} aria-label="Send"><Ico d={SEND} size={19} /></button></div>
      </form>
    </div></>;
}

/** The chat in the customer's profile. A login has no password, so it never shows older messages by itself: only this device or the private link does. */
export const PersonalChat = memo(function PersonalChat({ cid, phone }) {
  const [id, setId] = useState(() => chatOf(phone)), [text, setText] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const s = useFile();
  const send = async e => {
    e.preventDefault(); if (busy || (!text.trim() && !s.file)) return;
    setErr(''); setBusy(true);
    try { const d = await call('/chat', { body: { cid, message: text, file: s.body } }); keepIssue(d.id, d.key, local(d.phone)); setId(d.id); }
    catch (x) { setErr(errMsg(x)); setBusy(false); }
  };
  if (id) return <Thread id={id} inside />;
  return <form className="is-start" onSubmit={send} noValidate>
    <h3>Personal chat</h3>
    <p className="muted">Talk to the Orbix Support Team about anything. For a problem with a plan, the Issue Tracker is quicker.</p>
    <textarea className="is-in" rows={4} maxLength={2000} placeholder="Write a message…" aria-label="Write a message" value={text} onChange={e => setText(e.target.value)} onPaste={s.onPaste} />
    {s.field}<Chip s={s} />
    <Err>{err || s.err}</Err>
    <div className="is-go">{!s.file && <button type="button" className="is-attach" onClick={s.open}><Ico d={CLIP} size={18} />Add a picture or file</button>}
      <button type="submit" className="btn" disabled={busy || (!text.trim() && !s.file)}>{busy ? 'Sending…' : 'Start chat'}</button></div>
    <p className="muted small">The chat is saved on this device. Already have one on another device? <a target="_blank" rel="noopener noreferrer" href={wa('Hi Orbix Store, please send me the link to my personal chat.')}>Ask for its private link on WhatsApp</a>.</p>
  </form>;
});

/** id = open conversation ('' = the page itself). Picker = the store's product dropdown (main.jsx). phone = the signed-in customer's number */
export const Issues = memo(function Issues({ id, onOpen, onHome, catalog, Picker, phone, co }) {
  const [look, setLook] = useState(null);            // last search by number, kept while a chat is open
  const done = useCallback(n => { made = n; onOpen(n); }, [onOpen]);
  return <main className="shell page widepage issues viewfade">
    <div key={id} className={reducedMotion() ? '' : 'tabfade'}>
      {id ? <Thread id={id} isNew={made === id} onBack={isChat(id) ? onHome : () => onOpen('')} /> : <>
        <button className="back" type="button" onClick={onHome}><Ico d={HI.back} size={16} sw={2} />Back to store</button>
        <h1>Issue Tracker</h1>
        <p className="lead">Something not working? Tell us here and chat with Orbix Support Team until it's fixed.</p>
        <div className="is-grid"><Report catalog={catalog} Picker={Picker} phone={phone} co={co} onDone={done} onOpen={onOpen} /><Mine onOpen={onOpen} phone={phone} look={look} setLook={setLook} /></div></>}
    </div>
  </main>;
});
