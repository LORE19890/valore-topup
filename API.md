# Valore Top Up - API (actual)

Base: same origin. JSON request/response. Auth cookie: `valore_sid` (HttpOnly).

General notes:
- Auth-required errors use plain messages (example: `Sign up to pay.` / `Sign up to sell your card.` / `Sign up to see your buys…`).
- Admin routes require owner session; otherwise `403`.
- Wallet credit happens only from signed payment webhooks (no manual confirm endpoint).

## Public / session

### `GET /api/bootstrap`
Returns app bootstrap:
- `products` (56 priced items, includes admin price overrides)
- `dataPlans` (35, each has `id, network, size, priceNaira, basePriceNaira, validity`)
- `airtimeAmounts` = `[100,200,500,1000,2000]`
- `discos` (11, includes `Abuja Electric (AEDC)`)
- `electricityAmounts` = `[1000,2000,5000,10000]`
- `cablePackages` (12)
- `giftBrands` (5)
- `giftCountries` (10)
- `giftRates` (public customer payout rate only: `brand -> country -> number`)
- `giftCodeRules`
- `settings` = `{ supportEmail, supportPhone, services: { vtpass, prestmit, payments:{Paystack,Flutterwave,Monnify}, email, sms } }`
- `adminConfigured` boolean
- `me` = `{role:null}` | `{role:'customer', account:{...}}` | `{role:'owner', owner:{name,email}}`

### `POST /api/register`
Body: `{ name, phone, password, pin, deviceId? }`
- Creates customer (PIN = 4 digits). Returns `201 { ok, message, me }`.

### `POST /api/login`
Body: `{ phone, password, deviceId? }`
- Known device: `200 { ok:true, message, me }`
- New device: `200 { ok:false, needsOtp:true, phone, smsSent, otp?, message }`
  - `otp` is returned only as a fallback when SMS is not configured (customer flow only).

### `POST /api/login/verify`
Body: `{ phone, code }` (6 digits)
- Verifies new-device OTP and logs customer in.

### `POST /api/logout`
Logs out current customer/owner session.

## Customer (signed-in customer)

### `GET /api/me/overview`
Returns `{ transactions, giftCards, account }`.

### `GET /api/me/wallet`
Returns `{ balanceNaira, transactions, giftCards, funding, withdrawals, account }`.

### `POST /api/me/pin`
Body: `{ currentPin?, newPin, confirmPin }`
- Sets/changes 4-digit transaction PIN.

### `POST /api/funding`
Body: `{ amountNaira, method }` where method is `Paystack|Flutterwave|Monnify`.
- Creates pending funding request (`VAL-...`).
- Returns `503` if that provider is not connected.
- Wallet is **not** credited by this endpoint.

### `POST /api/purchase/data`
Body: `{ network, planId, phone, pin? }`
- `pin` required when total >= ₦10,000.

### `POST /api/purchase/airtime`
Body: `{ network, amountNaira, phone, pin? }`
- `amountNaira` must be one of `100,200,500,1000,2000`.

### `POST /api/purchase/electricity`
Body: `{ disco, amountNaira, meterNumber, pin? }`
- `amountNaira` must be one of `1000,2000,5000,10000`.

### `POST /api/purchase/cable`
Body: `{ provider, packageId, smartcardNumber, pin? }`

### `POST /api/giftcards`
Body (code sale): `{ brand, country, faceValue, quantity, cardCode }`
Body (photo sale): `{ brand, country, faceValue, quantity, image }` (`data:image/png|jpeg|webp;base64,...`, <= 1.5MB)

Rules:
- Brands: `Apple / iTunes, Steam, Razer Gold, Amazon, Google Play`
- Countries: `USA, Global, UK, Canada, Australia, France, Germany, Italy, Spain, Netherlands`
- Code lengths: Apple/iTunes 16 (must start with `X`), Steam 15, Razer Gold 14, Amazon 14, Google Play 16
- Duplicate card code => `409`
- Sale is recorded as pending; no auto-credit.

### `POST /api/withdrawals`
Body: `{ amountNaira }`
- Deducts wallet immediately and creates pending withdrawal.

## Payment webhooks (no auth cookie; signature required)

- `POST /api/webhooks/paystack` (also `/api/payments/webhook/paystack`)
- `POST /api/webhooks/flutterwave` (also `/api/payments/webhook/flutterwave`)
- `POST /api/webhooks/monnify` (also `/api/payments/webhook/monnify`)

Behavior:
- Verifies provider signature/hash.
- Credits matching pending funding once (idempotent).
- Rejects invalid signatures, unknown refs, underpaid/wrong-currency payloads.

Legacy manual routes are disabled:
- `POST /api/funding/:id/confirm` -> `403`
- `POST /api/funding/:id/reject` -> `403`

## Admin (owner only)

### `POST /api/admin/setup`
Body: `{ email, password }` (one-time only)

### `POST /api/admin/login`
Body: `{ email, password }`
- Wrong email: `401 { error: "That is not the admin email." }` (exact)
- Wrong password: `401` with attempts remaining
- After 2 wrong passwords: `429 { error, needsOtp:true, retryAt, emailSent }` (code emailed when email service is configured; code never returned)

### `POST /api/admin/login/verify`
Body: `{ code }` (6 digits)
- Works during active pause.

### `GET /api/admin/overview`
Returns stats/counts + commission totals.

### `GET /api/admin/settings`
Returns masked settings view (VTpass/Prestmit keys masked, provider/email/sms flags).

### `POST /api/admin/settings`
Body can include:
- `spread` (0-100 int)
- `supportEmail`, `supportPhone`
- `vtpassBaseUrl`
- `vtpassApiKey`, `vtpassSecretKey`, `vtpassPublicKey` (blank/masked = keep)
- `clearVtpassKeys` boolean
- `prestoApiKey`, `prestoSecretKey` (blank/masked = keep)
- `clearPrestoKeys` boolean

### `GET/POST /api/admin/giftcard-rates`
- GET: `{ rates: {brand:{country:{prestmit,customer}}}, spread }`
- POST: `{ brand, country, prestitRate }` (integer > 0)

### `GET/POST /api/admin/products`
- GET: `{ products: [{id,kind,label,priceNaira,basePriceNaira,isOverride}] }`
- POST: `{ id, priceNaira }`

### `GET /api/admin/giftcards`
Returns owner gift-card list (includes code/photo ref, customer, rates/commission).

### `POST /api/admin/giftcards/:id/decision`
Body: `{ decision: "confirm" | "reject" }`

### `GET /api/admin/funding`
Read-only funding list.

### `GET /api/admin/withdrawals`
List withdrawals.

### `POST /api/admin/withdrawals/:id/decision`
Body: `{ decision: "paid" | "rejected" }`
- `rejected` refunds customer wallet.

### `GET /api/admin/transactions`
All transactions (owner view).

### `POST /api/admin/transactions/:id/requery`
Requery pending VTpass order.

### `POST /api/admin/transactions/:id/decision`
Body: `{ status: "delivered" | "failed" }`
- `failed` refunds once.

### `GET /api/admin/customers`
Customer list (no secrets).

### `GET /api/admin/log`
Admin action log.

### `GET /api/admin/alerts`
Security/ops alerts.

### `POST /api/admin/password`
Body: `{ currentPassword, newPassword }`

### `GET /api/admin/uploads/:file`
Serves uploaded gift-card image (owner session required).
