'use strict';
// VTpass service/variation mapping for the app's catalogue.

// Airtime service IDs (VTpass "T2 (9mobile)" uses serviceID "etisalat").
const AIRTIME_SERVICE = {
  MTN: 'mtn',
  Glo: 'glo',
  Airtel: 'airtel',
  '9mobile': 'etisalat',
};

// Data service IDs.
const DATA_SERVICE = {
  MTN: 'mtn-data',
  Glo: 'glo-data',
  Airtel: 'airtel-data',
  '9mobile': 'etisalat-data',
};

// Electricity (prepaid meter token) service IDs per disco.
const DISCO_SERVICE = {
  'Ikeja Electric': 'ikeja-electric',
  'Eko Electric': 'eko-electric',
  'Abuja Electric (AEDC)': 'abuja-electric',
  'Port Harcourt (PHED)': 'portharcourt-electric',
  'Enugu (EEDC)': 'enugu-electric',
  'Ibadan (IBEDC)': 'ibadan-electric',
  'Jos (JED)': 'jos-electric',
  'Kaduna Electric': 'kaduna-electric',
  'Kano (KEDCO)': 'kano-electric',
  'Benin (BEDC)': 'benin-electric',
  'Yola (YEDC)': 'yola-electric',
};

// Cable TV service IDs.
const CABLE_SERVICE = {
  DSTV: 'dstv',
  GOtv: 'gotv',
  Startimes: 'startimes',
};

// Cable package id -> VTpass variation code.
// (gotv-smallie has no VTpass variation; it stays a manual order.)
const CABLE_VARIATION = {
  'dstv-padi': 'dstv-padi',
  'dstv-yanga': 'dstv-yanga',
  'dstv-confam': 'dstv-confam',
  'dstv-compact': 'dstv79',
  'gotv-jinja': 'gotv-jinja',
  'gotv-jolli': 'gotv-jolli',
  'gotv-max': 'gotv-max',
  'st-nova': 'nova',
  'st-basic': 'basic',
  'st-smart': 'smart',
  'st-classic': 'classic',
};

module.exports = {
  AIRTIME_SERVICE,
  DATA_SERVICE,
  DISCO_SERVICE,
  CABLE_SERVICE,
  CABLE_VARIATION,
};
