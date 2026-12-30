'use strict';
/**
 * Public renewal invoice page: GET /invoice/<id> (the "View & Pay Invoice" link in a renewal reminder). No login.
 * Rendered on the server from Code.gs renewalInvoicePage_; every payment field is a button that copies its value.
 */
const { file } = require('./runtime');

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const bdt = n => 'BDT ' + Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });

/* Shared pieces taken from the files that already hold them: the Orbix logo and the Bank / bKash tiles */
const logoCss = (file('Styles.html').match(/\/\*logo:start\*\/([\s\S]*?)\/\*logo:end\*\//) || [])[1] || '';
const tile = name => (file('Shared.html').match(new RegExp(name + ": '(<svg[\\s\\S]*?</svg>)'")) || [])[1] || '';
/* The store and admin's own product logo (BRAND_ICONS + productLogo) */
const productLogo = (src => new Function('esc', src.slice(src.indexOf('const BRAND_ICONS'), src.indexOf('/** Logo + product name with the plan')) + ';return productLogo;')(esc))(file('Shared.html'));
const qr = file('Qr.html').trim();

const ICON_COPY = '<svg class="ic c" viewBox="0 0 24 24" aria-hidden="true"><path d="M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 0 1-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75a9.06 9.06 0 0 1 1.5.124m7.5 10.376h3.375c.621 0 1.125-.504 1.125-1.125V11.25c0-4.46-3.243-8.161-7.5-8.876a9.06 9.06 0 0 0-1.5-.124H9.375c-.621 0-1.125.504-1.125 1.125v3.5m7.5 10.375H9.375a1.125 1.125 0 0 1-1.125-1.125v-9.25"/></svg>';
const ICON_OK = '<svg class="ic k" viewBox="0 0 24 24" aria-hidden="true"><path d="m4.5 12.75 6 6 9-13.5"/></svg>';
const ICON_TIP = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 18v-5.25m0 0a6.01 6.01 0 0 0 1.5-.189m-1.5.189a6.01 6.01 0 0 1-1.5-.189m3.75 7.478a12.06 12.06 0 0 1-4.5 0m3.75 2.383a14.406 14.406 0 0 1-3 0M14.25 18v-.192c0-.983.658-1.823 1.508-2.316a7.5 7.5 0 1 0-7.517 0c.85.493 1.509 1.333 1.509 2.316V18"/></svg>';
/* The official Bangla QR logo, on its own white background so it reads in dark mode too */
const LOGO_QR = file('BanglaQrLogo.svg').replace(/<!--[\s\S]*?-->\s*/, '').replace('<svg ', '<svg class="bqr" aria-hidden="true" ').trim();

function shell(title, body, about = 'View your renewal details and payment options.') {
  return `<!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
<meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="description" content="${esc(about)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(about)}">
<meta name="theme-color" content="#f5f5f7" id="tc">
<script>(function(){var t=null;try{t=localStorage.getItem('orbix_theme')}catch(e){}if(t!=='light'&&t!=='dark')t=window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.setAttribute('data-theme',t);if(t==='dark')document.getElementById('tc').content='#000000'})()</script>
<style>
${logoCss}
html{--bg:#F5F5F7;--card:#fff;--line:#E5E5EA;--text:#1D1D1F;--muted:#6E6E73;--hover:#F5F5F7;--ink:#1D1D1F;--on-ink:#fff;--ok:#1A7F37;--ok-bg:#EEF9F1;--bad:#C4000F;--bad-bg:#FFF0F0;--wa:#8F4100;--wa-bg:#FFF4E0;--logo:brightness(0);color-scheme:light}
html[data-theme=dark]{--bg:#000;--card:#1C1C1E;--line:#38383A;--text:#F5F5F7;--muted:#A1A1A6;--hover:#2C2C2E;--ink:#F5F5F7;--on-ink:#000;--ok:#30D158;--ok-bg:#0F2A17;--bad:#FF6961;--bad-bg:#2F0F0D;--wa:#FF9F0A;--wa-bg:#2E2208;--logo:brightness(0) invert(1);color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font:16px/1.45 -apple-system,BlinkMacSystemFont,"SF Pro Text",Inter,"Segoe UI",Roboto,system-ui,sans-serif;-webkit-font-smoothing:antialiased;-webkit-text-size-adjust:100%}
main{max-width:560px;margin:0 auto;padding:24px 16px 56px}
.brandlogo{display:block;width:104px;height:24px;filter:var(--logo);margin:4px 0 20px 4px}
.card{background:var(--card);border-radius:18px;padding:20px;margin-bottom:14px}
.top{display:flex;justify-content:space-between;align-items:center;gap:12px}
.no{color:var(--muted);font-size:14px}
.st{font-size:13px;font-weight:700;letter-spacing:.02em;padding:4px 11px;border-radius:99px;background:var(--bad-bg);color:var(--bad)}
.st.paid{background:var(--ok-bg);color:var(--ok)}
h1{font-size:26px;line-height:1.2;letter-spacing:-.015em;margin:14px 0 2px;overflow-wrap:anywhere}
h1 .bicon{flex:none;display:flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:11px;background:#16161a;color:#F5F5F7;font-size:18px;-webkit-print-color-adjust:exact;print-color-adjust:exact} h1 .bicon svg{width:64%;height:64%} h1 .bicon.wide svg{width:86%} h1:has(.bicon){display:flex;align-items:center;gap:12px;margin:14px 0 10px}
.amt{font-size:17px;color:var(--muted);margin:0 0 16px} .amt b{color:var(--text)}
dl{margin:0;border-top:1px solid var(--line)}
dl div{display:flex;justify-content:space-between;gap:20px;padding:10px 0;border-bottom:1px solid var(--line)} dl div:last-child{border:0;padding-bottom:0}
dt{color:var(--muted);flex:none} dd{margin:0;text-align:right;font-weight:500;overflow-wrap:anywhere;min-width:0}
.due{display:inline-block;font-size:13px;font-weight:600;padding:2px 9px;border-radius:99px;background:var(--wa-bg);color:var(--wa);margin-left:6px;white-space:nowrap} .due.late{background:var(--bad-bg);color:var(--bad)} .due.far{background:var(--ok-bg);color:var(--ok)}
h2{font-size:19px;margin:26px 4px 4px} .hint{color:var(--muted);font-size:14px;margin:0 4px 12px}
.mh{display:flex;align-items:center;gap:12px;margin-bottom:8px} .mh svg{width:36px;height:36px;flex:none;border-radius:9px} .mh h3{font-size:17px;margin:0;line-height:1.25} .mh p{margin:0;color:var(--muted);font-size:14px}
.cp{display:flex;align-items:center;justify-content:space-between;gap:14px;width:calc(100% + 20px);margin:0 -10px;padding:9px 10px;min-height:56px;border:0;border-radius:12px;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:background .15s}
.cp:hover,.cp:active{background:var(--hover)} .cp:focus-visible,a:focus-visible{outline:2px solid #0A84FF;outline-offset:2px}
.cp small{display:block;color:var(--muted);font-size:13px} .cp b{display:block;font-size:17px;font-weight:600;font-variant-numeric:tabular-nums;overflow-wrap:anywhere} .cp .x{display:block;color:var(--muted);font-size:13px}
.cp .a{display:flex;align-items:center;gap:6px;flex:none;color:var(--muted);font-size:13px;font-weight:600}
.ic{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round} .k{display:none;stroke-width:2.4}
.cp.done .a{color:var(--ok)} .cp.done .c{display:none} .cp.done .k{display:block}
fieldset{border:0;margin:0;padding:0;min-width:0} legend{font-size:19px;font-weight:700;margin:26px 4px 12px;padding:0}
.opt{position:relative;display:flex;align-items:center;gap:12px;min-height:64px;padding:12px 16px;margin-bottom:8px;background:var(--card);border:2px solid var(--card);border-radius:16px;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:border-color .15s}
.opt:hover{border-color:var(--line)} .opt:has(input:checked),.opt.on{border-color:var(--ink)} .opt:has(input:focus-visible){outline:2px solid #0A84FF;outline-offset:2px}
.opt svg{width:36px;height:36px;flex:none;border-radius:9px} .opt .bqr{height:43px;border-radius:5px} .opt b{display:block;font-size:17px;line-height:1.25;font-weight:600} .opt small{color:var(--muted);font-size:14px} .opt small.free{color:var(--ok);font-weight:500}
.opt input{appearance:none;-webkit-appearance:none;flex:none;width:22px;height:22px;margin:0 0 0 auto;border:2px solid var(--muted);border-radius:50%;cursor:pointer;outline:0} .opt input:checked{border:7px solid var(--ink)}
.tip{display:flex;gap:8px;margin:12px 4px 0;color:var(--muted);font-size:14px} .tip .ic{flex:none}
.final{border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:8px} .final .cp b{font-size:28px;line-height:1.25;letter-spacing:-.015em;font-weight:700}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.qr{display:block;width:100%;height:auto;max-width:280px;margin:6px auto 12px;background:#fff;border-radius:14px;padding:10px}
.btn{display:flex;align-items:center;justify-content:center;min-height:48px;border-radius:99px;background:var(--ink);color:var(--on-ink);font-weight:600;text-decoration:none;padding:10px 20px} .btn.line{background:none;color:var(--text);border:1px solid var(--line);margin-top:10px}
.after p{margin:0 0 14px} .foot{text-align:center;color:var(--muted);font-size:13px;margin:20px 0 0}
#toast{position:fixed;left:50%;bottom:28px;transform:translate(-50%,16px);opacity:0;background:#1D1D1F;color:#fff;border:1px solid #48484A;padding:11px 20px;border-radius:99px;font-size:15px;font-weight:600;pointer-events:none;transition:opacity .18s,transform .18s;white-space:nowrap} #toast.on{opacity:1;transform:translate(-50%,0)}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
</style>
</head>
<body><main><div class="brandlogo" role="img" aria-label="Orbix"></div>${body}</main></body></html>`;
}

/** One click-to-copy row. copy = what lands on the clipboard (amounts without "BDT" or commas, ready to paste in a banking app). */
const row = (label, shown, copy, note) => shown === '' ? '' : `<button type="button" class="cp" data-copy="${esc(copy)}" data-label="${esc(label)}" aria-label="Copy ${esc(label)}: ${esc(shown)}">
  <span><small>${esc(label)}</small><b>${esc(shown)}</b>${note ? `<span class="x">${esc(note)}</span>` : ''}</span><span class="a"><span class="t">Copy</span>${ICON_COPY}${ICON_OK}</span></button>`;

/** One payment choice, and the panel it opens. Nothing is chosen at the start, so every panel starts hidden. */
const option = (id, icon, name, note, free) => `<label class="opt">${icon}<span><b>${name}</b><small${free ? ' class="free"' : ''}>${esc(note)}</small></span><input type="radio" name="pay" value="${id}"></label>`;
const panel = (id, hint, final, details) => `<section class="panel" id="pay-${id}" hidden><h2>Final payment</h2><p class="hint">${hint}</p>
<div class="card"><div class="final">${final}</div>
${details}</div></section>`;

function invoicePage(d) {
  const a = d.amounts, k = d.bank;
  const wa = text => 'https://wa.me/' + encodeURIComponent(d.whatsapp) + '?text=' + encodeURIComponent(text);
  const line = (t, v) => `<div><dt>${t}</dt><dd>${v}</dd></div>`;
  const summary = `<section class="card">
  <div class="top"><span class="no">Renewal invoice ${esc(d.renewalNo)}</span><span class="st${d.paid ? ' paid' : ''}">${d.paid ? 'PAID' : 'UNPAID'}</span></div>
  <h1>${productLogo(d.plan)}<span>${esc(d.plan)}</span></h1>
  <p class="amt">${d.paid ? `<b>${bdt(d.paidAmount || a.base)}</b> paid` : `<b>${bdt(a.base)}</b> to renew`}</p>
  <dl>${line('Customer Name', esc(d.name))}${line('CID', esc(d.cid))}${line('Email', esc(d.email || '—'))}${line('Plan', esc(d.plan))}${line('Plan Type', esc(d.planType))}${line('Duration', esc(d.duration))}${
    line('Renew Date', esc(d.renewDate) + (d.paid ? '' : ` <span class="due${d.daysLeft < 0 ? ' late' : d.daysLeft > 1 ? ' far' : ''}">${esc(d.dueText)}</span>`))}</dl></section>`;
  if (d.paid) {
    return shell('Renewal invoice · ' + d.store, `${summary}
<section class="card after"><p>Your payment is received. Thank you for renewing with ${esc(d.store)}.</p>
<a class="btn" href="${esc(wa(`Hi, I have a question about my renewal invoice ${d.renewalNo} (${d.cid}).`))}">Message us on WhatsApp</a></section>`);
  }
  const body = `${summary}
<form id="pay" autocomplete="off"><fieldset><legend>How do you want to pay?</legend>
${option('bkash', tile('bKash'), 'bKash', `+${d.bkash.fee}% cashout charge`)}
${option('bank', tile('Bank'), 'Bank Transfer', 'No extra charge', true)}
${option('qr', LOGO_QR, 'Bangla QR', 'No extra charge', true)}</fieldset></form>
<p class="tip">${ICON_TIP}<span>Pay by Bank Transfer or Bangla QR to avoid the extra charge.</span></p>
${panel('bkash', 'Personal number, use Send Money. Tap any detail to copy it.',
    row('bKash Final Amount', bdt(a.total), String(a.total), `${bdt(a.base)} + ${bdt(a.charge)} cashout charge (${d.bkash.fee}%)`),
    row('bKash Number', d.bkash.number, d.bkash.number))}
${panel('bank', 'Tap any detail to copy it.', row('Bank Exact Amount', bdt(a.base), String(a.base), 'No extra charge'), [
    row('Bank Name', k.bankName, k.bankName),
    row('Account Name', k.accountName, k.accountName),
    row('Account Number', k.accountNumber, k.accountNumber),
    row('Routing Number', k.routing, k.routing),
    row('Branch', k.branch, k.branch),
    row('SWIFT Code', k.swift, k.swift)].join('\n'))}
${panel('qr', 'Scan with any bank or MFS app. Tap the amount to copy it.', row('Bangla QR Amount', bdt(a.base), String(a.base), 'No extra charge'),
    `<img class="qr" src="data:image/png;base64,${qr}" alt="Bangla QR code for ${esc(k.accountName)}, ${esc(k.bankName)}" width="400" height="566">
<a class="btn line" download="orbix-bangla-qr.png" href="data:image/png;base64,${qr}">Save QR image</a>`)}
<section class="card after" id="after" hidden><p>Once paid, please send a <b>Payment Screenshot</b> with the <b>Reference ID</b>.</p>
<a class="btn" href="${esc(wa(`Hi, I have paid for my renewal.\nInvoice: ${d.renewalNo}\nCID: ${d.cid}\nPlan: ${d.plan}\nReference ID: `))}">Send it on WhatsApp</a></section>
<noscript><style>.panel,#after{display:block!important} #pay{display:none}</style></noscript>
<div id="picked" class="sr" role="status"></div>
${d.hoursLeft === null ? '' : `<p class="foot">This invoice closes in ${d.hoursLeft >= 48 ? Math.floor(d.hoursLeft / 24) + ' days' : d.hoursLeft > 1 ? d.hoursLeft + ' hours' : '1 hour'} if it is not paid.</p>`}
<div id="toast" role="status" aria-live="polite"></div>
<script>
(function(){
  var toast=document.getElementById('toast'),tt;
  function old(t){ // in-app browsers (Messenger, Facebook) may block the clipboard API
    var a=document.createElement('textarea');a.value=t;a.setAttribute('readonly','');a.style.cssText='position:fixed;top:0;opacity:0';document.body.appendChild(a);a.select();a.setSelectionRange(0,t.length);
    var ok=false;try{ok=document.execCommand('copy')}catch(e){}a.remove();return ok}
  function say(t){toast.textContent=t;toast.classList.add('on');clearTimeout(tt);tt=setTimeout(function(){toast.classList.remove('on')},1800)}
  function show(b,ok){
    if(!ok){say('Could not copy. Please type it in.');return}
    say('Copied!');b.classList.add('done');b.querySelector('.t').textContent='Copied!';
    clearTimeout(b._t);b._t=setTimeout(function(){b.classList.remove('done');b.querySelector('.t').textContent='Copy'},1800)}
  document.querySelectorAll('.cp').forEach(function(b){b.addEventListener('click',function(){
    var t=b.dataset.copy;
    if(navigator.clipboard&&window.isSecureContext)navigator.clipboard.writeText(t).then(function(){show(b,true)},function(){show(b,old(t));b.focus()});
    else{show(b,old(t));b.focus()}
  })});
  // Choosing an option opens only its own final amount and details
  var opts=[].slice.call(document.querySelectorAll('.opt input')),calm=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  function pick(){
    var on=null;
    opts.forEach(function(o){o.parentNode.classList.toggle('on',o.checked);document.getElementById('pay-'+o.value).hidden=!o.checked;if(o.checked)on=o});
    document.getElementById('after').hidden=!on;
    return on&&document.getElementById('pay-'+on.value)}
  opts.forEach(function(o){o.addEventListener('change',function(){
    var p=pick(),f=p.querySelector('.final');
    document.getElementById('picked').textContent=o.parentNode.querySelector('b').textContent+' selected. Final payment '+f.querySelector('b').textContent;
    if(f.getBoundingClientRect().bottom>innerHeight)f.scrollIntoView({block:'center',behavior:calm?'auto':'smooth'})
  })});
  window.addEventListener('pageshow',pick);
})();
</script>`;
  return shell('Renewal invoice · ' + d.store, body);
}

/** Deleted after 72 hours, cancelled, or a mistyped link */
function missingPage(CONFIG) {
  return shell('Invoice not available · ' + CONFIG.STORE_NAME, `<section class="card after"><h1>This invoice is no longer available</h1>
<p>Unpaid renewal invoices close after 3 days. If you still want to renew, message us and we will send you a new one.</p>
<a class="btn" href="https://wa.me/${esc(CONFIG.WHATSAPP_BUSINESS)}?text=${encodeURIComponent('Hi, my renewal invoice link has closed. I want to renew. My CID: ')}">Message us on WhatsApp</a></section>`);
}

module.exports = { invoicePage, missingPage, shell, esc, bdt, productLogo, ICON_OK };
