'use strict';
const assert = require('assert');
const { DATA_PLANS, AIRTIME_AMOUNTS, DISCOS, ELECTRICITY_AMOUNTS, CABLE_PACKAGES, GIFT_BRANDS, GIFT_COUNTRIES, GIFT_RATES_RAW, customerRate } = require('./src/data.js');

// MTN
const mtn = DATA_PLANS.filter((p) => p.network === 'MTN');
assert.deepStrictEqual(mtn.map((p) => [p.size, p.priceNaira]), [
  ['1GB', 350], ['2GB', 700], ['3GB', 1050], ['5GB', 1750], ['10GB', 3500],
  ['15GB', 5000], ['20GB', 6000], ['40GB', 10000], ['75GB', 15000], ['110GB', 20000],
], 'MTN wrong');
// Glo
const glo = DATA_PLANS.filter((p) => p.network === 'Glo');
assert.deepStrictEqual(glo.map((p) => [p.size, p.priceNaira]), [
  ['1GB', 320], ['2.9GB', 950], ['5.8GB', 1900], ['10GB', 3200], ['13.25GB', 4000],
  ['18.25GB', 5000], ['29.5GB', 8000], ['50GB', 10000], ['93GB', 15000],
  ['119GB', 18000], ['138GB', 20000],
], 'Glo wrong');
// Airtel
const airtel = DATA_PLANS.filter((p) => p.network === 'Airtel');
assert.deepStrictEqual(airtel.map((p) => [p.size, p.priceNaira]), [
  ['1GB', 330], ['2GB', 660], ['5GB', 1650], ['10GB', 3300], ['11GB', 4000], ['15GB', 5000], ['40GB', 10000],
], 'Airtel wrong');
// 9mobile
const n9 = DATA_PLANS.filter((p) => p.network === '9mobile');
assert.deepStrictEqual(n9.map((p) => [p.size, p.priceNaira]), [
  ['1GB', 300], ['2.5GB', 750], ['5GB', 1500], ['10GB', 3000], ['16GB', 8000], ['22GB', 10000], ['42GB', 18000],
], '9mobile wrong');
assert.strictEqual(DATA_PLANS.length, 35);
assert.deepStrictEqual(AIRTIME_AMOUNTS, [100, 200, 500, 1000, 2000]);
assert.deepStrictEqual(ELECTRICITY_AMOUNTS, [1000, 2000, 5000, 10000]);
assert.strictEqual(DISCOS.length, 11);
assert.deepStrictEqual(CABLE_PACKAGES.map((p) => [p.provider, p.name, p.priceNaira]), [
  ['DSTV', 'Padi', 4400], ['DSTV', 'Yanga', 6000], ['DSTV', 'Confam', 11000], ['DSTV', 'Compact', 19000],
  ['GOtv', 'Smallie', 1900], ['GOtv', 'Jinja', 3300], ['GOtv', 'Jolli', 3950], ['GOtv', 'Max', 7200],
  ['Startimes', 'Nova', 2100], ['Startimes', 'Basic', 4000], ['Startimes', 'Smart', 5100], ['Startimes', 'Classic', 7400],
]);
assert.deepStrictEqual(GIFT_BRANDS, ['Apple / iTunes', 'Steam', 'Razer Gold', 'Amazon', 'Google Play']);
assert.deepStrictEqual(GIFT_COUNTRIES, ['USA', 'Global', 'UK', 'Canada', 'Australia', 'France', 'Germany', 'Italy', 'Spain', 'Netherlands']);
// rate table spot checks (customer rate = floor(prestit * 0.95))
const expect = {
  'Apple / iTunes': { USA: [1150, 1092], Global: [1130, 1073], UK: [1120, 1064], Canada: [1120, 1064], Australia: [1120, 1064], France: [1110, 1054], Germany: [1110, 1054], Italy: [1110, 1054], Spain: [1110, 1054], Netherlands: [1110, 1054] },
  Steam: { USA: [1200, 1140], Global: [1180, 1121], UK: [1170, 1111], Canada: [1170, 1111], Australia: [1170, 1111], France: [1160, 1102], Germany: [1160, 1102], Italy: [1160, 1102], Spain: [1160, 1102], Netherlands: [1160, 1102] },
  'Razer Gold': { USA: [1180, 1121], Global: [1160, 1102], UK: [1150, 1092], Canada: [1150, 1092], Australia: [1150, 1092], France: [1140, 1083], Germany: [1140, 1083], Italy: [1140, 1083], Spain: [1140, 1083], Netherlands: [1140, 1083] },
  Amazon: { USA: [1050, 997], Global: [1030, 978], UK: [1020, 969], Canada: [1020, 969], Australia: [1020, 969], France: [1010, 959], Germany: [1010, 959], Italy: [1010, 959], Spain: [1010, 959], Netherlands: [1010, 959] },
  'Google Play': { USA: [1000, 950], Global: [980, 931], UK: [970, 921], Canada: [970, 921], Australia: [970, 921], France: [960, 912], Germany: [960, 912], Italy: [960, 912], Spain: [960, 912], Netherlands: [960, 912] },
};
for (const brand of GIFT_BRANDS) {
  for (const country of GIFT_COUNTRIES) {
    const [p, c] = GIFT_RATES_RAW[brand][country];
    assert.strictEqual(p, expect[brand][country][0], `${brand} ${country} prestit`);
    assert.strictEqual(customerRate(brand, country, 5), c, `${brand} ${country} customer rate (spread 5)`);
  }
}
console.log('All catalogue and gift rate checks passed.');
