# Valore Top Up — API contract (derived from src/routes.js)

Base: same origin (the static server also serves /api). All JSON. Auth via cookie `valore_sid`.

## Public

- `GET /api/bootstrap`
  Returns: `{ ok, products, dataPlans, airtimeAmounts, discos, electricityAmounts, cablePackages, giftBrands, giftCountries, giftRates: {brand:{country:{prestit,customer}}}}, settings: {spread, supportEmail, supportPhone, vtpassApiKey:'••••'|'', vtpassSecretKey, prestoApiKey, prestoSecretKey}, me }`
- `POST /api/register` body `{name, phone, password, pin, deviceId?}` → 201 `{ok, message, me}` (or 400/409).
- `POST /api/login` body `{phone, password, deviceId?}` → `{ok:true, message, me}` OR `{ok:false, needsOtp:true, phone, otp}` (new device → OTP step; `otp` is the simulated SMS/email code).
- `POST /api/login/verify` body `{phone, code}` → `{ok, message, me}`.
- `POST /api/logout` → `{ok}`.

Auth-required customer endpoints (else 401 `{error:'Sign up to pay.'}` / `'Sign up to sell your card.'` / `'Sign up to see your buys…'`):
- `GET /api/me/wallet` → `{balanceNaira, transactions, giftCards, funding, withdrawals}`
- `GET /api/me/overview` → `{transactions, giftCards, account}`
- `POST /api/me/pin` body `{currentPin?, newPin, confirmPin}` (set/change 4-digit transaction PIN)
- `POST /api/funding` body `{amountNaira, method}` (method: Paystack|Flutterwave|Monnify) → 201 `{ok, message, funding}`
- `POST /api/purchase/data` body `{network, planId, phone, pin?}` (PIN required when total ≥ ₦10,000)
- `POST /api/purchase/airtime` body `{network, amountNaira, phone, pin?}`
- `POST /api/purchase/electricity` body `{disco, amountNaira, meterNumber, pin?}`
- `POST /api/purchase/cable` body `{provider, packageId, smartcardNumber, pin?}`
- `POST /api/giftcards` body `{brand, country, faceValue, quantity, cardCode?}` or `{brand, country, faceValue, quantity, image}` (image = data:…;base64)
- `POST /api/withdrawals` body `{amountNaira}`

Provider confirmation (no auth; `method` from body or `?method=`):
- `POST /api/funding/:id/confirm` (or `.../reject`)

Admin (cookie of an owner session required; `POST /api/admin/setup {email, password}` one-time, `POST /api/admin/login {email, password}`, `POST /api/admin/login/verify {code}`)
- `GET /api/admin/overview` → `{stats}`
- `GET /api/admin/settings`, `POST /api/admin/settings` `{spread?, vtpassApiKey?, vtpassSecretKey?, prestoApiKey?, prestoSecretKey?, supportEmail?, supportPhone?}`
- `GET /api/admin/giftcard-rates`, `POST /api/admin/giftcard-rates` `{brand, country, prestitRate}`
- `GET /api/admin/products`, `POST /api/admin/products` `{id, priceNaira}`
- `GET /api/admin/giftcards`, `POST /api/admin/giftcards/:id/decision` `{decision:'confirm'|'reject'}`
- `GET /api/admin/withdrawals`, `POST /api/admin/withdrawals/:id/decision` `{decision:'paid'|'rejected'}`
- `GET /api/admin/funding`
- `GET /api/admin/transactions`, `POST /api/admin/transactions/:id/decision` `{status:'delivered'|'failed'}`
- `GET /api/admin/log`, `GET /api/admin/alerts`
- `POST /api/admin/password` `{currentPassword, newPassword}`
- Wrong admin email → `{error:'That is not the admin email.'}` exactly.

Product ids: data plans (`mtn-1`, `glo-1`, …), airtime presets (`airtime-100`, …), electricity (`elec-1000`, …), cable (`dstv-padi`, `gotv-jinja`, `st-nova`, …).
Gift card code rules: Apple / iTunes 16 chars starting with X; Steam 15; Razer Gold 14; Amazon 14; Google Play 16. Duplicate code → 409 `{error:'This card code has already been sold.'}`.
Data plan ids are `<network lowercase>-<n>` (MTN 10 rows, Glo 11, Airtel 7, 9mobile 7).
Airtime amounts: 100,200,500,1000,2000. Electricity amounts: 1000,2000,5000,10000.
Cable: DSTV (Padi 4400, Yanga 6000, Confam 11000, Compact 19000), GOtv (Smallie 1900, Jinja 3300, Jolli 3950, Max 7200), Startimes (Nova 2100, Basic 4000, Smart 5100, Classic 7400).
Gift card countries: USA, Global, UK, Canada, Australia, France, Germany, Italy, Spain, Netherlands.
Transaction PIN required for purchases with total ≥ ₦10,000.
