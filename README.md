# Valore Top Up

Valore Top Up is a Nigerian top-up shop (no physical goods).

- Customers can buy data, airtime, electricity tokens, and cable TV, and can sell gift cards for naira.
- Owner has one admin console (`/admin`).
- Backend is plain Node.js (no npm dependencies). Frontend is plain HTML/CSS/JS.

## Run locally

```bash
node server.js
```

Open:
- Customer app: `http://localhost:3000/`
- Owner console: `http://localhost:3000/admin`

## Important folders

- `server.js` - HTTP server, static files, security headers
- `src/` - backend logic (`routes.js`, `data.js`, `store.js`, `vtpass.js`, `vtpassmap.js`, `notify.js`, `util.js`)
- `public/` - frontend (`index.html`, `style.css`, `js/app.js`, `js/admin.js`)
- `data/` - local runtime data (created automatically, gitignored)

## Data storage

- Default DB file: `data/db.json`
- Uploaded gift-card photos: `data/uploads/`
- Set `DATA_DIR=/path/to/folder` to store DB/uploads on a persistent disk (Railway volume, etc.).

## Environment variables

### App / storage
- `PORT` - server port (default `3000`)
- `HOST` - bind host (default `0.0.0.0`)
- `DATA_DIR` - persistent data folder

### VTpass (top-ups)
- `VTPASS_API_KEY`
- `VTPASS_SECRET_KEY`
- `VTPASS_PUBLIC_KEY`
- `VTPASS_BASE_URL` (sandbox: `https://sandbox.vtpass.com/api`, live: `https://vtpass.com/api`)

If VTpass env keys are set, they take priority over keys saved in admin settings.

### Funding webhooks (wallet credit)
Wallet is credited **only** by a signed provider webhook. No manual credit.

- `PAYSTACK_SECRET_KEY` (Paystack `x-paystack-signature`, HMAC SHA512)
- `FLUTTERWAVE_WEBHOOK_HASH` (Flutterwave `verif-hash`)
- `MONNIFY_SECRET_KEY` (Monnify `monnify-signature`, HMAC SHA512)

Webhook URLs:
- `POST /api/webhooks/paystack` (or `/api/payments/webhook/paystack`)
- `POST /api/webhooks/flutterwave` (or `/api/payments/webhook/flutterwave`)
- `POST /api/webhooks/monnify` (or `/api/payments/webhook/monnify`)

### Email (admin pause verification code)
- `RESEND_API_KEY`
- `MAIL_FROM` (optional)
- `RESEND_API_URL` (optional, for testing)

### SMS (customer new-device code)
- `TERMII_API_KEY`
- `TERMII_SENDER_ID`
- `TERMII_CHANNEL` (optional, default `generic`)

## What is built

- Customer sign up/login (phone + password), 4-digit transaction PIN.
- New-device login OTP step (SMS when configured; honest fallback when not configured).
- Wallet funding requests + signed webhook confirmation (idempotent, no double credit).
- Purchases: data, airtime, electricity, cable TV (charged from wallet).
- Purchases of ₦10,000+ require transaction PIN.
- VTpass integration: live when configured; orders stay pending/manual when not configured.
- Gift cards (5 brands, 10 countries): code/photo sale submission, exact payout preview, duplicate code block, owner confirm/reject, commission tracking. Code sales are **not** auto-credited without real Prestmit confirmation.
- Admin (owner only): one-time setup, email-only login, exact wrong-email error, 2 wrong passwords -> pause + emailed 6-digit code, settings/prices/rates, orders/funding/withdrawals/customers/alerts/action log.

## Honest "not connected yet" behavior

- No VTpass keys: top-up orders are recorded as pending/manual (not fake-delivered).
- No Prestmit connection: gift-card code/photo sales stay pending for owner review.
- No email service: admin pause cannot send code (pause still applies; message is honest).
- No SMS service: new-device login uses a safe fallback code response (customer flow only; admin codes are never shown).
- No payment provider keys: funding request creation for that provider is refused with a clear message.

## Notes

- Do not commit `data/`, `.env`, or secrets.
- See `API.md` for endpoint details.
