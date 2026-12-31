# Orbix website (v3.1) — setup

Orbix now runs as a normal website. All data lives in your **Neon Postgres** database instead of the Google Sheet.
The screens and features are the same as v3.0.

| Address | What it is |
|---|---|
| `https://your-domain/` | Customer portal (register, my profile, products) |
| `https://your-domain/admin` | Admin panel (same login as before) |
| `https://your-domain/setup` | One-time import from Google Sheets (only works while `SETUP_KEY` is set) |

## What's inside

- `legacy/` — your v3.0 Code.gs and HTML screens, unchanged except: `Shared.html` calls `/api` instead of `google.script.run`, and `SERVER_VERSION` is `3.1`.
- `lib/` — the server: runs Code.gs in Node, with the Google parts swapped out:
  - Sheet tabs → Postgres tables (`customers`, `invoices`, `payments`, `subscriptions`, `products`, `requests`, `expenses`, `admins`, `activity_log`)
  - Script Properties (Settings, Policy, contacts) → `app_settings` table
  - Login sessions → `app_cache` table
  - Gmail (MailApp) → any SMTP account (Gmail with an app password works)
  - Daily 9 AM trigger → Vercel Cron calling `/api/cron/daily` (9:00 AM Dhaka)
- `db/schema.sql` — the table definitions (the site creates them by itself on first start).
- `scripts/ExportSettings.gs` — optional helper to bring your saved Settings over from Apps Script.
- `scripts/import-sheet.js` — command-line import (same as the /setup page).

Existing admin passwords keep working: the password hashes are copied as they are.

## 1. Neon (database)

1. In the Neon console, open your project (or create one). Region: **AWS Asia Pacific (Singapore)** is closest to Bangladesh and matches `vercel.json`.
2. Click **Connect**, turn on **Connection pooling**, and copy the connection string (starts with `postgresql://`, host contains `-pooler`).
   Keep it private: you paste it only into Vercel in step 3, never into chat.

## 2. Put the code on GitHub

1. Create a **private** repository on github.com (e.g. `orbix-web`).
2. Upload the contents of this folder (drag the files and folders into "Add file → Upload files"). Do not upload `node_modules`.

## 3. Vercel (hosting)

1. On vercel.com: **Add New → Project →** import the `orbix-web` repository. Framework preset: **Other**. Leave build settings empty.
2. Before deploying, open **Environment Variables** and add:

| Name | Value |
|---|---|
| `DATABASE_URL` | the Neon connection string from step 1 |
| `CRON_SECRET` | any long random text (protects the daily job) |
| `SETUP_KEY` | any long random text (for the one-time import; remove it afterwards) |
| `SMTP_USER` | the Gmail address emails are sent from |
| `SMTP_PASS` | a Gmail **app password** (Google Account → Security → 2-Step Verification → App passwords) |
| `SMTP_FROM` | optional: a different "from" address that your Gmail is allowed to send as |
| `ALPHA_SMS_KEY` | optional: API key of Alpha SMS (sms.bd). Login codes are then sent by SMS, up to the daily limit in Settings → Login codes |
| `OTP_PHONE` | optional: name of the SMS / WhatsApp service to use, when there is more than one (see `lib/otp-senders.js`) |
| `OTP_SECRET` | optional: key for login codes; without it one is made from `DATABASE_URL` |
| `ACCOUNT_KEY` | recommended: a long random text that locks the account passwords customers send with company orders. Without it the key is made from `OTP_SECRET` or `DATABASE_URL`, and passwords can no longer be opened after that value changes. Never change it once it is set |
| `APP_TIMEZONE` | optional, default `Asia/Dhaka` |

3. Click **Deploy**. Open `https://<project>.vercel.app/healthz` — it should say `{"ok":true}`.

If the Neon project is not in Singapore, change `"regions": ["sin1"]` in `vercel.json` to the Vercel region nearest to it.

## 4. Move your data from Google Sheets

1. (Optional, brings over Settings/Policy/contacts) In your Apps Script project add a new script file, paste `scripts/ExportSettings.gs`, select `exportSettingsForWebsite` and click **Run**.
2. In the Google Sheet: **File → Download → Microsoft Excel (.xlsx)**. Make sure the **Admins** tab is included (unhide it if hidden; step 1 does that for you).
3. Open `https://<your site>/setup`, enter your `SETUP_KEY`, choose the .xlsx file, tick the box and click **Import**. It shows how many rows went into each table.
4. Log in at `/admin` with your usual ID and password and check the numbers on Overview.
5. In Vercel, delete the `SETUP_KEY` variable and redeploy, so the import page is switched off.

Do this before you start using the website: the import **replaces** everything in the database.
(Until you import, an empty database has the default login `admin` / `Orbix@2026`.)

## 5. Your own domain

Vercel → your project → **Settings → Domains → Add**, e.g. `admin.yourdomain.com` (or the bare domain).
Vercel shows one DNS record to add at your domain registrar (usually a `CNAME` to `cname.vercel-dns.com`, or an `A` record for a bare domain). HTTPS is set up automatically.

## Day to day

- The daily job (reminder emails, inactive customers, digest, monthly P&L on the 1st) runs at 9:00 AM Dhaka by itself.
- To see or back up the data: Neon console → **Tables**, or any Postgres tool. Neon also keeps point-in-time restore history.
- The Google Sheet and Apps Script are no longer used once you switch; keep them as a backup copy.
- The old desktop .exe still talks to the Apps Script link; use the website (it works on phone and PC) or ask for a desktop build that points at the website.

## Running it on your own computer (optional)

```
npm install
set DATABASE_URL=postgresql://...      (PowerShell: $env:DATABASE_URL="postgresql://...")
npm start                               → http://localhost:3000/admin
```

The same code also runs on Render, Railway or any Node 20+ host (`npm start`); there, call `/api/cron/daily` once a day with the header `Authorization: Bearer <CRON_SECRET>`.
