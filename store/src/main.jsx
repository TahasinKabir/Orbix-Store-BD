/* Orbix customer store page — React + Glisse.
 * Build: cd store && npm install && npm run build  →  legacy/store/store.js (committed; Vercel has no build step).
 * Runs after legacy/Shared.html, so its helpers are globals here: CFG, run, esc, money, waUrl, badge, errMsg, toast,
 * brandMark, productLogo, groupProducts, productMatch, methodOf, methodCharge, chargeText, feeWarning, INV_ICONS, INV_CONTACTS_DEFAULT, WA_SVG, cidVal,
 * normalizePaymentMethod, PM_LOGOS, pmLabel.
 * Rules: solid surfaces, no gradients, only transform/opacity animate, Glisse used for nav glass, segmented control,
 * search, buttons and modals. Cost and profit never reach this page (the server does not send them).
 */
/* global OCCUPATION_OPTIONS, CUST_AV_IDS, CUST_AV_REAL, custAvatar, custAvatarFor, CFG, run, esc, money, waUrl, badge, errMsg, toast, brandMark, productLogo, groupProducts, productMatch, methodOf, methodCharge, chargeText, feeWarning, INV_ICONS, INV_CONTACTS_DEFAULT, WA_SVG, cidVal, normalizePaymentMethod, PM_LOGOS, pmLabel */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { HI, HI_STAR } from './heroicons.js';
import { Button, Glass, Input, Modal, SearchField, SegmentedControl, Select, Sheet } from 'glisse';

/* ------------------------------ helpers ------------------------------ */
const BRAND = 'Orbix';
/* The bundle's own version (?v= on its script tag). When the server reports a newer one, the page updates itself. */
const BUILD = (() => { try { const s = document.querySelector('script[src*="/assets/store.js"]'); return s ? new URL(s.src).searchParams.get('v') || '' : ''; } catch (e) { return ''; } })();
const typing = () => { const a = document.activeElement; return !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName); };
const CONTACTS = Object.assign({}, INV_CONTACTS_DEFAULT, CFG.contacts || {});
const OWNER = CFG.owner || 'Tahasin Kabir';
const catKey = c => String(c || '').toUpperCase() === 'AI' ? 'AI' : 'OTT';   // Music, Video etc. count as OTT
const planType = pl => pl && pl.type ? pl.type : /shared|people|family/i.test(pl && pl.name || '') ? 'Shared' : 'Personal';
const durText = m => { m = Number(m) || 1; return m % 12 === 0 ? (m / 12 === 1 ? '1 year' : m / 12 + ' years') : m + (m === 1 ? ' month' : ' months'); };
const initials = n => String(n || '?').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
const wa = text => waUrl(CFG.whatsapp, text);
/* "Ask" on WhatsApp: one helper for the floating button, product cards and custom-priced plans. */
const ASK_BRAND = 'Orbix Store';
const askText = (about, cid) => `Hi ${ASK_BRAND}, I have a question about ${about || 'your plans'}.${cid ? ` (CID: ${cid})` : ''}`;
const askHref = (about, cid) => wa(askText(about, cid));
const customPriced = pl => !pl || !!pl.isCustomPrice || !(Number(pl.price) > 0);   // a plan with no fixed price is ordered by asking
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
const minSeats = pl => pl && pl.perSeat ? Math.max(1, Number(pl.minQuantity) || 1) : 1;
/** Plan badge ("Popular") and the selected plan's feature list with ticks */
const PlanBadge = ({ pl }) => pl && pl.badge ? <span className="pbadge">{pl.badge}</span> : null;
const PlanFeats = ({ pl }) => pl && pl.features && pl.features.length ? <ul className="pfeats" aria-label={planType(pl) + ' features'}>
  {pl.features.map((f, i) => <li key={i}><svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" d="m5 10.5 3.2 3L15 6.5" /></svg>{f}</li>)}</ul> : null;
const planPrice = pl => customPriced(pl) ? 'Ask' : money(pl.price) + (pl.perSeat ? '/seat' : '');
/** "Netflix Full Account", "Claude Team Ultra" (a plan type that repeats the product's last word drops it) */
const planAbout = (p, pl) => { if (!pl) return p.name; const n = String(p.name), t = planType(pl), last = n.split(' ').pop();
  return n + ' ' + (t.toLowerCase().startsWith(last.toLowerCase() + ' ') ? t.slice(last.length + 1) : t); };
const WaIcon = ({ size = 18 }) => <span className="wa-i" style={{ width: size, height: size }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: WA_SVG }} />;
/** Opens WhatsApp in a new tab */
const AskLink = ({ about, cid, className = 'btn line', children }) =>
  <a className={className} target="_blank" rel="noopener noreferrer" href={askHref(about, cid)}><WaIcon />{children || 'Ask'}</a>;
/** Small "WhatsApp icon + Ask" chip that opens WhatsApp (used wherever a price would be) */
const AskChip = ({ about, cid }) => <a className="ask-chip" target="_blank" rel="noopener noreferrer" href={askHref(about, cid)}
  aria-label={'Ask about ' + about + ' on WhatsApp'}><WaIcon size={16} />Ask</a>;
/** One plan row. A fixed-price plan selects itself; a no-price plan is a link straight to WhatsApp with that plan filled in. */
const PlanRow = ({ p, x, on, onPick, cid }) => customPriced(x)
  ? <a className="plan plan-ask" target="_blank" rel="noopener noreferrer" href={askHref(planAbout(p, x), cid)} aria-label={'Ask about ' + planAbout(p, x) + ' on WhatsApp'}>
      <span className="pl"><span className={'ptype ' + planType(x)}>{planType(x)}</span>{durText(x.months)}</span>
      <span className="ask-chip"><WaIcon size={16} />Ask</span></a>
  : <button type="button" className={'plan' + (on ? ' on' : '')} role="radio" aria-checked={on} onClick={onPick}>
      <span className="pl"><span className={'ptype ' + planType(x)}>{planType(x)}</span>{durText(x.months)}<PlanBadge pl={x} /></span>
      <span className="pp">{planPrice(x)}</span></button>;
const brandKey = p => { const b = brandMark(p.name); return b ? 'b' + b[0] : p.image || String(p.name).toLowerCase(); };

/** Raw HTML from the shared helpers (brand logos, badges, contact icons) */
const Html = ({ html, className, as: Tag = 'span' }) => <Tag className={className} dangerouslySetInnerHTML={{ __html: html }} />;
/** The product's logo everywhere on the store (productLogo in Shared.html, the same one the admin and invoices use).
 * size = px tile (28 in lists); without it the page's CSS sizes the tile. Memoized: each draw makes new gradient ids. */
const ProductLogo = memo(function ProductLogo({ name, image, size }) {
  return <Html as="span" className="iconwrap" html={useMemo(() => productLogo({ name, image }, size), [name, image, size])} />;
});
/** Logo, name and the plan under it (My Orders, purchase history) */
const ProductCell = ({ name, plan, children }) => <div className="pl-cell"><ProductLogo name={name} size={28} /><div><b>{name}</b>{plan && <div className="muted">{plan}</div>}{children}</div></div>;

/* 1.5px Lucide-style line icons */
const Ico = ({ d, size = 24, sw = 1.5 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d.map((x, i) => typeof x === 'string' ? <path key={i} d={x} /> : x)}
  </svg>);
const I = HI;
const Star = ({ on, size = 16 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className={on ? 'star on' : 'star'}>
    {HI_STAR.map((d, i) => <path key={i} d={d} fill="currentColor" fillRule="evenodd" clipRule="evenodd" />)}
  </svg>);
const Stars = ({ n, size }) => <span className="stars" aria-label={`${n} of 5 stars`}>{[1, 2, 3, 4, 5].map(i => <Star key={i} on={i <= n} size={size} />)}</span>;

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

/* ------------------------------ customer session ------------------------------
 * Only the CID, name and avatar are kept on the device. Everything else (orders, phone, email) is fetched from the
 * server by CID after a reload, so the customer list never reaches the browser. */
const SESSION_KEY = 'orbix_customer';
const readSession = () => { try { const s = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); return s && s.cid ? s : null; } catch (e) { return null; } };
const saveSession = c => { const s = { cid: c.cid, name: c.name || '', avatar: c.avatar || '' }; try { localStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch (e) {} return s; };
const clearSession = () => { try { localStorage.removeItem(SESSION_KEY); } catch (e) {} };
const firstName = n => String(n || '').trim().split(/\s+/)[0] || '';
const NOT_FOUND = /^No customer found/i;
const localPhone = p => { const d = String(p || '').replace(/\D/g, ''); return d.length >= 10 ? '0' + d.slice(-10) : ''; };

/* Direct links: /signup (or /new-user, /register), /login, /my-orders. The address follows the view so links can be shared. */
const SIGNUP_PATH = /^\/(signup|new-user|register)\/?$/i;
const pathView = () => SIGNUP_PATH.test(location.pathname) ? 'new' : 'home';
const VIEW_PATH = { new: '/signup', account: '/my-orders', home: '/' };

/* ------------------------------ app ------------------------------ */
function App() {
  const [catalog, setCatalog] = useState(null);
  const [catErr, setCatErr] = useState('');
  const [cat, setCat] = useState('all');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState({});                 // productId → chosen plan index
  const [view, setView] = useState(pathView);
  const [acc, setAcc] = useState(null);
  const [me, setMe] = useState(readSession);          // signed-in customer { cid, name, avatar } (persists in localStorage)
  const [myCid, setMyCid] = useState(() => (readSession() || {}).cid || '');
  const [reviews, setReviews] = useState({ count: 0, average: 0, items: [] });
  const [sales, setSales] = useState({ orders: 0, customers: 0, items: [] });   // Live Sales feed (#live)
  const [cidOpen, setCidOpen] = useState(false);
  const [loginThen, setLoginThen] = useState('');     // 'orders' → open My Orders after signing in
  const [order, setOrder] = useState(null);           // { p, plan }
  const [reviewOpen, setReviewOpen] = useState(false);
  const [regPreset, setRegPreset] = useState(null);   // { productId, plan } when coming from an order
  const [detail, setDetail] = useState(null);         // product shown in the details sheet
  const [stale, setStale] = useState(false);          // a newer version of the store is live
  const viewRef = useRef(view); viewRef.current = view;

  useReveal();
  const loadCatalog = useCallback(() => run('getCatalog').then(setCatalog, e => setCatErr(errMsg(e))), []);
  const loadReviews = useCallback(() => run('getReviews').then(setReviews, () => {}), []);
  const loadSales = useCallback(() => fetch('/api/live-sales', { cache: 'no-store' }).then(r => r.json()).then(d => { if (d && d.ok) setSales(d); }, () => {}), []);
  useEffect(() => { loadCatalog(); loadReviews(); loadSales(); }, [loadCatalog, loadReviews, loadSales]);

  /* Views. Links to #sections go back to the store first. */
  const goHome = useCallback((hash) => {
    setView('home');
    requestAnimationFrame(() => {
      const el = hash && hash.length > 1 ? document.querySelector(hash) : null;
      if (el) el.scrollIntoView({ behavior: 'smooth' }); else window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }, []);
  const showView = useCallback(v => { setView(v); window.scrollTo(0, 0); }, []);
  const accOpen = useRef(false); accOpen.current = !!acc;
  const meRef = useRef(me); meRef.current = me;
  const openLogin = useCallback((then) => { setLoginThen(then === 'orders' ? 'orders' : ''); setCidOpen(true); }, []);
  const openRegister = useCallback(preset => { setRegPreset(preset && preset.productId ? preset : null); setOrder(null); setDetail(null); setCidOpen(false); showView('new'); }, [showView]);
  const onOrder = useCallback((p, plan) => { setDetail(null); setOrder({ p, plan }); }, []);
  const onPick = useCallback((id, k) => setSel(s => ({ ...s, [id]: k })), []);
  const onWrite = useCallback(() => setReviewOpen(true), []);

  /* Sign in: the server matches the phone (017…, 88017…, +88017…), CID (with or without CID-, any case) or email. */
  const signIn = useCallback(async (q, by) => {
    const a = await run('lookupCustomer', q, by || 'cid');
    setAcc(a); setMyCid(a.customer.cid); setMe(saveSession(a.customer));
    return a;
  }, []);
  const signOut = useCallback(() => {
    clearSession(); setMe(null); setAcc(null); setMyCid('');
    if (viewRef.current === 'account') goHome('');
    toast('Signed out');
  }, [goHome]);
  const onLoggedIn = useCallback(a => {
    if (loginThen === 'orders') showView('account');
    else toast('Welcome back, ' + (firstName(a.customer.name) || a.customer.cid));
  }, [loginThen, showView]);
  const openMyOrders = useCallback(async () => {
    if (accOpen.current) return showView('account');
    if (!meRef.current) return openLogin('orders');
    try { await signIn(meRef.current.cid, 'cid'); showView('account'); } catch (x) { openLogin('orders'); }
  }, [showView, openLogin, signIn]);

  /* Keep the address in step with the view (back / forward work), and open /login and /my-orders links. */
  const firstNav = useRef(true);
  useEffect(() => {
    const want = VIEW_PATH[view] || '/';
    if (location.pathname !== want) {
      const first = firstNav.current && /^\/(login|my-orders)\/?$/i.test(location.pathname);
      if (!first) history[firstNav.current ? 'replaceState' : 'pushState'](null, '', want + location.search);
    }
    firstNav.current = false;
  }, [view]);
  useEffect(() => {
    const onPop = () => setView(v => { const w = pathView(); return w === 'home' && /^\/my-orders\/?$/i.test(location.pathname) && accOpen.current ? 'account' : w; });
    window.addEventListener('popstate', onPop);
    if (/^\/login\/?$/i.test(location.pathname)) { history.replaceState(null, '', '/' + location.search); openLogin(); }
    else if (/^\/my-orders\/?$/i.test(location.pathname)) { history.replaceState(null, '', '/' + location.search); openMyOrders(); }
    return () => window.removeEventListener('popstate', onPop);
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps

  /* Stay signed in across reloads: re-fetch the account by its CID. A customer that no longer exists is signed out. */
  useEffect(() => {
    const s = readSession(); if (!s) return;
    run('lookupCustomer', s.cid, 'cid').then(a => { setAcc(a); setMyCid(a.customer.cid); setMe(saveSession(a.customer)); },
      e => { if (NOT_FOUND.test(errMsg(e))) { clearSession(); setMe(null); setMyCid(''); } });
  }, []);


  /* Live refresh: a tiny fingerprint every second; data is fetched again only when it changed. Paused while hidden. */
  const accRef = useRef(acc); accRef.current = acc;
  useEffect(() => {
    let last = { products: null, reviews: null, sales: null, account: null }, busyNow = false;
    const tick = async () => {
      if (busyNow || document.hidden) return;
      busyNow = true;
      try {
        const cid = accRef.current ? accRef.current.customer.cid : '';
        const v = await fetch('/api/live?cid=' + encodeURIComponent(cid), { cache: 'no-store' }).then(r => r.json());
        if (!v || !v.ok) return;
        if (v.build && BUILD && v.build !== BUILD) {
          // Reload straight away unless the person is filling in a form; then offer a Reload button instead.
          if (viewRef.current !== 'new' && !typing() && !document.querySelector('[role=dialog],dialog[open]')) { location.reload(); return; }
          setStale(true);
        }
        if (last.products !== null && v.products !== last.products) setCatalog(await run('getCatalog'));
        if (last.reviews !== null && v.reviews !== last.reviews) setReviews(await run('getReviews'));
        if (last.sales !== null && v.sales !== last.sales) { const d = await fetch('/api/live-sales', { cache: 'no-store' }).then(r => r.json()); if (d && d.ok) setSales(d); }
        const same = accRef.current && accRef.current.customer.cid === cid;
        if (same && v.account && last.account !== null && v.account !== last.account) setAcc(await run('lookupCustomer', cid));
        last = { products: v.products, reviews: v.reviews, sales: v.sales, account: same ? v.account : null };
      } catch (e) { /* offline for a moment: next second */ }
      finally { busyNow = false; }
    };
    const t = setInterval(tick, 1000);
    const vis = () => { if (!document.hidden) tick(); };
    document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', vis); };
  }, []);

  const navLink = useCallback(hash => e => { e.preventDefault(); goHome(hash); }, [goHome]);
  const toProducts = useMemo(() => navLink('#products'), [navLink]);

  return (<>
    <Nav onLink={navLink} live={sales.items.length > 0} me={me} onMyOrders={openMyOrders} onLogin={openLogin} onLogout={signOut} onRegister={openRegister} />
    {view === 'home' && <main key="home" className="viewfade">
      <Hero catalog={catalog} me={me} onBrowse={toProducts} onMyOrders={openMyOrders} onLogin={openLogin} onRegister={openRegister} onOpen={setDetail} />
      <Products catalog={catalog} err={catErr} cat={cat} setCat={setCat} q={q} setQ={setQ} sel={sel} onPick={onPick}
        onOrder={onOrder} onDetail={setDetail} cid={me ? me.cid : ''} />
      <LiveSales data={sales} />
      <Reviews data={reviews} onWrite={onWrite} />
      <Why />
    </main>}
    {view === 'new' && <Register catalog={catalog || []} preset={regPreset} onBack={navLink('')} onMyOrders={() => openLogin('orders')}
      onDone={r => { setMyCid(r.cid); setMe(saveSession(r)); signIn(r.cid, 'cid').catch(() => {}); }} onBrowse={toProducts}
      onContinue={pr => { const p = (catalog || []).find(x => x.productId === pr.productId); const plan = p && (p.plans.find(x => x.name === pr.plan && !customPriced(x)) || p.plans.find(x => !customPriced(x)));
        if (p && plan) setOrder({ p, plan }); else toProducts({ preventDefault() {} }); }} />}
    {view === 'account' && acc && <Account acc={acc} onBack={navLink('')} onShop={navLink('#products')}
      onAvatar={a => { setAcc(x => x && { ...x, customer: { ...x.customer, avatar: a } }); setMe(m => m && saveSession({ ...m, avatar: a })); }}
      onReview={() => setReviewOpen(true)}
      onLogout={signOut} />}
    <Footer onLink={navLink} onMyOrders={openMyOrders} onRegister={openRegister} />
    <AskFab cid={me ? me.cid : ''} />
    {stale && <div className="updbar" role="status"><span>A new version of the store is ready.</span>
      <Button size="sm" variant="filled" onClick={() => location.reload()}>Reload</Button></div>}

    <LoginModal open={cidOpen} onOpenChange={setCidOpen} onLogin={signIn} onDone={onLoggedIn} onRegister={openRegister} />
    <DetailSheet p={detail} k={detail ? sel[detail.productId] || 0 : 0} onClose={() => setDetail(null)} onPick={onPick} onOrder={onOrder} />
    {order && <OrderModal key={order.p.productId + order.plan.name + (acc ? acc.customer.cid : '')} order={order} cid={myCid} acc={acc}
      onLogin={() => openLogin()} onLogout={signOut} onClose={() => setOrder(null)} onRegister={() => openRegister({ productId: order.p.productId, plan: order.plan.name })} />}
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
const Nav = memo(function Nav({ onLink, live, me, onMyOrders, onLogin, onLogout, onRegister }) {
  const [theme, toggleTheme] = useTheme();
  return (
    <header className="navwrap">
      <Glass className="nav" variant="regular">
        <a className="brand" href="#top" onClick={onLink('')} aria-label="Orbix home"><span className="brandlogo" role="img" aria-label="Orbix" /></a>
        <nav className="nav-links" aria-label="Main">
          <a href="#products" onClick={onLink('#products')}>Products</a>
          {live && <a href="#live" className="nav-live" onClick={onLink('#live')}><span className="lv-dot sm" aria-hidden="true" />Live Orders</a>}
          <a href="#reviews" onClick={onLink('#reviews')}>Reviews</a>
          <a href="#why" onClick={onLink('#why')}>Why Orbix</a>
        </nav>
        <div className="nav-cta">
          <button type="button" className="theme-btn" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}><Ico d={theme === 'dark' ? SUN : MOON} size={20} /></button>
          <Button size="md" className="nav-orders" onClick={onMyOrders}>My Orders</Button>
          {me ? <ProfileMenu me={me} onMyOrders={onMyOrders} onLogout={onLogout} />
            : <><Button size="md" className="nav-login" onClick={() => onLogin()}>Login</Button>
              <Button variant="filled" size="md" className="nav-new" onClick={onRegister}>New User</Button></>}
        </div>
      </Glass>
    </header>);
});

/* Floating "Ask on WhatsApp" pill, bottom-right on every view. Adds the CID when signed in. */
function AskFab({ cid }) {
  return <a className="askfab" target="_blank" rel="noopener noreferrer" href={askHref('your plans', cid)}
    aria-label="Ask on WhatsApp" title="Ask us anything on WhatsApp"><WaIcon size={20} /><span>Ask<span className="askfab-x"> on WhatsApp</span></span></a>;
}

/* Signed-in pill: avatar + first name, a small flat menu with My Orders and Log out. Esc / outside click closes it. */
function ProfileMenu({ me, onMyOrders, onLogout }) {
  const [open, setOpen] = useState(false);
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
      <span className="ppill-t">{firstName(me.name) || me.cid}</span>
      <svg className="ppill-chev" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{HI.chevDown.map((d, i) => <path key={i} d={d} />)}</svg>
    </button>
    {open && <div className="pmenu-card" role="menu" aria-label="Account" onKeyDown={onMenuKey}>
      <div className="pmenu-who"><b>{me.name || 'Customer'}</b><span className="mono">{me.cid}</span></div>
      <button type="button" role="menuitem" onClick={pick(onMyOrders)}><Ico d={I.bag} size={18} />My Orders</button>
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
const carTag = p => { const b = (p.plans || []).map(x => x.badge).find(Boolean); return b || (catKey(p.category) === 'AI' ? 'AI' : catKey(p.category) === 'OTT' ? 'Streaming' : p.category || ''); };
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
  price: pl.ask ? 'On request' : money(pl.price) + (pl.perSeat ? ' / seat' : '') });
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
const Products = memo(function Products({ catalog, err, cat, setCat, q, setQ, sel, onPick, onOrder, onDetail, cid }) {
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
        <p className="lead">Exact prices in BDT. Pick a plan and tap Order. We confirm on WhatsApp and send your invoice.</p></div>
        <div className="toolbar" data-reveal="">
          <SegmentedControl className="segs" aria-label="Category" value={cat} onValueChange={setCat} size="lg"
            items={[['all', 'All'], ['AI', 'AI'], ['OTT', 'OTT']].map(([v, l]) => ({ value: v, label: <span className="seglabel">{l}<small>{n(v)}</small></span> }))} />
          <SearchField className="searchf" size="lg" placeholder="Search products" aria-label="Search products" value={q} onValueChange={setQ} />
        </div>
        <div className="pgrid">
          {err ? <div className="empty">{err}</div>
            : !catalog ? [0, 1, 2].map(i => <div key={i} className="ph-card" />)
            : list.length ? list.map(p => <ProductCard key={p.productId} p={p} k={Math.min(sel[p.productId] || 0, Math.max(0, p.plans.length - 1))}
                onPick={onPick} onOrder={onOrder} onDetail={onDetail} cid={cid} />)
            : <div className="empty">No products match. <a href="#" onClick={e => { e.preventDefault(); setQ(''); setCat('all'); }}>Show all products</a> or message us on WhatsApp.</div>}
        </div>
      </div>
    </section>);
});
const ProductCard = memo(function ProductCard({ p, k, onPick, onOrder, onDetail, cid }) {
  const head = (<>
    <button type="button" className="ph" onClick={() => onDetail(p)} aria-label={'Details of ' + p.name}><ProductLogo name={p.name} image={p.image} /><span><span className="pname">{p.name}</span>
      <span className="catx">{catKey(p.category) === 'AI' ? 'AI' : (p.category || 'OTT')} · Details</span></span></button>
    {p.description ? <div className="pdesc">{p.description}</div> : null}</>);
  if (!p.plans.length) return (
    <article className="pcard" data-reveal="" data-stagger="">{head}
      <div className="ask"><b>Price on request</b>Message us for the latest plans and BDT price.</div>
      <div className="pfoot"><div className="sum"><div className="k">Plans</div><div className="v sm"><AskChip about={p.name} cid={cid} /></div></div>
        <AskLink about={p.name} cid={cid} className="btn ask-primary">Ask on WhatsApp</AskLink></div>
    </article>);
  const pl = p.plans[k];
  return (
    <article className="pcard" data-reveal="" data-stagger="">{head}
      <div className="plans" role="radiogroup" aria-label={'Plans for ' + p.name}>
        {p.plans.map((x, i) => <PlanRow key={i} p={p} x={x} on={i === k} cid={cid} onPick={() => onPick(p.productId, i)} />)}
      </div>
      <PlanFeats pl={pl} />
      <div className="pfoot"><div className="sum"><div className="k">{planType(pl)} · {durText(pl.months)}{pl.perSeat ? <span className="minseat">Min. {minSeats(pl)} seats</span> : null}</div>
        <div className={'v' + (customPriced(pl) ? ' sm' : '')}>{customPriced(pl) ? 'Request price' : money(pl.price * minSeats(pl))}</div></div>
        <div className="pact">{customPriced(pl)
          ? <AskLink about={planAbout(p, pl)} cid={cid} className="btn ask-primary">Ask on WhatsApp</AskLink>
          : <><Button variant="filled" size="lg" className="wide" onClick={() => onOrder(p, pl)}>Order</Button>
            <AskLink about={planAbout(p, pl)} cid={cid} className="btn line ask-mini" /></>}</div></div>
    </article>);
});

/* Product details: a Glisse sheet with the description, every plan and Order */
function DetailSheet({ p, k, onClose, onPick, onOrder }) {
  const last = useRef(p); if (p) last.current = p;
  const x = p || last.current;
  if (!x) return null;
  const kk = Math.min(k, Math.max(0, x.plans.length - 1)), pl = x.plans[kk];
  return (
    <Sheet open={!!p} onOpenChange={o => { if (!o) onClose(); }} title={x.name} closeButton handle>
      <div className="dsheet">
        <div className="osum"><ProductLogo name={x.name} image={x.image} /><div><b>{x.name}</b><div className="muted small">{catKey(x.category) === 'AI' ? 'AI' : (x.category || 'OTT')}</div></div>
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

const LiveSales = memo(function LiveSales({ data }) {
  const [all, setAll] = useState(false);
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
                  <b className="lv-name">{x.customerName}</b>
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
  share: ['M12 2v13', 'm16 6-4-4-4 4', 'M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8'],
};
/** The server works the discount out again; this is only what the page shows. */
const refCutOf = price => promoOff({ promoPct: REF_PCT }, Number(price) || 0);
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) { toast('Could not copy. Press and hold to copy it.'); return false; }
}
function useCopied() {
  const [on, setOn] = useState(false); const t = useRef(0);
  useEffect(() => () => clearTimeout(t.current), []);
  return [on, async text => { if (!(await copyText(text))) return; setOn(true); clearTimeout(t.current); t.current = setTimeout(() => setOn(false), 1800); }];
}
/** The whole pill copies the Refer ID */
function ReferPill({ id, big }) {
  const [on, copy] = useCopied();
  return <button type="button" className={'refpill' + (big ? ' big' : '') + (on ? ' on' : '')} onClick={() => copy(id)} aria-label={'Copy Refer ID ' + id}>
    <span className="mono">{id}</span><Ico d={on ? REF_I.check : REF_I.copy} size={big ? 18 : 14} sw={2} /><span className="refpill-ok" role="status">{on ? 'Copied!' : ''}</span></button>;
}
function ReferCard({ r }) {
  const share = async () => {
    const text = `Use my Refer ID ${r.code} at checkout on ${BRAND} and get ${REF_PCT}% off your first online order.`;
    const url = CFG.siteUrl || location.origin;
    if (navigator.share) { try { await navigator.share({ title: BRAND, text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    if (await copyText(text + ' ' + url)) toast('Invite message copied');
  };
  return (
    <section className="card refcard" aria-labelledby="refT">
      <div className="refcard-l"><h3 id="refT"><Ico d={REF_I.gift} size={20} />Refer &amp; Earn</h3>
        <p className="muted">Friends get {REF_PCT}% off their first online order with your Refer ID. You get {REF_PCT}% off your next one after their order is paid.</p>
        <div className="refcard-a"><ReferPill id={r.code} big /><Button onClick={share}><Ico d={REF_I.share} size={16} sw={2} />Share</Button></div></div>
      <dl className="refstats">
        <div><dt>Successful referrals</dt><dd>{r.successful}</dd>{r.pending > 0 && <span className="muted small">{r.pending} waiting for payment</span>}</div>
        <div><dt>{REF_PCT}% off next order</dt><dd className={r.rewards ? 'pos' : ''}>{r.rewards ? r.rewards + ' ready' : 'None yet'}</dd>
          <span className="muted small">{r.rewards ? 'Use one per order at checkout' : 'Earn one for each friend who orders'}</span></div>
      </dl>
    </section>);
}
/** Subtotal → referral discount → payment charge → final total */
const RefBill = ({ price, discount, type, method, fee, total }) => <div className="refbill" aria-live="polite">
  <div><span>Subtotal</span><span>{money(price)}</span></div>
  <div className="pos"><span>{type === 'reward' ? 'Referral reward' : 'Referral discount'} (−{REF_PCT}%)</span><span>−{money(discount)}</span></div>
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
            <p>Share your unique referral code from your profile with friends and family. They get an instant {REF_PCT}% off on final billing, and you earn {REF_PCT}% off your next online purchase after their order is completed.</p></div></div></div>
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
const Footer = memo(function Footer({ onLink, onMyOrders, onRegister }) {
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
            <a href="#why" onClick={onLink('#why')}>Why Orbix</a></div>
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
const LOOKUP_BY = {
  cid:   { label: 'CID',   field: 'Customer ID (CID)', ph: 'CID-2601J',       empty: 'Type your CID after CID- (for example 2601J).' },
  phone: { label: 'Phone', field: 'Phone number',      ph: '01XXXXXXXXX',     empty: 'Type the phone number you registered with.' },
  email: { label: 'Email', field: 'Email address',     ph: 'you@example.com', empty: 'Type the email address you registered with.' },
};
const LOGIN_ORDER = ['phone', 'cid', 'email'];
function LoginModal({ open, onOpenChange, onLogin, onDone, onRegister }) {
  const ref = useRef(null);
  const [by, setBy] = useState('phone');
  const [err, setErr] = useState(''); const [missing, setMissing] = useState(false); const [busyNow, setBusy] = useState(false);
  const focus = d => setTimeout(() => ref.current && ref.current.focus(), d);
  useEffect(() => { if (open) { setErr(''); setMissing(false); focus(60); } }, [open]);
  useEffect(() => { setErr(''); setMissing(false); if (open) focus(30); }, [by]);
  const m = LOOKUP_BY[by];
  const submit = async e => {
    e.preventDefault();
    const v = by === 'cid' ? cidVal(ref.current) : String(ref.current && ref.current.value || '').trim();
    if (!v) { setErr(m.empty); setMissing(false); return; }
    setErr(''); setMissing(false); setBusy(true);
    try { const a = await onLogin(v, by); onOpenChange(false); onDone(a); }
    catch (x) { const t = errMsg(x); if (NOT_FOUND.test(t)) setMissing(true); else setErr(t); }
    finally { setBusy(false); }
  };
  const reg = e => { e.preventDefault(); onRegister(); };
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Log in" size="lg">
      <form className="mform login" onSubmit={submit} noValidate>
        <p className="muted">Sign in with the phone number, CID or email you registered with.</p>
        <SegmentedControl className="lookup-by" aria-label="Sign in with" value={by} onValueChange={setBy} size="md"
          items={LOGIN_ORDER.map(value => ({ value, label: LOOKUP_BY[value].label }))} />
        <label className="flabel" htmlFor="loginIn">{m.field}</label>
        {by === 'cid'
          ? <SearchField key="cid" id="loginIn" ref={ref} data-cid="" placeholder="CID-2603D" autoComplete="off" clearable={false} size="lg"
              aria-invalid={missing || !!err} aria-describedby="loginErr" />
          : <SearchField key={by} id="loginIn" ref={ref} placeholder={by === 'email' ? 'you@example.com' : '017XXXXXXXX'} clearable={false} size="lg"
              type={by === 'email' ? 'email' : 'tel'} inputMode={by === 'email' ? 'email' : 'tel'} autoComplete={by === 'email' ? 'email' : 'tel'}
              aria-invalid={missing || !!err} aria-describedby="loginErr" />}
        <div className="muted small login-hint">{by === 'phone' ? '017…, 88017… and +88017… all work.' : by === 'cid' ? 'With or without CID-, any case. For example 2603D.' : 'The email on your Orbix account.'}</div>
        <div id="loginErr" aria-live="polite">
          {missing ? <div className="msg err">No account found. Check your details or <a href="#" onClick={reg}>create a new account</a>.</div> : <Msg err={err} />}
        </div>
        <Button type="submit" variant="filled" size="lg" loading={busyNow} className="wide">Log in</Button>
        <div className="login-foot">
          <span>New to Orbix? <a href="#" onClick={reg}>Create a new account</a></span>
          <span>Forgot your CID? <a target="_blank" rel="noopener" href={wa(`Hi ${BRAND}, I forgot my CID. Can you help me log in?`)}>Ask us on WhatsApp</a></span>
        </div>
      </form>
    </Modal>);
}

const ORDER_BY = { cid: LOOKUP_BY.cid, phone: LOOKUP_BY.phone };
function OrderModal({ order, cid, acc, onClose, onRegister, onLogin, onLogout }) {
  const { p, plan } = order;
  const min = minSeats(plan);
  const [seats, setSeats] = useState(min);
  const total = (Number(plan.price) || 0) * (plan.perSeat ? seats : 1);
  const ref = useRef(null);
  const [by, setBy] = useState('cid');
  const who = ORDER_BY[by];
  const me = acc && acc.customer;
  const hasAddr = me && me.address && me.address !== 'No need' && String(me.address).length >= 5;
  const needAddr = (CFG.addressProducts || []).some(k => String(p.name || '').toLowerCase().includes(String(k).toLowerCase())) && !hasAddr;
  const [method, setMethod] = useState(normalizePaymentMethod(acc && acc.customer.paymentMethod) || (CFG.methods[0] && CFG.methods[0].name) || '');
  const [note, setNote] = useState('');
  const [err, setErr] = useState(''); const [busyNow, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  /* One referral discount per order: a friend's Refer ID (first online order) or this customer's own reward. */
  const refInfo = (acc && acc.referral) || null;
  const [useReward, setUseReward] = useState(!!(refInfo && refInfo.rewards > 0));
  const [code, setCode] = useState(''); const [okCode, setOkCode] = useState(''); const [codeErr, setCodeErr] = useState(''); const [codeBusy, setCodeBusy] = useState(false);
  const refType = useReward ? 'reward' : okCode ? 'code' : '';
  const cut = refType ? refCutOf(total) : 0, net = round2(total - cut);
  const mm = methodOf(method), fee = methodCharge(mm, net);
  const whoNow = () => me ? { cid: me.cid } : { [by === 'cid' ? 'cid' : 'phone']: by === 'cid' ? cidVal(ref.current) : String(ref.current && ref.current.value || '').trim() };
  const editCode = v => { setCode(v.toUpperCase()); setOkCode(''); setCodeErr(''); };
  const applyCode = async () => {
    const c = code.trim(), w = whoNow();
    if (!c) { setCodeErr('Enter a Refer ID.'); return; }
    if (!(w.cid || w.phone)) { setCodeErr(who.empty); return; }
    setCodeErr(''); setCodeBusy(true);
    try { const r = await run('checkReferral', { ...w, code: c }); setCode(r.code); setOkCode(r.code); setUseReward(false); }
    catch (x) { setOkCode(''); setCodeErr(errMsg(x)); } finally { setCodeBusy(false); }
  };
  const submit = async e => {
    e.preventDefault();
    const byNow = me ? 'cid' : by;
    const c = me ? me.cid : by === 'cid' ? cidVal(ref.current) : String(ref.current && ref.current.value || '').trim();
    if (!c) { setErr(who.empty); return; }
    if (plan.perSeat && !(seats >= min)) { setErr(`Minimum ${min} seats for ${p.name}.`); return; }
    const f = Object.fromEntries(new FormData(e.target));
    setErr(''); setBusy(true);
    try {
      const r = await run('requestProduct', { [byNow === 'cid' ? 'cid' : 'phone']: c, productId: p.productId, plan: plan.name, months: plan.months, qty: plan.perSeat ? seats : undefined, method, note,
        referralCode: useReward ? '' : code.trim(), useReward,
        address: f.address || '', city: f.city || '', postalCode: f.postalCode || '' });
      setDone({ ...r, cid: r.cid || c });
    } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  };
  return (
    <Modal open onOpenChange={o => { if (!o) onClose(); }} title={done ? 'Request sent' : 'Order'} size="lg">
      {done ? <div className="mform center">
        <div className="okmark"><Ico d={I.check} size={28} sw={2} /></div>
        <p>Your order <b className="mono">{done.orderId || done.requestId}</b> for <b>{done.product}</b> ({done.plan}) is received. We'll contact you shortly.</p>
        {done.discount > 0 && <RefBill price={done.price} discount={done.discount} type={done.promoType} method={method} fee={done.fee} total={done.total} />}
        <div className="mrow">
          <Button size="lg" onClick={onClose}>Close</Button>
          <a className="btn lg" target="_blank" rel="noopener" href={MESSENGER}>Message us on Messenger</a>
        </div></div>
      : <form className="mform" onSubmit={submit}>
        <div className="osum"><ProductLogo name={p.name} image={p.image} /><div><b>{p.name}</b>
          <div className="muted"><span className={'ptype ' + planType(plan)}>{planType(plan)}</span> {durText(plan.months)}</div></div>
          <div className="oprice">{money(total)}</div></div>
        {plan.perSeat && <div className="seatrow">
          <div><div className="flabel">Seats</div><div className="muted small">{money(plan.price)} per seat · Min. {min} seats</div></div>
          <div className="stepper" role="group" aria-label="Seats">
            <button type="button" aria-label="Fewer seats" disabled={seats <= min} onClick={() => setSeats(n => Math.max(min, n - 1))}>−</button>
            <input className="tin" inputMode="numeric" aria-label="Seats" value={seats}
              onChange={e => { const v = parseInt(e.target.value.replace(/\D/g, ''), 10); setSeats(Number.isFinite(v) ? Math.min(500, v) : min); }}
              onBlur={() => setSeats(n => Math.max(min, n || min))} />
            <button type="button" aria-label="More seats" disabled={seats >= 500} onClick={() => setSeats(n => Math.min(500, n + 1))}>+</button>
          </div></div>}
        {me ? <div className="whobox">
          <div className="whobox-h"><span className="flabel">Ordering as</span>
            <a href="#" className="small" onClick={e => { e.preventDefault(); onLogout(); }}>Not you? Log out</a></div>
          <div className="whobox-grid">
            <label><span>CID</span><input className="tin" readOnly value={me.cid} /></label>
            <label><span>Phone</span><input className="tin" readOnly value={localPhone(me.whatsapp) || '—'} /></label>
            <label className="wide2"><span>Email</span><input className="tin" readOnly value={me.email || '—'} /></label>
          </div></div>
        : <>
        <SegmentedControl className="lookup-by" aria-label="Order with" value={by} onValueChange={v => { setBy(v); setErr(''); setOkCode(''); setCodeErr(''); }} size="md"
          items={Object.entries(ORDER_BY).map(([value, x]) => ({ value, label: x.label }))} />
        <label className="flabel" htmlFor="ordCid">{by === 'cid' ? 'Your CID' : 'Your phone number'}</label>
        {by === 'cid'
          ? <Input key="cid" id="ordCid" ref={ref} data-cid="" required placeholder="CID-2601J" defaultValue={cid} onInput={() => setOkCode('')} autoComplete="off" clearable={false} />
          : <Input key="phone" id="ordCid" ref={ref} required placeholder="01XXXXXXXXX" type="tel" onInput={() => setOkCode('')} inputMode="tel" autoComplete="tel" clearable={false} />}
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
        <Input id="ordNote" value={note} onValueChange={setNote} placeholder="e.g. email for the account, preferred start date" />
        {refInfo && refInfo.rewards > 0 && <button type="button" role="switch" aria-checked={useReward} className={'refswitch' + (useReward ? ' on' : '')}
          onClick={() => { setUseReward(v => !v); setCode(''); setOkCode(''); setCodeErr(''); }}>
          <Ico d={REF_I.gift} size={20} /><span><b>Apply {REF_PCT}% Referral Reward</b><small>{refInfo.rewards} available · one per order</small></span><i aria-hidden="true" /></button>}
        {!useReward && (!refInfo || refInfo.canUseCode) && <>
          <label className="flabel" htmlFor="ordRef">Have a referral code? <span className="muted">(first online order)</span></label>
          <div className="refin"><input id="ordRef" className="tin mono" value={code} onChange={e => editCode(e.target.value)} placeholder="e.g. REFN89" maxLength={20}
            autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-invalid={!!codeErr} aria-describedby="ordRefMsg"
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); applyCode(); } }} />
            <Button type="button" loading={codeBusy} disabled={!!okCode || !code.trim()} onClick={applyCode}>{okCode ? 'Applied' : 'Apply'}</Button></div>
          <div id="ordRefMsg" className="refmsg" role="status">{okCode ? <span className="pos">✓ {REF_PCT}% referral discount applied</span> : codeErr ? <span className="neg">{codeErr}</span> : null}</div></>}
        {refType ? <RefBill price={total} discount={cut} type={refType} method={method} fee={fee} total={round2(net + fee)} />
        : <div className="ototal">{mm && (mm.fee || mm.flat)
          ? <>{pmLabel(method)} adds {chargeText(mm.fee, mm.flat)} {mm.note || 'charge'}. Total about <b>{money(total + fee)}</b></>
          : <>No extra charge. Total <b>{money(total)}</b></>}</div>}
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
        <div className="mrow"><Button variant="filled" size="lg" onClick={() => onOpenChange(false)}>Done</Button></div>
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
        <SegmentedControl className="lookup-by" aria-label="Verify with" value={by} onValueChange={pickBy} size="md"
          items={REVIEW_ORDER.map(value => ({ value, label: LOOKUP_BY[value].label }))} />
        <div className="co-find">{by === 'cid'
          ? <Input key="cid" id="revWho" ref={ref} data-cid="" aria-label={m.field} placeholder="e.g. CID-1042" defaultValue={cid} autoComplete="off" clearable={false}
              onInput={edited} onKeyDown={whoKey} aria-invalid={!!whoErr} aria-describedby="revWhoMsg" />
          : <Input key={by} id="revWho" ref={ref} aria-label={m.field} placeholder={by === 'email' ? 'e.g. you@example.com' : 'e.g. 017XXXXXXXX'} clearable={false}
              type={by === 'email' ? 'email' : 'tel'} inputMode={by === 'email' ? 'email' : 'tel'} autoComplete={by === 'email' ? 'email' : 'tel'}
              onInput={edited} onKeyDown={whoKey} aria-invalid={!!whoErr} aria-describedby="revWhoMsg" />}
          <Button type="button" size="lg" loading={checking} disabled={!!ver} onClick={() => verify(readWho(), by)}>Verify</Button></div>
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
        <div className="mrow"><Button type="button" size="lg" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="submit" variant="filled" size="lg" loading={busyNow}>Post review</Button></div>
        <p className="muted small center">Only verified Orbix customers can post. Only your first name and last initial are shown — never your CID, phone, or email.</p>
      </form>}
    </Modal>);
}

/* ------------------------------ register ------------------------------ */
/** Occupation radio cards. Native radios, so the form reads the value by `name` and Tab / arrow keys work.
 *  Options come from Shared.html, styles (.occ) from Styles.html; the admin customer form uses the same ones. */
function OccupationCards({ name = 'occupation', value, onChange }) {
  const box = useRef(null);
  const clear = () => { onChange(''); box.current.querySelector('input').focus(); };
  return <div className="occ" role="radiogroup" aria-labelledby={name + '-label'} ref={box}>
    <div className="occ-head"><span className="occ-title" id={name + '-label'}>Occupation</span>
      <button type="button" className="occ-clear" aria-label="Clear occupation" onClick={clear}>Clear</button></div>
    {OCCUPATION_OPTIONS.map(o => <label key={o.value} className="occ-card">
      <input type="radio" className="sr-only" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
      <span className="occ-ico"><Ico d={[o.icon]} size={20} /></span>
      <span className="occ-text"><span className="occ-name">{o.value}</span><span className="occ-sub">{o.sub}</span></span>
      <span className="occ-dot" aria-hidden="true" /></label>)}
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
const startType = () => { try { return /^(vendor|company|wholesale)$/i.test(new URLSearchParams(location.search).get('type') || '') ? 'company' : 'user'; } catch (e) { return 'user'; } };
function Register({ catalog, preset, onBack, onMyOrders, onDone, onBrowse, onContinue }) {
  const [type, setTypeRaw] = useState(startType);
  const setType = t => { setTypeRaw(t); try { const u = new URL(location.href); if (t === 'company') u.searchParams.set('type', 'company'); else u.searchParams.delete('type'); history.replaceState(null, '', u.pathname + u.search + u.hash); } catch (e) {} };
  const [gender, setGender] = useState('');
  const [occupation, setOccupation] = useState('');
  const [avatar, setAvatar] = useState('');
  const [pickAv, setPickAv] = useState(false);
  const chooseGender = g => { setGender(g); const ids = CUST_AV_REAL[g]; setAvatar(ids[Math.floor(Math.random() * ids.length)]); };
  const [err, setErr] = useState(''); const [existing, setExisting] = useState(false);
  const [busyNow, setBusy] = useState(false); const [done, setDone] = useState(null);
  const pp = preset && catalog.find(x => x.productId === preset.productId);

  const submit = async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target));
    if (!gender) { setErr('Select your gender.'); return; }
    data.gender = gender; data.avatar = avatar;
    setErr(''); setExisting(false); setBusy(true);
    try {
      const r = await run('registerCustomer', data);
      if (r.existing) { setExisting(true); return; }
      setDone(r); onDone(r); window.scrollTo(0, 0);
    } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  };
  const copy = () => { navigator.clipboard && navigator.clipboard.writeText(done.cid).then(() => toast('CID copied'), () => {}); };

  return (
    <main className={'shell page viewfade ' + (type === 'company' && !done ? 'copage' : 'narrowpage')}>
      <button className="back" type="button" onClick={onBack}><Ico d={I.back} size={16} sw={2} />Back to store</button>
      {done ? <div className="card center regdone">
        <img className="done-av" src={custAvatar(done.avatar)} alt="" />
        <h2>Welcome, {done.name}!</h2>
        <div className="muted">Your Customer ID</div>
        <div className="cidrow"><span className="cid-big">{done.cid}</span>
          <Button size="md" className="cidcopy" onClick={copy} aria-label="Copy CID"><Ico d={I.copy} size={16} />Copy</Button></div>
        <p className="muted">Save it. You'll use this CID (or your phone number) to order and to check My Orders. We've also emailed it to you.</p>
        <div className="mrow center">
          {pp ? <Button variant="filled" size="lg" onClick={() => onContinue(preset)}>Continue to order {pp.name}</Button>
            : <Button variant="filled" size="lg" onClick={onBrowse}>Browse &amp; Order Products</Button>}
          {pp && <Button size="lg" onClick={onBrowse}>Browse all products</Button>}
        </div>
      </div>
      : <div className="card">
        <SegmentedControl className="acct-type" aria-label="Account type" value={type} onValueChange={setType} size="md" items={ACCOUNT_TYPES} />
        {type === 'company' ? <CompanyForm /> : <>
        <div className="form-head"><h2>Create your account</h2>
          <p>Fill in the fields marked <span className="req">*</span>. You get your Customer ID (CID) right after you submit. You choose products after that.</p></div>
        <form onSubmit={submit} autoComplete="on">
          <fieldset className="fs"><legend>Personal information</legend>
            <div className="field"><label>Full name <span className="req">*</span></label><input name="name" required autoComplete="name" placeholder="e.g. Tahasin Kabir" /></div>
            <div className="grid g2">
              <div className="field"><label>Email address <span className="req">*</span></label><input name="email" type="email" required autoComplete="email" placeholder="e.g. you@gmail.com" /></div>
              <div className="field"><label>Phone number (WhatsApp) <span className="req">*</span></label><input name="whatsapp" required inputMode="tel" autoComplete="tel" placeholder="e.g. 01XXXXXXXXX" /></div>
            </div>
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
          <Button type="submit" variant="filled" size="lg" loading={busyNow} className="wide">Submit &amp; get my CID</Button>
          <Msg err={err} />
          {existing && <div className="msg err">This phone number is already registered. Use <a href="#" onClick={e => { e.preventDefault(); onMyOrders(); }}>My Orders</a> with your phone number or CID, or <a target="_blank" rel="noopener" href={MESSENGER}>message us on Messenger</a>.</div>}
        </form></>}
      </div>}
    </main>);
}

/* Company / Vendor (wholesale) request: account email, billing address, payment method and status.
 * The server files it under Order Updates as Vendor / Wholesale and never makes an invoice for it. */
function Pick2({ label, value, onChange, options }) {
  return <div className="gpick" role="radiogroup" aria-label={label}>{options.map(([v, t]) =>
    <button key={v} type="button" role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{t}</button>)}</div>;
}
/* Company portal helpers (building mark, dates).
 * No invoice is made for company orders; the server files it as Company · Claude under the company's CID. */
/* Lucide "Building2" (ISC) */
const BUILDING = ['M10 12h4', 'M10 8h4', 'M14 21v-3a2 2 0 0 0-4 0v3', 'M6 10H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-2', 'M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16'];
const fmtDay = d => { if (!d) return ''; const t = new Date(d + 'T00:00:00'); return isNaN(t) ? d : t.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };
function PrevAccounts({ co }) {
  const list = co ? co.history : [];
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
  </aside>);
}
/* Company portal: find the company by CID or phone, then order accounts of any product for it (Claude Pro by default).
 * Steps 2 and 3 are not rendered until a company is found. Claude uses the company-only plans; other products their
 * store plans. The server prices the order again on submit. No invoice is made for company orders. */
const MFS_FEE = 0.0185;
const round2 = n => Math.round(n * 100) / 100;
/** What the buyer gets: seats, the kind of account named by the plan ("Full Account", "Family"), else one account per email */
const coAccountType = pl => { if (pl.perSeat) return 'Team (one seat per email)';
  const m = /full account|single screen|two-person|personal|shared|individual|family|student|duo|team|tv\b/i.exec(pl.type || pl.name || '');
  return m ? (m[0].toLowerCase() === 'tv' ? 'TV' : m[0].replace(/\b[a-z]/g, c => c.toUpperCase())) : 'One account per email'; };
/** Summary of the chosen product and plan, under the two dropdowns */
function CoDetails({ prod, plan, count, fee, total, cid }) {
  const unit = plan.perSeat ? 'seat' : 'account', name = plan.type || plan.name;
  return (<section className="co-det" aria-label="Product details">
    <div className="cd-top"><ProductLogo name={prod.name} image={prod.image} />
      <div className="cd-name"><span className="muted small">Product Details</span><b>{prod.name}</b></div>
      {prod.companyPrices && <span className="cd-tag">Company price</span>}</div>
    <dl className="cd-rows">
      {plan.key !== 'ask' && <><div><dt>Plan</dt><dd>{name}</dd></div>
      <div><dt>Duration</dt><dd>{durText(plan.months)}</dd></div>
      <div><dt>Account type</dt><dd>{coAccountType(plan)}</dd></div></>}
      <div><dt>{plan.ask ? 'Price' : `Price per ${unit}`}</dt><dd>{plan.ask ? 'On request' : money(plan.price)}</dd></div>
    </dl>
    <PlanFeats pl={plan} />
    {plan.ask ? <div className="cd-ask"><p className="muted small">This plan has no fixed price. Ask us for a company quote.</p>
        <AskLink about={plan.key === 'ask' ? prod.name : planAbout(prod, plan)} cid={cid} className="btn ask-primary">Ask on WhatsApp</AskLink></div>
      : <div className="cd-total" aria-live="polite"><span className="muted small">{count} {unit}{count > 1 ? 's' : ''} × {money(plan.price)}{fee > 0 ? ` + ${money(fee)} MFS fee (1.85%)` : ''}</span>
        <span className="cd-sum"><span className="muted small">Total</span><b>{money(total)}</b></span></div>}
  </section>);
}
function CompanyForm() {
  const qRef = useRef(null), findSeq = useRef(0), lastCid = useRef('');
  const [co, setCo] = useState(null);
  const [findErr, setFindErr] = useState(''); const [finding, setFinding] = useState(false);
  const [method, setMethod] = useState(''); const [pay, setPay] = useState('');
  const [err, setErr] = useState(''); const [busyNow, setBusy] = useState(false); const [sent, setSent] = useState(null);
  const [prodKey, setProdKey] = useState('claude'); const [planKey, setPlanKey] = useState('pro');
  const newRow = () => ({ id: Math.random().toString(36).slice(2), v: '', address: '', city: '', pc: '' });
  const [rows, setRows] = useState(() => [newRow()]);
  const prods = co ? co.products : [];
  const prod = prods.find(p => p.key === prodKey) || prods[0];
  const plan = prod && (prod.plans.find(p => p.key === planKey) || prod.plans[0]);
  const minN = plan && plan.perSeat ? plan.minSeats || 2 : 1;
  const fitRows = p => { const need = p && p.perSeat ? p.minSeats || 2 : 1; setRows(r => r.length >= need ? r : r.concat(Array.from({ length: need - r.length }, newRow))); };
  const pickProd = k => { const p = prods.find(x => x.key === k) || prods[0]; setProdKey(p.key); const pl = p.plans.find(x => !x.ask) || p.plans[0]; setErr(''); setSent(null); setPlanKey(pl ? pl.key : ''); fitRows(pl); };
  const pickPlan = k => { setPlanKey(k); fitRows(prod.plans.find(x => x.key === k)); };
  const setRow = (id, v, k = 'v') => setRows(r => r.map(x => x.id === id ? { ...x, [k]: v } : x));
  const addRow = () => { setRows(r => r.concat(newRow())); setTimeout(() => { const l = document.querySelectorAll('.co-em input'); l.length && l[l.length - 1].focus(); }, 30); };
  const delRow = id => setRows(r => r.length > minN ? r.filter(x => x.id !== id) : r);
  const count = rows.length;
  const sub = plan ? plan.price * count : 0;
  const fee = method === 'MFS' ? round2(sub * MFS_FEE) : 0, total = round2(sub + fee);
  const unit = plan && plan.perSeat ? 'seat' : 'account';
  /* Any edit to the CID / phone drops the found company: steps 2 and 3 and Previous Accounts go back to empty. */
  const unverify = () => { findSeq.current++; setFinding(false); setFindErr(''); setErr(''); setSent(null); setCo(null); };
  const change = () => { unverify(); qRef.current.value = ''; qRef.current.focus(); };
  const find = async e => {
    e.preventDefault();
    if (co) return;
    const v = qRef.current.value.trim();
    if (!v) { setFindErr('Enter your company CID or phone number.'); qRef.current.focus(); return; }
    const n = ++findSeq.current;
    setFindErr(''); setFinding(true);
    try {
      const c = await run('lookupCompany', v);
      if (n !== findSeq.current) return;   // the number was edited while we were looking
      if (c.cid !== lastCid.current) { setRows([newRow()]); setMethod(''); setPay(''); setProdKey('claude'); setPlanKey('pro'); }   // another company: start clean on Claude · Pro
      lastCid.current = c.cid; setCo(c);
    } catch (x) { if (n === findSeq.current) { setFindErr(errMsg(x)); qRef.current.focus(); } }
    finally { if (n === findSeq.current) setFinding(false); }
  };
  const submit = async e => {
    e.preventDefault();
    if (!co || busyNow) return;
    if (!plan || plan.ask) { setErr('Choose a plan with a fixed price.'); return; }
    const emails = rows.map(x => x.v.trim().toLowerCase()).filter(Boolean);
    if (emails.length < rows.length) { setErr('Fill in every email, or remove the empty ones.'); return; }
    if (new Set(emails).size < emails.length) { setErr('The same email is entered twice.'); return; }
    if (emails.length < minN) { setErr(`${plan.name} needs at least ${minN} seats. Add one email per seat.`); return; }
    if (prod.address) for (const x of rows) {
      const em = x.v.trim();
      if (x.address.trim().length < 5) { setErr(`Enter the billing address for ${em}.`); return; }
      if (x.city.trim().length < 2) { setErr(`Enter the city for ${em}.`); return; }
      if (!/^\d{4}$/.test(x.pc.trim())) { setErr(`Postal code for ${em} must be 4 digits (e.g. 4100).`); return; }
    }
    if (!method) { setErr('Choose a payment method: Bank or MFS.'); return; }
    if (!pay) { setErr('Choose the payment status: Paid or Unpaid.'); return; }
    setErr(''); setSent(null); setBusy(true);
    try {
      const accounts = rows.map(x => prod.address ? { email: x.v.trim().toLowerCase(), address: x.address.trim(), city: x.city.trim(), postalCode: x.pc.trim() } : { email: x.v.trim().toLowerCase() });
      const r = await run('submitCompanyRequest', { company: co.cid, product: prod.key, plan: plan.key, accounts, method, paymentStatus: pay });
      setCo(c => c && ({ ...c, history: (r.entries || [r.entry]).map(x => ({ ...x, fresh: true })).concat(c.history) }));
      setSent(r); setMethod(''); setPay(''); setRows([newRow()]); fitRows(plan);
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
            <div className="field"><label htmlFor="coQ">Company CID or Phone Number <span className="req">*</span></label>
              <div className="co-find"><input id="coQ" ref={qRef} autoComplete="off" placeholder="e.g. CID-2603D or 017XXXXXXXX" disabled={busyNow}
                  aria-invalid={!!findErr} aria-describedby={findErr ? 'coErr' : undefined} onChange={() => { if (co || findErr || finding) unverify(); }} />
                {co ? <Button key="change" type="button" size="lg" disabled={busyNow} onClick={change}>Change</Button>
                  : <Button key="find" type="submit" size="lg" loading={finding}>Find</Button>}</div>
              <div className="muted small">CID- in any case, or 01…, 8801… and +8801… phone numbers.</div></div>
            {findErr && <div className="msg err" id="coErr" role="alert">{findErr}</div>}
            {co && <div className="co-card" role="status">
              <div><b>{co.name}</b><div className="muted small"><span className="mono">{co.cid}</span>{co.phone ? ' · ' + co.phone : ''}</div></div>
              <span className="co-ok"><Ico d={I.check} size={14} sw={2.2} />Verified Company</span></div>}
          </fieldset>
        </form>
        {!co && <p className="muted small co-hint">Find your company to choose products and payment.</p>}
        {co && <form className="vform co-reveal" onSubmit={submit}>
          <fieldset className="fs" disabled={busyNow}><legend><span className="vstep">2</span>New account</legend>
            <div className="grid g2">
              <div className="field"><label id="coProdL" htmlFor="coProd">Product <span className="req">*</span></label>
                <ProductPicker id="coProd" labelId="coProdL" items={prods} value={prod.key} onPick={pickProd} /></div>
              <div className="field"><label id="coPlanL" htmlFor="coPlan">Plan <span className="req">*</span></label>
                <PlanPicker id="coPlan" labelId="coPlanL" plans={prod.plans} value={plan ? plan.key : ''} onPick={pickPlan} /></div>
            </div>
            <div className="muted small co-sub">{prod.name} plans at {prod.companyPrices ? 'company-only' : 'our store'} prices.</div>
            <CoDetails prod={prod} plan={plan} count={count} fee={fee} total={total} cid={co.cid} />
            {!plan.ask && <div className="field"><label htmlFor={'cEm' + rows[0].id}>{plan && plan.perSeat ? 'Seat emails' : 'Account emails'} <span className="req">*</span></label>
              <div className={'co-ems' + (prod.address ? ' with-addr' : '')}>{rows.map((x, i) => <div className="co-acct" key={x.id}>
                <div className="co-em">
                  <span className="co-em-n">{i + 1}</span>
                  <input id={'cEm' + x.id} type="email" value={x.v} onChange={e => setRow(x.id, e.target.value)} autoComplete="off" placeholder={i ? 'e.g. member@company.com' : 'e.g. lead@company.com'} aria-label={'Email ' + (i + 1)} />
                  <button type="button" className="co-em-x" onClick={() => delRow(x.id)} disabled={rows.length <= minN} aria-label={'Remove email ' + (i + 1)} title="Remove"><Ico d={I.xMark} size={16} sw={2} /></button>
                </div>
                {prod.address && <div className="co-addr">
                  <div className="field"><label htmlFor={'cA' + x.id}>Billing address <span className="req">*</span></label>
                    <input id={'cA' + x.id} value={x.address} onChange={e => setRow(x.id, e.target.value, 'address')} autoComplete="off" placeholder="e.g. House 12, Road 3, Agrabad" /></div>
                  <div className="grid g2">
                    <div className="field"><label htmlFor={'cC' + x.id}>City <span className="req">*</span></label><input id={'cC' + x.id} value={x.city} onChange={e => setRow(x.id, e.target.value, 'city')} autoComplete="off" placeholder="e.g. Chattogram" /></div>
                    <div className="field"><label htmlFor={'cP' + x.id}>Postal code <span className="req">*</span></label><input id={'cP' + x.id} value={x.pc} onChange={e => setRow(x.id, e.target.value.replace(/\D/g, '').slice(0, 4), 'pc')} inputMode="numeric" maxLength={4} autoComplete="off" placeholder="e.g. 4100" /></div>
                  </div></div>}
              </div>)}</div>
              <button type="button" className="co-add" onClick={addRow}><Ico d={I.plus} size={16} sw={2} />Add another email</button>
              <div className="muted small">{(plan && plan.perSeat ? 'One email per seat.' : 'Each email becomes its own account.') + (prod.address ? ' Every email needs its own billing address.' : '')}</div></div>}
          </fieldset>
          {!plan.ask && <><fieldset className="fs" disabled={busyNow}><legend><span className="vstep">3</span>Payment</legend>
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
          <Msg err={err} ok={sent ? `Request ${sent.orderId} sent: ${sent.label || sent.plan}, ${money(sent.total)}. ${(sent.count || 1) > 1 ? 'The new emails are' : 'The new email is'} now in Previous Accounts.` : ''} />
        </form>}
      </div>
      <PrevAccounts co={co} />
    </div>
  </>);
}

/* ------------------------------ account ------------------------------ */
/** Short list of finished purchases. The server sends only paid or approved orders (purchaseHistory_ in Code.gs). */
const niceDate = d => { const x = new Date(String(d || '') + 'T00:00:00'); return isNaN(x) ? '' : x.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };
function HistoryModal({ open, onOpenChange, list }) {
  const dur = it => /\d+\s*(day|month|year)/i.test(it.plan) ? '' : it.days ? it.days + (it.days === 1 ? ' day' : ' days') : it.months ? durText(it.months) : '';
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Purchase history" size="lg"
      footer={<Button size="lg" onClick={() => onOpenChange(false)}>Close</Button>}>
      <div className="phist">
        {list.length ? list.map(o => <div className="ph-row" key={o.id}>
          <div className="ph-main">
            {o.items.map((it, k) => <div className="ph-item pl-cell" key={k}><ProductLogo name={it.product} size={28} /><div><b>{it.product}</b>{it.plan && <span className="muted"> · {it.plan}</span>}
              <div className="muted small ph-dur">{[dur(it), it.startDate && it.expiryDate ? niceDate(it.startDate) + ' – ' + niceDate(it.expiryDate) : ''].filter(Boolean).join(' · ')}</div></div></div>)}
            <div className="muted small">Ordered {niceDate(o.date)}{o.orderId && <> · <span className="mono">{o.orderId}</span></>}</div>
          </div>
          <div className="ph-side">{o.amount != null && <b>{money(o.amount)}</b>}<Html html={`<span class="badge b-${o.state === 'Paid' ? 'Paid' : 'Done'}">${esc(o.state)}</span>`} /></div>
        </div>) : <p className="muted">No completed purchases yet. Orders show here once they are paid or approved.</p>}
      </div>
    </Modal>);
}

function Account({ acc, onBack, onShop, onReview, onLogout, onAvatar }) {
  const { customer: c, purchases, subscriptions: subs, requests, summary: s } = acc;
  const [tab, setTab] = useState('subs');
  const [avOpen, setAvOpen] = useState(false); const [avSel, setAvSel] = useState(''); const [avBusy, setAvBusy] = useState(false); const [avErr, setAvErr] = useState('');
  const [histOpen, setHistOpen] = useState(false);
  const canPick = true;
  const saveAv = async () => { setAvBusy(true); setAvErr(''); try { const r = await run('setCustomerAvatar', c.cid, avSel); onAvatar(r.avatar); setAvOpen(false); toast('Avatar updated'); } catch (x) { setAvErr(errMsg(x)); } finally { setAvBusy(false); } };
  const invs = {};
  purchases.forEach(p => { const i = invs[p.invoiceId] = invs[p.invoiceId] || { id: p.invoiceId, oid: p.orderId, date: p.date, status: p.paymentStatus, items: [] }; i.items.push(p); });
  const invList = Object.values(invs).sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.id).localeCompare(String(a.id)));
  const left = x => x.daysLeft == null ? '' : x.daysLeft >= 0 ? x.daysLeft + ' day(s) left' : 'expired ' + (-x.daysLeft) + ' day(s) ago';
  return (
    <main className="shell page widepage viewfade">
      <button className="back" type="button" onClick={onBack}><Ico d={I.back} size={16} sw={2} />Back to store</button>
      <div className="card acc-head">
        <div className="acc-who">{avatarSrc(c)
            ? <button type="button" className="av av-btn" disabled={!canPick} onClick={() => { setAvSel(c.avatar); setAvErr(''); setAvOpen(true); }} title={canPick ? 'Change avatar' : ''} aria-label="Change avatar">
                <img src={avatarSrc(c)} alt="" />{canPick && <span className="av-edit"><Ico d={I.pencil} size={12} sw={2} /></span>}</button>
            : <span className="av">{initials(c.name)}</span>}
          <div><div className="muted small">Welcome back</div><div className="acc-name">{c.name}</div>
            <div className="muted"><span className="mono">{c.cid}</span> · Member since {c.registeredAt} {c.status && c.status !== 'Active' && <Html html={badge(c.status)} />}</div>
            {acc.referral && <div className="refline"><span className="muted">Refer ID:</span> <ReferPill id={acc.referral.code} /></div>}
            {(c.gender || c.occupation) && <div className="acc-tags">{c.gender && <span>{c.gender}</span>}{c.occupation && <span>{c.occupation}</span>}</div>}</div></div>
        <div className="mrow"><Button variant="filled" onClick={onShop}>Order a product</Button><Button onClick={() => setHistOpen(true)}>Purchase history</Button><Button onClick={onReview}>Write a review</Button><Button onClick={onLogout}>Log out</Button></div>
      </div>
      <div className="stats3">
        <div className="stat"><div className="k">Active subscriptions</div><div className="v">{s.active}</div></div>
        <div className="stat"><div className="k">Expiring soon</div><div className="v" style={{ color: s.expiring ? 'var(--amber)' : 'inherit' }}>{s.expiring}</div></div>
        <div className="stat"><div className="k">Invoices</div><div className="v">{invList.length}</div></div>
      </div>
      {acc.referral && <ReferCard r={acc.referral} />}
      <SegmentedControl className="acc-tabs" aria-label="Account sections" value={tab} onValueChange={setTab} size="lg"
        items={[{ value: 'subs', label: 'Plans' }, { value: 'inv', label: 'Invoices' }, { value: 'req', label: 'Requests' }]} />
      {tab === 'subs' && <div className="card tabfade">
        <h3>My subscriptions</h3>
        {subs.length ? <div className="scroll"><table className="tbl"><thead><tr><th>Service</th><th className="hide-sm">Started</th><th>Expiry date</th><th>Status</th><th /></tr></thead><tbody>
          {subs.map((x, i) => <tr key={i}><td><ProductCell name={x.service} plan={x.plan} /></td>
            <td className="hide-sm">{x.startDate || '—'}</td><td><b>{x.expiryDate}</b><div className="muted">{left(x)}</div></td>
            <td><Html html={badge(x.state)} /></td>
            <td className="right">{!['Renewed', 'Cancelled'].includes(x.state) && <a className="btn line sm" target="_blank" rel="noopener"
              href={wa(`Hi ${BRAND}, I want to renew ${x.service}${x.plan ? ' (' + x.plan + ')' : ''}. My CID is ${c.cid}.`)}>Renew</a>}</td></tr>)}
        </tbody></table></div> : <p className="muted">No subscriptions yet.</p>}
      </div>}
      {tab === 'inv' && <div className="card tabfade">
        <h3>My invoices</h3>
        {invList.length ? <div className="inv-list">{invList.map(i => <div className="inv-row" key={i.id}>
          <div><div className="mono b">{i.id}</div>{i.oid && <div className="mono muted small">{i.oid}</div>}<div className="muted small">{i.date}</div></div>
          <div className="inv-items">{i.items.map((p, k) => <div key={k} className="pl-inv"><ProductLogo name={p.service} size={22} /><span><b>{p.service}</b>{p.plan && <span className="muted"> · {p.plan}</span>}{p.expiryDate && <span className="muted small"> · until {p.expiryDate}</span>}</span></div>)}
            {i.items[0].promoType && <span className="reftag"><Ico d={REF_I.gift} size={12} sw={2} />{REF_PCT}% {i.items[0].promoType === 'reward' ? 'referral reward' : 'referral discount'}</span>}</div>
          <div className="mrow"><Html html={badge(i.status)} /><a className="btn line sm" target="_blank" rel="noopener" href={wa(`Hi ${BRAND}, please send me invoice ${i.id}${i.oid ? ' (' + i.oid + ')' : ''}. My CID is ${c.cid}.`)}>Get PDF</a></div>
        </div>)}</div> : <p className="muted">No invoices yet.</p>}
      </div>}
      {tab === 'req' && <div className="card tabfade">
        <h3>My product requests</h3>
        {requests.length ? <div className="scroll"><table className="tbl"><thead><tr><th>Order ID</th><th>Product / plan</th><th className="hide-sm">Date</th><th>Status</th></tr></thead><tbody>
          {requests.map(r => <tr key={r.requestId}><td className="mono">{r.orderId || r.requestId}</td><td><ProductCell name={r.product} plan={r.plan}>{r.promoType && <span className="reftag"><Ico d={REF_I.gift} size={12} sw={2} />{REF_PCT}% {r.promoType === 'reward' ? 'referral reward' : 'referral discount'}</span>}</ProductCell></td>
            <td className="hide-sm">{r.date}</td><td><Html html={badge(r.status)} /></td></tr>)}
        </tbody></table></div> : <p className="muted">No requests yet. <a href="#products" onClick={onShop}>Browse products</a></p>}
      </div>}
      <HistoryModal open={histOpen} onOpenChange={setHistOpen} list={acc.history || []} />
      <Modal open={avOpen} onOpenChange={setAvOpen} title="Choose your avatar" size="md"
        footer={<><Button size="lg" onClick={() => setAvOpen(false)}>Cancel</Button><Button variant="filled" size="lg" loading={avBusy} onClick={saveAv}>Save</Button></>}>
        {canPick && <AvatarGrid gender={c.gender} value={avSel} onPick={setAvSel} />}<Msg err={avErr} />
      </Modal>
    </main>);
}

createRoot(document.getElementById('root')).render(<App />);
