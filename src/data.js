'use strict';
// Static catalogue, Nigerian states/LGAs, electricity mapping and gift-card countries.

const NETWORKS = ['MTN', 'Glo', 'Airtel', '9mobile'];

const NETWORK_LIMITS = {
  MTN: { min: 10, max: 200000 },
  Glo: { min: 10, max: 100000 },
  Airtel: { min: 50, max: 50000 },
  '9mobile': { min: 5, max: 50000 },
};

const AIRTIME_PRESETS = [100, 200, 500, 1000, 2000, 5000];
const ELECTRICITY_AMOUNTS = [1000, 2000, 5000, 10000, 20000, 50000];

const DISCO_CODES = {
  'Ikeja Electric': 'IE',
  'Eko Electric': 'EK',
  'Abuja Electric': 'AB',
  'Ibadan Electric': 'IB',
  'Enugu Electric': 'EN',
  'Port Harcourt Electric': 'PH',
  'Benin Electric': 'BE',
  'Kano Electric': 'KA',
  'Kaduna Electric': 'KD',
  'Jos Electric': 'JO',
  'Yola Electric': 'YO',
  'Aba Power': 'AP',
};

const STATES = [
  'Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno',
  'Cross River', 'Delta', 'Ebonyi', 'Edo', 'Ekiti', 'Enugu', 'Gombe', 'Imo', 'Jigawa',
  'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Kogi', 'Kwara', 'Lagos', 'Nasarawa', 'Niger',
  'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau', 'Rivers', 'Sokoto', 'Taraba', 'Yobe',
  'Zamfara', 'Federal Capital Territory (Abuja)',
];

const LGAS = {
  Abia: ['Aba North', 'Aba South', 'Arochukwu', 'Bende', 'Ikwuano', 'Isiala Ngwa North', 'Isiala Ngwa South', 'Isuikwuato', 'Obi Ngwa', 'Ohafia', 'Osisioma', 'Ugwunagbo', 'Ukwa East', 'Ukwa West', 'Umuahia North', 'Umuahia South', 'Umu Nneochi'],
  Adamawa: ['Demsa', 'Fufure', 'Ganye', 'Gayuk', 'Girei', 'Gombi', 'Hong', 'Jada', 'Lamurde', 'Madagali', 'Maiha', 'Mayo Belwa', 'Michika', 'Mubi North', 'Mubi South', 'Numan', 'Shelleng', 'Song', 'Toungo', 'Yola North', 'Yola South'],
  'Akwa Ibom': ['Abak', 'Eastern Obolo', 'Eket', 'Esit Eket', 'Essien Udim', 'Etim Ekpo', 'Etinan', 'Ibeno', 'Ibesikpo Asutan', 'Ibiono-Ibom', 'Ika', 'Ikono', 'Ikot Abasi', 'Ikot Ekpene', 'Ini', 'Itu', 'Mbo', 'Mkpat-Enin', 'Nsit-Atai', 'Nsit-Ibom', 'Nsit-Ubium', 'Obot-Akara', 'Okobo', 'Onna', 'Oron', 'Oruk Anam', 'Udung-Uko', 'Ukanafun', 'Uruan', 'Urue-Offong/Oruko', 'Uyo'],
  Anambra: ['Aguata', 'Anambra East', 'Anambra West', 'Anaocha', 'Awka North', 'Awka South', 'Ayamelum', 'Dunukofia', 'Ekwusigo', 'Idemili North', 'Idemili South', 'Ihiala', 'Njikoka', 'Nnewi North', 'Nnewi South', 'Ogbaru', 'Onitsha North', 'Onitsha South', 'Orumba North', 'Orumba South', 'Oyi'],
  Bauchi: ['Alkaleri', 'Bauchi', 'Bogoro', 'Damban', 'Darazo', 'Dass', 'Gamawa', 'Ganjuwa', 'Giade', 'Itas/Gadau', "Jama'are", 'Katagum', 'Kirfi', 'Misau', 'Ningi', 'Shira', 'Tafawa Balewa', 'Toro', 'Warji', 'Zaki'],
  Bayelsa: ['Brass', 'Ekeremor', 'Kolokuma/Opokuma', 'Nembe', 'Ogbia', 'Sagbama', 'Southern Ijaw', 'Yenagoa'],
  Benue: ['Ado', 'Agatu', 'Apa', 'Buruku', 'Gboko', 'Guma', 'Gwer East', 'Gwer West', 'Katsina-Ala', 'Konshisha', 'Kwande', 'Logo', 'Makurdi', 'Obi', 'Ogbadibo', 'Ohimini', 'Oju', 'Okpokwu', 'Otukpo', 'Tarka', 'Ukum', 'Ushongo', 'Vandeikya'],
  Borno: ['Abadam', 'Askira/Uba', 'Bama', 'Bayo', 'Biu', 'Chibok', 'Damboa', 'Dikwa', 'Gubio', 'Guzamala', 'Gwoza', 'Hawul', 'Jere', 'Kaga', 'Kala/Balge', 'Konduga', 'Kukawa', 'Kwaya Kusar', 'Mafa', 'Magumeri', 'Maiduguri', 'Marte', 'Mobbar', 'Monguno', 'Ngala', 'Nganzai', 'Shani'],
  'Cross River': ['Abi', 'Akamkpa', 'Akpabuyo', 'Bakassi', 'Bekwarra', 'Biase', 'Boki', 'Calabar Municipal', 'Calabar South', 'Etung', 'Ikom', 'Obanliku', 'Obubra', 'Obudu', 'Odukpani', 'Ogoja', 'Yakurr', 'Yala'],
  Delta: ['Aniocha North', 'Aniocha South', 'Bomadi', 'Burutu', 'Ethiope East', 'Ethiope West', 'Ika North East', 'Ika South', 'Isoko North', 'Isoko South', 'Ndokwa East', 'Ndokwa West', 'Okpe', 'Oshimili North', 'Oshimili South', 'Patani', 'Sapele', 'Udu', 'Ughelli North', 'Ughelli South', 'Ukwuani', 'Uvwie', 'Warri North', 'Warri South', 'Warri South West'],
  Ebonyi: ['Abakaliki', 'Afikpo North', 'Afikpo South', 'Ebonyi', 'Ezza North', 'Ezza South', 'Ikwo', 'Ishielu', 'Ivo', 'Izzi', 'Ohaozara', 'Ohaukwu', 'Onicha'],
  Edo: ['Akoko-Edo', 'Egor', 'Esan Central', 'Esan North-East', 'Esan South-East', 'Esan West', 'Etsako Central', 'Etsako East', 'Etsako West', 'Igueben', 'Ikpoba-Okha', 'Orhionmwon', 'Oredo', 'Ovia North-East', 'Ovia South-West', 'Owan East', 'Owan West', 'Uhunmwonde'],
  Ekiti: ['Ado Ekiti', 'Efon', 'Ekiti East', 'Ekiti South-West', 'Ekiti West', 'Emure', 'Gbonyin', 'Ido Osi', 'Ijero', 'Ikere', 'Ikole', 'Ilejemeje', 'Irepodun/Ifelodun', 'Ise/Orun', 'Moba', 'Oye'],
  Enugu: ['Aninri', 'Awgu', 'Enugu East', 'Enugu North', 'Enugu South', 'Ezeagu', 'Igbo Etiti', 'Igbo Eze North', 'Igbo Eze South', 'Isi Uzo', 'Nkanu East', 'Nkanu West', 'Nsukka', 'Oji River', 'Udenu', 'Udi', 'Uzo-Uwani'],
  Gombe: ['Akko', 'Balanga', 'Billiri', 'Dukku', 'Funakaye', 'Gombe', 'Kaltungo', 'Kwami', 'Nafada', 'Shongom', 'Yamaltu/Deba'],
  Imo: ['Aboh Mbaise', 'Ahiazu Mbaise', 'Ehime Mbano', 'Ezinihitte', 'Ideato North', 'Ideato South', 'Ihitte/Uboma', 'Ikeduru', 'Isiala Mbano', 'Isu', 'Mbaitoli', 'Ngor Okpala', 'Njaba', 'Nkwerre', 'Nwangele', 'Obowo', 'Oguta', 'Ohaji/Egbema', 'Okigwe', 'Onuimo', 'Orlu', 'Orsu', 'Oru East', 'Oru West', 'Owerri Municipal', 'Owerri North', 'Owerri West'],
  Jigawa: ['Auyo', 'Babura', 'Biriniwa', 'Birnin Kudu', 'Buji', 'Dutse', 'Gagarawa', 'Garki', 'Gumel', 'Guri', 'Gwaram', 'Gwiwa', 'Hadejia', 'Jahun', 'Kafin Hausa', 'Kaugama', 'Kazaure', 'Kiri Kasama', 'Kiyawa', 'Maigatari', 'Malam Madori', 'Miga', 'Ringim', 'Roni', 'Sule Tankarkar', 'Taura', 'Yankwashi'],
  Kaduna: ['Birnin Gwari', 'Chikun', 'Giwa', 'Igabi', 'Ikara', 'Jaba', "Jema'a", 'Kachia', 'Kaduna North', 'Kaduna South', 'Kagarko', 'Kajuru', 'Kaura', 'Kauru', 'Kubau', 'Kudan', 'Lere', 'Makarfi', 'Sabon Gari', 'Sanga', 'Soba', 'Zangon Kataf', 'Zaria'],
  Kano: ['Ajingi', 'Albasu', 'Bagwai', 'Bebeji', 'Bichi', 'Bunkure', 'Dala', 'Dambatta', 'Dawakin Kudu', 'Dawakin Tofa', 'Doguwa', 'Fagge', 'Gabasawa', 'Garko', 'Garun Mallam', 'Gaya', 'Gezawa', 'Gwale', 'Gwarzo', 'Kabo', 'Kano Municipal', 'Karaye', 'Kibiya', 'Kiru', 'Kumbotso', 'Kunchi', 'Kura', 'Madobi', 'Makoda', 'Minjibir', 'Nasarawa', 'Rano', 'Rimin Gado', 'Rogo', 'Shanono', 'Sumaila', 'Takai', 'Tarauni', 'Tofa', 'Tsanyawa', 'Tudun Wada', 'Ungogo', 'Warawa', 'Wudil'],
  Katsina: ['Bakori', 'Batagarawa', 'Batsari', 'Baure', 'Bindawa', 'Charanchi', 'Dandume', 'Danja', 'Dan Musa', 'Daura', 'Dutsi', 'Dutsin-Ma', 'Faskari', 'Funtua', 'Ingawa', 'Jibia', 'Kafur', 'Kaita', 'Kankara', 'Kankia', 'Katsina', 'Kurfi', 'Kusada', "Mai'Adua", 'Malumfashi', 'Mani', 'Mashi', 'Matazu', 'Musawa', 'Rimi', 'Sabuwa', 'Safana', 'Sandamu', 'Zango'],
  Kebbi: ['Aleiro', 'Arewa Dandi', 'Argungu', 'Augie', 'Bagudo', 'Birnin Kebbi', 'Bunza', 'Dandi', 'Fakai', 'Gwandu', 'Jega', 'Kalgo', 'Koko/Besse', 'Maiyama', 'Ngaski', 'Sakaba', 'Shanga', 'Suru', 'Wasagu/Danko', 'Yauri', 'Zuru'],
  Kogi: ['Adavi', 'Ajaokuta', 'Ankpa', 'Bassa', 'Dekina', 'Ibaji', 'Idah', 'Igalamela-Odolu', 'Ijumu', 'Kabba/Bunu', 'Kogi', 'Lokoja', 'Mopa-Muro', 'Ofu', 'Ogori/Magongo', 'Okehi', 'Okene', 'Olamaboro', 'Omala', 'Yagba East', 'Yagba West'],
  Kwara: ['Asa', 'Baruten', 'Edu', 'Ekiti', 'Ifelodun', 'Ilorin East', 'Ilorin South', 'Ilorin West', 'Irepodun', 'Isin', 'Kaiama', 'Moro', 'Offa', 'Oke Ero', 'Oyun', 'Pategi'],
  Lagos: ['Agege', 'Ajeromi-Ifelodun', 'Alimosho', 'Amuwo-Odofin', 'Apapa', 'Badagry', 'Epe', 'Eti-Osa', 'Ibeju-Lekki', 'Ifako-Ijaiye', 'Ikeja', 'Ikorodu', 'Kosofe', 'Lagos Island', 'Lagos Mainland', 'Mushin', 'Ojo', 'Oshodi-Isolo', 'Shomolu', 'Surulere'],
  Nasarawa: ['Akwanga', 'Awe', 'Doma', 'Karu', 'Keana', 'Keffi', 'Kokona', 'Lafia', 'Nasarawa', 'Nasarawa Egon', 'Obi', 'Toto', 'Wamba'],
  Niger: ['Agaie', 'Agwara', 'Bida', 'Borgu', 'Bosso', 'Chanchaga', 'Edati', 'Gbako', 'Gurara', 'Katcha', 'Kontagora', 'Lapai', 'Lavun', 'Magama', 'Mariga', 'Mashegu', 'Mokwa', 'Moya', 'Paikoro', 'Rafi', 'Rijau', 'Shiroro', 'Suleja', 'Tafa', 'Wushishi'],
  Ogun: ['Abeokuta North', 'Abeokuta South', 'Ado-Odo/Ota', 'Egbado North', 'Egbado South', 'Ewekoro', 'Ifo', 'Ijebu East', 'Ijebu North', 'Ijebu North East', 'Ijebu Ode', 'Ikenne', 'Imeko-Afon', 'Ipokia', 'Obafemi-Owode', 'Odeda', 'Odogbolu', 'Ogun Waterside', 'Remo North', 'Shagamu'],
  Ondo: ['Akoko North-East', 'Akoko North-West', 'Akoko South-East', 'Akoko South-West', 'Akure North', 'Akure South', 'Ese Odo', 'Idanre', 'Ifedore', 'Ilaje', 'Ile Oluji/Okeigbo', 'Irele', 'Odigbo', 'Okitipupa', 'Ondo East', 'Ondo West', 'Ose', 'Owo'],
  Osun: ['Aiyedaade', 'Aiyedire', 'Atakumosa East', 'Atakumosa West', 'Boluwaduro', 'Boripe', 'Ede North', 'Ede South', 'Egbedore', 'Ejigbo', 'Ife Central', 'Ife East', 'Ife North', 'Ife South', 'Ifedayo', 'Ifelodun', 'Ila', 'Ilesa East', 'Ilesa West', 'Irepodun', 'Irewole', 'Isokan', 'Iwo', 'Obokun', 'Odo Otin', 'Ola Oluwa', 'Olorunda', 'Oriade', 'Orolu', 'Osogbo'],
  Oyo: ['Afijio', 'Akinyele', 'Atiba', 'Atisbo', 'Egbeda', 'Ibadan North', 'Ibadan North-East', 'Ibadan North-West', 'Ibadan South-East', 'Ibadan South-West', 'Ibarapa Central', 'Ibarapa East', 'Ibarapa North', 'Ido', 'Irepo', 'Iseyin', 'Itesiwaju', 'Iwajowa', 'Kajola', 'Lagelu', 'Ogbomosho North', 'Ogbomosho South', 'Ogo Oluwa', 'Olorunsogo', 'Oluyole', 'Ona Ara', 'Orelope', 'Ori Ire', 'Oyo', 'Oyo West', 'Saki East', 'Saki West', 'Surulere'],
  Plateau: ['Barkin Ladi', 'Bassa', 'Bokkos', 'Jos East', 'Jos North', 'Jos South', 'Kanam', 'Kanke', 'Langtang North', 'Langtang South', 'Mangu', 'Mikang', 'Pankshin', "Qua'an Pan", 'Riyom', 'Shendam', 'Wase'],
  Rivers: ['Abua/Odual', 'Ahoada East', 'Ahoada West', 'Akuku-Toru', 'Andoni', 'Asari-Toru', 'Bonny', 'Degema', 'Eleme', 'Emohua', 'Etche', 'Gokana', 'Ikwerre', 'Khana', 'Obio/Akpor', 'Ogba/Egbema/Ndoni', 'Ogu/Bolo', 'Okrika', 'Omuma', 'Opobo/Nkoro', 'Oyigbo', 'Port Harcourt', 'Tai'],
  Sokoto: ['Binji', 'Bodinga', 'Dange Shuni', 'Gada', 'Goronyo', 'Gudu', 'Gwadabawa', 'Illela', 'Isa', 'Kebbe', 'Kware', 'Rabah', 'Sabon Birni', 'Shagari', 'Silame', 'Sokoto North', 'Sokoto South', 'Tambuwal', 'Tangaza', 'Tureta', 'Wamako', 'Wurno', 'Yabo'],
  Taraba: ['Ardo Kola', 'Bali', 'Donga', 'Gashaka', 'Gassol', 'Ibi', 'Jalingo', 'Karim Lamido', 'Kurmi', 'Lau', 'Sardauna', 'Takum', 'Ussa', 'Wukari', 'Yorro', 'Zing'],
  Yobe: ['Bade', 'Bursari', 'Damaturu', 'Fika', 'Fune', 'Geidam', 'Gujba', 'Gulani', 'Jakusko', 'Karasuwa', 'Machina', 'Nangere', 'Nguru', 'Potiskum', 'Tarmuwa', 'Yunusari', 'Yusufari'],
  Zamfara: ['Anka', 'Bakura', 'Birnin Magaji/Kiyaw', 'Bukkuyum', 'Bungudu', 'Gummi', 'Gusau', 'Kaura Namoda', 'Maradun', 'Maru', 'Shinkafi', 'Talata Mafara', 'Tsafe', 'Zurmi'],
  'Federal Capital Territory (Abuja)': ['Abaji', 'Bwari', 'Gwagwalada', 'Kuje', 'Kwali', 'Municipal Area Council'],
};

// Which electricity distribution company serves each state.
const STATE_DISCO = {
  Abia: 'Aba Power',
  Adamawa: 'Yola Electric',
  'Akwa Ibom': 'Port Harcourt Electric',
  Anambra: 'Enugu Electric',
  Bauchi: 'Jos Electric',
  Bayelsa: 'Port Harcourt Electric',
  Benue: 'Jos Electric',
  Borno: 'Yola Electric',
  'Cross River': 'Port Harcourt Electric',
  Delta: 'Benin Electric',
  Ebonyi: 'Enugu Electric',
  Edo: 'Benin Electric',
  Ekiti: 'Benin Electric',
  Enugu: 'Enugu Electric',
  Gombe: 'Jos Electric',
  Imo: 'Enugu Electric',
  Jigawa: 'Kano Electric',
  Kaduna: 'Kaduna Electric',
  Kano: 'Kano Electric',
  Katsina: 'Kano Electric',
  Kebbi: 'Kaduna Electric',
  Kogi: 'Abuja Electric',
  Kwara: 'Ibadan Electric',
  Lagos: 'Ikeja Electric',
  Nasarawa: 'Abuja Electric',
  Niger: 'Abuja Electric',
  Ogun: 'Ibadan Electric',
  Ondo: 'Benin Electric',
  Osun: 'Ibadan Electric',
  Oyo: 'Ibadan Electric',
  Plateau: 'Jos Electric',
  Rivers: 'Port Harcourt Electric',
  Sokoto: 'Kaduna Electric',
  Taraba: 'Yola Electric',
  Yobe: 'Yola Electric',
  Zamfara: 'Kaduna Electric',
  'Federal Capital Territory (Abuja)': 'Abuja Electric',
};

// Extra area notes for companies that share a state with another company.
const DISCO_AREA_NOTES = {
  'Eko Electric': 'Lagos (Lekki, Victoria Island, Ajah, Ijora and surrounding areas)',
};

const CATALOG = {
  networks: NETWORKS,
  plans: [
    { id: 'mtn-500mb', network: 'MTN', size: '500MB', validity: '30 days', priceNaira: 165 },
    { id: 'mtn-1gb', network: 'MTN', size: '1GB', validity: '30 days', priceNaira: 325 },
    { id: 'mtn-2gb', network: 'MTN', size: '2GB', validity: '30 days', priceNaira: 655 },
    { id: 'mtn-3gb', network: 'MTN', size: '3GB', validity: '30 days', priceNaira: 980 },
    { id: 'mtn-5gb', network: 'MTN', size: '5GB', validity: '30 days', priceNaira: 1630 },
    { id: 'mtn-10gb', network: 'MTN', size: '10GB', validity: '30 days', priceNaira: 3800 },
    { id: 'glo-1gb', network: 'Glo', size: '1GB', validity: '30 days', priceNaira: 335 },
    { id: 'glo-2gb', network: 'Glo', size: '2GB', validity: '30 days', priceNaira: 675 },
    { id: 'glo-5gb', network: 'Glo', size: '5GB', validity: '30 days', priceNaira: 1685 },
    { id: 'glo-10gb', network: 'Glo', size: '10GB', validity: '30 days', priceNaira: 3365 },
    { id: 'airtel-1gb', network: 'Airtel', size: '1GB', validity: '30 days', priceNaira: 355 },
    { id: 'airtel-2gb', network: 'Airtel', size: '2GB', validity: '30 days', priceNaira: 715 },
    { id: 'airtel-5gb', network: 'Airtel', size: '5GB', validity: '30 days', priceNaira: 1785 },
    { id: 'airtel-10gb', network: 'Airtel', size: '10GB', validity: '30 days', priceNaira: 3570 },
    { id: '9mobile-1gb', network: '9mobile', size: '1GB', validity: '30 days', priceNaira: 410 },
    { id: '9mobile-2gb', network: '9mobile', size: '2GB', validity: '30 days', priceNaira: 815 },
    { id: '9mobile-5gb', network: '9mobile', size: '5GB', validity: '30 days', priceNaira: 2040 },
    { id: '9mobile-10gb', network: '9mobile', size: '10GB', validity: '30 days', priceNaira: 4080 },
  ],
  discos: [
    'Ikeja Electric', 'Eko Electric', 'Abuja Electric', 'Ibadan Electric', 'Enugu Electric',
    'Port Harcourt Electric', 'Benin Electric', 'Kano Electric', 'Kaduna Electric', 'Jos Electric',
    'Yola Electric', 'Aba Power',
  ],
  giftCardBrands: [
    'Apple / iTunes', 'Amazon', 'Steam', 'Google Play', 'Xbox', 'PlayStation', 'Netflix',
    'Spotify', 'Sephora', 'Walmart', 'Razer Gold', 'Visa / Mastercard prepaid', 'Other',
  ],
  cableProviders: ['DSTV', 'GOtv', 'Startimes'],
  cablePackages: [
    { id: 'dstv-padi', provider: 'DSTV', name: 'Padi', priceNaira: 3010, period: '1 month' },
    { id: 'dstv-yanga', provider: 'DSTV', name: 'Yanga', priceNaira: 4285, period: '1 month' },
    { id: 'dstv-confam', provider: 'DSTV', name: 'Confam', priceNaira: 7550, period: '1 month' },
    { id: 'dstv-compact', provider: 'DSTV', name: 'Compact', priceNaira: 12750, period: '1 month' },
    { id: 'dstv-compact-plus', provider: 'DSTV', name: 'Compact Plus', priceNaira: 20195, period: '1 month' },
    { id: 'dstv-premium', provider: 'DSTV', name: 'Premium', priceNaira: 30295, period: '1 month' },
    { id: 'gotv-jinja', provider: 'GOtv', name: 'Jinja', priceNaira: 2295, period: '1 month' },
    { id: 'gotv-jolli', provider: 'GOtv', name: 'Jolli', priceNaira: 3365, period: '1 month' },
    { id: 'gotv-max', provider: 'GOtv', name: 'Max', priceNaira: 5915, period: '1 month' },
    { id: 'gotv-supa', provider: 'GOtv', name: 'Supa', priceNaira: 7750, period: '1 month' },
    { id: 'gotv-supa-plus', provider: 'GOtv', name: 'Supa+', priceNaira: 11220, period: '1 month' },
    { id: 'startimes-nova', provider: 'Startimes', name: 'Nova', priceNaira: 1735, period: '1 month' },
    { id: 'startimes-basic', provider: 'Startimes', name: 'Basic', priceNaira: 3365, period: '1 month' },
    { id: 'startimes-smart', provider: 'Startimes', name: 'Smart', priceNaira: 4285, period: '1 month' },
    { id: 'startimes-classic', provider: 'Startimes', name: 'Classic', priceNaira: 5200, period: '1 month' },
    { id: 'startimes-super', provider: 'Startimes', name: 'Super', priceNaira: 7445, period: '1 month' },
  ],
};

// 48 countries we buy gift cards from, and the currency that fills in for each.
const GIFT_COUNTRIES = {
  US: 'USD', UK: 'GBP', EU: 'EUR', Canada: 'CAD', Australia: 'AUD', Switzerland: 'CHF',
  Japan: 'JPY', China: 'CNY', Brazil: 'BRL', Mexico: 'MXN', India: 'INR', 'South Africa': 'ZAR',
  UAE: 'AED', Singapore: 'SGD', 'New Zealand': 'NZD', 'Hong Kong': 'HKD', Sweden: 'SEK',
  Norway: 'NOK', Denmark: 'DKK', Poland: 'PLN', Turkey: 'TRY', 'South Korea': 'KRW',
  'Saudi Arabia': 'SAR', Qatar: 'QAR', Kuwait: 'KWD', Israel: 'ILS', Thailand: 'THB',
  Malaysia: 'MYR', Indonesia: 'IDR', Philippines: 'PHP', Vietnam: 'VND', Egypt: 'EGP',
  Nigeria: 'NGN', Ghana: 'GHS', Kenya: 'KES', Argentina: 'ARS', Chile: 'CLP', Colombia: 'COP',
  Peru: 'PEN', Russia: 'RUB', Ukraine: 'UAH', Taiwan: 'TWD', Iceland: 'ISK',
  'Czech Republic': 'CZK', Hungary: 'HUF', Romania: 'RON', Pakistan: 'PKR', Bangladesh: 'BDT',
};

const CURRENCIES = [...new Set(Object.values(GIFT_COUNTRIES)), 'Other'];

const DEFAULT_SETTINGS = {
  bankName: 'Access Bank',
  accountName: 'Valore Top Up',
  accountNumber: '0123456789',
  supportEmail: 'valoretopup@gmail.com',
  supportPhone: '',
  electricityFeePercent: 2,
};

module.exports = {
  NETWORKS, NETWORK_LIMITS, AIRTIME_PRESETS, ELECTRICITY_AMOUNTS, DISCO_CODES,
  STATES, LGAS, STATE_DISCO, DISCO_AREA_NOTES, CATALOG, GIFT_COUNTRIES, CURRENCIES, DEFAULT_SETTINGS,
};
