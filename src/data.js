'use strict';
// Valore Top Up catalogue and defaults — built from the blueprint.
// All money values are whole naira.

const NETWORKS = ['MTN', 'Glo', 'Airtel', '9mobile'];

// DATA: all plans last 30 days and are sent to a phone number.
const DATA_SECTIONS = {
  MTN: [
    ['1GB', 350], ['2GB', 700], ['3GB', 1050], ['5GB', 1750], ['10GB', 3500],
    ['15GB', 5000], ['20GB', 6000], ['40GB', 10000], ['75GB', 15000], ['110GB', 20000],
  ],
  Glo: [
    ['1GB', 320], ['2.9GB', 950], ['5.8GB', 1900], ['10GB', 3200], ['13.25GB', 4000],
    ['18.25GB', 5000], ['29.5GB', 8000], ['50GB', 10000], ['93GB', 15000],
    ['119GB', 18000], ['138GB', 20000],
  ],
  Airtel: [
    ['1GB', 330], ['2GB', 660], ['5GB', 1650], ['10GB', 3300], ['11GB', 4000],
    ['15GB', 5000], ['40GB', 10000],
  ],
  '9mobile': [
    ['1GB', 300], ['2.5GB', 750], ['5GB', 1500], ['10GB', 3000], ['16GB', 8000],
    ['22GB', 10000], ['42GB', 18000],
  ],
};

// AIRTIME: sent to any number on all four networks.
const AIRTIME_AMOUNTS = [100, 200, 500, 1000, 2000];

// ELECTRICITY: prepaid meter tokens for these 11 companies.
const DISCOS = [
  'Ikeja Electric',
  'Eko Electric',
  'Abuja Electric (AEDC)',
  'Port Harcourt (PHED)',
  'Enugu (EEDC)',
  'Ibadan (IBEDC)',
  'Jos (JED)',
  'Kaduna Electric',
  'Kano (KEDCO)',
  'Benin (BEDC)',
  'Yola (YEDC)',
];
const ELECTRICITY_AMOUNTS = [1000, 2000, 5000, 10000];

// CABLE TV: 1 month packages.
const CABLE_PACKAGES = [
  { id: 'dstv-padi', provider: 'DSTV', name: 'Padi', priceNaira: 4400 },
  { id: 'dstv-yanga', provider: 'DSTV', name: 'Yanga', priceNaira: 6000 },
  { id: 'dstv-confam', provider: 'DSTV', name: 'Confam', priceNaira: 11000 },
  { id: 'dstv-compact', provider: 'DSTV', name: 'Compact', priceNaira: 19000 },
  { id: 'gotv-smallie', provider: 'GOtv', name: 'Smallie', priceNaira: 1900 },
  { id: 'gotv-jinja', provider: 'GOtv', name: 'Jinja', priceNaira: 3300 },
  { id: 'gotv-jolli', provider: 'GOtv', name: 'Jolli', priceNaira: 3950 },
  { id: 'gotv-max', provider: 'GOtv', name: 'Max', priceNaira: 7200 },
  { id: 'st-nova', provider: 'Startimes', name: 'Nova', priceNaira: 2100 },
  { id: 'st-basic', provider: 'Startimes', name: 'Basic', priceNaira: 4000 },
  { id: 'st-smart', provider: 'Startimes', name: 'Smart', priceNaira: 5100 },
  { id: 'st-classic', provider: 'Startimes', name: 'Classic', priceNaira: 7400 },
].map((x) => ({ ...x, period: '1 month', basePriceNaira: x.priceNaira }));

// GIFT CARDS: only these 5 brands and these countries.
const GIFT_BRANDS = ['Apple / iTunes', 'Steam', 'Razer Gold', 'Amazon', 'Google Play'];
const GIFT_COUNTRIES = ['USA', 'Global', 'UK', 'Canada', 'Australia', 'France', 'Germany', 'Italy', 'Spain', 'Netherlands'];

// Prestmit rate per $1 (naira) for each brand/country. Customer rate =
// Prestmit rate minus the owner's spread percent (see customerRate()).
const GIFT_RATES_RAW = {
  'Apple / iTunes': { USA: 1150, Global: 1130, UK: 1120, Canada: 1120, Australia: 1120, France: 1110, Germany: 1110, Italy: 1110, Spain: 1110, Netherlands: 1110 },
  Steam: { USA: 1200, Global: 1180, UK: 1170, Canada: 1170, Australia: 1170, France: 1160, Germany: 1160, Italy: 1160, Spain: 1160, Netherlands: 1160 },
  'Razer Gold': { USA: 1180, Global: 1160, UK: 1150, Canada: 1150, Australia: 1150, France: 1140, Germany: 1140, Italy: 1140, Spain: 1140, Netherlands: 1140 },
  Amazon: { USA: 1050, Global: 1030, UK: 1020, Canada: 1020, Australia: 1020, France: 1010, Germany: 1010, Italy: 1010, Spain: 1010, Netherlands: 1010 },
  'Google Play': { USA: 1000, Global: 980, UK: 970, Canada: 970, Australia: 970, France: 960, Germany: 960, Italy: 960, Spain: 960, Netherlands: 960 },
};

// Card code rules: length and (for Apple) required prefix.
const GIFT_CODE_RULES = {
  'Apple / iTunes': { len: 16, prefix: 'X' },
  Steam: { len: 15 },
  'Razer Gold': { len: 14 },
  Amazon: { len: 14 },
  'Google Play': { len: 16 },
};

// Build the data plan list with ids. basePriceNaira is the brand's list
// price (used to match the VTpass bundle); priceNaira is the default
// customer price and can be overridden by the owner in admin.
const DATA_PLANS = [];
for (const [network, rows] of Object.entries(DATA_SECTIONS)) {
  rows.forEach(([size, priceNaira], i) => {
    DATA_PLANS.push({
      id: `${network.toLowerCase()}-${i + 1}`,
      network,
      size,
      priceNaira,
      basePriceNaira: priceNaira,
      validity: '30 days',
    });
  });
}

function defaultGiftRates() {
  const out = {};
  for (const brand of GIFT_BRANDS) {
    out[brand] = {};
    for (const country of GIFT_COUNTRIES) out[brand][country] = GIFT_RATES_RAW[brand][country];
  }
  return out;
}

const DEFAULT_SETTINGS = {
  spread: 5,
  supportEmail: 'valoretopup@gmail.com',
  supportPhone: '', // company WhatsApp number — added later by the owner
  vtpassApiKey: '',
  vtpassSecretKey: '',
  vtpassPublicKey: '',
  vtpassBaseUrl: 'https://vtpass.com/api',
  prestoApiKey: '',
  prestoSecretKey: '',
};

// Customer rate = Prestmit rate minus the owner's spread (rounded down).
function customerRate(prestmitRate, spread) {
  const p = Number(prestmitRate);
  if (!Number.isFinite(p)) return null;
  const s = Math.min(100, Math.max(0, Number(spread) || 0));
  return Math.floor((p * (100 - s)) / 100);
}

module.exports = {
  NETWORKS, DATA_PLANS, AIRTIME_AMOUNTS, DISCOS, ELECTRICITY_AMOUNTS,
  CABLE_PACKAGES, GIFT_BRANDS, GIFT_COUNTRIES, GIFT_RATES_RAW, GIFT_CODE_RULES,
  DEFAULT_SETTINGS, defaultGiftRates, customerRate,
};
