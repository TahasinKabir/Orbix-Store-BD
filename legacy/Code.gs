/************************************************************************
 *  ORBIX — OTT & AI Subscription Manager  (Google Apps Script backend)
 *  Database = the Google Sheet this script is attached to
 *  (or the sheet whose ID you put in CONFIG.SHEET_ID).
 *
 *  SETUP (one time):
 *   1. Open your Google Sheet → Extensions → Apps Script.
 *   2. Paste this as Code.gs. Add HTML files named: Index, Admin, Styles.
 *   3. Edit CONFIG below (WhatsApp, admin email, payment info, fees).
 *   4. Select  setup  in the toolbar → Run → approve permissions.
 *      (creates all sheets, the admin login and the daily reminder job)
 *   5. Deploy → New deployment → type "Web app"
 *        Execute as: Me    |    Who has access: Anyone
 *   6. Customer portal = web-app URL
 *      Admin panel     = web-app URL + ?page=admin
 ************************************************************************/

const CONFIG = {
  BRAND: 'Orbix',
  SITE_URL: 'https://orbixbd.vercel.app', // public address used in links sent to customers
  STORE_NAME: 'Orbix Store BD',         // used in renewal emails / WhatsApp messages
  TAGLINE: 'Premium AI & OTT Subscriptions',
  SHEET_ID: '',                         // blank = the sheet this script is attached to
  OWNER_NAME: 'Tahasin Kabir',
  // Contact links. The invoice header shows WhatsApp (WHATSAPP above), Facebook and Email; the store footer also shows Messenger and LinkedIn.
  CONTACT_LINKS: {
    linkedin: 'https://www.linkedin.com/in/tahasin-kabir/',
    facebook: 'https://www.facebook.com/tahasinkabir86',
    messenger: 'https://m.me/tahasinkabir86',
    email: 'orbixstorebd@gmail.com',
  },
  // Store homepage "About me" card. photo = https:// image URL of your photo ('' shows your initials).
  FOUNDER: {
    title: 'Founder, Orbix',
    photo: '/assets/founder.jpg',   // served by app.js from legacy/store/
    bio: 'Hi, I\'m Tahasin. I started Orbix to make premium AI tools and streaming services easy to buy in Bangladesh: ' +
         'genuine subscriptions, fair BDT prices, and payment by bank transfer or bKash. I handle every order myself, ' +
         'so you always talk to a real person on WhatsApp or Messenger, from your first question to each renewal.',
    location: 'Dhaka, Bangladesh',
  },
  OWNER_FACEBOOK: 'https://www.facebook.com/tahasinkabir86',   // owner's Facebook profile (Settings can override)
  WHATSAPP_BUSINESS: '8801766968514',   // WhatsApp 01766968514 (country code, no + or spaces)
  ADMIN_EMAIL: '',                      // daily digest goes here (blank = your Google account)
  CURRENCY: '৳',
  CID_PREFIX: 'CID-',                   // CID-2601J = year 26 · customer no. 01 · J (month joined)
  INV_PREFIX: 'INV-',
  OID_PREFIX: 'OID-',      // one Order ID per order (store request or admin order); a request keeps it when billed

  DEFAULT_ADMIN_ID: 'admin',            // used only the first time setup() runs
  DEFAULT_ADMIN_PASSWORD: 'Orbix@2026', // change after first login (Admin → Settings)
  SESSION_SECONDS: 21600,               // 6 h login session

  // ---- Reminders ----
  REMIND_DAYS_BEFORE: [2, 1, 0],        // email customer 2 days before, 1 day before, and on expiry day
  EXPIRING_DAYS: 2,                     // 'Expiring' = 2 days or less left
  ACTIVE_BILLING_DAYS: 40,              // active customer = bought within the last 40 days (a monthly plan + 10-day grace)
  CUSTOMER_INACTIVE_DAYS: 40,           // no purchase for 40 days and no plan in grace → customer becomes Inactive
  RENEWAL_GRACE_DAYS: 10,               // a plan that expired 10 days ago or less still counts as active
  EXPIRED_WATCH_DAYS: 7,                // show expired-not-renewed subs in your digest (and Today's reminders) for 7 days
  SOON_DAYS: 3,                         // Overview "Expiring within 3 days" card + manual reminder queue
  FOLLOW_KEEP_DAYS: 14,                 // Follow-up (Renew later) keeps a sub only up to 14 days after expiry; gone from day 15
  SENT_KEEP_DAYS: 15,                   // Reminders Sent / Follow-up drop a sub that is still not renewed 15 days after expiry,
                                        // and a reminder with no reply 15 days after it was sent
  REMIND_BEFORE_DAYS: 2,                // Overview "Reminder" card: expiring within 2 days ...
  REMIND_AFTER_DAYS: 1,                 // ... or expired 1 day ago; from day 2 after expiry only in Expired
  FOLLOWUP_DAYS: 2,                     // Today's reminders keeps expired subs through day 2 after expiry (follow-up), then only in Expired
  DAILY_HOUR: 9,                        // daily job runs ~9 AM (sheet time zone)

  // ---- Billing / payment methods ----
  // fee / flat = what the CUSTOMER pays extra (% and fixed ৳), added on top of (subtotal − discount).
  // costPct / costFlat = what YOU actually pay for that method. Charge − your cost = extra profit.
  // e.g. bKash: customer pays 1.85%, your real cash-out cost is 0.85% → 1% goes to profit.
  // note = what the charge is (shown in the warning). account = shown to customers.
  // logo = optional image URL or data URI of the official logo (leave '' to show a colour badge).
  // Only two payment methods. Everything here can also be changed in Admin → Settings → Payments.
  PAYMENT_METHODS: [
    { name: 'Bank', label: 'Bank', short: 'Bank', type: 'Bank', fee: 0, flat: 0, costPct: 0, costFlat: 0,
      color: '#00539b', logo: '', banglaQr: true,
      bankName: 'Eastern Bank PLC', accountName: 'Tahasin Kabir Rubai', accountNumber: '1341240001107', routing: '095260671',
      branch: 'Begum Rokeya Sarani, Dhaka North City Corporation', branchShort: 'Begum Rokeya Sarani', swift: 'EBLDBDDH',
      account: 'A/C Name: Tahasin Kabir Rubai · A/C No: 1341240001107 · Routing: 095260671 · Branch: Begum Rokeya Sarani · Swift: EBLDBDDH' },
    { name: 'bKash', label: 'bKash', short: 'bKash', type: 'Mobile', fee: 1.85, flat: 0, costPct: 0.85, costFlat: 0,
      note: 'cash-out charge', color: '#e2136e', logo: '', number: '01766968514',
      account: '01766968514 (Personal) · Send Money' },
  ],
  PAYMENT_NOTE: 'After paying, send your TrxID with your CID on WhatsApp.',
  // Shown whenever a method with an extra charge (bKash) is selected. {fee} is replaced with the %.
  FEE_WARNING: 'A {charge} surcharge applies to {method} payments. Pay via bank to avoid additional charges.',
  USD_RATE: 122,                        // BDT per 1 USD — used to turn your $ cost into ৳ (edit in Settings)
  SHOW_AMOUNTS_TO_CUSTOMER: false,
  // Starting text for Policy & Rules. Edit it any time in Admin → Settings (no code needed).
  DEFAULT_POLICY: [
    'Sample — replace with your own Policy & Rules (Admin → Settings).',
    '1. Subscriptions start after full payment is confirmed.',
    '2. Shared accounts must not be shared further or have their password / profile changed.',
    '3. Payments are non-refundable once account details have been delivered.',
    '4. Renew before the expiry date to avoid interruption.',
    '5. Bank / bKash extra charges are paid by the customer.',
  ].join('\n'),
  // Billing address is asked ONLY when the chosen product name contains one of these words.
  ADDRESS_PRODUCTS: ['GPT', 'Claude'],
  ADDRESS_NOT_NEEDED: 'No need',        // written in the sheet when no address is required
  ADDRESS_WARNING: 'Your billing address is used only for ChatGPT / Claude subscriptions (they require it for payment verification). It is not shared or used for anything else.',      // customer page shows profile + purchase months only (no prices / totals)
  EXPENSE_CATEGORIES: ['Account purchase', 'Ads & marketing', 'Internet & tools', 'Salary', 'Rent', 'Refund', 'Other'],
  MONTHLY_REPORT_EMAIL: true,           // email last month's P&L to you on the 1st of every month
  // Product catalog (added once by setup, hidden until you set prices). price / cost are per month.
  CATALOG: [
    ['Netflix', 'OTT', 'https://www.netflix.com', ['Personal', 'Shared']],
    ['Amazon Prime Video', 'OTT', 'https://www.primevideo.com', ['Personal']],
    ['YouTube Premium', 'OTT', 'https://www.youtube.com/premium', ['Individual', 'Family member']],
    ['Spotify Premium', 'Music', 'https://www.spotify.com/premium', ['Individual', 'Family member']],
    ['ChatGPT', 'AI', 'https://chatgpt.com', ['Personal', 'One-time', 'Shared', 'Renewable']],
    ['Claude', 'AI', 'https://claude.ai', ['Pro', 'Max', 'Ultra']],
    ['Google AI Plus / Gemini Pro', 'AI', 'https://gemini.google.com', ['AI Plus', 'Gemini Pro']],
    ['HeyGen', 'AI', 'https://www.heygen.com', ['Creator']],
    ['Runway', 'AI', 'https://runwayml.com', ['Standard']],
    ['ElevenLabs', 'AI', 'https://elevenlabs.io', ['Starter', 'Creator']],
  ],
  /* Price list (Dec 2026): the one place the store, order form, Products tab and New Order read their plans from.
     Applied once to the Products table (CATALOG_REV); after that edit prices in Admin → Products.
     Plan: [type, months, price ৳, flags]. flags: isCustomPrice (no fixed price: "Ask on WhatsApp" on the store,
     price typed by hand in New Order), perSeat + minQuantity (price is per seat), badge ('Popular'), features (list). */
  /* Claude plans for registered companies only (Company tab on /signup, never on the public store).
     Default wholesale prices in ৳; a company's own price for a plan (Customers → Edit → Products & Pricing) overrides it. */
  COMPANY_PLANS: [
    { key: 'pro',  name: 'Claude Pro',  price: 2710, cost: 2500 },   // cost = admin-only default costing price
    { key: 'max',  name: 'Claude Max',  price: 14350 },
    { key: 'team', name: 'Claude Team', price: 3335, perSeat: true, minSeats: 2 },
  ],
  // Optional extras at the store checkout, each a switch of its own. price is added once, to the first invoice only (its own line, no
  // subscription), so renewals keep the plan's price. Discounts are for the plan, never for these. products = saved product names.
  // key = the requests column that keeps what was charged (add it to SHEETS.REQUESTS and to NUM in lib/schema.js). text = small line on the store.
  ADDONS: [
    { key: 'readyEmail', name: 'Ready-made email', text: 'We provide the email.', price: 150, products: ['Claude'] },
    { key: 'verifyFix', name: 'Fix verification problem', text: '', price: 150, products: ['Claude'] }],
  STORE_MAX_SEATS: 100,   // most seats in one store order of a per-seat plan (Claude Team); admin can bill more
  // Referral program (store orders only): a friend's code gives this % off their first online order, and once that order
  // is paid the code's owner gets the same % off one online order. See REFERRAL PROGRAM below.
  REFERRAL_PCT: 5,
  CATALOG_REV: '2026-12-20c',
  PRODUCT_CATALOG: [
    { match: /^netflix$/i, name: 'Netflix', category: 'OTT', url: 'https://www.netflix.com', plans: [
      ['Shared Profile', 1, 270], ['Single Screen', 1, 350], ['TV', 1, 450],
      // Personal plans. Their costing prices are saved in Admin → Products only (this file is public); plans keep them by name.
      ['Full Account Mobile', 1, 476], ['Full Account Basic', 1, 600], ['Full Account Standard', 1, 1124], ['Full Account Premium', 1, 1455],
      // The general plan from before those four: kept for renewing old orders, hidden on the store (storePlans in products-config.js)
      ['Full Account', 1, 0, { isCustomPrice: true }]] },
    { match: /^youtube premium$/i, name: 'YouTube Premium', category: 'OTT', url: 'https://www.youtube.com/premium', plans: [
      ['Student', 1, 295, { cost: 194.35 }], ['Individual', 1, 571, { cost: 320.85 }], ['Two-person', 1, 732, { cost: 481.85 }], ['Family', 1, 985, { cost: 734.85 }]] },
    { match: /^spotify/i, name: 'Spotify', rename: true, category: 'OTT', url: 'https://www.spotify.com/premium', plans: [
      ['Student', 1, 226, { badge: 'Popular', features: ['1 verified Premium account', 'Discount for eligible students', 'Cancel anytime'] }],
      ['Individual', 1, 352, { features: ['1 Premium account', 'Cancel anytime'] }],
      ['Duo', 1, 594, { features: ['2 Premium accounts', 'For couples at the same address', 'Cancel anytime'] }],
      ['Family', 1, 686, { features: ['Up to 6 Premium accounts', 'Parental controls for the plan manager', 'Cancel anytime'] }]] },
    { match: /^amazon prime/i, name: 'Amazon Prime Video', category: 'OTT', url: 'https://www.primevideo.com', plans: [
      ['Prime Video', 1, 99], ['Prime Video', 3, 199], ['Prime Video', 6, 399]] },
    { match: /^claude$/i, name: 'Claude', category: 'AI', url: 'https://claude.ai', plans: [
      ['Pro', 1, 3060, { cost: 2500 }], ['Max (5x)', 1, 16675], ['Ultra (20x)', 1, 31750]] },
    { match: /^claude team$/i, name: 'Claude Team', category: 'AI', url: 'https://claude.ai', after: /^claude$/i, plans: [
      ['Team (per seat)', 1, 3650, { perSeat: true, minQuantity: 2 }], ['Team Max (5x)', 1, 19955], ['Team Ultra', 1, 0, { isCustomPrice: true }]] },
    { match: /^(gemini|google ai plus)/i, name: 'Gemini', rename: true, category: 'AI', url: 'https://gemini.google.com', plans: [
      ['Google AI Plus', 1, 250], ['Google AI Pro (Shared)', 1, 550], ['Google AI Pro (Personal)', 1, 3150],
      ['Google AI Ultra 5x', 1, 10400], ['Google AI Ultra 20x', 1, 0, { isCustomPrice: true }]] },
    { match: /^elevenlabs$/i, name: 'ElevenLabs', category: 'AI', url: 'https://elevenlabs.io', plans: [
      ['Starter', 1, 1013, { features: ['30k credits/mo', '20 Studio Projects', 'Instant Voice Cloning', 'Access to Dubbing Studio',
        'Commercial License for Speech & Music', 'Everything in Free'] }],
      ['Creator', 1, 3463, { badge: 'Popular', features: ['121k credits/mo', '1,000 Studio Projects', 'Professional Voice Cloning',
        '192kbps quality audio', 'Additional credits via Pay as you go', 'Everything in Starter'] }],
      ['Pro', 1, 15732, { features: ['600k credits/mo', '3,000 Studio Projects', '44.1kHz PCM audio output via API', 'Everything in Creator'] }]] },
    { match: /^chatgpt$/i, name: 'ChatGPT', category: 'AI', url: 'https://chatgpt.com', plans: [
      ['GPT Go', 1, 913], ['GPT Plus', 1, 3060]] },
  ],
  DURATIONS: [1, 2, 3, 6, 12],          // months offered for every plan (custom days also allowed on invoices)
  SERVICES: [
    'Netflix', 'Amazon Prime Video', 'Disney+ Hotstar', 'YouTube Premium', 'Spotify',
    'Hoichoi', 'Chorki', 'Bongo', 'ChatGPT Plus', 'Claude Pro', 'Gemini Advanced',
    'Perplexity Pro', 'Midjourney', 'Canva Pro', 'Other',
  ],
};

/** Bump when the admin app needs new server functions. The desktop app warns when the server is older. */
const SERVER_VERSION = '4.34';

const SHEETS = {
  CUSTOMERS: {
    name: 'User Details',          // newest user is always on top (row 2) — LIFO
    newestFirst: true,
    headers: ['CID', 'Name', 'Phone / WhatsApp', 'Email', 'Product Wanted', 'Address', 'City', 'Postal Code', 'Payment Method',
              'Registered At', 'Status', 'Notes', 'Gender', 'Type', 'Representative', 'All Emails', 'Facebook / Messenger',
              'Accounts (JSON)', 'Custom Plan URL', 'Custom Plan Price', 'Costing Bill', 'Selling Bill', 'Bill Profit', 'Occupation', 'Avatar',
              'Company Selling Price', 'Company Costing Price', 'Company Plan Prices (JSON)', 'Demo', 'Refer ID', 'Job Role', 'Added By', 'Price Requests (JSON)'],
    keys:    ['cid', 'name', 'whatsapp', 'email', 'product', 'address', 'city', 'postalCode', 'paymentMethod',
              'registeredAt', 'status', 'notes', 'gender', 'type', 'repName', 'emails', 'messenger',
              'accountsJson', 'customUrl', 'customPrice', 'costBill', 'sellBill', 'billProfit', 'occupation', 'avatar',
              'coSellPrice', 'coCostPrice', 'coPricesJson', 'isDemo', 'referId', 'jobRole', 'addedBy', 'priceAsksJson'],   // priceAsksJson = plans without a price this company asked a price for; jobRole = the company representative's; each order keeps its own. addedBy = 'admin': typed in on the admin panel, never auto-deleted
    textCols: [1, 3, 8],
  },
  BILLS: {
    name: 'Invoices',
    headers: ['Invoice ID', 'Date', 'CID', 'Customer Name', 'Items', 'Subtotal', 'Discount', 'Payment Method',
              'Charge %', 'Charge', 'Total', 'Paid', 'Due', 'Status', 'Notes', 'Created By', 'Items JSON', 'Cost', 'Profit', 'Charge ৳ (flat)', 'Charge Cost', 'Order ID', 'Demo',
              'Promo Type', 'Promo Code', 'Promo CID', 'Promo %', 'Promo Discount', 'Coupon ID'],
    keys:    ['invoiceId', 'date', 'cid', 'name', 'itemsText', 'subtotal', 'discount', 'method',
              'feePct', 'fee', 'total', 'paid', 'due', 'status', 'notes', 'createdBy', 'itemsJson', 'cost', 'profit', 'feeFlat', 'feeCost', 'orderId', 'isDemo',
              'promoType', 'promoCode', 'promoCid', 'promoPct', 'promoDiscount', 'couponId'],   // promoDiscount is a part of discount, not on top of it
    textCols: [1, 3],
  },
  PAYMENTS: {
    name: 'Payments',
    headers: ['Payment ID', 'Date', 'Invoice ID', 'CID', 'Amount', 'Method', 'TrxID / Ref', 'Received By', 'Demo'],
    keys:    ['paymentId', 'date', 'invoiceId', 'cid', 'amount', 'method', 'trxId', 'receivedBy', 'isDemo'],
    textCols: [1, 3, 4, 7],
  },
  SUBS: {
    name: 'Subscriptions',
    headers: ['Sub ID', 'CID', 'Customer Name', 'Service', 'Plan', 'Start Date', 'Expiry Date', 'Price',
              'Invoice ID', 'Status', 'Last Reminder', 'Reminders Sent', 'Cost', 'Manual Reminder At', 'Manual Reminder Via', 'Declined At',
              'Reply Status', 'Reply Note', 'Reply Check Back', 'Reply At', 'Demo'],
    keys:    ['subId', 'cid', 'name', 'service', 'plan', 'startDate', 'expiryDate', 'price',
              'invoiceId', 'status', 'lastReminder', 'remindersSent', 'cost', 'nudgeAt', 'nudgeVia', 'declinedAt',
              'replyStatus', 'replyNote', 'replyDate', 'replyAt', 'isDemo'],
    textCols: [1, 2, 9],
  },
  PRODUCTS: {
    name: 'Products',
    headers: ['Product ID', 'Name', 'Category', 'Description', 'Image URL', 'Website URL', 'Plans JSON', 'Active', 'Sort'],
    keys:    ['productId', 'name', 'category', 'description', 'image', 'url', 'plansJson', 'active', 'sort'],
    textCols: [1, 7],
  },
  REQUESTS: {
    name: 'Requests',
    headers: ['Request ID', 'Date', 'CID', 'Customer Name', 'WhatsApp', 'Product ID', 'Product', 'Plan', 'Months',
              'Price', 'Cost', 'Payment Method', 'Customer Note', 'Status', 'Invoice ID', 'Handled By',
              'Payment Charge', 'Charge Cost', 'Customer Pays', 'Net Profit', 'Order ID',
              'Account Type', 'Account Email', 'Address', 'City', 'Postal Code', 'Payment Status', 'Invoice Required', 'Accounts (JSON)',
              'Order Source', 'Live Feed Approved', 'Live Published At', 'Demo',
              'Promo Type', 'Promo Code', 'Promo CID', 'Promo %', 'Promo Discount', 'Coupon ID', 'Ready-made Email', 'Fix Verification', 'Job Role', 'Quantity', 'Purchase Type'],
    keys:    ['requestId', 'date', 'cid', 'name', 'whatsapp', 'productId', 'product', 'plan', 'months',
              'price', 'cost', 'method', 'note', 'status', 'invoiceId', 'handledBy',
              'fee', 'feeCost', 'total', 'profit', 'orderId',
              'accountType', 'accountEmail', 'billAddress', 'billCity', 'billPostal', 'paymentStatus', 'invoiceRequired', 'accountsJson',
              'channel', 'liveFeedApproved', 'livePublishedAt', 'isDemo',
              'promoType', 'promoCode', 'promoCid', 'promoPct', 'promoDiscount', 'couponId', 'readyEmail', 'verifyFix', 'jobRole', 'qty', 'purchaseType'],   // purchaseType = company orders: Individual or Team (purchaseType_).
    // readyEmail, verifyFix = what each extra cost (CONFIG.ADDONS), a part of price. The order's one discount: a referral code, a reward or a coupon. price stays the full price; total and profit are after promoDiscount
    textCols: [1, 3, 5, 6, 15],
  },
  EXPENSES: {
    name: 'Expenses',
    headers: ['Expense ID', 'Date', 'Category', 'Description', 'Amount', 'Paid Via', 'Added By'],
    keys:    ['expenseId', 'date', 'category', 'description', 'amount', 'method', 'addedBy'],
    textCols: [1],
  },
  ADMINS: {
    name: 'Admins',
    headers: ['Admin ID', 'Password Hash', 'Salt', 'Created At', 'Name', 'Phone / WhatsApp', 'Email', 'Role', 'Avatar'],
    keys:    ['id', 'hash', 'salt', 'createdAt', 'name', 'phone', 'email', 'role', 'avatar'],
    textCols: [1, 2, 3, 6],
  },
  READY_MAILS: {
    name: 'Ready Mails',           // pre-made email accounts handed out for 1-month subscriptions
    headers: ['Mail ID', 'Email Address', 'Password', 'Notes', 'Status', 'CID', 'Customer Name', 'Start Date', 'Expiry Date',
              'Assigned By', 'Created At', 'History (JSON)'],
    keys:    ['mailId', 'email', 'password', 'notes', 'status', 'cid', 'name', 'startDate', 'expiryDate',
              'assignedBy', 'createdAt', 'historyJson'],
    textCols: [1, 2, 3, 4, 6],
  },
  REVIEWS: {
    name: 'Reviews',               // customer reviews for the store page; shown only once an admin approves them
    headers: ['Review ID', 'Date', 'CID', 'Customer Name', 'Product', 'Rating', 'Comment', 'Status', 'Handled By'],
    keys:    ['reviewId', 'date', 'cid', 'name', 'product', 'rating', 'comment', 'status', 'handledBy'],
    textCols: [2, 4, 6],
  },
  RENEWALS: {
    name: 'Renewal Invoices',      // unpaid invoice behind the link in a renewal reminder; not a sale (see renewalId_)
    headers: ['Renewal ID', 'Renewal No', 'Sub ID', 'CID', 'Customer Name', 'Price', 'Status', 'Created At', 'Created By', 'Invoice ID', 'Demo'],
    keys:    ['renewalId', 'renewalNo', 'subId', 'cid', 'name', 'price', 'status', 'createdAt', 'createdBy', 'invoiceId', 'isDemo'],
    textCols: [1, 2, 3, 4, 10],
  },
  COUPONS: {
    name: 'Coupons',               // discount codes made in the admin (see COUPONS below). Blank limit = no limit; [] = all customers / all products
    headers: ['Coupon ID', 'Code', 'Discount Type', 'Discount Value', 'Customers (JSON)', 'Products (JSON)', 'Max Uses', 'Uses Per Customer',
              'Minimum Order', 'Expiry Date', 'Status', 'Created At', 'Created By'],
    keys:    ['couponId', 'code', 'discountType', 'discountValue', 'cidsJson', 'productIdsJson', 'maxUses', 'perCustomer',
              'minOrder', 'expiryDate', 'status', 'createdAt', 'createdBy'],
    textCols: [1, 2, 5, 6],
  },
  LOG: {
    name: 'Log',
    headers: ['Time', 'Actor', 'Action', 'Details'],
    keys:    ['time', 'actor', 'action', 'details'],
    textCols: [],
  },
};

const DATETIME_KEYS = ['registeredAt', 'createdAt', 'time', 'date'];

/* ============================== WEB APP ============================== */

function doGet(e) {
  const page = (e && e.parameter && e.parameter.page) === 'admin' ? 'Admin' : 'Index';
  const t = HtmlService.createTemplateFromFile(page);
  t.config = publicConfig_();
  return t.evaluate()
    .setTitle(CONFIG.BRAND + (page === 'Admin' ? ' — Admin' : ''))
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .addMetaTag('mobile-web-app-capable', 'yes')
    .addMetaTag('apple-mobile-web-app-capable', 'yes')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * Online JSON API — used by the Orbix Admin desktop app (works from any PC, anywhere).
 * Body: {"fn":"adminLogin","args":["admin","password"]}  →  {"ok":true,"result":...}
 * Only admin functions are exposed; every one except login needs a valid session token.
 */
function doPost(e) {
  const API = {
    adminLogin: adminLogin, adminLogout: adminLogout, adminDashboard: adminDashboard,
    adminSaveCustomer: adminSaveCustomer, adminCreateInvoice: adminCreateInvoice,
    adminRecordPayment: adminRecordPayment, adminUpdateInvoice: adminUpdateInvoice,
    adminDeleteInvoice: adminDeleteInvoice, adminEmailInvoice: adminEmailInvoice,
    adminSetSubStatus: adminSetSubStatus, adminSendReminder: adminSendReminder,
    adminSendAllPending: adminSendAllPending, adminSendDigest: adminSendDigest,
    adminChangePassword: adminChangePassword, adminGetTeam: adminGetTeam, adminSaveProfile: adminSaveProfile,
    adminSaveAdmin: adminSaveAdmin, adminRemoveAdmin: adminRemoveAdmin, adminSaveContact: adminSaveContact,
    adminAddExpense: adminAddExpense, adminDeleteExpense: adminDeleteExpense,
    adminSaveProduct: adminSaveProduct, adminDeleteProduct: adminDeleteProduct,
    adminUpdateRequest: adminUpdateRequest, adminDeleteRequest: adminDeleteRequest, adminSetLiveFeed: adminSetLiveFeed, adminSetOrderChannel: adminSetOrderChannel, adminSeedDemo: adminSeedDemo, adminClearDemo: adminClearDemo, adminDemoStatus: adminDemoStatus, adminSavePolicy: adminSavePolicy,
    adminSendEmail: adminSendEmail, adminCreateRequest: adminCreateRequest, adminRenewalDraft: adminRenewalDraft, adminMarkReminderSent: adminMarkReminderSent, adminSetReminderDeclined: adminSetReminderDeclined, adminSetReminderReply: adminSetReminderReply, adminGetQr: adminGetQr, adminSaveSettings: adminSaveSettings,
    adminMonthlyReport: adminMonthlyReport, adminEmailMonthlyReport: adminEmailMonthlyReport,
    adminSaveReadyMail: adminSaveReadyMail, adminAssignReadyMail: adminAssignReadyMail,
    adminReleaseReadyMail: adminReleaseReadyMail, adminDeleteReadyMail: adminDeleteReadyMail, adminRenewReadyMail: adminRenewReadyMail,
  };
  let out;
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (req.fn === 'config' || req.fn === 'getConfig') out = { ok: true, result: publicConfig_() };
    else if (Object.prototype.hasOwnProperty.call(API, req.fn)) {
      out = { ok: true, result: API[req.fn].apply(null, Array.isArray(req.args) ? req.args : []) };
    } else throw new Error('Unknown action "' + String(req.fn || '') + '". The server code is older than this app: in Apps Script open Deploy → Manage deployments → Edit → Version: New version → Deploy.');
  } catch (err) {
    out = { ok: false, error: err && err.message ? err.message : String(err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/** Fresh public settings (used after the Main admin saves Settings). */
/**
 * Price split for a request. bKash: the customer pays 1.85% on top of the selling price;
 * 0.85% is your real cash-out cost (added to cost) and 1% is extra profit. Bank: no charge.
 */
function requestQuote_(price, cost, methodName, discount) {
  price = round2_(num_(price)); cost = round2_(num_(cost)); discount = Math.min(price, num_(discount));
  const m = methodByName_(methodName) || {};
  const net = round2_(price - discount);          // referral or coupon discount first, then the bKash charge on what is left
  const fee = round2_(net * num_(m.fee) / 100 + num_(m.flat));
  const feeCost = round2_(net * num_(m.costPct) / 100 + num_(m.costFlat));
  return { price: price, cost: cost, discount: discount, fee: fee, feeCost: feeCost, total: round2_(net + fee),
           profit: round2_(net - cost + fee - feeCost) };
}

function getConfig() { return publicConfig_(); }

/**
 * Config for the customer store page: only what customers need.
 * No USD rate, no payment-method costs (what Orbix pays bKash), no expense categories.
 */
function getStoreConfig() {
  const c = cfg_();
  return {
    brand: CONFIG.BRAND, tagline: c.TAGLINE, owner: c.OWNER_NAME, storeName: c.STORE_NAME, whatsapp: whatsapp_(),
    currency: CONFIG.CURRENCY, paymentNote: CONFIG.PAYMENT_NOTE, feeWarning: CONFIG.FEE_WARNING,
    methods: c.PAYMENT_METHODS.map(function (m) {
      return { name: m.name, label: m.label, short: m.short, type: m.type, fee: m.fee, flat: m.flat, note: m.note || '', color: m.color, logo: m.logo || '' };
    }),
    addressProducts: CONFIG.ADDRESS_PRODUCTS, addressWarning: CONFIG.ADDRESS_WARNING, policy: getPolicy_(),
    ownerFacebook: c.OWNER_FACEBOOK, contacts: CONFIG.CONTACT_LINKS, founder: CONFIG.FOUNDER, serverVersion: SERVER_VERSION,
    referralPct: CONFIG.REFERRAL_PCT, siteUrl: CONFIG.SITE_URL, addons: CONFIG.ADDONS, maxSeats: CONFIG.STORE_MAX_SEATS,
  };
}

function include(file) { return HtmlService.createHtmlOutputFromFile(file).getContent(); }

function publicConfig_() {
  let url = '';
  try { url = ScriptApp.getService().getUrl(); } catch (err) {}
  return {
    brand: CONFIG.BRAND, tagline: cfg_().TAGLINE, owner: cfg_().OWNER_NAME, storeName: cfg_().STORE_NAME, usdRate: cfg_().USD_RATE,
    durations: CONFIG.DURATIONS, activeDays: CONFIG.ACTIVE_BILLING_DAYS, graceDays: CONFIG.RENEWAL_GRACE_DAYS, whatsapp: whatsapp_(),
    currency: CONFIG.CURRENCY, services: CONFIG.SERVICES, methods: cfg_().PAYMENT_METHODS,
    paymentInfo: paymentInfoLines_(), paymentNote: CONFIG.PAYMENT_NOTE, feeWarning: CONFIG.FEE_WARNING,
    showAmounts: CONFIG.SHOW_AMOUNTS_TO_CUSTOMER, addressProducts: CONFIG.ADDRESS_PRODUCTS,
    addressWarning: CONFIG.ADDRESS_WARNING, policy: getPolicy_(), ownerFacebook: cfg_().OWNER_FACEBOOK, contacts: CONFIG.CONTACT_LINKS,
    expenseCategories: CONFIG.EXPENSE_CATEGORIES, remindDays: CONFIG.REMIND_DAYS_BEFORE, dailyHour: CONFIG.DAILY_HOUR,
    expiredDays: CONFIG.EXPIRED_WATCH_DAYS, url: url, siteUrl: CONFIG.SITE_URL, serverVersion: SERVER_VERSION, referralPct: CONFIG.REFERRAL_PCT, addons: CONFIG.ADDONS,
  };
}

/* =============================== SETUP =============================== */

function setup() {
  const ss = getSS_();
  Object.keys(SHEETS).forEach(function (k) { ensureSheet_(ss, SHEETS[k]); });
  seedCatalog_();
  if (!readRows_(SHEETS.ADMINS).length) createAdmin_(CONFIG.DEFAULT_ADMIN_ID, CONFIG.DEFAULT_ADMIN_PASSWORD);
  ss.getSheetByName(SHEETS.ADMINS.name).hideSheet();
  const def = ss.getSheetByName('Sheet1');
  if (def && def.getLastRow() === 0) ss.deleteSheet(def);
  installTriggers();
  Logger.log('Orbix ready. Admin ID: ' + CONFIG.DEFAULT_ADMIN_ID + '  — daily job at ' + CONFIG.DAILY_HOUR + ':00');
}

/** (Re)creates the daily reminder trigger. */
function installTriggers() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'dailyJob') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('dailyJob').timeBased().everyDays(1).atHour(CONFIG.DAILY_HOUR).create();
}

function ensureSheet_(ss, def) {
  let sh = ss.getSheetByName(def.name);
  if (!sh) sh = ss.insertSheet(def.name);
  sh.getRange(1, 1, 1, def.headers.length).setValues([def.headers])
    .setFontWeight('bold').setBackground('#111827').setFontColor('#ffffff');
  sh.setFrozenRows(1);
  def.textCols.forEach(function (c) { sh.getRange(1, c, sh.getMaxRows(), 1).setNumberFormat('@'); });
  return sh;
}

/* ============================ PUBLIC API ============================ */

/** New customer registration (with the product they want) → returns new CID */
function registerCustomer(form) {
  form = form || {};
  if (!form.productId) return form.type === 'Company' ? registerCompany_(form) : registerAccount_(form);   // store sign-up: account + CID only, ordering is separate
  const prod = form.productId ? findBy_(SHEETS.PRODUCTS, 'productId', String(form.productId)) : null;
  const p = prod ? productView_(prod) : null;
  if (!p) throw new Error('Select an available product.');
  const plan = pickPlan_(p, form.plan, form.months);
  if (!plan) throw new Error('Select a plan.');
  const needsAddress = needsAddress_(p.name);
  const data = validateCustomer_(form, { requireAddress: needsAddress });
  if (!needsAddress) data.address = data.city = data.postalCode = CONFIG.ADDRESS_NOT_NEEDED;
  if (!data.paymentMethod) throw new Error('Select your preferred payment method.');
  if (!form.agreePolicy) throw new Error('Please read and accept the Policy & Rules.');
  const res = withLock_(function () {
    const rows = readRows_(SHEETS.CUSTOMERS);
    if (registered_(rows, data)) return { existing: true };
    const cid = nextCid_(rows);
    if (!data.avatar) data.avatar = avatarFor_(data.gender, cid);
    appendRow_(SHEETS.CUSTOMERS, Object.assign({ cid: cid, referId: newReferId_(data, rows), product: p.name + ' — ' + plan.name, registeredAt: new Date(),
      status: 'Active', notes: 'Accepted Policy & Rules on ' + todayStr_() }, data));
    log_('customer', 'REGISTER', cid + ' ' + data.name);
    return { existing: false, cid: cid, name: data.name };
  });
  if (res.existing) return res;
  const c = findBy_(SHEETS.CUSTOMERS, 'cid', res.cid);
  const req = createRequest_(c, p, plan, data.paymentMethod, 'New registration', { isNew: true });
  res.requestId = req.requestId; res.orderId = req.orderId; res.product = p.name; res.plan = plan.name;
  try { sendWelcome_(res.cid, data); } catch (e) {}
  return res;
}

/** Sign-up without an order: saves the customer and returns the new CID. No product request is made. */
/** The phone number or the email already has an account. The page never says which of the two, or whose it is. Login codes go to the email,
 *  so two new accounts can't share one. */
function registered_(rows, data) {
  return rows.some(function (r) { return normalizePhone_(r.whatsapp) === data.whatsapp || String(r.email || '').trim().toLowerCase() === data.email; });
}
/** Billing address at sign-up is optional (Claude and ChatGPT ask for it at checkout if it is missing), but never half filled. */
function optAddress_(f, at) {
  const a = clean_(f && f.address), city = clean_(f && f.city), pc = clean_(f && f.postalCode), none = cfg_().ADDRESS_NOT_NEEDED;
  if (!(a && a !== none) && !(city && city !== none) && !(pc && pc !== none)) return null;
  if (a.length < 5) throw new Error((at || '') + 'enter the full billing address, or leave the address, city and postal code empty.');
  if (city.length < 2) throw new Error((at || '') + 'enter the city of the billing address.');
  if (!/^\d{4}$/.test(pc)) throw new Error((at || '') + 'postal code must be 4 digits (e.g. 4100).');
  return { address: a, city: city, postalCode: pc };
}
/** Store sign-up of a company: account only, products come after. form = { name, repName, whatsapp, jobRole, email }: one email, the representative's. Product accounts and their
 *  Sub-CIDs come with the orders. Pages opened before 4.33 still send accounts: [{ email, … }].
 *  A phone or email already in use gets the same short answer as a personal sign-up and nothing else, so it says nothing about a saved company. */
function registerCompany_(form) {
  const role = jobRole_(form.jobRole) || fail_("Type the representative's designation.");
  const list = Array.from(form.accounts || []).map(function (a) { return a || {}; });
  if (list.length > 50) throw new Error('Up to 50 accounts at sign-up. Add the rest with your orders.');
  if (!list.length && !EMAIL_RX_.test(clean_(form.email))) throw new Error("Enter the representative's email.");
  const co = list.length ? companyOrder_({ type: 'Company', accounts: list, billingMode: form.billingMode, billing: form.billing }, '', null) : { accounts: [] };
  const data = validateCustomer_({ type: 'Company', name: form.name, repName: form.repName, whatsapp: form.whatsapp, emails: list.length ? co.accounts.map(function (a) { return a.email; }).join(', ') : clean_(form.email) }, {});
  const at = co.accounts.filter(function (a) { return a.address; })[0] || {}, none = cfg_().ADDRESS_NOT_NEEDED;
  data.address = at.address || none; data.city = at.city || none; data.postalCode = at.postalCode || none;
  const res = withLock_(function () {
    ensureHeaders_(SHEETS.CUSTOMERS);
    const rows = readRows_(SHEETS.CUSTOMERS);
    if (registered_(rows, data)) return { existing: true };
    const cid = nextCid_(rows), referId = newReferId_(data, rows), accounts = withSubCids_(co.accounts, cid, data.name);
    data.avatar = avatarFor_('', cid);
    appendRow_(SHEETS.CUSTOMERS, Object.assign({ cid: cid, referId: referId, product: '', registeredAt: new Date(), status: 'Active', notes: 'Registered on the website', jobRole: role,
      accountsJson: JSON.stringify(accounts) }, data));
    log_('customer', 'REGISTER', cid + ' ' + data.name + ' (company)');
    return { existing: false, company: true, cid: cid, referId: referId, name: data.name, avatar: data.avatar, gender: '', accounts: accounts.map(function (a) { return { email: a.email, subCid: a.subCid }; }) };
  });
  if (!res.existing) { try { sendWelcome_(res.cid, data); } catch (e) {} }
  return res;
}
function registerAccount_(form) {
  if (form.gender !== 'Male' && form.gender !== 'Female') throw new Error('Select your gender.');
  const data = validateCustomer_(form, {}), at = optAddress_(form, 'Billing address: '), none = cfg_().ADDRESS_NOT_NEEDED;
  Object.assign(data, at || { address: none, city: none, postalCode: none });
  const res = withLock_(function () {
    const rows = readRows_(SHEETS.CUSTOMERS);
    if (registered_(rows, data)) return { existing: true };
    const cid = nextCid_(rows);
    if (!data.avatar) data.avatar = avatarFor_(data.gender, cid);
    const referId = newReferId_(data, rows);
    appendRow_(SHEETS.CUSTOMERS, Object.assign({ cid: cid, referId: referId, product: '', registeredAt: new Date(),
      status: 'Active', notes: '' }, data));
    log_('customer', 'REGISTER', cid + ' ' + data.name);
    return { existing: false, cid: cid, referId: referId, name: data.name, avatar: data.avatar, gender: data.gender };
  });
  if (!res.existing) { try { sendWelcome_(res.cid, data); } catch (e) {} }
  return res;
}

/** Job role for a company order or its representative (choices: JOB_ROLE_OPTIONS in Shared.html; "Other" sends the typed role). '' if none. */
function jobRole_(v) {
  const s = clean_(v).replace(/\s+/g, ' ');
  if (!s) return '';
  if (/^other$/i.test(s)) throw new Error('Type the job role.');
  if (!/^[A-Za-z\u0980-\u09FF][^<>]{1,59}$/.test(s)) throw new Error('Job role must be 2 to 60 characters and start with a letter.');
  return s;
}
const OCCUPATIONS_ = ['Student', 'Self-Employed', 'Job Holder'];
/** Avatar ids: rm01–rm24 / rf01–rf24 (real-style pictures in legacy/avatars, served at /assets/avatars/<id>.svg)
 *  and the older drawn ones m1–m8 / f1–f8 (Shared.html custAvatar). The id is what's saved. */
const AVATAR_REAL_COUNT_ = 24;
function validAvatar_(v, gender) {
  const s = String(v || '').trim();
  const real = s.match(/^r([mf])(\d\d)$/);
  if (real && !(+real[2] >= 1 && +real[2] <= AVATAR_REAL_COUNT_)) return '';
  if (!real && !/^[mf][1-8]$/.test(s)) return '';
  const g = real ? real[1] : s[0];
  if (gender === 'Male' && g !== 'm') return '';
  if (gender === 'Female' && g !== 'f') return '';
  return s;
}
/** Default avatar, picked from the CID so it never changes on its own (same rule as custAvatarFor in Shared.html).
 *  Real-style set; any gender when it isn't known, so nobody is left without one. */
function avatarFor_(gender, seed) {
  let h = 0; const s = String(seed || '');
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  const pad = function (n) { return (n < 10 ? '0' : '') + n; };
  if (gender === 'Male' || gender === 'Female') return 'r' + (gender === 'Male' ? 'm' : 'f') + pad(h % AVATAR_REAL_COUNT_ + 1);
  const n = h % (AVATAR_REAL_COUNT_ * 2);
  return 'r' + (n < AVATAR_REAL_COUNT_ ? 'm' : 'f') + pad(n % AVATAR_REAL_COUNT_ + 1);
}
/** Gives every customer without a saved avatar their default one (runs on dashboard load + daily job) */
function assignMissingAvatars_() {
  const missing = readRows_(SHEETS.CUSTOMERS).filter(function (c) { return c.cid && !String(c.avatar || '').trim(); });
  if (!missing.length) return 0;
  return withLock_(function () {
    let n = 0;
    readRows_(SHEETS.CUSTOMERS).forEach(function (c) {
      if (!c.cid || String(c.avatar || '').trim()) return;
      updateRow_(SHEETS.CUSTOMERS, c.cid, { avatar: avatarFor_(c.gender, c.cid) }); n++;
    });
    if (n) log_('system', 'AVATARS_ASSIGNED', n + ' customer(s)');
    return n;
  });
}
/* ---------- Order IDs (OID-00001) ----------
   One number sequence over requests (store / admin) and invoices. An invoice made from a request keeps the
   request's OID. Numbers are never reused: ORDER_SEQ remembers the highest one ever given out. */
function nextOrderId_() {
  let max = Math.max(parseInt(getProp_('ORDER_SEQ'), 10) || 0,
    maxNum_(readRows_(SHEETS.REQUESTS), 'orderId'), maxNum_(readRows_(SHEETS.BILLS), 'orderId'));
  max++;
  PropertiesService.getScriptProperties().setProperty('ORDER_SEQ', String(max));
  return CONFIG.OID_PREFIX + String(max).padStart(5, '0');
}
/** Gives older requests and invoices an OID, oldest first (runs on dashboard load + daily job). */
function assignMissingOrderIds_() {
  const has = function (r) { return String(r.orderId || '').trim() !== ''; };
  if (readRows_(SHEETS.REQUESTS).every(has) && readRows_(SHEETS.BILLS).every(has)) return 0;
  return withLock_(function () {
    const reqs = readRows_(SHEETS.REQUESTS), bills = readRows_(SHEETS.BILLS);
    const reqOfInv = {};
    reqs.forEach(function (r) { if (r.invoiceId) reqOfInv[r.invoiceId] = r; });
    const t = function (d) { const x = d instanceof Date || Object.prototype.toString.call(d) === '[object Date]' ? d.getTime() : Date.parse(String(d || '')); return isNaN(x) ? 0 : x; };
    const todo = [];
    reqs.forEach(function (r) { if (r.requestId && !has(r)) todo.push({ k: 'r', row: r, at: t(r.date), id: r.requestId }); });
    bills.forEach(function (b) { if (b.invoiceId && !has(b) && !reqOfInv[b.invoiceId]) todo.push({ k: 'b', row: b, at: t(b.date), id: b.invoiceId }); });
    todo.sort(function (a, b) { return a.at - b.at || String(a.id).localeCompare(String(b.id)); });
    let n = 0;
    todo.forEach(function (x) {
      const oid = nextOrderId_();
      x.row.orderId = oid;
      if (x.k === 'r') updateRow_(SHEETS.REQUESTS, x.id, { orderId: oid }); else updateRow_(SHEETS.BILLS, x.id, { orderId: oid });
      n++;
    });
    // invoices billed from a request share its OID
    bills.forEach(function (b) {
      const r = reqOfInv[b.invoiceId];
      if (r && !has(b) && has(r)) { updateRow_(SHEETS.BILLS, b.invoiceId, { orderId: r.orderId }); n++; }
    });
    if (n) log_('system', 'ORDER_IDS_ASSIGNED', n + ' order(s)');
    return n;
  });
}

/** Customer portal: change my avatar (CID + an avatar for their gender) */
function setCustomerAvatar(cidInput, avatar) {
  const cid = normCid_(cidInput);
  const c = cid && findBy_(SHEETS.CUSTOMERS, 'cid', cid);
  if (!c) throw new Error(otpPolicy_().all ? NEEDS_CODE_ : 'Customer not found.');
  guardCustomer_(c);
  const a = validAvatar_(avatar, c.gender);
  if (!a) throw new Error('Pick one of the avatars shown.');
  updateRow_(SHEETS.CUSTOMERS, cid, { avatar: a });
  return { avatar: a };
}

function needsAddress_(productName) {
  const n = String(productName || '').toLowerCase();
  return CONFIG.ADDRESS_PRODUCTS.some(function (k) { return n.indexOf(String(k).toLowerCase()) >= 0; });
}

/**
 * Existing customer: CID → whole profile + purchase history by month.
 * Money amounts are NOT sent unless CONFIG.SHOW_AMOUNTS_TO_CUSTOMER is true.
 */
/* Login codes and passwords (lib/otp.js). An account is protected when it has a password, and when app_settings OTP says so: for nobody, the
 * demo numbers, or everyone. customerSession_ = what this browser has proved, { phone } or { cid, email } with a code, { cid, password } with a password; the website fills it in for every request (lib/runtime.js). */
const NEEDS_CODE_ = 'Log in first. This account is protected.';   // the store and lib/otp.js know it by its first words
function customerSession_() { return {}; }
function hasPassword_() { return false; }
function sessionOpens_(c) {   // same rule as opens() in lib/otp.js
  const s = customerSession_();
  if (s.password) return s.cid === c.cid;
  return s.phone ? s.phone === otpPhone_(c.whatsapp) : !!s.email && s.cid === c.cid && s.email === String(c.email || '').trim().toLowerCase();
}
function otpPolicy_() {
  let o = {}; try { o = JSON.parse(getProp_('OTP') || '{}') || {}; } catch (e) {}
  return { all: o.mode === 'all', numbers: o.mode === 'demo' && o.numbers ? o.numbers : [] };
}
/** 015…, 15…, 88015…, +88015…, 0088015… → 88015…; '' when it is not a Bangladeshi mobile number. Same rule as phoneOf in lib/otp.js. */
function otpPhone_(v) {
  const m = String(v || '').replace(/\D/g, '').match(/^(?:00)?(?:88)?0?(1[3-9]\d{8})$/);
  return m ? '880' + m[1] : '';
}
function codeNeeded_(phone) {   // for this number, before asking who is looking
  const p = otpPolicy_(), d = otpPhone_(phone);
  return p.all || (!!d && p.numbers.indexOf(d) >= 0);
}
function protected_(c) { return hasPassword_(c.cid) || codeNeeded_(c.whatsapp); }
function guardCustomer_(c) { if (protected_(c) && !sessionOpens_(c)) throw new Error(NEEDS_CODE_); return c; }
/** What a login needs: { needed, exists, cid, phone, email } = where a code can go, only what is saved on the account; locked = the accounts with
 *  these details that have a password. Never sent to the browser. */
function otpTarget_(who, by) {
  const p = by === 'phone' ? otpPhone_(who) : '';
  if (by === 'phone' && !p) throw new Error('Enter a valid Bangladesh mobile number (01XXXXXXXXX).');
  let hits = [];
  if (p) hits = readRows_(SHEETS.CUSTOMERS).filter(function (c) { return otpPhone_(c.whatsapp) === p; });
  else { try { hits = matchCustomers_(who, by); } catch (e) { if (!/^No customer found/.test(e.message)) throw e; } }
  const need = hits.filter(protected_)[0], c = need || hits[0], email = c ? String(c.email || '').trim().toLowerCase() : '';
  return { needed: !!need || codeNeeded_(p), exists: !!c, cid: c ? c.cid : '', phone: c ? otpPhone_(c.whatsapp) : p, email: EMAIL_RX_.test(email) ? email : '',
    locked: hits.filter(function (x) { return hasPassword_(x.cid); }).map(function (x) { return x.cid; }) };
}
/** My Orders: find the customer by CID, phone number or email. `by` is 'cid' | 'phone' | 'email' (blank = detect). */
function findCustomerForLookup_(input, by) { return findCustomersForLookup_(input, by)[0]; }
/** Same, but every match: a family or shop can share one phone number or email. Throws when there is none, and when an account needs a
 *  login code this browser hasn't given. Public functions must find customers here, or call guardCustomer_ themselves. */
function findCustomersForLookup_(input, by) {
  let hits;
  try { hits = matchCustomers_(input, by); }
  catch (e) {   // the same answer as for an account that needs a code, so it doesn't tell which numbers have one
    if (/^No customer found/.test(e.message) && codeNeeded_(by === 'phone' || !by ? input : '')) throw new Error(NEEDS_CODE_);
    throw e;
  }
  const mine = hits.filter(sessionOpens_);
  return mine.length ? mine : hits.map(guardCustomer_);
}
function matchCustomers_(input, by) {
  const raw = clean_(input);
  if (!raw || /^CID-?$/i.test(raw)) throw new Error('Please enter your CID, phone number or email.');
  if (!by) by = raw.indexOf('@') >= 0 ? 'email' : (!/^cid/i.test(raw) && raw.replace(/\D/g, '').length >= 10 ? 'phone' : 'cid');
  const rows = readRows_(SHEETS.CUSTOMERS);
  const help = ' Check it or message us on Messenger.';
  if (by === 'email') {
    const e = raw.toLowerCase();
    if (!EMAIL_RX_.test(e)) throw new Error('Enter a valid email address.');
    const hits = rows.filter(function (r) { return String(r.email || '').toLowerCase() === e ||
      String(r.emails || '').toLowerCase().split(/[\s,;]+/).indexOf(e) >= 0; });
    if (!hits.length) throw new Error('No customer found with the email ' + e + '.' + help);
    return hits;
  }
  if (by === 'phone') {
    const d = normalizePhone_(raw);
    if (!/^8801[3-9]\d{8}$/.test(d)) throw new Error('Enter a valid Bangladesh mobile number (01XXXXXXXXX).');
    const hits = rows.filter(function (r) { return normalizePhone_(r.whatsapp) === d; });
    if (!hits.length) throw new Error('No customer found with the phone number 0' + d.slice(3) + '.' + help);
    return hits;
  }
  const cid = normCid_(raw);
  if (!cid) throw new Error('Please enter your CID.');
  const c = findBy_(SHEETS.CUSTOMERS, 'cid', cid);
  if (!c) throw new Error('No customer found with ' + cid + '.' + help);
  return [c];
}

/**
 * Purchase history: only finished purchases, newest first. One rule for the admin's History button (New Order) and
 * the customer's own page.
 *   Paid     = an invoice that is fully paid (Unpaid and Partial invoices are left out until the rest is paid)
 *   Approved = an order marked Done that has no invoice (left out if a company marked it Unpaid, or it was cancelled)
 * Unpaid renewal invoices live in their own table and are never read here.
 * Each entry is built field by field, so cost, profit, notes and account emails can never be in it. Amounts are added
 * only for the admin (or when SHOW_AMOUNTS_TO_CUSTOMER is on).
 */
function purchaseHistory_(bills, requests, withAmounts) {
  const out = {};
  const add = function (cid, e, amount) {
    if (!cid || !e.items.length) return;
    if (withAmounts) e.amount = round2_(amount);
    (out[cid] = out[cid] || []).push(e);
  };
  bills.forEach(function (b) {
    if (b.status !== 'Paid') return;
    const inv = b.items ? b : adminInvoice_(b);
    add(b.cid, { id: b.invoiceId, orderId: b.orderId || '', date: String(b.date).slice(0, 10), state: 'Paid',
      items: inv.items.map(function (it) { return { product: it.service, plan: it.plan || '', months: num_(it.months), days: num_(it.days),
        startDate: it.startDate || '', expiryDate: it.expiryDate || '', addon: !!it.addon }; }) }, num_(b.paid));
  });
  requests.forEach(function (r) {
    // With an invoice the invoice decides (also when it was deleted), so an order is never listed twice
    if (r.invoiceId || reqStatus_(r.status) !== 'Done' || r.status === 'Cancelled' || r.paymentStatus === 'Unpaid') return;
    add(r.cid, { id: r.requestId, orderId: r.orderId || '', date: String(r.date).slice(0, 10), state: 'Approved',
      items: [{ product: r.product, plan: r.plan || '', months: num_(r.months), days: 0, startDate: '', expiryDate: '' }] }, r.promoType ? num_(r.total) : num_(r.total) || num_(r.price));
  });
  Object.keys(out).forEach(function (cid) {
    out[cid].sort(function (a, b) { return b.date.localeCompare(a.date) || String(b.orderId).localeCompare(String(a.orderId)); });
  });
  return out;
}

function lookupCustomer(cidInput, by) {
  const c = findCustomerForLookup_(cidInput, ['cid', 'phone', 'email'].indexOf(by) >= 0 ? by : '');
  const cid = c.cid;
  const show = CONFIG.SHOW_AMOUNTS_TO_CUSTOMER;
  const today = todayStr_();
  const invoices = readRows_(SHEETS.BILLS).filter(function (b) { return b.cid === cid; }).map(adminInvoice_);
  const purchases = [];
  invoices.forEach(function (inv) {
    inv.items.forEach(function (it) {
      const p = { invoiceId: inv.invoiceId, orderId: inv.orderId || '', date: String(inv.date).slice(0, 10), service: it.service, plan: it.plan,
        months: num_(it.months), startDate: it.startDate, expiryDate: it.expiryDate, paymentStatus: inv.status, promoType: promoCut_(inv) ? inv.promoType : '',
        couponCode: promoCut_(inv) && inv.promoType === 'coupon' ? inv.promoCode : '' };
      if (show) p.price = num_(it.price);
      purchases.push(p);
    });
  });
  purchases.sort(function (a, b) { return String(b.startDate || b.date).localeCompare(String(a.startDate || a.date)); });
  const subs = readRows_(SHEETS.SUBS).filter(function (x) { return x.cid === cid && x.status !== 'Cancelled'; })
    .map(function (x) { const v = subView_(x, today);
      return { service: v.service, plan: v.plan, startDate: v.startDate, expiryDate: v.expiryDate, daysLeft: v.daysLeft, state: v.state }; })
    .sort(byDesc_('expiryDate'));
  const out = {
    customer: { cid: c.cid, name: c.name, whatsapp: c.whatsapp, email: c.email, address: c.address, city: c.city,
      postalCode: c.postalCode, paymentMethod: c.paymentMethod, product: c.product, registeredAt: String(c.registeredAt).slice(0, 10), status: c.status,
      gender: c.gender || '', occupation: c.occupation || '', avatar: c.avatar || avatarFor_(c.gender, c.cid), company: String(c.type) === 'Company' },
    purchases: purchases,
    history: purchaseHistory_(invoices, readRows_(SHEETS.REQUESTS).filter(function (r) { return r.cid === cid; }), show)[cid] || [],
    subscriptions: subs,
    requests: readRows_(SHEETS.REQUESTS).filter(function (r) { return r.cid === cid; }).map(function (r) {
      return { requestId: r.requestId, orderId: r.orderId || '', date: String(r.date).slice(0, 10), product: r.product, plan: r.plan, status: reqStatus_(r.status), addons: addonsOf_(r).map(function (x) { return x.name; }), promoType: r.promoType || '', couponCode: r.promoType === 'coupon' ? r.promoCode : '' }; })
      .sort(byDesc_('requestId')),
    referral: referralView_(c),
    coupons: customerCoupons_(cid),
    summary: {
      purchases: purchases.length,
      active: subs.filter(function (x) { return x.state === 'Active' || x.state === 'Expiring'; }).length,
      expiring: subs.filter(function (x) { return x.state === 'Expiring'; }).length,
    },
    showAmounts: show,
    login: { password: hasPassword_(cid), proven: sessionOpens_(c) },   // for the Password window on the profile
  };
  if (show) {
    out.summary.totalBilled = sum_(invoices, 'total'); out.summary.totalPaid = sum_(invoices, 'paid'); out.summary.totalDue = sum_(invoices, 'due');
  }
  return out;
}

/* ============================= ADMIN API ============================= */

function adminLogin(id, password) {
  id = String(id || '').trim();
  const cache = CacheService.getScriptCache();
  const failKey = 'FAIL_' + id.toLowerCase();
  const fails = Number(cache.get(failKey) || 0);
  if (fails >= 5) throw new Error('Too many failed attempts. Try again in 15 minutes.');
  const admin = findBy_(SHEETS.ADMINS, 'id', id);
  if (!admin || hash_(String(password || ''), admin.salt) !== admin.hash) {
    cache.put(failKey, String(fails + 1), 900);
    Utilities.sleep(800);
    throw new Error('Invalid ID or password.');
  }
  cache.remove(failKey);
  const token = Utilities.getUuid();
  cache.put('S_' + token, id, CONFIG.SESSION_SECONDS);
  log_(id, 'LOGIN', '');
  ensureMainAdmin_();
  const me = findBy_(SHEETS.ADMINS, 'id', id);
  return { token: token, id: id, name: me.name || id, role: me.role || 'Admin', avatar: me.avatar || '' };
}

/** Website only: start a session after the server has checked the admin's passkey (fingerprint / Face ID).
 *  Ends in _ so pages cannot call it directly. */
function passkeyLogin_(id) {
  const me = findBy_(SHEETS.ADMINS, 'id', String(id || ''));
  if (!me) throw new Error('This admin no longer exists. Log in with an ID and password.');
  const token = Utilities.getUuid();
  CacheService.getScriptCache().put('S_' + token, me.id, CONFIG.SESSION_SECONDS);
  log_(me.id, 'LOGIN', 'fingerprint');
  return { token: token, id: me.id, name: me.name || me.id, role: me.role || 'Admin', avatar: me.avatar || '' };
}

function adminLogout(token) {
  if (token) CacheService.getScriptCache().remove('S_' + token);
  return true;
}

/** Everything the admin panel needs in one call */
function adminDashboard(token) {
  requireAdmin_(token);
  try { purgeRenewalInvoices_(); } catch (e) { log_('system', 'AUTO_DELETE_FAIL', e.message); }
  try { purgeUnconvertedCustomers_(); } catch (e) { log_('system', 'AUTO_DELETE_FAIL', e.message); }
  try { assignMissingAvatars_(); } catch (e) { log_('system', 'AVATAR_FAIL', e.message); }
  try { assignMissingOrderIds_(); } catch (e) { log_('system', 'ORDER_ID_FAIL', e.message); }
  try { assignMissingReferIds_(); } catch (e) { log_('system', 'REFER_ID_FAIL', e.message); }
  try { applyProductCatalog_(); } catch (e) { log_('system', 'CATALOG_FAIL', e.message); }
  try { withLock_(syncLiveFeed_); } catch (e) { log_('system', 'LIVE_SYNC_FAIL', e.message); }
  const today = todayStr_();
  const customers = readRows_(SHEETS.CUSTOMERS);
  const pendingDelete = unconvertedCustomers_(customers);
  // Newest first by date (then id), so real orders never sit under demo rows (INV-DEMO-… sorts above INV-0… as text)
  const newest = function (k) { return function (a, b) { return String(b.date).localeCompare(String(a.date)) || String(b[k]).localeCompare(String(a[k])); }; };
  const invoices = readRows_(SHEETS.BILLS).map(adminInvoice_).sort(newest('invoiceId')), companyCid = {};
  readRows_(SHEETS.CUSTOMERS).forEach(function (c) { if (String(c.type) === 'Company') companyCid[c.cid] = 1; });
  invoices.forEach(function (b) { if (companyCid[b.cid]) b.verifyCode = verifyCode_(b); });
  const billIdx = {}; invoices.forEach(function (b) { billIdx[b.invoiceId] = b; });
  const payments = readRows_(SHEETS.PAYMENTS).map(function (p) { p.amount = num_(p.amount); return p; });
  const custBy = {}, cats = productCats_();
  customers.forEach(function (c) { custBy[c.cid] = c; });
  const subs = readRows_(SHEETS.SUBS).map(function (s) {
    const v = subView_(s, today);
    if (v.status === 'Active' && v.expiryDate) { try { v.waText = renewalDraft_(v, custBy[v.cid], cats).whatsapp; } catch (e) {} }   // Messenger button in Subscriptions
    return v;
  });

  const agg = {};
  invoices.forEach(function (b) {
    const a = agg[b.cid] = agg[b.cid] || { due: 0, purchased: 0, paid: 0, profit: 0, invoices: 0, items: 0 };
    a.due += b.due; a.purchased += b.total; a.paid += b.paid; a.profit += b.profit; a.invoices++; a.items += b.items.length;
  });
  invoices.forEach(function (b) {
    const a = agg[b.cid]; const d = String(b.date).slice(0, 10);
    if (!a.last || d > a.last) a.last = d;
  });
  // A request marked Done is a purchase too, even before an invoice is made for it
  const requestRows = readRows_(SHEETS.REQUESTS);
  const history = purchaseHistory_(invoices, requestRows, true);   // before statuses are simplified below
  const doneReqs = requestRows.filter(function (r) { return reqStatus_(r.status) === 'Done'; });
  doneReqs.forEach(function (r) {
    const a = agg[r.cid] = agg[r.cid] || { due: 0, purchased: 0, paid: 0, profit: 0, invoices: 0, items: 0 };
    const d = String(r.date).slice(0, 10);
    if (!a.last || d > a.last) a.last = d;
  });
  const lastExp = lastExpiryByCid_();
  customers.forEach(function (c) {
    const a = agg[c.cid] || {};
    c.due = round2_(a.due || 0); c.purchased = round2_(a.purchased || 0); c.paid = round2_(a.paid || 0);
    c.profit = round2_(a.profit || 0); c.invoiceCount = a.invoices || 0; c.itemCount = a.items || 0;
    c.lastPurchase = a.last || '';
    c.lastExpiry = lastExp[c.cid] || '';
    c.active = isActiveCustomer_(c, today);
    // No orders yet: hours until the account is deleted automatically (shown as a tag in the Customers tab)
    if (pendingDelete[c.cid] !== undefined) c.deleteInHours = Math.max(0, Math.ceil(pendingDelete[c.cid] / 36e5));
  });
  // Active customers card = the same rule as the Customers tab Active filter
  const activeCids = {};
  customers.forEach(function (c) { if (c.active) activeCids[c.cid] = 1; });

  const month = today.slice(0, 7), year = today.slice(0, 4), lastMonth = prevMonth_(month);
  const monthInv = invoices.filter(function (b) { return String(b.date).slice(0, 7) === month; });
  const lastMonthInv = invoices.filter(function (b) { return String(b.date).slice(0, 7) === lastMonth; });
  const lastMonthBuyers = {};
  lastMonthInv.forEach(function (b) { lastMonthBuyers[b.cid] = 1; });
  const expenses = readRows_(SHEETS.EXPENSES).map(function (x) { x.amount = num_(x.amount); return x; });
  return {
    today: today,
    customers: customers,
    invoices: invoices,
    history: history,
    payments: payments.sort(byDesc_('paymentId')),
    subscriptions: subs.sort(function (a, b) { return String(a.expiryDate).localeCompare(String(b.expiryDate)); }),
    reminders: buildReminders_(today),
    renewals: renewalsView_(),
    products: productStats_(readRows_(SHEETS.PRODUCTS).map(productView_).sort(function (a, b) { return a.sort - b.sort; }), invoices),
    requests: requestRows.map(function (r) {
      r.livePaid = livePaid_(r, billIdx);   // paid → may go on the Live Orders feed
      ['months', 'price', 'cost'].forEach(function (k) { r[k] = num_(r[k]); }); r.status = reqStatus_(r.status); return r; }).sort(newest('requestId')),
    expenses: expenses.sort(byDesc_('date')),
    readyMails: readyMailsView_(today),
    coupons: couponsView_(),
    companyCatalog: companyCatalog_(),   // every product and plan a company can get, with default prices and costs (admin only)
    reviews: reviewRows_().map(function (r) { r.rating = num_(r.rating); r.date = String(r.date).slice(0, 10); r.status = reviewStatus_(r.status); return r; })
      .sort(byDesc_('reviewId')),
    trend: buildTrend_(invoices, today, 12),
    stats: {
      totalCustomers: customers.length,
      customers: customers.filter(function (c) { return c.active; }).length,
      inactiveCustomers: customers.filter(function (c) { return !c.active; }).length,
      activeSubs: Object.keys(activeCids).length,
      monthProfit: sum_(monthInv, 'profit'),
      monthDue: sum_(monthInv, 'due'),
      monthExpenses: sum_(expenses.filter(function (x) { return String(x.date).slice(0, 7) === month; }), 'amount'),
      lastMonth: lastMonth,
      lastMonthUsers: customers.filter(function (c) { return String(c.registeredAt).slice(0, 7) === lastMonth; }).length,
      lastMonthBuyers: Object.keys(lastMonthBuyers).length,
      lastMonthProfit: sum_(lastMonthInv, 'profit'),
      lastMonthSales: sum_(lastMonthInv, 'total'),
      yearSales: sum_(invoices.filter(function (b) { return String(b.date).slice(0, 4) === year; }), 'total'),
      newRequests: requestRows.filter(function (r) { return reqStatus_(r.status) === 'Processing'; }).length,
      billed: sum_(invoices, 'total'),
      collected: sum_(invoices, 'paid'),
      due: sum_(invoices, 'due'),
      charges: sum_(invoices, 'fee'),
      monthSales: sum_(monthInv, 'total'),
      monthCollected: sum_(payments.filter(function (p) { return String(p.date).slice(0, 7) === month; }), 'amount'),
      active: subs.filter(function (s) { return s.state === 'Active' || s.state === 'Expiring'; }).length,
      expiring: subs.filter(function (s) { return s.state === 'Expiring'; }).length,
    },
  };
}

/**
 * Company order from the Add / Edit customer form: one card per account (email + billing address),
 * a Sub-CID per account, and the costing / selling bill. Returns null for individuals.
 */
function companyOrder_(form, productName, existing) {
  if (form.type !== 'Company' || !Array.isArray(form.accounts)) return null;
  const custom = !!form.custom;
  if (custom && clean_(String(productName).replace(/^Custom\s*—\s*/, '')).length < 2) throw new Error('Write the custom plan name.');
  const url = String(form.customUrl || '').trim();
  if (custom && url && !/^https?:\/\//i.test(url)) throw new Error('Custom plan URL must start with http:// or https://');
  const withAddress = custom ? !!form.billingOn : needsAddress_(productName), optional = !custom && !withAddress;   // other products, or none picked yet: the company's billing address may be given, but isn't needed
  // 'same' = one address for every account; otherwise each account carries its own
  const same = form.billingMode === 'same', shared = form.billing || {};
  const seen = {};
  const accounts = form.accounts.map(function (a, i) {
    a = a || {};
    const n = 'Account ' + (i + 1) + ': ';
    const email = clean_(a.email).toLowerCase();
    if (!EMAIL_RX_.test(email)) throw new Error(n + 'enter a valid email address.');
    if (seen[email]) throw new Error(n + email + ' is listed twice.');
    seen[email] = 1;
    const out = { email: email, address: '', city: '', postalCode: '' };
    if (optional) Object.assign(out, optAddress_(same ? shared : a, same ? 'Shared billing address: ' : n) || {});
    if (withAddress) {
      const b = same ? shared : a, at = same ? 'Shared billing address: ' : n;
      out.address = clean_(b.address); out.city = clean_(b.city); out.postalCode = clean_(b.postalCode);
      if (out.address.length < 5) throw new Error(at + (same ? 'enter the full address.' : 'billing address is required.'));
      if (!out.city) throw new Error(at + 'city is required.');
      if (!/^\d{4}$/.test(out.postalCode)) throw new Error(at + 'postal code must be 4 digits (e.g. 4100).');
    }
    return out;
  });
  if (!accounts.length && form.repEmail === undefined) throw new Error('Add at least one account.');   // with its representative's email a company can start without accounts
  const main = same && !accounts.length && optAddress_(shared, 'Company Billing Address: ') || null;
  const money = function (v, label) {
    if (v === '' || v === undefined || v === null) return '';
    const x = num_(v); if (x < 0) throw new Error(label + ' cannot be negative.'); return round2_(x);
  };
  const cost = money(form.costBill, 'Costing bill'), sell = money(form.sellBill, 'Selling bill');
  const coPrices = companyPrices_(form, companyOwn_(existing), money);
  return { coPricesJson: JSON.stringify(coPrices), coSellPrice: coPrices.pro ? coPrices.pro.sell : '', coCostPrice: coPrices.pro ? coPrices.pro.cost : '',
           accounts: accounts, main: main, withAddress: withAddress || !!main || accounts.some(function (a) { return a.address; }), customUrl: custom ? url : '', customPrice: custom ? money(form.customPrice, 'Custom price') : '',
           costBill: cost, sellBill: sell, billProfit: cost === '' && sell === '' ? '' : round2_(num_(sell) - num_(cost)) };
}

/** The company's own prices as saved: { id: { sell, cost, seats, product, plan } }, id = 'pro' | 'max' | 'team' | '<productId>|<plan name>'.
 *  Blank sell / cost = the default price. product and plan are the names at saving time, for plans removed from the catalog later. */
function companyOwn_(c) {
  try { const o = JSON.parse((c && c.coPricesJson) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; }
}
/** The new saved prices from the form's product rows (coProducts). Forms without rows leave the saved ones as they are. */
function companyPrices_(form, saved, money) {
  if (!Array.isArray(form.coProducts)) {
    const keep = Object.assign({}, saved);
    CONFIG.COMPANY_PLANS.forEach(function (pl) {      // admin page opened before 4.19: Claude prices only
      const x = (form.coPrices || {})[pl.key]; if (!x) return;
      const sell = money(x.sell, pl.name + ' selling price'), cost = money(x.cost, pl.name + ' cost price');
      if (sell === '' && cost === '') delete keep[pl.key]; else keep[pl.key] = Object.assign({}, keep[pl.key], { sell: sell, cost: cost });
    });
    return keep;
  }
  const known = {}, out = {};
  companyCatalog_().forEach(function (p) { p.plans.forEach(function (pl) { known[pl.id] = { product: p.name, plan: pl.name, perSeat: pl.perSeat, minSeats: pl.minSeats }; }); });
  form.coProducts.forEach(function (x, i) {
    x = x || {};
    const id = String(x.id || ''), has = function (o) { return Object.prototype.hasOwnProperty.call(o, id); };
    if (!id || !(has(known) || has(saved))) throw new Error('Product ' + (i + 1) + ': choose a product and a plan, or remove the row.');
    const k = has(known) ? known[id] : { product: saved[id].product || '', plan: saved[id].plan || '' }, label = k.product + ' · ' + k.plan;
    if (has(out)) throw new Error(label + ' is added twice.');
    out[id] = { sell: money(x.sell, label + ' selling price'), cost: money(x.cost, label + ' cost price'), product: k.product, plan: k.plan };
    if (k.perSeat || num_(x.seats) > 0) out[id].seats = Math.max(k.minSeats || 1, Math.round(num_(x.seats)));
  });
  return out;
}

/** Sub-CID per account: <Main CID>-<first 3 letters of company name>-<NN>, e.g. CID-2605D-ORB-01 */
function withSubCids_(accounts, cid, companyName) {
  const abbr = (String(companyName || '').toUpperCase().replace(/[^A-Z]/g, '') + 'XXX').slice(0, 3);
  return accounts.map(function (a, i) { return Object.assign({}, a, { subCid: cid + '-' + abbr + '-' + ('0' + (i + 1)).slice(-2) }); });
}

/** Create or update a customer */
function adminSaveCustomer(token, form) {
  const admin = requireAdmin_(token);
  form = form || {};
  const existing = form.cid ? findBy_(SHEETS.CUSTOMERS, 'cid', normCid_(form.cid)) : null;
  const productName = clean_(form.product) || (existing ? existing.product : '');
  const co = companyOrder_(form, productName, existing);         // Company: account cards, Sub-CIDs, bills
  if (co) {   // the representative's email first: it is the contact email. Older panels send none: the first account's email is it.
    const rep = clean_(form.repEmail).toLowerCase();
    if (form.repEmail !== undefined && !EMAIL_RX_.test(rep)) throw new Error("Enter the representative's email.");
    form.emails = [rep].concat(co.accounts.map(function (a) { return a.email; })).filter(function (e, i, a) { return e && a.indexOf(e) === i; }).join(', ');
  }
  const needAddr = co ? false : needsAddress_(productName), given = !co && !productName ? optAddress_(form, 'Billing address: ') : null;
  const data = validateCustomer_(form, { requireAddress: needAddr, optionalPhone: true });
  if (form.messenger === undefined && existing) data.messenger = existing.messenger || '';   // the company form has no Messenger field
  if (!needAddr) { data.address = data.city = data.postalCode = cfg_().ADDRESS_NOT_NEEDED; }
  if (given) Object.assign(data, given);
  if (co) {
    const first = co.accounts.filter(function (a) { return a.address; })[0] || co.main || co.accounts[0];
    if (co.withAddress && first) { data.address = first.address; data.city = first.city; data.postalCode = first.postalCode; }
    Object.assign(data, { customUrl: co.customUrl, customPrice: co.customPrice, costBill: co.costBill, sellBill: co.sellBill, billProfit: co.billProfit,
      coSellPrice: co.coSellPrice, coCostPrice: co.coCostPrice, coPricesJson: co.coPricesJson });
    if (existing && existing.priceAsksJson) data.priceAsksJson = JSON.stringify(openAsks_(priceAsks_(existing), JSON.parse(co.coPricesJson)));   // a price typed in here answers the request too
  }
  data.product = productName;
  if (data.type !== 'Company') data.jobRole = ''; else if (form.jobRole !== undefined) data.jobRole = jobRole_(form.jobRole);
  delete data.paymentMethod;                       // payment method is chosen only on the final bill (invoice)
  return withLock_(function () {
    ensureHeaders_(SHEETS.CUSTOMERS);              // adds the new "Facebook / Messenger" column title on older sheets
    const rows = readRows_(SHEETS.CUSTOMERS);
    const cid = form.cid ? normCid_(form.cid) : '';
    const dup = data.whatsapp && rows.filter(function (r) { return r.whatsapp === data.whatsapp && r.cid !== cid; })[0];
    if (dup) throw new Error('WhatsApp number already belongs to ' + dup.cid + ' (' + dup.name + ').');
    const extra = { status: clean_(form.status) || 'Active', notes: clean_(form.notes) };
    if (co) extra.accountsJson = JSON.stringify(withSubCids_(co.accounts, cid || nextCid_(rows), data.name));
    if (!data.avatar) data.avatar = avatarFor_(data.gender, cid || nextCid_(rows));
    if (cid) {
      if (!rows.some(function (r) { return r.cid === cid; })) throw new Error('Customer ' + cid + ' not found.');
      updateRow_(SHEETS.CUSTOMERS, cid, Object.assign({}, data, extra));
      log_(admin, 'UPDATE_CUSTOMER', cid);
      return { cid: cid };
    }
    const newCid = nextCid_(rows);
    const accounts = co ? withSubCids_(co.accounts, newCid, data.name) : [], referId = newReferId_(data, rows);
    if (co) extra.accountsJson = JSON.stringify(accounts);
    appendRow_(SHEETS.CUSTOMERS, Object.assign({ cid: newCid, referId: referId, addedBy: 'admin', registeredAt: new Date() }, data, extra));
    log_(admin, 'ADD_CUSTOMER', newCid);
    return { cid: newCid, referId: referId, name: data.name, accounts: accounts.map(function (a) { return { email: a.email, subCid: a.subCid }; }) };
  });
}

/**
 * Create invoice.
 * b = { cid, items:[{service, plan, months, startDate, expiryDate, price}], discount, method,
 *       paid, trxId, notes, renewOf:[subId], emailInvoice:bool }
 */
function adminCreateInvoice(token, b) {
  const admin = requireAdmin_(token);
  b = b || {};
  const vreq = b.requestId ? findBy_(SHEETS.REQUESTS, 'requestId', String(b.requestId)) : null;
  if (vreq && String(vreq.accountType) === 'Vendor') throw new Error('Vendor / wholesale requests never get an invoice.');
  const cid = normCid_(b.cid);
  const customer = findBy_(SHEETS.CUSTOMERS, 'cid', cid);
  if (!customer) throw new Error('Customer ' + (cid || '') + ' not found.');

  const rate = num_(cfg_().USD_RATE) || 0, buys = [];   // buys = the company purchase type of each line that has one
  const items = (b.items || []).map(function (it, i) {
    const service = clean_(it.service);
    const price = num_(it.price);
    if (!service) throw new Error('Item ' + (i + 1) + ': select a plan.');
    if (price <= 0) throw new Error('Item ' + (i + 1) + ': price must be greater than 0.');
    if (it.addon) {                                    // one-time extra of a store order (CONFIG.ADDONS): no period, so no subscription and no renewal
      if (num_(it.cost) < 0) throw new Error('Item ' + (i + 1) + ': cost cannot be negative.');
      return { service: service, plan: '', qty: 1, months: 0, days: 0, details: '', accountEmail: '', price: price, cost: num_(it.cost), costUsd: 0, startDate: '', expiryDate: '', addon: String(it.addon) };
    }
    const start = parseDate_(it.startDate) || parseDate_(todayStr_());
    const days = num_(it.days);
    let expiry = parseDate_(it.expiryDate);
    if (!expiry && days > 0) { expiry = new Date(start.getTime()); expiry.setDate(expiry.getDate() + days); }
    if (!expiry && num_(it.months) > 0) expiry = addMonths_(start, num_(it.months));
    const costUsd = num_(it.costUsd);
    let cost = num_(it.cost);
    if (!cost && costUsd) cost = round2_(costUsd * rate);
    if (cost < 0 || costUsd < 0) throw new Error('Item ' + (i + 1) + ': cost cannot be negative.');
    // Billing address saved on the line (Claude / GPT…); falls back to the customer's saved address
    const billParts = [it.billStreet, it.billCity, it.billPostal].map(clean_).filter(String);
    let billingAddress = billParts.length ? billParts.join(', ') : clean_(it.billingAddress);
    if (!billingAddress && (needsAddress_(service) || String(customer.type) === 'Company')) {   // a company's billing address is on every invoice made for it
      const ca = [customer.address, customer.city, customer.postalCode].map(clean_).filter(function (x) { return x && x !== cfg_().ADDRESS_NOT_NEEDED; }).join(', ');
      if (ca.length >= 5) billingAddress = ca;
    }
    // Quantity: accounts, or seats on a per-seat plan (Claude Team: at least the plan's minimum). price and cost cover the whole line.
    const base = planBase_(clean_(it.plan)), prodRow = findBy_(SHEETS.PRODUCTS, 'name', service);
    const pv = prodRow && productView_(prodRow).plans.filter(function (x) { return x.name === base; })[0];
    const seats = pv ? planPerSeat_(pv) : !!it.seatUnit || / · \d+ seats?$/.test(clean_(it.plan));
    const qty = lineQty_({ qty: num_(it.qty) || (pv && planMinQty_(pv)) || 1, plan: clean_(it.plan) });
    if (pv && qty < planMinQty_(pv)) throw new Error('Item ' + (i + 1) + ': ' + service + ' needs at least ' + planMinQty_(pv) + ' seats.');
    if (qty > MAX_QTY_) throw new Error('Item ' + (i + 1) + ': quantity can be up to ' + MAX_QTY_ + '.');
    const pu = String(customer.type) === 'Company' ? purchase_(it, { qty: qty, needAddr: needsAddress_(service), saved: savedAddress_(customer), soft: !!vreq, at: 'Item ' + (i + 1) + ': ' }) : null;   // soft: an older order can be billed before all its emails are in
    if (pu) { buys.push({ line: i, pu: pu }); const own = [pu.row.billAddress, pu.row.billCity, pu.row.billPostal].filter(String).join(', '); if (own) billingAddress = own; }
    const emails = pu ? pu.emails : lineEmails_(Array.isArray(it.emails) ? it.emails : it.accountEmail, qty, 'Item ' + (i + 1) + ': '), planName = planWithQty_(base, qty, seats);
    return { service: service, plan: planName, qty: qty, months: num_(it.months), days: days, details: clean_(it.details),
             accountEmail: emails[0] || '', emails: emails, billingAddress: billingAddress,
             billStreet: clean_(it.billStreet), billCity: clean_(it.billCity), billPostal: clean_(it.billPostal), price: price, cost: cost, costUsd: costUsd,
             startDate: fmt_(start), expiryDate: expiry ? fmt_(expiry) : '' };
  });
  if (!items.length) throw new Error('Add at least one item.');
  if (items.every(function (x) { return x.addon; })) throw new Error('Add a product. ' + items[0].service + ' is only an extra.');

  // Referral or coupon discount of the store order this bill is for, worked out here and never taken from the browser. It covers that order
  // only: lines the admin adds to the bill get none, and a lower price lowers it. b.discount is the admin's own discount on top.
  const subtotal = sum_(items, 'price');
  const promo = vreq && vreq.promoType && vreq.cid === cid
    ? { promoType: vreq.promoType, promoCode: vreq.promoCode, promoCid: vreq.promoCid, promoPct: vreq.promoPct, couponId: vreq.couponId, promoDiscount: promoOff_(vreq, Math.min(planSum_(items), promoBase_(vreq))) } : {};
  if (num_(b.discount) < 0) throw new Error('Discount must be between 0 and the subtotal.');
  const calc = calcTotals_(subtotal, round2_(num_(b.discount) + num_(promo.promoDiscount)), b.method);   // Bank or bKash only
  const paid = num_(b.paid);
  if (paid < 0 || paid > calc.total) throw new Error('Paid amount must be between 0 and the total (' + calc.total + ').');

  const res = withLock_(function () {
    const invoiceId = nextId_(readRows_(SHEETS.BILLS), 'invoiceId', CONFIG.INV_PREFIX, 5);
    const fromReq = b.requestId ? findBy_(SHEETS.REQUESTS, 'requestId', b.requestId) : null;
    const orderId = (fromReq && String(fromReq.orderId || '').trim()) || nextOrderId_();
    appendRow_(SHEETS.BILLS, Object.assign({}, promo, {
      invoiceId: invoiceId, orderId: orderId, date: new Date(), cid: cid, name: customer.name, itemsText: itemsText_(items),
      subtotal: calc.subtotal, discount: calc.discount, method: calc.method, feePct: calc.feePct, feeFlat: calc.feeFlat, fee: calc.fee,
      total: calc.total, paid: paid, due: round2_(calc.total - paid), status: statusOf_(calc.total, paid),
      notes: clean_(b.notes), createdBy: admin, itemsJson: JSON.stringify(items),
      cost: sum_(items, 'cost'), feeCost: calc.feeCost,
      profit: round2_(calc.subtotal - calc.discount - sum_(items, 'cost') + calc.fee - calc.feeCost),
    }));
    if (paid > 0) addPayment_(invoiceId, cid, paid, calc.method, b.trxId, admin);

    const subRows = readRows_(SHEETS.SUBS);
    let n = maxNum_(subRows, 'subId');
    items.forEach(function (it) {
      if (!it.expiryDate) return;
      n++;
      appendRow_(SHEETS.SUBS, {
        subId: 'SUB-' + String(n).padStart(5, '0'), cid: cid, name: customer.name, service: it.service,
        plan: it.plan, startDate: parseDate_(it.startDate), expiryDate: parseDate_(it.expiryDate),
        price: it.price, invoiceId: invoiceId, status: 'Active', lastReminder: '', remindersSent: 0, cost: it.cost,
      });
    });
    if (customer.status === 'Inactive') updateRow_(SHEETS.CUSTOMERS, cid, { status: 'Active' });
    const first = items.filter(function (x) { return !x.addon; })[0], qty = planQtySum_(items), mails = itemEmails_(items);
    linkAccounts_(customer, buys.reduce(function (a, x) { return a.concat(x.pu.accounts); }, []).concat(asAccounts_(mails)));
    const buy = buys.length ? purchaseRow_(buys, mails) : {};
    if (b.requestId && findBy_(SHEETS.REQUESTS, 'requestId', b.requestId)) {
      ensureHeaders_(SHEETS.REQUESTS);
      updateRow_(SHEETS.REQUESTS, b.requestId, Object.assign({ status: 'Done', invoiceId: invoiceId, handledBy: admin, qty: qty }, mails.length ? { accountEmail: mails.join(', ') } : {}, buy));
    } else {
      // A manual order (New Order) also gets an Order Updates row, Done and linked to its invoice, so it carries
      // its Order Source (Website / WhatsApp / Facebook) and can be approved for the public Live Sales feed.
      ensureHeaders_(SHEETS.REQUESTS);
      appendRow_(SHEETS.REQUESTS, Object.assign({ requestId: nextId_(readRows_(SHEETS.REQUESTS), 'requestId', 'REQ-', 5), orderId: orderId, date: new Date(),
        cid: cid, name: customer.name, whatsapp: customer.whatsapp || '', productId: '',
        product: items.map(function (x) { return x.service; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).join(' + '),
        plan: items.length > 1 ? items.map(function (x) { return x.plan; }).join(' + ') : first.plan, months: first.months || '',
        price: calc.subtotal - calc.discount, cost: sum_(items, 'cost'), method: calc.method, note: 'Manual order (New Order)', status: 'Done',
        invoiceId: invoiceId, handledBy: admin, fee: calc.fee, feeCost: calc.feeCost, total: calc.total,
        profit: round2_(calc.subtotal - calc.discount - sum_(items, 'cost') + calc.fee - calc.feeCost),
        channel: orderChannel_(b.channel), liveFeedApproved: '', qty: qty, accountEmail: mails.join(', ') }, buy));
    }
    [].concat(b.renewOf || []).forEach(function (subId) {
      if (subId && findBy_(SHEETS.SUBS, 'subId', subId)) updateRow_(SHEETS.SUBS, subId, { status: 'Renewed' });
    });
    linkRenewalInvoices_([].concat(b.renewOf || []), invoiceId);
    log_(admin, 'CREATE_INVOICE', invoiceId + ' ' + orderId + ' ' + cid + ' total=' + calc.total);
    return { invoiceId: invoiceId, orderId: orderId };
  });

  if (b.emailInvoice) {
    try { emailInvoice_(res.invoiceId); res.emailed = true; } catch (e) { res.emailError = e.message; }
  }
  return res;
}

/** Record a (part) payment against an invoice */
function adminRecordPayment(token, invoiceId, amount, trxId, method) {
  const admin = requireAdmin_(token);
  return withLock_(function () {
    const inv = adminInvoice_(findBy_(SHEETS.BILLS, 'invoiceId', invoiceId) || fail_('Invoice not found.'));
    amount = num_(amount);
    if (amount <= 0) throw new Error('Enter an amount.');
    if (amount > inv.due + 0.001) throw new Error('Amount is more than the due (' + inv.due + ').');
    addPayment_(invoiceId, inv.cid, amount, clean_(method) || inv.method, trxId, admin);
    const paid = round2_(inv.paid + amount);
    updateRow_(SHEETS.BILLS, invoiceId, { paid: paid, due: round2_(inv.total - paid), status: statusOf_(inv.total, paid) });
    syncRenewalInvoices_(invoiceId);
    log_(admin, 'PAYMENT', invoiceId + ' ' + amount);
    return true;
  });
}

function planQtySum_(items) { return items.reduce(function (n, x) { return n + (x.addon ? 0 : lineQty_(x)); }, 0); }
/** Every account email on an invoice, once each. Lines saved before 4.21 have only accountEmail. */
function itemEmails_(items) {
  const out = [];
  items.forEach(function (x) { (Array.isArray(x.emails) ? x.emails : [x.accountEmail]).forEach(function (e) { if (e && out.indexOf(e) < 0) out.push(e); }); });
  return out;
}
/** Change discount / payment method / notes, and the quantity or account emails of its lines (patch.items = [{ i, qty, emails }], i = line number from 0).
 *  Everything is worked out again: line totals at the same unit price, coupon or referral %, charge, total, due, cost and profit.
 *  The subscriptions and the order behind the invoice follow. */
function adminUpdateInvoice(token, invoiceId, patch) {
  const admin = requireAdmin_(token);
  patch = patch || {};
  return withLock_(function () {
    const inv = adminInvoice_(findBy_(SHEETS.BILLS, 'invoiceId', invoiceId) || fail_('Invoice not found.'));
    const items = inv.items.map(function (x) { return Object.assign({}, x); }), old = inv.items;
    (Array.isArray(patch.items) ? Array.from(patch.items) : []).forEach(function (x) {
      const it = items[num_(x.i)]; if (!it || it.addon) return;
      const at = 'Item ' + (num_(x.i) + 1) + ': ', was = lineQty_(it), qty = x.qty === undefined ? was : Math.round(num_(x.qty)), base = planBase_(it.plan);
      if (!(qty >= 1 && qty <= MAX_QTY_)) throw new Error(at + 'quantity must be 1 to ' + MAX_QTY_ + '.');
      const row = findBy_(SHEETS.PRODUCTS, 'name', it.service), pv = row && productView_(row).plans.filter(function (y) { return y.name === base; })[0];
      if (qty !== was && pv && qty < planMinQty_(pv)) throw new Error(at + it.service + ' needs at least ' + planMinQty_(pv) + ' seats.');
      it.emails = lineEmails_(x.emails !== undefined ? x.emails : it.emails || it.accountEmail, qty, at); it.accountEmail = it.emails[0] || '';
      if (qty === was) return;
      it.qty = qty; it.plan = planWithQty_(base, qty, / · \d+ seats?$/.test(it.plan) || !!(pv && planPerSeat_(pv)));
      it.price = round2_(num_(it.price) * qty / was); it.cost = round2_(num_(it.cost) * qty / was); it.costUsd = round2_(num_(it.costUsd) * qty / was);
    });
    const subtotal = sum_(items, 'price'), cost = sum_(items, 'cost'), moved = subtotal !== inv.subtotal || cost !== inv.cost;
    // The coupon / referral part of the discount follows the new subtotal; what the admin typed on top stays
    const wasCut = promoCut_(inv), cut = moved && wasCut ? promoOff_(inv, planSum_(items)) : wasCut;
    const typed = patch.discount !== undefined ? num_(patch.discount) : inv.discount;
    const calc = calcTotals_(subtotal, moved && typed >= wasCut ? round2_(typed - wasCut + cut) : typed, patch.method !== undefined ? patch.method : inv.method);
    if (inv.paid > calc.total) throw new Error('The customer already paid ' + money_(inv.paid) + ', more than the new total of ' + money_(calc.total) + '.');
    const profit = round2_(calc.subtotal - calc.discount - cost + calc.fee - calc.feeCost);
    updateRow_(SHEETS.BILLS, invoiceId, {
      discount: calc.discount, method: calc.method, feePct: calc.feePct, feeFlat: calc.feeFlat, fee: calc.fee, total: calc.total,
      due: round2_(calc.total - inv.paid), status: statusOf_(calc.total, inv.paid),
      notes: patch.notes !== undefined ? clean_(patch.notes) : inv.notes, promoDiscount: inv.promoType ? cut : '',
      subtotal: subtotal, cost: cost, itemsJson: JSON.stringify(items), itemsText: itemsText_(items),
      feeCost: calc.feeCost, profit: profit,
    });
    if (Array.isArray(patch.items)) {
      const subs = readRows_(SHEETS.SUBS).filter(function (s) { return s.invoiceId === invoiceId; });
      old.forEach(function (o, i) {
        if (!o.expiryDate || o.addon) return;
        const k = subs.findIndex(function (s) { return s.service === o.service && s.plan === o.plan && s.startDate === o.startDate; });
        if (k < 0) return;
        const s = subs.splice(k, 1)[0], it = items[i];
        if (s.plan !== it.plan) updateRow_(SHEETS.SUBS, s.subId, { plan: it.plan, price: it.price, cost: it.cost });
      });
      const mails = itemEmails_(items), req = findBy_(SHEETS.REQUESTS, 'invoiceId', invoiceId);
      linkAccounts_(findBy_(SHEETS.CUSTOMERS, 'cid', inv.cid), asAccounts_(mails));
      if (req) {
        ensureHeaders_(SHEETS.REQUESTS);
        const main = items.filter(function (x) { return !x.addon; }), r = { accountEmail: mails.join(', ') };
        if (req.accountsJson && mails.join(', ') !== req.accountEmail) r.accountsJson = accountsFor_(req, mails);
        if (moved) Object.assign(r, { qty: planQtySum_(items), plan: main.length > 1 ? main.map(function (x) { return x.plan; }).join(' + ') : planWithQty_(planBase_(req.plan), lineQty_(main[0]), / · \d+ seats?$/.test(main[0].plan)),
          price: String(req.note).indexOf('Manual order') === 0 ? round2_(calc.subtotal - calc.discount) : calc.subtotal, cost: cost, fee: calc.fee, feeCost: calc.feeCost, total: calc.total, profit: profit,
          promoDiscount: req.promoType ? cut : '' });
        updateRow_(SHEETS.REQUESTS, req.requestId, r);
      }
    }
    syncRenewalInvoices_(invoiceId);
    log_(admin, 'UPDATE_INVOICE', invoiceId);
    return true;
  });
}

/** Delete invoice + its payments + its subscriptions */
function adminDeleteInvoice(token, invoiceId) {
  const admin = requireAdmin_(token);
  return withLock_(function () {
    deleteWhere_(SHEETS.BILLS, function (r) { return r[0] === invoiceId; });
    deleteWhere_(SHEETS.PAYMENTS, function (r) { return r[2] === invoiceId; });
    const subIds = readRows_(SHEETS.SUBS).filter(function (s) { return s.invoiceId === invoiceId; }).map(function (s) { return s.subId; });
    deleteWhere_(SHEETS.SUBS, function (r) { return r[8] === invoiceId; });
    // renewal invoices it paid for, and those of the subscriptions that go with it
    const iInv = SHEETS.RENEWALS.keys.indexOf('invoiceId'), iSub = SHEETS.RENEWALS.keys.indexOf('subId');
    deleteWhere_(SHEETS.RENEWALS, function (r) { return r[iInv] === invoiceId || subIds.indexOf(r[iSub]) >= 0; });
    log_(admin, 'DELETE_INVOICE', invoiceId);
    return true;
  });
}

function adminEmailInvoice(token, invoiceId) {
  const admin = requireAdmin_(token);
  emailInvoice_(invoiceId);
  log_(admin, 'EMAIL_INVOICE', invoiceId);
  return true;
}

function adminSetSubStatus(token, subId, status) {
  const admin = requireAdmin_(token);
  if (['Active', 'Cancelled', 'Renewed'].indexOf(status) < 0) throw new Error('Bad status.');
  updateRow_(SHEETS.SUBS, subId, { status: status });
  log_(admin, 'SUB_STATUS', subId + ' ' + status);
  return true;
}

/** Change a subscription's start / expiry dates (admin). Also keeps the matching invoice line in step,
 *  so the invoice, Overview, Subscriptions tab and customer portal all show the same period. */
function adminUpdateSubDates(token, subId, startDate, expiryDate) {
  const admin = requireAdmin_(token);
  const ok = function (d) { return /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) && parseDate_(d); };
  if (!ok(startDate)) throw new Error('Pick a valid start date.');
  if (!ok(expiryDate)) throw new Error('Pick a valid expiry date.');
  if (daysBetween_(startDate, expiryDate) <= 0) throw new Error('Expiry must be after the start date.');
  return withLock_(function () {
    const sub = findBy_(SHEETS.SUBS, 'subId', subId) || fail_('Subscription not found.');
    const oldStart = sub.startDate, oldExp = sub.expiryDate;
    updateRow_(SHEETS.SUBS, subId, { startDate: parseDate_(startDate), expiryDate: parseDate_(expiryDate) });
    const inv = sub.invoiceId && findBy_(SHEETS.BILLS, 'invoiceId', sub.invoiceId);
    if (inv) {
      let items = [];
      try { items = JSON.parse(inv.itemsJson || '[]'); } catch (e) { items = []; }
      const it = items.find(function (x) { return x.service === sub.service && x.expiryDate === oldExp && (!oldStart || x.startDate === oldStart); })
        || items.find(function (x) { return x.service === sub.service && x.expiryDate === oldExp; });
      if (it) {
        it.startDate = startDate; it.expiryDate = expiryDate;
        updateRow_(SHEETS.BILLS, sub.invoiceId, { itemsJson: JSON.stringify(items), itemsText: itemsText_(items) });
      }
    }
    log_(admin, 'SUB_DATES', subId + ' ' + (oldStart || '?') + '→' + (oldExp || '?') + ' => ' + startDate + '→' + expiryDate);
    return subView_(findBy_(SHEETS.SUBS, 'subId', subId), todayStr_());
  });
}

/** Send one reminder email now */
function adminSendReminder(token, subId) {
  const admin = requireAdmin_(token);
  const r = subView_(findBy_(SHEETS.SUBS, 'subId', subId) || fail_('Subscription not found.'), todayStr_());
  const c = findBy_(SHEETS.CUSTOMERS, 'cid', r.cid) || {};
  r.email = c.email || '';
  sendReminderEmail_(r);
  log_(admin, 'REMINDER_MANUAL', subId);
  return true;
}

/** Send all of today's pending reminder emails now */
function adminSendAllPending(token) {
  const admin = requireAdmin_(token);
  const out = sendPendingReminders_();
  log_(admin, 'REMINDER_ALL', out.sent + ' sent');
  return out;
}

/** Email the daily digest to yourself now */
function adminSendDigest(token) {
  requireAdmin_(token);
  sendAdminDigest_(buildReminders_(todayStr_()), null);
  return true;
}

function adminChangePassword(token, oldPw, newPw) {
  const id = requireAdmin_(token);
  const admin = findBy_(SHEETS.ADMINS, 'id', id);
  if (!admin || hash_(String(oldPw || ''), admin.salt) !== admin.hash) throw new Error('Current password is wrong.');
  if (String(newPw || '').length < 8) throw new Error('New password must be at least 8 characters.');
  const salt = Utilities.getUuid();
  updateRow_(SHEETS.ADMINS, id, { hash: hash_(String(newPw), salt), salt: salt });
  log_(id, 'CHANGE_PASSWORD', '');
  return true;
}

/* ============================ ADMIN TEAM ============================ */

function publicAdmin_(a) {
  return { id: a.id, name: a.name || a.id, phone: a.phone || '', email: a.email || '', role: a.role || 'Admin', avatar: a.avatar || '',
           createdAt: String(a.createdAt).slice(0, 10) };
}
/** The first admin becomes the Main admin if none is marked yet. */
function ensureMainAdmin_() {
  const admins = readRows_(SHEETS.ADMINS);
  if (admins.length && !admins.some(function (a) { return a.role === 'Main'; })) updateRow_(SHEETS.ADMINS, admins[0].id, { role: 'Main' });
}
function requireMain_(token) {
  const id = requireAdmin_(token);
  ensureMainAdmin_();
  const me = findBy_(SHEETS.ADMINS, 'id', id);
  if (!me || me.role !== 'Main') throw new Error('Only the Main admin can do this.');
  return id;
}

/** Team + contact settings for the Settings tab */
function adminGetTeam(token) {
  const id = requireAdmin_(token);
  ensureMainAdmin_();
  const admins = readRows_(SHEETS.ADMINS).map(publicAdmin_);
  return { me: admins.filter(function (a) { return a.id === id; })[0], admins: admins, contact: contactSettings_(), settings: editableSettings_() };
}

/** Any admin: update own name / phone / email */
function adminSaveProfile(token, p) {
  const id = requireAdmin_(token);
  p = p || {};
  const name = clean_(p.name), phone = normalizePhone_(p.phone), email = clean_(p.email).toLowerCase();
  if (!name) throw new Error('Name is required.');
  if (p.phone && !/^\d{10,15}$/.test(phone)) throw new Error('Enter a valid phone / WhatsApp number.');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email.');
  const patch = { name: name, phone: p.phone ? phone : '', email: email };
  if (p.avatar !== undefined) {
    const av = String(p.avatar || '');
    if (av && !/^data:image\/(png|jpeg|webp|svg\+xml)[;,]/.test(av)) throw new Error('Avatar must be an image.');
    if (av.length > 45000) throw new Error('Photo is too large. Try a smaller one.');
    patch.avatar = av;
  }
  updateRow_(SHEETS.ADMINS, id, patch);
  log_(id, 'UPDATE_PROFILE', '');
  return true;
}

/** Main admin: add or edit another admin. a = { id, name, phone, email, role, password (new admins / reset) } */
function adminSaveAdmin(token, a) {
  const me = requireMain_(token);
  a = a || {};
  const id = String(a.id || '').trim();
  const name = clean_(a.name), phone = normalizePhone_(a.phone), email = clean_(a.email).toLowerCase();
  const role = a.role === 'Main' ? 'Main' : 'Admin';
  if (!/^[A-Za-z0-9_.-]{3,30}$/.test(id)) throw new Error('Admin ID: 3–30 letters/numbers.');
  if (!name) throw new Error('Name is required.');
  if (a.phone && !/^\d{10,15}$/.test(phone)) throw new Error('Enter a valid phone / WhatsApp number.');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email.');
  const pw = String(a.password || '');
  if (pw && pw.length < 8) throw new Error('Password must be at least 8 characters.');
  const existing = findBy_(SHEETS.ADMINS, 'id', id);
  if (a.isNew && existing) throw new Error('Admin ID already exists.');
  if (!existing) {
    if (!pw) throw new Error('Set a password for the new admin.');
    const salt = Utilities.getUuid();
    appendRow_(SHEETS.ADMINS, { id: id, hash: hash_(pw, salt), salt: salt, createdAt: new Date(), name: name,
      phone: a.phone ? phone : '', email: email, role: role });
    log_(me, 'ADD_ADMIN', id + ' (' + role + ')');
    return true;
  }
  if (existing.role === 'Main' && role !== 'Main' && readRows_(SHEETS.ADMINS).filter(function (x) { return x.role === 'Main'; }).length < 2) {
    throw new Error('There must always be at least one Main admin.');
  }
  const patch = { name: name, phone: a.phone ? phone : '', email: email, role: role };
  if (pw) { patch.salt = Utilities.getUuid(); patch.hash = hash_(pw, patch.salt); }
  updateRow_(SHEETS.ADMINS, id, patch);
  log_(me, 'UPDATE_ADMIN', id);
  return true;
}

/** Main admin: remove another admin */
function adminRemoveAdmin(token, id) {
  const me = requireMain_(token);
  if (id === me) throw new Error('You cannot remove yourself.');
  const a = findBy_(SHEETS.ADMINS, 'id', id) || fail_('Admin not found.');
  if (a.role === 'Main' && readRows_(SHEETS.ADMINS).filter(function (x) { return x.role === 'Main'; }).length < 2) {
    throw new Error('There must always be at least one Main admin.');
  }
  withLock_(function () { deleteWhere_(SHEETS.ADMINS, function (r) { return r[0] === id; }); });
  log_(me, 'REMOVE_ADMIN', id);
  return true;
}

/* ---------- Contact settings (where emails go, which WhatsApp customers see) ---------- */

function getProp_(k) { try { return PropertiesService.getScriptProperties().getProperty(k) || ''; } catch (e) { return ''; } }
function contactSettings_() {
  return {
    notifyEmails: getProp_('NOTIFY_EMAILS'),           // all system emails (digest, new requests, P&L)
    whatsapp: getProp_('BUSINESS_WHATSAPP'),           // number customers see / message
    replyEmail: getProp_('REPLY_EMAIL'),               // where customers' replies go
    sendFrom: getProp_('SEND_FROM') || safeEffectiveEmail_(),   // which address customer emails are sent from
    senders: gmailAliases_(),
    defaults: { notifyEmails: CONFIG.ADMIN_EMAIL || safeEffectiveEmail_(), whatsapp: CONFIG.WHATSAPP_BUSINESS },
  };
}
function safeEffectiveEmail_() { try { return Session.getEffectiveUser().getEmail(); } catch (e) { return ''; } }
function notifyEmail_() { return getProp_('NOTIFY_EMAILS') || CONFIG.ADMIN_EMAIL || safeEffectiveEmail_(); }
function whatsapp_() { return getProp_('BUSINESS_WHATSAPP') || CONFIG.WHATSAPP_BUSINESS; }
function replyTo_() { return getProp_('REPLY_EMAIL') || String(notifyEmail_()).split(',')[0].trim() || undefined; }

/** Send a customer email — from your chosen Gmail alias if one is set in Settings, otherwise your Google account. */
function sendMail_(o) {
  const from = getProp_('SEND_FROM');
  const me = safeEffectiveEmail_();
  if (from && from !== me) {
    try {
      const opt = { htmlBody: o.htmlBody, name: o.name, from: from };
      if (o.replyTo) opt.replyTo = o.replyTo;
      if (o.inlineImages) opt.inlineImages = o.inlineImages;
      GmailApp.sendEmail(o.to, o.subject, o.body || '', opt);
      return;
    } catch (e) { log_('system', 'SEND_FROM_FAIL', from + ': ' + e.message); }
  }
  MailApp.sendEmail(o);
}
function gmailAliases_() {
  const list = [safeEffectiveEmail_()].filter(String);
  try { GmailApp.getAliases().forEach(function (a) { if (list.indexOf(a) < 0) list.push(a); }); } catch (e) {}
  return list;
}

/** Main admin: save contact settings */
function adminSaveContact(token, c) {
  const me = requireMain_(token);
  c = c || {};
  const emails = String(c.notifyEmails || '').split(/[,;\s]+/).map(function (x) { return x.trim().toLowerCase(); }).filter(String);
  emails.forEach(function (e) { if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new Error('Not a valid email: ' + e); });
  if (!emails.length) throw new Error('Add at least one email for notifications.');
  const wa = normalizePhone_(c.whatsapp);
  if (!/^\d{10,15}$/.test(wa)) throw new Error('Enter a valid WhatsApp number.');
  const reply = clean_(c.replyEmail).toLowerCase();
  if (reply && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reply)) throw new Error('Reply email is not valid.');
  const props = PropertiesService.getScriptProperties();
  props.setProperty('NOTIFY_EMAILS', emails.join(','));
  props.setProperty('BUSINESS_WHATSAPP', wa);
  props.setProperty('REPLY_EMAIL', reply);
  if (c.sendFrom !== undefined) {
    const sf = String(c.sendFrom || '').trim().toLowerCase();
    if (sf && gmailAliases_().map(function (x) { return x.toLowerCase(); }).indexOf(sf) < 0) {
      throw new Error(sf + ' is not set up in your Gmail. Add it in Gmail → Settings → Accounts → "Send mail as" first.');
    }
    props.setProperty('SEND_FROM', sf);
  }
  log_(me, 'UPDATE_CONTACT', emails.join(',') + ' / ' + wa);
  return contactSettings_();
}

/** Customer is Active if they have a plan that has not expired, or expired RENEWAL_GRACE_DAYS (10) ago or less,
 *  or they bought within CUSTOMER_INACTIVE_DAYS (40 = a monthly plan + 10-day grace). Otherwise Inactive. */
function isActiveCustomer_(c, today) {
  if (String(c.lastPurchase || '') >= addDaysStr_(today, -CONFIG.CUSTOMER_INACTIVE_DAYS)) return true;
  return !!c.lastExpiry && String(c.lastExpiry) >= addDaysStr_(today, -CONFIG.RENEWAL_GRACE_DAYS);
}
/** Latest expiry date (yyyy-MM-dd) of each customer's plans, ignoring cancelled ones. */
function lastExpiryByCid_() {
  const out = {};
  readRows_(SHEETS.SUBS).forEach(function (x) {
    if (x.status === 'Cancelled' || !x.expiryDate) return;
    const e = typeof x.expiryDate === 'string' ? x.expiryDate.slice(0, 10) : (x.expiryDate.getTime ? fmt_(x.expiryDate) : String(x.expiryDate).slice(0, 10));
    if (!out[x.cid] || e > out[x.cid]) out[x.cid] = e;
  });
  return out;
}

/** Marks customers with no purchase in 40 days and no plan in its 10-day grace as Inactive (their history is kept). */
function markInactiveCustomers_() {
  const today = todayStr_();
  const last = {};
  readRows_(SHEETS.BILLS).forEach(function (b) { const d = String(b.date).slice(0, 10); if (!last[b.cid] || d > last[b.cid]) last[b.cid] = d; });
  readRows_(SHEETS.REQUESTS).forEach(function (r) {
    if (reqStatus_(r.status) !== 'Done') return;
    const d = String(r.date).slice(0, 10); if (!last[r.cid] || d > last[r.cid]) last[r.cid] = d;
  });
  let n = 0;
  const lastExp = lastExpiryByCid_();
  readRows_(SHEETS.CUSTOMERS).forEach(function (c) {
    c.lastPurchase = last[c.cid] || '';
    c.lastExpiry = lastExp[c.cid] || '';
    const active = isActiveCustomer_(c, today);
    if (!active && c.status === 'Active') { updateRow_(SHEETS.CUSTOMERS, c.cid, { status: 'Inactive' }); n++; }
  });
  if (n) log_('system', 'MARK_INACTIVE', n + ' customer(s)');
  return n;
}

/* ================== AUTO-DELETE UNCONVERTED ACCOUNTS ==================
 * A customer who made a CID but never ordered anything is permanently deleted 72 hours after sign-up.
 * "Never ordered" = no request, invoice, subscription or payment, no Ready Mail ever given, no review,
 * and no company accounts / bills typed in by an admin. One record of any kind (even expired, unpaid
 * or cancelled) keeps the customer forever. Customers with no sign-up time are never deleted.
 * Runs every hour (website: /api/cron/purge + an hourly check on live traffic), in dailyJob, and every
 * time the admin panel loads or refreshes (adminDashboard).
 */
const UNCONVERTED_DELETE_HOURS = 72;

/** Wall-clock 'yyyy-MM-dd HH:mm[:ss]' (business time zone) → ms on a UTC scale, or NaN */
function wallMs_(s) {
  const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)) : NaN;
}
function nowWallMs_() { return wallMs_(Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd HH:mm:ss')); }

/** cidKey_ of every customer that has ANY record anywhere (orders, money, mails, reviews). */
function customerActivityKeys_() {
  const keys = {};
  const add = function (cid) { const k = cidKey_(cid); if (k) keys[k] = 1; };
  const scan = function (def, also) {
    let rows = [];
    try { rows = readRows_(def); } catch (e) { return; }
    rows.forEach(function (r) { add(r.cid); if (also) also(r); });
  };
  const friend = function (r) { add(r.promoCid); };   // someone ordered with this customer's referral code: keep the customer
  scan(SHEETS.REQUESTS, friend); scan(SHEETS.BILLS, friend); scan(SHEETS.SUBS); scan(SHEETS.PAYMENTS); scan(SHEETS.REVIEWS);
  scan(SHEETS.READY_MAILS, function (r) { readyMailHistory_(r).forEach(function (h) { add(h && h.cid); }); });
  scan(SHEETS.COUPONS, function (r) { if (couponStatus_(r) === 'Active') jsonList_(r.cidsJson).forEach(add); });   // waiting for them to use their own coupon
  return keys;
}
function hasActivity_(c, keys) {
  const k = cidKey_(c.cid);
  if (!k || keys[k] || c.addedBy || String(c.type) === 'Company') return true;      // the user keeps every customer they add themselves; companies are never deleted automatically
  // records made for a company's Sub-CIDs (CID-2605D-ORB-01) also count
  for (const x in keys) if (x.indexOf(k) === 0) return true;
  // company accounts or bills typed in by an admin count as business too
  let acc = []; try { acc = JSON.parse(c.accountsJson || '[]'); } catch (e) { acc = [1]; }
  if (Array.isArray(acc) ? acc.length : true) return true;
  return ['customPrice', 'costBill', 'sellBill', 'billProfit'].some(function (f) { return String(c[f] === undefined || c[f] === null ? '' : c[f]).trim() !== ''; });
}

/**
 * Zero-activity customers: { cid: ms left before deletion } (0 or less = due now).
 * Customers with any record, or without a readable sign-up time, are left out.
 */
function unconvertedCustomers_(customers, keys) {
  keys = keys || customerActivityKeys_();
  const now = nowWallMs_(), out = {};
  (customers || readRows_(SHEETS.CUSTOMERS)).forEach(function (c) {
    const reg = wallMs_(c.registeredAt);
    if (!c.cid || !isFinite(reg) || hasActivity_(c, keys)) return;
    out[c.cid] = reg + UNCONVERTED_DELETE_HOURS * 36e5 - now;
  });
  return out;
}

/** Permanently deletes every zero-activity customer older than 72 hours. Returns how many were deleted. */
function purgeUnconvertedCustomers_() {
  return withLock_(function () {
    const pending = unconvertedCustomers_();
    const gone = Object.keys(pending).filter(function (cid) { return pending[cid] <= 0; });
    if (!gone.length) return 0;
    const set = {}; gone.forEach(function (cid) { set[cid] = 1; });
    // Keep the CID numbers used, so a deleted CID is never given to someone else
    gone.forEach(function (cid) {
      const m = cidKey_(cid).match(/^(\d{2})(\d+)[A-Z]$/);
      if (!m) return;
      const prop = 'CID_FLOOR_' + m[1], was = parseInt(getProp_(prop), 10) || 0;
      if (parseInt(m[2], 10) > was) PropertiesService.getScriptProperties().setProperty(prop, String(parseInt(m[2], 10)));
    });
    deleteWhere_(SHEETS.CUSTOMERS, function (r) { return set[r[0]] === 1; });
    const cache = CacheService.getScriptCache();
    gone.forEach(function (cid) { cache.remove('REQ_' + cid); cache.remove('REV_' + cid); });
    purgeLogFor_(gone);
    log_('system', 'AUTO_DELETE', gone.length + ' account(s) with no orders in ' + UNCONVERTED_DELETE_HOURS + ' hours permanently deleted');
    return gone.length;
  });
}

/** Removes log lines that name these CIDs (sign-up line with the name, edits, emails). */
function purgeLogFor_(cids) {
  try {
    deleteWhere_(SHEETS.LOG, function (r) {
      return cids.some(function (cid) { return r[1] === cid || new RegExp('(^|[^A-Z0-9])' + cid + '([^A-Z0-9]|$)').test(r[3]); });
    });
  } catch (e) {}
}

function addDaysStr_(dateStr, days) {
  const p = String(dateStr).split('-');
  const d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + days));
  return d.toISOString().slice(0, 10);
}

/** Send a direct email from your Gmail to a customer (reminders, follow-ups, anything). */
function adminSendEmail(token, cid, subject, message) {
  const admin = requireAdmin_(token);
  const c = findBy_(SHEETS.CUSTOMERS, 'cid', normCid_(cid)) || fail_('Customer not found.');
  if (!c.email || !/@/.test(c.email)) throw new Error('This customer has no email address.');
  subject = String(subject || '').trim(); message = String(message || '').trim();
  if (!subject) throw new Error('Write a subject.');
  if (!message) throw new Error('Write a message.');
  if (MailApp.getRemainingDailyQuota() < 1) throw new Error('Daily email limit reached. Try again tomorrow.');
  let h;
  sendMail_({ to: c.email, name: CONFIG.BRAND, replyTo: replyTo_(), subject: subject,
    body: message, htmlBody: (h = renewalHtml_(message, c.cid)).html, inlineImages: h.inlineImages });
  log_(admin, 'EMAIL_CUSTOMER', c.cid + ' ' + subject);
  return true;
}

/** Admin creates a product request (ticket) on behalf of a customer. */
function adminCreateRequest(token, r) {
  const admin = requireAdmin_(token);
  r = r || {};
  const c = findBy_(SHEETS.CUSTOMERS, 'cid', normCid_(r.cid)) || fail_('Customer not found.');
  let p, plan;
  const months = num_(r.months) || 1;
  if (r.productId === '__other') {
    const nm = clean_(r.customName);
    if (nm.length < 2) throw new Error('Write the product / website name.');
    const price = num_(r.price) || num_(r.customPrice);
    if (price <= 0) throw new Error('Enter the selling price.');
    const url = String(r.customUrl || '').trim();
    if (url && !/^https?:\/\//i.test(url)) throw new Error('Website link must start with http:// or https://');
    p = { productId: '', name: nm };
    const qty = planQty_(null, r.qty);                                        // price and cost typed in the box are for the whole order
    plan = { name: planWithQty_((clean_(r.plan) || 'Custom') + ' · ' + durationLabel_(months), qty), months: months, qty: qty, price: price, cost: 0 };
    if (r.cost !== undefined && r.cost !== '') plan.cost = round2_(num_(r.cost));
    r.note = [r.note, url].filter(String).join(' · ');
  } else {
    p = productView_(findBy_(SHEETS.PRODUCTS, 'productId', String(r.productId || '')) || fail_('Select a product.'));
    plan = pickPlan_(p, r.plan, months, { qty: r.qty, allowCustom: true });
    if (plan.price <= 0 && num_(r.price) <= 0) throw new Error('This plan has no fixed price. Enter the selling price.');
    if (num_(r.price) > 0) plan.price = round2_(num_(r.price));                // selling price, edited in the request box
    if (r.cost !== undefined && r.cost !== '') plan.cost = round2_(num_(r.cost)); // buying / costing price, edited in the request box
  }
  if (plan.cost < 0) throw new Error('Costing price cannot be negative.');
  if (r.method && !methodByName_(r.method)) throw new Error('Choose Bank or bKash.');
  const pu = String(c.type) === 'Company' ? purchase_(r, { qty: plan.qty, needAddr: needsAddress_(p.name), saved: savedAddress_(c) }) : null, emails = pu ? pu.emails : lineEmails_(r.emails, plan.qty);
  const res = createRequest_(c, p, plan, normalizePaymentMethod_(clean_(r.method)), (r.note ? r.note + ' · ' : '') + 'Created by ' + admin, { by: admin, channel: r.channel, emails: emails, purchase: pu });
  if (emails.length) withLock_(function () { linkAccounts_(findBy_(SHEETS.CUSTOMERS, 'cid', c.cid), pu ? pu.accounts : asAccounts_(emails)); });
  return res;
}

/* ============================= REMINDERS ============================= */

/** Runs every day (trigger): emails customers, then emails you the digest. */
function dailyJob() {
  try { withLock_(syncLiveFeed_); } catch (e) { log_('system', 'LIVE_SYNC_FAIL', e.message); }
  try { purgeRenewalInvoices_(); } catch (e) { log_('system', 'AUTO_DELETE_FAIL', e.message); }
  try { purgeUnconvertedCustomers_(); } catch (e) { log_('system', 'AUTO_DELETE_FAIL', e.message); }
  try { assignMissingAvatars_(); } catch (e) { log_('system', 'AVATAR_FAIL', e.message); }
  try { assignMissingOrderIds_(); } catch (e) { log_('system', 'ORDER_ID_FAIL', e.message); }
  try { assignMissingReferIds_(); } catch (e) { log_('system', 'REFER_ID_FAIL', e.message); }
  try { autoReleaseReadyMails_(todayStr_()); } catch (e) { log_('system', 'READY_MAIL_RELEASE_FAIL', e.message); }
  try { markInactiveCustomers_(); } catch (e) { log_('system', 'INACTIVE_FAIL', e.message); }
  const result = sendPendingReminders_();
  sendAdminDigest_(buildReminders_(todayStr_()), result);
  if (CONFIG.MONTHLY_REPORT_EMAIL && todayStr_().slice(8) === '01') {
    try { emailMonthReport_(prevMonth_(todayStr_().slice(0, 7))); } catch (e) { log_('system', 'MONTHLY_REPORT_FAIL', e.message); }
  }
}

/** Today's reminder list: due (renewals), expired-not-renewed, unpaid invoices */
function buildReminders_(today) {
  const customers = {};
  readRows_(SHEETS.CUSTOMERS).forEach(function (c) { customers[c.cid] = c; });
  const cats = productCats_();
  const due = [], expired = [], soon = [], queue = [], sentList = [], waitList = [], followList = [], pastList = [], remindList = [];
  readRows_(SHEETS.SUBS).forEach(function (s) {
    if (s.status !== 'Active' || !s.expiryDate) return;
    const v = subView_(s, today);
    const c = customers[s.cid] || {};
    v.email = c.email || ''; v.whatsapp = c.whatsapp || ''; v.messenger = c.messenger || '';
    const inSoon = v.daysLeft >= 0 && v.daysLeft <= CONFIG.SOON_DAYS;
    const followUp = v.daysLeft < 0 && v.daysLeft >= -CONFIG.FOLLOWUP_DAYS;
    if (!inSoon && v.daysLeft >= 0) return;
    try { v.waText = renewalDraft_(v, c, cats).whatsapp; } catch (e) { v.waText = ''; }
    v.sentToday = s.lastReminder === today;
    Object.assign(v, reminderState_(s, v, today));
    delete v.nudgeAt; delete v.nudgeVia; delete v.declinedAt;
    delete v.replyStatus;
    if (CONFIG.REMIND_DAYS_BEFORE.indexOf(v.daysLeft) >= 0) due.push(v);
    if (inSoon) soon.push(v);
    if (v.daysLeft < 0) expired.push(v);
    // Where the sub goes on the Overview:
    //  queue (Today's reminders) = needs a message now; sentList (Reminders Sent) = notified, waiting for / tracking the reply;
    //  waitList = "Will let us know" (out of the follow-up queue). Declined subs go nowhere.
    //  followList (Follow-up) = said "Renew later": each with its note and check-back date.
    //  Auto-remove after SENT_KEEP_DAYS (15): not renewed 15 days after expiry, or no reply 15 days after the reminder.
    const off = v.declined || v.reply === 'Wait';
    const K = CONFIG.SENT_KEEP_DAYS;
    const sentDays = v.last ? daysBetween_(v.last.at.slice(0, 10), today) : 0;
    const keepUntil = v.reply === 'Later' ? addDaysStr_(v.expiryDate, CONFIG.FOLLOW_KEEP_DAYS)   // Follow-up: 14 days after expiry
      : v.reply ? addDaysStr_(v.expiryDate, K)                                   // replied: 15 days after expiry
      : (v.last ? [addDaysStr_(v.last.at.slice(0, 10), K), addDaysStr_(v.expiryDate, K)].sort()[0] : today);   // no reply: 15 days after sent
    v.dropIn = daysBetween_(today, keepUntil);                                                   // days until auto-removed
    const kept = v.inCycle && v.dropIn >= 0;
    v.checkBack = false;
    // Reminder card: expiring within 2 days or expired 1 day ago, sent or not; not declined / renew later / will let us know
    if (!off && v.reply !== 'Later' && v.daysLeft <= CONFIG.REMIND_BEFORE_DAYS && v.daysLeft >= -CONFIG.REMIND_AFTER_DAYS) remindList.push(v);
    const needsAction = !off && v.reply !== 'Later' && (inSoon || followUp) && !v.sent;
    if (needsAction) queue.push(v);
    else if (!off && kept && v.reply === 'Later') followList.push(v);
    else if (!off && v.inCycle && v.reply === 'Later' && v.dropIn < 0 && v.dropIn >= -30) pastList.push(v);   // Follow-up "Past": auto-removed in the last 30 days
    else if (!off && kept) sentList.push(v);
    else if (v.reply === 'Wait' && v.inCycle && !v.declined) waitList.push(v);
    v.sentDays = sentDays;
  });
  const unpaid = readRows_(SHEETS.BILLS).map(adminInvoice_).filter(function (b) { return b.due > 0; })
    .map(function (b) { const c = customers[b.cid] || {}; b.whatsapp = c.whatsapp || ''; b.messenger = c.messenger || ''; return b; });
  due.sort(function (a, b) { return a.daysLeft - b.daysLeft; });
  soon.sort(function (a, b) { return a.daysLeft - b.daysLeft; });
  expired.sort(function (a, b) { return b.daysLeft - a.daysLeft; });          // most recently expired first
  // queue: not-yet-messaged first, then soonest expiry first (expiring before newly expired)
  queue.sort(function (a, b) {
    return (a.sent ? 1 : 0) - (b.sent ? 1 : 0) || (a.daysLeft < 0) - (b.daysLeft < 0) || Math.abs(a.daysLeft) - Math.abs(b.daysLeft);
  });
  return {
    due: due, expired: expired, soon: soon, queue: queue, unpaid: unpaid,
    remind: remindList.sort(function (a, b) { return (a.sent ? 1 : 0) - (b.sent ? 1 : 0) || a.daysLeft - b.daysLeft; }),
    remindBefore: CONFIG.REMIND_BEFORE_DAYS, remindAfter: CONFIG.REMIND_AFTER_DAYS,
    sent: sentList.sort(function (a, b) { return String(b.last.at).localeCompare(String(a.last.at)); }),
    follow: followList.sort(function (a, b) { return String(a.replyDate || '9999').localeCompare(String(b.replyDate || '9999')) || a.daysLeft - b.daysLeft; }),
    keepDays: CONFIG.SENT_KEEP_DAYS, followKeepDays: CONFIG.FOLLOW_KEEP_DAYS,
    followPast: pastList.sort(function (a, b) { return a.dropIn - b.dropIn; }).reverse(),
    wait: waitList.sort(function (a, b) { return String(b.replyAt).localeCompare(String(a.replyAt)); }), soonDays: CONFIG.SOON_DAYS, followUpDays: CONFIG.FOLLOWUP_DAYS,
    pending: due.filter(function (d) { return !d.sentToday && d.email; }).length,
    unpaidTotal: sum_(unpaid, 'due'),
  };
}

function sendPendingReminders_() {
  const today = todayStr_();
  const list = buildReminders_(today).due;
  const demo = demoCids_();
  let sent = 0, skipped = 0;
  const errors = [];
  list.forEach(function (r) {
    if (r.sentToday) return;
    if (!r.email || String(r.isDemo) === 'true' || demo[r.cid] === 1) { skipped++; return; }   // demo data never emails anyone
    if (MailApp.getRemainingDailyQuota() < 2) { errors.push(r.subId + ': email quota reached'); return; }
    try { sendReminderEmail_(r); sent++; } catch (e) { errors.push(r.subId + ': ' + e.message); }
  });
  return { sent: sent, skipped: skipped, errors: errors };
}

/* ======================= RENEWAL INVOICES (public payment link) =======================
 * Sending a renewal reminder (WhatsApp, Messenger, email, or marked by hand) opens one UNPAID renewal invoice for that
 * subscription, shown without login at /invoice/<renewalId>. They live in their own table on purpose: a reminder is not a
 * sale, so sales, dues, reports, active customers and My Orders never count it. The sale is the normal invoice made by
 * Renew / Mark paid; it is linked here, and when it is fully paid the renewal invoice becomes PAID.
 *   - One per subscription. The ID is a keyed hash of the subscription: long, unguessable and the same every time, so the
 *     link can be written into the notice before the row exists and sending again never makes a duplicate.
 *   - UNPAID and not linked to a sale for RENEWAL_KEEP_HOURS after the last reminder → deleted for good. PAID never is.
 */
const RENEWAL_KEEP_HOURS = 72;

function renewalKey_() {
  let k = getProp_('RENEWAL_LINK_KEY');
  if (!k) {
    k = Utilities.getUuid() + Utilities.getUuid();
    PropertiesService.getScriptProperties().setProperty('RENEWAL_LINK_KEY', k);
  }
  return k;
}
function renewalId_(sub) {
  // The CID is part of it: subscription numbers can be reused after a delete, and an old link must never open for someone else
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, renewalKey_() + '|' + sub.subId + '|' + sub.cid)
    .map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('').slice(0, 32);
}
function renewalUrl_(id) {
  let base = '';
  try { base = ScriptApp.getService().getUrl() || ''; } catch (e) {}
  // Always the main address (cron and preview hosts are not for customers), except on a developer's machine
  return (/^https?:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(base) ? base : CONFIG.SITE_URL) + '/invoice/' + id;
}

/** bKash = base + 1.85%, charge rounded to the nearest whole taka. Bank / Bangla QR = base. */
function renewalAmounts_(price) {
  const base = num_(price);
  const bk = methodByName_('bKash') || {};
  const charge = Math.round(base * num_(bk.fee) / 100);
  return { base: base, charge: charge, total: round2_(base + charge) };
}
function renewalStatusText_(daysLeft) {
  return daysLeft < 0 ? 'Overdue' : daysLeft === 0 ? 'Today' : daysLeft === 1 ? '1 day left' : daysLeft + ' days left';
}
/** Product name → category, for renewalPlan_ (build it once when making many notices) */
function productCats_() {
  const out = {};
  readRows_(SHEETS.PRODUCTS).forEach(function (p) { out[String(p.name).toLowerCase()] = String(p.category || ''); });
  return out;
}
/** { name: "Netflix Single Screen", type: "Shared Account", duration: "30 Days (Monthly)" } from a subscription */
function renewalPlan_(s, cats) {
  cats = cats || productCats_();
  const service = String(s.service || '').trim();
  const cat = cats[service.toLowerCase()] || '';
  const many = String(s.plan || '').match(/ × \d+$/), raw = String(s.plan || '').replace(/ × \d+$/, '');
  const ott = cat ? /ott|music|stream/i.test(cat) : /netflix|prime video|youtube|spotify|hotstar|disney|hoichoi|chorki|bongo/i.test(service);
  const shared = ott ? /\bshared\b|single screen|\bprofile\b|\btv\b|family member/i.test(raw) : /\bshared\b/i.test(raw);
  let plan = raw.replace(/\s*(·\s*)?\b\d+\s*(months?|days?|years?)\b/gi, '')
    .replace(/\s*\((shared|personal|private|per seat)\)/gi, '').replace(/^\s*·\s*|\s*·\s*$/g, '').trim();
  if (/^(full|shared|personal|private)( account)?$/i.test(plan)) plan = '';          // already said by the plan type
  const lo = service.toLowerCase(), pl = plan.toLowerCase(), first = pl.split(' ')[0];
  const name = !plan || lo.slice(-pl.length) === pl ? service                          // Amazon Prime Video + Prime Video
    : pl.indexOf(lo) === 0 ? plan                                                      // Claude + Claude Pro
    : first && lo.slice(-first.length) === first ? service + plan.slice(first.length)  // ChatGPT + GPT Plus, Claude Team + Team Max
    : /^google\b/i.test(plan) ? service + ' – ' + plan : service + ' ' + plan;
  const days = s.startDate && s.expiryDate ? daysBetween_(s.startDate, s.expiryDate) : 30;
  const m = Math.max(1, Math.round(days / 30.3));                                      // 30-day months; older rows used calendar months
  const whole = days >= m * 30 - 2 && days <= m * 30.6 + 1;
  return { name: name + (many ? many[0] : ''), type: ott ? (shared ? 'Shared Account' : 'Full Account') : (shared ? 'Shared' : 'Personal'),
    duration: !whole ? days + ' Days' : m === 1 ? '30 Days (Monthly)' : m === 12 ? 'Yearly' : m % 12 === 0 ? (m / 12) + ' Years' : m + ' Months' };
}

/** Hours left before an UNPAID renewal invoice is deleted; null = never (paid, or a real invoice is linked) */
function renewalHoursLeft_(r) {
  if (r.status === 'PAID' || r.invoiceId) return null;
  const made = wallMs_(r.createdAt);
  return isFinite(made) ? RENEWAL_KEEP_HOURS - (nowWallMs_() - made) / 36e5 : 0;
}
/** A reminder went out: open the renewal invoice, or give the open one a fresh 72 hours. */
function openRenewalInvoice_(sub, by) {
  if (!sub || sub.status !== 'Active' || num_(sub.price) <= 0) return null;
  const id = renewalId_(sub), old = findBy_(SHEETS.RENEWALS, 'renewalId', id);
  if (old) {
    if (renewalHoursLeft_(old) !== null) updateRow_(SHEETS.RENEWALS, id, { createdAt: new Date(), price: num_(sub.price) });
    return id;
  }
  const props = PropertiesService.getScriptProperties();
  const n = Math.max(parseInt(getProp_('RENEWAL_SEQ'), 10) || 0, maxNum_(readRows_(SHEETS.RENEWALS), 'renewalNo')) + 1;   // a deleted number is never reused
  props.setProperty('RENEWAL_SEQ', String(n));
  const no = 'RN-' + String(n).padStart(5, '0');
  appendRow_(SHEETS.RENEWALS, { renewalId: id, renewalNo: no, subId: sub.subId, cid: sub.cid, name: sub.name, price: num_(sub.price),
    status: 'UNPAID', createdAt: new Date(), createdBy: by || 'system', invoiceId: '', isDemo: String(sub.isDemo) === 'true' ? 'true' : '' });
  log_(by || 'system', 'RENEWAL_INVOICE', no + ' ' + sub.subId + ' ' + sub.cid);
  return id;
}
/** Keep linked renewal invoices in step with their real invoice (after it is made, paid or changed). */
function syncRenewalInvoices_(invoiceId) {
  const inv = findBy_(SHEETS.BILLS, 'invoiceId', invoiceId);
  if (!inv) return;
  readRows_(SHEETS.RENEWALS).forEach(function (r) {
    if (r.invoiceId !== invoiceId) return;
    const st = inv.status === 'Paid' ? 'PAID' : 'UNPAID';
    if (r.status !== st) updateRow_(SHEETS.RENEWALS, r.renewalId, { status: st });
  });
}
/** The subscriptions in renewOf were renewed by this invoice */
function linkRenewalInvoices_(subIds, invoiceId) {
  readRows_(SHEETS.RENEWALS).forEach(function (r) {
    if (subIds.indexOf(r.subId) >= 0 && !r.invoiceId) updateRow_(SHEETS.RENEWALS, r.renewalId, { invoiceId: invoiceId });
  });
  syncRenewalInvoices_(invoiceId);
}
/** Delete renewal invoices still UNPAID after 72 hours. Only this table: customers, subscriptions and real invoices stay. */
function purgeRenewalInvoices_() {
  return withLock_(function () {
    const gone = {};
    let n = 0;
    readRows_(SHEETS.RENEWALS).forEach(function (r) { const h = renewalHoursLeft_(r); if (h !== null && h <= 0) { gone[r.renewalId] = 1; n++; } });
    if (!n) return 0;
    deleteWhere_(SHEETS.RENEWALS, function (r) { return gone[r[0]] === 1; });
    log_('system', 'RENEWAL_AUTO_DELETE', n + ' unpaid renewal invoice(s) deleted after ' + RENEWAL_KEEP_HOURS + ' hours');
    return n;
  });
}
/** Open (not yet renewed) renewal invoices for the admin's Invoices tab, newest first */
function renewalsView_() {
  const subs = {}, cats = productCats_();
  readRows_(SHEETS.SUBS).forEach(function (s) { subs[s.subId] = s; });
  return readRows_(SHEETS.RENEWALS).filter(function (r) {
    const h = renewalHoursLeft_(r), s = subs[r.subId]; return h !== null && h > 0 && s && s.cid === r.cid && s.status === 'Active';
  }).map(function (r) {
    const s = subs[r.subId], p = renewalPlan_(s, cats);
    return { renewalNo: r.renewalNo, subId: r.subId, cid: r.cid, name: r.name, plan: p.name, planType: p.type, price: num_(s.price),
      createdAt: String(r.createdAt), hoursLeft: Math.ceil(renewalHoursLeft_(r)), url: renewalUrl_(r.renewalId), isDemo: r.isDemo };
  }).sort(byDesc_('createdAt'));
}

/** Public invoice page data (app.js GET /invoice/:id). null = no such invoice, deleted, or cancelled. Never sends costs or profit. */
function renewalInvoicePage_(id) {
  const r = findBy_(SHEETS.RENEWALS, 'renewalId', String(id || ''));
  if (!r) return null;
  const left = renewalHoursLeft_(r);
  if (left !== null && left <= 0) return null;                       // over 72 hours, the clean-up just hasn't run yet
  const sub = findBy_(SHEETS.SUBS, 'subId', r.subId);
  if (!sub || sub.cid !== r.cid || (!r.invoiceId && sub.status !== 'Active')) return null;
  const c = findBy_(SHEETS.CUSTOMERS, 'cid', r.cid) || {};
  const inv = r.invoiceId ? findBy_(SHEETS.BILLS, 'invoiceId', r.invoiceId) : null;
  const paid = inv ? inv.status === 'Paid' : r.status === 'PAID';
  // Linked to a real invoice that still has a due: ask for that due, without its method's charge
  let price = num_(sub.price);
  if (inv) price = round2_((num_(inv.subtotal) - num_(inv.discount)) * (paid || !num_(inv.total) ? 1 : num_(inv.due) / num_(inv.total)));
  const v = subView_(sub, todayStr_()), p = renewalPlan_(v);
  const bk = methodByName_('bKash') || {}, bank = methodByName_('Bank') || {};
  return {
    renewalNo: r.renewalNo, paid: paid, paidAmount: inv ? num_(inv.paid) : 0, store: cfg_().STORE_NAME || CONFIG.BRAND, whatsapp: whatsapp_(),
    name: c.name || r.name, cid: r.cid, email: c.email || '', plan: p.name, planType: p.type, duration: p.duration,
    renewDate: dateShort_(sub.expiryDate), dueText: renewalStatusText_(v.daysLeft), daysLeft: v.daysLeft,
    amounts: renewalAmounts_(price),
    bkash: { number: bk.number || '', fee: num_(bk.fee) },
    bank: { bankName: bank.bankName || '', accountName: bank.accountName || '', accountNumber: bank.accountNumber || '',
      routing: bank.routing || '', branch: bank.branchShort || bank.branch || '', swift: bank.swift || '' },
    hoursLeft: left === null ? null : Math.ceil(left),
  };
}

/** Renewal notice — email text + WhatsApp / Messenger text (one source for auto emails, ✉ Email and chat buttons). cats = productCats_() */
function renewalDraft_(sub, c, cats) {
  c = c || {};
  const v = sub.daysLeft === undefined ? subView_(sub, todayStr_()) : sub;
  const price = num_(v.price);
  const bk = cfg_().PAYMENT_METHODS.filter(function (m) { return /bkash/i.test(m.name); })[0] || {};
  const bank = cfg_().PAYMENT_METHODS.filter(function (m) { return m.banglaQr; })[0] || {};
  const amt = renewalAmounts_(price), link = renewalUrl_(renewalId_(v));
  const bdt = function (n) { return 'BDT ' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }); };
  const svc = v.service + (v.plan ? ' — ' + v.plan : '');
  const longDate = dateLong_(v.expiryDate), shortDate = dateShort_(v.expiryDate);
  const store = cfg_().STORE_NAME || CONFIG.BRAND;
  const text = [
    'Dear ' + (c.name || v.name || 'Client') + ',',
    '',
    'Please find your account renewal details below:',
    '',
    'CID: ' + v.cid,
    'Account Email: ' + (c.email || '—'),
    'Service: ' + svc,
    'Renewal Date: ' + longDate,
    '',
    'PAYMENT OPTIONS',
    '1. bKash (includes an additional ' + num_(bk.fee) + '% cashout charge)',
    '   Number: ' + (bk.number || ''),
    '   Amount: ' + bdt(amt.total) + ' (' + bdt(price) + ' base + ' + bdt(amt.charge) + ' cashout charge)',
    '2. Bank (Bank Transfer / Bangla QR, no extra charge)',
    '   Amount: ' + bdt(price),
    '   Bank Name: ' + (bank.bankName || ''),
    '   Account Name: ' + (bank.accountName || ''),
    '   Account Number: ' + (bank.accountNumber || ''),
    '   Routing Number: ' + (bank.routing || ''),
    '   Branch: ' + (bank.branch || ''),
    '   Swift Code: ' + (bank.swift || ''),
    '',
    'You can also scan the Bangla QR code below to pay directly from any bank or MFS app.',
    '',
    'View & Pay Invoice: ' + link,
    '',
    'Once completed, please share a payment screenshot along with the transaction details (be sure to include your reference ID).',
    '',
    'If you are not interested in renewing right now, feel free to skip this and save these details for future use — otherwise, you may simply ignore this email.',
    '',
    'Best regards,',
    cfg_().OWNER_NAME,
    store,
  ].join('\n');
  const p = renewalPlan_(v, cats);
  // WhatsApp / Messenger notice. The wording, *bold*, _italic_ and quotation marks are the owner's exact text: don't reword.
  const wa = [
    '*Renewal Notice – ' + store + '*',
    '',
    'Dear ' + (c.name || v.name || 'Customer') + ',',
    '',
    '*Subscription Details:*',
    '• *Plan:* "' + p.name + '" _(' + p.type + ')_',
    '• *Duration:* ' + p.duration,
    '• *Renew Date:* ' + shortDate + ' _("' + renewalStatusText_(v.daysLeft) + '")_',
    '• *CID:* ' + v.cid + ' | *Email:* ' + (c.email || '—'),
    '',
    'To keep your access uninterrupted, please complete your renewal on time.',
    '',
    '*Payment Options:*',
    '• *bKash:* ' + (bk.number || '') + ' — *' + bdt(amt.total) + '* _(' + bdt(amt.base) + ' + ' + bdt(amt.charge) + ' cashout charge)_',
    '• *Bank Transfer (' + (bank.bankName || '') + '):* _(No extra charge)_',
    '  *Amount: ' + bdt(amt.base) + '*',
    '  *Name: ' + (bank.accountName || '') + '*',
    '  *A/C: ' + (bank.accountNumber || '') + '*',
    '  *Routing: ' + (bank.routing || '') + ' | Branch: ' + (bank.branchShort || bank.branch || '') + '*',
    '  *SWIFT: ' + (bank.swift || '') + '*',
    '• *Bangla QR:* Scan the attached QR to pay *' + bdt(amt.base) + '*.',
    '',
    '💡 _Tip: Pay via *Bank Transfer* or *Bangla QR* to avoid extra charges._',
    '',
    'Once paid, please send a *"Payment Screenshot"* with the *"Reference ID"*. _(If not renewing now, feel free to ignore or save this for later.)_',
    '',
    '📄 *View & Pay Invoice:* ' + link,
    '',
    'Best regards,',
    '*' + cfg_().OWNER_NAME + '*',
    store,
  ].join('\n');
  return { subject: 'Renewal Notice – ' + store, text: text, whatsapp: wa };
}

function dateLong_(d) {
  const p = String(d).split('-');
  if (p.length < 3) return String(d);
  return ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][+p[1] - 1] +
    ' ' + (+p[2]) + ', ' + p[0];
}
function dateShort_(d) {
  const p = String(d).split('-');
  if (p.length < 3) return String(d);
  return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+p[1] - 1] + ' ' + p[2] + ', ' + p[0];
}

/** Bangla QR image (stored in the Qr.html file as base64). */
function qrBase64_(file) {
  try { return HtmlService.createHtmlOutputFromFile(file || 'Qr').getContent().trim(); } catch (e) { return ''; }
}
const qrMime_ = function (b) { return /^iVBOR/.test(b) ? 'image/png' : 'image/jpeg'; };
function adminGetQr(token) {
  requireAdmin_(token);
  const b = qrBase64_();
  return b ? 'data:' + qrMime_(b) + ';base64,' + b : '';
}

/** Plain text → tidy HTML email. Adds the Bangla QR image when the text mentions it. Returns { html, inlineImages }. */
function renewalHtml_(text, cid, service) {
  const wa = 'https://wa.me/' + whatsapp_() + '?text=' +
    encodeURIComponent('Hi ' + CONFIG.BRAND + ', I want to renew my ' + (service || 'plan') + ' (' + cid + ').');
  const qr = /Bangla QR/i.test(text) ? qrBase64_() : '';
  const html = String(text).split('\n').map(function (l) {
    const t = l.trim();
    if (/^[A-Z][A-Z \/]+$/.test(t)) return '<div style="margin:14px 0 4px;font-weight:700;color:#1e3a8a">' + esc_(t) + '</div>';
    if (!t) return '<div style="height:8px"></div>';
    if (/^\d+\.\s/.test(t)) return '<div style="margin-top:8px;font-weight:700">' + esc_(t) + '</div>';
    if (/^\s{2,}/.test(l)) {
      const m = t.match(/^([^:]+):\s*(.*)$/);
      return '<div style="padding-left:18px">' + (m ? '<span style="color:#6b7280">' + esc_(m[1]) + ':</span> <b>' + esc_(m[2]) + '</b>' : esc_(t)) + '</div>';
    }
    const kv = t.match(/^(CID|Account Email|Service|Renewal Date):\s*(.*)$/);
    if (kv) return '<div><span style="color:#6b7280">' + esc_(kv[1]) + ':</span> <b>' + esc_(kv[2]) + '</b></div>';
    const pay = t.match(/^(View & Pay Invoice):\s*(https?:\/\/\S+)$/);
    if (pay) return '<div style="margin:14px 0"><a href="' + esc_(pay[2]) + '" style="display:inline-block;background:#1d1d1f;color:#fff;padding:11px 20px;border-radius:8px;text-decoration:none;font-weight:600">' + esc_(pay[1]) + '</a></div>';
    let out = '<div>' + esc_(l) + '</div>';
    if (qr && /scan the Bangla QR/i.test(t)) out += '<div style="margin:10px 0"><img src="cid:banglaqr" alt="Bangla QR" style="width:220px;border-radius:10px;border:1px solid #e5e7eb"></div>';
    return out;
  }).join('');
  const res = { html: wrapEmail_(html + btn_(wa, 'Renew on WhatsApp')) };
  if (qr) res.inlineImages = { banglaqr: Utilities.newBlob(Utilities.base64Decode(qr), 'image/jpeg', 'bangla-qr.jpg') };
  return res;
}

function sendReminderEmail_(r) {
  if (!r.email) throw new Error('Customer has no email.');
  const c = findBy_(SHEETS.CUSTOMERS, 'cid', r.cid) || {};
  const d = renewalDraft_(r, c);
  let h;
  sendMail_({
    to: r.email, name: CONFIG.BRAND, replyTo: replyTo_(),
    subject: d.subject, body: d.text, htmlBody: (h = renewalHtml_(d.text, r.cid, r.service)).html, inlineImages: h.inlineImages,
  });
  updateRow_(SHEETS.SUBS, r.subId, { lastReminder: todayStr_(), remindersSent: num_(r.remindersSent) + 1 });
  openRenewalInvoice_(findBy_(SHEETS.SUBS, 'subId', r.subId), 'system');
}

/** Admin: get the formal renewal email draft for a subscription (to edit before sending). */
function adminRenewalDraft(token, subId) {
  const admin = requireAdmin_(token);
  const sub = findBy_(SHEETS.SUBS, 'subId', subId) || fail_('Subscription not found.');
  const c = findBy_(SHEETS.CUSTOMERS, 'cid', sub.cid) || {};
  openRenewalInvoice_(sub, admin);          // the notice carries its link
  return Object.assign({ cid: sub.cid, phone: c.whatsapp || '' }, renewalDraft_(subView_(sub, todayStr_()), c));
}

/** Reminder state of a subscription for Today's reminders:
 *  sent     = { at, via } when it counts as Notified now. Before/at expiry: notified any time from 3 days before.
 *             After expiry: only a notice from TODAY counts, so on day 1 and day 2 it comes back as a follow-up.
 *  followUp = expired, was notified earlier, not renewed, nothing sent today.
 *  last     = the latest notice ever ({ at, via }), declined = when the customer said they won't renew. */
function reminderState_(s, v, today) {
  const at = String(s.nudgeAt || ''), d = at.slice(0, 10);
  const last = at ? { at: at, via: s.nudgeVia || '' } : null;
  let sent = null;
  if (last) {
    if (v.daysLeft < 0) sent = d === today ? last : null;
    else sent = d >= addDaysStr_(s.expiryDate, -CONFIG.SOON_DAYS) ? last : null;
  }
  return { sent: sent, last: last, followUp: !!(v.daysLeft < 0 && last && !sent), declined: String(s.declinedAt || ''),
    inCycle: !!((last && d >= addDaysStr_(s.expiryDate, -CONFIG.SOON_DAYS)) || (s.replyAt && String(s.replyAt).slice(0, 10) >= addDaysStr_(s.expiryDate, -CONFIG.SOON_DAYS))),
    reply: String(s.replyStatus || ''), replyNote: String(s.replyNote || ''), replyDate: String(s.replyDate || ''), replyAt: String(s.replyAt || '') };
}

/** Admin: note that a renewal reminder was sent by hand (WhatsApp / Messenger / Email) for a subscription. */
function adminMarkReminderSent(token, subId, via) {
  const admin = requireAdmin_(token);
  const sub = findBy_(SHEETS.SUBS, 'subId', subId) || fail_('Subscription not found.');
  // via '' / 'Clear' = undo "Notified" (admin unticked it)
  const clear = !via || via === 'Clear';
  via = clear ? '' : ['WhatsApp', 'Messenger', 'Email'].indexOf(via) >= 0 ? via : 'Marked';
  // Local (Asia/Dhaka) date + time, ISO-like so the date part can be compared
  const at = clear ? '' : Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd HH:mm:ss');
  updateRow_(SHEETS.SUBS, subId, { nudgeAt: at, nudgeVia: via });
  if (!clear) openRenewalInvoice_(sub, admin);
  log_(admin, clear ? 'REMINDER_UNMARK' : 'REMINDER_MANUAL', subId + (via ? ' ' + via : ''));
  return reminderResult_(subId);
}

/** After a reminder action: the fresh Overview lists + that subscription (for Subscription Details) */
function reminderResult_(subId) {
  const today = todayStr_();
  const sub = findBy_(SHEETS.SUBS, 'subId', subId);
  return { subId: subId, reminders: buildReminders_(today), renewals: renewalsView_(), sub: sub ? subView_(sub, today) : null };
}

/** Admin: the customer's reply to a renewal reminder.
 *  status: '' Pending reply · 'Renew' Wants to renew · 'Later' Renew later (note + optional check-back date) · 'Wait' Will let us know */
function adminSetReminderReply(token, subId, status, note, date) {
  const admin = requireAdmin_(token);
  const sub = findBy_(SHEETS.SUBS, 'subId', subId) || fail_('Subscription not found.');
  status = ['', 'Renew', 'Later', 'Wait'].indexOf(status || '') >= 0 ? (status || '') : fail_('Bad reply status.');
  date = String(date || '').trim();
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) fail_('Check-back date must be a date.');
  if (date && sub.expiryDate && date > addDaysStr_(sub.expiryDate, CONFIG.FOLLOW_KEEP_DAYS))
    fail_('Check-back date can be at most ' + CONFIG.FOLLOW_KEEP_DAYS + ' days after expiry (' + addDaysStr_(sub.expiryDate, CONFIG.FOLLOW_KEEP_DAYS) + ').');
  const ch = { replyStatus: status, replyNote: status === 'Later' || status === 'Wait' ? clean_(note || '').slice(0, 200) : '',
    replyDate: status === 'Later' ? date : '', replyAt: status ? Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd HH:mm:ss') : '' };
  updateRow_(SHEETS.SUBS, subId, ch);
  log_(admin, 'RENEW_REPLY', subId + ' ' + (status || 'Pending') + (ch.replyNote ? ': ' + ch.replyNote : '') + (ch.replyDate ? ' (check ' + ch.replyDate + ')' : ''));
  return reminderResult_(subId);
}

/** Admin: customer said they won't renew (on = true), or undo that. Declined subs leave Today's reminders for good. */
function adminSetReminderDeclined(token, subId, on) {
  const admin = requireAdmin_(token);
  const sub = findBy_(SHEETS.SUBS, 'subId', subId) || fail_('Subscription not found.');
  const at = on ? Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd HH:mm:ss') : '';
  updateRow_(SHEETS.SUBS, subId, { declinedAt: at });
  log_(admin, on ? 'RENEW_DECLINED' : 'RENEW_DECLINED_UNDO', subId + ' ' + (sub.name || sub.cid));
  return reminderResult_(subId);
}

function sendAdminDigest_(rem, result) {
  const to = notifyEmail_();
  if (!to) return;
  const waLink = function (phone, text) {
    const links = [];
    if (phone) links.push('<a href="https://wa.me/' + phone + '?text=' + encodeURIComponent(text) + '">WhatsApp</a>');
    const ms = msgrUrl_(arguments[2]);
    if (ms) links.push('<a href="' + esc_(ms) + '">Messenger</a>');
    return links.length ? links.join(' · ') : '—';
  };
  let html = '<h2 style="margin:0 0 4px">Today\'s reminders — ' + todayStr_() + '</h2>';
  if (result) html += '<p>Auto emails sent: <b>' + result.sent + '</b> · no email on file: ' + result.skipped +
    (result.errors.length ? ' · errors: ' + esc_(result.errors.join('; ')) : '') + '</p>';

  html += '<h3>Renewals due (' + rem.due.length + ')</h3>' + (rem.due.length ? table_(
    [['CID', 'Customer', 'Service', 'Expiry', 'Days left', 'Email', 'Chat']].concat(rem.due.map(function (r) {
      return [r.cid, r.name, r.service + (r.plan ? ' — ' + r.plan : ''), r.expiryDate, String(r.daysLeft),
        r.sentToday ? 'Sent' : (r.email ? 'Pending' : 'No email'),
        { html: waLink(r.whatsapp, 'Hi ' + r.name + ', your ' + r.service + ' expires on ' + r.expiryDate +
          '. Renew now for ' + money_(r.price) + '. — ' + CONFIG.BRAND, r.messenger) }];
    })), true) : '<p>None 🎉</p>');

  const fu = rem.follow || [];
  html += '<h3>Follow-up · renew later (' + fu.length + ')</h3>' + (fu.length ? table_(
    [['CID', 'Customer', 'Service', 'Expiry', 'Check back', 'Note', 'Chat']].concat(fu.map(function (r) {
      return [r.cid, r.name, r.service + (r.plan ? ' — ' + r.plan : ''), r.expiryDate, r.replyDate || '—', r.replyNote || '—',
        { html: waLink(r.whatsapp, 'Hi ' + r.name + ', just checking in about renewing your ' + r.service + '. — ' + CONFIG.BRAND, r.messenger) }];
    })), true) : '<p>None</p>');

  rem = Object.assign({}, rem, { expired: rem.expired.filter(function (r) { return r.daysLeft >= -CONFIG.EXPIRED_WATCH_DAYS; }) });
  html += '<h3>Expired, not renewed (' + rem.expired.length + ')</h3>' + (rem.expired.length ? table_(
    [['CID', 'Customer', 'Service', 'Expired on', 'Chat']].concat(rem.expired.map(function (r) {
      return [r.cid, r.name, r.service, r.expiryDate,
        { html: waLink(r.whatsapp, 'Hi ' + r.name + ', your ' + r.service + ' expired on ' + r.expiryDate +
          '. Want to renew? — ' + CONFIG.BRAND, r.messenger) }];
    })), true) : '<p>None</p>');

  html += '<h3>Unpaid invoices (' + rem.unpaid.length + ') — ' + money_(rem.unpaidTotal) + ' due</h3>' +
    (rem.unpaid.length ? table_(
    [['Invoice', 'CID', 'Customer', 'Total', 'Due', 'Chat']].concat(rem.unpaid.map(function (b) {
      return [b.invoiceId, b.cid, b.name, money_(b.total), money_(b.due),
        { html: waLink(b.whatsapp, 'Hi ' + b.name + ', invoice ' + b.invoiceId + ' has ' + money_(b.due) +
          ' due. — ' + CONFIG.BRAND, b.messenger) }];
    })), true) : '<p>None</p>');

  MailApp.sendEmail({
    to: to, name: CONFIG.BRAND + ' Bot',
    subject: CONFIG.BRAND + ' daily: ' + rem.due.length + ' renewals, ' + rem.expired.length + ' expired, ' +
      rem.unpaid.length + ' unpaid',
    htmlBody: wrapEmail_(html),
  });
}

/* =============================== EMAILS =============================== */

function sendWelcome_(cid, data) {
  if (!data.email || MailApp.getRemainingDailyQuota() < 5) return;
  sendMail_({
    to: data.email, name: CONFIG.BRAND, replyTo: replyTo_(), subject: 'Welcome to ' + CONFIG.BRAND + ' — your Customer ID is ' + cid,
    htmlBody: wrapEmail_('<p>Hi ' + esc_(data.name) + ',</p><p>Welcome to ' + CONFIG.BRAND +
      '! Your Customer ID is:</p><p style="font-size:28px;font-weight:700;letter-spacing:1px">' + cid +
      '</p><p>Use this CID to log in, check your subscriptions and bills.</p>' +
      btn_('https://wa.me/' + whatsapp_() + '?text=' + encodeURIComponent('Hi, my CID is ' + cid),
        'Chat on WhatsApp')),
  });
}

const CLAUDE_POLICY_URL_ = 'https://assets.claude.com/88cf16e8b7d203be16d2c726bcd28a6ec7c7f5c8.pdf';
const PROOF_NOTICE_ = 'Please send a clear screenshot of your completed payment confirmation (with Transaction ID) along with your CID so we can verify and activate your order promptly.';
const CLAUDE_RULES_ = [
  ['No VPN', 'Do not use a VPN while accessing the account.'],
  ['Acceptable Use', 'Strictly avoid abusive language, harmful content, or any illegal/prohibited activities.'],
  ['Account Sharing Limit', 'Avoid sharing with more than 2 users on the Pro plan to maintain optimal performance and prevent token or rate-limit issues.'],
];
function invItemsMatch_(inv, re) {
  return (inv.items || []).some(function (it) { return re.test([it.service, it.plan].filter(String).join(' ')); });
}
/** The invoice's one payment method: bKash for mobile methods, otherwise Bank. */
function invPayMethod_(inv) {
  const ms = cfg_().PAYMENT_METHODS;
  const m = methodByName_(inv.method);
  const mobile = m ? m.type === 'Mobile' : /bkash|nagad|rocket/i.test(String(inv.method || ''));
  return ms.filter(function (x) { return mobile ? x.type === 'Mobile' : x.type === 'Bank'; })[0] || {};
}

/** Bill to emails: the account emails on the invoice, else the customer's own. Same rule as invEmails in Shared.html. */
function invEmails_(inv, c) {
  const list = itemEmails_(inv.items);
  return list.length ? list : c.email ? [c.email] : [];
}
/** Bill to names; a company's invoice also names its representative. Same rule as invWho in Shared.html. */
function invWho_(c) {
  if (String(c.type) !== 'Company' || !c.repName) return [['Name', c.name]];
  const d = String(c.whatsapp || '').replace(/\D/g, ''), m = d.match(/^(?:00)?(?:880|0)?(1[3-9]\d{2})(\d{6})$/);
  return [['Company', c.name], ['Name', c.repName], ['Designation', c.jobRole], ['Phone', m ? '+880 ' + m[1] + '-' + m[2] : d && '+' + d]].filter(function (x) { return x[1]; });
}
function emailInvoice_(invoiceId) {
  const inv = adminInvoice_(findBy_(SHEETS.BILLS, 'invoiceId', invoiceId) || fail_('Invoice not found.'));
  const c = findBy_(SHEETS.CUSTOMERS, 'cid', inv.cid) || {};
  if (!c.email) throw new Error('Customer has no email.');
  const pm = invPayMethod_(inv), bk = pm.type === 'Mobile';
  const rows = [['Item', 'Period', 'Qty', 'Price']].concat(inv.items.map(function (it) {
    const q = lineQty_(it);
    return [it.service + (it.plan ? ' — ' + planBase_(it.plan) : ''),
      it.addon ? 'One time' : { html: periodBarEmail_(it.startDate, it.expiryDate) }, q > 1 ? q + ' × ' + money_(it.price / q) : 1, money_(it.price)];
  }));
  const inline = {};
  const totals = [['Subtotal', money_(inv.subtotal)]];
  const promoCut = promoCut_(inv);
  if (promoCut) totals.push([promoLabel_(inv), '− ' + money_(promoCut)]);
  if (round2_(inv.discount - promoCut) > 0) totals.push(['Discount', '− ' + money_(round2_(inv.discount - promoCut))]);
  totals.push(['Payment method', { html: pmEmailBadge_(bk ? 'bKash' : 'Bank', inline) }]);
  if (inv.fee) totals.push(['Charge (' + chargeText_(inv.feePct, inv.feeFlat) + ')', money_(inv.fee)]);
  totals.push(['Total', money_(inv.total)], ['Paid', money_(inv.paid)], ['Due', money_(inv.due)]);
  const addr = [c.address, c.city, c.postalCode].filter(String).join(', ');
  const billTo = [['CID', c.cid]].concat(invWho_(c));
  if (inv.orderId) billTo.unshift(['Order ID', inv.orderId]);
  const mails = invEmails_(inv, c);
  if (mails.length > 1) billTo.push(['Emails', { html: mails.map(esc_).join('<br>') }]);
  else if (mails.length) billTo.push(['Email', mails[0]]);
  const lineAddr = (inv.items.filter(function (it) { return it.billingAddress; })[0] || {}).billingAddress;
  if (lineAddr) billTo.push(['Billing address', lineAddr]);
  else if (addr && invItemsMatch_(inv, /claude|chat\s*gpt|\bgpt\b/i)) billTo.push(['Billing address', addr]);
  let pay = '<p style="color:#047857"><b>Paid in full — thank you!</b></p>';
  if (inv.due > 0) {
    const det = bk ? [['bKash number', pm.number || ''], ['Account type', 'Personal — Send Money']]
      : [['Bank', pm.bankName || 'Eastern Bank PLC'], ['Account Name', pm.accountName || ''], ['A/C Number', pm.accountNumber || ''],
         ['Routing Number', pm.routing || ''], ['Branch', pm.branch || ''], ['SWIFT Code', pm.swift || '']];
    const q = qrBase64_(bk ? 'QrBkash' : 'Qr');
    if (q) inline.payqr = Utilities.newBlob(Utilities.base64Decode(q), qrMime_(q), 'payment-qr');
    pay = '<div style="margin-top:18px;border:1px solid #e5e7eb;border-top:4px solid ' + (bk ? '#e2136e' : '#00539b') + ';border-radius:12px;padding:14px">' +
      '<div style="font-size:12px;color:#6b7280;text-transform:uppercase;font-weight:700">How to pay — ' + (bk ? 'bKash' : 'Bank') + '</div>' +
      '<div style="font-size:22px;font-weight:800;margin:2px 0 10px">Final payable amount: ' + money_(inv.due) + '</div>' +
      (q ? '<img src="cid:payqr" width="200" style="display:block;border-radius:8px;border:1px solid #e5e7eb;margin-bottom:10px" alt="Bangla QR">' : '') +
      table_(det) +
      '<div style="margin-top:12px;background:#fffbeb;border:1px solid #fcd34d;border-left:4px solid #f59e0b;border-radius:8px;padding:10px 12px;color:#78350f;font-size:13px">' +
      '<b>Payment Proof Required:</b> ' + esc_(PROOF_NOTICE_) + '</div></div>';
  }
  const claude = invItemsMatch_(inv, /claude/i) ? '<div style="margin-top:16px;background:#fff7ed;border:1px solid #fdba74;border-radius:10px;padding:12px 14px;color:#7c2d12;font-size:13px">' +
    '<b style="color:#9a3412">⚠️ Important Claude Usage Guidelines</b><ul style="margin:6px 0 0;padding-left:18px">' +
    CLAUDE_RULES_.map(function (r) { return '<li><b>' + r[0] + ':</b> ' + esc_(r[1]) + '</li>'; }).join('') +
    '<li><b>Full Policy:</b> For complete guidelines, please review the <a href="' + CLAUDE_POLICY_URL_ + '">Claude Usage Policy</a>.</li></ul></div>' : '';
  const mail = {
    to: c.email, name: CONFIG.BRAND, replyTo: replyTo_(),
    subject: CONFIG.BRAND + ' invoice ' + inv.invoiceId + (inv.orderId ? ' · ' + inv.orderId : '') + ' — ' + inv.status,
    htmlBody: wrapEmail_('<h2 style="margin:0">Invoice ' + inv.invoiceId + '</h2><p style="color:#6b7280;margin:2px 0 12px">' + inv.date.slice(0, 10) + '</p>' +
      '<p style="margin:0 0 4px"><b>Bill to</b></p>' + table_(billTo) + '<br>' +
      table_(rows, true) + '<br>' + table_(totals) + pay + claude),
  };
  if (Object.keys(inline).length) mail.inlineImages = inline;
  sendMail_(mail);
}

/** Email-safe period cell (tables only): start date/year · days left · end date/year + progress bar. Same look as Shared.html periodBar. */
function periodBarEmail_(start, end) {
  start = String(start || '').slice(0, 10); end = String(end || '').slice(0, 10);
  const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const ok = function (d) { return /^\d{4}-\d{2}-\d{2}$/.test(d); };
  const ms = function (d) { return Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)); };
  const side = function (d, al) {
    return '<td style="text-align:' + al + ';white-space:nowrap;vertical-align:top;padding:0;border:0">' + (ok(d)
      ? '<div style="font-weight:600;font-size:14px;color:#111827">' + (+d.slice(8, 10)) + ' ' + MON[+d.slice(5, 7) - 1] + '</div><div style="font-size:12px;color:#6b7280">' + d.slice(0, 4) + '</div>'
      : '<div style="font-weight:600">' + esc_(d || '—') + '</div>') + '</td>';
  };
  if (!ok(end)) return esc_(start);
  const t = ms(todayStr_()), a = ok(start) ? ms(start) : NaN, b = ms(end), day = 864e5, left = Math.round((b - t) / day);
  let txt, col = '#16a34a', pct;
  if (!isNaN(a) && t < a) { const n = Math.round((a - t) / day); txt = 'Starts in ' + n + (n === 1 ? ' day' : ' days'); col = '#2563eb'; pct = 0; }
  else if (left > 0) { txt = left + (left === 1 ? ' day left' : ' days left'); if (left <= 3) col = '#d97706'; pct = isNaN(a) ? 0 : Math.min(100, Math.max(0, (t - a) / ((b - a) || 1) * 100)); }
  else if (left === 0) { txt = 'Ends today'; col = '#d97706'; pct = 100; }
  else { txt = 'Ended ' + (-left) + (left === -1 ? ' day ago' : ' days ago'); col = '#dc2626'; pct = 100; }
  const w = Math.round(pct);
  return '<table role="presentation" style="border-collapse:collapse;width:100%;min-width:220px"><tr>' + side(start, 'left') +
    '<td style="text-align:center;vertical-align:top;padding:0 8px;border:0;font-weight:600;font-size:14px;color:' + col + ';white-space:nowrap">' + txt + '</td>' +
    side(end, 'right') + '</tr><tr><td colspan="3" style="padding:8px 0 0;border:0">' +
    '<table role="presentation" style="border-collapse:collapse;width:100%;height:6px"><tr>' +
    (w > 0 ? '<td style="width:' + w + '%;height:6px;background:' + col + ';border:0;padding:0;font-size:0;line-height:0;border-radius:99px">&nbsp;</td>' : '') +
    (w < 100 ? '<td style="height:6px;background:#e5e7eb;border:0;padding:0;font-size:0;line-height:0;border-radius:99px">&nbsp;</td>' : '') +
    '</tr></table></td></tr></table>';
}

function wrapEmail_(inner) {
  return '<div style="font-family:Segoe UI,Arial,sans-serif;background:#f4f5f7;padding:24px">' +
    '<div style="max-width:640px;margin:auto;background:#fff;border-radius:12px;overflow:hidden">' +
    '<div style="background:linear-gradient(135deg,#0b1530,#0e7490);color:#fff;padding:18px 24px">' +
    '<div style="font-size:22px;font-weight:800;letter-spacing:1px">' + CONFIG.BRAND.toUpperCase() + '</div>' +
    '<div style="opacity:.85;font-size:13px">' + esc_(cfg_().TAGLINE) + '</div></div>' +
    '<div style="padding:20px 24px;color:#111827;font-size:14px;line-height:1.5">' + inner + '</div>' +
    '<div style="padding:14px 24px;border-top:1px solid #e5e7eb;color:#6b7280;font-size:12px">' +
    esc_(CONFIG.BRAND) + ' by <a href="' + esc_(cfg_().OWNER_FACEBOOK) + '">' + esc_(cfg_().OWNER_NAME) + '</a></div></div></div>';
}
function table_(rows, header) {
  return '<table style="border-collapse:collapse;width:100%;font-size:13px">' + rows.map(function (r, i) {
    const tag = header && i === 0 ? 'th' : 'td';
    return '<tr>' + r.map(function (c) {
      const v = c && c.html ? c.html : esc_(c);
      return '<' + tag + ' style="border:1px solid #e5e7eb;padding:6px 8px;text-align:left;' +
        (tag === 'th' ? 'background:#f3f4f6' : '') + '">' + v + '</' + tag + '>';
    }).join('') + '</tr>';
  }).join('') + '</table>';
}
function btn_(href, label) {
  return '<p style="margin-top:18px"><a href="' + href + '" style="background:#25D366;color:#fff;padding:10px 18px;' +
    'border-radius:8px;text-decoration:none;font-weight:600">' + esc_(label) + '</a></p>';
}

/* ===================== EDITABLE SETTINGS (Admin → Settings) ===================== */

let CFG_CACHE_ = null;
/** CONFIG + whatever the Main admin saved in Settings. Use cfg_().X instead of CONFIG.X for editable values. */
function cfg_() {
  if (CFG_CACHE_) return CFG_CACHE_;
  let saved = {};
  try { saved = JSON.parse(PropertiesService.getScriptProperties().getProperty('SETTINGS') || '{}'); } catch (e) { saved = {}; }
  CFG_CACHE_ = Object.assign({}, CONFIG, saved);
  CFG_CACHE_.PAYMENT_METHODS = onlyTwoMethods_(CFG_CACHE_.PAYMENT_METHODS);
  return CFG_CACHE_;
}

/**
 * Only two payment methods are offered: Bank (Eastern Bank PLC account, no charge) and bKash (1.85%: 0.85% cost + 1% profit).
 * Older saved settings may still list Dutch-Bangla, BRAC, Nagad, Rocket or a second bKash — those are dropped here.
 */
function onlyTwoMethods_(list) {
  list = Array.isArray(list) ? list : [];
  const defBank = CONFIG.PAYMENT_METHODS[0], defBk = CONFIG.PAYMENT_METHODS[1];
  const bank = list.filter(function (m) { return m && m.type === 'Bank' && /\d{6,}/.test(String(m.accountNumber || '')) && /eastern|\bebl\b/i.test(String(m.bankName || m.label)); })[0];
  const bk = list.filter(function (m) { return m && /^bkash$/i.test(String(m.name)); })[0];
  return [
    Object.assign({}, defBank, bank || {}, { name: 'Bank', label: 'Bank', short: 'Bank', type: 'Bank', fee: 0, flat: 0, costPct: 0, costFlat: 0 }),
    // bKash is always 1.85% on the bill: 0.85% real cash-out cost + 1% to your profit (older saved 0.85% / other values are ignored)
    Object.assign({}, defBk, bk ? { number: bk.number || defBk.number, account: bk.account || defBk.account } : {},
      { name: 'bKash', label: 'bKash', type: 'Mobile', fee: 1.85, costPct: 0.85, flat: 0, costFlat: 0, note: 'cash-out charge' }),
  ];
}

/**
 * One name per payment method. Older rows may say EBL, "Eastern Bank (EBL)", "Eastern Bank PLC", "Bank (Eastern Bank PLC)"…:
 * they all mean the bank method, shown as "Bank" with the bank icon (account details = the EBL account). Stored rows are not rewritten.
 */
function normalizePaymentMethod_(v) {
  const s = String(v == null ? '' : v).trim();
  if (!s) return '';
  if (/bkash/i.test(s)) return 'bKash';
  if (/^bank$|\bebl\b|eastern\s*bank|bank\s*transfer|bangla\s*qr|^bank\s*\(/i.test(s)) return 'Bank';
  return s;
}
function methodByName_(v) {
  const n = normalizePaymentMethod_(v);
  return cfg_().PAYMENT_METHODS.filter(function (m) { return m.name === n; })[0];
}
/** Email-safe payment badge: logo PNG (inline cid image) + label. Same logos as Shared.html PM_LOGOS. */
function pmEmailBadge_(name, inline) {
  const bk = normalizePaymentMethod_(name) === 'bKash';
  const b64 = qrBase64_(bk ? 'LogoBkash' : 'LogoBank');
  const key = bk ? 'pmbkash' : 'pmbank';
  if (b64 && inline) inline[key] = Utilities.newBlob(Utilities.base64Decode(b64), 'image/png', key);
  return (b64 ? '<img src="cid:' + key + '" width="18" height="18" alt="" style="vertical-align:-4px;border-radius:5px;margin-right:6px">' : '') +
    '<b>' + (bk ? 'bKash' : 'Bank') + '</b>';
}

/** Settings the Main admin can edit in the app */
function editableSettings_() {
  const c = cfg_();
  const bk = c.PAYMENT_METHODS.filter(function (m) { return /bkash/i.test(m.name); })[0] || {};
  const bank = c.PAYMENT_METHODS.filter(function (m) { return m.type === 'Bank'; })[0] || {};
  return {
    storeName: c.STORE_NAME, ownerName: c.OWNER_NAME, ownerFacebook: c.OWNER_FACEBOOK, tagline: c.TAGLINE, usdRate: c.USD_RATE,
    bkashNumber: bk.number || '', bkashFee: bk.fee, bkashCost: bk.costPct,
    bankName: bank.bankName || '', accountName: bank.accountName || '', accountNumber: bank.accountNumber || '',
    routing: bank.routing || '', branch: bank.branch || '', swift: bank.swift || '',
  };
}

/** Main admin: save business + payment settings */
function adminSaveSettings(token, f) {
  const me = requireMain_(token);
  f = f || {};
  const t = function (k, max) { return clean_(f[k]).slice(0, max || 120); };
  const bkashNumber = String(f.bkashNumber || '').replace(/\D/g, '');
  if (!/^01[3-9]\d{8}$/.test(bkashNumber)) throw new Error('bKash number must be a valid Bangladesh number (01XXXXXXXXX).');
  const fee = num_(f.bkashFee), cost = num_(f.bkashCost), rate = num_(f.usdRate);
  if (fee < 0 || fee > 10 || cost < 0 || cost > 10) throw new Error('bKash charge must be between 0 and 10%.');
  if (rate <= 0) throw new Error('USD rate must be more than 0.');
  if (!t('accountNumber')) throw new Error('Bank account number is required.');
  if (!t('storeName') || !t('ownerName')) throw new Error('Store name and owner name are required.');
  const fb = String(f.ownerFacebook || '').trim();
  if (fb && !/^https:\/\//i.test(fb)) throw new Error('Facebook link must start with https://');
  const bankName = t('bankName') || 'Bank';
  const methods = [
    { name: 'Bank', label: 'Bank (' + bankName + ')', short: t('bankShort') || (bankName.match(/\b[A-Z]/g) || ['B']).join('').slice(0, 5),
      type: 'Bank', fee: 0, flat: 0, costPct: 0, costFlat: 0, color: '#00539b', logo: '', banglaQr: true,
      bankName: bankName, accountName: t('accountName'), accountNumber: t('accountNumber'), routing: t('routing'),
      branch: t('branch', 200), branchShort: t('branch', 200).split(',')[0], swift: t('swift'),
      account: 'A/C Name: ' + t('accountName') + ' · A/C No: ' + t('accountNumber') + (t('routing') ? ' · Routing: ' + t('routing') : '') +
        (t('branch') ? ' · Branch: ' + t('branch', 200).split(',')[0] : '') + (t('swift') ? ' · Swift: ' + t('swift') : '') },
    { name: 'bKash', label: 'bKash', short: 'bKash', type: 'Mobile', fee: fee, flat: 0, costPct: cost, costFlat: 0,
      note: 'cash-out charge', color: '#e2136e', logo: '', number: bkashNumber, account: bkashNumber + ' (Personal) · Send Money' },
  ];
  const saved = { STORE_NAME: t('storeName'), OWNER_NAME: t('ownerName'), OWNER_FACEBOOK: fb, TAGLINE: t('tagline') || CONFIG.TAGLINE,
                  USD_RATE: rate, PAYMENT_METHODS: methods };
  PropertiesService.getScriptProperties().setProperty('SETTINGS', JSON.stringify(saved));
  CFG_CACHE_ = null;
  log_(me, 'UPDATE_SETTINGS', '');
  return editableSettings_();
}

/* =========================== POLICY & RULES =========================== */

function getPolicy_() {
  try { return PropertiesService.getScriptProperties().getProperty('POLICY') || CONFIG.DEFAULT_POLICY; }
  catch (e) { return CONFIG.DEFAULT_POLICY; }
}

function adminSavePolicy(token, text) {
  const admin = requireAdmin_(token);
  text = String(text || '').trim();
  if (!text) throw new Error('Policy & Rules cannot be empty.');
  if (text.length > 8000) throw new Error('Policy & Rules is too long (max 8000 characters).');
  PropertiesService.getScriptProperties().setProperty('POLICY', text);
  log_(admin, 'UPDATE_POLICY', text.length + ' chars');
  return true;
}

/* ======================== PRODUCTS & REQUESTS ======================== */

/**
 * Public: every product in the Admin product list (no cost shown).
 * Products with a priced plan can be ordered; the rest show "Price on request" (ask on WhatsApp).
 */
function getCatalog() {
  try { applyProductCatalog_(); } catch (e) { log_('system', 'CATALOG_FAIL', e.message); }
  return readRows_(SHEETS.PRODUCTS).map(productView_)
    .map(function (p) {
      const plans = p.plans.filter(function (pl) { return num_(pl.price) > 0 || planIsCustom_(pl); })
        .map(function (pl) {
          const o = { name: pl.name, type: pl.type || '', months: planMonths_(pl), price: planIsCustom_(pl) ? 0 : num_(pl.price) };
          if (planIsCustom_(pl)) o.isCustomPrice = true;
          if (planPerSeat_(pl)) { o.perSeat = true; o.minQuantity = planMinQty_(pl); }
          if (pl.badge) o.badge = String(pl.badge);
          if (pl.features && pl.features.length) o.features = Array.from(pl.features).map(String);
          return o;
        });
      return { productId: p.productId, name: p.name, category: p.category, description: p.description, image: p.image,
        url: p.url, plans: plans, orderable: plans.some(function (pl) { return !pl.isCustomPrice; }), sort: p.sort };
    })
    .sort(function (a, b) { return (b.orderable - a.orderable) || (a.sort - b.sort) || String(a.productId).localeCompare(String(b.productId)); })
    .map(function (p) { delete p.sort; return p; });
}

/** Public: customer requests a product plan. r = { cid, productId, plan, qty (accounts or seats), emails (account emails, up to qty), addons (keys of CONFIG.ADDONS), method, note } */
function requestProduct(r) {
  r = r || {};
  // The customer orders with their CID or the phone number they registered with.
  const who = clean_(r.phone || r.cid);
  if (!who) throw new Error('Enter your CID or phone number. New here? Create your account first to get your CID.');
  let c;
  try { c = findCustomerForLookup_(who, r.phone ? 'phone' : 'cid'); }
  catch (e) { throw new Error(String(e.message).replace(' Check it or message us on Messenger.', ' Check it, or create your account first.')); }
  const cid = c.cid;
  const p = productView_(findBy_(SHEETS.PRODUCTS, 'productId', String(r.productId || '')) || fail_('Product not found.'));
  const plan = pickPlan_(p, r.plan, r.months, { qty: r.qty, maxQty: CONFIG.STORE_MAX_SEATS });
  const addons = pickAddons_(p, r), pu = String(c.type) === 'Company' ? purchase_(r, { qty: plan.qty, needAddr: needsAddress_(p.name), saved: savedAddress_(c) }) : null;
  const emails = pu ? pu.emails : lineEmails_(r.emails, plan.qty);
  if (!plan) throw new Error('Select a plan.');
  // ChatGPT / Claude invoices need a billing address: ask for it with the first such order.
  if (pu) {   // a company without a saved address: the main address of its Team Plan becomes it
    if (pu.type === 'Team' && pu.row.billAddress && !savedAddress_(c)) { updateRow_(SHEETS.CUSTOMERS, cid, { address: pu.row.billAddress, city: pu.row.billCity, postalCode: pu.row.billPostal }); c = findBy_(SHEETS.CUSTOMERS, 'cid', cid); }
  } else if (needsAddress_(p.name) && (!c.address || c.address === cfg_().ADDRESS_NOT_NEEDED || String(c.address).length < 5)) {
    const a = clean_(r.address), city = clean_(r.city), pc = clean_(r.postalCode);
    if (a.length < 5) throw new Error('Billing address is required for ' + p.name + '.');
    if (!city) throw new Error('City is required.');
    if (!/^\d{4}$/.test(pc)) throw new Error('Postal code must be 4 digits (e.g. 4100).');
    updateRow_(SHEETS.CUSTOMERS, cid, { address: a, city: city, postalCode: pc });
    c = findBy_(SHEETS.CUSTOMERS, 'cid', cid);
  }
  const promo = orderPromo_(c, r, p, plan.price);               // throws when the code, coupon or reward can't be used, so nobody is charged full price by surprise
  const method = methodByName_(r.method);
  const cache = CacheService.getScriptCache();
  const rl = 'REQ_' + cid, n = Number(cache.get(rl) || 0);
  if (n >= 5) throw new Error('Too many requests. Please wait a few minutes or message us on Messenger.');
  cache.put(rl, String(n + 1), 600);
  const res = createRequest_(c, p, plan, method ? method.name : '', r.note, { promo: promo, addons: addons, emails: emails, purchase: pu });
  if (emails.length) withLock_(function () { linkAccounts_(findBy_(SHEETS.CUSTOMERS, 'cid', cid), pu ? pu.accounts : asAccounts_(emails)); });
  // Customers get the request id and what they asked for. Never the profit (or anything derived from cost).
  return { requestId: res.requestId, orderId: res.orderId, product: res.product, plan: res.plan, qty: plan.qty, emails: emails.length, price: res.price, months: res.months, cid: cid,
    promoType: res.promoType, promoCode: res.promoCode, promoPct: res.promoPct, discount: res.discount, addons: res.addons, fee: res.fee, total: res.total };
}
/** The extras a customer switched on: { key: price }. The prices always come from CONFIG.ADDONS, never from the browser. */
function pickAddons_(p, r) {
  const asked = Array.from(r.addons || []).map(String), out = {};
  if (r.readyEmail === true) asked.push('readyEmail');   // pages opened before 4.04
  asked.forEach(function (k) {
    const x = CONFIG.ADDONS.filter(function (a) { return a.key === k; })[0] || fail_('This option is not available. Refresh the page and try again.');
    if (x.products.indexOf(String(p.name).trim()) < 0) throw new Error(x.name + ' is not available for ' + p.name + '.');
    out[k] = num_(x.price);
  });
  return out;
}
/** The extras a saved request was charged for: [{ key, name, price }] */
function addonsOf_(r) { return CONFIG.ADDONS.filter(function (x) { return num_(r[x.key]) > 0; }).map(function (x) { return { key: x.key, name: x.name, price: num_(r[x.key]) }; }); }

/* ============================ REFERRAL PROGRAM ============================
 * Every customer has one permanent Refer ID (REFN89, see newReferId_). It is the only referral code. These are short and easy to guess,
 * so tries are limited per visitor (app.js, triesCode) and a friend can use a code only once.
 *   Friend: types the code at the store checkout and gets REFERRAL_PCT % off. Once per customer, on their first online order.
 *   Owner:  when that order is paid (livePaid_, the same rule as Purchase history) gets one reward: REFERRAL_PCT % off one online order.
 * Only requestProduct (the store checkout) gives these. Orders typed in by an admin, company portal orders and renewals never do.
 *
 * Nothing is counted or stored as "used". Orders carry promoType, promoCode, promoCid, promoPct and promoDiscount and everything is worked out from them, so removing,
 * cancelling or un-paying an order gives back or takes back the code and the reward by itself:
 *   promoType 'code'   → promoCid = the code's owner
 *   promoType 'reward' → promoCid = the friend whose order earned the reward being spent (one reward per friend, ever)
 * promoCid is for the admin only and must never be sent to the store page.
 */
/** New Refer ID: REF + first letter of the name + last 2 digits of the phone ("Nabila Noor", 01712345689 → REFN89).
 *  Taken already → the next number goes on the end: REFN892, REFN893 … (the lock in withStore makes this safe for two sign-ups at once).
 *  Name with no Latin letter (e.g. Bangla) → X. No phone → two random digits, never digits of the CID. Saved once and never changed. */
function newReferId_(c, customers) {
  const letter = (String(c.name || '').match(/[A-Za-z]/) || ['X'])[0].toUpperCase();
  const digits = String(c.whatsapp || '').replace(/\D/g, '');
  const base = 'REF' + letter + (digits.length >= 2 ? digits.slice(-2) : ('0' + Math.floor(Math.random() * 100)).slice(-2));
  const taken = {};
  customers.forEach(function (x) { if (x.referId) taken[x.referId] = 1; });
  readRows_(SHEETS.COUPONS).forEach(function (x) { taken[promoKey_(x.code)] = 1; });   // one checkout box takes both, so they never match
  let id = base;
  for (let n = 2; taken[id]; n++) id = base + n;
  return id;
}
/** Customers from before the program get their Refer ID, oldest first (runs on dashboard load + daily job; My Orders does it for one customer) */
function assignMissingReferIds_() {
  if (readRows_(SHEETS.CUSTOMERS).every(function (c) { return !!c.referId; })) return 0;
  return withLock_(function () {
    const rows = readRows_(SHEETS.CUSTOMERS);
    let n = 0;
    rows.slice().reverse().forEach(function (c) {      // the table is newest first
      if (c.referId) return;
      c.referId = newReferId_(c, rows);
      updateRow_(SHEETS.CUSTOMERS, c.cid, { referId: c.referId }); n++;
    });
    return n;
  });
}
/** How codes are compared: "refn89", "REF N89", "REF-N89" → "REFN89"; "orbix 8x4k", "ORBIX-8X4K" → "ORBIX8X4K" */
function promoKey_(v) { return String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 40); }

/** Discount on a price, rounded half up to the paisa. Counted in whole paisa so 99.10 → 4.96 (the store page and admin do the same sum). */
function pctCut_(price, pct) { return Math.round(Math.round(num_(price) * 100) * num_(pct) / 100) / 100; }
/** The order's promo discount for a price: its % of the price, or its fixed amount (never more than the price). 0 without a promo. */
function promoOff_(o, price) { return !o || !o.promoType ? 0 : num_(o.promoPct) ? pctCut_(price, o.promoPct) : Math.min(num_(price), num_(o.promoDiscount)); }
/** Promo part of an invoice's discount (smaller when an admin lowered the discount afterwards) */
function promoCut_(inv) { return inv.promoType ? Math.min(num_(inv.promoDiscount), num_(inv.discount)) : 0; }
function promoLabel_(o) { return ({ reward: 'Referral reward', coupon: 'Coupon discount' }[o.promoType] || 'Referral discount') + (num_(o.promoPct) ? ' (' + num_(o.promoPct) + '%)' : '') + (o.promoCode ? ' · ' + o.promoCode : ''); }
/** The part of an order's price a discount works on: everything but the extras */
function promoBase_(r) { return round2_(num_(r.price) - sum_(addonsOf_(r), 'price')); }
/** The same for invoice lines */
function planSum_(items) { return sum_((items || []).filter(function (x) { return !x.addon; }), 'price'); }
/** What an invoice line sold for after its share of the promo discount (per-product sales and profit) */
function promoNet_(inv, it) {
  const cut = it.addon ? 0 : promoCut_(inv), price = num_(it.price), base = cut ? planSum_(inv.items) : 0;
  return base ? price - cut * price / base : price;
}

/** Every order that used a code, a reward or a coupon and still stands: [{ cid, promoType, promoCid, couponId, paid }].
 *  Left out: removed orders, cancelled ones, and Done orders whose invoice was deleted. If only the order row was removed, its invoice counts. */
function promoOrders_() {
  const bills = {}, seen = {}, out = [];
  const billRows = readRows_(SHEETS.BILLS);
  billRows.forEach(function (b) { bills[b.invoiceId] = b; });
  readRows_(SHEETS.REQUESTS).forEach(function (r) {
    if (!r.promoType) return;
    seen[r.orderId] = 1;
    if (!orderStands_(r, bills)) return;
    out.push({ cid: r.cid, promoType: r.promoType, promoCid: r.promoCid, couponId: r.couponId, paid: livePaid_(r, bills) });
  });
  billRows.forEach(function (b) {
    if (b.promoType && !seen[b.orderId]) out.push({ cid: b.cid, promoType: b.promoType, promoCid: b.promoCid, couponId: b.couponId, paid: b.status === 'Paid' });
  });
  return out;
}
function orderStands_(r, billsById) {
  return r.status !== 'Cancelled' && !(reqStatus_(r.status) === 'Done' && r.invoiceId && !billsById[r.invoiceId]);
}
/** { successful, pending, rewards: [friend CIDs whose reward is still unspent] } for the owner of a code */
function referralState_(cid) {
  const earned = {}, waiting = {}, spent = {};
  promoOrders_().forEach(function (o) {
    if (o.promoType === 'code' && o.promoCid === cid) (o.paid ? earned : waiting)[o.cid] = 1;
    if (o.promoType === 'reward' && o.cid === cid) spent[o.promoCid] = 1;
  });
  return { successful: Object.keys(earned).length, pending: Object.keys(waiting).filter(function (f) { return !earned[f]; }).length,
    rewards: Object.keys(earned).filter(function (f) { return !spent[f]; }) };
}
/** May this customer still use a friend's code? Only before their first online order (cancelled and removed orders don't count). */
function referralUnused_(cid) {
  const bills = {};
  readRows_(SHEETS.BILLS).forEach(function (b) { bills[b.invoiceId] = b; });
  return !promoOrders_().some(function (o) { return o.cid === cid && o.promoType === 'code'; }) &&
    !readRows_(SHEETS.REQUESTS).some(function (r) {
      if (r.cid !== cid || r.accountType || !orderStands_(r, bills)) return false;
      return r.channel ? r.channel === 'Website' : !/Created by |Manual order/.test(r.note || '');   // rows from before Order source was saved
    });
}
/** The "Refer & Earn" card on My Orders. Counts only: never who the friends are. */
function referralView_(c) {
  let code = c.referId;
  if (!code) {
    code = newReferId_(c, readRows_(SHEETS.CUSTOMERS));
    updateRow_(SHEETS.CUSTOMERS, c.cid, { referId: code });
  }
  const st = referralState_(c.cid);
  return { code: code, successful: st.successful, pending: st.pending, rewards: st.rewards.length, canUseCode: referralUnused_(c.cid) };
}

/** Checks a code for this buyer and returns its owner. Errors never name the owner. */
function referralOwner_(buyer, input) {
  const code = promoKey_(input);
  const rows = readRows_(SHEETS.CUSTOMERS);
  const owner = code && rows.filter(function (c) { return c.referId === code; })[0];
  if (!owner || isDemoRow_(owner) !== isDemoRow_(buyer)) throw new Error("This code isn't valid. Check it and try again.");
  const emails = function (c) { return (String(c.email || '') + ',' + String(c.emails || '')).toLowerCase().split(/[\s,;]+/).filter(String); };
  const mine = emails(buyer), phone = normalizePhone_(buyer.whatsapp);
  if (owner.cid === buyer.cid || (phone && normalizePhone_(owner.whatsapp) === phone) ||
    emails(owner).some(function (e) { return mine.indexOf(e) >= 0; })) throw new Error("You can't use your own Refer ID.");
  if (!referralUnused_(buyer.cid)) throw new Error('A Refer ID works on your first website order only.');
  return { promoType: 'code', promoCode: code, promoCid: owner.cid, promoPct: CONFIG.REFERRAL_PCT };
}
/** The one discount on a store order, or null. r = { promoCode, useReward } from the checkout: promoCode is a coupon or a friend's Refer ID. */
function orderPromo_(c, r, p, price) {
  const code = clean_(r.promoCode || r.referralCode);   // referralCode: pages opened before 3.80
  if (code && r.useReward) throw new Error('Only one discount can be used per order: a coupon, a Refer ID or your referral reward.');
  if (code) { const cp = couponByCode_(code); return cp ? couponPromo_(cp, c, p, price) : referralOwner_(c, code); }
  if (!r.useReward) return null;
  const friend = referralState_(c.cid).rewards[0];
  if (!friend) throw new Error('Your ' + CONFIG.REFERRAL_PCT + '% referral reward is no longer available.');
  return { promoType: 'reward', promoCode: c.referId || '', promoCid: friend, promoPct: CONFIG.REFERRAL_PCT };
}
/** Store checkout, Apply button. q = { cid | phone, code, productId, plan, months, qty }. Says what the code gives or why it can't be used;
 *  tries are limited per visitor in app.js. The order itself is checked again when it is placed. */
function checkPromoCode(q) {
  q = q || {};
  const who = clean_(q.phone || q.cid);
  if (!who) throw new Error('Enter your CID or phone number first.');
  if (!promoKey_(q.code)) throw new Error('Enter a coupon or Refer ID.');
  const c = findCustomerForLookup_(who, q.phone ? 'phone' : 'cid');
  const p = productView_(findBy_(SHEETS.PRODUCTS, 'productId', String(q.productId || '')) || fail_('Product not found.'));
  const plan = pickPlan_(p, q.plan, q.months, { qty: q.qty, maxQty: CONFIG.STORE_MAX_SEATS }) || fail_('Select a plan.');
  const promo = orderPromo_(c, { promoCode: q.code }, p, plan.price);
  return { type: promo.promoType, code: promo.promoCode, pct: promo.promoPct || 0, amount: num_(promo.promoDiscount), minOrder: promo.minOrder || 0 };
}

/* ================================ COUPONS ================================
 * Discount codes made in the admin (Coupons tab), for everyone or for picked customers. Used only at the store checkout, never together
 * with a Refer ID or a referral reward. An order keeps its own copy of the code and discount plus the couponId, so editing or deleting
 * a coupon never changes old orders. Uses are counted from the orders that still stand (promoOrders_): a cancelled or removed order
 * gives its use back. Two orders at once can't share the last use, because withStore runs one call at a time.
 */
function jsonList_(v) { try { const a = JSON.parse(v || '[]'); return Array.isArray(a) ? a.map(String) : []; } catch (e) { return []; } }
function couponByCode_(code) {
  const key = promoKey_(code);
  return (key && readRows_(SHEETS.COUPONS).filter(function (x) { return promoKey_(x.code) === key; })[0]) || null;
}
/** Active, Paused or Expired. A coupon still works on its expiry date. */
function couponStatus_(cp) {
  if (cp.expiryDate && String(cp.expiryDate).slice(0, 10) < todayStr_()) return 'Expired';
  return cp.status === 'Paused' ? 'Paused' : 'Active';
}
/** Checks a coupon for this buyer, product and price, and returns the order's discount */
function couponPromo_(cp, c, p, price) {
  const cids = jsonList_(cp.cidsJson), products = jsonList_(cp.productIdsJson), st = couponStatus_(cp);
  if (cids.length && cids.indexOf(c.cid) < 0) throw new Error('This coupon is not valid for your account');
  if (st === 'Expired') throw new Error('This coupon has expired.');
  if (st === 'Paused') throw new Error('This coupon is not active right now.');
  if (products.length && products.indexOf(p.productId) < 0) throw new Error('This coupon does not work for ' + p.name + '.');
  if (num_(price) < num_(cp.minOrder)) throw new Error('This coupon needs an order of at least ' + money_(cp.minOrder) + '.');
  const uses = promoOrders_().filter(function (o) { return o.couponId === cp.couponId; });
  if (num_(cp.maxUses) && uses.length >= num_(cp.maxUses)) throw new Error('This coupon has already been fully used.');
  const mine = uses.filter(function (o) { return o.cid === c.cid; }).length;
  if (num_(cp.perCustomer) && mine >= num_(cp.perCustomer)) throw new Error('You have already used this coupon.');
  const pct = cp.discountType === 'percent';
  return { promoType: 'coupon', promoCode: cp.code, promoCid: '', couponId: cp.couponId, promoPct: pct ? num_(cp.discountValue) : '',
    promoDiscount: pct ? '' : num_(cp.discountValue), minOrder: num_(cp.minOrder) };
}
/** My Orders strip: this customer's own coupons that can still be used. Store-wide coupons are not listed here. */
function customerCoupons_(cid) {
  const mine = readRows_(SHEETS.COUPONS).filter(function (cp) { return couponStatus_(cp) === 'Active' && jsonList_(cp.cidsJson).indexOf(cid) >= 0; });
  if (!mine.length) return [];
  const orders = promoOrders_(), names = {};
  readRows_(SHEETS.PRODUCTS).forEach(function (p) { names[p.productId] = p.name; });
  return mine.filter(function (cp) {
    const uses = orders.filter(function (o) { return o.couponId === cp.couponId; });
    return !(num_(cp.maxUses) && uses.length >= num_(cp.maxUses)) &&
      !(num_(cp.perCustomer) && uses.filter(function (o) { return o.cid === cid; }).length >= num_(cp.perCustomer));
  }).map(function (cp) {
    return { code: cp.code, type: cp.discountType, value: num_(cp.discountValue), minOrder: num_(cp.minOrder), expiryDate: String(cp.expiryDate || '').slice(0, 10),
      products: jsonList_(cp.productIdsJson).map(function (id) { return names[id]; }).filter(Boolean) };
  });
}
/** Admin Coupons tab, newest first */
function couponsView_() {
  const used = {};
  promoOrders_().forEach(function (o) { if (o.couponId) used[o.couponId] = (used[o.couponId] || 0) + 1; });
  return readRows_(SHEETS.COUPONS).map(function (cp) {
    return { couponId: cp.couponId, code: cp.code, discountType: cp.discountType, discountValue: num_(cp.discountValue), cids: jsonList_(cp.cidsJson),
      productIds: jsonList_(cp.productIdsJson), maxUses: num_(cp.maxUses), perCustomer: num_(cp.perCustomer), minOrder: num_(cp.minOrder),
      expiryDate: String(cp.expiryDate || '').slice(0, 10), status: couponStatus_(cp), used: used[cp.couponId] || 0, createdAt: cp.createdAt, createdBy: cp.createdBy };
  }).sort(byDesc_('couponId'));
}
/** Create (no couponId) or edit a coupon. f = { couponId, code, discountType, discountValue, cids, productIds, maxUses, perCustomer, minOrder, expiryDate, everyone: true = all customers } */
function adminSaveCoupon(token, f) {
  const admin = requireAdmin_(token);
  f = f || {};
  const code = String(f.code || '').toUpperCase().replace(/\s+/g, '');
  if (!/^[A-Z0-9][A-Z0-9-]{1,22}[A-Z0-9]$/.test(code)) throw new Error('Coupon code: 3 to 24 letters, numbers or dashes, with no spaces.');
  const type = f.discountType === 'fixed' ? 'fixed' : 'percent', value = round2_(num_(f.discountValue));
  if (!(value > 0)) throw new Error('Enter the discount.');
  if (type === 'percent' && value > 100) throw new Error('A percentage discount can be 100% at most.');
  const list = function (v) { const seen = {}; return Array.from(v || []).map(String).filter(function (x) { return x && !seen[x] && (seen[x] = 1); }); };
  const cids = f.everyone ? [] : list(f.cids), productIds = list(f.productIds);
  if (!f.everyone && !cids.length) throw new Error('Pick at least one customer, or choose All Customers.');
  const limit = function (v, label) {
    if (v === '' || v === null || v === undefined) return '';
    const n = Number(v);
    if (!(n >= 1) || n !== Math.floor(n)) throw new Error(label + ' must be a whole number, or empty for no limit.');
    return n;
  };
  const row = { code: code, discountType: type, discountValue: value, cidsJson: JSON.stringify(cids), productIdsJson: JSON.stringify(productIds),
    maxUses: limit(f.maxUses, 'Max total uses'), perCustomer: limit(f.perCustomer, 'Uses per customer'), minOrder: num_(f.minOrder) > 0 ? round2_(num_(f.minOrder)) : '' };
  return withLock_(function () {
    const rows = readRows_(SHEETS.COUPONS), key = promoKey_(code), id = String(f.couponId || '');
    const cur = id ? rows.filter(function (x) { return x.couponId === id; })[0] || fail_('Coupon not found. Refresh and try again.') : null;
    if (rows.some(function (x) { return x.couponId !== id && promoKey_(x.code) === key; })) throw new Error('A coupon with the code ' + code + ' already exists.');
    const customers = readRows_(SHEETS.CUSTOMERS), known = {};
    if (customers.some(function (c) { return c.referId === key; })) throw new Error(code + " is a customer's Refer ID. Choose another code.");
    customers.forEach(function (c) { known[c.cid] = 1; });
    const before = cur ? jsonList_(cur.cidsJson) : [];
    cids.forEach(function (cid) { if (!known[cid] && before.indexOf(cid) < 0) throw new Error('Customer ' + cid + ' was not found.'); });
    const exp = String(f.expiryDate || '').slice(0, 10);
    if (exp && exp < todayStr_() && !(cur && String(cur.expiryDate || '').slice(0, 10) === exp)) throw new Error('The expiry date must be today or later.');
    row.expiryDate = exp ? parseDate_(exp) || fail_('Pick a valid expiry date.') : '';
    if (cur) {
      updateRow_(SHEETS.COUPONS, id, row);
      log_(admin, 'UPDATE_COUPON', id + ' ' + code);
      return { couponId: id };
    }
    // Old orders keep the ID of a deleted coupon, so count those too: an ID is never given out twice
    const newId = nextId_(rows.concat(readRows_(SHEETS.REQUESTS), readRows_(SHEETS.BILLS)).filter(function (x) { return x.couponId; }), 'couponId', 'CPN-', 4);
    appendRow_(SHEETS.COUPONS, Object.assign({ couponId: newId, status: 'Active', createdAt: new Date(), createdBy: admin }, row));
    log_(admin, 'ADD_COUPON', newId + ' ' + code);
    return { couponId: newId };
  });
}
function adminSetCouponStatus(token, id, status) {
  const admin = requireAdmin_(token);
  const cp = findBy_(SHEETS.COUPONS, 'couponId', String(id || '')) || fail_('Coupon not found. Refresh and try again.');
  if (couponStatus_(cp) === 'Expired') throw new Error('This coupon has expired. Edit it and pick a later expiry date.');
  const st = status === 'Paused' ? 'Paused' : 'Active';
  updateRow_(SHEETS.COUPONS, cp.couponId, { status: st });
  log_(admin, 'UPDATE_COUPON', cp.couponId + ' ' + cp.code + ' → ' + st);
  return { status: st };
}
function adminDeleteCoupon(token, id) {
  const admin = requireAdmin_(token);
  id = String(id || '');
  const cp = findBy_(SHEETS.COUPONS, 'couponId', id) || fail_('Coupon not found. Refresh and try again.');
  withLock_(function () { deleteWhere_(SHEETS.COUPONS, function (r) { return r[0] === id; }); });
  log_(admin, 'DELETE_COUPON', id + ' ' + cp.code);
  return true;
}

/* ======================= COMPANY / VENDOR (WHOLESALE) =======================
 * Store sign-up page, "Company / Vendor" tab: a wholesale account request. It goes to Order Updates tagged
 * Vendor / Wholesale with invoiceRequired = false: no invoice (no INV-) is created or emailed for it, ever.
 * f = { accountEmail, address, city, postalCode, method: 'Bank' | 'MFS', paymentStatus: 'Paid' | 'Unpaid' }
 */
const VENDOR_TAG_ = 'Vendor / Wholesale';
function isVendorRequest_(r) { return !!r && ['Vendor', 'Company'].indexOf(String(r.accountType || '')) >= 0; }   // never invoiced
function submitVendorRequest(f) {
  f = f || {};
  const email = clean_(f.accountEmail).toLowerCase();
  if (!EMAIL_RX_.test(email)) throw new Error('Enter a valid account email.');
  const address = clean_(f.address), city = clean_(f.city), pc = clean_(f.postalCode);
  if (address.length < 5) throw new Error('Enter the address (street / address line).');
  if (city.length < 2) throw new Error('Enter the city.');
  if (!/^\d{4}$/.test(pc)) throw new Error('Postal code must be 4 digits (e.g. 4100).');
  const method = ['Bank', 'MFS'].indexOf(String(f.method)) >= 0 ? String(f.method) : fail_('Choose a payment method: Bank or MFS.');
  const pay = ['Paid', 'Unpaid'].indexOf(String(f.paymentStatus)) >= 0 ? String(f.paymentStatus) : fail_('Choose the payment status: Paid or Unpaid.');
  const cache = CacheService.getScriptCache();
  const rl = 'VEN_' + email, n = Number(cache.get(rl) || 0);
  if (n >= 3) throw new Error('Too many requests. Please wait a few minutes or message us on WhatsApp.');
  cache.put(rl, String(n + 1), 600);
  const res = withLock_(function () {
    ensureHeaders_(SHEETS.REQUESTS);
    const id = nextId_(readRows_(SHEETS.REQUESTS), 'requestId', 'REQ-', 5);
    const orderId = nextOrderId_();
    appendRow_(SHEETS.REQUESTS, { requestId: id, orderId: orderId, date: new Date(), cid: '', name: VENDOR_TAG_, whatsapp: '',
      productId: '', product: VENDOR_TAG_, plan: 'Account request', months: '', price: 0, cost: 0,
      method: method, note: '', status: 'Processing', invoiceId: '', handledBy: '', fee: 0, feeCost: 0, total: 0, profit: 0,
      accountType: 'Vendor', accountEmail: email, billAddress: address, billCity: city, billPostal: pc, paymentStatus: pay, invoiceRequired: 'false', channel: 'Website' });
    return { requestId: id, orderId: orderId };
  });
  log_('vendor', 'VENDOR_REQUEST', res.orderId + ' · ' + VENDOR_TAG_ + ' · ' + email + ' · ' + method + ' · ' + pay + ' · No invoice');
  vendorEmail_(res, { email: email, address: address, city: city, postalCode: pc, method: method, paymentStatus: pay });
  return { requestId: res.requestId, orderId: res.orderId, accountEmail: email, invoiceRequired: false };
}
/** Tell the admin (not an invoice: the vendor gets no email) */
function vendorEmail_(res, v) {
  try {
    const to = notifyEmail_();
    if (!to) throw new Error('No admin email is set. Add one in Settings → Contact.');
    if (MailApp.getRemainingDailyQuota() < 1) throw new Error('Daily email limit reached.');
    MailApp.sendEmail({ to: to, name: CONFIG.BRAND + ' Bot', subject: '🏢 Company request ' + res.orderId + ': ' + v.email,
      htmlBody: wrapEmail_('<h3 style="margin-top:0">New company account request (no invoice)</h3>' + table_([['Order ID', res.orderId], ['Account email', v.email]].concat(v.jobRole ? [['Ordered by (job role)', v.jobRole]] : [], v.type ? [['Purchase type', v.type]] : [], [
        ['Address', v.address], ['City', v.city], ['Postal code', v.postalCode], ['Payment method', v.method], ['Payment status', v.paymentStatus],
        ['Invoice', 'No invoice (vendor / wholesale)']]))) });
  } catch (e) { log_('system', 'EMAIL_FAIL', 'Vendor email for ' + res.requestId + ' not sent: ' + e.message); }
}

/* ======================= COMPANY PORTAL (CLAUDE ONLY) =======================
 * Store sign-up page, "Company" tab: an existing Company customer (type Company) asks for one more Claude account.
 * Looked up by its CID or the representative's phone. The request goes to Order Updates as Company · Claude
 * (product Claude, invoiceRequired false: no invoice is made or emailed) and the email is added to the company's
 * account cards with the next Sub-CID, so it shows in Customers too.
 */
/** Any email of the company finds it: the contact email or one of its accounts. Same view and same login rule as a CID or phone search.
 *  An email of a personal account gets the plain "not found", so this search says nothing about it. */
function companyByEmail_(email) {
  if (!EMAIL_RX_.test(email)) throw new Error('Enter a valid email address.');
  const hits = readRows_(SHEETS.CUSTOMERS).filter(function (c) {
    return String(c.type) === 'Company' && (String(c.email || '') + ',' + String(c.emails || '') + ',' + companyAccounts_(c).map(function (a) { return a.email; }).join(',')).toLowerCase().split(/[\s,;]+/).indexOf(email) >= 0;
  });
  if (!hits.length) throw new Error('No company found with that email. Check it or ask us on WhatsApp.');
  const mine = hits.filter(sessionOpens_), main = hits.filter(function (c) { return String(c.email || '').trim().toLowerCase() === email; });
  const c = mine[0] || (hits.length === 1 ? hits[0] : main.length === 1 ? main[0] : null);
  if (!c) throw new Error('That email is used by more than one company. Enter your company CID or phone number.');
  return guardCustomer_(c);
}
function findCompany_(input) {
  const raw = clean_(input);
  if (!raw || /^CID-?$/i.test(raw)) throw new Error('Enter your company CID, phone number or email.');
  if (raw.indexOf('@') >= 0) return companyByEmail_(raw.toLowerCase());
  const isPhone = !/^cid/i.test(raw) && raw.replace(/\D/g, '').length >= 10;
  let c;
  try { c = findCustomerForLookup_(raw, isPhone ? 'phone' : 'cid'); }
  catch (e) { if (e.message === NEEDS_CODE_) throw e; throw new Error('No company found with that ' + (isPhone ? 'phone number' : 'CID') + '. Check it or ask us on WhatsApp.'); }
  if (String(c.type) !== 'Company') throw new Error(c.cid + ' is a personal account, not a company. Use New User, or ask us on WhatsApp.');
  return c;
}
function companyAccounts_(c) { let a = []; try { a = JSON.parse(c.accountsJson || '[]'); } catch (e) {} return Array.isArray(a) ? a.filter(function (x) { return x && x.email; }) : []; }
/** Previous Claude emails of a company: portal requests (with payment status), then account cards on file */
function companyHistory_(c) {
  const paid = {}; readRows_(SHEETS.BILLS).forEach(function (b) { if (b.cid === c.cid) paid[b.invoiceId] = b.status; });   // orders from the store checkout or New Order: their invoice says if they are paid
  const reqs = readRows_(SHEETS.REQUESTS).filter(function (r) { return r.cid === c.cid && r.accountEmail && String(r.accountType) !== 'Vendor'; })
    .sort(byDesc_('requestId')).reduce(function (out, r) {
      String(r.accountEmail || '').split(/[\s,;]+/).filter(String).forEach(function (e) { out.push(Object.assign({}, r, { email: e })); });
      return out;
    }, []).map(function (r) {
      const pl = r.plan && !/^(account request|company account)$/i.test(r.plan) ? r.plan : '';
      return { email: r.email, product: r.product || 'Claude', plan: pl, label: pl && pl.toLowerCase().indexOf(String(r.product || 'Claude').toLowerCase()) === 0 ? pl : (r.product || 'Claude') + (pl ? ' · ' + pl : ''), date: String(r.date).slice(0, 10), method: r.method, paymentStatus: (r.paymentStatus || paid[r.invoiceId]) === 'Paid' ? 'Paid' : 'Unpaid', orderId: r.orderId || '' };
    });
  const seen = {}; reqs.forEach(function (x) { seen[String(x.email).toLowerCase()] = 1; });
  companyAccounts_(c).forEach(function (a) {
    const e = String(a.email).toLowerCase(); if (seen[e]) return; seen[e] = 1;
    reqs.push({ email: e, date: '', method: '', paymentStatus: '', subCid: a.subCid || '' });
  });
  return reqs;
}
/** The company's billing address on file, or null. The Company page is public, so it only hears that there is one. */
function savedAddress_(c) {
  const none = cfg_().ADDRESS_NOT_NEEDED, a = clean_(c.address), city = clean_(c.city), pc = clean_(c.postalCode);
  return a.length >= 5 && a !== none && city.length >= 2 && city !== none && /^\d{4}$/.test(pc) ? { address: a, city: city, postalCode: pc } : null;
}
function companyView_(c) {
  const d = normalizePhone_(c.whatsapp), asked = priceAsks_(c).map(function (x) { return x.id; });
  return { cid: c.cid, name: c.name, phone: /^880\d{10}$/.test(d) ? '0' + d.slice(3) : '', savedAddress: !!savedAddress_(c), history: companyHistory_(c),
    billing: sessionOpens_(c) ? savedAddress_(c) : null,   // the address itself only for someone logged in to this company
    products: companyProducts_(c).map(function (p) {   // costs stay server-side
      return { key: p.key, name: p.name, category: p.category || '', image: p.image || '', address: p.address,
        plans: p.plans.map(function (pl) {
          const o = { key: pl.key, name: pl.name, type: pl.type || '', months: pl.months || 1, price: pl.ask ? 0 : pl.price, perSeat: pl.perSeat, minSeats: pl.minSeats };
          if (pl.ask) { o.ask = true; if (pl.id) o.canAsk = true; if (asked.indexOf(pl.id) >= 0) o.asked = true; }
          if (pl.companyPrice) o.companyPrice = true;
          if (pl.features && pl.features.length) o.features = Array.from(pl.features).map(String);
          return o;
        }) };
    }) };
}
/* ---------- Prices on request ----------
 * A plan without a price: the company asks once, the admin sets the price, and it is saved with the company's own prices (coPricesJson). It stays
 * the same until an admin changes it, and orders keep the price they were placed at. findCompany_ opens an account with a password only for
 * someone logged in to it, so its prices are as safe as its other details. */
function priceAsks_(c) { try { const a = JSON.parse((c && c.priceAsksJson) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
/** Without the ones that have a price by now */
function openAsks_(asks, own) { return asks.filter(function (x) { return !(own[x.id] && num_(own[x.id].sell) > 0); }); }
/** Public: f = { company, product, plan, qty, jobRole } → { asked: true }. One open request per plan; asking again updates the quantity. */
function requestCompanyPrice(f) {
  f = f || {};
  const c0 = findCompany_(f.company), role = jobRole_(f.jobRole) || fail_('Choose your job role first.');
  const prod = companyProducts_(c0).filter(function (x) { return x.key === String(f.product || ''); })[0] || fail_('Choose a product.');
  const plan = prod.plans.filter(function (pl) { return pl.key === String(f.plan || ''); })[0] || fail_('Choose a plan for ' + prod.name + '.');
  if (!plan.ask) throw new Error('This plan has a price now. Reload the page to order it.');
  if (!plan.id) throw new Error('Ask us on WhatsApp for this one.');
  const n = Math.round(num_(f.qty)) || 1;
  if (n < 1 || n > CONFIG.STORE_MAX_SEATS) throw new Error('Quantity must be 1 to ' + CONFIG.STORE_MAX_SEATS + '.');
  const label = plan.label.toLowerCase().indexOf(prod.name.toLowerCase()) === 0 ? plan.label : prod.name + ' · ' + plan.label;
  const again = withLock_(function () {
    ensureHeaders_(SHEETS.CUSTOMERS);
    const c = findBy_(SHEETS.CUSTOMERS, 'cid', c0.cid), all = priceAsks_(c), old = all.filter(function (x) { return x.id === plan.id; })[0];
    const ask = { id: plan.id, product: prod.name, plan: plan.name, label: label, qty: n, role: role, at: old ? old.at : new Date().toISOString() };
    updateRow_(SHEETS.CUSTOMERS, c.cid, { priceAsksJson: JSON.stringify(all.filter(function (x) { return x !== old; }).concat([ask])) });
    return !!old;
  });
  if (!again) {
    log_(c0.cid, 'PRICE_REQUEST', label + ' × ' + n + ' · ' + c0.name + ' (' + c0.cid + ') · ' + role);
    try {
      const to = notifyEmail_();
      if (to) MailApp.sendEmail({ to: to, name: CONFIG.BRAND + ' Bot', subject: '🏢 Price request: ' + label + ' × ' + n,
        htmlBody: wrapEmail_('<h3 style="margin-top:0">A company asks for a price</h3>' + table_([['Company', c0.name + ' (' + c0.cid + ')'], ['Plan', label], ['Quantity', n], ['Asked by (job role)', role]]) + '<p>Set the price in Admin → Order Updates.</p>') });
    } catch (e) { log_('system', 'EMAIL_FAIL', 'Price request email not sent: ' + e.message); }
  }
  return { asked: true };
}
/** Admin: answer a price request. x = { id, sell, cost } saves the company's price for that plan; { id, dismiss: true } only removes the request. */
function adminAnswerPrice(token, cid, x) {
  const admin = requireAdmin_(token); x = x || {};
  return withLock_(function () {
    ensureHeaders_(SHEETS.CUSTOMERS);
    const c = findBy_(SHEETS.CUSTOMERS, 'cid', normCid_(cid)) || fail_('Company not found.');
    if (String(c.type) !== 'Company') throw new Error('Only companies have their own prices.');
    const id = String(x.id || ''), asks = priceAsks_(c), ask = asks.filter(function (y) { return y.id === id; })[0] || fail_('This request is already answered.');
    const upd = { priceAsksJson: JSON.stringify(asks.filter(function (y) { return y !== ask; })) };
    if (!x.dismiss) {
      const sell = round2_(num_(x.sell)), cost = x.cost === '' || x.cost == null ? '' : round2_(num_(x.cost)), own = companyOwn_(c);
      if (!(sell > 0)) throw new Error('Enter the selling price.');
      if (cost !== '' && cost < 0) throw new Error('Cost price cannot be negative.');
      own[id] = Object.assign({}, own[id], { sell: sell, cost: cost, product: ask.product, plan: ask.plan });
      upd.coPricesJson = JSON.stringify(own);
    }
    updateRow_(SHEETS.CUSTOMERS, c.cid, upd);
    log_(admin, x.dismiss ? 'PRICE_DISMISS' : 'PRICE_SET', c.cid + ' · ' + ask.label);   // no amounts here
    return { cid: c.cid, label: ask.label };
  });
}
/** Public: look a company up by CID or phone (Company tab on /signup) */
function lookupCompany(input) {
  const cache = CacheService.getScriptCache();
  const k = 'COLU_' + clean_(input).toLowerCase().replace(/\W/g, '').slice(0, 40), n = Number(cache.get(k) || 0);
  if (n >= 20) throw new Error('Too many tries. Please wait a few minutes.');
  cache.put(k, String(n + 1), 600);
  return companyView_(findCompany_(input));
}
/** Public: f = { company (CID or phone), jobRole, accountEmail, address, city, postalCode, method 'Bank'|'MFS', paymentStatus 'Paid'|'Unpaid' } */
function submitCompanyRequest(f) {
  f = f || {};
  const c0 = findCompany_(f.company);
  // Several people can order for one company, so the role is kept on the order. lookupCompany never sends it back.
  const role = jobRole_(f.jobRole) || fail_("Choose your job role first. If you don't see that step, reload the page.");
  // One order can carry several account emails; each is one account (or one seat on a per-seat plan).
  const emails = [], addrOf = {};
  const given = Array.isArray(f.accounts) ? f.accounts : (Array.isArray(f.emails) ? f.emails : String(f.emails || f.accountEmail || '').split(/[\s,;]+/))
    .map(function (e) { return { email: e, address: f.address, city: f.city, postalCode: f.postalCode }; });
  given.forEach(function (a) {
    a = a || {}; let e = clean_(a.email).toLowerCase(); if (!e) return;
    addrOf[e] = { address: clean_(a.address), city: clean_(a.city), postalCode: clean_(a.postalCode) };
    if (!EMAIL_RX_.test(e)) throw new Error(e + ' is not a valid email.');
    if (emails.indexOf(e) >= 0) throw new Error(e + ' is entered twice.');
    emails.push(e);
  });
  // Quantity = accounts (or seats). Emails can be fewer: the company sends the rest later. Pages opened before 4.21 send no quantity: one email per account.
  const n = Math.round(num_(f.qty)) || emails.length;
  if (!n) throw new Error('Enter a valid account email.');
  if (n < 1) throw new Error('Quantity must be 1 or more.');
  if (n > CONFIG.STORE_MAX_SEATS) throw new Error('Up to ' + CONFIG.STORE_MAX_SEATS + ' per order. For more, ask us on WhatsApp.');
  if (emails.length > n) throw new Error(emails.length + ' emails for a quantity of ' + n + '. Raise the quantity or remove an email.');
  const email = emails.join(', ');
  // Product + plan: Claude uses the company plans (company rates over the defaults); any other product its catalog plan.
  const prods = companyProducts_(c0);
  const prod = prods.filter(function (x) { return x.key === String(f.product || 'claude'); })[0] || fail_('Choose a product.');
  const plan = prod.plans.filter(function (pl) { return pl.key === String(f.plan || ''); })[0] || fail_('Choose a plan for ' + prod.name + '.');
  if (plan.ask) throw new Error(prod.name + ' · ' + plan.label + ' has no fixed price. Request a price first.');
  if (plan.perSeat && n < plan.minSeats) throw new Error(plan.name + ' needs at least ' + plan.minSeats + ' seats.');
  const needAddr = prod.address, saved = needAddr && f.billingSaved ? savedAddress_(c0) || fail_('Enter the billing address. ' + prod.name + ' needs it on the invoice.') : null;
  // Claude / ChatGPT: every email carries its own billing address, city and postal code.
  const accts = purchaseType_(f.purchaseType) ? [] : emails.map(function (e) {   // with a type, purchase_ below checks them
    const a = saved || addrOf[e] || {};
    if (!needAddr) return { email: e };
    if (String(a.address || '').length < 5) throw new Error('Enter the billing address for ' + e + '.');
    if (String(a.city || '').length < 2) throw new Error('Enter the city for ' + e + '.');
    if (!/^\d{4}$/.test(String(a.postalCode || ''))) throw new Error('Postal code for ' + e + ' must be 4 digits (e.g. 4100).');
    return { email: e, address: a.address, city: a.city, postalCode: a.postalCode };
  });
  // Claude / ChatGPT always need a billing address, also when the emails come later.
  const b0 = saved || f.billing || {}, bill = { address: clean_(b0.address), city: clean_(b0.city), postalCode: clean_(b0.postalCode) };
  if (needAddr && !accts.length && !purchaseType_(f.purchaseType)) {
    if (bill.address.length < 5) throw new Error('Enter the billing address. ' + prod.name + ' needs it on the invoice.');
    if (bill.city.length < 2) throw new Error('Enter the city of the billing address.');
    if (!/^\d{4}$/.test(bill.postalCode)) throw new Error('Postal code must be 4 digits (e.g. 4100).');
  }
  const pu = purchase_(f, { qty: n, needAddr: needAddr, saved: savedAddress_(c0) });   // null on pages opened before 4.31
  if (pu) { accts.length = 0; pu.accounts.forEach(function (a) { accts.push(a); }); if (pu.type === 'Team') Object.assign(bill, { address: pu.row.billAddress, city: pu.row.billCity, postalCode: pu.row.billPostal }); }
  const at0 = needAddr && (accts[0] || bill) || {}, address = at0.address || '', city = at0.city || '', pc = at0.postalCode || '';
  const method = ['Bank', 'MFS'].indexOf(String(f.method)) >= 0 ? String(f.method) : fail_('Choose a payment method: Bank or MFS.');
  const pay = ['Paid', 'Unpaid'].indexOf(String(f.paymentStatus)) >= 0 ? String(f.paymentStatus) : fail_('Choose the payment status: Paid or Unpaid.');
  const known = {}; companyHistory_(c0).forEach(function (x) { if (x.product === prod.name || (!x.product && prod.key === 'claude')) known[String(x.email).toLowerCase()] = 1; });
  emails.forEach(function (e) { if (known[e]) throw new Error(e + ' already has ' + prod.name + ' on this company. Use a new email.'); });
  const planText = planWithQty_(plan.label, n, plan.perSeat);
  const cache = CacheService.getScriptCache();
  const rl = 'CORQ_' + c0.cid, tries = Number(cache.get(rl) || 0);
  if (tries >= 10) throw new Error('Too many requests. Please wait a few minutes or ask us on WhatsApp.');
  cache.put(rl, String(tries + 1), 600);
  // MFS counts as bKash for the processing fee and +1% margin.
  const q = requestQuote_(plan.price * n, plan.cost * n, method === 'MFS' ? 'bKash' : 'Bank');
  const res = withLock_(function () {
    ensureHeaders_(SHEETS.REQUESTS); ensureHeaders_(SHEETS.CUSTOMERS);
    const c = findBy_(SHEETS.CUSTOMERS, 'cid', c0.cid);
    const id = nextId_(readRows_(SHEETS.REQUESTS), 'requestId', 'REQ-', 5);
    const orderId = nextOrderId_();
    appendRow_(SHEETS.REQUESTS, { requestId: id, orderId: orderId, date: new Date(), cid: c.cid, name: c.name, whatsapp: c.whatsapp,
      productId: prod.productId || '', product: prod.name, plan: planText, months: plan.months || 1, price: q.price, cost: q.cost,
      method: method, note: '', status: 'Processing', invoiceId: '', handledBy: '', fee: q.fee, feeCost: q.feeCost, total: q.total, profit: q.profit,
      accountType: 'Company', accountEmail: email, billAddress: address, billCity: city, billPostal: pc, paymentStatus: pay, invoiceRequired: 'false',
      purchaseType: pu ? pu.type : '', accountsJson: pu ? pu.row.accountsJson : needAddr && accts.length ? JSON.stringify(accts) : '', channel: 'Website', jobRole: role, qty: n });
    // First address given for the whole company: it becomes the company's billing address
    const own = !savedAddress_(c) && needAddr && f.billing && (!pu || pu.type === 'Team') && savedAddress_(bill) ? bill : null;
    if (own) { updateRow_(SHEETS.CUSTOMERS, c.cid, own); Object.assign(c, own); }
    linkAccounts_(c, accts);
    return { savedAddress: !!savedAddress_(c), requestId: id, orderId: orderId, name: c.name, cid: c.cid };
  });
  const label = planText.toLowerCase().indexOf(prod.name.toLowerCase()) === 0 ? planText : prod.name + ' · ' + planText;
  log_(c0.cid, 'COMPANY_REQUEST', res.orderId + ' · Company · ' + label + ' · ' + money_(q.total) + ' · ' + res.name + ' (' + res.cid + ') · ' + (email || 'emails to come') + ' · ' + method + ' · ' + pay + ' · No invoice · Ordered by ' + role);
  vendorEmail_(res, { jobRole: role, type: pu ? PURCHASE_LABEL_[pu.type] : '', email: label + ' · ' + res.name + ' (' + res.cid + ') · ' + (needAddr ? accts.map(function (a) { return a.email + ' (' + [a.address, a.city, a.postalCode].join(', ') + ')'; }).join('; ') || 'emails to come' : email || 'emails to come'),
    address: address || '-', city: city || '-', postalCode: pc || '-', method: method, paymentStatus: pay });
  const entry = function (e) { return { email: e, product: prod.name, plan: planText, label: label, date: todayStr_(), method: method, paymentStatus: pay, orderId: res.orderId }; };
  return { savedAddress: res.savedAddress, requestId: res.requestId, orderId: res.orderId, invoiceRequired: false, product: prod.name,
    plan: planText, label: label, total: q.total, count: n, entries: emails.map(entry), entry: emails.length ? entry(emails[0]) : null };
}

/**
 * Every product with every plan a company can get, at the default prices, WITH COSTS: admin only (adminDashboard) or server-side.
 * id = the key of the plan in a company's saved prices. Claude Pro / Max and the Claude Team seat use the company plans in CONFIG.
 * unpriced = no price yet and not "ask for price"; extra = a store-only Claude plan. A company sees these two only once they are added to it.
 */
function companyCatalog_() {
  const co = {}; CONFIG.COMPANY_PLANS.forEach(function (pl) { co[pl.key] = pl; });
  const plan = function (key, name) { const pl = co[key];
    return { id: key, key: key, name: name || pl.name.replace(/^Claude /, ''), label: pl.name, type: '', price: pl.price, cost: num_(pl.cost), perSeat: !!pl.perSeat, minSeats: pl.minSeats || 1, months: 1, companyPrice: true }; };
  const rows = readRows_(SHEETS.PRODUCTS).map(productView_).sort(function (a, b) { return (num_(a.sort) - num_(b.sort)) || String(a.name).localeCompare(String(b.name)); });
  const isTeam = function (p) { return /claude/i.test(p.name) && /team/i.test(p.name); }, isClaude = function (p) { return /claude/i.test(p.name) && !isTeam(p); };
  const first = function (f) { return rows.filter(f)[0]; }, claude = first(isClaude), team = first(isTeam);
  const out = rows.map(function (p) {
    const plans = (p.plans || []).map(function (pl) {
      const o = { id: p.productId + '|' + pl.name, key: pl.name, name: pl.name, label: pl.name, type: pl.type || '', price: round2_(num_(pl.price)), cost: round2_(num_(pl.cost)),
        perSeat: planPerSeat_(pl), minSeats: planMinQty_(pl), months: planMonths_(pl), features: pl.features, ask: planIsCustom_(pl) };
      if (!o.ask && !(o.price > 0)) o.unpriced = true;
      if (/claude/i.test(p.name)) { o.extra = true; o.key = o.id; o.label = p.name + ' · ' + pl.name; }
      return o;
    });
    // the store's own Claude Pro / Max / Team seat rows give way to the company plans
    const own = p === claude ? [['pro', /^pro\b/i], ['max', /^max\b/i]].concat(team ? [] : [['team', /^team \(per seat\)/i]]) : p === team ? [['team', /per seat/i]] : [];
    const list = own.map(function (x) { return plan(x[0], p === team ? 'Team (per seat)' : ''); })
      .concat(plans.filter(function (pl) { return !own.some(function (x) { return x[1].test(pl.type || pl.name); }); }));
    if (!list.length) list.push({ id: p.productId + '|ask', key: 'ask', name: 'Company plan', label: p.name, type: '', price: 0, cost: 0, perSeat: false, minSeats: 1, months: 1, unpriced: true });
    return { productId: p.productId, name: p.name, category: p.category, image: p.image, plans: list };
  });
  if (!claude) out.unshift({ productId: '', name: 'Claude', category: 'AI', image: '', plans: ['pro', 'max'].concat(team ? [] : ['team']).map(function (k) { return plan(k); }) });
  return out;
}
/**
 * Products a company can order: Claude first (company plans, plus any other Claude plan added to this company), then every other
 * product. The company's own price replaces the default. A plan with no price is listed with ask: true; it is quoted on WhatsApp
 * and can't be submitted. The company can ask for a price (requestCompanyPrice); the price the admin sets stays until it is changed there.
 */
function companyProducts_(c) {
  const own = companyOwn_(c), cat = companyCatalog_(), out = [], cl = [];
  const priced = function (pl) {
    const o = own[pl.id] || {}, sell = round2_(num_(o.sell)), cost = round2_(num_(o.cost));
    return Object.assign({}, pl, sell > 0 ? { price: sell, companyPrice: true, ask: false, unpriced: false } : { ask: !!(pl.ask || pl.unpriced) }, cost > 0 ? { cost: cost } : {});
  };
  let claude = null;
  cat.forEach(function (p) {
    if (/claude/i.test(p.name)) {
      if (!claude || !/team/i.test(p.name)) claude = p;
      p.plans.forEach(function (pl) { if (!pl.extra || own[pl.id]) cl.push(priced(pl)); });
      return;
    }
    const plans = p.plans.filter(function (pl) { return !pl.unpriced || own[pl.id]; }).map(priced);
    if (!plans.length) plans.push({ key: 'ask', name: 'Price on request', label: 'Price on request', price: 0, cost: 0, minSeats: 1, months: 0, ask: true });
    out.push({ key: p.productId, productId: p.productId, name: p.name, category: p.category, image: p.image, address: needsAddress_(p.name), plans: plans });
  });
  const rank = function (pl) { const i = CONFIG.COMPANY_PLANS.map(function (x) { return x.key; }).indexOf(pl.key); return i < 0 ? 9 : i; };
  cl.forEach(function (pl) { if (pl.key === 'team') pl.name = 'Team'; });
  cl.sort(function (a, b) { return rank(a) - rank(b); });
  out.unshift({ key: 'claude', productId: claude.productId, name: 'Claude', category: claude.category, image: claude.image, address: true, plans: cl });
  return out;
}

/** Admin: change the selling / costing price on a request (company orders start at the company's rates). Fee and profit follow. */
function adminUpdateRequestPrice(token, id, price, cost) {
  const admin = requireAdmin_(token);
  const r = findBy_(SHEETS.REQUESTS, 'requestId', String(id)) || fail_('Request not found.');
  if (r.invoiceId) throw new Error('This order already has invoice ' + r.invoiceId + '. Change the price on the invoice.');
  if (num_(price) < 0 || num_(cost) < 0) throw new Error('Prices cannot be negative.');
  const q = requestQuote_(price, cost, String(r.method) === 'MFS' ? 'bKash' : r.method, promoOff_(r, Math.max(0, num_(price) - sum_(addonsOf_(r), 'price'))));
  updateRow_(SHEETS.REQUESTS, r.requestId, { promoDiscount: r.promoType ? q.discount : '', price: q.price, cost: q.cost, fee: q.fee, feeCost: q.feeCost, total: q.total, profit: q.profit, handledBy: admin });
  log_(admin, 'UPDATE_REQUEST', (r.orderId || r.requestId) + ' price ' + money_(q.price) + ' / cost ' + money_(q.cost));
  return { price: q.price, cost: q.cost, fee: q.fee, feeCost: q.feeCost, total: q.total, profit: q.profit };
}

/** Admin: change the quantity and account emails of an order that has no invoice yet. x = { qty, emails }. The unit price stays, all totals follow. */
function adminUpdateRequestItems(token, id, x) {
  const admin = requireAdmin_(token); x = x || {};
  return withLock_(function () {
    ensureHeaders_(SHEETS.REQUESTS);
    const r = findBy_(SHEETS.REQUESTS, 'requestId', String(id)) || fail_('Request not found.');
    if (r.invoiceId) throw new Error('This order already has invoice ' + r.invoiceId + '. Change it on the invoice.');
    if (String(r.accountType) === 'Vendor') throw new Error('A vendor request has no quantity.');
    const was = lineQty_(r), qty = Math.round(num_(x.qty)), base = planBase_(r.plan), seats = / · \d+ seats?$/.test(r.plan);
    if (!(qty >= 1 && qty <= MAX_QTY_)) throw new Error('Quantity must be 1 to ' + MAX_QTY_ + '.');
    if (seats && qty < was) {
      const row = r.productId && findBy_(SHEETS.PRODUCTS, 'productId', r.productId), pv = row && productView_(row).plans.filter(function (y) { return base.indexOf(y.name) === 0; })[0];
      const co = CONFIG.COMPANY_PLANS.filter(function (y) { return y.name === base; })[0], min = pv ? planMinQty_(pv) : co && co.minSeats || 1;
      if (qty < min) throw new Error('Minimum ' + min + ' seats for this plan.');
    }
    const c = findBy_(SHEETS.CUSTOMERS, 'cid', r.cid), pu = c && String(c.type) === 'Company' ? purchase_(x, { qty: qty, needAddr: needsAddress_(r.product || 'Claude'), saved: savedAddress_(c), soft: true }) : null;
    const emails = pu ? pu.emails : lineEmails_(x.emails, qty), extra = sum_(addonsOf_(r), 'price');
    const price = round2_((num_(r.price) - extra) * qty / was + extra), cost = round2_(num_(r.cost) * qty / was);
    const upd = { qty: qty, plan: planWithQty_(base, qty, seats), accountEmail: emails.join(', '), handledBy: admin };
    if (qty !== was) {
      const q = requestQuote_(price, cost, String(r.method) === 'MFS' ? 'bKash' : r.method, promoOff_(r, price - extra));
      Object.assign(upd, { promoDiscount: r.promoType ? q.discount : '', price: q.price, cost: q.cost, fee: q.fee, feeCost: q.feeCost, total: q.total, profit: q.profit });
    }
    const near = String(r.accountType) === 'Company' && r.billAddress ? { address: r.billAddress, city: r.billCity, postalCode: r.billPostal } : {};   // the order's own address, for emails added to it
    linkAccounts_(c, pu ? pu.accounts : emails.map(function (e) { return Object.assign({ email: e }, near); }));
    if (pu) Object.assign(upd, pu.row); else if (r.accountsJson) upd.accountsJson = accountsFor_(r, emails);
    updateRow_(SHEETS.REQUESTS, r.requestId, upd);
    log_(admin, 'UPDATE_REQUEST', (r.orderId || r.requestId) + ' quantity ' + qty + ', ' + emails.length + ' email(s)');
    return Object.assign({ orderId: r.orderId }, upd);
  });
}

/* ============================== REVIEWS ==============================
 * Verified buyers (CID, phone or email + at least one completed purchase) can leave one review (star rating + short comment)
 * about a product they bought.
 * It starts Pending and shows on the store only after an admin approves it. Posting again replaces your review
 * and sends it back for approval.
 */
const REVIEW_STATUSES_ = ['Pending', 'Approved', 'Hidden'];
function reviewStatus_(s) { return REVIEW_STATUSES_.indexOf(s) >= 0 ? s : 'Pending'; }
function reviewRows_() { try { return readRows_(SHEETS.REVIEWS); } catch (e) { return []; } }   // older sheets without the tab
/** "Karim Hasan" → "Karim H." so full names never go public */
function reviewName_(name) {
  const w = String(name || '').trim().split(/\s+/).filter(String);
  if (!w.length) return 'Customer';
  return w[0] + (w.length > 1 ? ' ' + w[w.length - 1][0].toUpperCase() + '.' : '');
}

/** Approved reviews for the store page, newest first, with the average rating */
function getReviews() {
  const list = reviewRows_().filter(function (r) { return reviewStatus_(r.status) === 'Approved'; }).sort(byDesc_('reviewId'));
  const avg = list.length ? round2_(list.reduce(function (a, r) { return a + num_(r.rating); }, 0) / list.length) : 0;
  return {
    count: list.length, average: avg,
    items: list.slice(0, 30).map(function (r) {
      return { reviewId: r.reviewId, date: String(r.date).slice(0, 10), name: reviewName_(r.name), product: r.product,
        rating: Math.max(1, Math.min(5, Math.round(num_(r.rating)))), comment: r.comment };
    }),
  };
}

/** "ChatGPT · GPT Plus": one purchased product as the review form lists it, without seats or quantity. Names come from the
 *  order itself, so products renamed or removed from the catalog can still be reviewed. */
function reviewLabel_(product, plan) {
  const p = clean_(product), n = clean_(plan).replace(QTY_RX_, '');
  if (!p || !n || /^(account request|company account)$/i.test(n)) return p || n;
  return (n.toLowerCase().indexOf(p.toLowerCase()) === 0 ? n : p + ' · ' + n).slice(0, 160);   // "Claude Pro", not "Claude · Claude Pro"
}
/**
 * The customers behind a review, with what each of them bought: [{ customer, products: ['ChatGPT · GPT Plus', …] }].
 * Several only when they share a phone number or email. Same purchase rule as the History button (purchaseHistory_).
 * No record and no completed purchase give the SAME error, so the form never tells who is a customer.
 */
function reviewBuyers_(input, by) {
  const history = purchaseHistory_(readRows_(SHEETS.BILLS), readRows_(SHEETS.REQUESTS), false);
  let hits = [];
  try { hits = findCustomersForLookup_(input, ['cid', 'phone', 'email'].indexOf(by) >= 0 ? by : ''); }
  catch (e) { if (!/^No customer found/.test(e.message)) throw e; }   // blank or badly typed input keeps its own message
  const out = hits.map(function (c) {
    const products = [];
    (history[c.cid] || []).forEach(function (h) { h.items.forEach(function (it) {
      const l = it.addon ? '' : reviewLabel_(it.product, it.plan);
      if (l && products.indexOf(l) < 0) products.push(l);
    }); });
    return { customer: c, products: products };
  }).filter(function (x) { return x.products.length; });
  if (!out.length) throw new Error("We couldn't find a completed purchase matching that CID, phone, or email. Only verified buyers can post a review.");
  return out;
}
/** Store page, Verify button: only the names of the purchased products. Never a name, CID, amount or date.
 *  Tries are limited per visitor in app.js (LIMITED), together with submitReview. */
function reviewProducts(input, by) {
  const names = [];
  reviewBuyers_(input, by).forEach(function (b) { b.products.forEach(function (p) { if (names.indexOf(p) < 0) names.push(p); }); });
  return { products: names };
}

/** Store page: leave or replace your review. r = { who, by: 'cid' | 'phone' | 'email', rating 1-5, comment, product }.
 *  product must be one of the names reviewProducts gives for this customer. */
function submitReview(r) {
  r = r || {};
  const rating = Math.round(Number(r.rating));
  if (!(rating >= 1 && rating <= 5)) throw new Error('Pick a rating from 1 to 5 stars.');
  const comment = clean_(String(r.comment || '').replace(/\s+/g, ' ')).slice(0, 400);
  if (comment.length < 5) throw new Error('Write a few words about your experience.');
  const product = clean_(r.product);
  const buyers = reviewBuyers_(r.who, r.by);
  if (!product) throw new Error('Choose the product you want to review.');
  const own = buyers.filter(function (b) { return b.products.indexOf(product) >= 0; })[0];
  if (!own) throw new Error('That product is not in your completed purchases. Choose one from your list.');
  const c = own.customer;
  const cache = CacheService.getScriptCache();
  const rl = 'REV_' + c.cid, n = Number(cache.get(rl) || 0);
  if (n >= 3) throw new Error('Too many tries. Please wait a few minutes.');
  cache.put(rl, String(n + 1), 600);
  return withLock_(function () {
    const rows = reviewRows_();
    const mine = rows.filter(function (x) { return x.cid === c.cid; })[0];
    const row = { date: new Date(), cid: c.cid, name: c.name, product: product, rating: rating, comment: comment, status: 'Pending', handledBy: '' };
    let id;
    if (mine) { id = mine.reviewId; updateRow_(SHEETS.REVIEWS, id, row); }
    else { id = nextId_(rows, 'reviewId', 'REV-', 4); appendRow_(SHEETS.REVIEWS, Object.assign({ reviewId: id }, row)); }
    log_(c.cid, 'REVIEW', id + ' · ' + c.name + ' (' + c.cid + ') · ' + rating + '★' + (product ? ' · ' + product : '') + ' · ' + comment.slice(0, 80));
    return { reviewId: id, updated: !!mine };
  });
}

/** Admin: Approve (show on the store), Hide, or set back to Pending */
function adminSetReviewStatus(token, id, status) {
  const admin = requireAdmin_(token);
  if (REVIEW_STATUSES_.indexOf(status) < 0) throw new Error('Unknown review status.');
  return withLock_(function () {
    const r = findBy_(SHEETS.REVIEWS, 'reviewId', String(id || '')) || fail_('Review not found. Refresh and try again.');
    updateRow_(SHEETS.REVIEWS, r.reviewId, { status: status, handledBy: admin });
    log_(admin, 'REVIEW_STATUS', r.reviewId + ' → ' + status);
    return { reviewId: r.reviewId, status: status };
  });
}
function adminDeleteReview(token, id) {
  const admin = requireAdmin_(token);
  id = String(id || '');
  withLock_(function () { deleteWhere_(SHEETS.REVIEWS, function (r) { return r[0] === id; }); });
  log_(admin, 'DELETE_REVIEW', id);
  return true;
}

/**
 * src = { isNew: true }  → order placed while registering (new customer)
 *       { by: adminId }  → request typed in by an admin (no email to the admin)
 *       nothing          → existing customer ordered from the store
 */
function createRequest_(c, p, plan, methodName, note, src) {
  src = src || {};
  const emails = src.emails || [];
  const promo = src.promo || {};                   // the order's one discount, from orderPromo_ (store checkout only)
  const paid = src.addons || {}, addons = addonsOf_(paid), price = round2_(plan.price + sum_(addons, 'price'));   // the discount is for the plan only
  const q = requestQuote_(price, plan.cost, methodName, promoOff_(promo, plan.price));
  const res = withLock_(function () {
    ensureHeaders_(SHEETS.REQUESTS);               // adds the new charge / profit column titles on older sheets
    const id = nextId_(readRows_(SHEETS.REQUESTS), 'requestId', 'REQ-', 5);
    const orderId = nextOrderId_();
    appendRow_(SHEETS.REQUESTS, Object.assign({ requestId: id, orderId: orderId, date: new Date(), cid: c.cid, name: c.name, whatsapp: c.whatsapp, qty: plan.qty || 1, accountEmail: emails.join(', '),
      productId: p.productId, product: p.name, plan: plan.name, months: plan.months, price: price, cost: plan.cost, readyEmail: paid.readyEmail || '', verifyFix: paid.verifyFix || '',
      method: methodName || '', note: clean_(note), status: 'Processing', invoiceId: '', handledBy: '',
      fee: q.fee, feeCost: q.feeCost, total: q.total, profit: q.profit,
      channel: src.by ? orderChannel_(src.channel) : 'Website', liveFeedApproved: '',
      promoType: promo.promoType || '', promoCode: promo.promoCode || '', promoCid: promo.promoCid || '', promoPct: promo.promoPct || '',
      promoDiscount: promo.promoType ? q.discount : '', couponId: promo.couponId || '' }, src.purchase ? src.purchase.row : null));
    return { requestId: id, orderId: orderId, product: p.name, plan: plan.name, price: price, addons: addons, months: plan.months, discount: q.discount, fee: q.fee, total: q.total, profit: q.profit,
      promoType: promo.promoType || '', promoCode: promo.promoCode || '', promoPct: promo.promoPct || '' };
  });
  // The website's admin panel turns Log lines into notifications (bell + pop-up): NEW_ORDER = new customer, REQUEST = existing customer.
  log_(src.by || c.cid, src.isNew ? 'NEW_ORDER' : 'REQUEST', res.orderId + ' · ' + c.name + ' (' + c.cid + ') · ' + p.name + ' / ' + plan.name +
    addons.map(function (x) { return ' + ' + x.name; }).join('') + ' · ' + money_(promo.promoType ? q.total : q.total || price) + (promo.promoType ? ' · ' + promoLabel_(promo) + ' −' + money_(q.discount) : ''));
  if (!src.by) orderEmail_(c, p, plan, methodName, note, Object.assign({ emails: emails }, res), !!src.isNew);
  return res;
}

/** Email the admin about every new customer order. A failure shows up as a notification in the admin panel. */
function orderEmail_(c, p, plan, methodName, note, res, isNew) {
  try {
    const to = notifyEmail_();
    if (!to) throw new Error('No admin email is set. Add one in Settings → Contact.');
    if (MailApp.getRemainingDailyQuota() < 1) throw new Error('Daily email limit reached.');
    const url = String(ScriptApp.getService().getUrl() || '').replace(/\/+$/, '');
    const rows = [['Order ID', res.orderId], ['Request', res.requestId], ['Customer', c.name + ' (' + c.cid + ')' + (isNew ? ' · NEW customer' : '')],
      ['WhatsApp', c.whatsapp ? { html: '<a href="https://wa.me/' + c.whatsapp + '">+' + c.whatsapp + '</a>' } : '—']];
    if (c.email) rows.push(['Email', c.email]);
    rows.push(['Product', p.name], ['Plan', planBase_(plan.name)], ['Quantity', plan.qty || 1], ['Price', plan.qty > 1 ? plan.qty + ' × ' + money_(plan.price / plan.qty) + ' = ' + money_(plan.price) : money_(plan.price)]);
    if (res.emails && res.emails.length) rows.push([res.emails.length > 1 ? 'Account emails' : 'Account email', { html: res.emails.map(esc_).join('<br>') }]);
    res.addons.forEach(function (x) { rows.push([x.name, '+ ' + money_(x.price) + (x.key === 'readyEmail' ? ' · assign one from Ready Mails' : '')]); });
    if (res.discount) rows.push([promoLabel_(res), '− ' + money_(res.discount)]);
    if ((res.discount || num_(res.total)) && num_(res.total) !== num_(plan.price)) rows.push([res.discount || res.addons.length ? 'Total' : 'Total (with fee)', money_(res.total)]);
    const pm = methodByName_(methodName);
    rows.push(['Payment method', pm ? (pm.label || pm.name) : (methodName || '—')], ['Note', note || '—'], ['Time', Utilities.formatDate(new Date(), tz_(), 'd MMM yyyy, h:mm a')]);
    MailApp.sendEmail({ to: to, name: CONFIG.BRAND + ' Bot',
      subject: (isNew ? '🆕 New customer order ' : '🛒 New order ') + res.orderId + ': ' + p.name + ' — ' + c.name + ' (' + c.cid + ')',
      htmlBody: wrapEmail_('<h3 style="margin-top:0">' + (isNew ? 'New customer just registered and ordered' : 'New order from the store') + '</h3>' +
        table_(rows) + (url ? '<p style="margin-top:16px"><a href="' + url + '/admin" style="background:#22d3ee;color:#04111d;padding:10px 16px;' +
        'border-radius:8px;text-decoration:none;font-weight:700">Open Admin Panel</a></p>' : '')) });
  } catch (e) { log_('system', 'EMAIL_FAIL', 'Order email for ' + res.requestId + ' not sent: ' + e.message); }
}

/** p = { productId?, name, category, description, image, url, active, sort, plans:[{name, months, price, cost}] } */
function adminSaveProduct(token, p) {
  const admin = requireAdmin_(token);
  p = p || {};
  const name = clean_(p.name);
  if (!name) throw new Error('Product name is required.');
  const url = String(p.url || '').trim(), image = String(p.image || '').trim();
  if (url && !/^https?:\/\//i.test(url)) throw new Error('Website URL must start with http:// or https://');
  if (image && !/^https:\/\//i.test(image)) throw new Error('Image URL must start with https://');
  const rate = num_(cfg_().USD_RATE) || 0;
  const plans = (p.plans || []).filter(function (pl) { return pl && String(pl.name || pl.type || '').trim(); }).map(function (pl, i) {
    const price = num_(pl.price), costUsd = num_(pl.costUsd);
    let cost = num_(pl.cost);
    if (price < 0 || cost < 0 || costUsd < 0) throw new Error('Plan ' + (i + 1) + ': amounts cannot be negative.');
    if (!cost && costUsd) cost = round2_(costUsd * rate);
    const months = num_(pl.months) || planMonths_(pl);
    if (months <= 0 || months > 36 || Math.round(months) !== months) throw new Error('Plan ' + (i + 1) + ': duration must be 1 to 36 months.');
    const type = clean_(pl.type).slice(0, 40);
    const nm = type ? type + ' · ' + durationLabel_(months) : clean_(pl.name);
    const custom = planIsCustom_(pl), seat = planPerSeat_(pl);
    if (p.active && price <= 0 && !custom) throw new Error('Plan "' + nm + '" needs a price (or "Ask for price") before the product can be Live.');
    const out = { name: nm, type: type, months: months, price: custom ? 0 : price, cost: cost, costUsd: costUsd };
    if (custom) out.isCustomPrice = true;
    if (seat) { out.perSeat = true; out.minQuantity = Math.max(1, Math.min(100, Math.round(num_(pl.minQuantity)) || 1)); }
    const badge = clean_(pl.badge).slice(0, 20); if (badge) out.badge = badge;
    const feats = (Object.prototype.toString.call(pl.features) === '[object Array]' ? Array.from(pl.features) : String(pl.features || '').split('\n'))
      .map(function (x) { return clean_(x).slice(0, 80); }).filter(String).slice(0, 12);
    if (feats.length) out.features = feats;
    return out;
  });
  if (!plans.length) throw new Error('Add at least one plan.');
  plans.forEach(function (pl, i) {
    if (plans.some(function (o, j) { return j < i && o.name === pl.name; })) throw new Error('Two plans are both "' + pl.name + '". Change the type or duration of one.');
  });
  const row = { name: name, category: clean_(p.category), description: clean_(p.description), image: clean_(image),
    url: clean_(url), plansJson: JSON.stringify(plans), active: p.active ? 'Yes' : 'No', sort: num_(p.sort) };
  return withLock_(function () {
    if (p.productId) {
      updateRow_(SHEETS.PRODUCTS, p.productId, row);
      log_(admin, 'UPDATE_PRODUCT', p.productId);
      return { productId: p.productId };
    }
    const id = nextId_(readRows_(SHEETS.PRODUCTS), 'productId', 'PRD-', 4);
    appendRow_(SHEETS.PRODUCTS, Object.assign({ productId: id }, row));
    log_(admin, 'ADD_PRODUCT', id);
    return { productId: id };
  });
}

function adminDeleteProduct(token, id) {
  const admin = requireAdmin_(token);
  withLock_(function () { deleteWhere_(SHEETS.PRODUCTS, function (r) { return r[0] === id; }); });
  log_(admin, 'DELETE_PRODUCT', id);
  return true;
}

function adminUpdateRequest(token, id, status) {
  const admin = requireAdmin_(token);
  if (['Processing', 'Done'].indexOf(status) < 0) throw new Error('Status must be Processing or Done.');
  const patch = { status: status, handledBy: admin };
  const cur = findBy_(SHEETS.REQUESTS, 'requestId', String(id)) || {};
  if (status !== 'Done' && cur.liveFeedApproved === 'true') { patch.liveFeedApproved = ''; patch.livePublishedAt = ''; }   // re-added by syncLiveFeed_ once Done and paid; a removed order stays removed
  updateRow_(SHEETS.REQUESTS, id, patch);
  return true;
}

/* ======================= LIVE SALES FEED (store #live) =======================
 * Every order carries an Order Source: Website (store checkout, company portal), WhatsApp or Facebook (picked in the
 * admin's New Order / New request; WhatsApp by default). Nothing is public until an admin approves it in Order Updates.
 * The store reads approved rows through GET /api/live-sales (app.js), which returns only
 * { id, customerFullName, product, plan, channel, publishedAt }: never CID, email, phone, address or any price.
 */
const ORDER_CHANNELS_ = ['Website', 'WhatsApp', 'Facebook'];
function orderChannel_(v) {
  const c = String(v || '').trim().toLowerCase();
  return ORDER_CHANNELS_.filter(function (x) { return x.toLowerCase() === c; })[0] || 'WhatsApp';
}
/* Live Orders (3.76): a paid order goes on the public feed by itself. liveFeedApproved is
 *   'true'    = on the feed
 *   'removed' = the admin took it off; it stays off until the admin adds it back
 *   'old'     = already paid when auto-publishing started (left off; the admin can add it)
 *   ''        = not on the feed yet (not paid)
 * Paid = the same rule as Purchase history (purchaseHistory_): the order's invoice is Paid; an order with no invoice counts when
 * it is Done, not Cancelled and not marked Unpaid. Demo rows are left as they are.
 * Runs on every admin panel load (the panel reloads after each payment / invoice / status change) and in dailyJob. */
function livePaid_(r, billsById) {
  if (!r || String(r.accountType) === 'Vendor') return false;
  if (r.invoiceId) { const b = billsById[r.invoiceId]; return !!b && b.status === 'Paid'; }
  return reqStatus_(r.status) === 'Done' && r.status !== 'Cancelled' && r.paymentStatus !== 'Unpaid';
}
function syncLiveFeed_() {
  // First run: every order that is already paid is marked 'old' (paid before auto-publishing started), so the back catalogue
  // is never published in bulk. The admin can still add any of them by hand.
  const first = !getProp_('LIVE_AUTO_FROM');
  const bills = {};
  readRows_(SHEETS.BILLS).forEach(function (b) { bills[b.invoiceId] = b; });
  let on = 0, off = 0, old = 0;
  readRows_(SHEETS.REQUESTS).forEach(function (r) {
    if (String(r.isDemo) === 'true' || r.liveFeedApproved === 'removed') return;
    const paid = livePaid_(r, bills);
    if (r.liveFeedApproved === 'true' && !paid) {            // payment reversed, invoice deleted / unpaid, order cancelled
      updateRow_(SHEETS.REQUESTS, r.requestId, { liveFeedApproved: '', livePublishedAt: '' }); off++;
    } else if (!r.liveFeedApproved && paid) {
      if (first) { updateRow_(SHEETS.REQUESTS, r.requestId, { liveFeedApproved: 'old' }); old++; return; }
      const patch = { liveFeedApproved: 'true', livePublishedAt: new Date().toISOString() };
      if (!r.channel) patch.channel = r.handledBy && /Created by /.test(r.note || '') ? 'WhatsApp' : 'Website';
      updateRow_(SHEETS.REQUESTS, r.requestId, patch); on++;
    }
  });
  if (first) PropertiesService.getScriptProperties().setProperty('LIVE_AUTO_FROM', new Date().toISOString());
  if (on || off || old) log_('system', 'LIVE_SYNC', on + ' added, ' + off + ' taken off' + (old ? ', ' + old + ' older paid orders left for the admin' : ''));
  return { on: on, off: off, old: old };
}
/** Add (on = true) or remove (on = false) an order on the public Live Orders feed. Removing only hides it (the order is kept)
 *  and it stays off until added back. Only paid orders can be added. */
function adminSetLiveFeed(token, id, on) {
  const admin = requireAdmin_(token);
  id = String(id || '');
  return withLock_(function () {
    const r = findBy_(SHEETS.REQUESTS, 'requestId', id) || fail_('Order ' + id + ' not found.');
    if (String(r.accountType) === 'Vendor') throw new Error('Vendor requests cannot go on the Live Orders feed.');
    const bills = {}; if (r.invoiceId) { const b = findBy_(SHEETS.BILLS, 'invoiceId', r.invoiceId); if (b) bills[b.invoiceId] = b; }
    if (on && !livePaid_(r, bills) && String(r.isDemo) !== 'true') throw new Error('Only paid orders can go on the Live Orders feed. Record the full payment first.');
    const patch = on ? { liveFeedApproved: 'true', livePublishedAt: new Date().toISOString() } : { liveFeedApproved: 'removed', livePublishedAt: '' };
    if (!r.channel) patch.channel = r.handledBy && /Created by /.test(r.note || '') ? 'WhatsApp' : 'Website';
    updateRow_(SHEETS.REQUESTS, id, patch);
    log_(admin, on ? 'LIVE_APPROVE' : 'LIVE_HIDE', (r.orderId || id) + ' · ' + r.name + ' · ' + r.product);
    return Object.assign({}, r, patch, { status: reqStatus_(r.status) });
  });
}
/** Change where an order came from (Order Updates → View) */
function adminSetOrderChannel(token, id, channel) {
  const admin = requireAdmin_(token);
  if (ORDER_CHANNELS_.indexOf(String(channel)) < 0) throw new Error('Order source must be Website, WhatsApp or Facebook.');
  findBy_(SHEETS.REQUESTS, 'requestId', String(id || '')) || fail_('Order not found.');
  updateRow_(SHEETS.REQUESTS, String(id), { channel: String(channel) });
  log_(admin, 'ORDER_SOURCE', id + ' → ' + channel);
  return true;
}

/** Requests have two statuses. Older rows: New / Contacted → Processing; Invoiced / Cancelled → Done. */
function reqStatus_(s) {
  return ['Done', 'Invoiced', 'Cancelled'].indexOf(String(s)) >= 0 ? 'Done' : 'Processing';
}

/** Remove a request (ticket) completely */
function adminDeleteRequest(token, id) {
  const admin = requireAdmin_(token);
  id = String(id || '');
  if (!findBy_(SHEETS.REQUESTS, 'requestId', id)) throw new Error('Request ' + id + ' not found.');
  withLock_(function () { deleteWhere_(SHEETS.REQUESTS, function (r) { return r[0] === id; }); });
  log_(admin, 'DELETE_REQUEST', id);
  return true;
}

function productView_(r) {
  const o = Object.assign({}, r);
  try { o.plans = JSON.parse(r.plansJson || '[]'); } catch (e) { o.plans = []; }
  delete o.plansJson;
  o.active = String(r.active).toLowerCase() === 'yes' || r.active === true || String(r.active).toUpperCase() === 'TRUE';
  o.sort = num_(r.sort);
  return o;
}

/** Example products (inactive) — edit prices in Admin → Products, then switch them on. */
function seedProducts_() {
  [
    ['Netflix', 'OTT', 'Movies & series in HD/4K.', 'https://www.netflix.com', [['1 screen · 1 month', 1], ['2 people (shared) · 1 month', 1], ['1 screen · 3 months', 3]]],
    ['YouTube Premium', 'OTT', 'Ad-free YouTube + YouTube Music.', 'https://www.youtube.com/premium', [['Individual · 1 month', 1], ['Family member · 1 month', 1]]],
    ['ChatGPT Plus', 'AI', 'OpenAI ChatGPT Plus.', 'https://chatgpt.com', [['Personal · 1 month', 1], ['2 people (shared) · 1 month', 1]]],
    ['Claude Pro', 'AI', 'Anthropic Claude Pro.', 'https://claude.ai', [['Personal · 1 month', 1]]],
  ].forEach(function (p, i) {
    appendRow_(SHEETS.PRODUCTS, { productId: 'PRD-' + String(i + 1).padStart(4, '0'), name: p[0], category: p[1],
      description: p[2], image: '', url: p[3], active: 'No', sort: i + 1,
      plansJson: JSON.stringify(p[4].map(function (x) { return { name: x[0], months: x[1], price: 1, cost: 0 }; })) });
  });
}

/**
 * Each plan is its own product entry: a type (Personal / Shared), a duration and an exact selling + costing price.
 * pickPlan_ returns that plan as requested / billed. The months argument is ignored (the plan fixes it).
 */
function pickPlan_(p, variantName, months, opts) {
  opts = opts || {};
  const v = p.plans.filter(function (pl) { return pl.name === variantName; })[0] || fail_('Select a plan.');
  const m = planMonths_(v);
  if (planIsCustom_(v) && !opts.allowCustom) throw new Error(p.name + ' · ' + (v.type || v.name) + ' has no fixed price. Ask us on WhatsApp for a quote.');
  if (num_(v.price) <= 0 && !planIsCustom_(v)) throw new Error('This plan has no price yet. Set it in Products.');
  let name = /\b(month|year)s?\b/i.test(v.name) ? v.name : v.name + ' · ' + durationLabel_(m);
  // price = unit price × quantity. Per-seat plans (Claude Team): never fewer than the plan's minimum.
  const qty = planQty_(v, opts.qty, opts.maxQty);
  name = planWithQty_(name, qty, planPerSeat_(v));
  return { name: name, variant: v.name, months: m, qty: qty, price: round2_(num_(v.price) * qty), cost: round2_(num_(v.cost) * qty) };
}
/** Catalog flags on a plan (single source of truth: the product's plansJson) */
function planIsCustom_(v) { return !!(v && (v.isCustomPrice === true || String(v.isCustomPrice) === 'true')); }
function planPerSeat_(v) { return !!(v && (v.perSeat === true || String(v.perSeat) === 'true')); }
function planMinQty_(v) { return planPerSeat_(v) ? Math.max(1, Math.round(num_(v.minQuantity)) || 1) : 1; }
/** Quantity asked for (accounts, or seats on a per-seat plan): blank = the minimum; fewer than the minimum is refused. */
function planQty_(v, qty, max) {
  const min = planMinQty_(v);
  if (qty === undefined || qty === null || qty === '') return min;
  const q = Math.round(num_(qty));
  if (!(q >= min)) throw new Error(planPerSeat_(v) ? 'Minimum ' + min + ' seats for this plan.' : 'Quantity must be 1 or more.');
  if (q > (max || MAX_QTY_)) throw new Error('Up to ' + (max || MAX_QTY_) + ' per order. For more, ask us on WhatsApp.');
  return q;
}
/* ----- Quantity and account emails of an order or invoice line -----
 * price and cost are always for the WHOLE line (unit price × quantity), so every sum in the app stays a plain sum.
 * The quantity is also the end of the saved plan name: " · 3 seats" on per-seat plans, " × 3" on all others. Rows saved before 4.21 have only that. */
const MAX_QTY_ = 500;
const QTY_RX_ = / · (\d+) seats?$| × (\d+)$/;
function planBase_(plan) { return String(plan || '').replace(QTY_RX_, ''); }
function lineQty_(o) { const n = Math.round(num_(o.qty)), m = String(o.plan || '').match(QTY_RX_); return n > 1 ? n : m ? Number(m[1] || m[2]) : 1; }
function planWithQty_(base, qty, seats) { return base + (seats ? ' · ' + qty + ' seat' + (qty > 1 ? 's' : '') : qty > 1 ? ' × ' + qty : ''); }
/** Emails as a list or as text → checked, lower case, no repeats, at most one per account. Fewer than the quantity is fine: the rest can come later. */
function lineEmails_(v, qty, at) {
  const out = []; at = at || '';
  (Array.isArray(v) ? Array.from(v) : String(v || '').split(/[\s,;]+/)).forEach(function (e) {
    e = clean_(e).toLowerCase(); if (!e) return;
    if (!EMAIL_RX_.test(e)) throw new Error(at + e + ' is not a valid email.');
    if (out.indexOf(e) >= 0) throw new Error(at + e + ' is entered twice.');
    out.push(e);
  });
  if (out.length > qty) throw new Error(at + out.length + ' emails for a quantity of ' + qty + '. Raise the quantity or remove an email.');
  return out;
}
/* ---------- Company purchase type ----------
 * Individual = separate accounts, each with its own email, optional password and billing address. Team = one plan for all emails and one main
 * Company Billing Address. Addresses only for the products that need one (needsAddress_). Passwords never reach this file: lib/vault.js takes them out. */
const PURCHASE_LABEL_ = { Individual: 'Individual Accounts', Team: 'Team Plan' };
function purchaseType_(v) { v = String(v || ''); return v === 'Individual' || v === 'Team' ? v : ''; }
/** f = { purchaseType, accounts: [{ email, address, city, postalCode }], billing: { … } } → the order columns and its accounts, or null without a type.
 *  o = { qty, needAddr, saved (Team: used when no billing is sent), soft (admin edit: emails and addresses may still be missing), at (start of an error) } */
function purchase_(f, o) {
  const type = purchaseType_(f && f.purchaseType); if (!type) return null;
  const at = o.at || '', given = (Array.isArray(f.accounts) ? Array.from(f.accounts) : []).map(function (a) { return a || {}; });
  const emails = lineEmails_(given.map(function (a) { return a.email; }).filter(function (e) { return clean_(e); }), o.qty, at), by = {};
  given.forEach(function (a) { const e = clean_(a.email).toLowerCase(); if (e) by[e] = a; });
  if (!o.soft && emails.length < o.qty) throw new Error(at + (at ? 'enter' : 'Enter') + ' the email of every ' + (type === 'Team' ? 'member' : 'account') + ' (' + emails.length + ' of ' + o.qty + ' added).');
  const place = function (a, who) {
    try { const x = optAddress_(a, who); if (x || o.soft) return x; } catch (e) { throw new Error(at + (who ? e.message : e.message.charAt(0).toUpperCase() + e.message.slice(1)).replace(/, or leave the address.*$/, '.')); }
    throw new Error(at + 'Enter the billing address' + (who ? ' for ' + who.replace(/: $/, '') : '') + '.');
  };
  let main = null, accounts;
  if (type === 'Team') {
    if (o.needAddr) main = f.billing ? place(f.billing, '') : o.saved || place({}, '');
    accounts = emails.map(function (e) { return Object.assign({ email: e }, main); });
  } else {
    accounts = emails.map(function (e) { return Object.assign({ email: e }, o.needAddr ? place(by[e], e + ': ') : null); });
    main = accounts.filter(function (a) { return a.address; })[0] || null;
  }
  main = main || {};
  return { type: type, emails: emails, accounts: accounts, row: { purchaseType: type, accountEmail: emails.join(', '), billAddress: main.address || '', billCity: main.city || '', billPostal: main.postalCode || '',
    accountsJson: type === 'Individual' && accounts.some(function (a) { return a.address; }) ? JSON.stringify(accounts) : '' } };
}
/** Order columns for an order whose lines have a purchase type. Several lines: each account says which line and type it is. */
function purchaseRow_(buys, mails) {
  if (buys.length === 1 && buys[0].line === 0) return Object.assign({}, buys[0].pu.row, { accountEmail: mails.join(', ') });
  const all = []; buys.forEach(function (x) { x.pu.accounts.forEach(function (a) { all.push(Object.assign({ line: x.line, type: x.pu.type }, a)); }); });
  return Object.assign({}, buys[0].pu.row, { accountEmail: mails.join(', '), accountsJson: all.length ? JSON.stringify(all) : '' });
}
/** An order's accounts after its emails changed: known emails keep their billing address, a new one takes the order's own (Team orders keep none) */
function accountsFor_(r, emails) {
  if (!r.accountsJson || !emails.length) return '';
  const had = {}; companyAccounts_(findBy_(SHEETS.CUSTOMERS, 'cid', r.cid) || {}).concat(companyAccounts_(r)).forEach(function (a) { had[String(a.email).toLowerCase()] = a; });
  return JSON.stringify(emails.map(function (e) { const a = had[e] || {}; return { email: e, address: a.address || '', city: a.city || '', postalCode: a.postalCode || '' }; }));
}
/** New account emails of a company join its account cards with the next Sub-CID, and its email list. Others are left alone. */
function linkAccounts_(c, list) {
  if (!c || String(c.type) !== 'Company' || !list.length) return;
  const base = c.address && c.address !== cfg_().ADDRESS_NOT_NEEDED ? { address: c.address, city: c.city || '', postalCode: c.postalCode || '' } : { address: '', city: '', postalCode: '' };
  const acc = companyAccounts_(c).map(function (a) { return { email: a.email, address: a.address || '', city: a.city || '', postalCode: a.postalCode || '' }; });
  const mails = String(c.emails || '').split(/[\s,;]+/).filter(String), has = {}; acc.forEach(function (a) { has[String(a.email).toLowerCase()] = 1; });
  list.forEach(function (a) {
    // Registered without an address (it is asked for with the first ChatGPT / Claude order): keep the one this order gave
    if (has[a.email] && a.address) acc.forEach(function (x) { if (String(x.email).toLowerCase() === a.email && !x.address) { x.address = a.address; x.city = a.city; x.postalCode = a.postalCode; } });
    if (!has[a.email]) { has[a.email] = 1; acc.push(a.address ? { email: a.email, address: a.address, city: a.city, postalCode: a.postalCode } : Object.assign({ email: a.email }, base)); }
    if (mails.indexOf(a.email) < 0) mails.push(a.email);
  });
  updateRow_(SHEETS.CUSTOMERS, c.cid, { accountsJson: JSON.stringify(withSubCids_(acc, c.cid, c.name)), emails: mails.join(', ') });
}
function asAccounts_(emails) { return emails.map(function (e) { return { email: e }; }); }
/** Months a plan covers: saved months, else read from its name ("· 3 months", "1 year"), else 1. */
function planMonths_(v) {
  const n = num_(v && v.months); if (n > 0) return n;
  const s = String(v && v.name || '');
  if (/\b1\s*year\b|\b12\s*months?\b/i.test(s)) return 12;
  const mm = s.match(/(\d+)\s*months?/i); return mm ? Number(mm[1]) : 1;
}
function durationLabel_(m) { return m === 12 ? '1 year' : m + ' month' + (m > 1 ? 's' : ''); }

/**
 * Writes CONFIG.PRODUCT_CATALOG into the Products table once per CATALOG_REV: replaces those products' plans
 * (keeping a saved costing price when the plan name is the same), adds missing products, and makes them Live.
 * Other products are left alone. Runs on admin load and on the store's catalog call.
 */
function applyProductCatalog_() {
  const rev = CONFIG.CATALOG_REV;
  if (!rev || getProp_('CATALOG_REV') === rev) return false;
  withLock_(function () {
    if (getProp_('CATALOG_REV') === rev) return;
    const rows = readRows_(SHEETS.PRODUCTS).map(productView_);
    let n = maxNum_(readRows_(SHEETS.PRODUCTS), 'productId');
    CONFIG.PRODUCT_CATALOG.forEach(function (c) {
      const have = rows.filter(function (r) { return c.match.test(String(r.name || '').trim()); })[0];
      const old = have ? have.plans : [];
      const plans = c.plans.map(function (x) {
        const nm = x[0] + ' · ' + durationLabel_(x[1]);
        const prev = old.filter(function (o) { return o.name === nm; })[0] || {};
        const pl = { name: nm, type: x[0], months: x[1], price: x[2], cost: num_(prev.cost), costUsd: num_(prev.costUsd) };
        return Object.assign(pl, x[3] || {});
      });
      if (have) {
        const patch = { plansJson: JSON.stringify(plans), active: 'Yes' };
        if (c.rename) patch.name = c.name;
        updateRow_(SHEETS.PRODUCTS, have.productId, patch);
      } else {
        const ref = c.after && rows.filter(function (r) { return c.after.test(String(r.name || '').trim()); })[0];
        n++;
        appendRow_(SHEETS.PRODUCTS, { productId: 'PRD-' + String(n).padStart(4, '0'), name: c.name, category: c.category, description: '',
          image: '', url: c.url, plansJson: JSON.stringify(plans), active: 'Yes', sort: ref ? num_(ref.sort) + 0.5 : 99 });
      }
    });
    PropertiesService.getScriptProperties().setProperty('CATALOG_REV', rev);
    log_('system', 'CATALOG_UPDATE', 'Price list ' + rev + ' applied');
  });
  return true;
}

/** Adds missing catalog products once (hidden, no price) so you can price them and switch them on. */
function seedCatalog_() {
  const have = readRows_(SHEETS.PRODUCTS).map(function (r) { return String(r.name).toLowerCase(); });
  let n = maxNum_(readRows_(SHEETS.PRODUCTS), 'productId');
  CONFIG.CATALOG.forEach(function (c, i) {
    if (have.indexOf(c[0].toLowerCase()) >= 0) return;
    n++;
    appendRow_(SHEETS.PRODUCTS, { productId: 'PRD-' + String(n).padStart(4, '0'), name: c[0], category: c[1], description: '',
      image: '', url: c[2], active: 'No', sort: 10 + i,
      plansJson: JSON.stringify(c[3].map(function (v) { return { name: v, price: 0, cost: 0, costUsd: 0 }; })) });
  });
}

/** Adds sold / sales / profit (admin only) to each product, from invoice items with the same product name. */
function productStats_(products, invoices) {
  const cur = todayStr_().slice(0, 7), prev = prevMonth_(cur);
  const agg = {};
  const add = function (key, it, b) {
    const a = agg[key] = agg[key] || { sold: 0, sales: 0, cost: 0 };
    a.sold += it.addon ? 1 : lineQty_(it); a.sales += promoNet_(b, it); a.cost += num_(it.cost);
  };
  invoices.forEach(function (b) {
    const mo = String(b.date).slice(0, 7);
    b.items.forEach(function (it) {
      const k = String(it.service || '').toLowerCase();
      add(k, it, b);
      if (mo === cur) add(k + '|cur', it, b); else if (mo === prev) add(k + '|prev', it, b);
    });
  });
  const view = function (a, month) { a = a || { sold: 0, sales: 0, cost: 0 }; return { month: month, sold: a.sold, sales: round2_(a.sales), profit: round2_(a.sales - a.cost) }; };
  return products.map(function (p) {
    const k = String(p.name).toLowerCase(), a = view(agg[k], '');
    p.sold = a.sold; p.sales = a.sales; p.profit = a.profit;          // all-time (kept for older screens)
    p.cur = view(agg[k + '|cur'], cur); p.prev = view(agg[k + '|prev'], prev);
    return p;
  });
}

/* ===================== READY MAILS (pre-made accounts for 1-month plans) ===================== */
/*
 * Stored status is Available or Assigned. After the expiry date an assigned mail is shown as
 * "Expired" (grace period) for READY_MAIL_GRACE_DAYS days, then it is released automatically
 * (daily job + every dashboard load). Every release and renewal is kept in the row's history.
 */
const READY_MAIL_GRACE_DAYS = 7;

function readyMailHistory_(r) {
  try { const h = JSON.parse(r.historyJson || '[]'); return Array.isArray(h) ? h : []; } catch (e) { return []; }
}
/** History entry for the current assignment. event: Released / Not renewing / Auto-released / Renewed */
function readyMailHistoryWith_(r, event, by, extra) {
  const h = readyMailHistory_(r);
  h.unshift(Object.assign({ cid: r.cid, name: r.name, startDate: String(r.startDate || '').slice(0, 10),
    expiryDate: String(r.expiryDate || '').slice(0, 10), event: event, at: todayStr_(), by: by }, extra || {}));
  return JSON.stringify(h.slice(0, 50));
}
const READY_MAIL_FREE_ = { status: 'Available', cid: '', name: '', startDate: '', expiryDate: '', assignedBy: '' };

/** Frees every assigned mail whose grace period has ended. Returns how many were released. */
function autoReleaseReadyMails_(today) {
  let rows = [];
  try { rows = readRows_(SHEETS.READY_MAILS); } catch (e) { return 0; }
  let n = 0;
  rows.forEach(function (r) {
    if (r.status !== 'Assigned' || !r.cid || !r.expiryDate) return;
    const late = daysBetween_(String(r.expiryDate).slice(0, 10), today);
    if (late <= READY_MAIL_GRACE_DAYS) return;
    updateRow_(SHEETS.READY_MAILS, r.mailId, Object.assign({}, READY_MAIL_FREE_,
      { historyJson: readyMailHistoryWith_(r, 'Auto-released', 'system', { note: 'Not renewed within ' + READY_MAIL_GRACE_DAYS + ' days' }) }));
    log_('system', 'AUTO_RELEASE_READY_MAIL', r.mailId + ' from ' + r.cid);
    n++;
  });
  return n;
}

function readyMailsView_(today) {
  let rows = [];
  try { autoReleaseReadyMails_(today); rows = readRows_(SHEETS.READY_MAILS); } catch (e) { return []; }   // older sheets without the tab
  return rows.map(function (r) {
    const assigned = r.status === 'Assigned' && !!r.cid;
    const o = Object.assign({}, r, { status: assigned ? 'Assigned' : 'Available', history: readyMailHistory_(r) });
    delete o.historyJson;
    if (!assigned) { o.cid = ''; o.name = ''; o.startDate = ''; o.expiryDate = ''; o.daysLeft = null; }
    else o.daysLeft = r.expiryDate ? daysBetween_(today, String(r.expiryDate).slice(0, 10)) : null;
    o.view = assigned && o.daysLeft !== null && o.daysLeft < 0 ? 'Expired' : o.status;
    o.graceDay = o.view === 'Expired' ? -o.daysLeft : 0;               // Day N of 7
    o.graceDays = READY_MAIL_GRACE_DAYS;
    return o;
  });
}

function readyMailOf_(id) {
  return findBy_(SHEETS.READY_MAILS, 'mailId', String(id || '')) || fail_('Ready mail not found. Refresh and try again.');
}

/** Add a ready mail (always starts Available) or edit its address, password, notes and (when assigned) dates */
function adminSaveReadyMail(token, m) {
  const admin = requireAdmin_(token);
  m = m || {};
  const email = clean_(m.email).toLowerCase();
  if (!EMAIL_RX_.test(email)) throw new Error('Enter a valid email address.');
  const row = { email: email, password: String(m.password == null ? '' : m.password).trim().slice(0, 200), notes: clean_(m.notes) };
  return withLock_(function () {
    const rows = readRows_(SHEETS.READY_MAILS);
    if (rows.some(function (r) { return r.mailId !== m.mailId && String(r.email).toLowerCase() === email; })) {
      throw new Error(email + ' is already in Ready Mails.');
    }
    if (m.mailId) {
      const cur = readyMailOf_(m.mailId);
      if (cur.status === 'Assigned' && (m.startDate || m.expiryDate)) {
        const start = parseDate_(m.startDate) || fail_('Pick a start date.');
        const exp = parseDate_(m.expiryDate) || fail_('Pick an expiry date.');
        if (exp < start) throw new Error('Expiry date must be after the start date.');
        row.startDate = start; row.expiryDate = exp;
      }
      updateRow_(SHEETS.READY_MAILS, m.mailId, row);
      log_(admin, 'UPDATE_READY_MAIL', m.mailId + ' ' + email);
      return { mailId: m.mailId };
    }
    const id = nextId_(rows, 'mailId', 'RM-', 4);
    appendRow_(SHEETS.READY_MAILS, Object.assign({ mailId: id, status: 'Available', createdAt: new Date(), historyJson: '[]' }, row));
    log_(admin, 'ADD_READY_MAIL', id + ' ' + email);
    return { mailId: id };
  });
}

/** Give a ready mail to a customer for a period (default 1 month, set by the admin panel) */
function adminAssignReadyMail(token, id, cid, startDate, expiryDate) {
  const admin = requireAdmin_(token);
  const c = findBy_(SHEETS.CUSTOMERS, 'cid', String(cid || '')) || fail_('Select a customer.');
  const start = parseDate_(startDate) || fail_('Pick a start date.');
  const exp = parseDate_(expiryDate) || addMonths_(start, 1);
  if (exp < start) throw new Error('Expiry date must be after the start date.');
  return withLock_(function () {
    const m = readyMailOf_(id);
    if (m.status === 'Assigned' && m.cid) throw new Error(m.email + ' is already assigned to ' + (m.name || m.cid) + '. Release it first.');
    updateRow_(SHEETS.READY_MAILS, m.mailId, { status: 'Assigned', cid: c.cid, name: c.name, startDate: start, expiryDate: exp, assignedBy: admin });
    log_(admin, 'ASSIGN_READY_MAIL', m.mailId + ' → ' + c.cid);
    return { mailId: m.mailId };
  });
}

/** Customer renewed: new expiry (default +1 month from the current expiry), status back to Assigned */
function adminRenewReadyMail(token, id, expiryDate) {
  const admin = requireAdmin_(token);
  return withLock_(function () {
    const m = readyMailOf_(id);
    if (m.status !== 'Assigned' || !m.cid) throw new Error(m.email + ' is not assigned to anyone.');
    const oldExp = parseDate_(m.expiryDate);
    const exp = parseDate_(expiryDate) || addMonths_(oldExp || parseDate_(todayStr_()), 1);
    if (oldExp && exp <= oldExp) throw new Error('The new expiry date must be after ' + String(m.expiryDate).slice(0, 10) + '.');
    updateRow_(SHEETS.READY_MAILS, m.mailId, { status: 'Assigned', expiryDate: exp,
      historyJson: readyMailHistoryWith_(m, 'Renewed', admin, { newExpiry: Utilities.formatDate(exp, tz_(), 'yyyy-MM-dd') }) });
    log_(admin, 'RENEW_READY_MAIL', m.mailId + ' ' + m.cid);
    return { mailId: m.mailId };
  });
}

/** Free a ready mail again. reason: 'Released' (default) or 'Not renewing'. The assignment goes to the history. */
function adminReleaseReadyMail(token, id, reason) {
  const admin = requireAdmin_(token);
  const event = reason === 'Not renewing' ? 'Not renewing' : 'Released';
  return withLock_(function () {
    const m = readyMailOf_(id);
    const patch = Object.assign({}, READY_MAIL_FREE_);
    if (m.status === 'Assigned' && m.cid) patch.historyJson = readyMailHistoryWith_(m, event, admin);
    updateRow_(SHEETS.READY_MAILS, m.mailId, patch);
    log_(admin, event === 'Released' ? 'RELEASE_READY_MAIL' : 'NOT_RENEWING_READY_MAIL', m.mailId + (m.cid ? ' from ' + m.cid : ''));
    return true;
  });
}

function adminDeleteReadyMail(token, id) {
  const admin = requireAdmin_(token);
  id = String(id || '');
  readyMailOf_(id);
  withLock_(function () { deleteWhere_(SHEETS.READY_MAILS, function (r) { return r[0] === id; }); });
  log_(admin, 'DELETE_READY_MAIL', id);
  return true;
}

/* ===================== EXPENSES & PROFIT / LOSS ===================== */

function adminAddExpense(token, x) {
  const admin = requireAdmin_(token);
  x = x || {};
  const amount = num_(x.amount);
  if (amount <= 0) throw new Error('Enter an expense amount.');
  const category = clean_(x.category) || 'Other';
  return withLock_(function () {
    const id = nextId_(readRows_(SHEETS.EXPENSES), 'expenseId', 'EXP-', 5);
    appendRow_(SHEETS.EXPENSES, { expenseId: id, date: parseDate_(x.date) || parseDate_(todayStr_()), category: category,
      description: clean_(x.description), amount: amount, method: clean_(x.method), addedBy: admin });
    log_(admin, 'ADD_EXPENSE', id + ' ' + amount);
    return { expenseId: id };
  });
}

function adminDeleteExpense(token, id) {
  const admin = requireAdmin_(token);
  withLock_(function () { deleteWhere_(SHEETS.EXPENSES, function (r) { return r[0] === id; }); });
  log_(admin, 'DELETE_EXPENSE', id);
  return true;
}

function adminMonthlyReport(token, month) {
  requireAdmin_(token);
  return buildMonthReport_(month || todayStr_().slice(0, 7));
}

function adminEmailMonthlyReport(token, month) {
  const admin = requireAdmin_(token);
  emailMonthReport_(month || todayStr_().slice(0, 7));
  log_(admin, 'EMAIL_REPORT', month);
  return true;
}

/** Full P&L for one month ("yyyy-MM") */
function buildMonthReport_(month) {
  if (!/^\d{4}-\d{2}$/.test(String(month))) throw new Error('Bad month.');
  const inv = readRows_(SHEETS.BILLS).map(adminInvoice_).filter(function (b) { return String(b.date).slice(0, 7) === month; });
  const pays = readRows_(SHEETS.PAYMENTS).filter(function (p) { return String(p.date).slice(0, 7) === month; });
  const exps = readRows_(SHEETS.EXPENSES).filter(function (e) { return String(e.date).slice(0, 7) === month; });
  const newCustomers = readRows_(SHEETS.CUSTOMERS).filter(function (c) { return String(c.registeredAt).slice(0, 7) === month; }).length;

  const grossSales = sum_(inv, 'subtotal'), discounts = sum_(inv, 'discount');
  const netSales = round2_(grossSales - discounts), cost = sum_(inv, 'cost');
  const charges = sum_(inv, 'fee'), chargeCost = sum_(inv, 'feeCost'), chargeProfit = round2_(charges - chargeCost);
  const grossProfit = round2_(netSales - cost + chargeProfit), expenses = sum_(exps, 'amount');
  const netProfit = round2_(grossProfit - expenses);

  const svc = {};
  inv.forEach(function (b) {
    b.items.forEach(function (it) {
      const k = it.service;
      svc[k] = svc[k] || { service: k, qty: 0, sales: 0, cost: 0 };
      svc[k].qty += it.addon ? 1 : lineQty_(it); svc[k].sales += promoNet_(b, it); svc[k].cost += num_(it.cost);
    });
  });
  const byService = Object.keys(svc).map(function (k) {
    const r = svc[k]; r.sales = round2_(r.sales); r.cost = round2_(r.cost); r.profit = round2_(r.sales - r.cost); return r;
  }).sort(function (a, b) { return b.sales - a.sales; });

  const byMethod = {};
  pays.forEach(function (p) { const k = normalizePaymentMethod_(p.method) || p.method; byMethod[k] = round2_((byMethod[k] || 0) + num_(p.amount)); });
  const expByCat = {};
  exps.forEach(function (e) { expByCat[e.category] = round2_((expByCat[e.category] || 0) + num_(e.amount)); });

  return {
    month: month, label: monthLabel_(month),
    invoices: inv.length, newCustomers: newCustomers, itemsSold: byService.reduce(function (s, r) { return s + r.qty; }, 0),
    grossSales: grossSales, discounts: discounts, netSales: netSales, charges: charges, chargeCost: chargeCost, chargeProfit: chargeProfit, billed: sum_(inv, 'total'),
    cost: cost, grossProfit: grossProfit, expenses: expenses, netProfit: netProfit,
    margin: netSales ? round2_(netProfit / netSales * 100) : 0,
    collected: sum_(pays, 'amount'), outstanding: sum_(inv, 'due'),
    byService: byService,
    byMethod: Object.keys(byMethod).map(function (k) { return { method: k, amount: byMethod[k] }; }),
    expByCat: Object.keys(expByCat).map(function (k) { return { category: k, amount: expByCat[k] }; }),
    expenseList: exps.map(function (e) { e.amount = num_(e.amount); return e; }),
  };
}

function buildTrend_(invoices, today, n) {
  const exps = readRows_(SHEETS.EXPENSES);
  const out = [];
  let m = today.slice(0, 7);
  for (let i = 0; i < n; i++) {
    const mi = invoices.filter(function (b) { return String(b.date).slice(0, 7) === m; });
    const netSales = round2_(sum_(mi, 'subtotal') - sum_(mi, 'discount'));
    const cost = round2_(sum_(mi, 'cost') - sum_(mi, 'fee') + sum_(mi, 'feeCost'));
    const ex = sum_(exps.filter(function (e) { return String(e.date).slice(0, 7) === m; }), 'amount');
    out.unshift({ month: m, label: monthLabel_(m), netSales: netSales, cost: cost, expenses: ex,
                  netProfit: round2_(netSales - cost - ex) });
    m = prevMonth_(m);
  }
  return out;
}

function emailMonthReport_(month) {
  const r = buildMonthReport_(month);
  const to = notifyEmail_();
  if (!to) return;
  const pl = [['Gross sales', money_(r.grossSales)], ['Discounts', '− ' + money_(r.discounts)], ['Net sales', money_(r.netSales)],
    ['Cost of subscriptions', '− ' + money_(r.cost)],
    ['Payment charge profit (charged ' + money_(r.charges) + ' − cost ' + money_(r.chargeCost) + ')', money_(r.chargeProfit)],
    ['Gross profit', money_(r.grossProfit)],
    ['Operating expenses', '− ' + money_(r.expenses)], ['NET ' + (r.netProfit >= 0 ? 'PROFIT' : 'LOSS'), money_(r.netProfit)],
    ['Margin', r.margin + '%']];
  const other = [['Invoices', String(r.invoices)], ['Items sold', String(r.itemsSold)], ['New customers', String(r.newCustomers)],
    ['Cash collected this month', money_(r.collected)],
    ['Still due from this month\'s invoices', money_(r.outstanding)]];
  let html = '<h2 style="margin:0">Profit & Loss — ' + esc_(r.label) + '</h2><br>' + table_(pl) + '<br>' + table_(other);
  if (r.byService.length) html += '<h3>By service</h3>' + table_([['Service', 'Qty', 'Sales', 'Cost', 'Profit']].concat(
    r.byService.map(function (x) { return [x.service, String(x.qty), money_(x.sales), money_(x.cost), money_(x.profit)]; })), true);
  if (r.expByCat.length) html += '<h3>Expenses</h3>' + table_([['Category', 'Amount']].concat(
    r.expByCat.map(function (x) { return [x.category, money_(x.amount)]; })), true);
  MailApp.sendEmail({ to: to, name: CONFIG.BRAND + ' Bot',
    subject: CONFIG.BRAND + ' P&L ' + r.label + ': net ' + (r.netProfit >= 0 ? 'profit ' : 'loss ') + money_(Math.abs(r.netProfit)),
    htmlBody: wrapEmail_(html) });
}

function chargeText_(pct, flat) {
  return [num_(pct) ? num_(pct) + '%' : '', num_(flat) ? money_(flat) : ''].filter(String).join(' + ');
}

function paymentInfoLines_() {
  const seen = {};
  const lines = [];
  cfg_().PAYMENT_METHODS.forEach(function (m) {
    const k = m.label + '|' + m.account;
    if (seen[k] || !m.account) return;
    seen[k] = 1;
    const ch = chargeText_(m.fee, m.flat);
    lines.push(m.label + ': ' + m.account + (ch ? ' (+' + ch + ' ' + (m.note || 'charge') + ')' : ''));
  });
  if (CONFIG.PAYMENT_NOTE) lines.push(CONFIG.PAYMENT_NOTE);
  return lines;
}

function prevMonth_(m) {
  let y = +m.slice(0, 4), mo = +m.slice(5, 7) - 1;
  if (mo === 0) { mo = 12; y--; }
  return y + '-' + String(mo).padStart(2, '0');
}
function monthLabel_(m) {
  return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4);
}

/* ============================== HELPERS ============================== */

function calcTotals_(subtotal, discount, methodName) {
  subtotal = round2_(subtotal);
  discount = num_(discount);
  if (discount < 0 || discount > subtotal) throw new Error('Discount must be between 0 and the subtotal.');
  const m = methodByName_(methodName);
  if (!m) throw new Error('Select a payment method.');
  const base = round2_(subtotal - discount);
  const flat = num_(m.flat);
  const fee = round2_(base * m.fee / 100 + flat);
  const feeCost = round2_(base * num_(m.costPct) / 100 + num_(m.costFlat));
  return { subtotal: subtotal, discount: discount, method: m.name, feePct: m.fee, feeFlat: flat, fee: fee, feeCost: feeCost,
           total: round2_(base + fee) };
}

function adminInvoice_(r) {
  const o = Object.assign({}, r);
  ['subtotal', 'discount', 'feePct', 'feeFlat', 'fee', 'feeCost', 'total', 'paid', 'due', 'cost', 'profit', 'promoDiscount'].forEach(function (k) { o[k] = num_(o[k]); });
  try { o.items = JSON.parse(r.itemsJson || '[]'); } catch (e) { o.items = []; }
  delete o.itemsJson;
  return o;
}
/** Secret part of a company invoice's QR link. Invoice numbers can be guessed, so the full details (name, designation, emails) open only
 *  with this code (lib/verify-page.js, codeOk). The key must never change: printed QR codes depend on it. */
function verifyCode_(b) {
  let k = getProp_('VERIFY_LINK_KEY');
  if (!k) { k = Utilities.getUuid() + Utilities.getUuid(); PropertiesService.getScriptProperties().setProperty('VERIFY_LINK_KEY', k); }
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, k + '|' + b.invoiceId + '|' + b.cid)
    .map(function (x) { return ('0' + (x & 255).toString(16)).slice(-2); }).join('').slice(0, 24);
}
function publicInvoice_(r) {
  const o = adminInvoice_(r);
  delete o.createdBy; delete o.notes; delete o.cost; delete o.profit; delete o.promoCid; delete o.couponId;
  o.items = o.items.map(function (it) { return { service: it.service, plan: it.plan, months: it.months,
    startDate: it.startDate, expiryDate: it.expiryDate, price: it.price, addon: !!it.addon }; });
  return o;
}

function subView_(s, today) {
  const o = Object.assign({}, s);
  o.price = num_(s.price); o.cost = num_(s.cost);
  o.daysLeft = s.expiryDate ? daysBetween_(today, s.expiryDate) : null;
  o.state = s.status !== 'Active' ? s.status
    : o.daysLeft === null ? 'Active'
    : o.daysLeft < 0 ? 'Expired'
    : o.daysLeft <= CONFIG.EXPIRING_DAYS ? 'Expiring' : 'Active';
  return o;
}

function itemsText_(items) {
  return items.map(function (it) {
    return it.service + (it.plan ? ' (' + it.plan + ')' : '') + (it.days ? ' ×' + it.days + 'd' : it.months ? ' ×' + it.months + 'm' : '') +
      ' ' + money_(it.price);
  }).join('; ');
}

function addPayment_(invoiceId, cid, amount, method, trxId, admin) {
  const id = nextId_(readRows_(SHEETS.PAYMENTS), 'paymentId', 'PAY-', 5);
  appendRow_(SHEETS.PAYMENTS, { paymentId: id, date: new Date(), invoiceId: invoiceId, cid: cid,
    amount: round2_(amount), method: clean_(method), trxId: clean_(trxId), receivedBy: admin });
}

function getSS_() {
  return CONFIG.SHEET_ID ? SpreadsheetApp.openById(CONFIG.SHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
}
function sheet_(def) {
  const sh = getSS_().getSheetByName(def.name);
  if (!sh) throw new Error('Sheet "' + def.name + '" missing. Run setup() first.');
  return sh;
}
function tz_() { return getSS_().getSpreadsheetTimeZone() || Session.getScriptTimeZone(); }
function todayStr_() { return Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd'); }
function fmt_(d) { return Utilities.formatDate(d, tz_(), 'yyyy-MM-dd'); }

function readRows_(def) {
  const sh = sheet_(def);
  const last = sh.getLastRow();
  if (last < 2) return [];
  const tz = tz_();
  return sh.getRange(2, 1, last - 1, def.keys.length).getValues()
    .filter(function (r) { return r[0] !== ''; })
    .map(function (r) {
      const o = {};
      def.keys.forEach(function (k, i) {
        const v = r[i];
        o[k] = v instanceof Date
          ? Utilities.formatDate(v, tz, DATETIME_KEYS.indexOf(k) >= 0 ? 'yyyy-MM-dd HH:mm' : 'yyyy-MM-dd')
          : (typeof v === 'number' ? v : String(v));
      });
      return o;
    });
}
/** Writes any missing column titles (e.g. after a new column is added to SHEETS) without touching the data. */
function ensureHeaders_(def) {
  const sh = sheet_(def);
  const r = sh.getRange(1, 1, 1, def.headers.length);
  const cur = r.getValues()[0];
  if (cur.some(function (v, i) { return String(v) !== def.headers[i]; })) {
    r.setValues([def.headers]).setFontWeight('bold').setBackground('#111827').setFontColor('#ffffff');
  }
}
function findBy_(def, key, val) {
  return readRows_(def).filter(function (r) { return r[key] === val; })[0] || null;
}
function appendRow_(def, obj) {
  const vals = def.keys.map(function (k) { return obj[k] === undefined ? '' : obj[k]; });
  const sh = sheet_(def);
  if (!def.newestFirst) { sh.appendRow(vals); return; }
  // LIFO: insert directly under the header so the latest record is the first row
  sh.insertRowBefore(2);
  const r = sh.getRange(2, 1, 1, vals.length);
  r.setFontWeight('normal').setBackground(null).setFontColor(null);
  def.textCols.forEach(function (c) { sh.getRange(2, c).setNumberFormat('@'); });
  r.setValues([vals]);
}
function findRow_(sh, key) {
  const last = sh.getLastRow();
  if (last < 2) return 0;
  const ids = sh.getRange(2, 1, last - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(key)) return i + 2;
  return 0;
}
function updateRow_(def, key, patch) {
  const sh = sheet_(def);
  const row = findRow_(sh, key);
  if (!row) throw new Error('Record ' + key + ' not found.');
  const range = sh.getRange(row, 1, 1, def.keys.length);
  const vals = range.getValues()[0];
  def.keys.forEach(function (k, i) { if (patch[k] !== undefined) vals[i] = patch[k]; });
  range.setValues([vals]);
}
function deleteWhere_(def, test) {
  const sh = sheet_(def);
  const last = sh.getLastRow();
  if (last < 2) return;
  const vals = sh.getRange(2, 1, last - 1, def.keys.length).getValues();
  for (let i = vals.length - 1; i >= 0; i--) {
    if (test(vals[i].map(function (v) { return String(v); }))) sh.deleteRow(i + 2);
  }
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}
function fail_(msg) { throw new Error(msg); }

/*
 * Bangladesh-focused validation:
 *  - Name: Bangla or English letters, spaces, dot, hyphen, apostrophe (2–60 chars)
 *  - Phone: Bangladesh mobile 01[3-9]XXXXXXXX (also +880 / 880 forms)
 *  - Email: proper address
 *  - Postal code: 4 digits
 */
const NAME_RX_ = /^[A-Za-zঀ-৿][A-Za-zঀ-৿ .'\-]{1,59}$/;
const EMAIL_RX_ = /^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$/;
function validName_(n, label) {
  if (!NAME_RX_.test(n) || !/[A-Za-zঀ-৿]{2}/.test(n)) throw new Error((label || 'Name') + ': use letters only (Bangla or English), at least 2.');
  return n;
}
function validBdPhone_(p, label) {
  const d = normalizePhone_(p);
  if (!/^8801[3-9]\d{8}$/.test(d)) throw new Error((label || 'Phone') + ': enter a valid Bangladesh mobile number (01XXXXXXXXX).');
  return d;
}

function validateCustomer_(f, opts) {
  opts = opts || {};
  const type = f.type === 'Company' ? 'Company' : 'Individual';
  const name = clean_(f.name).replace(/\s+/g, ' ');
  const email = clean_(f.email).toLowerCase();
  const address = clean_(f.address), city = clean_(f.city), postalCode = clean_(f.postalCode);
  const pm = normalizePaymentMethod_(clean_(f.paymentMethod));
  const gender = ['Male', 'Female', 'Other'].indexOf(f.gender) >= 0 ? f.gender : '';
  let repName = '', emails = '';
  if (type === 'Company') {
    if (name.length < 2) throw new Error('Company name is required.');
    repName = validName_(clean_(f.repName).replace(/\s+/g, ' '), 'Representative name');
    const list = String(f.emails || f.email || '').split(/[\s,;]+/).map(function (e) { return e.trim().toLowerCase(); }).filter(String);
    if (!list.length) throw new Error('Add at least one email for the company.');
    list.forEach(function (e) { if (!EMAIL_RX_.test(e)) throw new Error('Not a valid email: ' + e); });
    emails = list.join(', ');
  } else {
    validName_(name);
    if (!EMAIL_RX_.test(email)) throw new Error('Enter a valid email address.');
  }
  // WhatsApp is optional for customers added by an admin (opts.optionalPhone); public sign-up still needs it.
  const whatsapp = opts.optionalPhone && !clean_(f.whatsapp) ? ''
    : validBdPhone_(f.whatsapp, type === 'Company' ? 'Representative WhatsApp' : 'WhatsApp');
  if (opts.requireAddress) {
    if (address.length < 5) throw new Error('Billing address is required for ChatGPT / Claude.');
    if (!city) throw new Error('City is required.');
    if (!/^\d{4}$/.test(postalCode)) throw new Error('Postal code must be 4 digits (e.g. 4100).');
  } else if (postalCode && postalCode !== cfg_().ADDRESS_NOT_NEEDED && !/^\d{4}$/.test(postalCode)) {
    throw new Error('Postal code must be 4 digits (e.g. 4100).');
  }
  if (pm && !methodByName_(pm)) throw new Error('Select a payment method.');
  const messenger = validMessenger_(f.messenger);
  const occupation = OCCUPATIONS_.indexOf(f.occupation) >= 0 ? f.occupation : '';
  const avatar = validAvatar_(f.avatar, gender);
  return { occupation: occupation, avatar: avatar, name: name, whatsapp: whatsapp, email: type === 'Company' ? emails.split(', ')[0] : email, address: address, city: city,
           postalCode: postalCode, paymentMethod: pm, gender: gender, type: type, repName: repName, emails: emails, messenger: messenger };
}

/** Messenger chat link (https://m.me/…) from a saved link, username or numeric ID; '' if none. */
function msgrUrl_(v) {
  let s = String(v || '').trim().replace(/^@/, '');
  if (!s) return '';
  if (/^(www\.|web\.|m\.)?(m\.me|facebook\.com|fb\.com|messenger\.com)\//i.test(s)) s = 'https://' + s;
  if (!/^https?:\/\//i.test(s)) return 'https://m.me/' + encodeURIComponent(s);
  const id = s.match(/[?&]id=(\d+)/);
  if (id) return 'https://m.me/' + id[1];
  const m = s.match(/^https?:\/\/(?:[a-z0-9-]+\.)*(facebook\.com|fb\.com|m\.me|messenger\.com)\/(?:t\/)?([^/?#]+)/i);
  if (!m) return '';
  return /^m\.me$/i.test(m[1]) || /messenger\.com/i.test(m[1]) ? s : 'https://m.me/' + m[2];
}

/** Facebook / Messenger contact: a facebook.com / m.me / messenger.com link, a username or a numeric ID. Empty is allowed. */
function validMessenger_(v) {
  let s = clean_(v).replace(/^@/, '');
  if (!s) return '';
  if (/^(www\.|web\.|m\.)?(m\.me|facebook\.com|fb\.com|messenger\.com)\//i.test(s)) s = 'https://' + s;   // "m.me/name" → https://m.me/name
  if (/^https?:\/\//i.test(s)) {
    if (!/^https?:\/\/([a-z0-9-]+\.)*(facebook\.com|fb\.com|m\.me|messenger\.com)\//i.test(s)) {
      throw new Error('Messenger must be a facebook.com, m.me or messenger.com link, or a Facebook username / ID.');
    }
    return s;
  }
  if (!/^[A-Za-z0-9.]{3,80}$/.test(s)) throw new Error('Messenger must be a facebook.com, m.me or messenger.com link, or a Facebook username / ID.');
  return s;
}

/** 017XXXXXXXX → 88017XXXXXXXX ; strips +, spaces, dashes */
function normalizePhone_(p) {
  let d = String(p || '').replace(/\D/g, '');
  if (d.indexOf('00') === 0) d = d.slice(2);
  if (/^01\d{9}$/.test(d)) d = '88' + d;
  return d;
}
/** New CID: CID-<YY><NN><M>  e.g. CID-2601J. NN counts up through the year (01, 02 … 99, 100 …). */
function nextCid_(rows) {
  const now = new Date();
  const yy = Utilities.formatDate(now, tz_(), 'yy');
  const month = +Utilities.formatDate(now, tz_(), 'M');
  let max = parseInt(getProp_('CID_FLOOR_' + yy), 10) || 0;   // numbers of auto-deleted accounts are never reused
  rows.forEach(function (r) {
    const m = cidKey_(r.cid).match(/^(\d{2})(\d+)[A-Z]$/);
    if (m && m[1] === yy) max = Math.max(max, parseInt(m[2], 10));
  });
  return CONFIG.CID_PREFIX + yy + String(max + 1).padStart(2, '0') + 'JFMAMJJASOND'[month - 1];
}
function cidKey_(c) { return String(c || '').toUpperCase().replace(/^\s*CID/, '').replace(/[^A-Z0-9]/g, ''); }
/** Accepts "CID-2601J", "cid 2601j", "2601J", "2601" → the stored CID (or a normalised guess) */
function normCid_(c) {
  const k = cidKey_(c);
  if (!k) return '';
  const rows = readRows_(SHEETS.CUSTOMERS);
  const hit = rows.filter(function (r) { return cidKey_(r.cid) === k; })[0] ||
    rows.filter(function (r) { const rk = cidKey_(r.cid); return /[A-Z]$/.test(rk) && rk.slice(0, -1) === k; })[0];
  return hit ? hit.cid : CONFIG.CID_PREFIX + k;
}
function maxNum_(rows, key) {
  let max = 0;
  rows.forEach(function (r) {
    if (/DEMO/i.test(String(r[key]))) return;   // demo IDs (INV-DEMO-001 …) never move the real number sequences
    const n = parseInt(String(r[key]).replace(/\D/g, ''), 10); if (n > max) max = n;
  });
  return max;
}
function nextId_(rows, key, prefix, pad) { return prefix + String(maxNum_(rows, key) + 1).padStart(pad, '0'); }

function statusOf_(total, paid) { return paid >= total ? 'Paid' : (paid > 0 ? 'Partial' : 'Unpaid'); }

/** Trims text and blocks spreadsheet formula injection */
function clean_(v) {
  let s = String(v === undefined || v === null ? '' : v).trim().slice(0, 500);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}
function num_(v) { const n = parseFloat(v); return isFinite(n) ? round2_(n) : 0; }
function round2_(n) { return Math.round(n * 100) / 100; }
function sum_(arr, k) { return round2_(arr.reduce(function (s, x) { return s + num_(x[k]); }, 0)); }
function money_(n) { return CONFIG.CURRENCY + num_(n).toLocaleString('en-US', { maximumFractionDigits: 2 }); }
function byDesc_(k) { return function (a, b) { return String(b[k]).localeCompare(String(a[k])); }; }
function esc_(s) {
  return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function parseDate_(s) {
  const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
}
function daysBetween_(a, b) {
  const x = String(a).split('-'), y = String(b).split('-');
  return Math.round((Date.UTC(+y[0], +y[1] - 1, +y[2]) - Date.UTC(+x[0], +x[1] - 1, +x[2])) / 864e5);
}
/** Every month is exactly 30 days (MONTH_DAYS): a 1-month plan from 20 Dec ends 19 Jan, 3 months = 90 days. */
const MONTH_DAYS = 30;
function addMonths_(d, months) {
  const r = new Date(d.getTime());
  r.setDate(r.getDate() + Math.round(num_(months) * MONTH_DAYS));
  return r;
}

function maskPhone_(p) { p = String(p || ''); return p.length > 4 ? '•••••••' + p.slice(-4) : p; }
function maskEmail_(e) { e = String(e || ''); const at = e.indexOf('@'); return at > 1 ? e[0] + '•••' + e.slice(at) : e; }

function hash_(pw, salt) {
  let bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '|' + pw, Utilities.Charset.UTF_8);
  const saltBytes = Utilities.newBlob(salt).getBytes();
  for (let i = 0; i < 500; i++) {
    bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes.concat(saltBytes));
  }
  return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}
function createAdmin_(id, pw) {
  const salt = Utilities.getUuid();
  const first = !readRows_(SHEETS.ADMINS).length;
  appendRow_(SHEETS.ADMINS, { id: id, hash: hash_(pw, salt), salt: salt, createdAt: new Date(),
    name: first ? cfg_().OWNER_NAME : id, phone: first ? CONFIG.WHATSAPP_BUSINESS : '', email: '', role: first ? 'Main' : 'Admin' });
}
function requireAdmin_(token) {
  const id = token ? CacheService.getScriptCache().get('S_' + token) : null;
  if (!id) throw new Error('SESSION_EXPIRED');
  return id;
}
function log_(actor, action, details) {
  try { appendRow_(SHEETS.LOG, { time: new Date(), actor: actor, action: action, details: clean_(details) }); } catch (e) {}
}

/* ============================= DEMO DATA (Settings → Demo data) =============================
 * Seed: 40 individual customers (CID-DEMO01–40), 10 companies (CID-COMP01–10) and ~70 linked orders that touch every
 * feature: all products / plans, Active, Expiring (0–3 days), Expired, 1/3/6/12-month plans, Bank / bKash / MFS,
 * Paid / Partial / Unpaid, Website / WhatsApp / Facebook, 15 orders live on #live + 10 waiting in Pending Live,
 * company requests with no invoice (3 invoiced). Every row carries isDemo = 'true' and a DEMO id
 * (INV-DEMO-001, OID-DEMO-001, REQ-DEMO-001, SUB-DEMO-001, PAY-DEMO-001), so real number sequences never move.
 * Written straight to the tables: no emails, no notifications to customers. Reminder emails skip demo customers.
 * Clear: deletes ONLY rows with isDemo = 'true', plus rows that belong to a flagged demo customer
 * (CID-DEMOnn / CID-COMPnn, e.g. an invoice an admin made for one while testing). Nothing else is touched.
 */
const DEMO_CID_RX_ = /^CID-(DEMO|COMP)\d{2}$/;
const DEMO_TABLES_ = ['CUSTOMERS', 'BILLS', 'PAYMENTS', 'SUBS', 'REQUESTS'];
function isDemoRow_(r) { return !!r && String(r.isDemo) === 'true'; }
function demoCids_() {
  const out = {};
  readRows_(SHEETS.CUSTOMERS).forEach(function (c) { if (isDemoRow_(c) && DEMO_CID_RX_.test(String(c.cid))) out[c.cid] = 1; });
  return out;
}
/** What is loaded now: demo rows per table */
function demoCounts_() {
  const cids = demoCids_(), out = {};
  DEMO_TABLES_.concat(['REVIEWS']).forEach(function (K) {
    out[K] = readRows_(SHEETS[K]).filter(function (r) { return isDemoRow_(r) || (K !== 'CUSTOMERS' && cids[r.cid] === 1); }).length;
  });
  return { users: out.CUSTOMERS, invoices: out.BILLS, payments: out.PAYMENTS, subscriptions: out.SUBS, orders: out.REQUESTS, reviews: out.REVIEWS,
           seeded: out.CUSTOMERS + out.BILLS + out.REQUESTS > 0 };
}
function adminDemoStatus(token) { requireAdmin_(token); return demoCounts_(); }

const DEMO_PEOPLE_ = [
  ['Tanvir Ahmed', 'Male'], ['Nusrat Jahan', 'Female'], ['Rakibul Hasan', 'Male'], ['Farzana Akter', 'Female'], ['Mahmudul Islam', 'Male'],
  ['Sadia Rahman', 'Female'], ['Arif Hossain', 'Male'], ['Tasnim Chowdhury', 'Female'], ['Shakil Mahmud', 'Male'], ['Mehjabin Sultana', 'Female'],
  ['Imran Kabir', 'Male'], ['Lamia Haque', 'Female'], ['Sabbir Rahman', 'Male'], ['Jannatul Ferdous', 'Female'], ['Fahim Shahriar', 'Male'],
  ['Anika Tabassum', 'Female'], ['Rafsan Jani', 'Male'], ['Sumaiya Islam', 'Female'], ['Nafis Iqbal', 'Male'], ['Tahmina Begum', 'Female'],
  ['Asif Mahmud', 'Male'], ['Raisa Karim', 'Female'], ['Zubair Hasan', 'Male'], ['Ishrat Jahan', 'Female'], ['Mehedi Hasan', 'Male'],
  ['Afsana Mimi', 'Female'], ['Shahriar Nafees', 'Male'], ['Rumana Akter', 'Female'], ['Tawsif Rahman', 'Male'], ['Nabila Noor', 'Female'],
  ['Saiful Islam', 'Male'], ['Sharmin Sultana', 'Female'], ['Ridwan Chowdhury', 'Male'], ['Maliha Rahman', 'Female'], ['Ashraful Alam', 'Male'],
  ['Fariha Hossain', 'Female'], ['Kamrul Hasan', 'Male'], ['Sanjida Akter', 'Female'], ['Mushfiqur Rahim', 'Male'], ['Tania Sultana', 'Female'],
];
const DEMO_CITIES_ = [['House 12, Road 7, Dhanmondi', 'Dhaka', '1205'], ['Flat 4B, Road 11, Banani', 'Dhaka', '1213'],
  ['House 45, Sector 7, Uttara', 'Dhaka', '1230'], ['32 CDA Avenue, GEC Circle', 'Chattogram', '4000'], ['Zindabazar, Lamabazar Road', 'Sylhet', '3100'],
  ['Shaheb Bazar, Boalia', 'Rajshahi', '6100'], ['KDA Avenue, Sonadanga', 'Khulna', '9100'], ['House 8, Mirpur DOHS', 'Dhaka', '1216']];
/** [name, representative, Pro sell/cost, Max sell/cost, Team sell/cost per seat] */
const DEMO_COMPANIES_ = [
  ['Apex Tech BD', 'Rashed Khan', 2650, 2500, 14100, 13400, 3300, 3050], ['Dhaka Digital Labs', 'Sohel Rana', 2600, 2480, 14000, 13350, 3250, 3000],
  ['Nova Creative Studio', 'Priya Saha', 2700, 2500, 14300, 13500, 3335, 3080], ['Bengal Bytes Ltd', 'Mizanur Rahman', 2620, 2490, 14050, 13380, 3280, 3020],
  ['Padma Soft Solutions', 'Nazmul Huda', 2680, 2500, 14200, 13450, 3310, 3060], ['Meghna Media House', 'Shirin Akhter', 2710, 2500, 14350, 13500, 3335, 3100],
  ['Karnaphuli Logistics', 'Jahid Hasan', 2640, 2495, 14150, 13420, 3290, 3040], ['Sundarban Analytics', 'Tamanna Rahman', 2590, 2470, 13950, 13300, 3240, 2990],
  ['Shapla Designworks', 'Kazi Faisal', 2690, 2500, 14250, 13480, 3320, 3070], ['Jamuna Cloud Systems', 'Anisur Rahman', 2660, 2500, 14180, 13440, 3300, 3050],
];
/** Catalog fallback when a product isn't in the Products table: [key, catalog matcher, product name] */
const DEMO_PRODUCTS_ = { claude: /^claude$/i, team: /^claude team$/i, gpt: /^chatgpt$/i, netflix: /^netflix$/i, prime: /^amazon prime/i,
  spotify: /^spotify/i, eleven: /^elevenlabs$/i, gemini: /^(gemini|google ai plus)/i, youtube: /^youtube premium$/i };
/**
 * Individual orders: [customer no., product, plan, months, days ago it started, method, pay, source, kind, extra]
 * kind: L = Done + live on #live, P = Done, waiting in Pending Live, H = earlier order (invoice only, before order tracking),
 *       Q = website checkout still Processing (no invoice yet). pay: paid | partial | unpaid.
 * Expiry = start + 30 × months, so "days ago" sets the state: 27–30 → Expiring (3–0 days left), 31+ on a 1-month plan → Expired.
 */
const DEMO_ORDERS_ = [
  [1, 'claude', 'Pro', 1, 3, 'bKash', 'paid', 'Website', 'L'],
  [2, 'gpt', 'GPT Plus', 1, 5, 'Bank', 'paid', 'WhatsApp', 'L'],
  [3, 'netflix', 'Single Screen', 1, 28, 'bKash', 'paid', 'Facebook', 'L'],
  [4, 'spotify', 'Student', 1, 2, 'Bank', 'paid', 'Website', 'L'],
  [5, 'eleven', 'Creator', 1, 6, 'bKash', 'paid', 'WhatsApp', 'L'],
  [6, 'gemini', 'Google AI Pro (Shared)', 1, 10, 'Bank', 'paid', 'Facebook', 'L'],
  [7, 'prime', 'Prime Video', 3, 20, 'Bank', 'paid', 'WhatsApp', 'L'],
  [8, 'claude', 'Max (5x)', 1, 8, 'Bank', 'paid', 'Website', 'L', { discount: 175 }],
  [9, 'team', 'Team (per seat)', 1, 4, 'Bank', 'paid', 'WhatsApp', 'L', { qty: 3 }],
  [10, 'spotify', 'Family', 1, 12, 'bKash', 'paid', 'Facebook', 'L'],
  [11, 'netflix', 'TV', 1, 29, 'Bank', 'paid', 'WhatsApp', 'L'],
  [12, 'gpt', 'GPT Go', 1, 1, 'bKash', 'paid', 'Website', 'L'],
  [13, 'youtube', 'Individual', 1, 15, 'Bank', 'paid', 'Facebook', 'L'],
  [14, 'gemini', 'Google AI Plus', 1, 30, 'bKash', 'paid', 'WhatsApp', 'L'],
  [15, 'eleven', 'Starter', 1, 7, 'Bank', 'unpaid', 'WhatsApp', 'P'],
  [16, 'claude', 'Ultra (20x)', 1, 9, 'bKash', 'partial', 'Website', 'P'],
  [17, 'netflix', 'Full Account', 1, 27, 'Bank', 'unpaid', 'Facebook', 'P', { price: 1200, cost: 950 }],
  [18, 'spotify', 'Duo', 1, 11, 'Bank', 'paid', 'WhatsApp', 'P'],
  [19, 'prime', 'Prime Video', 6, 40, 'bKash', 'paid', 'Website', 'P'],
  [20, 'gemini', 'Google AI Ultra 5x', 1, 14, 'Bank', 'paid', 'WhatsApp', 'P', { discount: 400 }],
  [21, 'eleven', 'Pro', 1, 3, 'Bank', 'partial', 'Facebook', 'P'],
  [22, 'gpt', 'GPT Plus', 1, 2, 'bKash', 'unpaid', 'Website', 'P'],
  [23, 'netflix', 'Single Screen', 12, 60, 'Bank', 'paid', '', 'H'],
  [24, 'spotify', 'Individual', 1, 35, 'bKash', 'paid', '', 'H'],
  [25, 'prime', 'Prime Video', 1, 32, 'Bank', 'paid', '', 'H'],
  [26, 'claude', 'Pro', 1, 31, 'Bank', 'paid', '', 'H'],
  [27, 'youtube', 'Student', 1, 45, 'bKash', 'paid', '', 'H'],
  [28, 'gemini', 'Google AI Ultra 20x', 1, 33, 'Bank', 'paid', '', 'H', { price: 21000, cost: 19500 }],
  [29, 'netflix', 'TV', 3, 50, 'bKash', 'paid', '', 'H'],
  [30, 'gpt', 'GPT Go', 1, 38, 'Bank', 'unpaid', '', 'H'],
  [31, 'eleven', 'Starter', 1, 55, 'Bank', 'paid', '', 'H'],
  [32, 'spotify', 'Student', 12, 90, 'Bank', 'paid', '', 'H'],
  [33, 'youtube', 'Family', 6, 70, 'bKash', 'paid', '', 'H'],
  [34, 'prime', 'Prime Video', 1, 29, 'Bank', 'paid', '', 'H'],
  [35, 'claude', 'Pro', 1, 26, 'bKash', 'paid', '', 'H'],
  [36, 'netflix', 'Single Screen', 1, 31, 'bKash', 'unpaid', '', 'H'],
  [37, 'gemini', 'Google AI Pro (Personal)', 1, 20, 'Bank', 'paid', '', 'H'],
  [38, 'spotify', 'Duo', 3, 100, 'Bank', 'paid', '', 'H'],
  [39, 'youtube', 'Two-person', 1, 18, 'Bank', 'partial', '', 'H'],
  [40, 'eleven', 'Creator', 1, 42, 'bKash', 'paid', '', 'H'],
  [3, 'netflix', 'Single Screen', 1, 58, 'Bank', 'paid', '', 'H', { renewed: true }],
  [1, 'claude', 'Pro', 1, 33, 'bKash', 'paid', '', 'H', { renewed: true }],
  [8, 'claude', 'Pro', 1, 65, 'Bank', 'paid', '', 'H'],
  [2, 'spotify', 'Student', 1, 0, 'bKash', '', 'Website', 'Q'],
  [9, 'gpt', 'GPT Plus', 1, 0, 'Bank', '', 'Website', 'Q'],
  [20, 'netflix', 'TV', 1, 1, 'bKash', '', 'Website', 'Q'],
  [33, 'eleven', 'Starter', 1, 1, 'Bank', '', 'Website', 'Q'],
];
/** Company requests per company: [product, plan, method Bank|MFS, Paid|Unpaid, days ago, emails, Done?, live?] */
const DEMO_CO_ORDERS_ = [
  [['claude', 'pro', 'Bank', 'Paid', 40, 1], ['gpt', 'GPT Plus', 'MFS', 'Paid', 12, 1, 'done', true]],
  [['claude', 'pro', 'MFS', 'Paid', 35, 2], ['netflix', 'Single Screen', 'Bank', 'Unpaid', 20, 1], ['claude', 'team', 'Bank', 'Paid', 6, 2, 'done']],
  [['gpt', 'GPT Plus', 'Bank', 'Paid', 25, 1], ['claude', 'pro', 'Bank', 'Unpaid', 4, 1, 'done']],
  [['claude', 'pro', 'MFS', 'Unpaid', 18, 1], ['netflix', 'TV', 'MFS', 'Paid', 9, 1], ['gpt', 'GPT Plus', 'Bank', 'Paid', 2, 1]],
  [['claude', 'max', 'Bank', 'Paid', 28, 1], ['netflix', 'Single Screen', 'Bank', 'Paid', 3, 2]],
  [['claude', 'pro', 'Bank', 'Paid', 50, 1], ['gpt', 'GPT Plus', 'MFS', 'Unpaid', 22, 1], ['claude', 'pro', 'MFS', 'Paid', 1, 1]],
  [['netflix', 'TV', 'Bank', 'Unpaid', 15, 1], ['claude', 'pro', 'Bank', 'Paid', 5, 1]],
  [['claude', 'pro', 'Bank', 'Paid', 33, 1], ['gpt', 'GPT Plus', 'Bank', 'Paid', 16, 2], ['netflix', 'Single Screen', 'MFS', 'Unpaid', 8, 1]],
  [['gpt', 'GPT Plus', 'MFS', 'Paid', 26, 1], ['claude', 'pro', 'Bank', 'Unpaid', 10, 1]],
  [['claude', 'pro', 'Bank', 'Paid', 44, 1], ['claude', 'max', 'MFS', 'Paid', 13, 1], ['netflix', 'TV', 'Bank', 'Paid', 2, 1]],
];

/** Main admin: load the demo users and orders (refused if demo data is already there, so it never duplicates). */
function adminSeedDemo(token) {
  const admin = requireMain_(token);
  try { applyProductCatalog_(); } catch (e) {}
  return withLock_(function () {
    const was = demoCounts_();
    if (was.seeded) return Object.assign({ already: true }, was);
    const taken = {};
    readRows_(SHEETS.CUSTOMERS).forEach(function (c) { taken[c.cid] = 1; });
    for (let i = 1; i <= 40; i++) if (taken['CID-DEMO' + ('0' + i).slice(-2)]) fail_('CID-DEMO' + ('0' + i).slice(-2) + ' already exists as a real customer. Nothing was added.');
    for (let i = 1; i <= 10; i++) if (taken['CID-COMP' + ('0' + i).slice(-2)]) fail_('CID-COMP' + ('0' + i).slice(-2) + ' already exists as a real customer. Nothing was added.');
    seedDemo_(admin);
    const now = demoCounts_();
    log_(admin, 'DEMO_SEED', now.users + ' demo users, ' + now.orders + ' orders, ' + now.invoices + ' invoices');
    return now;
  });
}

/** Main admin: delete every demo row (isDemo = 'true') and anything that belongs to a demo customer. Real data stays. */
function adminClearDemo(token) {
  const admin = requireMain_(token);
  return withLock_(function () {
    const cids = demoCids_(), before = demoCounts_();
    const ownedBy = function (def) {
      const iDemo = def.keys.indexOf('isDemo'), iCid = def.keys.indexOf('cid');
      return function (r) { return (iDemo >= 0 && r[iDemo] === 'true') || (iCid >= 0 && cids[r[iCid]] === 1); };
    };
    ['BILLS', 'PAYMENTS', 'SUBS', 'REQUESTS', 'REVIEWS', 'RENEWALS'].forEach(function (K) { deleteWhere_(SHEETS[K], ownedBy(SHEETS[K])); });
    const iDemo = SHEETS.CUSTOMERS.keys.indexOf('isDemo');
    deleteWhere_(SHEETS.CUSTOMERS, function (r) { return r[iDemo] === 'true'; });
    const list = Object.keys(cids);
    if (list.length) purgeLogFor_(list);
    const cache = CacheService.getScriptCache();
    list.forEach(function (cid) { cache.remove('REQ_' + cid); cache.remove('REV_' + cid); cache.remove('CORQ_' + cid); });
    log_(admin, 'DEMO_CLEAR', before.users + ' demo users, ' + before.orders + ' orders, ' + before.invoices + ' invoices removed');
    return Object.assign({ removed: before }, demoCounts_());
  });
}

function seedDemo_(admin) {
  const today = todayStr_();
  const off = nowWallMs_() - Date.now();                       // wall clock (store time zone) − UTC
  const pad3 = function (n) { return ('00' + n).slice(-3); };
  const two = function (n) { return ('0' + n).slice(-2); };
  const at = function (ago, i) {                              // 'yyyy-MM-dd HH:mm', a believable hour, never in the future
    const d = addDaysStr_(today, -ago);
    let h = 10 + (i * 7) % 12, m = (i * 13) % 60;
    if (ago <= 0) {
      const nowW = new Date(nowWallMs_()); const nh = nowW.getUTCHours();
      h = Math.max(0, Math.min(h, nh - 1)); if (nh === 0) { h = 0; m = 0; }
    }
    return d + ' ' + two(h) + ':' + two(m);
  };
  const iso = function (wall) { return new Date(wallMs_(wall) - off).toISOString(); };
  const products = readRows_(SHEETS.PRODUCTS).map(productView_);
  const product = function (key) {
    const rx = DEMO_PRODUCTS_[key];
    const row = products.filter(function (p) { return rx.test(p.name); })[0];
    const cat = CONFIG.PRODUCT_CATALOG.filter(function (c) { return c.match.toString() === rx.toString() || rx.test(c.name); })[0] || {};
    return row || { productId: '', name: cat.name || key, plans: (cat.plans || []).map(function (p) {
      return Object.assign({ name: p[0], months: p[1], price: p[2] }, p[3] || {}); }) };
  };
  const planOf = function (p, name, months) {
    const all = (p.plans || []).filter(function (x) { return (x.type || String(x.name).split(' · ')[0]) === name || x.name === name; });
    return all.filter(function (x) { return planMonths_(x) === months; })[0] || all[0] || {};
  };
  const price1 = function (p, name, months) {               // selling + costing price for `months` from the catalog plan
    const pl = planOf(p, name, months), m = planMonths_(pl) || 1;
    const k = months / m;
    const price = round2_(num_(pl.price) * k), cost = num_(pl.cost) > 0 ? round2_(num_(pl.cost) * k) : round2_(Math.round(price * 0.82));
    return { price: price, cost: cost };
  };

  /* ---------- 40 individual customers ---------- */
  const PFX = ['017', '018', '019', '016', '015', '013'];
  const OCC = ['Student', 'Job Holder', 'Self-Employed'];
  const custs = DEMO_PEOPLE_.map(function (p, i) {
    const n = i + 1, cid = 'CID-DEMO' + two(n);
    const local = PFX[i % PFX.length] + String(10000000 + ((n * 7919 + 123457) % 89999999)).slice(-8);
    // Most numbers stored normalised (8801…); a few as +880… and a few as 01… to test phone normalisation on login
    const whatsapp = n % 13 === 3 ? '+88' + local : n % 13 === 7 ? local : '88' + local;
    const parts = p[0].toLowerCase().split(' ');
    const ord = DEMO_ORDERS_.filter(function (o) { return o[0] === n; });
    const needAddr = ord.some(function (o) { return ['claude', 'team', 'gpt'].indexOf(o[1]) >= 0; });
    const a = DEMO_CITIES_[i % DEMO_CITIES_.length];
    const firstAgo = Math.max.apply(null, ord.map(function (o) { return o[4]; }).concat([0]));
    return { cid: cid, name: p[0], whatsapp: whatsapp, email: parts.join('.') + (n % 4 === 0 ? n : '') + '@example.com',
      product: ord.length ? product(ord[0][1]).name : '', address: needAddr ? a[0] : cfg_().ADDRESS_NOT_NEEDED,
      city: needAddr ? a[1] : cfg_().ADDRESS_NOT_NEEDED, postalCode: needAddr ? a[2] : cfg_().ADDRESS_NOT_NEEDED,
      paymentMethod: ord.length ? ord[0][5] : 'Bank', registeredAt: at(firstAgo + 2 + (i % 5), i), status: 'Active',
      notes: 'Demo account', gender: p[1], type: 'Individual', occupation: OCC[i % 3],
      messenger: n % 3 === 0 ? 'https://m.me/' + parts.join('.') + '.demo' : '', avatar: avatarFor_(p[1], cid), isDemo: 'true' };
  });

  /* ---------- 10 companies ---------- */
  const comps = DEMO_COMPANIES_.map(function (co, i) {
    const n = i + 1, cid = 'CID-COMP' + two(n);
    const slug = co[0].toLowerCase().replace(/[^a-z]+/g, '');
    const local = PFX[(i + 2) % PFX.length] + String(20000000 + ((n * 104729 + 7) % 79999999)).slice(-8);
    const firstAgo = Math.max.apply(null, DEMO_CO_ORDERS_[i].map(function (o) { return o[4]; }));
    return { cid: cid, name: co[0], repName: co[1], whatsapp: n === 4 ? '+88' + local : '88' + local, email: 'accounts@' + slug + '.example.com',
      product: 'Claude', address: cfg_().ADDRESS_NOT_NEEDED, city: cfg_().ADDRESS_NOT_NEEDED, postalCode: cfg_().ADDRESS_NOT_NEEDED,
      paymentMethod: 'Bank', registeredAt: at(firstAgo + 5, i + 40), status: 'Active', notes: 'Demo company', gender: '', type: 'Company',
      occupation: '', avatar: '', messenger: n % 2 ? 'https://m.me/' + slug + '.demo' : '', isDemo: 'true', slug: slug,
      coPricesJson: JSON.stringify({ pro: { sell: co[2], cost: co[3] }, max: { sell: co[4], cost: co[5] }, team: { sell: co[6], cost: co[7] } }),
      coSellPrice: '', coCostPrice: '', accounts: [], emailList: ['accounts@' + slug + '.example.com'] };
  });

  let nInv = 0, nReq = 0, nSub = 0, nPay = 0, nOid = 0;
  const bills = [], reqs = [], subs = [], pays = [];
  const custOf = {}; custs.concat(comps).forEach(function (c) { custOf[c.cid] = c; });
  const invoice = function (c, items, method, pay, discount, wall, notes) {
    const calc = calcTotals_(sum_(items, 'price'), discount || 0, method);
    const cost = sum_(items, 'cost');
    const paid = pay === 'paid' ? calc.total : pay === 'partial' ? round2_(Math.round(calc.total / 2)) : 0;
    const invoiceId = 'INV-DEMO-' + pad3(++nInv), orderId = 'OID-DEMO-' + pad3(++nOid);
    bills.push({ invoiceId: invoiceId, orderId: orderId, date: wall, cid: c.cid, name: c.name, itemsText: itemsText_(items),
      subtotal: calc.subtotal, discount: calc.discount, method: calc.method, feePct: calc.feePct, feeFlat: calc.feeFlat, fee: calc.fee,
      total: calc.total, paid: paid, due: round2_(calc.total - paid), status: statusOf_(calc.total, paid), notes: notes || '',
      createdBy: admin, itemsJson: JSON.stringify(items), cost: cost, feeCost: calc.feeCost,
      profit: round2_(calc.subtotal - calc.discount - cost + calc.fee - calc.feeCost), isDemo: 'true' });
    if (paid > 0) pays.push({ paymentId: 'PAY-DEMO-' + pad3(++nPay), date: wall, invoiceId: invoiceId, cid: c.cid, amount: paid,
      method: calc.method, trxId: calc.method === 'bKash' ? 'DEMO' + String(830000 + nPay * 4211).slice(-6) + 'TRX' : 'DEMO-BANK-' + pad3(nPay),
      receivedBy: admin, isDemo: 'true' });
    const subIds = [];
    items.forEach(function (it) {
      if (!it.expiryDate) return;
      const subId = 'SUB-DEMO-' + pad3(++nSub); subIds.push(subId);
      subs.push({ subId: subId, cid: c.cid, name: c.name, service: it.service, plan: it.plan, startDate: it.startDate, expiryDate: it.expiryDate,
        price: it.price, invoiceId: invoiceId, status: 'Active', lastReminder: '', remindersSent: 0, cost: it.cost, isDemo: 'true' });
    });
    return { invoiceId: invoiceId, orderId: orderId, calc: calc, cost: cost, subIds: subIds };
  };
  const item = function (p, planName, months, ago, price, cost, extra) {
    const start = addDaysStr_(today, -ago);
    return Object.assign({ service: p.name, plan: planName + ' · ' + durationLabel_(months), qty: 1, months: months, days: 0, details: '',
      accountEmail: '', billingAddress: '', billStreet: '', billCity: '', billPostal: '', price: price, cost: cost, costUsd: 0,
      startDate: start, expiryDate: addDaysStr_(start, months * MONTH_DAYS) }, extra || {});
  };

  /* ---------- individual orders ---------- */
  const renewedSubs = [];
  DEMO_ORDERS_.forEach(function (o, i) {
    const c = custs[o[0] - 1], p = product(o[1]), x = o[9] || {}, kind = o[8], months = o[3], ago = o[4];
    const base = price1(p, o[2], months);
    const qty = x.qty || 1;
    const price = round2_((x.price || base.price) * qty), cost = round2_((x.cost || base.cost) * qty);
    const wall = at(ago, i);
    const addr = ['claude', 'team', 'gpt'].indexOf(o[1]) >= 0;
    const planName = o[2];
    const extra = addr ? { billStreet: c.address, billCity: c.city, billPostal: c.postalCode, billingAddress: [c.address, c.city, c.postalCode].join(', '),
      accountEmail: c.email } : {};
    if (kind === 'Q') {
      const q = requestQuote_(price, cost, o[5]);
      reqs.push({ requestId: 'REQ-DEMO-' + pad3(++nReq), orderId: 'OID-DEMO-' + pad3(++nOid), date: wall, cid: c.cid, name: c.name, whatsapp: c.whatsapp,
        productId: p.productId || '', product: p.name, plan: o[2] + ' · ' + durationLabel_(months), months: months, price: q.price, cost: q.cost,
        method: o[5], note: 'Demo store checkout', status: 'Processing', invoiceId: '', handledBy: '', fee: q.fee, feeCost: q.feeCost,
        total: q.total, profit: q.profit, channel: 'Website', liveFeedApproved: '', livePublishedAt: '', isDemo: 'true' });
      return;
    }
    const it = item(p, planName, months, ago, price, cost, extra);
    if (qty > 1) { it.qty = qty; it.plan = o[2] + ' · ' + durationLabel_(months) + ' · ' + qty + ' seats'; }
    const inv = invoice(c, [it], o[5], o[6], x.discount, wall, kind === 'H' ? 'Demo · earlier order' : '');
    if (x.renewed) renewedSubs.push(inv.subIds[0]);
    if (kind === 'H') return;
    const live = kind === 'L';
    const pubWall = at(Math.max(0, ago - 1), i + 3);
    reqs.push({ requestId: 'REQ-DEMO-' + pad3(++nReq), orderId: inv.orderId, date: wall, cid: c.cid, name: c.name, whatsapp: c.whatsapp,
      productId: p.productId || '', product: p.name, plan: it.plan, months: months, price: round2_(inv.calc.subtotal - inv.calc.discount), cost: inv.cost,
      method: inv.calc.method, note: o[7] === 'Website' ? 'Demo store order' : 'Manual order (New Order)', status: 'Done', invoiceId: inv.invoiceId,
      handledBy: admin, fee: inv.calc.fee, feeCost: inv.calc.feeCost, total: inv.calc.total, profit: bills[bills.length - 1].profit,
      channel: o[7], liveFeedApproved: live ? 'true' : '', livePublishedAt: live ? iso(pubWall < wall ? wall : pubWall) : '', isDemo: 'true' });
  });
  subs.forEach(function (s) { if (renewedSubs.indexOf(s.subId) >= 0) s.status = 'Renewed'; });

  /* ---------- company requests (no invoice by default; 3 invoiced from the admin) ---------- */
  const coPlans = { pro: 'Claude Pro', max: 'Claude Max', team: 'Claude Team' };
  DEMO_CO_ORDERS_.forEach(function (list, ci) {
    const c = comps[ci], co = DEMO_COMPANIES_[ci], own = JSON.parse(c.coPricesJson);
    list.forEach(function (o, k) {
      const key = o[0], method = o[2], payStatus = o[3], ago = o[4], n = o[5], done = o[6] === 'done', live = !!o[7];
      const wall = at(ago, ci * 5 + k);
      const emails = [];
      for (let e = 0; e < n; e++) emails.push(c.repName.split(' ')[0].toLowerCase() + '.' + key + (c.emailList.length + e) + '@' + c.slug + '.example.com');
      let prodName, planText, unit, unitCost, productId = '', addr = key === 'claude' || key === 'gpt';
      if (key === 'claude') {
        const pl = own[o[1]] || {}; const def = CONFIG.COMPANY_PLANS.filter(function (x) { return x.key === o[1]; })[0] || {};
        prodName = 'Claude'; unit = num_(pl.sell) || def.price; unitCost = num_(pl.cost) || num_(def.cost);
        const cp = product('claude'); productId = cp.productId || '';
        planText = coPlans[o[1]] + (def.perSeat ? ' · ' + n + ' seats' : n > 1 ? ' × ' + n : '');
      } else {
        const p = product(key), pr = price1(p, o[1], 1);
        prodName = p.name; productId = p.productId || ''; unit = pr.price; unitCost = pr.cost;
        planText = o[1] + (n > 1 ? ' × ' + n : '');
      }
      const accts = emails.map(function (e, j) { const a = DEMO_CITIES_[(ci + j) % DEMO_CITIES_.length]; return { email: e, address: a[0], city: a[1], postalCode: a[2] }; });
      const q = requestQuote_(unit * n, unitCost * n, method === 'MFS' ? 'bKash' : 'Bank');
      const req = { requestId: 'REQ-DEMO-' + pad3(++nReq), orderId: '', date: wall, cid: c.cid, name: c.name, whatsapp: c.whatsapp,
        productId: productId, product: prodName, plan: planText, months: 1, price: q.price, cost: q.cost, method: method, note: '',
        status: done ? 'Done' : 'Processing', invoiceId: '', handledBy: done ? admin : '', fee: q.fee, feeCost: q.feeCost, total: q.total, profit: q.profit,
        accountType: 'Company', accountEmail: emails.join(', '), billAddress: addr ? accts[0].address : '', billCity: addr ? accts[0].city : '',
        billPostal: addr ? accts[0].postalCode : '', paymentStatus: payStatus, invoiceRequired: 'false', accountsJson: addr ? JSON.stringify(accts) : '',
        channel: 'Website', liveFeedApproved: done && live ? 'true' : '', livePublishedAt: done && live ? iso(at(Math.max(0, ago - 1), ci + k)) : '', isDemo: 'true' };
      if (done) {
        // Generated from the admin (Order Updates → Invoice): one line per email, price split
        const items = accts.map(function (a) {
          return item({ name: prodName }, planText.replace(/ · \d+ seats$| × \d+$/, ''), 1, ago, round2_(q.price / n), round2_(q.cost / n),
            addr ? { accountEmail: a.email, billStreet: a.address, billCity: a.city, billPostal: a.postalCode, billingAddress: [a.address, a.city, a.postalCode].join(', ') }
                 : { accountEmail: a.email });
        });
        const inv = invoice(c, items, method === 'MFS' ? 'bKash' : 'Bank', payStatus === 'Paid' ? 'paid' : 'unpaid', 0, wall, 'Demo company order');
        req.invoiceId = inv.invoiceId; req.orderId = inv.orderId;
      } else req.orderId = 'OID-DEMO-' + pad3(++nOid);
      reqs.push(req);
      if (addr) accts.forEach(function (a) { c.accounts.push(a); });
      emails.forEach(function (e) { if (c.emailList.indexOf(e) < 0) c.emailList.push(e); });
    });
    c.accountsJson = JSON.stringify(withSubCids_(c.accounts, c.cid, c.name));
    c.emails = c.emailList.join(', ');
  });

  /* ---------- write (oldest first, so newest-first tables show the latest on top) ---------- */
  const byDate = function (a, b) { return String(a.date || a.registeredAt).localeCompare(String(b.date || b.registeredAt)); };
  custs.concat(comps).sort(function (a, b) { return String(a.registeredAt).localeCompare(String(b.registeredAt)); }).forEach(function (c) {
    const row = {}; SHEETS.CUSTOMERS.keys.forEach(function (k) { if (c[k] !== undefined) row[k] = c[k]; });
    appendRow_(SHEETS.CUSTOMERS, row);
  });
  bills.sort(byDate).forEach(function (b) { appendRow_(SHEETS.BILLS, b); });
  pays.sort(byDate).forEach(function (p) { appendRow_(SHEETS.PAYMENTS, p); });
  subs.forEach(function (s) { appendRow_(SHEETS.SUBS, s); });
  reqs.sort(byDate).forEach(function (r) { appendRow_(SHEETS.REQUESTS, r); });
}
