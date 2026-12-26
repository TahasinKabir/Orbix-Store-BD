'use strict';
/**
 * How a login code reaches the customer: by email (the same SMTP account as every other Orbix email) or to their phone.
 *
 * Email works as soon as SMTP_USER and SMTP_PASS are set (SETUP.md). For the phone, add an SMS or WhatsApp service to PHONE and set the
 * environment variable OTP_PHONE to its name. Its keys belong in environment variables too, never in this file: the repository is public.
 *
 *   PHONE.example = { ready: () => !!process.env.EXAMPLE_KEY, async send(phone, code) { ... } };
 *
 * phone = full international form without + (8801XXXXXXXXX). send() must throw when the message is refused.
 */
const nodemailer = require('nodemailer');
const PHONE = {};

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
const phone = () => { const s = Object.hasOwn(PHONE, process.env.OTP_PHONE || '') ? PHONE[process.env.OTP_PHONE] : null; return s && s.ready() ? s : null; };

/** The ways that really work now: { email, phone } with only the ready ones in it */
function senders() {
  const out = {}; if (email.ready()) out.email = email; const p = phone(); if (p) out.phone = p;
  return out;
}
module.exports = { PHONE, senders };
