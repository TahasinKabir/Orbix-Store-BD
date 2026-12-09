'use strict';
/**
 * MailApp.sendEmail / GmailApp.sendEmail for the website: sends through SMTP (e.g. Gmail + app password).
 * Code.gs expects sending to finish (or throw) before it carries on, so this waits for a worker thread.
 */
const path = require('path');
const { Worker, MessageChannel, receiveMessageOnPort } = require('worker_threads');
require('nodemailer');   // used by mail-worker.js (listed here so hosts bundle it)

let worker = null, port = null;
function start() {
  const ch = new MessageChannel();
  worker = new Worker(path.join(__dirname, 'mail-worker.js'), { workerData: { port: ch.port2 }, transferList: [ch.port2] });
  worker.unref(); port = ch.port1; port.unref();
  worker.on('error', e => { console.error('mail worker', e); worker = null; });
  worker.on('exit', () => { worker = null; });
}

function toMail(o) {
  const attachments = [];
  Object.entries(o.inlineImages || {}).forEach(([cid, b]) => attachments.push({ cid, filename: b.getName(), content: b._buf, contentType: b.getContentType() }));
  [].concat(o.attachments || []).forEach(b => attachments.push({ filename: b.getName(), content: b._buf, contentType: b.getContentType() }));
  const addr = o.from || process.env.SMTP_FROM || process.env.SMTP_USER;
  return { from: o.name ? { name: o.name, address: addr } : addr, to: o.to, cc: o.cc || undefined, bcc: o.bcc || undefined,
    replyTo: o.replyTo || undefined, subject: o.subject, text: o.body || undefined, html: o.htmlBody || undefined, attachments };
}

function sendSync(o) {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    throw new Error('Email is not set up on the website yet. Add SMTP_USER and SMTP_PASS (see SETUP.md).');
  }
  if (!worker) start();
  const sab = new SharedArrayBuffer(4);
  worker.postMessage({ mail: toMail(o), sab });
  if (Atomics.wait(new Int32Array(sab), 0, 0, 45000) === 'timed-out') throw new Error('The email server took too long to answer.');
  const m = receiveMessageOnPort(port);
  if (!m || !m.message.ok) throw new Error('Email to ' + o.to + ' failed: ' + (m ? m.message.error : 'no answer'));
}

module.exports = { sendSync };
