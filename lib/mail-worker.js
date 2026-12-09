'use strict';
// Runs in a worker thread: sends one email at a time for lib/mailer.js
const { parentPort, workerData } = require('worker_threads');
const nodemailer = require('nodemailer');
const port = workerData.port;
let tx = null;
parentPort.on('message', async ({ mail, sab }) => {
  try {
    if (!tx) {
      const p = Number(process.env.SMTP_PORT || 465);
      tx = nodemailer.createTransport({ host: process.env.SMTP_HOST || 'smtp.gmail.com', port: p, secure: p === 465,
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } });
    }
    await tx.sendMail(mail);
    port.postMessage({ ok: true });
  } catch (e) {
    port.postMessage({ ok: false, error: e && e.message ? e.message : String(e) });
  } finally {
    const f = new Int32Array(sab); Atomics.store(f, 0, 1); Atomics.notify(f, 0);
  }
});
