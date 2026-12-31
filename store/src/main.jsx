/* Orbix customer store page — React + Glisse.
 * Build: cd store && npm install && npm run build  →  legacy/store/store.js (committed; Vercel has no build step).
 * Runs after legacy/Shared.html, so its helpers are globals here: CFG, run, esc, money, waUrl, badge, errMsg, toast,
 * brandMark, productLogo, groupProducts, productMatch, methodOf, methodCharge, chargeText, feeWarning, INV_ICONS, INV_CONTACTS_DEFAULT, WA_SVG, cidVal,
 * normalizePaymentMethod, PM_LOGOS, pmLabel.
 * Rules: solid surfaces, no gradients (except the product card covers), only transform/opacity animate, Glisse used for nav glass, segmented control,
 * search, buttons and modals. Cost and profit never reach this page (the server does not send them).
 */
/* global OCCUPATION_OPTIONS, JOB_ROLE_OPTIONS, CUST_AV_IDS, CUST_AV_REAL, custAvatar, custAvatarFor, CFG, run, esc, money, waUrl, badge, errMsg, toast, brandMark, productLogo, groupProducts, productMatch, methodOf, methodCharge, chargeText, feeWarning, INV_ICONS, INV_CONTACTS_DEFAULT, WA_SVG, cidVal, normalizePaymentMethod, PM_LOGOS, pmLabel */
import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { HI, HI_STAR } from './heroicons.js';
import { AccountEmails, emailsOf, MAX_SEATS, orderSum, PlanOptions, priceOf, QtyStepper } from './plan-options.jsx';
import { ProductCard } from './product-card.jsx';
import { PlanSheet } from './plan-sheet.jsx';
import { ProductPage } from './product-page.jsx';
import { InvoiceForm, Issues, ISSUES_PATH, News, PersonalChat, pathIssue, takeIssueLink, useIssueNews } from './issues.jsx';
import { productTitle } from './product-brands.js';
import { badgeOf, firstPlan, planOnPage, productPath, productsConfig, sortProducts, storePlans } from './products-config.js';
import { askHref, customPriced, durText, holdClass, Html, Ico, minSeats, planAbout, planType, ProductLogo, reducedMotion, Seg, wa, WaIcon } from './shared.jsx';
import { Button, Glass, Input, SearchField, SegmentedControl, Select, Sheet } from 'glisse';

/* ------------------------------ helpers ------------------------------ */
const BRAND = 'Orbix';
/* The bundle's own version (?v= on its script tag). When the server reports a newer one, the page updates itself. */
const BUILD = (() => { try { const s = document.querySelector('script[src*="/assets/store.js"]'); return s ? new URL(s.src).searchParams.get('v') || '' : ''; } catch (e) { return ''; } })();
const typing = () => { const a = document.activeElement; return !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName); };
const CONTACTS = Object.assign({}, INV_CONTACTS_DEFAULT, CFG.contacts || {});
const OWNER = CFG.owner || 'Tahasin Kabir';
const catKey = c => String(c || '').toUpperCase() === 'AI' ? 'AI' : 'OTT';   // Music, Video etc. count as OTT
const initials = n => String(n || '?').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
/* Plan flags come from the server catalog (one price list for store, Products tab and New Order):
   isCustomPrice = no fixed price, perSeat + minQuantity = price per seat (Claude Team, min 2). */
/* "Official website" goes to the brand's own plans / pricing page (checked Dec 2026), else the product's saved URL */
const OFFICIAL_PLANS = [
  [/claude/i, 'https://claude.com/pricing'],
  [/chatgpt|\bgpt\b/i, 'https://chatgpt.com/pricing'],
  [/gemini|google ai/i, 'https://one.google.com/about/google-ai-plans/'],
  [/elevenlabs/i, 'https://elevenlabs.io/pricing'],
  [/heygen/i, 'https://www.heygen.com/pricing'],
  [/runway/i, 'https://runwayml.com/pricing'],
  [/netflix/i, 'https://help.netflix.com/en/node/24926'],
  [/youtube/i, 'https://www.youtube.com/premium'],
  [/spotify/i, 'https://www.spotify.com/premium/'],
  [/prime video|amazon prime/i, 'https://www.primevideo.com/'],
];
const plansUrl = p => { const m = OFFICIAL_PLANS.find(([re]) => re.test(p.name || '')); return m ? m[1] : p.url || ''; };
/** Plan badge ("Popular") and the selected plan's feature list with ticks */
const PlanBadge = ({ pl }) => pl && pl.badge ? <span className="pbadge">{badgeOf(null, pl)}</span> : null;
const PlanFeats = ({ pl }) => pl && pl.features && pl.features.length ? <ul className="pfeats" aria-label={planType(pl) + ' features'}>
  {pl.features.map((f, i) => <li key={i}><svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" d="m5 10.5 3.2 3L15 6.5" /></svg>{f}</li>)}</ul> : null;
const planPrice = pl => customPriced(pl) ? 'Ask' : money(pl.price) + (pl.perSeat ? '/seat' : '');
/** Opens WhatsApp in a new tab */
const AskLink = ({ about, cid, className = 'btn line', children }) =>
  <a className={className} target="_blank" rel="noopener noreferrer" href={askHref(about, cid)}><WaIcon />{children || 'Ask'}</a>;
/** Small "WhatsApp icon + Ask" chip that opens WhatsApp (used wherever a price would be) */
const AskChip = ({ about, cid }) => <a className="ask-chip" target="_blank" rel="noopener noreferrer" href={askHref(about, cid)}
  aria-label={'Ask about ' + about + ' on WhatsApp'}><WaIcon size={16} />Ask</a>;
/** One plan row. A fixed-price plan selects itself; a no-price plan is a link straight to WhatsApp with that plan filled in. */
const PlanRow = ({ p, x, on, onPick, cid }) => customPriced(x)
  ? <a className={'plan plan-ask' + (on ? ' on' : '')} target="_blank" rel="noopener noreferrer" href={askHref(planAbout(p, x), cid)} aria-label={'Ask about ' + planAbout(p, x) + ' on WhatsApp'}>
      <span className="pl"><span className={'ptype ' + planType(x)}>{planType(x)}</span>{durText(x.months)}</span>
      <span className="ask-chip"><WaIcon size={16} />Ask</span></a>
  : <button type="button" className={'plan' + (on ? ' on' : '')} role="radio" aria-checked={on} onClick={onPick}>
      <span className="pl"><span className={'ptype ' + planType(x)}>{planType(x)}</span>{durText(x.months)}<PlanBadge pl={x} /></span>
      <span className="pp">{planPrice(x)}</span></button>;
const brandKey = p => { const b = brandMark(p.name); return b ? 'b' + b[0] : p.image || String(p.name).toLowerCase(); };

/** Logo, name and the plan under it (My Orders, purchase history) */
const ProductCell = ({ name, plan, children }) => <div className="pl-cell"><ProductLogo name={name} size={28} /><div><b>{name}</b>{plan && <div className="muted">{plan}</div>}{children}</div></div>;

const I = HI;
const Star = ({ on, size = 16 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className={on ? 'star on' : 'star'}>
    {HI_STAR.map((d, i) => <path key={i} d={d} fill="currentColor" fillRule="evenodd" clipRule="evenodd" />)}
  </svg>);
const Stars = ({ n, size }) => <span className="stars" aria-label={`${n} of 5 stars`}>{[1, 2, 3, 4, 5].map(i => <Star key={i} on={i <= n} size={size} />)}</span>;

/* ------------------------------ light controls ------------------------------
 * Same look as the Glisse ones, but moved by CSS transform/opacity only. Glisse draws its rims and runs its springs from script
 * on the main thread; these run on the compositor, so they stay smooth while the page is busy. Styles: "Customer profile" in
 * Index.html. */
/** Keeps something in the page for `ms` after it closes, so its closing animation can play. */
function useLinger(open, ms) {
  const [shown, setShown] = useState(open);
  if (open && !shown) setShown(true);
  useEffect(() => {
    if (open || !shown) return;
    const t = setTimeout(() => setShown(false), reducedMotion() ? 0 : ms);
    return () => clearTimeout(t);
  }, [open, shown, ms]);
  return shown;
}
/** Plain button in the Glisse style */
const Btn = ({ variant, size, loading, className = '', children, ...props }) =>
  <button type="button" {...props} className={'lg-glass lg-button btn-l ' + className} data-variant={variant} data-size={size} disabled={loading || props.disabled} aria-busy={loading || undefined}>
    {loading && <span className="btn-spin" aria-hidden="true" />}{children}</button>;
/** Pop-up window: a native <dialog> (focus stays inside, Esc closes, focus goes back to the button that opened it) over a plain
 *  dark backdrop. Opens and closes with a CSS fade + scale; its content stays until the closing animation is over. */
function Modal({ open, onOpenChange, title, size, footer, children }) {
  const id = useId(), ref = useRef(null);
  const [shown, setShown] = useState(open);
  if (open && !shown) setShown(true);
  const now = useRef(null); now.current = { open, onOpenChange };
  const ask = () => { if (now.current.open) now.current.onOpenChange(false); };
  useLayoutEffect(() => {
    if (!shown) return;
    const d = ref.current; if (!d.open) d.showModal();
    return holdClass('om-lock');
  }, [shown]);
  useEffect(() => open ? holdClass('om-dim') : undefined, [open]);
  useEffect(() => {
    if (open || !shown) return;
    const t = setTimeout(() => { if (ref.current && ref.current.open) ref.current.close(); setShown(false); }, reducedMotion() ? 0 : 160);
    return () => clearTimeout(t);
  }, [open, shown]);
  if (!shown) return null;
  return <dialog ref={ref} role="dialog" className="om" data-state={open ? 'open' : 'closed'} data-size={size} aria-labelledby={id}
    onCancel={e => { if (e.target === ref.current) { e.preventDefault(); ask(); } }} onClose={e => { if (e.target === ref.current) ask(); }}>
    <div className="om-scrim" onClick={ask} />
    <div className="om-card">
      <div className="om-bar"><h2 id={id}>{title}</h2><button type="button" className="om-x" aria-label="Close" onClick={ask}>
        <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" /></svg></button></div>
      <div className="om-body">{children}</div>
      {footer && <div className="om-foot">{footer}</div>}
    </div>
  </dialog>;
}

/* ------------------------------ scroll reveal ------------------------------
 * Apple-style: things fade and rise once as they come into view. One IntersectionObserver for the page,
 * opacity/transform only, no scroll listeners. Off for people who ask for reduced motion. */
function useReveal() {
  useEffect(() => {
    if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    document.documentElement.classList.add('rv-on');
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      const el = e.target; io.unobserve(el); el.classList.add('in');
      setTimeout(() => { el.removeAttribute('data-reveal'); el.classList.remove('in'); el.style.removeProperty('--rd'); }, 1100);   // hand back to its own hover transitions
    }), { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });
    const scan = () => document.querySelectorAll('[data-reveal]:not([data-rv])').forEach(el => {
      el.setAttribute('data-rv', '');
      const sib = el.parentElement ? Array.prototype.indexOf.call(el.parentElement.children, el) : 0;
      if (el.hasAttribute('data-stagger')) el.style.setProperty('--rd', (sib % 4) * 70 + 'ms');
      io.observe(el);
    });
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(document.getElementById('root'), { childList: true, subtree: true });
    return () => { io.disconnect(); mo.disconnect(); };
  }, []);
}

/** The build this tab already reloaded for, so an old copy of the page can never make it reload again and again */
const reloadedFor = () => { try { return sessionStorage.getItem('orbix_build') || ''; } catch (e) { return ''; } };

/* ------------------------------ customer session ------------------------------
 * Only the CID, name and avatar are kept on the device. Everything else (orders, phone, email) is fetched from the
 * server by CID after a reload, so the customer list never reaches the browser. */
const SESSION_KEY = 'orbix_customer';
const readSession = () => { try { const s = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); return s && s.cid ? s : null; } catch (e) { return null; } };
const saveSession = c => { const s = { cid: c.cid, name: c.name || '', avatar: c.avatar || '' }; try { localStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch (e) {} return s; };
const clearSession = () => { try { localStorage.removeItem(SESSION_KEY); } catch (e) {} };
const firstName = n => String(n || '').trim().split(/\s+/)[0] || '';
const NOT_FOUND = /^No customer found/i;
const NEEDS_CODE = /^Log in first/i;                  // this account opens only with its password or a login code (guardCustomer_ in Code.gs)
/** Passwords and login codes (lib/otp.js). A right one gives this browser a session cookie that scripts can't read. */
const otpApi = (path, body, extra) => fetch('/api/otp' + path, { method: body ? 'POST' : 'GET', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, ...extra })
  .then(r => r.json().then(d => ({ ...d, status: r.status })), () => { throw new Error('Cannot reach the server. Check your internet connection.'); })
  .then(d => { if (!d.ok) throw Object.assign(new Error(d.error || 'Server error.'), { status: d.status }); return d; });
/** /set-password#<key>: the private link an admin sends. The key leaves the address at once, so it isn't kept in the browser's history. */
const PW_KEY = (() => { if (!/^\/set-password\/?$/i.test(location.pathname)) return null; const k = location.hash.slice(1); history.replaceState(null, '', '/'); return k; })();
const askPassword = who => wa(`Hi ${BRAND}, please send me the private link to set my password. My account: ${who}`);
const localPhone = p => { const d = String(p || '').replace(/\D/g, ''); return d.length >= 10 ? '0' + d.slice(-10) : ''; };

/* Direct links: /signup (or /new-user, /register), /company, /login, /my-orders, /issues and /issues/<Issue ID> (issues.jsx), /products/<slug> (products-config.js). The address follows the view so links can be shared. */
const SIGNUP_PATH = /^\/(signup|new-user|register)\/?$/i;
/* /company = order for a registered company, /company/new = register one. Links shared before 4.30 (/signup?type=company, ?type=new-company) are changed to these. */
const COMPANY_PATH = /^\/company(\/new)?\/?$/i;
try {
  const u = new URL(location.href), t = u.searchParams.get('type') || '';
  if (SIGNUP_PATH.test(u.pathname) && /^(vendor|(new-)?company|wholesale)$/i.test(t)) { u.searchParams.delete('type'); history.replaceState(null, '', (/^new-/i.test(t) ? '/company/new' : '/company') + u.search + u.hash); }
} catch (e) {}
const ORDERS_PATH = /^\/my-orders\/?$/i;
const PRODUCT_PATH = /^\/products(?:\/([^/]*))?\/?$/i;
const pathSlug = () => { const m = location.pathname.match(PRODUCT_PATH), s = m && String(m[1] || '').toLowerCase(); return s && Object.hasOwn(productsConfig, s) ? s : ''; };
const pathView = () => SIGNUP_PATH.test(location.pathname) || COMPANY_PATH.test(location.pathname) ? 'new' : pathSlug() ? 'product' : ORDERS_PATH.test(location.pathname) && readSession() ? 'account' : ISSUES_PATH.test(location.pathname) ? 'issues' : 'home';
const VIEW_PATH = { new: '/signup', account: '/my-orders', home: '/' };

/** A refreshed account keeps every row that didn't change as the same object, so only changed rows are drawn again. */
const sameData = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
function mergeAcc(old, fresh) {
  if (!old || !fresh || old.customer.cid !== fresh.customer.cid) return fresh;
  const out = { ...fresh };
  Object.keys(fresh).forEach(k => {
    const a = old[k], b = fresh[k];
    if (sameData(a, b)) out[k] = a;
    else if (Array.isArray(a) && Array.isArray(b)) out[k] = b.map((x, i) => sameData(a[i], x) ? a[i] : a.find(y => sameData(y, x)) || x);
  });
  return out;
}
/** Index.html starts this request before the page's script has loaded (window.ORBIX_ACC); it is used once, then asked again. */
function lookupByCid(cid) {
  const early = window.ORBIX_ACC; window.ORBIX_ACC = null;
  return early && early.cid === cid ? early.res.catch(() => run('lookupCustomer', cid, 'cid')) : run('lookupCustomer', cid, 'cid');
}

/** Products, reviews and Live Orders that came inside the page (storePage in app.js), with their fingerprints */
const BOOT = window.ORBIX_BOOT && Array.isArray(window.ORBIX_BOOT.catalog) ? window.ORBIX_BOOT : null;

/* ------------------------------ app ------------------------------ */
function App() {
  const [saved, setCatalog] = useState(BOOT ? BOOT.catalog : null);
  const catalog = useMemo(() => saved && sortProducts(saved.map(storePlans)), [saved]);
  const [catErr, setCatErr] = useState('');
  const [cat, setCat] = useState('all');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState({});                 // productId → chosen plan index
  const [opts, setOpts] = useState({});               // productId → { seats, on } chosen for it; null patch = back to the start
  const onOpts = useCallback((id, x) => setOpts(s => ({ ...s, [id]: x ? { ...s[id], ...x } : undefined })), []);
  const [view, setView] = useState(pathView);
  const [slug, setSlug] = useState(pathSlug);         // which product page is open (view 'product')
  const [issue, setIssue] = useState(() => { takeIssueLink(); return pathIssue(); });   // which conversation is open (view 'issues'); '' = the Issue Tracker page
  const [acc, setAcc] = useState(null);
  const [accErr, setAccErr] = useState('');           // My Orders could not be loaded (shown with a Try again button)
  const direct = useRef(view === 'account');          // opened straight on /my-orders: no page change to animate
  const [me, setMe] = useState(readSession);          // signed-in customer { cid, name, avatar } (persists in localStorage)
  const [myCid, setMyCid] = useState(() => (readSession() || {}).cid || '');
  const [reviews, setReviews] = useState(BOOT && BOOT.reviews || { count: 0, average: 0, items: [] });
  const [sales, setSales] = useState(BOOT && BOOT.sales || { orders: 0, customers: 0, items: [] });   // Live Sales feed (#live)
  const [cidOpen, setCidOpen] = useState(false);
  const [loginThen, setLoginThen] = useState('');     // 'orders' → open My Orders after signing in; 'stay' → leave the page as it is
  const [loginFor, setLoginFor] = useState(null);     // { who, by, at }: opens straight at that account's code step (a new account) or its forgotten password
  const [pw, setPw] = useState(PW_KEY == null ? null : { token: PW_KEY });   // the Password window: { token } from a private link, { fresh } right after a login code, or {}
  const [order, setOrder] = useState(null);           // { p, plan }
  const [reviewOpen, setReviewOpen] = useState(false);
  const [regPreset, setRegPreset] = useState(null);   // { productId, plan } when coming from an order
  const [detail, setDetail] = useState(null);         // product shown in the details sheet
  const [sheet, setSheet] = useState('');             // productId whose Plan Details pop-up is open
  const closeSheet = useCallback(() => setSheet(''), []);
  const [stale, setStale] = useState(false);          // a newer version of the store is live
  const viewRef = useRef(view); viewRef.current = view;
  const opened = useRef(false);                       // the hero's entrance plays when the site opens, not each time someone comes back to the store
  if (view !== 'home') opened.current = true;

  useReveal();
  const loadCatalog = useCallback(() => run('getCatalog').then(setCatalog, e => setCatErr(errMsg(e))), []);
  const loadReviews = useCallback(() => run('getReviews').then(setReviews, () => {}), []);
  const loadSales = useCallback(() => fetch('/api/live-sales', { cache: 'no-store' }).then(r => r.json()).then(d => { if (d && d.ok) setSales(d); }, () => {}), []);
  useEffect(() => { if (BOOT) return; loadCatalog(); loadReviews(); loadSales(); }, [loadCatalog, loadReviews, loadSales]);

  /* Views. Links to #sections go back to the store first. */
  const quick = useRef(false);                        // the store opens at once after signing out, without the page transition
  const goHome = useCallback((hash) => {
    const behavior = viewRef.current === 'home' ? 'smooth' : 'instant';   // coming from another page there is nothing to scroll past
    direct.current = false; quick.current = false; setView('home');
    requestAnimationFrame(() => {
      const el = hash && hash.length > 1 ? document.querySelector(hash) : null;
      if (el) el.scrollIntoView({ behavior }); else window.scrollTo({ top: 0, behavior });
    });
  }, []);
  const showView = useCallback(v => { direct.current = false; setView(v); window.scrollTo(0, 0); }, []);
  /* A product with its own page opens it; the others open the details window. Coming back with the browser's Back button returns to
     the same place on the store. */
  const homeY = useRef(0);
  const openDetail = useCallback(p => {
    const path = productPath(p.name);
    if (!path) return setDetail(p);
    homeY.current = window.scrollY; setSlug(path.split('/').pop()); showView('product');
  }, [showView]);
  const openIssues = useCallback(id => { setIssue(typeof id === 'string' ? id : ''); showView('issues'); }, [showView]);
  const myPhone = acc ? localPhone(acc.customer.whatsapp) : '';
  const myCo = useMemo(() => acc && acc.customer.company ? { cid: acc.customer.cid, name: acc.customer.name, orders: ordersOf(acc.requests.concat(acc.history || [])) } : null, [acc]);
  const [news, chatNews] = useIssueNews(view === 'issues', myPhone);   // unread replies: dots in the menus
  const [accTab, setAccTab] = useState('subs');
  const accOpen = useRef(false); accOpen.current = !!acc;
  const meRef = useRef(me); meRef.current = me;
  const openLogin = useCallback((then) => { setLoginThen(then === 'orders' ? 'orders' : ''); setLoginFor(null); setCidOpen(true); }, []);
  /* Signing in after sign-up counts as a login: with codes on, the new email is confirmed first. */
  const confirmNew = useCallback(cid => { clearSession(); setMe(null); setLoginThen('stay'); setLoginFor({ who: cid, by: 'cid', at: 'code' }); setCidOpen(true); }, []);
  const openPassword = useCallback(() => setPw({}), []);
  const forgotPassword = useCallback(cid => { setPw(null); setLoginThen('stay'); setLoginFor({ who: cid, by: 'cid', at: 'forgot' }); setCidOpen(true); }, []);
  const openRegister = useCallback(preset => { setRegPreset(preset && preset.productId ? preset : null); setOrder(null); setDetail(null); setCidOpen(false); showView('new'); }, [showView]);
  const onOrder = useCallback((p, plan) => { setDetail(null); setSheet(''); setOrder({ p, plan }); }, []);
  const onPick = useCallback((id, k) => setSel(s => ({ ...s, [id]: k })), []);
  const onWrite = useCallback(() => setReviewOpen(true), []);

  /* Sign in: the server matches the phone (017…, 88017…, +88017…), CID (with or without CID-, any case) or email. */
  const outs = useRef(0);                             // how many times someone signed out
  const enter = useCallback(a => { setAcc(a); setAccErr(''); setMyCid(a.customer.cid); setMe(saveSession(a.customer)); }, []);
  const signIn = useCallback(async (q, by) => {
    const n = outs.current, a = await run('lookupCustomer', q, by || 'cid');
    if (n !== outs.current) return a;                 // signed out while this was on its way
    enter(a);
    return a;
  }, [enter]);
  /* Load the signed-in customer. My Orders is already open with placeholders meanwhile. An answer that arrives after signing
     out (or as someone else) is dropped. A customer that no longer exists is signed out. */
  const loadAcc = useCallback(async cid => {
    const mine = () => (readSession() || {}).cid === cid;
    setAccErr('');
    try {
      const a = await lookupByCid(cid); if (!mine()) return;
      setAcc(old => mergeAcc(old, a)); setMyCid(a.customer.cid); setMe(saveSession(a.customer));
    } catch (e) {
      if (!mine()) return;
      if (!NOT_FOUND.test(errMsg(e)) && !NEEDS_CODE.test(errMsg(e))) return setAccErr(errMsg(e));
      clearSession(); setMe(null); setAcc(null); setMyCid('');
      if (viewRef.current === 'account') { goHome(''); openLogin('orders'); }
    }
  }, [goHome, openLogin]);
  const signOut = useCallback(() => {
    outs.current++; clearSession(); otpApi('/logout', {}, { keepalive: true }).catch(() => {}); setMe(null); setAcc(null); setAccErr(''); setMyCid('');
    if (viewRef.current === 'account') { goHome(''); quick.current = true; }
    toast('Signed out');
  }, [goHome]);
  const ordering = useRef(false); ordering.current = !!order;
  const onLoggedIn = useCallback((a, withCode, forgot) => {
    if (forgot) setPw({ fresh: true });
    if (loginThen === 'orders' || (withCode && loginThen !== 'stay' && !ordering.current)) { if (loginThen !== 'orders') setAccTab('subs'); showView('account'); }   // after a password or code the profile opens, unless an order is being filled in
    else toast('Welcome back, ' + (firstName(a.customer.name) || a.customer.cid));
  }, [loginThen, showView]);
  const onPassword = useCallback(a => {
    const link = pw && pw.token;
    enter(a); setPw(null); toast('Your password is saved');
    if (link) { setAccTab('subs'); showView('account'); }
  }, [pw, enter, showView]);
  const accErrRef = useRef(''); accErrRef.current = accErr;
  const openMyOrders = useCallback(() => {
    setAccTab('subs');
    if (!meRef.current) return openLogin('orders');
    if (viewRef.current !== 'account') showView('account'); else window.scrollTo(0, 0);
    if (!accOpen.current && accErrRef.current) loadAcc(meRef.current.cid);   // else it is loaded, or on its way since the page opened
  }, [showView, openLogin, loadAcc]);
  /* "View Profile" after an order: the Requests tab with the new order in it. Not signed in = log in first, then the same tab. */
  const openRequests = useCallback(() => {
    setOrder(null); openMyOrders(); setAccTab('req');
    if (meRef.current) loadAcc(meRef.current.cid);
  }, [openMyOrders, loadAcc]);
  const openChat = useCallback(() => { openMyOrders(); setAccTab('chat'); }, [openMyOrders]);

  /* Keep the address in step with the view (back / forward work), and open /login and /my-orders links. */
  const firstNav = useRef(true);
  const unknownProduct = useRef(PRODUCT_PATH.test(location.pathname) && !pathSlug());   // no such page: show all products
  useEffect(() => {
    const want = view === 'product' ? '/products/' + slug : view === 'issues' ? '/issues' + (issue ? '/' + issue : '') : view === 'new' && COMPANY_PATH.test(location.pathname) ? location.pathname : VIEW_PATH[view] || '/';
    if (location.pathname !== want) {
      const first = firstNav.current && (/^\/login\/?$/i.test(location.pathname) || ORDERS_PATH.test(location.pathname));
      if (!first) history[firstNav.current ? 'replaceState' : 'pushState'](null, '', want + location.search);
    }
    firstNav.current = false;
  }, [view, slug, issue]);
  useEffect(() => {
    const onPop = () => {
      const from = viewRef.current, to = pathView();
      direct.current = false; if (to === 'product') setSlug(pathSlug()); if (to === 'issues') { takeIssueLink(); setIssue(pathIssue()); } setView(to);
      if (from === 'product' && to === 'home' && !location.hash) requestAnimationFrame(() => window.scrollTo({ top: homeY.current, behavior: 'instant' }));
    };
    if (unknownProduct.current) goHome('#products');
    window.addEventListener('popstate', onPop);
    if (/^\/login\/?$/i.test(location.pathname)) { history.replaceState(null, '', '/' + location.search); openLogin(); }
    else if (ORDERS_PATH.test(location.pathname) && !meRef.current) { history.replaceState(null, '', '/' + location.search); openMyOrders(); }
    return () => window.removeEventListener('popstate', onPop);
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps

  /* Stay signed in across reloads: re-fetch the account by its CID. */
  useEffect(() => { const s = readSession(); if (s) loadAcc(s.cid); }, [loadAcc]);


  /* Live refresh: a tiny fingerprint every second; data is fetched again only when it changed. Paused while hidden. */
  const accRef = useRef(acc); accRef.current = acc;
  useEffect(() => {
    let last = { products: null, reviews: null, sales: null, config: null, ...(BOOT ? BOOT.v : {}), account: null }, busyNow = false;
    const tick = async () => {
      if (busyNow || document.hidden) return;
      busyNow = true;
      try {
        const cid = accRef.current ? accRef.current.customer.cid : '';
        const v = await fetch('/api/live?cid=' + encodeURIComponent(cid), { cache: 'no-store' }).then(r => r.json());
        if (!v || !v.ok) return;
        if (v.build && BUILD && v.build !== BUILD) {
          // Reload straight away unless the person is filling in a form; then offer a Reload button instead.
          if (viewRef.current !== 'new' && viewRef.current !== 'issues' && !typing() && reloadedFor() !== v.build && !document.querySelector('[role=dialog],dialog[open]')) { try { sessionStorage.setItem('orbix_build', v.build); } catch (e) {} location.reload(); return; }
          setStale(true);
        }
        if (last.config !== null && v.config !== last.config) Object.assign(CFG, await run('getStoreConfig'));   // settings changed: used from the next window or page drawn
        if (last.products !== null && v.products !== last.products) setCatalog(await run('getCatalog'));
        if (last.reviews !== null && v.reviews !== last.reviews) setReviews(await run('getReviews'));
        if (last.sales !== null && v.sales !== last.sales) { const d = await fetch('/api/live-sales', { cache: 'no-store' }).then(r => r.json()); if (d && d.ok) setSales(d); }
        const same = accRef.current && accRef.current.customer.cid === cid;
        if (same && v.account && last.account !== null && v.account !== last.account) { const a = await run('lookupCustomer', cid, 'cid'); setAcc(x => x && x.customer.cid === cid ? mergeAcc(x, a) : x); }
        last = { products: v.products, reviews: v.reviews, sales: v.sales, config: v.config, account: same ? v.account : null };
      } catch (e) { /* offline for a moment: next second */ }
      finally { busyNow = false; }
    };
    if (BOOT) tick();                                 // the page may be a few minutes old: check it right away
    const t = setInterval(tick, 1000);
    const vis = () => { if (!document.hidden) tick(); };
    document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', vis); };
  }, []);

  const navLink = useCallback(hash => e => { e.preventDefault(); goHome(hash); }, [goHome]);
  const toProducts = useMemo(() => navLink('#products'), [navLink]);
  const toStore = useMemo(() => navLink(''), [navLink]);
  const onAvatar = useCallback(a => { setAcc(x => x && { ...x, customer: { ...x.customer, avatar: a } }); setMe(m => m && saveSession({ ...m, avatar: a })); }, []);
  const pageProduct = view === 'product' && catalog ? catalog.find(p => productPath(p.name) === '/products/' + slug) : null;
  const retryAcc = useCallback(() => { if (meRef.current) loadAcc(meRef.current.cid); }, [loadAcc]);

  return (<>
    <Nav onChat={openChat} chatNews={chatNews} onIssues={openIssues} news={news} issues={view === 'issues'} onLink={navLink} live={sales.items.length > 0} me={me} onMyOrders={openMyOrders} onLogin={openLogin} onLogout={signOut} onPassword={openPassword} onRegister={openRegister} />
    {view === 'home' && <main key="home" className={(quick.current ? 'accfade' : 'viewfade') + (opened.current ? ' again' : '')}>
      <Hero catalog={catalog} me={me} onBrowse={toProducts} onMyOrders={openMyOrders} onLogin={openLogin} onRegister={openRegister} onOpen={openDetail} />
      <Products catalog={catalog} err={catErr} cat={cat} setCat={setCat} q={q} setQ={setQ} sel={sel} opts={opts} onPick={onPick}
        onOrder={onOrder} onDetail={openDetail} onOpen={setSheet} open={sheet} cid={me ? me.cid : ''} />
      <LiveSales data={sales} />
      <Reviews data={reviews} onWrite={onWrite} />
      <Why />
    </main>}
    {view === 'product' && <ProductPage key={slug + (pageProduct ? '' : '-wait')} slug={slug} catalog={catalog} siteOf={plansUrl} loading={!catalog && !catErr}
      opts={opts} onOpts={onOpts} chosen={p => (p.plans[sel[p.productId] ?? firstPlan(p)] || {}).name} cid={me ? me.cid : ''} onBack={toProducts} onOrder={onOrder} />}
    {view === 'new' && <Register catalog={catalog || []} preset={regPreset} onBack={navLink('')} onIssue={openIssues} onMyOrders={() => openLogin('orders')} onProfile={openMyOrders}
      onDone={r => { setMyCid(r.cid); setMe(saveSession(r)); signIn(r.cid, 'cid').catch(x => { if (NEEDS_CODE.test(errMsg(x))) confirmNew(r.cid); }); }} onBrowse={toProducts}
      onContinue={pr => { const p = (catalog || []).find(x => x.productId === pr.productId); const plan = p && (p.plans.find(x => x.name === pr.plan && !customPriced(x)) || p.plans.find(x => !customPriced(x)));
        if (p && plan) setOrder({ p, plan }); else toProducts({ preventDefault() {} }); }} />}
    {view === 'account' && me && <Account acc={acc} me={me} err={accErr} direct={direct.current} onRetry={retryAcc} onBack={toStore} onShop={toProducts}
      onAvatar={onAvatar} onReview={onWrite} onLogout={signOut} onPassword={openPassword} tab={accTab} setTab={setAccTab} chatNews={chatNews} co={myCo} onIssue={openIssues} />}
    {view === 'issues' && <Issues id={issue} onOpen={openIssues} onHome={toStore} catalog={catalog} Picker={ProductPicker} phone={myPhone} co={myCo} />}
    <Footer onIssues={openIssues} onLink={navLink} onMyOrders={openMyOrders} onRegister={openRegister} />
    {view !== 'product' && view !== 'issues' && !(view === 'account' && accTab === 'chat') && <AskFab cid={me ? me.cid : ''} />}{/* a product page has its own WhatsApp button; on the Issue Tracker and the personal chat it would cover the messages */}
    {stale && <div className="updbar" role="status"><span>A new version of the store is ready.</span>
      <Button size="sm" variant="filled" onClick={() => location.reload()}>Reload</Button></div>}

    <LoginModal start={loginFor} open={cidOpen} onOpenChange={setCidOpen} onLogin={signIn} onEnter={enter} onDone={onLoggedIn} onRegister={openRegister} />
    <PasswordModal o={pw} acc={acc} me={me} onClose={() => setPw(null)} onForgot={forgotPassword} onDone={onPassword} />
    <PlanSheet p={sheet && view === 'home' && catalog ? catalog.find(p => p.productId === sheet) : null} k={sel[sheet]} opts={opts} onOpts={onOpts} cid={me ? me.cid : ''} onClose={closeSheet} onPick={onPick} onOrder={onOrder} />
    <DetailSheet p={detail} k={detail ? sel[detail.productId] ?? firstPlan(detail) : 0} onClose={() => setDetail(null)} onPick={onPick} onOrder={onOrder} />
    {order && <OrderModal o={opts[order.p.productId]} onOpts={onOpts} key={order.p.productId + order.plan.name + (acc ? acc.customer.cid : '')} order={order} cid={myCid} acc={acc}
      onLogin={() => openLogin()} onLogout={signOut} onProfile={openRequests} onClose={() => setOrder(null)} onRegister={() => openRegister({ productId: order.p.productId, plan: order.plan.name })} />}
    <ReviewModal open={reviewOpen} onOpenChange={setReviewOpen} cid={myCid} />
  </>);
}

/* ------------------------------ light / dark ------------------------------
 * Same key as the admin panel. Follows the device until the person picks one. */
const THEME_KEY = 'orbix_theme';
function useTheme() {
  const [theme, setTheme] = useState(() => document.documentElement.getAttribute('data-theme') || 'light');
  const apply = t => {
    document.documentElement.setAttribute('data-theme', t);
    const m = document.getElementById('themeColor'); if (m) m.content = t === 'dark' ? '#000000' : '#ffffff';
    setTheme(t);
  };
  useEffect(() => {
    const mq = window.matchMedia && matchMedia('(prefers-color-scheme: dark)');
    if (!mq) return;
    const on = e => { let saved = null; try { saved = localStorage.getItem(THEME_KEY); } catch (x) {} if (!saved) apply(e.matches ? 'dark' : 'light'); };
    mq.addEventListener ? mq.addEventListener('change', on) : mq.addListener(on);
    return () => { mq.removeEventListener ? mq.removeEventListener('change', on) : mq.removeListener(on); };
  }, []);
  const toggle = () => { const t = theme === 'dark' ? 'light' : 'dark'; try { localStorage.setItem(THEME_KEY, t); } catch (x) {} apply(t); };
  return [theme, toggle];
}
const SUN = HI.sun;
const MOON = HI.moon;

/* ------------------------------ nav (floating Liquid Glass) ------------------------------ */
const Nav = memo(function Nav({ onChat, chatNews, onIssues, news, issues, onLink, live, me, onMyOrders, onLogin, onLogout, onPassword, onRegister }) {
  const [theme, toggleTheme] = useTheme();
  return (
    <header className="navwrap">
      <Glass className="nav" variant="regular">
        <a className="brand" href="#top" onClick={onLink('')} aria-label="Orbix home"><span className="brandlogo" role="img" aria-label="Orbix" /></a>
        {/* A mouse click or tap doesn't leave the link focused, so a later key press can't mark it; keyboard focus is kept */}
        <nav className="nav-links" aria-label="Main" onClick={e => { const a = e.target.closest('a'); if (a && e.detail > 0) a.blur(); }}>
          <a href="/" onClick={onLink('')}>Home</a>
          <a href="#products" onClick={onLink('#products')}>Products</a>
          {live && <a href="#live" onClick={onLink('#live')}><span className="lv-dot sm" aria-hidden="true" />Live Orders</a>}
          <a href="#reviews" onClick={onLink('#reviews')}>Reviews</a>
          <a href="/issues" aria-current={issues ? 'page' : undefined} onClick={e => { e.preventDefault(); onIssues(); }}>Issue Tracker{news > 0 && <News n={news} />}</a>
        </nav>
        <div className="nav-cta">
          <button type="button" className="theme-btn" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}><Ico d={theme === 'dark' ? SUN : MOON} size={20} /></button>
          <Button size="md" className="nav-orders" onClick={onMyOrders}>My Orders</Button>
          {me ? <ProfileMenu onChat={onChat} chatNews={chatNews} onIssues={onIssues} me={me} onMyOrders={onMyOrders} onPassword={onPassword} onLogout={onLogout} />
            : <><Button size="md" className="nav-login" onClick={() => onLogin()}>Login</Button>
              <Button variant="filled" size="md" className="nav-new" onClick={onRegister}>New User</Button></>}
        </div>
      </Glass>
    </header>);
});

/* Floating "Ask on WhatsApp" pill, bottom-right on every view except product pages. Adds the CID when signed in. */
function AskFab({ cid }) {
  return <a className="askfab" target="_blank" rel="noopener noreferrer" href={askHref('your plans', cid)}
    aria-label="Ask on WhatsApp" title="Ask us anything on WhatsApp"><WaIcon size={20} /><span>Ask<span className="askfab-x"> on WhatsApp</span></span></a>;
}

/* Signed-in pill: avatar + first name, a small flat menu with My Orders and Log out. Esc / outside click closes it. */
function ProfileMenu({ onChat, chatNews, onIssues, me, onMyOrders, onPassword, onLogout }) {
  const [open, setOpen] = useState(false);
  const shown = useLinger(open, 160);
  const box = useRef(null), btn = useRef(null);
  useEffect(() => {
    if (!open) return;
    const down = e => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const key = e => { if (e.key === 'Escape') { setOpen(false); btn.current && btn.current.focus(); } };
    document.addEventListener('pointerdown', down); document.addEventListener('keydown', key);
    const first = box.current && box.current.querySelector('[role=menuitem]'); if (first) first.focus();
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', key); };
  }, [open]);
  const pick = fn => () => { setOpen(false); fn(); };
  const onMenuKey = e => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const items = Array.from(box.current.querySelectorAll('[role=menuitem]')), i = items.indexOf(document.activeElement);
    items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
  };
  const src = me.avatar ? custAvatar(me.avatar) : '';
  return (<div className="pmenu" ref={box}>
    <button type="button" ref={btn} className={'ppill' + (open ? ' on' : '')} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)}
      title={me.name ? me.name + ' · ' + me.cid : me.cid}>
      {src ? <img className="ppill-av" src={src} alt="" /> : <span className="ppill-av ini">{initials(me.name || 'C')}</span>}
      <span className="ppill-t">{firstName(me.name) || me.cid}</span>{chatNews > 0 && <News n={chatNews} />}
      <svg className="ppill-chev" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{HI.chevDown.map((d, i) => <path key={i} d={d} />)}</svg>
    </button>
    {shown && <div className="pmenu-card" data-state={open ? 'open' : 'closed'} inert={!open} role="menu" aria-label="Account" onKeyDown={onMenuKey}>
      <div className="pmenu-who"><b>{me.name || 'Customer'}</b><span className="mono">{me.cid}</span></div>
      <button type="button" role="menuitem" onClick={pick(onMyOrders)}><Ico d={I.bag} size={18} />My Orders</button>
      <button type="button" role="menuitem" onClick={pick(onChat)}><Ico d={I.chat} size={18} />Personal chat{chatNews > 0 && <News n={chatNews} />}</button>
      <button type="button" role="menuitem" onClick={pick(onIssues)}><Ico d={I.chat} size={18} />Issue Tracker</button>
      <button type="button" role="menuitem" onClick={pick(onPassword)}><Ico d={LOCK} size={18} />Password</button>
      <button type="button" role="menuitem" onClick={pick(onLogout)}><Ico d={I.logout} size={18} />Log out</button>
    </div>}
  </div>);
}

/* ------------------------------ hero ------------------------------ */
/* Hero product carousel: the middle card is big and in focus, side cards smaller and dimmed; auto-swipes in a loop.
 * Pauses on hover / focus / hidden tab; swipe or drag on touch; tap a side card to bring it to the middle.
 * prefers-reduced-motion: no auto-swipe and no sliding (cards still change on tap / arrows). */
const CAR_MS = 2900;   // each card holds still for 2s in the middle, plus the 0.9s ease-in-out slide
const carFrom = p => { const pl = (p.plans || []).filter(x => !customPriced(x) && Number(x.price) > 0).sort((a, b) => a.price * minSeats(a) - b.price * minSeats(b))[0];
  return pl ? { price: pl.price * minSeats(pl), perSeat: pl.perSeat, months: Number(pl.months) || 1 } : null; };
const carTag = p => { const b = (p.plans || []).map(x => badgeOf(null, x)).find(Boolean); return b || (catKey(p.category) === 'AI' ? 'AI' : catKey(p.category) === 'OTT' ? 'Streaming' : p.category || ''); };
function HeroCarousel({ items, onOpen }) {
  const n = items.length;
  const [cur, setCur] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduce = useMemo(() => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const drag = useRef(null), dragged = useRef(0), prevOff = useRef({});
  const go = d => setCur(c => (c + d + n) % n);
  useEffect(() => {
    if (reduce || paused || n < 2) return;
    const t = setInterval(() => { if (!document.hidden) go(1); }, CAR_MS);
    return () => clearInterval(t);
  }, [reduce, paused, n]);
  if (!n) return null;
  const off = i => { let d = i - cur; if (d > n / 2) d -= n; if (d < -n / 2) d += n; return d; };
  const down = e => { drag.current = { x: e.clientX, moved: false }; };
  const up = e => { const g = drag.current; drag.current = null; if (!g) return; const dx = e.clientX - g.x; if (Math.abs(dx) > 40) { g.moved = true; dragged.current = Date.now(); go(dx < 0 ? 1 : -1); } return g.moved; };
  return (
    <div className={'hcar fade d4' + (reduce ? ' still' : '')} role="region" aria-roledescription="carousel" aria-label="Popular products"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}
      onKeyDown={e => { if (e.key === 'ArrowRight') { e.preventDefault(); go(1); } if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); } }}
      onPointerDown={down} onPointerUp={e => { if (up(e)) e.preventDefault(); }} onPointerCancel={() => { drag.current = null; }}>
      <div className="hcar-track">
        {items.map((p, i) => { const d = off(i), a = Math.abs(d), f = carFrom(p);
          // a card that wraps from one end to the other jumps without sliding across (no flash on the loop)
          const was = prevOff.current[p.productId], jump = was !== undefined && Math.abs(was - d) > 1; prevOff.current[p.productId] = d;
          return (<button type="button" key={p.productId} className={'hcar-card' + (d === 0 ? ' on' : '') + (jump ? ' jump' : '')} data-off={a > 2 ? 'x' : a}
            style={{ '--d': d }} tabIndex={d === 0 ? 0 : -1} aria-hidden={a > 2} aria-label={`${p.name}: view plans`}
            onClick={() => { if (Date.now() - dragged.current < 350) return; setCur(i); onOpen(p); }}>
            <span className="hc-top"><ProductLogo name={p.name} image={p.image} />{carTag(p) && <span className="hc-tag">{carTag(p)}</span>}</span>
            <span className="hc-name">{p.name}</span>
            <span className="hc-price">{f ? <>Starting from <b>{money(f.price)}</b>{f.months === 1 ? ' /mo' : f.months % 12 === 0 ? ` / ${f.months / 12} year${f.months > 12 ? 's' : ''}` : ` / ${f.months} months`}</> : <span className="hc-ask">Ask for price</span>}</span>
          </button>); })}
      </div>
      <div className="hcar-dots" role="tablist" aria-label="Choose product">
        {items.map((p, i) => <button type="button" key={p.productId} role="tab" aria-selected={i === cur} aria-label={p.name} className={i === cur ? 'on' : ''} onClick={() => setCur(i)} />)}
      </div>
    </div>);
}

const Hero = memo(function Hero({ catalog, me, onBrowse, onMyOrders, onLogin, onRegister, onOpen }) {
  const icons = useMemo(() => {
    const seen = new Set();
    // Carousel order: Claude (Pro, not Team) first and in the middle on load, then ChatGPT, then Netflix, then the rest
    const FIRST = [p => /claude/i.test(p.name) && !/team/i.test(p.name), p => /chatgpt|\bgpt\b/i.test(p.name), p => /netflix/i.test(p.name)];
    const rank = p => { const i = FIRST.findIndex(f => f(p)); return i < 0 ? FIRST.length : i; };
    return (catalog || []).map((p, i) => [p, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(x => x[0]).filter(p => { const k = brandKey(p); if (seen.has(k)) return false; seen.add(k); return p.orderable !== false || (p.plans || []).length; }).slice(0, 12);
  }, [catalog]);
  return (
    <section className="hero shell" id="top">
      <span className="badge-line fade d1"><Ico d={I.shield} size={15} />One Place. Endless Possibilities.</span>
      <h1 className="fade d2 hero-h"><span className="h-a">Enter the premium</span><span className="h-b">universe.</span></h1>
      <div className="actions fade d4">
        <Button variant="filled" size="lg" onClick={onBrowse}>Browse Plans</Button>
        {me ? <Button size="lg" onClick={onMyOrders}>My Orders</Button>
          : <Button size="lg" onClick={() => onLogin()}>Existing Customer Login</Button>}
      </div>
      {me ? <div className="newline fade d4">Signed in as <b>{me.name || me.cid}</b> · <span className="mono">{me.cid}</span></div>
        : <div className="newline fade d4">New here? <a href="/signup" onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); onRegister(); }}>Create your account</a></div>}
      {icons.length > 0 && <>
        <div className="hcar-head fade d4"><h2>Most Popular Items</h2><p>Top-selling AI &amp; streaming plans chosen by our customers.</p></div>
        <HeroCarousel items={icons} onOpen={onOpen || onBrowse} />
      </>}
      <div className="portals" data-reveal="">
        <button className="portal" type="button" onClick={onRegister}>
          <span className="pi"><Ico d={I.userPlus} size={28} /></span><span className="pt">New User</span>
          <span className="pd">Register once, get your Customer ID (CID) instantly and send your first request.</span>
          <span className="go">Register <Ico d={I.arrow} size={14} sw={2} /></span></button>
        <button className="portal" type="button" onClick={onMyOrders}>
          <span className="pi"><Ico d={I.card} size={28} /></span><span className="pt">Existing User</span>
          <span className="pd">Check active subscriptions, expiry dates, invoices and request status with your CID.</span>
          <span className="go">Check my account <Ico d={I.arrow} size={14} sw={2} /></span></button>
      </div>
    </section>);
});

/* Dropdowns with a floating list: product (search, groups, logos) and plan (price on the right).
 * One open/close hook for both: closes on an outside tap, on leaving with Tab, and on Escape (focus goes back to the button). */
function useDrop() {
  const [open, setOpen] = useState(false);
  const box = useRef(null), btn = useRef(null);
  useEffect(() => {
    if (!open) return;
    const out = e => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', out, true); document.addEventListener('focusin', out);
    return () => { document.removeEventListener('pointerdown', out, true); document.removeEventListener('focusin', out); };
  }, [open]);
  // a list that opens past the bottom of the screen is scrolled into view
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => { const p = box.current && box.current.querySelector('.dd-pop'), over = p ? p.getBoundingClientRect().bottom + 16 - innerHeight : 0;   // after the current row was shown, which would cancel it
      if (over > 0) window.scrollBy({ top: Math.min(over, box.current.getBoundingClientRect().top - 110), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }, 60);
    return () => clearTimeout(t);
  }, [open]);
  const close = () => { setOpen(false); btn.current && btn.current.focus({ preventScroll: true }); };
  return { open, setOpen, close, box, btn };
}
const SEARCH = ["m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z"];   // Heroicons magnifying-glass
const showRow = id => { const el = document.getElementById(id); el && el.scrollIntoView({ block: 'nearest' }); };
/** Arrow / Home / End move the highlighted row; returns the new index, or -1 for any other key */
const stepRow = (e, i, n) => { const j = !n ? -1 : e.key === 'ArrowDown' ? (i + 1) % n : e.key === 'ArrowUp' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1; if (j >= 0) e.preventDefault(); return j; };
const Tick = () => <svg className="dd-tick" viewBox="0 0 20 20" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" d="m4.5 10.5 3.5 3.5 7.5-8" /></svg>;

/** Searchable product dropdown, grouped by category. items = [{key, name, image, category}] */
function ProductPicker({ id, labelId, items, value, onPick }) {
  const { open, setOpen, close, box, btn } = useDrop();
  const [q, setQ] = useState(''), [act, setAct] = useState(0);
  const cur = items.find(p => p.key === value);
  const s = q.trim().toLowerCase();
  const groups = useMemo(() => groupProducts(items).map(g => ({ label: g.label, items: s ? g.items.filter(p => productMatch(p, g.label, s)) : g.items })).filter(g => g.items.length), [items, s]);
  const flat = groups.flatMap(g => g.items), on = flat[Math.min(act, flat.length - 1)];
  const show = () => { setQ(''); const f = groupProducts(items).flatMap(g => g.items), i = Math.max(0, f.findIndex(p => p.key === value)); setAct(i); setOpen(true); setTimeout(() => showRow(id + '-o' + i), 0); };
  const pick = p => { close(); if (p && p.key !== value) onPick(p.key); };
  const key = e => {
    if (e.key === 'Enter') { e.preventDefault(); if (on) pick(on); return; }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    if ((e.key === 'Home' || e.key === 'End') && q) return;   // move the text cursor instead
    const j = stepRow(e, flat.indexOf(on), flat.length); if (j >= 0) { setAct(j); showRow(id + '-o' + j); }
  };
  let k = -1;
  return (<div className={'dd' + (open ? ' open' : '')} ref={box}>
    <button type="button" className="dd-btn" id={id} ref={btn} aria-haspopup="listbox" aria-expanded={open} aria-labelledby={labelId + ' ' + id}
      onClick={() => open ? close() : show()} onKeyDown={e => { if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); show(); } }}>
      {cur ? <><ProductLogo name={cur.name} image={cur.image} size={28} /><span className="dd-main"><b>{cur.name}</b></span></> : <span className="dd-main muted">Select a product</span>}<Chev /></button>
    {open && <div className="dd-pop">
      <div className="dd-search"><Ico d={SEARCH} size={18} sw={1.8} /><input autoFocus type="text" role="combobox" aria-expanded="true" aria-controls={id + '-list'} aria-autocomplete="list" aria-label="Search products"
        aria-activedescendant={on ? id + '-o' + flat.indexOf(on) : undefined} placeholder="Search products..." autoComplete="off" spellCheck={false} value={q} onChange={e => { setQ(e.target.value); setAct(0); }} onKeyDown={key} /></div>
      <div className="dd-list" role="listbox" id={id + '-list'} aria-labelledby={labelId}>
        {groups.map(g => <div role="group" aria-label={g.label} key={g.label}><div className="dd-gh" aria-hidden="true">{g.label}</div>
          {g.items.map(p => { const i = ++k, sel = p.key === value; return <div key={p.key} id={id + '-o' + i} role="option" aria-selected={sel} className={'dd-opt' + (sel ? ' on' : '') + (p === on ? ' act' : '')}
            onMouseDown={e => e.preventDefault()} onMouseMove={() => { if (i !== act) setAct(i); }} onClick={() => pick(p)}><ProductLogo name={p.name} image={p.image} size={28} /><span className="dd-main">{p.name}</span>{sel && <Tick />}</div>; })}</div>)}
        {!flat.length && <div className="dd-none" role="status">No products match “{q.trim()}”.</div>}
      </div></div>}
  </div>);
}

/** Plan dropdown: name and length on the left, price lined up on the right */
const planText = pl => ({ name: pl.key === 'ask' ? 'Company quote' : pl.type || pl.name,
  sub: [pl.months ? durText(pl.months) : '', pl.perSeat ? `min ${pl.minSeats || 2} seats` : ''].filter(Boolean).join(' · '),
  price: pl.asked ? 'Requested' : pl.ask ? 'On request' : money(pl.price) + (pl.perSeat ? ' / seat' : '') });
function PlanPicker({ id, labelId, plans, value, onPick }) {
  const { open, setOpen, close, box, btn } = useDrop();
  const [act, setAct] = useState(0);
  const at = Math.max(0, plans.findIndex(p => p.key === value)), t = planText(plans[at]);
  const show = () => { setAct(at); setOpen(true); setTimeout(() => showRow(id + '-o' + at), 0); };
  const pick = p => { close(); if (p && p.key !== value) onPick(p.key); };
  const key = e => {
    if (!open) { if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); show(); } return; }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(plans[act]); return; }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (e.key === 'Tab') { setOpen(false); return; }
    const j = stepRow(e, act, plans.length); if (j >= 0) { setAct(j); showRow(id + '-o' + j); }
  };
  return (<div className={'dd dd-plan' + (open ? ' open' : '')} ref={box}>
    <button type="button" className="dd-btn" id={id} ref={btn} role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={id + '-list'} aria-labelledby={labelId + ' ' + id}
      aria-activedescendant={open ? id + '-o' + act : undefined} onClick={() => open ? close() : show()} onKeyDown={key}>
      <span className="dd-main"><b>{t.name}</b>{t.sub && <small>{t.sub}</small>}</span><span className="dd-price">{t.price}</span><Chev /></button>
    {open && <div className="dd-pop"><div className="dd-list" role="listbox" id={id + '-list'} aria-labelledby={labelId}>
      {plans.map((p, i) => { const x = planText(p), sel = p.key === value; return <div key={p.key} id={id + '-o' + i} role="option" aria-selected={sel} className={'dd-opt' + (sel ? ' on' : '') + (i === act ? ' act' : '')}
        onMouseDown={e => e.preventDefault()} onMouseMove={() => { if (i !== act) setAct(i); }} onClick={() => pick(p)}>
        <span className="dd-main"><b>{x.name}</b>{x.sub && <small>{x.sub}</small>}</span><span className="dd-price">{x.price}</span><span className="dd-radio" aria-hidden="true">{sel && <Tick />}</span></div>; })}
    </div></div>}
  </div>);
}
function Chev() {
  return <svg className="selchev" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{HI.chevDown.map((d, i) => <path key={i} d={d} />)}</svg>;
}

/* ------------------------------ products ------------------------------ */
const Products = memo(function Products({ catalog, err, cat, setCat, q, setQ, sel, onPick, onOrder, onDetail, onOpen, open, cid, opts }) {
  const all = catalog || [];
  const n = k => all.filter(p => k === 'all' || catKey(p.category) === k).length;
  const ql = q.trim().toLowerCase();
  const list = all.filter(p => (cat === 'all' || catKey(p.category) === cat) &&
    (!ql || (p.name + ' ' + (p.description || '') + ' ' + (p.category || '')).toLowerCase().includes(ql)));
  return (
    <section className="sec gray" id="products">
      <div className="shell">
        <div data-reveal=""><p className="kicker">Products</p>
        <h2 className="h">Plans &amp; pricing <span className="live" title="Prices and products update automatically"><i />Live</span></h2>
        <p className="lead">Exact prices in BDT. Pick a plan and tap Subscribe now. We confirm on WhatsApp and send your invoice.</p></div>
        <div className="toolbar" data-reveal="">
          <SegmentedControl className="segs" aria-label="Category" value={cat} onValueChange={setCat} size="lg"
            items={[['all', 'All'], ['AI', 'AI'], ['OTT', 'OTT']].map(([v, l]) => ({ value: v, label: <span className="seglabel">{l}<small>{n(v)}</small></span> }))} />
          <SearchField className="searchf" size="lg" placeholder="Search products" aria-label="Search products" value={q} onValueChange={setQ} />
        </div>
        <div className="pgrid">
          {err ? <div className="empty">{err}</div>
            : !catalog ? [0, 1, 2, 3].map(i => <div key={i} className="ph-card" />)
            : list.length ? list.map(p => <ProductCard key={p.productId} p={p} k={Math.min(sel[p.productId] ?? firstPlan(p), Math.max(0, p.plans.length - 1))}
                onPick={onPick} onOrder={onOrder} onDetail={onDetail} onOpen={onOpen} away={open === p.productId} cid={cid} o={opts[p.productId]} />)
            : <div className="empty">No products match. <a href="#" onClick={e => { e.preventDefault(); setQ(''); setCat('all'); }}>Show all products</a> or message us on WhatsApp.</div>}
        </div>
      </div>
    </section>);
});
/* Product details: a Glisse sheet with the description, every plan and Order */
function DetailSheet({ p, k, onClose, onPick, onOrder }) {
  const last = useRef(p); if (p) last.current = p;
  const x = p || last.current;
  if (!x) return null;
  const kk = Math.min(k, Math.max(0, x.plans.length - 1)), pl = x.plans[kk];
  return (
    <Sheet open={!!p} onOpenChange={o => { if (!o) onClose(); }} title={productTitle(x.name)} closeButton handle>
      <div className="dsheet">
        <div className="osum"><ProductLogo name={x.name} image={x.image} /><div><b>{productTitle(x.name)}</b><div className="muted small">{catKey(x.category) === 'AI' ? 'AI' : (x.category || 'OTT')}</div></div>
          {pl && <div className="oprice">{customPriced(pl) ? <AskChip about={planAbout(x, pl)} /> : money(pl.price * minSeats(pl))}</div>}</div>
        {x.description && <p className="dtext">{x.description}</p>}
        {x.plans.length ? <>
          <div className="flabel">Plans</div>
          <div className="plans" role="radiogroup" aria-label={'Plans for ' + x.name}>
            {x.plans.map((y, i) => <PlanRow key={i} p={x} x={y} on={i === kk} onPick={() => onPick(x.productId, i)} />)}
          </div>
          <PlanFeats pl={pl} />
          {pl.perSeat && <div className="muted small">{money(pl.price)} per seat · Min. {minSeats(pl)} seats</div>}
          {customPriced(pl) ? <AskLink about={planAbout(x, pl)} className="btn lg ask-primary">Ask on WhatsApp</AskLink>
            : <Button variant="filled" size="lg" className="wide" onClick={() => onOrder(x, pl)}>Order · {money(pl.price * minSeats(pl))}</Button>}
        </> : <><div className="ask"><b>Price on request</b>Message us for the latest plans and BDT price.</div>
          <AskLink about={x.name} className="btn lg ask-primary">Ask on WhatsApp</AskLink></>}
        {plansUrl(x) && <a className="small" href={plansUrl(x)} target="_blank" rel="noopener noreferrer">Official website ↗</a>}
      </div>
    </Sheet>);
}

/* ------------------------------ live sales (#live) ------------------------------
 * Orders an admin approved in Order Updates (Approve Live). The server sends only
 * { id, customerFullName, product, plan, channel, publishedAt } from GET /api/live-sales; nothing else exists here.
 * App refetches when /api/live's "sales" fingerprint changes (checked every second), so a new approval drops in at the top. */
const LIVE_SHOW = 6;
const LIVE_AVG_DELIVERY = '<10 mins';   // shown as "Avg. Delivery" in the header (owner's stated figure, not computed)
const CH_ICONS = {
  Website: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z" /></svg>,
  WhatsApp: <span className="lv-svg" dangerouslySetInnerHTML={{ __html: WA_SVG }} />,
  Facebook: <span className="lv-svg" dangerouslySetInnerHTML={{ __html: INV_ICONS.fb }} />,
};
function ago(iso, now) {
  const t = Date.parse(iso); if (!t) return '';
  const s = Math.max(0, (now - t) / 1000);
  if (s < 60) return 'Just now';
  const m = Math.floor(s / 60); if (m < 60) return m + (m === 1 ? ' min ago' : ' mins ago');
  const h = Math.floor(m / 60); if (h < 24) return h + (h === 1 ? ' hour ago' : ' hours ago');
  const d = Math.floor(h / 24); if (d < 30) return d + (d === 1 ? ' day ago' : ' days ago');
  const mo = Math.floor(d / 30); return mo < 12 ? mo + (mo === 1 ? ' month ago' : ' months ago') : Math.floor(mo / 12) + (mo < 24 ? ' year ago' : ' years ago');
}
const planPill = x => { const pl = String(x.plan || '').replace(/\s*·\s*1 month$/i, '').trim();   // "Netflix · TV", longer terms stay ("· 3 months")
  return pl && pl.toLowerCase() !== String(x.product || '').toLowerCase() ? x.product + ' · ' + pl : x.product; };

const planOnly = x => String(x.plan || '').replace(/\s*·\s*\d+(\.\d+)?\s*(months?|days?|years?)$/i, '').trim();
const DHAKA_DAY = { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' };
function deliveredDay(iso, now) {             // a day, never a clock time: "Mon, 29 Dec 2026", "2 days ago"
  const t = Date.parse(iso); if (!t) return null;
  const key = d => new Date(d).toLocaleDateString('en-CA', DHAKA_DAY);
  const days = Math.round((Date.parse(key(now)) - Date.parse(key(t))) / 864e5);
  return { day: new Date(t).toLocaleDateString('en-GB', { timeZone: 'Asia/Dhaka', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }),
    rel: days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : days < 30 ? days + ' days ago' : '' };
}
/** Details of one Live Deliveries row. Only what the row already shows plus the plan length: no contact, order number or amount
 *  is ever sent to the page. Demo rows say plainly that they are samples. */
function LiveDetail({ x, onClose }) {
  const [now] = useState(() => Date.now());
  const k = x || LiveDetail.last || {}; if (x) LiveDetail.last = x;
  const d = deliveredDay(k.publishedAt, now), plan = planOnly(k);
  const rows = [
    ['Customer', k.customerName],
    ['Product', productTitle(k.product) || k.product],
    plan && plan.toLowerCase() !== String(k.product || '').toLowerCase() ? ['Plan', plan] : null,
    k.duration ? ['Duration', k.duration] : null,
    ['Order source', <span className={'lv-ch lv-' + String(k.channel).toLowerCase()}>{CH_ICONS[k.channel] || CH_ICONS.Website}{k.channel}</span>],
    ['Status', k.sample ? <span className="lv-sample">Sample</span> : <span className="lv-done"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>Delivered</span>],
    d ? [k.sample ? 'Added' : 'Delivered', <>{d.day}{d.rel && <span className="lv-dim"> · {d.rel}</span>}</>] : null,
  ].filter(Boolean);
  return <Modal open={!!x} onOpenChange={v => { if (!v) onClose(); }} title={k.sample ? 'Sample delivery' : 'Delivery details'}>
    <div className="lvd">
      <div className="lvd-top">
        <ProductLogo name={k.product} />
        <div><b className="lvd-name">{k.customerName}</b><span className="lvd-what">{planPill(k)}</span></div>
      </div>
      {k.sample && <p className="lvd-note lvd-sample" role="note">This is a sample entry that shows how the feed works. It is not a real order.</p>}
      <dl className="lvd-list">{rows.map(([t, v]) => <div key={t}><dt>{t}</dt><dd>{v}</dd></div>)}</dl>
      <p className="lvd-note"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">{HI.shield.map((dd, i) => <path key={i} d={dd} strokeLinecap="round" strokeLinejoin="round" />)}</svg>
        <span>Shown with first name and last initial only. Phone numbers, emails, order numbers and amounts are never shared.</span></p>
    </div>
  </Modal>;
}

const LiveSales = memo(function LiveSales({ data }) {
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const seen = useRef(null);                       // ids already on screen: anything new slides in at the top
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);
  useEffect(() => { setNow(Date.now()); }, [data]);
  const items = data.items || [];
  const fresh = useMemo(() => {
    const prev = seen.current, out = new Set();
    if (prev) items.forEach(x => { if (!prev.has(x.id)) out.add(x.id); });
    seen.current = new Set(items.map(x => x.id));
    return out;
  }, [items]);
  if (!items.length) return null;
  const shown = all ? items : items.slice(0, LIVE_SHOW);
  return (
    <section className="sec lv-sec" id="live" aria-labelledby="live-h">
      <div className="shell">
        <div className="lv-box">
          <div className="lv-head">
            <div>
              <span className="lv-badge"><span className="lv-dot" aria-hidden="true" />LIVE</span>
              <h2 className="h lv-h" id="live-h">Live Deliveries</h2>
              <p className="lv-sub">Real-time verified activations across Bangladesh.</p>
            </div>
            <div className="lv-stats" aria-label="Live sales summary">
              <span><b>{data.orders}</b> {data.orders === 1 ? 'Order' : 'Orders'} Delivered</span>
              <span className="lv-sep" aria-hidden="true">·</span>
              <span><b>{data.customers}</b> {data.customers === 1 ? 'Customer' : 'Customers'} Served</span>
              <span className="lv-sep" aria-hidden="true">·</span>
              <span>Avg. Delivery: <b>{LIVE_AVG_DELIVERY}</b></span>
            </div>
          </div>
          <ul className={'lv-list' + (!all && items.length > LIVE_SHOW ? ' lv-cut' : '')} aria-live="polite" aria-relevant="additions">
            {shown.map(x => (
              <li key={x.id} className={'lv-row' + (fresh.has(x.id) ? ' lv-new' : '')}>
                <ProductLogo name={x.product} />
                <div className="lv-main">
                  <b className="lv-name"><button type="button" className="lv-open" aria-haspopup="dialog" onClick={() => setOpen(x)}
                    aria-label={x.customerName + ', ' + planPill(x) + (x.sample ? ', sample' : '') + ': see details'}>{x.customerName}</button></b>
                  <div className="lv-tags">
                    <span className="lv-pill">{planPill(x)}</span>
                    <span className={'lv-ch lv-' + String(x.channel).toLowerCase()}>{CH_ICONS[x.channel] || CH_ICONS.Website}{x.channel}</span>
                  </div>
                </div>
                <div className="lv-end">
                  <span className="lv-done"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>Delivered</span>
                  <time className="lv-time" dateTime={x.publishedAt}>{ago(x.publishedAt, now)}</time>
                </div>
              </li>))}
          </ul>
          {items.length > LIVE_SHOW && <button type="button" className="lv-more" aria-expanded={all} onClick={() => setAll(v => !v)}>
            {all ? 'Show less ↑' : `See all ${items.length} sales ↓`}</button>}
        </div>
        <LiveDetail x={open} onClose={() => setOpen(null)} />
      </div>
    </section>);
});

/* ------------------------------ reviews ------------------------------ */
const Reviews = memo(function Reviews({ data, onWrite }) {
  const items = data.items || [];
  return (
    <section className="sec" id="reviews">
      <div className="shell">
        <div className="rv-head" data-reveal="">
          <div><p className="kicker">Customer reviews</p>
            <h2 className="h">What customers say.</h2>
            {data.count > 0 && <div className="rv-avg"><b>{Number(data.average).toFixed(1)}</b><Stars n={Math.round(data.average)} size={18} />
              <span className="muted">from {data.count} review{data.count === 1 ? '' : 's'}</span></div>}
          </div>
          <Button variant="filled" size="lg" onClick={onWrite}>Share your experience</Button>
        </div>
        {items.length ? <div className="rv-grid">
          {items.map(r => (
            <figure className="rv-card" key={r.reviewId} data-reveal="" data-stagger="">
              <Stars n={r.rating} />
              <blockquote>{r.comment}</blockquote>
              <figcaption><span className="rv-av">{initials(r.name)}</span>
                <span><b>{r.name}</b><small>{[r.product, r.date].filter(Boolean).join(' · ')}</small></span></figcaption>
            </figure>))}
        </div> : <div className="rv-empty" data-reveal="">
          <Stars n={5} size={22} />
          <p>Be the first to share your experience. Reviews from Orbix customers show here after a quick check.</p>
        </div>}
      </div>
    </section>);
});

/* ------------------------------ why + about ------------------------------ */
/* Lucide (ISC): wallet, receipt-text, messages-square, as in the owner's reference image */
const WHY_ICONS = {
  wallet: ['M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1', 'M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4'],
  receipt: ['M13 16H8', 'M14 8H8', 'M16 12H8', 'M4 3a1 1 0 0 1 1-1 1.3 1.3 0 0 1 .7.2l.933.6a1.3 1.3 0 0 0 1.4 0l.934-.6a1.3 1.3 0 0 1 1.4 0l.933.6a1.3 1.3 0 0 0 1.4 0l.933-.6a1.3 1.3 0 0 1 1.4 0l.934.6a1.3 1.3 0 0 0 1.4 0l.933-.6A1.3 1.3 0 0 1 19 2a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1 1.3 1.3 0 0 1-.7-.2l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.934.6a1.3 1.3 0 0 1-1.4 0l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-1.4 0l-.934-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-.7.2 1 1 0 0 1-1-1z'],
  chats: ['M16 10a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 14.286V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z', 'M20 9a2 2 0 0 1 2 2v10.286a.71.71 0 0 1-1.212.502l-2.202-2.202A2 2 0 0 0 17.172 19H10a2 2 0 0 1-2-2v-1'],
};
/* Referral program: one Refer ID per customer (Code.gs REFERRAL PROGRAM). Lucide icons (ISC). */
const REF_PCT = Number(CFG.referralPct) || 5;
const REF_I = {
  gift: ['M4 8h16a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z', 'M12 8v13', 'M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7', 'M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5'],
  copy: ['M10 8h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2z', 'M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2'],
  check: ['M20 6 9 17l-5-5'],
  ticket: ['M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z', 'M13 5v2', 'M13 17v2', 'M13 11v2'],
  share: ['M12 2v13', 'm16 6-4-4-4 4', 'M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8'],
};
/** The server works the discount out again; this is only what the page shows. */
const promoCutOf = (promo, price) => promoOff({ promoPct: promo.pct, promoDiscount: promo.amount }, Number(price) || 0);
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) { toast('Could not copy. Press and hold to copy it.'); return false; }
}
function useCopied() {
  const [on, setOn] = useState(false); const t = useRef(0);
  useEffect(() => () => clearTimeout(t.current), []);
  return [on, async text => { if (!(await copyText(text))) return; setOn(true); clearTimeout(t.current); t.current = setTimeout(() => setOn(false), 1800); }];
}
/** The whole pill copies the code: a Refer ID or a coupon */
function ReferPill({ id, big, what = 'Refer ID' }) {
  const [on, copy] = useCopied();
  return <button type="button" className={'refpill' + (big ? ' big' : '') + (on ? ' on' : '')} onClick={() => copy(id)} aria-label={`Copy ${what} ${id}`}>
    <span className="mono">{id}</span><Ico d={on ? REF_I.check : REF_I.copy} size={big ? 18 : 14} sw={2} /><span className="refpill-ok" role="status">{on ? 'Copied!' : ''}</span></button>;
}
/** r = null while the account loads: same card, placeholders for the code and the numbers */
const ReferCard = memo(function ReferCard({ r }) {
  const share = async () => {
    const text = `Use my Orbix Store BD Refer ID (${r.code}) on the website to get ${REF_PCT}% off your first order!`;
    const url = CFG.siteUrl || location.origin;
    if (navigator.share) { try { await navigator.share({ title: BRAND, text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    if (await copyText(text + ' ' + url)) toast('Invite message copied');
  };
  return (
    <section className="card refcard" aria-labelledby="refT">
      <div className="refcard-l"><h3 id="refT"><Ico d={REF_I.gift} size={20} />Refer &amp; Earn</h3>
        <p className="muted">Share your Refer ID with friends, family, or anyone. They get {REF_PCT}% off their first website order, and you get {REF_PCT}% off your next one after their order is paid.</p>
        <div className="refcard-a">{r ? <ReferPill id={r.code} big /> : <Sk w={136} h={52} r={12} />}<Btn disabled={!r} onClick={share}><Ico d={REF_I.share} size={16} sw={2} />Share</Btn></div>
        <p className="refnote muted">Note: Referral discounts apply only to orders placed on the website.</p></div>
      <dl className="refstats">
        <div><dt>Successful referrals</dt><dd>{r ? r.successful : <Sk w={28} h={22} />}</dd>{r && r.pending > 0 && <span className="muted small">{r.pending} waiting for payment</span>}</div>
        <div><dt>{REF_PCT}% off next order</dt><dd className={r && r.rewards ? 'pos' : ''}>{!r ? <Sk w={96} h={22} /> : r.rewards ? r.rewards + ' ready' : 'None yet'}</dd>
          <span className="muted small">{r && r.rewards ? 'Use one per order on the website' : 'Earn one for each person who orders on the website'}</span></div>
      </dl>
    </section>);
});
/** My Orders: this customer's own coupons (list = lookupCustomer.coupons). Nothing is shown when there are none. */
const CouponStrip = memo(function CouponStrip({ list }) {
  if (!list || !list.length) return null;
  return (
    <section className="card cpnstrip" aria-labelledby="cpnT">
      <h3 id="cpnT"><Ico d={REF_I.ticket} size={20} />Available Coupons</h3>
      <ul>{list.map(c => {
        const rules = [c.products.length > 0 && c.products.join(', ') + ' only', c.minOrder > 0 && 'Min. order ' + money(c.minOrder), c.expiryDate && 'Until ' + niceDate(c.expiryDate)].filter(Boolean);
        return <li key={c.code}><ReferPill id={c.code} what="coupon" /><b className="pos">{c.type === 'percent' ? c.value + '%' : money(c.value)} OFF</b>
          {rules.length > 0 && <span className="muted small">{rules.join(' · ')}</span>}</li>; })}</ul>
    </section>);
});
/** Small label on an order or invoice that had a discount */
const PromoTag = ({ type, coupon }) => <span className="reftag"><Ico d={type === 'coupon' ? REF_I.ticket : REF_I.gift} size={12} sw={2} />
  {type === 'coupon' ? 'Coupon ' + coupon : `${REF_PCT}% ${type === 'reward' ? 'referral reward' : 'referral discount'}`}</span>;
/** Subtotal → discount → payment charge → final total */
const PROMO_NAME = { reward: 'Referral reward', code: 'Referral discount', coupon: 'Coupon discount' };
const RefBill = ({ price, addons, discount, type, pct, code, method, fee, total }) => <div className="refbill" aria-live="polite">
  <div><span>Subtotal</span><span>{money(price)}</span></div>
  <div className="pos"><span>{PROMO_NAME[type]}{type === 'coupon' && code ? ' ' + code : ''}{pct ? ` (−${pct}%)` : ''}</span><span>−{money(discount)}</span></div>
  {addons.map(x => <div key={x.key}><span>{x.name}</span><span>{money(x.price)}</span></div>)}
  {fee > 0 && <div><span>{pmLabel(method)} charge ({chargeText(methodOf(method).fee, methodOf(method).flat)})</span><span>{money(fee)}</span></div>}
  <div className="t"><span>Final total</span><span>{money(total)}</span></div></div>;
const Why = memo(function Why() {
  const cards = [
    [I.shield, 'Authentic & Reliable', 'Enjoy genuine AI and OTT subscriptions with reliable access and professional activation. No cracked accounts or compromised credentials.'],
    [WHY_ICONS.wallet, 'Local Payments, Global Access', 'No international, dual-currency, or multi-currency card required. Simply pay in BDT through bank transfer or bKash.'],
    [WHY_ICONS.receipt, 'Transparent Pricing', 'Clear pricing, upfront disclosure of any applicable charges, and an invoice with every purchase. No unexpected costs.'],
    [WHY_ICONS.chats, 'Personalised Customer Support', 'Receive dedicated human assistance through WhatsApp or Messenger, from your initial purchase to subscription renewal.'],
  ];
  return (
    <section className="sec gray" id="why">
      <div className="shell">
        <div data-reveal=""><p className="kicker">Why Orbix</p>
        <h2 className="h">Built on trust, not tricks.</h2></div>
        <div className="why">{cards.map(([d, t, x]) => <div key={t} data-reveal="" data-stagger=""><Ico d={d} size={28} /><h3>{t}</h3><p>{x}</p></div>)}
          <div className="why-ref" data-reveal=""><Ico d={REF_I.gift} size={28} /><div><h3>Refer &amp; Save {REF_PCT}%</h3>
            <p>Share the Refer ID from your profile with friends, family, or anyone. They get {REF_PCT}% off their first website order, and you get {REF_PCT}% off your next one after their order is paid. Referral discounts apply only to orders placed on the website.</p></div></div></div>
      </div>
    </section>);
});
/* Payment methods: the same logo tiles and names as the admin and invoices (Shared.html PM_LOGOS / normalizePaymentMethod).
 * Bank: Heroicons building-library (MIT). bKash: bird from Arcticons by Donnnno (CC BY-SA 4.0) on bKash pink. */
function PayLogo({ method, size = 18 }) {
  const n = normalizePaymentMethod(method);
  return PM_LOGOS[n] ? <span className="pm-ico" style={{ width: size, height: size }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: PM_LOGOS[n] }} /> : null;
}
/** Logo + "Bank" / "bKash". Old values such as EBL or "Eastern Bank (EBL)" show as Bank. */
function PaymentMethodBadge({ method, plain, size }) {
  const n = normalizePaymentMethod(method);
  if (!n) return null;
  return <span className={'pmb' + (plain ? ' pmb-plain' : '')}><PayLogo method={n} size={size} /><span className="pmb-t">{pmLabel(n)}</span></span>;
}
/** Flat two-way chooser: logo, name and its charge. */
function PaymentMethodPicker({ value, onChange }) {
  const cur = normalizePaymentMethod(value);
  return (<div className="pmpick" role="radiogroup" aria-label="Payment method">
    {(CFG.methods || []).map(m => {
      const on = m.name === cur, ch = (m.fee || m.flat) ? '+' + chargeText(m.fee, m.flat) + ' ' + (m.note || 'charge') : 'No extra fee';
      return (<button type="button" key={m.name} role="radio" aria-checked={on} className={'pmopt' + (on ? ' on' : '')} onClick={() => onChange(m.name)}>
        <PayLogo method={m.name} size={28} /><span className="pmopt-t"><b>{pmLabel(m.name)}</b><small>{ch}</small></span>
      </button>);
    })}
  </div>);
}

/* ------------------------------ footer ------------------------------ */
const Footer = memo(function Footer({ onIssues, onLink, onMyOrders, onRegister }) {
  const pd = fn => e => { e.preventDefault(); fn(); };
  const social = [
    ['Messenger', CONTACTS.messenger, INV_ICONS.ms],
    ['Facebook', CONTACTS.facebook, INV_ICONS.fb],
    ['LinkedIn', CONTACTS.linkedin, INV_ICONS.in],
    ['Email', CONTACTS.email ? 'mailto:' + CONTACTS.email : '', INV_ICONS.em],
  ].filter(x => x[1]);
  const year = new Date().getFullYear();
  return (
    <footer className="sfoot">
      <div className="shell">
        <div className="fgrid">
          <div className="fbrand">
            <a className="brand" href="#top" onClick={onLink('')} aria-label="Orbix home"><span className="brandlogo" role="img" aria-label="Orbix" /></a>
            <p>Experience premium digital subscriptions with seamless activation, personalised support, and reliable service across Bangladesh.</p>
            <div className="fsoc">{social.map(([l, h, svg]) =>
              <a key={l} href={h} target={h.startsWith('mailto:') ? undefined : '_blank'} rel="noopener" aria-label={l} title={l}><Html html={svg} className="si" /></a>)}</div>
          </div>
          <div className="fcol"><h4>Shop</h4>
            <a href="#products" onClick={onLink('#products')}>Products</a>
            <a href="#reviews" onClick={onLink('#reviews')}>Reviews</a></div>
          <div className="fcol"><h4>Orbix</h4>
            <a href="#why" onClick={onLink('#why')}>Why Orbix</a>
            <a href="/issues" onClick={pd(onIssues)}>Issue Tracker</a></div>
          <div className="fcol"><h4>Account</h4>
            <a href="#" onClick={pd(onMyOrders)}>My Orders</a>
            <a href="#" onClick={pd(onRegister)}>Create account</a></div>
          <div className="fcol"><h4>We accept</h4>
            <span className="fpay"><PaymentMethodBadge method="Bank" plain size={28} /></span>
            <span className="fpay"><PaymentMethodBadge method="bKash" plain size={28} /></span>
            <span className="fnote">QR code on every invoice</span></div>
        </div>
        <div className="fbot">
          <span className="fcopy">© {year} {BRAND} by {OWNER}. All rights reserved.</span>
          <span className="fglobe"><Ico d={I.globe} size={30} sw={1.2} />
            <span><b>Built in Bangladesh.</b><span>Connected globally.</span></span></span>
        </div>
      </div>
    </footer>);
});

/* ------------------------------ modals ------------------------------ */
const Msg = ({ err, ok }) => err ? <div className="msg err">{err}</div> : ok ? <div className="msg ok">{ok}</div> : null;

const MESSENGER = 'https://m.me/tahasinkabir86';
/* Heroicons phone, identification, envelope */
const ICON_PHONE = ['M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 0 0 2.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 0 1-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 0 0-1.091-.852H4.5A2.25 2.25 0 0 0 2.25 4.5v2.25Z'];
const ICON_ID = ['M15 9h3.75M15 12h3.75M15 15h3.75M4.5 19.5h15a2.25 2.25 0 0 0 2.25-2.25V6.75A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25v10.5A2.25 2.25 0 0 0 4.5 19.5Zm6-10.125a1.875 1.875 0 1 1-3.75 0 1.875 1.875 0 0 1 3.75 0Zm1.294 6.336a6.721 6.721 0 0 1-3.17.789 6.721 6.721 0 0 1-3.168-.789 3.376 3.376 0 0 1 6.338 0Z'];
const ICON_MAIL = ['M21.75 6.75v10.5a2.25 2.25 0 0 1-2.25 2.25h-15a2.25 2.25 0 0 1-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25m19.5 0v.243a2.25 2.25 0 0 1-1.07 1.916l-7.5 4.615a2.25 2.25 0 0 1-2.36 0L3.32 8.91a2.25 2.25 0 0 1-1.07-1.916V6.75'];
const ICON_USER = ['M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z'];
const LOOKUP_BY = {
  cid:   { label: 'CID',   field: 'Customer ID (CID)', ph: 'CID-2601J',       empty: 'Type your CID after CID- (for example 2601J).' },
  phone: { label: 'Phone', field: 'Phone number',      ph: '01XXXXXXXXX',     empty: 'Type the phone number you registered with.' },
  email: { label: 'Email', field: 'Email address',     ph: 'you@example.com', empty: 'Type the email address you registered with.' },
};
/** What was typed in the login box: 'email' | 'phone' | 'cid' | '' (too early to tell). `ok` = complete. "2603" can still become 2603D or
 *  a phone number, so it is only taken as a CID when the form is sent. The server matches a CID with or without CID-, in any case. */
const asciiDigits = v => v.replace(/[০-৯]/g, d => d.charCodeAt(0) - 0x9E6);
function detectLogin(v) {
  v = asciiDigits(v).trim();
  if (v.includes('@')) return { by: 'email', ok: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) };
  if (/^[+\d][\d\s().-]*$/.test(v)) {
    const d = v.replace(/\D/g, '');
    return /^(?:00)?(?:88)?0?1[3-9]\d{8}$/.test(d) ? { by: 'phone', ok: true } : /^[+08]|^1[3-9]\d{3}/.test(v) || d.length > 8 ? { by: 'phone', ok: false } : { by: '', ok: false, maybe: d.length >= 4 ? 'cid' : '' };
  }
  if (/^cid/i.test(v)) return { by: 'cid', ok: /^cid[\s-]*[a-z]{0,4}\d{2,}[a-z]?$/i.test(v) };
  return /^(\d{4,}\s?[a-z]|(demo|comp)\d{2,})$/i.test(v) ? { by: 'cid', ok: true } : { by: '', ok: false };
}
const LOGIN_KIND = {
  phone: { label: 'Phone', icon: ICON_PHONE, bad: 'That phone number is not complete. It has 11 digits, for example 017XXXXXXXX.' },
  cid: { label: 'CID', icon: ICON_ID, bad: 'That CID is not complete. It looks like CID-2603D.' },
  email: { label: 'Email', icon: ICON_MAIL, bad: 'That email address is not complete.' },
};
const WAYS = {
  email: { label: 'Email', to: 'The email saved on your account', sent: 'If this account has an email saved, a 4-digit code is on its way to it. Check your Spam folder too.' },
  phone: { label: 'Phone', to: 'The phone number saved on your account', sent: 'If there is an account with these details, a 4-digit code is on its way to its phone number.' },
  panel: { label: 'Admin panel', to: '', sent: 'Demo: the 4-digit code is shown in the Orbix admin panel.' },
};
const clock = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
/* Heroicons eye, eye-slash */
const EYE = ['M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z', 'M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z'];
const EYE_OFF = ['M3.98 8.223A10.477 10.477 0 0 0 1.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0 1 12 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 0 1-4.293 5.774M6.228 6.228 3 3m3.228 3.228 3.65 3.65m7.894 7.894L21 21m-3.228-3.228-3.65-3.65m0 0a3 3 0 1 0-4.243-4.243m4.242 4.242L9.88 9.88'];
/** Password box with an eye button: an eye while hidden, a crossed-out eye while the password can be seen */
const PwField = ({ id, name, label, value, onChange, auto, hint, bad, inRef, req }) => <div className="field pwf"><label className="flabel" htmlFor={id}>{label}{req && <> <span className="req">*</span></>}</label>
  <PwInput {...{ id, name, value, onChange, auto, bad, inRef }} hint={hint && id + 'Hint'} />{hint && <small id={id + 'Hint'} className="muted">{hint}</small>}</div>;
function PwInput({ id, name, value, onChange, auto, bad, inRef, hint }) {
  const [show, setShow] = useState(false);
  return <div className="pw-in"><input id={id} name={name} ref={inRef} className="tin" type={show ? 'text' : 'password'} value={value} onChange={e => onChange(e.target.value)} autoComplete={auto} maxLength={128}
      autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-invalid={!!bad} aria-describedby={hint} />
    <button type="button" className="pw-eye" aria-label={show ? 'Hide password' : 'Show password'} title={show ? 'Hide password' : 'Show password'} onClick={() => setShow(v => !v)}><Ico d={show ? EYE_OFF : EYE} size={20} /></button></div>;
}
const LOCK = ['M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z'];   // Heroicons lock-closed
const PW_RULE = 'At least 8 characters.';
/** How someone who can't prove who they are gets a password: a private link to the WhatsApp number that is saved on the account */
const AskLinkBox = ({ who, children }) => <><p className="muted">{children} We send a private link to the WhatsApp number saved on your account, so nobody else can choose your password.</p>
  <a className="btn ask-primary wide" target="_blank" rel="noopener" href={askPassword(who)}>Ask for the link on WhatsApp</a></>;

/** Second step of the login for protected accounts: the password, or a 4-digit code when one can reach this account. `at` = 'code' | 'forgot' to start there. */
function LoginProof({ who, by, at, onBack, onRight, onRegister }) {
  const [info, setInfo] = useState(null);              // { password, ways }
  const [step, setStep] = useState(''); const [forgot, setForgot] = useState(at === 'forgot');
  const [val, setVal] = useState(''); const [err, setErr] = useState(''); const [busyNow, setBusy] = useState(false);
  const ref = useRef(null), asked = useRef(false);
  const load = () => { setErr(''); otpApi('/options', { who, by, for: at === 'forgot' ? 'password' : '' }).then(d => { setInfo(d); setStep(at || !d.password ? (d.ways.length ? 'code' : d.password && at === 'code' ? 'pw' : 'ask') : 'pw'); }, x => setErr(errMsg(x))); };
  useEffect(() => { if (asked.current) return; asked.current = true; load(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (step === 'pw' && ref.current) ref.current.focus(); }, [step]);
  const back = <button type="button" className="linkbtn" onClick={onBack}>Use other details</button>;
  const to = (s, f) => { setErr(''); setVal(''); setForgot(!!f); setStep(s); };
  const submit = async e => {
    e.preventDefault();
    if (!val) { setErr('Type your password.'); ref.current.focus(); return; }
    setErr(''); setBusy(true);
    try { onRight((await otpApi('/password', { who, by, password: val })).account, false); }
    catch (x) { setErr(errMsg(x)); setTimeout(() => ref.current && ref.current.select(), 0); } finally { setBusy(false); }
  };
  if (!info) return <div className="mform login"><p className="muted">{err ? 'We could not open the login for this account.' : 'One moment…'}</p><Msg err={err} />{err && <Btn variant="filled" size="lg" className="wide" onClick={load}>Try again</Btn>}
    <div className="login-foot">{back}</div></div>;
  if (step === 'code') return <LoginCode who={who} by={by} ways={info.ways} onBack={onBack} onRegister={onRegister} forPw={at === 'forgot'} onRight={a => onRight(a, forgot)} onPassword={info.password && at !== 'code' ? () => to('pw') : null} />;
  if (step === 'ask') return <div className="mform login">
    <AskLinkBox who={who}>{info.password ? 'Forgot your password, or never set one?' : 'This account is protected.'}</AskLinkBox>
    <div className="login-foot">{info.password && <button type="button" className="linkbtn" onClick={() => to('pw')}>I know my password</button>}{back}</div></div>;
  return <form className="mform login" onSubmit={submit} noValidate>
    <input type="text" name="username" autoComplete="username" value={who} readOnly hidden />
    <p className="muted">Logging in as <b className="pw-who">{who}</b></p>
    <PwField id="loginPw" name="password" label="Password" value={val} onChange={v => { setVal(v); setErr(''); }} auto="current-password" bad={err} inRef={ref} />
    <div aria-live="polite"><Msg err={err} /></div>
    <Btn type="submit" variant="filled" size="lg" className="wide" loading={busyNow}>Log in</Btn>
    <div className="login-foot">
      <button type="button" className="linkbtn" onClick={() => to(info.ways.length ? 'code' : 'ask', true)}>Forgot password, or never set one?</button>
      {info.ways.length > 0 && <button type="button" className="linkbtn" onClick={() => to('code')}>Log in with a 4-digit code instead</button>}
      {back}
    </div></form>;
}

/** Set or change the password. Someone who logged in without proof (the account had no password yet) gets a private link on WhatsApp instead:
 *  knowing a phone number or CID must never be enough to choose the password of an account. */
function PasswordModal({ o, acc, me, onClose, onForgot, onDone }) {
  const kept = useRef(o); if (o) kept.current = o;     // what it shows while it closes
  const w = kept.current || {}, l = acc ? acc.login || {} : null, cid = me ? me.cid : '';
  const [cur, setCur] = useState(''); const [a, setA] = useState(''); const [b, setB] = useState('');
  const [err, setErr] = useState(''); const [dead, setDead] = useState(false); const [busyNow, setBusy] = useState(false);
  useEffect(() => { if (o) { setCur(''); setA(''); setB(''); setErr(''); setDead(w.token === ''); } }, [o]);   // eslint-disable-line react-hooks/exhaustive-deps
  const link = w.token != null, ask = !link && l && !l.proven, needCur = !link && l && l.password && !w.fresh;
  /* With SMS or email set up, a code proves who they are, without asking an admin */
  const [ways, setWays] = useState(NONE);
  useEffect(() => { setWays(NONE); if (o && ask && cid) otpApi('/options', { who: cid, by: 'cid', for: 'password' }).then(d => setWays(d.ways), () => {}); }, [o, ask, cid]);
  const submit = async e => {
    e.preventDefault();
    if (needCur && !cur) return setErr('Type your current password.');
    if (a.length < 8) return setErr('Choose a password with at least 8 characters.');
    if (a !== b) return setErr('The two passwords are not the same.');
    setErr(''); setBusy(true);
    try { onDone((await otpApi('/set', link ? { token: w.token, password: a } : { cid, password: a, current: cur })).account); }
    catch (x) { setErr(errMsg(x)); if (link && x.status === 410) setDead(true); } finally { setBusy(false); }
  };
  return <Modal open={!!o} onOpenChange={v => { if (!v) onClose(); }} title={link ? 'Choose your password' : l && l.password ? 'Change password' : 'Set a password'} size="lg">
    {dead ? <div className="mform login"><Msg err={err || 'This link is not complete. Open it again from the message we sent you.'} /><AskLinkBox who={cid || 'my phone number is '}>You need a new link.</AskLinkBox></div>
    : !link && !l ? <div className="mform login"><p className="muted">Loading your account…</p></div>
    : ask ? <div className="mform login"><AskLinkBox who={cid}>With a password, only you can open your profile and orders.</AskLinkBox>
      {ways.length > 0 && <div className="login-foot"><button type="button" className="linkbtn" onClick={() => onForgot(cid)}>Get a 4-digit code instead</button></div>}</div>
    : <form className="mform login" onSubmit={submit} noValidate>
      <p className="muted">{link || !l.password ? 'With a password, only you can open your profile and orders.' : 'Other phones and computers will be logged out.'}</p>
      <input type="text" name="username" autoComplete="username" value={cid} readOnly hidden />
      {needCur && <PwField id="pwCur" name="current" label="Current password" value={cur} onChange={v => { setCur(v); setErr(''); }} auto="current-password" />}
      <PwField id="pwNew" name="new" label="New password" value={a} onChange={v => { setA(v); setErr(''); }} auto="new-password" hint={PW_RULE} />
      <PwField id="pwAgain" name="again" label="New password again" value={b} onChange={v => { setB(v); setErr(''); }} auto="new-password" />
      <div aria-live="polite"><Msg err={err} /></div>
      <Btn type="submit" variant="filled" size="lg" className="wide" loading={busyNow}>Save password</Btn>
      {needCur && <div className="login-foot"><button type="button" className="linkbtn" onClick={() => onForgot(cid)}>Forgot your current password?</button></div>}
    </form>}
  </Modal>;
}

/** Login with a code: choose where to send it (only when there is a choice), then type it. */
function LoginCode({ who, by, ways, forPw, onBack, onRight, onRegister, onPassword }) {
  const [way, setWay] = useState(ways[0]);
  const [sent, setSent] = useState(null);              // { id, way, until, again } once a code was asked for
  const [code, setCode] = useState(''); const [err, setErr] = useState(''); const [busyNow, setBusy] = useState(''); const [none, setNone] = useState(false);
  const [now, setNow] = useState(Date.now);
  const ref = useRef(null), asked = useRef(false);
  const send = async w => {
    setErr(''); setCode(''); setBusy('send');
    try {
      const d = await otpApi('/start', { who, by, way: w, for: forPw ? 'password' : '' }), t = Date.now();
      setNow(t); setSent({ id: d.id, way: d.way, until: t + d.expires * 1000, again: t + d.wait * 1000 });
    } catch (x) { setErr(errMsg(x)); }
    finally { setBusy(''); }
  };
  useEffect(() => {
    if (asked.current) return; asked.current = true;
    if (ways.length === 1) send(ways[0]);
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!sent) return; ref.current && ref.current.focus(); const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, [sent]);
  const check = async c => {
    if (busyNow) return;
    if (c.length < 4) { setErr('Type the 4 digits of your code.'); return; }
    setErr(''); setBusy('check');
    try { const d = await otpApi('/verify', { id: sent.id, code: c }); if (d.none) setNone(true); else onRight(d.account); }
    catch (x) { setErr(errMsg(x)); setCode(''); if (x.status === 410) setSent(s => ({ ...s, until: 0 })); setTimeout(() => ref.current && ref.current.focus(), 0); }
    finally { setBusy(''); }
  };
  const type = v => { const c = v.replace(/\D/g, '').slice(0, 4); setCode(c); setErr(''); if (c.length === 4) check(c); };
  const left = sent ? Math.max(0, Math.ceil((sent.until - now) / 1000)) : 0, wait = sent ? Math.max(0, Math.ceil((sent.again - now) / 1000)) : 0;
  const back = <>{onPassword && <><button type="button" className="linkbtn" onClick={onPassword}>Use my password</button> · </>}<button type="button" className="linkbtn" onClick={onBack}>Use other details</button></>;
  if (none) return <div className="mform login">
    <p>The code is right, but there is no Orbix account with these details yet.</p>
    <Btn variant="filled" size="lg" className="wide" onClick={onRegister}>Create a new account</Btn>
    <div className="login-foot">{back}</div></div>;
  if (!sent) return <form className="mform login" onSubmit={e => { e.preventDefault(); if (way) send(way); }}>
    {ways.length > 1 ? <>
      <p className="muted">Where should we send your 4-digit code?</p>
      <div className="otp-ways" role="radiogroup" aria-label="Send the code to">{ways.map(w => <label key={w} className={way === w ? 'on' : ''}>
        <input type="radio" name="way" value={w} checked={way === w} onChange={() => setWay(w)} /><span><b>{WAYS[w].label}</b><small>{WAYS[w].to}</small></span></label>)}</div>
    </> : <p className="muted">{err ? 'We could not get a code for you.' : 'Getting your code…'}</p>}
    <div aria-live="polite"><Msg err={err} /></div>
    {(err || ways.length > 1) && <Btn type="submit" variant="filled" size="lg" className="wide" loading={busyNow === 'send'}>{err ? 'Try again' : 'Send code'}</Btn>}
    <div className="login-foot">{back}</div></form>;
  return <form className="mform login" onSubmit={e => { e.preventDefault(); check(code); }} noValidate>
    <p className="muted">{WAYS[sent.way].sent}</p>
    <label className="flabel" htmlFor="otpIn">4-digit code</label>
    <div className={'otp-in' + (err ? ' bad' : '')}>
      <input id="otpIn" ref={ref} value={code} onChange={e => type(e.target.value)} inputMode="numeric" autoComplete="one-time-code" pattern="\d*" disabled={!left}
        aria-invalid={!!err} aria-describedby="otpMsg" />
      {[0, 1, 2, 3].map(i => <span key={i} className={i === Math.min(code.length, 3) && left ? 'cur' : ''} aria-hidden="true">{code[i] || ''}</span>)}
    </div>
    <div id="otpMsg" aria-live="polite">{err ? <Msg err={err} /> : !left ? <Msg err="This code has expired. Please get a new one." /> : null}</div>
    {left > 0 && <Btn type="submit" variant="filled" size="lg" className="wide" loading={busyNow === 'check'}>Log in</Btn>}
    <div className="login-foot">
      <span>{left > 0 && <>The code works for {clock(left)}. </>}{wait > 0 ? <>New code in {clock(wait)}</> : <button type="button" className="linkbtn" disabled={!!busyNow} onClick={() => send(sent.way)}>Get a new code</button>}</span>
      <span>{ways.length > 1 && <><button type="button" className="linkbtn" onClick={() => { setSent(null); setErr(''); }}>Send it another way</button> · </>}{back}</span>
    </div></form>;
}

function LoginModal({ start, open, onOpenChange, onLogin, onEnter, onDone, onRegister }) {
  const ref = useRef(null);
  const [v, setV] = useState(''), d = detectLogin(v), kind = LOGIN_KIND[d.by];
  const [err, setErr] = useState(''); const [missing, setMissing] = useState(false); const [busyNow, setBusy] = useState(false);
  const [need, setNeed] = useState(null);              // { who, by }: this account needs its password or a code
  const focus = d => setTimeout(() => ref.current && ref.current.focus(), d);
  useEffect(() => { if (open) { setErr(''); setMissing(false); setNeed(start || null); if (!start) focus(60); } }, [open]);
  const submit = async e => {
    e.preventDefault();
    const by = d.ok ? d.by : d.maybe, who = asciiDigits(v).trim();
    if (!by) { setErr(!who ? 'Type your phone number, CID or email.' : kind ? kind.bad : 'Type a full phone number, CID (like 2603D) or email address.'); setMissing(false); focus(0); return; }
    setErr(''); setMissing(false); setBusy(true);
    try { const a = await onLogin(who, by); onOpenChange(false); onDone(a); }
    catch (x) { const t = errMsg(x); if (NEEDS_CODE.test(t)) setNeed({ who, by }); else if (NOT_FOUND.test(t)) setMissing(true); else setErr(t); }
    finally { setBusy(false); }
  };
  const reg = e => { e.preventDefault(); onRegister(); };
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Log in" size="lg">
      {need ? <LoginProof {...need} onBack={() => { setNeed(null); focus(30); }} onRegister={onRegister} onRight={(a, forgot) => { onEnter(a); onOpenChange(false); onDone(a, true, forgot); }} />
      : <form className="mform login" onSubmit={submit} noValidate>
        <label className="flabel" htmlFor="loginIn">Phone number, CID or email</label>
        <div className="who-in"><Ico d={kind ? kind.icon : ICON_USER} size={20} />
          <input id="loginIn" ref={ref} className="tin" value={v} onChange={e => { setV(e.target.value); setErr(''); setMissing(false); }} placeholder="Type any one of them" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            aria-invalid={missing || !!err} aria-describedby="loginHint loginErr" />
          <span className="who-kind" role="status">{kind && <span key={d.by}>{kind.label}</span>}</span></div>
        <div id="loginHint" className="muted small login-hint">For example 017XXXXXXXX, CID-2603D or you@example.com.</div>
        <div id="loginErr" aria-live="polite">
          {missing ? <div className="msg err">No account found. Check your details or <a href="#" onClick={reg}>create a new account</a>.</div> : <Msg err={err} />}
        </div>
        <Button type="submit" variant="filled" size="lg" loading={busyNow} className="wide">Log in</Button>
        <div className="login-foot">
          <span>New to Orbix? <a href="#" onClick={reg}>Create a new account</a></span>
          <span>Forgot your CID? <a target="_blank" rel="noopener" href={wa(`Hi ${BRAND}, I forgot my CID. Can you help me log in?`)}>Ask us on WhatsApp</a></span>
        </div>
      </form>}
    </Modal>);
}

const needsAddress = name => (CFG.addressProducts || []).some(k => String(name || '').toLowerCase().includes(String(k).toLowerCase()));
const ORDER_BY = { cid: LOOKUP_BY.cid, phone: LOOKUP_BY.phone };
function OrderModal({ order, o, onOpts, cid, acc, onProfile, onClose, onRegister, onLogin, onLogout }) {
  const { p, plan } = order;
  const { seats, plan: total, addons, total: sum } = orderSum(p, plan, o);   // total = the plan (what discounts work on), sum = with the extras
  const ref = useRef(null);
  const [by, setBy] = useState('cid');
  const who = ORDER_BY[by];
  const me = acc && acc.customer;
  const hasAddr = me && me.address && me.address !== 'No need' && String(me.address).length >= 5;
  const needAddr = !(me && me.company) && needsAddress(p.name) && !hasAddr;
  const [method, setMethod] = useState(normalizePaymentMethod(acc && acc.customer.paymentMethod) || (CFG.methods[0] && CFG.methods[0].name) || '');
  const [note, setNote] = useState('');
  const coBuy = !!(me && me.company), coAddr = coBuy && needsAddress(p.name), coBill = hasAddr && me.city && /^\d{4}$/.test(me.postalCode || '') ? { address: me.address, city: me.city, postalCode: me.postalCode } : null;
  const [buy, setBuy] = useState(() => newBuy(plan.perSeat ? 'Team' : 'Individual', coBill));   // a company picks Individual Accounts or Team Plan
  const [err, setErr] = useState(''); const [busyNow, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  /* One discount per order: a coupon, someone's Refer ID (first website order) or this customer's own referral reward.
     promo = what the server said the code gives: { type: 'coupon' | 'code', code, pct, amount, minOrder }. */
  const refInfo = (acc && acc.referral) || null;
  const [useReward, setUseReward] = useState(!!(refInfo && refInfo.rewards > 0));
  const [code, setCode] = useState(''); const [promo, setPromo] = useState(null); const [codeErr, setCodeErr] = useState(''); const [codeBusy, setCodeBusy] = useState(false);
  const [switched, setSwitched] = useState('');   // says which discount was swapped out
  const low = !!promo && total < promo.minOrder;  // a lower quantity can bring the order under a coupon's minimum
  const active = useReward ? { type: 'reward', pct: REF_PCT } : promo && !low ? promo : null;
  const cut = active ? promoCutOf(active, total) : 0, net = round2(total - cut + priceOf(addons));
  const mm = methodOf(method), fee = methodCharge(mm, net);
  const whoNow = () => me ? { cid: me.cid } : { [by === 'cid' ? 'cid' : 'phone']: by === 'cid' ? cidVal(ref.current) : String(ref.current && ref.current.value || '').trim() };
  const dropCode = () => { setPromo(null); setCodeErr(''); setSwitched(''); };
  const editCode = v => { setCode(v.toUpperCase()); dropCode(); };
  const applyCode = async () => {
    const c = code.trim(), w = whoNow();
    if (!c) { setCodeErr('Enter a coupon or Refer ID.'); return; }
    if (!(w.cid || w.phone)) { setCodeErr(who.empty); return; }
    dropCode(); setCodeBusy(true);
    try {
      const r = await run('checkPromoCode', { ...w, code: c, productId: p.productId, plan: plan.name, months: plan.months, qty: seats });
      setCode(r.code); setPromo(r);
      if (useReward) { setUseReward(false); setSwitched(`Your ${REF_PCT}% referral reward is kept for another order.`); }
    } catch (x) { setCodeErr(errMsg(x)); } finally { setCodeBusy(false); }
  };
  const toggleReward = () => {
    setSwitched(!useReward && promo ? `${PROMO_NAME[promo.type]} ${promo.code} was replaced. Only one discount works per order.` : '');
    setUseReward(v => !v); setCode(''); setPromo(null); setCodeErr('');
  };
  const submit = async e => {
    e.preventDefault();
    const byNow = me ? 'cid' : by;
    const c = me ? me.cid : by === 'cid' ? cidVal(ref.current) : String(ref.current && ref.current.value || '').trim();
    if (!c) { setErr(who.empty); return; }
    if (useReward && code.trim()) { setCodeErr(`Tap Apply to use ${code.trim()} instead of your reward, or clear this box.`); return; }
    if (low) { setErr(`${promo.code} needs an order of at least ${money(promo.minOrder)}. Raise the quantity or clear the code.`); return; }
    const badBuy = coBuy && buyProblem(buy, seats, coAddr, !!coBill, coBill); if (badBuy) { setErr(badBuy); return; }
    const emails = coBuy ? [] : emailsOf(o && o.emails, seats), twice = emails.find((x, i) => emails.indexOf(x) < i);
    if (twice) { setErr(`${twice} is entered twice.`); return; }
    const f = Object.fromEntries(new FormData(e.target));
    setErr(''); setBusy(true);
    try {
      const r = await run('requestProduct', { ...(coBuy ? buyPayload(buy, seats, coAddr, !!coBill, coBill) : { emails }), [byNow === 'cid' ? 'cid' : 'phone']: c, productId: p.productId, plan: plan.name, months: plan.months, qty: seats, addons: addons.map(x => x.key), method, note,
        promoCode: useReward ? '' : code.trim(), useReward,
        address: f.address || '', city: f.city || '', postalCode: f.postalCode || '' });
      setDone({ ...r, cid: r.cid || c }); onOpts(p.productId, null);
    } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  };
  return (
    <Modal open onOpenChange={o => { if (!o) onClose(); }} title={done ? 'Request sent' : 'Order'} size="lg">
      {done ? <div className="mform center">
        <div className="okmark"><Ico d={I.check} size={28} sw={2} /></div>
        <p>Your order <b className="mono">{done.orderId || done.requestId}</b> for <b>{done.product}</b> ({planType({ type: done.plan })}{done.addons.map(x => ' + ' + x.name).join('')}) is received. We'll contact you shortly.</p>
        {done.discount > 0 && <RefBill price={round2(done.price - priceOf(done.addons))} addons={done.addons} discount={done.discount} type={done.promoType} pct={done.promoPct} code={done.promoCode} method={method} fee={done.fee} total={done.total} />}
        <div className="mrow">
          <Button size="lg" onClick={onClose}>Close</Button>
          <Button variant="filled" size="lg" onClick={onProfile}>View Profile</Button>
        </div></div>
      : <form className="mform" onSubmit={submit}>
        <div className="osum"><ProductLogo name={p.name} image={p.image} /><div><b>{productTitle(p.name)}</b>
          <div className="muted"><span className={'ptype ' + planType(plan)}>{planOnPage(p, plan) || planType(plan)}</span> {durText(plan.months)}</div></div>
          <div className="oprice">{money(sum)}</div></div>
        <PlanOptions p={p} plan={plan} o={o} onChange={x => onOpts(p.productId, x)} />
        {coBuy ? <fieldset className="buy-box"><legend className="flabel">Account details</legend><CompanyPurchase v={buy} onChange={v => { setBuy(v); setErr(''); }} qty={seats} min={minSeats(plan)} onQty={n => onOpts(p.productId, { seats: n })} needAddr={coAddr} product={p.name} saved={!!coBill} billing={coBill} disabled={busyNow} /></fieldset>
        : <AccountEmails qty={seats} seat={plan.perSeat} value={o && o.emails} onChange={emails => onOpts(p.productId, { emails })} />}
        {me ? <div className="whobox">
          <div className="whobox-h"><span className="flabel">Ordering as</span>
            <a href="#" className="small" onClick={e => { e.preventDefault(); onLogout(); }}>Not you? Log out</a></div>
          <div className="whobox-grid">
            <label><span>CID</span><input className="tin" readOnly value={me.cid} /></label>
            <label><span>Phone</span><input className="tin" readOnly value={localPhone(me.whatsapp) || '—'} /></label>
            <label className="wide2"><span>Email</span><input className="tin" readOnly value={me.email || '—'} /></label>
          </div></div>
        : <>
        <SegmentedControl className="lookup-by" aria-label="Order with" value={by} onValueChange={v => { setBy(v); setErr(''); dropCode(); }} size="md"
          items={Object.entries(ORDER_BY).map(([value, x]) => ({ value, label: x.label }))} />
        <label className="flabel" htmlFor="ordCid">{by === 'cid' ? 'Your CID' : 'Your phone number'}</label>
        {by === 'cid'
          ? <Input key="cid" id="ordCid" ref={ref} data-cid="" required placeholder="CID-2601J" defaultValue={cid} onInput={() => promo && dropCode()} autoComplete="off" clearable={false} />
          : <Input key="phone" id="ordCid" ref={ref} required placeholder="01XXXXXXXXX" type="tel" onInput={() => promo && dropCode()} inputMode="tel" autoComplete="tel" clearable={false} />}
        <p className="muted small">Have an account? <a href="#" onClick={e => { e.preventDefault(); onLogin(); }}>Log in</a> to fill this in. New here? <a href="#" onClick={e => { e.preventDefault(); onRegister(); }}>Create your account</a>.</p>
        </>}
        {needAddr && <>
          <label className="flabel">Billing address <span className="muted">({p.name} needs it on the invoice)</span></label>
          <input className="tin" name="address" required autoComplete="street-address" placeholder="e.g. House 12, Road 3, Agrabad" />
          <div className="grid g2">
            <input className="tin" name="city" required autoComplete="address-level2" placeholder="City, e.g. Chattogram" />
            <input className="tin" name="postalCode" required inputMode="numeric" autoComplete="postal-code" placeholder="Postal code, e.g. 4100" />
          </div></>}
        <label className="flabel">How will you pay?</label>
        <PaymentMethodPicker value={method} onChange={setMethod} />
        <Html as="div" html={feeWarning(method)} />
        <label className="flabel" htmlFor="ordNote">Note (optional)</label>
        <Input id="ordNote" value={note} onValueChange={setNote} placeholder="e.g. preferred start date" />
        {refInfo && refInfo.rewards > 0 && <button type="button" role="switch" aria-checked={useReward} className={'refswitch' + (useReward ? ' on' : '')}
          onClick={toggleReward}>
          <Ico d={REF_I.gift} size={20} /><span><b>Apply {REF_PCT}% Referral Reward</b><small>{refInfo.rewards} available · one discount per order</small></span><i aria-hidden="true" /></button>}
        <label className="flabel" htmlFor="ordRef">Coupon / Referral Code <span className="muted">(optional)</span></label>
        <div className="refin"><input id="ordRef" className="tin mono" value={code} onChange={e => editCode(e.target.value)} placeholder="e.g. WELCOME10 or REFN89" maxLength={30}
          autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-invalid={!!codeErr || low} aria-describedby="ordRefMsg"
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (!promo) applyCode(); } }} />
          {promo ? <Button type="button" onClick={() => editCode('')}>Remove</Button>
            : <Button type="button" loading={codeBusy} disabled={!code.trim()} onClick={applyCode}>Apply</Button>}</div>
        <div id="ordRefMsg" className="refmsg" role="status">{codeErr ? <span className="neg">{codeErr}</span>
          : low ? <span className="neg">This coupon needs an order of at least {money(promo.minOrder)}.</span>
          : promo ? <span className="pos">✓ {promo.pct ? promo.pct + '%' : money(cut)} {PROMO_NAME[promo.type].toLowerCase()} applied</span> : null}
          {switched && <span className="muted">{switched}</span>}</div>
        {active ? <RefBill price={total} addons={addons} discount={cut} type={active.type} pct={active.pct} code={active.code} method={method} fee={fee} total={round2(net + fee)} />
        : <div className="ototal">{mm && (mm.fee || mm.flat)
          ? <>{pmLabel(method)} adds {chargeText(mm.fee, mm.flat)} {mm.note || 'charge'}. Total about <b>{money(round2(net + fee))}</b></>
          : <>No extra charge. Total <b>{money(net)}</b></>}</div>}
        <Msg err={err} />
        <div className="mrow"><Button type="button" size="lg" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="filled" size="lg" loading={busyNow}>Send request</Button></div>
      </form>}
    </Modal>);
}

const REVIEW_ORDER = ['cid', 'phone', 'email'];
function ReviewModal({ open, onOpenChange, cid }) {
  const ref = useRef(null);
  const [by, setBy] = useState('cid');
  const m = LOOKUP_BY[by];
  const [rating, setRating] = useState(5);
  const [hover, setHover] = useState(0);
  const [product, setProduct] = useState('');
  const [comment, setComment] = useState('');
  const [err, setErr] = useState(''); const [busyNow, setBusy] = useState(false); const [done, setDone] = useState(null);
  const [ver, setVer] = useState(null);   // { who, products } once the server has matched a completed purchase
  const [whoErr, setWhoErr] = useState(''); const [checking, setChecking] = useState(false);
  const turn = useRef(0);                  // a late answer for details that were changed since is ignored
  const readWho = () => by === 'cid' ? cidVal(ref.current) : String(ref.current && ref.current.value || '').trim();
  const reset = () => { turn.current++; setVer(null); setProduct(''); setWhoErr(''); setErr(''); setChecking(false); };
  const verify = async (who, how) => {
    reset();
    if (!who) { setWhoErr(LOOKUP_BY[how].empty); ref.current && ref.current.focus(); return; }
    const t = turn.current; setChecking(true);
    try {
      const r = await run('reviewProducts', who, how);
      if (t !== turn.current) return;
      setVer({ who, products: r.products }); if (r.products.length === 1) setProduct(r.products[0]);
    } catch (x) { if (t === turn.current) setWhoErr(errMsg(x)); }
    finally { if (t === turn.current) setChecking(false); }
  };
  useEffect(() => { reset(); if (open) { setDone(null); setBy('cid'); if (cid) verify(cid, 'cid'); } }, [open]);
  const pickBy = v => { setBy(v); reset(); setTimeout(() => ref.current && ref.current.focus(), 30); };
  const edited = () => { if ((ver && readWho() !== ver.who) || checking || whoErr) reset(); };
  const whoKey = e => { if (e.key === 'Enter' && !ver) { e.preventDefault(); if (!checking) verify(readWho(), by); } };
  const products = ver ? (ver.products.length > 1 ? [{ value: '', label: 'Choose a product you bought' }] : []).concat(ver.products.map(n => ({ value: n, label: n })))
    : [{ value: '', label: matchMedia('(max-width:560px)').matches ? 'Verify above to load your purchases' : 'Verify your CID, phone, or email to load your purchases' }];
  const submit = async e => {
    e.preventDefault();
    if (!ver) { if (!whoErr) setErr('Verify your purchase first, then choose the product.'); ref.current && ref.current.focus(); return; }
    if (!product) { setErr('Choose the product you want to review.'); return; }
    setErr(''); setBusy(true);
    try { setDone(await run('submitReview', { who: ver.who, by, rating, product, comment })); setComment(''); }
    catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  };
  const words = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'];
  return (
    <Modal open={open} onOpenChange={onOpenChange} title={done ? 'Thank you' : 'Share your experience'} size="lg">
      {done ? <div className="mform center">
        <div className="okmark"><Ico d={I.check} size={28} sw={2} /></div>
        <p>{done.updated ? 'Your review is updated.' : 'Your review is received.'} It will show on the store after a quick check by our team.</p>
        <div className="mrow"><Btn variant="filled" size="lg" onClick={() => onOpenChange(false)}>Done</Btn></div>
      </div>
      : <form className="mform" onSubmit={submit} noValidate>
        <label className="flabel">Your rating</label>
        <div className="rate" role="radiogroup" aria-label="Rating" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map(i => (
            <button key={i} type="button" role="radio" aria-checked={rating === i} aria-label={i + ' star' + (i > 1 ? 's' : '')}
              onClick={() => setRating(i)} onMouseEnter={() => setHover(i)}><Star on={i <= (hover || rating)} size={30} /></button>))}
          <span className="rate-word">{words[hover || rating]}</span>
        </div>
        <label className="flabel" htmlFor="revWho">Verify your purchase with</label>
        <Seg className="lookup-by" aria-label="Verify with" value={by} onValueChange={pickBy}
          items={REVIEW_ORDER.map(value => ({ value, label: LOOKUP_BY[value].label }))} />
        <div className="co-find">{by === 'cid'
          ? <Input key="cid" id="revWho" ref={ref} data-cid="" aria-label={m.field} placeholder="e.g. CID-1042" defaultValue={cid} autoComplete="off" clearable={false}
              onInput={edited} onKeyDown={whoKey} aria-invalid={!!whoErr} aria-describedby="revWhoMsg" />
          : <Input key={by} id="revWho" ref={ref} aria-label={m.field} placeholder={by === 'email' ? 'e.g. you@example.com' : 'e.g. 017XXXXXXXX'} clearable={false}
              type={by === 'email' ? 'email' : 'tel'} inputMode={by === 'email' ? 'email' : 'tel'} autoComplete={by === 'email' ? 'email' : 'tel'}
              onInput={edited} onKeyDown={whoKey} aria-invalid={!!whoErr} aria-describedby="revWhoMsg" />}
          <Btn type="button" size="lg" loading={checking} disabled={!!ver} onClick={() => verify(readWho(), by)}>Verify</Btn></div>
        <div id="revWhoMsg" className="rev-hint" aria-live="polite">{ver ? <span className="co-ok"><Ico d={I.check} size={14} sw={2.2} />Verified buyer</span>
          : checking ? <span className="muted small">Checking your purchases…</span>
          : whoErr ? <Msg err={whoErr} />
          : <span className="muted small">{by === 'phone' ? '017…, 88017… and +88017… all work.' : by === 'cid' ? 'For example CID-1042. Any case works.' : 'The email on your Orbix account.'}</span>}</div>
        <label className="flabel" htmlFor="revProd">Product</label>
        <div className="gsel"><Select id="revProd" items={products} value={product} onValueChange={v => { setProduct(v); setErr(''); }} disabled={!ver} required style={{ width: '100%' }} /><Chev /></div>
        <label className="flabel" htmlFor="revTxt">Your experience</label>
        <textarea id="revTxt" className="rtext" rows={4} maxLength={400} required value={comment} onChange={e => setComment(e.target.value)}
          placeholder="How was ordering, activation and support?" />
        <div className="muted small right">{comment.length}/400</div>
        <div id="revErr" aria-live="polite"><Msg err={err} /></div>
        <div className="mrow"><Btn type="button" size="lg" onClick={() => onOpenChange(false)}>Cancel</Btn>
          <Btn type="submit" variant="filled" size="lg" loading={busyNow}>Post review</Btn></div>
        <p className="muted small center">Only verified Orbix customers can post. Only your first name and last initial are shown — never your CID, phone, or email.</p>
      </form>}
    </Modal>);
}

/* ------------------------------ register ------------------------------ */
/** Radio cards (Occupation, Job role). Native radios, so the form reads the value by `name` and Tab / arrow keys work.
 *  Options come from Shared.html, styles (.occ) from Styles.html; the admin customer form uses the same ones. */
const RadioCard = ({ name, o, on, onPick, required }) => <label className="occ-card">
  <input type="radio" className="sr-only" name={name} value={o.value} checked={on} required={required} onChange={() => onPick(o.value)} />
  <span className="occ-ico"><Ico d={[o.icon]} size={20} /></span>
  <span className="occ-text"><span className="occ-name">{o.value}</span><span className="occ-sub">{o.sub}</span></span>
  <span className="occ-dot" aria-hidden="true" /></label>;
function OccupationCards({ name = 'occupation', value, onChange }) {
  const box = useRef(null);
  const clear = () => { onChange(''); box.current.querySelector('input').focus(); };
  return <div className="occ" role="radiogroup" aria-labelledby={name + '-label'} ref={box}>
    <div className="occ-head"><span className="occ-title" id={name + '-label'}>Occupation</span>
      <button type="button" className="occ-clear" aria-label="Clear occupation" onClick={clear}>Clear</button></div>
    {OCCUPATION_OPTIONS.map(o => <RadioCard key={o.value} name={name} o={o} on={value === o.value} onPick={onChange} />)}
  </div>;
}
const avatarSrc = c => custAvatar(c && (c.avatar || custAvatarFor(c.gender, c.cid)));
/** Grid of the avatars for a gender (real-style first), all real-style ones when gender isn't known */
function AvatarGrid({ gender, value, onPick }) {
  const ids = CUST_AV_IDS[gender] || CUST_AV_IDS.Any;
  return <div className="avgrid" role="radiogroup" aria-label="Avatar">
    {ids.map((id, i) => <button key={id} type="button" role="radio" aria-checked={value === id} className={value === id ? 'on' : ''}
      onClick={() => onPick(id)} aria-label={'Avatar ' + (i + 1)}><img src={custAvatar(id)} alt="" loading="lazy" /></button>)}
    <a className="av-credit muted small" href="/assets/avatars/CREDITS.txt" target="_blank" rel="noopener">Avatar credits</a>
  </div>;
}

const ACCOUNT_TYPES = [{ value: 'user', label: 'New User' }, { value: 'company', label: 'Company' }];
/** Company tab: register a new company, or order for one that already has a CID (COMPANY_PATH). */
const CO_MODES = [{ value: 'new', label: 'New company' }, { value: 'order', label: 'Registered company' }];
const startMode = () => /^\/company\/?$/i.test(location.pathname) ? 'order' : 'new';
const startType = () => COMPANY_PATH.test(location.pathname) ? 'company' : 'user';
function Register({ catalog, preset, onIssue, onBack, onMyOrders, onProfile, onDone, onBrowse, onContinue }) {
  const [type, setTypeRaw] = useState(startType);
  const [mode, setModeRaw] = useState(startMode);
  const setType = (t, md = mode) => { setTypeRaw(t); setModeRaw(md); history.replaceState(null, '', (t !== 'company' ? '/signup' : md === 'new' ? '/company/new' : '/company') + location.search + location.hash); };
  const [gender, setGender] = useState('');
  const [occupation, setOccupation] = useState('');
  const [avatar, setAvatar] = useState('');
  const [pickAv, setPickAv] = useState(false);
  const chooseGender = g => { setGender(g); const ids = CUST_AV_REAL[g]; setAvatar(ids[Math.floor(Math.random() * ids.length)]); };
  const [err, setErr] = useState(''); const [existing, setExisting] = useState(false);
  const [busyNow, setBusy] = useState(false); const [done, setDone] = useState(null); const [pass, setPass] = useState('');
  const pp = preset && catalog.find(x => x.productId === preset.productId);

  const [leaving, setLeaving] = useState(false); const [coStart, setCoStart] = useState(null);
  /** Step 1 fades out, then step 2 fades in: 160 ms each, opacity and transform only. The page changes while nothing is visible. */
  const finish = (r, role) => { setLeaving(true); setTimeout(() => { window.scrollTo(0, 0); setDone(r); setLeaving(false); onDone(r); if (r.company) setCoStart({ cid: r.cid, role }); }, reducedMotion() ? 0 : 160); };
  const purchase = () => { if (done.company) { setType('company', 'order'); setDone(null); window.scrollTo(0, 0); } else if (pp) onContinue(preset); else onBrowse({ preventDefault() {} }); };

  const submit = async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target));
    if (!gender) { setErr('Select your gender.'); return; }
    if (pass.length < 8) { setErr('Choose a password with at least 8 characters.'); document.getElementById('regPw').focus(); return; }
    data.gender = gender; data.avatar = avatar;
    setErr(''); setExisting(false); setBusy(true);
    try {
      const r = await run('registerCustomer', data);
      if (r.existing) { setExisting(true); return; }
      finish(r);
    } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  };
  const copy = (text, what) => { navigator.clipboard && navigator.clipboard.writeText(text).then(() => toast(what + ' copied'), () => {}); };

  return (
    <main className={'shell page viewfade ' + (type === 'company' && mode === 'order' && !done ? 'copage' : 'narrowpage')}>
      <button className="back" type="button" onClick={onBack}><Ico d={I.back} size={16} sw={2} />Back to store</button>
      {done ? <div className="card center regdone reg-in" role="status">
        <img className="done-av" src={custAvatar(done.avatar)} alt="" />
        <h2>Welcome, {done.name}!</h2>
        <div className="muted">{done.company ? 'Your Main CID' : 'Your Customer ID'}</div>
        <div className="cidrow"><span className="cid-big">{done.cid}</span>
          <Button size="md" className="cidcopy" onClick={() => copy(done.cid, 'CID')} aria-label="Copy CID"><Ico d={I.copy} size={16} />Copy</Button></div>
        {done.referId && <div className="reg-ref"><span className="muted">Refer ID</span><b className="mono">{done.referId}</b>
          <button type="button" onClick={() => copy(done.referId, 'Refer ID')} aria-label="Copy Refer ID"><Ico d={I.copy} size={15} /></button></div>}
        {done.accounts && done.accounts.length > 0 && <ul className="reg-subs" aria-label="Sub-CIDs">{done.accounts.map(a => <li key={a.subCid}><span>{a.email}</span><b className="mono">{a.subCid}</b></li>)}</ul>}
        <p className="muted">Save your CID. You log in with it (or your phone number) and your password.</p>
        <div className="mrow center reg-next">
          <Button variant="filled" size="lg" onClick={purchase}>Purchase a Product →</Button>
          <Button size="lg" onClick={onBack}>Browse Store</Button>
        </div>
        <p className="muted small"><a href="/my-orders" onClick={e => { e.preventDefault(); onProfile(); }}>View my profile</a></p>
      </div>
      : <div className={'card' + (leaving ? ' reg-out' : '')}>
        <SegmentedControl className="acct-type" aria-label="Account type" value={type} onValueChange={t => setType(t)} size="md" items={ACCOUNT_TYPES} />
        {type === 'company' ? <>
          <SegmentedControl className="acct-type co-modes" aria-label="Company" value={mode} onValueChange={v => setType('company', v)} size="md" items={CO_MODES} />
          {mode === 'new' ? <CompanyRegister onSaved={finish} onLogin={onMyOrders} /> : <CompanyForm key={coStart ? coStart.cid : 'co'} start={coStart} onIssue={onIssue} />}</> : <>
        <div className="form-head"><h2>Create your account</h2>
          <p>Fill in the fields marked <span className="req">*</span>. You get your Customer ID (CID) right after you submit. You choose products after that.</p></div>
        <form onSubmit={submit} autoComplete="on">
          <fieldset className="fs"><legend>Personal information</legend>
            <div className="field"><label>Full name <span className="req">*</span></label><input name="name" required autoComplete="name" placeholder="e.g. Tahasin Kabir" /></div>
            <div className="grid g2">
              <div className="field"><label>Email address <span className="req">*</span></label><input name="email" type="email" required autoComplete="email" placeholder="e.g. you@gmail.com" aria-describedby="regEmailHint" /><small id="regEmailHint" className="muted">Use an email you can open.</small></div>
              <div className="field"><label>Phone number (WhatsApp) <span className="req">*</span></label><input name="whatsapp" required inputMode="tel" autoComplete="tel" placeholder="e.g. 01XXXXXXXXX" /></div>
            </div>
            <PwField id="regPw" name="password" label="Password" req value={pass} onChange={v => { setPass(v); setErr(''); }} auto="new-password" hint={PW_RULE + ' You log in with it and your phone number, CID or email.'} />
            <div className="field"><label>Gender <span className="req">*</span></label>
              <div className="gpick" role="radiogroup" aria-label="Gender">{['Male', 'Female'].map(g =>
                <button key={g} type="button" role="radio" aria-checked={gender === g} className={gender === g ? 'on' : ''} onClick={() => chooseGender(g)}>{g}</button>)}</div></div>
            <OccupationCards value={occupation} onChange={setOccupation} />
            {gender && <div className="field"><label>Your avatar</label>
              <div className="avrow"><img className="av-now" src={custAvatar(avatar)} alt="" />
                <span className="muted small">We picked this one for you.</span>
                <Button type="button" size="sm" onClick={() => setPickAv(v => !v)}>{pickAv ? 'Done' : 'Change avatar'}</Button></div>
              {pickAv && <AvatarGrid gender={gender} value={avatar} onPick={setAvatar} />}</div>}
            <div className="field"><label>Messenger <span className="muted">(optional)</span></label><input name="messenger" autoComplete="off" placeholder="Facebook profile link or username" /></div>
          </fieldset>
          <label className="check"><input type="checkbox" required /> <span>I confirm that the information above is correct.</span></label>
          <Button type="submit" variant="filled" size="lg" loading={busyNow} className="wide">Complete Registration</Button>
          <Msg err={err} />
          {existing && <div className="msg err">This phone number or email is already registered. Use <a href="#" onClick={e => { e.preventDefault(); onMyOrders(); }}>My Orders</a> to log in, use another email, or <a target="_blank" rel="noopener" href={MESSENGER}>message us on Messenger</a>.</div>}
        </form></>}
      </div>}
    </main>);
}

/** Billing address of a ChatGPT or Claude order (no other product asks for one). '' = fine */
const addrProblem = (a, c, z, at = '') => { [a, c, z] = [a, c, z].map(x => String(x || '').trim());
  return a.length < 5 ? at + 'Enter the full billing address.' : c.length < 2 ? at + 'Enter the city of the billing address.' : /^\d{4}$/.test(z) ? '' : at + 'Postal code must be 4 digits (e.g. 4100).'; };
/** Street, city, postal code. name(key) gives each input its name or its value and onChange. */
const AddressFields = ({ id, name, label = 'Billing address' }) => <>
  <div className="field"><label htmlFor={id + 'A'}>{label}<span className="req"> *</span></label><input id={id + 'A'} {...name('address')} autoComplete="off" placeholder="e.g. House 12, Road 3, Agrabad" /></div>
  <div className="grid g2">
    <div className="field"><label htmlFor={id + 'C'}>City<span className="req"> *</span></label><input id={id + 'C'} {...name('city')} autoComplete="off" placeholder="e.g. Chattogram" /></div>
    <div className="field"><label htmlFor={id + 'P'}>Postal code<span className="req"> *</span></label><input id={id + 'P'} {...name('pc')} inputMode="numeric" maxLength={4} autoComplete="off" placeholder="e.g. 4100" /></div>
  </div></>;
const pcOnly = (k, v) => k === 'pc' ? v.replace(/\D/g, '').slice(0, 4) : v;
/** Register a company: details only. Products come after, on the screen that shows its CID. */
function CompanyRegister({ onSaved, onLogin }) {
  const [f, setF] = useState({ name: '', repName: '', whatsapp: '', jobRole: '', email: '' }), [pass, setPass] = useState('');
  const [err, setErr] = useState(''), [existing, setExisting] = useState(false), [busyNow, setBusy] = useState(false);
  const on = k => ({ value: f[k], onChange: e => { setF(s => ({ ...s, [k]: e.target.value })); setErr(''); } });
  const submit = async e => {
    e.preventDefault(); if (busyNow) return;
    const jobRole = f.jobRole.trim().replace(/\s+/g, ' ');
    const bad = jobRole.length < 2 ? 'Type the representative\'s designation.'
      : pass.length < 8 ? 'Choose a password with at least 8 characters.'
      : '';   // product accounts and the billing address come with the orders
    if (bad) { setErr(bad); return; }
    setErr(''); setExisting(false); setBusy(true);
    try {
      const r = await run('registerCustomer', { type: 'Company', name: f.name, repName: f.repName, whatsapp: f.whatsapp, email: f.email.trim().toLowerCase(), password: pass, jobRole });
      if (r.existing) { setExisting(true); return; }
      const known = JOB_ROLE_OPTIONS.find(o => o.value !== 'Other' && o.value.toLowerCase() === jobRole.toLowerCase());   // the order page asks for the same thing: filled in there
      onSaved(r, known ? { role: known.value, roleText: '' } : { role: 'Other', roleText: jobRole });
    } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  };
  return (<>
    <div className="form-head co-head"><div className="co-title"><span className="co-badge"><Ico d={BUILDING} size={20} sw={1.75} /></span><h2>Register your company</h2></div>
      <p>Fill in the fields marked <span className="req">*</span>. You get your Main CID right after, then you choose products.</p></div>
    <form className="vform" onSubmit={submit}>
      <fieldset className="fs" disabled={busyNow}><legend>Company</legend>
        <div className="field"><label htmlFor="crN">Company name <span className="req">*</span></label><input id="crN" required minLength={2} autoComplete="organization" placeholder="e.g. Padma Soft Solutions" {...on('name')} /></div>
        <div className="grid g2">
          <div className="field"><label htmlFor="crR">Representative name <span className="req">*</span></label><input id="crR" required autoComplete="name" placeholder="e.g. Tahasin Kabir" {...on('repName')} /></div>
          <div className="field"><label htmlFor="crW">Representative WhatsApp <span className="req">*</span></label><input id="crW" required inputMode="tel" autoComplete="tel" placeholder="e.g. 01XXXXXXXXX" {...on('whatsapp')} /></div>
        </div>
        <div className="field"><label htmlFor="crE">Representative email <span className="req">*</span></label><input id="crE" type="email" required autoComplete="email" placeholder="e.g. tahasin@company.com" {...on('email')} />
          <div className="muted small">Your company's contact email. The emails of product accounts are asked for when you order.</div></div>
        <div className="field"><label htmlFor="crD">Representative designation <span className="req">*</span></label><input id="crD" required maxLength={60} autoComplete="organization-title" placeholder="e.g. Manager, People Team" {...on('jobRole')} /></div>
        <PwField id="crPw" name="password" label="Password" req value={pass} onChange={v => { setPass(v); setErr(''); }} auto="new-password" hint={PW_RULE + ' You log in with it and your phone number or CID.'} />
      </fieldset>
      <label className="check"><input type="checkbox" required /> <span>I confirm that the information above is correct.</span></label>
      <Button type="submit" variant="filled" size="lg" loading={busyNow} className="wide">Complete Registration</Button>
      <Msg err={err} />
      {existing && <div className="msg err">This phone number or email is already registered. <a href="#" onClick={e => { e.preventDefault(); onLogin(); }}>Log in</a>, use another email, or <a target="_blank" rel="noopener" href={wa('Hi, I want to register my company on Orbix.')}>ask us on WhatsApp</a>.</div>}
    </form></>);
}
/* Company / Vendor (wholesale) request: account email, billing address, payment method and status.
 * The server files it under Order Updates as Vendor / Wholesale and never makes an invoice for it. */
function Pick2({ label, value, onChange, options }) {
  return <div className="gpick" role="radiogroup" aria-label={label}>{options.map(([v, t]) =>
    <button key={v} type="button" role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{t}</button>)}</div>;
}
/* ---------- What a company buys: separate accounts, or one team plan (purchase_ in Code.gs checks the same rules) ----------
 * v = { type: 'Individual' | 'Team', rows: [{ id, email, pw, address, city, pc }], bill: { address, city, pc }, other }. Rows past the quantity stay
 * hidden and come back when it goes up. Passwords are only in this state until the order is sent. */
const BUY_TYPES = [{ value: 'Individual', label: 'Individual Accounts' }, { value: 'Team', label: 'Team Plan' }];
const BUY_TEXT = { Individual: 'Separate individual accounts purchased under your company.', Team: 'One shared team workspace with several seats.' };
const buyRow = () => ({ id: Math.random().toString(36).slice(2), email: '', mailPw: '', pw: '', address: '', city: '', pc: '' });
const buyBill = b => ({ address: b ? b.address : '', city: b ? b.city : '', pc: b ? b.postalCode : '' });
const newBuy = (type, billing) => ({ type, rows: [buyRow()], bill: buyBill(billing), other: false });
/** The rows shown for this quantity. Missing ones get an ID that no kept row has, so typing in one box never moves another. */
function buyRows(v, qty) {
  const out = v.rows.slice(0, qty), used = new Set(v.rows.map(x => x.id));
  for (let k = 0; out.length < qty; k++) if (!used.has('n' + k)) out.push({ ...buyRow(), id: 'n' + k });
  return out;
}
const buyFilled = x => !!(x.email || x.mailPw || x.pw || x.address);
/** A lower quantity takes the empty rows away first. Filled ones past it stay in v.rows and come back when it goes up. */
const buyFewer = (v, n) => v.rows.slice(n).some(buyFilled) ? { ...v, rows: [...v.rows.filter(buyFilled), ...v.rows.filter(x => !buyFilled(x))] } : v;
const hidesSaved = (v, saved, billing) => saved && !billing && !v.other;   // an address is on file, but this visitor hasn't logged in to the company: it is used and not shown
function buyProblem(v, qty, needAddr, saved, billing) {
  const rows = buyRows(v, qty), mails = rows.map(x => x.email.trim().toLowerCase()), who = v.type === 'Team' ? 'member' : 'account';
  const empty = mails.findIndex(x => !x); if (empty >= 0) return `Enter the email address of ${who} ${empty + 1}.`;
  const wrong = mails.find(x => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x)); if (wrong) return `${wrong} is not a valid email.`;
  const twice = mails.find((x, i) => mails.indexOf(x) < i); if (twice) return `${twice} is entered twice.`;
  if (!needAddr) return '';
  return v.type === 'Team' ? hidesSaved(v, saved, billing) ? '' : addrProblem(v.bill.address, v.bill.city, v.bill.pc) : rows.map(x => addrProblem(x.address, x.city, x.pc, x.email.trim() + ': ')).find(Boolean) || '';
}
function buyPayload(v, qty, needAddr, saved, billing) {
  const at = x => ({ address: x.address.trim(), city: x.city.trim(), postalCode: x.pc.trim() }), solo = v.type === 'Individual';
  return { purchaseType: v.type, accounts: buyRows(v, qty).map(x => ({ email: x.email.trim().toLowerCase(), ...(solo && x.pw ? { password: x.pw } : {}), ...(solo && x.mailPw ? { mailPassword: x.mailPw } : {}), ...(solo && needAddr ? at(x) : {}) })),
    ...(!solo && needAddr && !hidesSaved(v, saved, billing) ? { billing: at(v.bill) } : {}) };
}
function CompanyPurchase({ v, onChange, qty, min = 1, onQty, needAddr, product, saved, billing, disabled }) {
  const rows = buyRows(v, qty), kept = v.rows.slice(qty).filter(buyFilled).length, solo = v.type === 'Individual', hide = hidesSaved(v, saved, billing);
  const row = (id, k, x) => onChange({ ...v, rows: rows.concat(v.rows.slice(qty)).map(r => r.id === id ? { ...r, [k]: pcOnly(k, x) } : r) });
  const add = () => { onQty(qty + 1); setTimeout(() => { const l = document.querySelectorAll('.buy-mail'); if (l.length) l[l.length - 1].focus(); }, 60); };
  const drop = id => { onChange({ ...v, rows: rows.filter(r => r.id !== id).concat(v.rows.slice(qty)) }); if (qty > min) onQty(qty - 1); };
  return (<div className="buy">
    <SegmentedControl className="acct-type buy-type" aria-label="Purchase type" value={v.type} onValueChange={type => onChange({ ...v, type })} size="md" items={BUY_TYPES} />
    <p className="muted small buy-hint">{BUY_TEXT[v.type]}</p>
    {!solo && needAddr && <div className="co-acct cr-acct buy-main">
      <b className="buy-h">Company Billing Address</b>
      {hide ? <div className="muted small">The address saved for your company is used. <button type="button" className="linkbtn" onClick={() => onChange({ ...v, other: true })}>Use another address for this order</button></div>
        : <><p className="muted small buy-sub">The main billing address for the whole order.{saved && !billing && <> <button type="button" className="linkbtn" onClick={() => onChange({ ...v, other: false })}>Use the saved address</button></>}</p>
          <AddressFields id="buyB" label="Company Billing Address" name={k => ({ value: v.bill[k], disabled, onChange: e => onChange({ ...v, bill: { ...v.bill, [k]: pcOnly(k, e.target.value) } }) })} /></>}
    </div>}
    {!solo && <div className="flabel">Member emails <span className="req">*</span></div>}
    {rows.map((x, i) => solo ? <section className="co-acct cr-acct buy-card" key={x.id} aria-label={'Account ' + (i + 1)}>
        <div className="buy-top"><b className="buy-h">Account {i + 1}</b>{(qty > 1 || x.email || x.pw || x.mailPw) && <button type="button" className="co-em-x" onClick={() => drop(x.id)} aria-label={'Remove account ' + (i + 1)} title="Remove"><Ico d={I.xMark} size={16} sw={2} /></button>}</div>
        <div className="field"><label htmlFor={'bE' + x.id}>Email Address <span className="req">*</span></label>
          <input id={'bE' + x.id} className="buy-mail" type="email" value={x.email} disabled={disabled} onChange={e => row(x.id, 'email', e.target.value)} autoComplete="off" placeholder="e.g. name@company.com" /></div>
        <div className="grid g2">
          <div className="field"><label htmlFor={'bM' + x.id}>Email password <span className="muted">(optional)</span></label>
            <PwInput id={'bM' + x.id} value={x.mailPw} onChange={p => row(x.id, 'mailPw', p)} auto="new-password" /></div>
          <div className="field"><label htmlFor={'bP' + x.id}>{product} password <span className="muted">(optional)</span></label>
            <PwInput id={'bP' + x.id} value={x.pw} onChange={p => row(x.id, 'pw', p)} auto="new-password" /></div></div>
        {i === 0 && <div className="muted small buy-pw">Only if this email already has them. Passwords are stored encrypted, only our team can open them, and they are never on an invoice.</div>}
        {needAddr && <AddressFields id={'bA' + x.id} label="Billing Address" name={k => ({ value: x[k], disabled, onChange: e => row(x.id, k, e.target.value) })} />}
      </section>
      : <div className="co-em" key={x.id}><span className="co-em-n">{i + 1}</span>
        <input id={'bE' + x.id} className="buy-mail" type="email" required value={x.email} disabled={disabled} onChange={e => row(x.id, 'email', e.target.value)} autoComplete="off" placeholder={i ? 'e.g. member@company.com' : 'e.g. lead@company.com'} aria-label={'Member ' + (i + 1) + ' email address, required'} />
        <button type="button" className="co-em-x" onClick={() => drop(x.id)} disabled={qty <= min && !x.email} aria-label={'Remove member ' + (i + 1)} title="Remove"><Ico d={I.xMark} size={16} sw={2} /></button></div>)}
    {kept > 0 && <p className="muted small buy-kept" role="status">{kept === 1 ? '1 more you filled in is not in this order. It comes' : kept + ' more you filled in are not in this order. They come'} back if you raise the quantity.</p>}
    {qty < MAX_SEATS && <button type="button" className="co-add" disabled={disabled} onClick={add}><Ico d={I.plus} size={16} sw={2} />{solo ? 'Add Account' : 'Add Email'}</button>}
  </div>);
}
/* Company portal helpers (building mark, dates).
 * No invoice is made for company orders; the server files it as Company · Claude under the company's CID. */
/* Lucide "Building2" (ISC) */
const BUILDING = ['M10 12h4', 'M10 8h4', 'M14 21v-3a2 2 0 0 0-4 0v3', 'M6 10H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-2', 'M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16'];
const fmtDay = d => { if (!d) return ''; const t = new Date(d + 'T00:00:00'); return isNaN(t) ? d : t.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };
/** Orders to choose from, one line each: from My Orders requests / history, or a company's previous accounts */
const ordersOf = list => { const by = new Map(); list.forEach(x => { const it = x.items && x.items[0] || x; if (x.orderId && !by.has(x.orderId)) by.set(x.orderId, { id: x.orderId, text: x.label || (String(it.plan || '').startsWith(it.product) ? it.plan : [it.product, it.plan].filter(Boolean).join(' · ')) }); });
  return [...by.values()]; };
/** Companies only: opens the request form. The request becomes an issue, so sending it goes straight to its chat (onIssue). */
function InvoiceButton({ co, onIssue, className = '' }) {
  const [open, setOpen] = useState(false);
  return <><Btn className={className} onClick={() => setOpen(true)}>Request official invoice</Btn>
    <Modal open={open} onOpenChange={setOpen} title="Request an official invoice" size="md"><InvoiceForm key={open ? 'on' : 'off'} co={co} onOpen={id => { setOpen(false); onIssue(id); }} /></Modal></>;
}
function PrevAccounts({ co, onIssue }) {
  const list = co ? co.history : [], orders = ordersOf(list);
  const paid = list.filter(x => x.paymentStatus === 'Paid').length, unpaid = list.filter(x => x.paymentStatus === 'Unpaid').length, onFile = list.length - paid - unpaid;
  return (<aside className="prevacc" aria-label="Previous accounts">
    <div className="pa-head"><div><h3>Previous Accounts</h3><p className="muted small">Short email &amp; payment history</p></div>
      {co && <span className="pa-count">{list.length}</span>}</div>
    {!co ? <div className="pa-empty muted small">Find your company to see the accounts already on it.</div>
      : !list.length ? <div className="pa-empty muted small">No accounts on {co.name} yet. Your first one will show here.</div>
      : <ul className="pa-list">{list.map((x, i) => <li key={x.email + i} className={x.fresh ? 'pa-new' : ''}>
          <div className="pa-l"><b>{x.email}</b><span className="muted small">{[x.label || x.plan, fmtDay(x.date), x.method, x.subCid].filter(Boolean).join(' · ') || 'On file'}</span></div>
          {x.paymentStatus ? <span className={'pa-pill ' + (x.paymentStatus === 'Paid' ? 'ok' : 'bad')}>{x.paymentStatus}</span> : <span className="pa-pill">On file</span>}
        </li>)}</ul>}
    {co && list.length > 0 && <div className="pa-foot">{paid} Paid · {unpaid} Unpaid{onFile ? ` · ${onFile} on file` : ''}</div>}
    {orders.length > 0 && <div className="pa-inv"><InvoiceButton className="wide" co={{ cid: co.cid, name: co.name, orders }} onIssue={onIssue} /></div>}
  </aside>);
}
/* Company portal: find the company by CID or phone, then order accounts of any product for it (Claude Pro by default).
 * The job role step shows once a company is found, the order steps once a role is picked. Claude uses the company-only plans; other products their
 * store plans, or the company's own price where the admin saved one. The server prices the order again on submit. No invoice is made for company orders. */
const MFS_FEE = 0.0185;
const round2 = n => Math.round(n * 100) / 100;
/** What the buyer gets: seats, the kind of account named by the plan ("Full Account", "Family"), else one account per email */
const coAccountType = pl => { if (pl.perSeat) return 'Team (one seat per email)';
  const m = /full account|single screen|shared profile|two-person|personal|shared|individual|family|student|duo|team|tv\b/i.exec(pl.type || pl.name || '');
  return m ? (m[0].toLowerCase() === 'tv' ? 'TV' : m[0].replace(/\b[a-z]/g, c => c.toUpperCase())) : 'One account per email'; };
/** Summary of the chosen product and plan, under the two dropdowns */
function CoDetails({ prod, plan, count, fee, total, cid, onAsk, asking, askErr }) {
  const unit = plan.perSeat ? 'seat' : 'account', name = plan.type || plan.name;
  return (<section className="co-det" aria-label="Product details">
    <div className="cd-top"><ProductLogo name={prod.name} image={prod.image} />
      <div className="cd-name"><span className="muted small">Product Details</span><b>{prod.name}</b></div>
      {plan.companyPrice && <span className="cd-tag">Company price</span>}</div>
    <dl className="cd-rows">
      {!(plan.ask && plan.key === 'ask') && <><div><dt>Plan</dt><dd>{name}</dd></div>
      <div><dt>Duration</dt><dd>{durText(plan.months)}</dd></div>
      <div><dt>Account type</dt><dd>{coAccountType(plan)}</dd></div></>}
      <div><dt>{plan.ask ? 'Price' : `Price per ${unit}`}</dt><dd>{plan.ask ? 'On request' : money(plan.price)}</dd></div>
    </dl>
    <PlanFeats pl={plan} />
    {plan.asked ? <div className="cd-ask" role="status"><p><b>Price requested</b></p><p className="muted small">We set your company's price for this plan. After that you see it here and order at it any time, with no need to ask again.</p>
        <AskLink about={planAbout(prod, plan)} cid={cid} className="btn line">Ask on WhatsApp</AskLink></div>
      : plan.canAsk ? <div className="cd-ask"><p className="muted small">This plan has no price yet. Request one for {count} {unit}{count > 1 ? 's' : ''}. The price we set stays the same for your company until we update it.</p>
        <div className="cd-acts"><Button type="button" variant="filled" loading={asking} onClick={onAsk}>Request price</Button>
          <AskLink about={planAbout(prod, plan)} cid={cid} className="btn line">Ask on WhatsApp</AskLink></div>
        <Msg err={askErr} /></div>
      : plan.ask ? <div className="cd-ask"><p className="muted small">This plan has no fixed price. Ask us for a company quote.</p>
        <AskLink about={plan.key === 'ask' ? prod.name : planAbout(prod, plan)} cid={cid} className="btn ask-primary">Ask on WhatsApp</AskLink></div>
      : <div className="cd-total" aria-live="polite"><span className="muted small">{count} {unit}{count > 1 ? 's' : ''} × {money(plan.price)}{fee > 0 ? ` + ${money(fee)} MFS fee (1.85%)` : ''}</span>
        <span className="cd-sum"><span className="muted small">Total</span><b>{money(total)}</b></span></div>}
  </section>);
}
/** start = { cid, role } right after registering: the company is looked up by itself and the job role is filled in */
function CompanyForm({ onIssue, start }) {
  const [asking, setAsking] = useState(false), [askErr, setAskErr] = useState('');
  const qRef = useRef(null), roleRef = useRef(null), findSeq = useRef(0), lastCid = useRef('');
  const [co, setCo] = useState(null);
  const [findErr, setFindErr] = useState(''); const [finding, setFinding] = useState(false);
  const [method, setMethod] = useState(''); const [pay, setPay] = useState('');
  const [err, setErr] = useState(''); const [busyNow, setBusy] = useState(false); const [sent, setSent] = useState(null);
  const [role, setRole] = useState(start ? start.role.role : ''); const [roleText, setRoleText] = useState(start ? start.role.roleText : '');   // job role of the person ordering; roleText = typed for Other
  const [prodKey, setProdKey] = useState('claude'); const [planKey, setPlanKey] = useState('pro');
  const [want, setWant] = useState(1), [buy, setBuy] = useState(() => newBuy('Individual'));
  const prods = co ? co.products : [];
  const prod = prods.find(p => p.key === prodKey) || prods[0];
  const plan = prod && (prod.plans.find(p => p.key === planKey) || prod.plans[0]);
  const minN = plan && plan.perSeat ? plan.minSeats || 2 : 1;
  const count = Math.max(want, minN);
  const setQty = n => { if (n < want) setBuy(b => buyFewer(b, n)); setWant(n); setErr(''); };
  const kindOf = p => { const team = !!(p && p.perSeat); if (team !== !!(plan && plan.perSeat)) setBuy(b => ({ ...b, type: team ? 'Team' : 'Individual' })); };   // a seat plan starts on Team Plan, the others on Individual Accounts; both can be switched
  const fitRows = p => { const need = p && p.perSeat ? p.minSeats || 2 : 1; if (want < need) setQty(need); };
  const pickProd = k => { const p = prods.find(x => x.key === k) || prods[0]; setProdKey(p.key); const pl = p.plans.find(x => !x.ask) || p.plans[0]; setErr(''); setSent(null); setPlanKey(pl ? pl.key : ''); fitRows(pl); kindOf(pl); };
  const pickPlan = k => { const p = prod.plans.find(x => x.key === k); setPlanKey(k); fitRows(p); kindOf(p); };
  const sub = plan ? plan.price * count : 0;
  const fee = method === 'MFS' ? round2(sub * MFS_FEE) : 0, total = round2(sub + fee);
  const unit = plan && plan.perSeat ? 'seat' : 'account';
  /* Any edit to the CID / phone drops the found company and the job role: every later step and Previous Accounts go back to empty. */
  // step 2 shrinks to one line once a role is picked; arrow keys only move through the cards, Enter or Tab confirms
  const [roleOpen, setRoleOpen] = useState(!(start && start.role.role));
  const roleKeys = useRef(false), roleBox = useRef(null), typedRole = role === 'Other' ? roleText.trim() : role;
  const showRoles = roleOpen || !typedRole;
  const roleFocus = q => setTimeout(() => { const el = roleBox.current && roleBox.current.querySelector(q); if (el) el.focus({ preventScroll: true }); }, 0);
  const shutRole = () => { if (!typedRole) return; setRoleOpen(false); roleFocus('.co-role button'); };
  const openRole = () => { setRoleOpen(true); roleFocus('input:checked'); };
  const roleKey = e => { roleKeys.current = true; if ((e.key === 'Enter' || (e.key === 'Tab' && !e.shiftKey)) && role && role !== 'Other') { e.preventDefault(); shutRole(); } };
  // the click arrives on the radio itself, before React has the new role
  const roleClick = e => { const v = e.target.type === 'radio' && e.target.value; if (!v || roleKeys.current) return; if (v === 'Other') setTimeout(() => roleRef.current && roleRef.current.focus(), 0); else { setRoleOpen(false); roleFocus('.co-role button'); } };
  // leaving the typed role by a click elsewhere: shrink only after that click, so it lands where the person aimed
  const roleBlur = e => { if (!typedRole || (e.relatedTarget && roleBox.current && roleBox.current.contains(e.relatedTarget))) return; let done = false;
    const shut = () => { if (done) return; done = true; document.removeEventListener('click', later); if (!roleBox.current || !roleBox.current.contains(document.activeElement)) setRoleOpen(false); };
    const later = () => setTimeout(shut, 0); document.addEventListener('click', later); setTimeout(shut, 400); };
  const unverify = () => { findSeq.current++; setRole(''); setRoleText(''); setRoleOpen(true); setFinding(false); setFindErr(''); setErr(''); setSent(null); setCo(null); };
  const change = () => { unverify(); qRef.current.value = ''; qRef.current.focus(); };
  useEffect(() => { if (start) find({ preventDefault() {} }); }, []);
  const find = async e => {
    e.preventDefault();
    if (co) return;
    const v = qRef.current.value.trim();
    if (!v) { setFindErr('Enter your company CID, phone number or email.'); qRef.current.focus(); return; }
    const n = ++findSeq.current;
    setFindErr(''); setFinding(true);
    try {
      const c = await run('lookupCompany', v);
      if (n !== findSeq.current) return;   // the number was edited while we were looking
      if (c.cid !== lastCid.current) { setBuy(newBuy('Individual', c.billing)); setWant(1); setMethod(''); setPay(''); setProdKey('claude'); setPlanKey('pro'); }   // another company: start clean on Claude · Pro
      lastCid.current = c.cid; setCo(c);
    } catch (x) { if (n === findSeq.current) { setFindErr(errMsg(x)); qRef.current.focus(); } }
    finally { if (n === findSeq.current) setFinding(false); }
  };
  const askPrice = async () => {
    const jobRole = role === 'Other' ? roleText.trim() : role; setAskErr('');
    if (jobRole.length < 2) { setAskErr('Type your job role in step 2.'); roleRef.current && roleRef.current.focus(); return; }
    setAsking(true);
    try {
      await run('requestCompanyPrice', { company: co.cid, product: prod.key, plan: plan.key, qty: count, jobRole });
      setCo(c => c && ({ ...c, products: c.products.map(p => p.key !== prod.key ? p : { ...p, plans: p.plans.map(x => x.key === plan.key ? { ...x, asked: true } : x) }) }));
    } catch (x) { setAskErr(errMsg(x)); } finally { setAsking(false); }
  };
  const submit = async e => {
    e.preventDefault();
    if (!co || busyNow) return;
    const jobRole = role === 'Other' ? roleText.trim() : role;
    if (jobRole.length < 2) { setErr('Type your job role in step 2.'); roleRef.current && roleRef.current.focus(); return; }
    if (!plan || plan.ask) { setErr('Choose a plan with a fixed price.'); return; }
    const bad = buyProblem(buy, count, prod.address, co.savedAddress, co.billing); if (bad) { setErr(bad); return; }
    if (!method) { setErr('Choose a payment method: Bank or MFS.'); return; }
    if (!pay) { setErr('Choose the payment status: Paid or Unpaid.'); return; }
    setErr(''); setSent(null); setBusy(true);
    try {
      const r = await run('submitCompanyRequest', { company: co.cid, jobRole, product: prod.key, plan: plan.key, qty: count, ...buyPayload(buy, count, prod.address, co.savedAddress, co.billing), method, paymentStatus: pay });
      setCo(c => c && ({ ...c, savedAddress: c.savedAddress || !!r.savedAddress, history: (r.entries || []).map(x => ({ ...x, fresh: true })).concat(c.history) }));
      setSent(r); setMethod(''); setPay(''); setBuy(b => ({ ...newBuy(b.type), bill: b.bill, other: b.other })); setWant(minN);
    } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  };
  return (<>
    <div className="form-head co-head">
      <div className="co-title"><span className="co-badge"><Ico d={BUILDING} size={20} sw={1.75} /></span><h2>Company Account</h2></div>
      <p>Order an account for your company. Fill in the fields marked <span className="req">*</span>.</p></div>
    <div className="co-grid">
      <div className="co-main">
        <form className="vform" onSubmit={find}>
          <fieldset className="fs"><legend><span className="vstep">1</span>Company lookup</legend>
            <div className="field"><label htmlFor="coQ">Company CID, Phone Number or Email <span className="req">*</span></label>
              <div className="co-find"><input id="coQ" ref={qRef} defaultValue={start ? start.cid : ''} autoComplete="off" placeholder="CID-2603D, 017… or email" disabled={busyNow}
                  aria-invalid={!!findErr} aria-describedby={findErr ? 'coErr' : undefined} onChange={() => { if (co || findErr || finding) unverify(); }} />
                {co ? <Button key="change" type="button" size="lg" disabled={busyNow} onClick={change}>Change</Button>
                  : <Button key="find" type="submit" size="lg" loading={finding}>Find</Button>}</div>
              <div className="muted small">Your CID, a phone number (01…, 8801… or +8801…), or any email saved for your company.</div></div>
            {findErr && <div className="msg err" id="coErr" role="alert">{findErr}</div>}
            {co && <div className="co-card" role="status">
              <div><b>{co.name}</b><div className="muted small"><span className="mono">{co.cid}</span>{co.phone ? ' · ' + co.phone : ''}</div></div>
              <span className="co-ok"><Ico d={I.check} size={14} sw={2.2} />Verified Company</span></div>}
          </fieldset>
        </form>
        {!co && <p className="muted small co-hint">Find your company to start your order.</p>}
        {co && <form className="vform co-reveal" ref={roleBox} onSubmit={e => { e.preventDefault(); shutRole(); }}>
          <fieldset className="fs" disabled={busyNow}><legend id="coRoleL"><span className="vstep">2</span><span>Your job role <span className="req">*</span></span></legend>
            {!showRoles && <div className="co-card co-role">
              <span className="occ-ico"><Ico d={[(JOB_ROLE_OPTIONS.find(o => o.value === role) || {}).icon]} size={20} /></span><b>{typedRole}</b>
              <button type="button" className="btn ghost sm" aria-label={'Change job role, now ' + typedRole} onClick={openRole}>Change</button></div>}
            {showRoles && <><div className="occ occ-2 occ-bare" role="radiogroup" aria-labelledby="coRoleL" aria-required="true" onPointerDown={() => { roleKeys.current = false; }} onKeyDown={roleKey} onClick={roleClick}>
              {JOB_ROLE_OPTIONS.map(o => <RadioCard key={o.value} name="jobRole" o={o} on={role === o.value} onPick={v => { setRole(v); setErr(''); }} required />)}</div>
            {role === 'Other' && <div className="field"><label htmlFor="coRole">Type your job role <span className="req">*</span></label>
              <div className="co-find"><input id="coRole" ref={roleRef} onBlur={roleBlur} value={roleText} onChange={e => { setRoleText(e.target.value); setErr(''); }} maxLength={60} autoComplete="organization-title" placeholder="e.g. Marketing Manager" />
                <button type="submit" className="btn" disabled={!roleText.trim()}>Done</button></div></div>}</>}
          </fieldset>
        </form>}
        {co && !role && <p className="muted small co-hint">Choose your job role to see products and payment.</p>}
        {co && role && <form className="vform co-reveal" onSubmit={submit}>
          <fieldset className="fs" disabled={busyNow}><legend><span className="vstep">3</span>Product</legend>
            <div className="grid g2">
              <div className="field"><label id="coProdL" htmlFor="coProd">Product <span className="req">*</span></label>
                <ProductPicker id="coProd" labelId="coProdL" items={prods} value={prod.key} onPick={pickProd} /></div>
              <div className="field"><label id="coPlanL" htmlFor="coPlan">Plan <span className="req">*</span></label>
                <PlanPicker id="coPlan" labelId="coPlanL" plans={prod.plans} value={plan ? plan.key : ''} onPick={pickPlan} /></div>
            </div>
            {(!plan.ask || (plan.canAsk && !plan.asked)) && <div className="seatrow co-qty"><div><div className="flabel">Quantity</div><div className="muted small">{plan.perSeat ? `How many seats you want, min. ${minN}` : 'How many accounts you want'}</div></div>
              <QtyStepper min={minN} value={count} onChange={setQty} disabled={busyNow} /></div>}
            {!plan.ask && <div className="muted small co-sub">{plan.companyPrice ? (prod.plans.every(p => p.companyPrice || p.ask) ? `${prod.name} plans at company-only prices.` : 'This plan is at your company price.') : `${prod.name} ${prod.plans.some(p => p.companyPrice) ? 'plan at our store price.' : 'plans at our store prices.'}`}</div>}
            <CoDetails prod={prod} plan={plan} count={count} fee={fee} total={total} cid={co.cid} onAsk={askPrice} asking={asking} askErr={askErr} />
          </fieldset>
          {!plan.ask && <fieldset className="fs" disabled={busyNow}><legend><span className="vstep">4</span>Account details</legend>
            <CompanyPurchase v={buy} onChange={v => { setBuy(v); setErr(''); }} qty={count} min={minN} onQty={setQty} needAddr={prod.address} product={prod.name} saved={co.savedAddress} billing={co.billing} disabled={busyNow} />
          </fieldset>}
          {!plan.ask && <><fieldset className="fs" disabled={busyNow}><legend><span className="vstep">5</span>Payment</legend>
            <div className="grid g2">
              <div className="field"><label>Payment method <span className="req">*</span></label>
                <Pick2 label="Payment method" value={method} onChange={setMethod} options={[['Bank', 'Bank'], ['MFS', 'MFS']]} />
                <div className="muted small">MFS = bKash, Nagad and other mobile banking.</div></div>
              <div className="field"><label>Payment status <span className="req">*</span></label>
                <Pick2 label="Payment status" value={pay} onChange={setPay} options={[['Paid', 'Paid'], ['Unpaid', 'Unpaid']]} /></div>
            </div>
            {plan && <div className="co-total"><span className="muted small">{prod.name} {plan.name} · {count} {unit}{count > 1 ? 's' : ''} × {money(plan.price)}{method === 'MFS' ? ' + 1.85% MFS fee' : ''}</span><b>{money(total)}</b></div>}
            <p className="muted small co-noinv">No invoice generated for company orders.</p>
          </fieldset>
          <Button type="submit" variant="filled" size="lg" loading={busyNow} className="wide">Submit Company Request</Button></>}
          <Msg err={err} ok={sent ? `Request ${sent.orderId} sent: ${sent.label || sent.plan}, ${money(sent.total)}. ${!sent.entries.length ? 'Send us the account emails when you have them.' : `${sent.entries.length > 1 ? 'The new emails are' : 'The new email is'} now in Previous Accounts.${sent.entries.length < sent.count ? ' Send us the remaining emails when you have them.' : ''}`}` : ''} />
        </form>}
      </div>
      <PrevAccounts co={co} onIssue={onIssue} />
    </div>
  </>);
}

/* ------------------------------ account ------------------------------ */
/** Short list of finished purchases. The server sends only paid or approved orders (purchaseHistory_ in Code.gs). */
const niceDate = d => { const x = new Date(String(d || '') + 'T00:00:00'); return isNaN(x) ? '' : x.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };
const itemDur = it => /\d+\s*(day|month|year)/i.test(it.plan) ? '' : it.days ? it.days + (it.days === 1 ? ' day' : ' days') : it.months ? durText(it.months) : '';
const HistoryRow = memo(function HistoryRow({ o }) {
  return <div className="ph-row">
    <div className="ph-main">
      {o.items.map((it, k) => <div className="ph-item pl-cell" key={k}><ProductLogo name={it.product} size={28} /><div><b>{it.product}</b>{it.plan && <span className="muted"> · {it.plan}</span>}
        <div className="muted small ph-dur">{[itemDur(it), it.startDate && it.expiryDate ? niceDate(it.startDate) + ' – ' + niceDate(it.expiryDate) : ''].filter(Boolean).join(' · ')}</div></div></div>)}
      <div className="muted small">Ordered {niceDate(o.date)}{o.orderId && <> · <span className="mono">{o.orderId}</span></>}</div>
    </div>
    <div className="ph-side">{o.amount != null && <b>{money(o.amount)}</b>}<Html html={`<span class="badge b-${o.state === 'Paid' ? 'Paid' : 'Done'}">${esc(o.state)}</span>`} /></div>
  </div>;
});
const HistoryModal = memo(function HistoryModal({ open, onOpenChange, list }) {
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Purchase history" size="lg"
      footer={<Btn size="lg" onClick={() => onOpenChange(false)}>Close</Btn>}>
      <div className="phist">
        {list.length ? list.map(o => <HistoryRow key={o.id} o={o} />)
          : <p className="muted">No completed purchases yet. Orders show here once they are paid or approved.</p>}
      </div>
    </Modal>);
});
const AvatarModal = memo(function AvatarModal({ open, onOpenChange, c, onAvatar }) {
  const [sel, setSel] = useState(''); const [busyNow, setBusy] = useState(false); const [err, setErr] = useState('');
  useEffect(() => { if (open) { setSel(c.avatar); setErr(''); } }, [open]);   // eslint-disable-line react-hooks/exhaustive-deps
  const save = async () => { setBusy(true); setErr(''); try { const r = await run('setCustomerAvatar', c.cid, sel); onAvatar(r.avatar); onOpenChange(false); toast('Avatar updated'); } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); } };
  return <Modal open={open} onOpenChange={onOpenChange} title="Choose your avatar" size="md"
    footer={<><Btn size="lg" onClick={() => onOpenChange(false)}>Cancel</Btn><Btn variant="filled" size="lg" loading={busyNow} onClick={save}>Save</Btn></>}>
    <AvatarGrid gender={c.gender} value={sel} onPick={setSel} /><Msg err={err} />
  </Modal>;
});

/* My Orders. Each block is memoized and gets only the data it draws, so switching a tab, opening a window or a live refresh
 * draws only what changed. While the account loads, the same blocks show placeholders of the same size (.sk). */
const Sk = ({ w, h = 14, r }) => <span className="sk" aria-hidden="true" style={{ width: w, height: h, borderRadius: r }} />;
const NONE = [];
const daysText = x => x.daysLeft == null ? '' : x.daysLeft >= 0 ? x.daysLeft + ' day(s) left' : 'expired ' + (-x.daysLeft) + ' day(s) ago';


const AccHead = memo(function AccHead({ c, co, onIssue, refId, me, onShop, onReview, onLogout, onPassword, onAvatar, history, login }) {
  const [avOpen, setAvOpen] = useState(false), [histOpen, setHistOpen] = useState(false);
  const src = avatarSrc(c || me);
  return <div className="card acc-head">
    <div className="acc-who">{src
        ? <button type="button" className="av av-btn" disabled={!c} onClick={() => setAvOpen(true)} title="Change avatar" aria-label="Change avatar">
            <img src={src} alt="" /><span className="av-edit"><Ico d={I.pencil} size={12} sw={2} /></span></button>
        : <span className="av">{initials((c || me).name)}</span>}
      <div><div className="muted small">Welcome back</div><div className="acc-name">{(c || me).name || <Sk w={170} h={20} />}</div>
        <div className="muted"><span className="mono">{(c || me).cid}</span> · {c ? <>Member since {c.registeredAt} {c.status && c.status !== 'Active' && <Html html={badge(c.status)} />}</> : <>Member since <Sk w={92} /></>}</div>
        {c ? refId && <div className="refline"><span className="muted">Refer ID:</span> <ReferPill id={refId} /></div>
          : <div className="refline"><Sk w={140} h={27} r={8} /></div>}
        {c ? (c.gender || c.occupation) && <div className="acc-tags">{c.gender && <span>{c.gender}</span>}{c.occupation && <span>{c.occupation}</span>}</div>
          : <div className="acc-tags"><Sk w={58} h={24} r={999} /><Sk w={96} h={24} r={999} /></div>}</div></div>
    <div className="mrow"><Btn variant="filled" onClick={onShop}>Order a product</Btn><Btn disabled={!c} onClick={() => setHistOpen(true)}>Purchase history</Btn>{co && <InvoiceButton co={co} onIssue={onIssue} />}<Btn onClick={onReview}>Write a review</Btn><Btn disabled={!c} onClick={onPassword}><Ico d={LOCK} size={16} />{login === false ? 'Set password' : 'Password'}</Btn><Btn onClick={onLogout}>Log out</Btn></div>
    {c && <><HistoryModal open={histOpen} onOpenChange={setHistOpen} list={history} />
      <AvatarModal open={avOpen} onOpenChange={setAvOpen} c={c} onAvatar={onAvatar} /></>}
  </div>;
});

const StatCard = memo(function StatCard({ k, v, warn }) {
  return <div className="stat"><div className="k">{k}</div><div className="v" style={warn ? { color: 'var(--amber)' } : undefined}>{v == null ? <Sk w={28} h={22} /> : v}</div></div>;
});

const SubRow = memo(function SubRow({ x, cid }) {
  return <tr><td><ProductCell name={x.service} plan={x.plan} /></td>
    <td className="hide-sm">{x.startDate || '—'}</td><td><b>{x.expiryDate}</b><div className="muted">{daysText(x)}</div></td>
    <td><Html html={badge(x.state)} /></td>
    <td className="right">{!['Renewed', 'Cancelled'].includes(x.state) && <a className="btn line sm" target="_blank" rel="noopener"
      href={wa(`Hi ${BRAND}, I want to renew ${x.service}${x.plan ? ' (' + x.plan + ')' : ''}. My CID is ${cid}.`)}>Renew</a>}</td></tr>;
});
const SubsPanel = memo(function SubsPanel({ subs, cid }) {
  return <><h3>My subscriptions</h3>
    {!subs.length ? <p className="muted">No subscriptions yet.</p>
      : <div className="scroll"><table className="tbl"><thead><tr><th>Service</th><th className="hide-sm">Started</th><th>Expiry date</th><th>Status</th><th /></tr></thead><tbody>
        {subs.map((x, i) => <SubRow key={i} x={x} cid={cid} />)}</tbody></table></div>}</>;
});

const InvRow = memo(function InvRow({ i, cid }) {
  return <div className="inv-row">
    <div><div className="mono b">{i.id}</div>{i.oid && <div className="mono muted small">{i.oid}</div>}<div className="muted small">{i.date}</div></div>
    <div className="inv-items">{i.items.map((p, k) => <div key={k} className="pl-inv"><ProductLogo name={p.service} size={22} /><span><b>{p.service}</b>{p.plan && <span className="muted"> · {p.plan}</span>}{p.expiryDate && <span className="muted small"> · until {p.expiryDate}</span>}</span></div>)}
      {i.items[0].promoType && <PromoTag type={i.items[0].promoType} coupon={i.items[0].couponCode} />}</div>
    <div className="mrow"><Html html={badge(i.status)} /><a className="btn line sm" target="_blank" rel="noopener" href={wa(`Hi ${BRAND}, please send me invoice ${i.id}${i.oid ? ' (' + i.oid + ')' : ''}. My CID is ${cid}.`)}>Get PDF</a></div>
  </div>;
});
const InvPanel = memo(function InvPanel({ list, cid }) {
  return <><h3>My invoices</h3>
    {list.length ? <div className="inv-list">{list.map(i => <InvRow key={i.id} i={i} cid={cid} />)}</div> : <p className="muted">No invoices yet.</p>}</>;
});

const ReqRow = memo(function ReqRow({ r }) {
  return <tr><td className="mono">{r.orderId || r.requestId}</td><td><ProductCell name={r.product} plan={r.plan}>{(r.addons || []).map(x => <div className="muted small" key={x}>+ {x}</div>)}{r.promoType && <PromoTag type={r.promoType} coupon={r.couponCode} />}</ProductCell></td>
    <td className="hide-sm">{r.date}</td><td><Html html={badge(r.status)} /></td></tr>;
});
const ReqPanel = memo(function ReqPanel({ list, onShop }) {
  return <><h3>My product requests</h3>
    {!list.length ? <p className="muted">No requests yet. <a href="#products" onClick={onShop}>Browse products</a></p>
      : <div className="scroll"><table className="tbl"><thead><tr><th>Order ID</th><th>Product / plan</th><th className="hide-sm">Date</th><th>Status</th></tr></thead><tbody>
        {list.map(r => <ReqRow key={r.requestId} r={r} />)}</tbody></table></div>}</>;
});

const SkPanel = ({ title }) => <><h3>{title}</h3><div className="sk-list">{[0, 1].map(i => <div className="sk-row" key={i}>
  <Sk w={28} h={28} r={8} /><span className="sk-2"><Sk w="58%" /><Sk w="38%" h={11} /></span><span className="sk-2"><Sk w="52%" /><Sk w="34%" h={11} /></span><Sk w={64} h={24} r={6} /><Sk w={66} h={34} r={999} /></div>)}</div></>;

const ACC_TABS = [{ value: 'subs', label: 'Plans', title: 'My subscriptions' }, { value: 'inv', label: 'Invoices', title: 'My invoices' }, { value: 'req', label: 'Requests', title: 'My product requests' }, { value: 'chat', label: 'Chat', title: 'Personal chat' }];
const Account = memo(function Account({ acc, me, err, direct, onRetry, onBack, onShop, onReview, onLogout, onPassword, onAvatar, tab, setTab, chatNews, co, onIssue }) {
  const panel = useRef(null), ready = !!acc;
  useEffect(() => { if (ready && tab === 'chat' && panel.current) panel.current.previousElementSibling.scrollIntoView({ block: 'start' }); }, [ready, tab]);   // from the profile menu: straight to the messages
  const tabs = useMemo(() => chatNews ? ACC_TABS.map(t => t.value === 'chat' ? { ...t, label: <>{t.label}<News n={chatNews} /></> } : t) : ACC_TABS, [chatNews]);
  const [enter] = useState(direct ? 'accfade' : 'viewfade');   // the 1.5s page transition plays between pages, not on a direct open
  const c = acc && acc.customer, purchases = acc ? acc.purchases : NONE, s = acc ? acc.summary : {};
  const kept = useRef({});                                    // last invoice objects, so an unchanged invoice row isn't drawn again
  const invList = useMemo(() => {
    const invs = {};
    purchases.forEach(p => { const i = invs[p.invoiceId] = invs[p.invoiceId] || { id: p.invoiceId, oid: p.orderId, date: p.date, status: p.paymentStatus, items: [] }; i.items.push(p); });
    Object.keys(invs).forEach(k => { if (sameData(kept.current[k], invs[k])) invs[k] = kept.current[k]; });
    kept.current = invs;
    return Object.values(invs).sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.id).localeCompare(String(a.id)));
  }, [purchases]);
  return (
    <main className={'shell page widepage acc ' + enter} aria-busy={!acc && !err}>
      <button className="back" type="button" onClick={onBack}><Ico d={I.back} size={16} sw={2} />Back to store</button>
      <AccHead c={c} co={co} onIssue={onIssue} refId={acc && acc.referral ? acc.referral.code : ''} me={me} history={acc && acc.history || NONE} onShop={onShop} onReview={onReview} onLogout={onLogout} onPassword={onPassword} login={acc && acc.login ? acc.login.password : undefined} onAvatar={onAvatar} />
      {!acc && err ? <div className="card acc-err" role="alert"><h3>Your orders didn't load</h3><p className="muted">{err}</p><Btn size="lg" onClick={onRetry}>Try again</Btn></div> : <>
      <div className="stats3">
        <StatCard k="Active subscriptions" v={s.active} />
        <StatCard k="Expiring soon" v={s.expiring} warn={!!s.expiring} />
        <StatCard k="Invoices" v={acc ? invList.length : null} />
      </div>
      {(!acc || acc.referral) && <ReferCard r={acc && acc.referral} />}
      <CouponStrip list={acc ? acc.coupons : NONE} />
      <Seg className="acc-tabs" tabs="acc" aria-label="Account sections" value={tab} onValueChange={setTab} items={tabs} />
      <div ref={panel} className={'card acc-panel' + (tab === 'chat' ? ' has-chat issues' : '')} id="acc-panel" role="tabpanel" aria-labelledby={'acc-tab-' + tab}>
        <div key={tab + (acc ? '' : '-sk')} className="tabfade">
          {!acc ? <SkPanel title={ACC_TABS.find(x => x.value === tab).title} />
            : tab === 'subs' ? <SubsPanel subs={acc.subscriptions} cid={c.cid} />
            : tab === 'inv' ? <InvPanel list={invList} cid={c.cid} />
            : tab === 'chat' ? <PersonalChat key={c.cid} cid={c.cid} phone={localPhone(c.whatsapp)} />
            : <ReqPanel list={acc.requests} onShop={onShop} />}
        </div>
      </div></>}
    </main>);
});

createRoot(document.getElementById('root')).render(<App />);
