import type { BookingStatus, Lang, TripDirection } from '@onward/shared'

/** Words that change with the trip direction (from the metro, or to the metro going home). */
export interface DirectionCopy {
  option: string
  ask: string
  dropPin: string
  countdown: string
  steps: [string, string, string]
}

export interface RiderCopy {
  langLabel: string
  assistant: string
  greeting: string
  needTrip: string
  from: string
  to: string
  chooseStation: string
  searchStation: string
  closed: string
  change: string
  minutes: string
  metroFare: string
  nextTrain: string
  typeHere: string
  listening: string
  connecting: string
  voiceHint: string
  stopVoice: string
  holdSeat: string
  pinLabel: (station: string) => string
  usePin: string
  yourName: string
  held: string
  bayPending: string
  pickupCode: string
  ridersInAuto: (n: number) => string
  each: string
  cancel: string
  status: Record<BookingStatus, string>
  directionLabel: string
  dir: Record<TripDirection, DirectionCopy>
  pickupAt: (time: string, place: string) => string
  catchTrain: (time: string, station: string) => string
  autoLabel: string
  autoPending: string
  womenOnly: string
  womenOnlyHelp: string
  womenOnlyBadge: string
  needsHelp: string
  needsHelpHelp: string
  needsHelpBadge: string
  permitChecked: string
  late: (min: number) => string
  report: string
  reportTitle: string
  reportHint: string
  reportPh: string
  reportSend: string
  reportSending: string
  reportDone: (category: string) => string
  reportClose: string
  saveVsSolo: (rupees: number) => string
  fasterThanWalking: (minutes: number) => string
  savedThisMonth: (rupees: number) => string
  savedChip: (rupees: number) => string
  fromGoogle: string
  openInMaps: string
  osm: string
  shareTrip: string
  sos: string
  sosConfirm: string
  shareText: (trip: { plate: string | null; driver: string | null; from: string; to: string; code: string; at: string }) => string
  payDriver: () => string
  payHow: string
  copied: string
  rateQ: string
  rateThanks: string
  rateUp: string
  rateDown: string
}

export const COPY: Record<Lang, RiderCopy> = {
  en: {
    langLabel: 'English',
    assistant: 'Metro ride assistant',
    greeting: 'Hi! Where are you travelling today? Say or type it, like “Vanaz to Maan, then Phase 3”. Or pick stations on the metro map above.',
    needTrip: 'Pick your metro trip first.',
    from: 'From',
    to: 'To',
    chooseStation: 'Choose station',
    searchStation: 'Search 53 stations',
    closed: 'Opening soon',
    change: 'Change at',
    minutes: 'min',
    metroFare: 'Metro fare',
    nextTrain: 'Arrives',
    typeHere: 'Type a message',
    listening: 'Listening… speak naturally',
    connecting: 'Connecting to Gemini…',
    voiceHint: 'Tap the mic and talk',
    stopVoice: 'Stop',
    holdSeat: 'Hold my seat',
    pinLabel: (s) => `Pinned spot near ${s}`,
    usePin: 'Use this spot',
    yourName: 'Your first name (for the driver)',
    held: 'Your seat is held',
    bayPending: 'Bay shown before arrival',
    pickupCode: 'Pickup code',
    ridersInAuto: (n) => `${n} ${n === 1 ? 'rider' : 'riders'} in this auto so far`,
    each: 'each',
    cancel: 'Cancel ride',
    status: { pooling: 'Finding co-riders', assigned: 'Auto assigned', boarding: 'Board now', riding: 'On the way', done: 'Done', cancelled: 'Cancelled' },
    directionLabel: 'Trip direction',
    dir: {
      from_metro: { option: 'From metro → office', ask: 'Where after the station?', dropPin: 'Drop a pin instead', countdown: 'Metro reaches', steps: ['On metro', 'Exit', 'In auto'] },
      to_metro: { option: 'To metro → home', ask: 'Where should the auto pick you up?', dropPin: 'Pin your pickup spot instead', countdown: 'Auto picks you up in', steps: ['Auto coming', 'In auto', 'At station'] },
    },
    pickupAt: (time, place) => `Auto picks you up at ${time} · ${place}`,
    catchTrain: (time, station) => `Catch the ${time} train at ${station}`,
    autoLabel: 'Your auto',
    autoPending: 'Driver shown once assigned',
    womenOnly: 'Share only with women riders',
    womenOnlyHelp: 'Self-declared. Your auto may take a little longer to fill.',
    womenOnlyBadge: 'Women only',
    needsHelp: 'I need help boarding',
    needsHelpHelp: 'Wheelchair, walking aid, older rider or heavy bags. You get the bay nearest the exit, room in the auto and 2 extra minutes.',
    needsHelpBadge: 'Help boarding',
    permitChecked: 'Permit checked',
    late: (m) => `Your train is ${m} min late. Your auto is holding at the bay.`,
    report: 'Report a problem',
    reportTitle: 'What went wrong?',
    reportHint: 'Say it or type it, in any language. It goes to the station team and the RTO report.',
    reportPh: 'e.g. Driver asked ₹80 instead of ₹35',
    reportSend: 'Send report',
    reportSending: 'Sending…',
    reportDone: (c) => `Filed as “${c}”. Thank you, the station team will see it today.`,
    reportClose: 'Close',
    saveVsSolo: (r) => `You save ₹${r} vs a solo auto`,
    fasterThanWalking: (m) => `${m} min faster than walking`,
    savedThisMonth: (r) => `Saved ₹${r} with Onward this month`,
    savedChip: (r) => `₹${r} saved`,
    fromGoogle: 'Results from Google Maps',
    openInMaps: 'Open in Google Maps',
    osm: '© OpenStreetMap',
    shareTrip: 'Share trip',
    sos: 'SOS 112',
    sosConfirm: 'Call 112, the emergency helpline?',
    shareText: (x) =>
      `I'm taking an Onward shared auto from ${x.from} to ${x.to} at ${x.at}.` +
      (x.plate ? ` Auto ${x.plate}${x.driver ? `, driver ${x.driver}` : ''}.` : ' Auto not assigned yet.') +
      ` Pickup code ${x.code}.`,
    payDriver: () => 'Pay the driver when you get off',
    payHow: 'UPI or cash · fixed split, no bargaining',
    copied: 'Trip details copied',
    rateQ: 'How was the ride?',
    rateThanks: 'Thanks. Maha Metro sees every rating.',
    rateUp: 'Good ride',
    rateDown: 'Bad ride',
  },
  hi: {
    langLabel: 'हिंदी',
    assistant: 'मेट्रो राइड सहायक',
    greeting: 'नमस्ते! आज कहाँ जा रहे हैं? बोलिए या लिखिए, जैसे “वनाज़ से माण, फिर फेज़ 3”. या ऊपर मेट्रो मैप से स्टेशन चुनें.',
    needTrip: 'पहले अपनी मेट्रो यात्रा चुनें.',
    from: 'से',
    to: 'तक',
    chooseStation: 'स्टेशन चुनें',
    searchStation: '53 स्टेशन खोजें',
    closed: 'जल्द खुलेगा',
    change: 'बदलें',
    minutes: 'मिनट',
    metroFare: 'मेट्रो किराया',
    nextTrain: 'पहुँचेगी',
    typeHere: 'संदेश लिखें',
    listening: 'सुन रहे हैं… आराम से बोलिए',
    connecting: 'Gemini से जुड़ रहे हैं…',
    voiceHint: 'माइक दबाएँ और बोलें',
    stopVoice: 'रोकें',
    holdSeat: 'मेरी सीट पक्की करें',
    pinLabel: (s) => `${s} के पास चुनी जगह`,
    usePin: 'यह जगह चुनें',
    yourName: 'आपका नाम (ड्राइवर के लिए)',
    held: 'आपकी सीट पक्की है',
    bayPending: 'बे पहुँचने से पहले दिखेगा',
    pickupCode: 'पिकअप कोड',
    ridersInAuto: (n) => `इस ऑटो में अभी ${n} यात्री`,
    each: 'प्रति व्यक्ति',
    cancel: 'राइड रद्द करें',
    status: { pooling: 'साथी ढूँढ रहे हैं', assigned: 'ऑटो तय', boarding: 'अब बैठें', riding: 'रास्ते में', done: 'पूरा', cancelled: 'रद्द' },
    directionLabel: 'यात्रा की दिशा',
    dir: {
      from_metro: { option: 'मेट्रो से → ऑफ़िस', ask: 'स्टेशन के बाद कहाँ?', dropPin: 'मैप पर पिन लगाएँ', countdown: 'मेट्रो पहुँचेगी', steps: ['मेट्रो में', 'एग्ज़िट', 'ऑटो में'] },
      to_metro: { option: 'मेट्रो तक → घर', ask: 'ऑटो आपको कहाँ से ले?', dropPin: 'पिकअप की जगह पर पिन लगाएँ', countdown: 'ऑटो आपको लेने आएगा', steps: ['ऑटो आ रहा है', 'ऑटो में', 'स्टेशन पर'] },
    },
    pickupAt: (time, place) => `ऑटो ${time} बजे आपको लेगा · ${place}`,
    catchTrain: (time, station) => `${station} से ${time} की मेट्रो पकड़ें`,
    autoLabel: 'आपका ऑटो',
    autoPending: 'ऑटो तय होते ही ड्राइवर दिखेगा',
    womenOnly: 'सिर्फ़ महिला यात्रियों के साथ शेयर करें',
    womenOnlyHelp: 'यह आपकी अपनी घोषणा है. ऑटो भरने में थोड़ा ज़्यादा समय लग सकता है.',
    womenOnlyBadge: 'सिर्फ़ महिलाएँ',
    needsHelp: 'मुझे बैठने में मदद चाहिए',
    needsHelpHelp: 'व्हीलचेयर, छड़ी, बुज़ुर्ग यात्री या भारी सामान. आपको निकास के सबसे पास वाला बे, ऑटो में जगह और 2 मिनट ज़्यादा मिलेंगे.',
    needsHelpBadge: 'मदद चाहिए',
    permitChecked: 'परमिट जाँचा गया',
    late: (m) => `आपकी ट्रेन ${m} मिनट लेट है। आपका ऑटो बे पर रुका है।`,
    report: 'शिकायत करें',
    reportTitle: 'क्या गड़बड़ हुई?',
    reportHint: 'बोलिए या लिखिए, किसी भी भाषा में। यह स्टेशन टीम और RTO रिपोर्ट में जाएगा।',
    reportPh: 'जैसे: ड्राइवर ने ₹35 की जगह ₹80 माँगे',
    reportSend: 'भेजें',
    reportSending: 'भेज रहे हैं…',
    reportDone: (c) => `“${c}” के रूप में दर्ज। धन्यवाद, स्टेशन टीम आज देखेगी।`,
    reportClose: 'बंद करें',
    saveVsSolo: (r) => `अकेले ऑटो से ₹${r} की बचत`,
    fasterThanWalking: (m) => `पैदल से ${m} मिनट जल्दी`,
    savedThisMonth: (r) => `इस महीने Onward से ₹${r} बचाए`,
    savedChip: (r) => `₹${r} बचे`,
    fromGoogle: 'Google Maps से नतीजे',
    openInMaps: 'Google Maps में खोलें',
    osm: '© OpenStreetMap',
    shareTrip: 'यात्रा शेयर करें',
    sos: 'SOS 112',
    sosConfirm: 'आपातकालीन हेल्पलाइन 112 पर कॉल करें?',
    shareText: (x) =>
      `मैं Onward शेयर्ड ऑटो से ${x.from} से ${x.to} जा रहा/रही हूँ, ${x.at} बजे.` +
      (x.plate ? ` ऑटो ${x.plate}${x.driver ? `, ड्राइवर ${x.driver}` : ''}.` : ' ऑटो अभी तय नहीं हुआ.') +
      ` पिकअप कोड ${x.code}.`,
    payDriver: () => 'उतरते समय ड्राइवर को भुगतान करें',
    payHow: 'UPI या नकद · किराया तय है, मोलभाव नहीं',
    copied: 'यात्रा की जानकारी कॉपी हुई',
    rateQ: 'सफ़र कैसा रहा?',
    rateThanks: 'धन्यवाद. महा मेट्रो हर रेटिंग देखता है.',
    rateUp: 'अच्छा सफ़र',
    rateDown: 'खराब सफ़र',
  },
  mr: {
    langLabel: 'मराठी',
    assistant: 'मेट्रो राइड सहाय्यक',
    greeting: 'नमस्कार! आज कुठे जायचंय? बोला किंवा लिहा, उदा. “वनाझ ते माण, मग फेज ३”. किंवा वरच्या मेट्रो नकाशावर स्टेशन निवडा.',
    needTrip: 'आधी मेट्रो प्रवास निवडा.',
    from: 'पासून',
    to: 'पर्यंत',
    chooseStation: 'स्टेशन निवडा',
    searchStation: '५३ स्टेशन शोधा',
    closed: 'लवकरच सुरू',
    change: 'बदला',
    minutes: 'मि',
    metroFare: 'मेट्रो भाडं',
    nextTrain: 'पोहोचेल',
    typeHere: 'संदेश लिहा',
    listening: 'ऐकतोय… सहज बोला',
    connecting: 'Gemini शी जोडतोय…',
    voiceHint: 'माइक दाबा आणि बोला',
    stopVoice: 'थांबा',
    holdSeat: 'माझी सीट राखून ठेवा',
    pinLabel: (s) => `${s} जवळची निवडलेली जागा`,
    usePin: 'ही जागा निवडा',
    yourName: 'तुमचं नाव (ड्रायव्हरसाठी)',
    held: 'तुमची सीट राखीव आहे',
    bayPending: 'पोहोचण्याआधी बे दिसेल',
    pickupCode: 'पिकअप कोड',
    ridersInAuto: (n) => `या रिक्षात आत्ता ${n} प्रवासी`,
    each: 'प्रत्येकी',
    cancel: 'राइड रद्द करा',
    status: { pooling: 'सोबती शोधतोय', assigned: 'रिक्षा ठरली', boarding: 'आता बसा', riding: 'रस्त्यात', done: 'पूर्ण', cancelled: 'रद्द' },
    directionLabel: 'प्रवासाची दिशा',
    dir: {
      from_metro: { option: 'मेट्रोपासून → ऑफिस', ask: 'स्टेशननंतर कुठे?', dropPin: 'नकाशावर पिन लावा', countdown: 'मेट्रो पोहोचेल', steps: ['मेट्रोत', 'एक्झिट', 'रिक्षात'] },
      to_metro: { option: 'मेट्रोपर्यंत → घर', ask: 'रिक्षाने तुम्हाला कुठून घ्यायचं?', dropPin: 'पिकअपच्या जागी पिन लावा', countdown: 'रिक्षा तुम्हाला घ्यायला येईल', steps: ['रिक्षा येतेय', 'रिक्षात', 'स्टेशनवर'] },
    },
    pickupAt: (time, place) => `रिक्षा ${time} वाजता तुम्हाला घेईल · ${place}`,
    catchTrain: (time, station) => `${station} वरून ${time} ची मेट्रो पकडा`,
    autoLabel: 'तुमची रिक्षा',
    autoPending: 'रिक्षा ठरली की ड्रायव्हर दिसेल',
    womenOnly: 'फक्त महिला प्रवाशांसोबत शेअर करा',
    womenOnlyHelp: 'हे तुम्ही स्वतः सांगितलेलं आहे. रिक्षा भरायला थोडा जास्त वेळ लागू शकतो.',
    womenOnlyBadge: 'फक्त महिला',
    needsHelp: 'मला बसायला मदत हवी आहे',
    needsHelpHelp: 'व्हीलचेअर, काठी, ज्येष्ठ प्रवासी किंवा जड सामान. तुम्हाला बाहेर पडण्याच्या सर्वात जवळचा बे, रिक्षात जागा आणि 2 मिनिटं जास्त मिळतील.',
    needsHelpBadge: 'मदत हवी',
    permitChecked: 'परमिट तपासलं',
    late: (m) => `तुमची ट्रेन ${m} मिनिटं उशिरा आहे. तुमची रिक्षा बे वर थांबली आहे.`,
    report: 'तक्रार करा',
    reportTitle: 'काय चुकलं?',
    reportHint: 'बोला किंवा लिहा, कोणत्याही भाषेत. हे स्टेशन टीम आणि RTO अहवालात जाईल.',
    reportPh: 'उदा. ड्रायव्हरने ₹35 ऐवजी ₹80 मागितले',
    reportSend: 'पाठवा',
    reportSending: 'पाठवत आहे…',
    reportDone: (c) => `“${c}” म्हणून नोंदवलं. धन्यवाद, स्टेशन टीम आज पाहील.`,
    reportClose: 'बंद करा',
    saveVsSolo: (r) => `एकट्या रिक्षापेक्षा ₹${r} वाचले`,
    fasterThanWalking: (m) => `चालण्यापेक्षा ${m} मिनिटं लवकर`,
    savedThisMonth: (r) => `या महिन्यात Onward मुळे ₹${r} वाचले`,
    savedChip: (r) => `₹${r} वाचले`,
    fromGoogle: 'Google Maps वरचे निकाल',
    openInMaps: 'Google Maps मध्ये उघडा',
    osm: '© OpenStreetMap',
    shareTrip: 'प्रवास शेअर करा',
    sos: 'SOS 112',
    sosConfirm: 'आपत्कालीन हेल्पलाइन 112 ला कॉल करायचा?',
    shareText: (x) =>
      `मी Onward शेअर रिक्षाने ${x.from} ते ${x.to} जात आहे, ${x.at} वाजता.` +
      (x.plate ? ` रिक्षा ${x.plate}${x.driver ? `, चालक ${x.driver}` : ''}.` : ' रिक्षा अजून ठरली नाही.') +
      ` पिकअप कोड ${x.code}.`,
    payDriver: () => 'उतरताना चालकाला पैसे द्या',
    payHow: 'UPI किंवा रोख · भाडं ठरलेलं, घासाघीस नाही',
    copied: 'प्रवासाची माहिती कॉपी झाली',
    rateQ: 'प्रवास कसा झाला?',
    rateThanks: 'धन्यवाद. महा मेट्रो प्रत्येक रेटिंग पाहते.',
    rateUp: 'चांगला प्रवास',
    rateDown: 'वाईट प्रवास',
  },
}

export const LANGS: readonly Lang[] = ['en', 'mr', 'hi']
