# Valore Top Up

An online shop for Nigeria: mobile data, airtime, electricity tokens and cable TV top-ups, plus a gift-card side where customers sell cards to the shop for naira (Prestmit partner, owner spread).

- Customer front: `public/index.html` + `public/style.css` + `public/js/app.js`
- Owner admin console: `public/admin.html` + `public/js/admin.js`
- Backend: `server.js` + `src/` (store, data, routes). Plain Node, no dependencies.

## Run

```
node server.js
```

Then open http://localhost:3000 (customer app) and http://localhost:3000/admin (owner console).

Data is stored in `data/db.json` (set `DATA_DIR` to move it).

## What is implemented (summary)

- Customers: sign up (full name, phone, password, 4-digit transaction PIN), log in (phone + password), OTP step on a new device. Purchases of ₦10,000 and above require the transaction PIN.
- Wallet: fund via Paystack/Flutterwave/Monnify (credited only when the provider confirms; double credit prevented), withdraw, set/change transaction PIN.
- Shop: data (MTN/Glo/Airtel/9mobile plans), airtime presets, electricity tokens (11 DISCOs), cable TV packages (DSTV/GOtv/Startimes).
- Orders are PENDING until VTpass keys are set (then auto-delivered).
- Gift cards: only 5 brands (Apple / iTunes, Steam, Razer Gold, Amazon, Google Play), 10 countries, code rules (Apple 16 chars starting with X, Steam 15, Razer Gold 14, Amazon 14, Google Play 16), duplicate codes rejected; code sales go through Prestmit once keys are set; photo sales wait for owner confirmation. Customer payout = customer rate × face value × quantity; owner commission = (Prestmit rate − customer rate) × face value × quantity. Spread (default 5%) is settable in admin.
- Admin: email-only sign-in (one-time setup first), exact error "That is not the admin email." for wrong email, pause after 2 wrong passwords (verification code step), gift card trades with commission, set spread, change rates/prices, save VTpass and Prestmit keys (stored server-side, masked in API), confirm/reject photo sales, mark withdrawals paid, wallet fundings, admin action log, alerts.
- Security: hashed passwords/PINs (scrypt), OTP challenges for new-device login and admin pause, login lock after repeated wrong attempts, admin action log, owner alerts (big withdrawals, balance changes, repeated failed sign-ins).

See API.md for the endpoint list.
