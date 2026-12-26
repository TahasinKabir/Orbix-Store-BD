'use strict';
/**
 * How a login code reaches the customer: by email (the same SMTP account as every other Orbix email) or to their phone.
 *
 * Email works as soon as SMTP_USER and SMTP_PASS are set (SETUP.md). SMS works as soon as ALPHA_SMS_KEY is set. For another SMS or WhatsApp
 * service, add it to PHONE; the first one with its key set is used, or the one named in OTP_PHONE. Keys belong in environment variables,
 * never in this file: the repository is public. SMS costs money: lib/otp.js counts them and stops at the daily limit from the admin panel.
 *
 *   PHONE.example = { ready: () => !!process.env.EXAMPLE_KEY, async send(phone, code) { ... } };
 *
 * phone = full international form without + (8801XXXXXXXXX). send() must throw when the message is refused.
 */
const nodemailer = require('nodemailer');
const PHONE = {
  /** Alpha SMS, https://sms.bd/api. Its rules ask for the brand name in every message. */
  alphasms: {
    ready: () => !!process.env.ALPHA_SMS_KEY,
    async send(phone, code, brand) {
      const r = await fetch(process.env.ALPHA_SMS_URL || 'https://api.sms.net.bd/sendsms', { method: 'POST', signal: AbortSignal.timeout(8000),
        body: new URLSearchParams({ api_key: process.env.ALPHA_SMS_KEY, to: phone, msg: `Your ${brand} login code is ${code}. It works for 5 minutes. Never share it with anyone.` }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || Number(d.error) !== 0 || d.error == null) throw new Error('Alpha SMS answered ' + (d.error || r.status) + ': ' + (REFUSED[d.error] || 'not accepted'));
    },
  },
};
const REFUSED = { 400: 'wrong or missing details', 403: 'no permission', 405: 'the API key is not accepted', 410: 'the SMS account has expired', 416: 'no valid number', 417: 'the SMS balance is too low', 420: 'the text was blocked' };

let tx = null;
const email = {
  ready: () => !!(process.env.SMTP_USER && process.env.SMTP_PASS),
  async send(to, code, brand) {
    const port = Number(process.env.SMTP_PORT || 465);
    tx = tx || nodemailer.createTransport({ host: process.env.SMTP_HOST || 'smtp.gmail.com', port, secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000 });
    await tx.sendMail({ from: { name: brand, address: process.env.SMTP_FROM || process.env.SMTP_USER }, to, subject: `${code} is your ${brand} login code`,
      text: `Your ${brand} login code is ${code}.\n\nIt works once and for 5 minutes. If you didn't ask for it, you can ignore this email. Never share the code: ${brand} will not ask you for it.`,
      html: `<div style="font-family:-apple-system,'Segoe UI',Arial,sans-serif;max-width:440px;margin:0 auto;padding:28px 24px;color:#1d1d1f">
<p style="margin:0 0 6px;font-size:15px">Your ${brand} login code</p>
<p style="margin:0 0 18px;font-size:40px;line-height:1.2;font-weight:700;letter-spacing:10px">${code}</p>
<p style="margin:0 0 10px;font-size:15px;line-height:1.5">It works once and for 5 minutes.</p>
<p style="margin:0;font-size:13px;line-height:1.5;color:#6e6e73">If you didn't ask for it, you can ignore this email. Never share the code: ${brand} will not ask you for it.</p></div>` });
  },
};
const phone = () => { const n = process.env.OTP_PHONE || Object.keys(PHONE).find(k => PHONE[k].ready()) || ''; return Object.hasOwn(PHONE, n) && PHONE[n].ready() ? PHONE[n] : null; };

/** The ways that really work now: { email, phone } with only the ready ones in it */
function senders() {
  const out = {}; if (email.ready()) out.email = email; const p = phone(); if (p) out.phone = p;
  return out;
}
module.exports = { PHONE, senders };
