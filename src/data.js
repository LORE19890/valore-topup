'use strict';
// Catalogue for the Valore Top Up app, exactly as specified in the blueprint.
// Prices are in naira and are editable by the owner in admin.

const NETWORKS = ['MTN', 'Glo', 'Airtel', '9mobile'];

// DATA: all 30 days, sent to a phone number.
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

// AIRTIME: sent to any number, all 4 networks.
const AIRTIME_AMOUNTS = [100, 200, 500, 1000, 2000];

// ELECTRICITY: prepaid meter tokens.
const DISCOS = [
  'Ikeja Electric', 'Eko Electric', 'Abuja Electric', 'Port Harcourt (PHED)', 'Enugu (EEDC)',
  'Ibadan (IBEDC)', 'Jos (JED)', 'Kaduna Electric', 'Kano (KEDCO)', 'Benin (BEDC)', 'Yola (YEDC)',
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
].map((x) => ({ ...x, period: '1 month' }));

// GIFT CARD side: only these 5 brands, and only these countries.
const GIFT_BRANDS = ['Apple / iTunes', 'Steam', 'Razer Gold', 'Amazon', 'Google Play'];
const GIFT_COUNTRIES = ['USA', 'Global', 'UK', 'Canada', 'Australia', 'France', 'Germany', 'Italy', 'Spain', 'Netherlands'];

// Prestmit rates per brand/country: [prestmitRatePerUsd, customerRatePerUsd]
const GIFT_RATES_RAW = {
  'Apple / iTunes': { USA: [1150, 1092], Global: [1130, 1073], UK: [1120, 1064], Canada: [1120, 1064], Australia: [1120, 1064], France: [1110, 1054], Germany: [1110, 1054], Italy: [1110, 1054], Spain: [1110, 1054], Netherlands: [1110, 1054] },
  Steam: { USA: [1200, 1140], Global: [1180, 1121], UK: [1170, 1111], Canada: [1170, 1111], Australia: [1170, 1111], France: [1160, 1102], Germany: [1160, 1102], Italy: [1160, 1102], Spain: [1160, 1102], Netherlands: [1160, 1102] },
  'Razer Gold': { USA: [1180, 1121], Global: [1160, 1102], UK: [1150, 1092], Canada: [1150, 1092], Australia: [1150, 1092], France: [1140, 1083], Germany: [1140, 1083], Italy: [1140, 1083], Spain: [1140, 1083], Netherlands: [1140, 1083] },
  Amazon: { USA: [1050, 997], Global: [1030, 978], UK: [1020, 969], Canada: [1020, 969], Australia: [1020, 969], France: [1010, 959], Germany: [1010, 959], Italy: [1010, 959], Spain: [1010, 959], Netherlands: [1010, 959] },
  'Google Play': { USA: [1000, 950], Global: [980, 931], UK: [970, 921], Canada: [970, 921], Australia: [970, 921], France: [960, 912], Germany: [960, 912], Italy: [960, 912], Spain: [960, 912], Netherlands: [960, 912] },
};

// Card code rules: length and (for Apple) required prefix.
const GIFT_CODE_RULES = {
  'Apple / iTunes': { len: 16, prefix: 'X' },
  Steam: { len: 15 },
  'Razer Gold': { len: 14 },
  Amazon: { len: 14 },
  'Google Play': { len: 16 },
};

// Build the data plan list with ids.
const DATA_PLANS = [];
for (const [network, rows] of Object.entries(DATA_SECTIONS)) {
  rows.forEach(([size, priceNaira], i) => {
    DATA_PLANS.push({ id: `${network.toLowerCase()}-${i + 1}`, network, size, priceNaira, validity: '30 days' });
  });
}

// DEFAULT_SETTINGS: owner-tunable settings. Keys are stored server-side only.
const DEFAULT_SETTINGS = {
  spread: 5,
  supportEmail: 'valoretopup@gmail.com',
  supportPhone: '',
  vtpassApiKey: '',
  vtpassSecretKey: '',
  vtpassPublicKey: '',
  vtpassBaseUrl: 'https://vtpass.com/api',
  prestoApiKey: '',
  prestoSecretKey: '',
};

function customerRate(brand, country, spread) {
  const entry = GIFT_RATES_RAW[brand] && GIFT_RATES_RAW[brand][country];
  if (!entry) return null;
  // customer rate = Prestmit rate minus the owner's spread percent.
  return Math.floor((entry[0] * (100 - (Number(spread) || 0))) / 100);
}

module.exports = {
  NETWORKS, DATA_PLANS, AIRTIME_AMOUNTS, DISCOS, ELECTRICITY_AMOUNTS,
  CABLE_PACKAGES, GIFT_BRANDS, GIFT_COUNTRIES, GIFT_RATES_RAW, GIFT_CODE_RULES,
  customerRate, DEFAULT_SETTINGS,
};
