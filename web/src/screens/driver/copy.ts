export type DriverLang = 'en' | 'mr'

export interface DriverCopy {
  label: string
  checkInTitle: string
  checkInSub: string
  name: string
  namePh: string
  nameError: string
  plate: string
  platePh: string
  plateError: string
  station: string
  stationPh: string
  stationError: string
  noStations: string
  language: string
  join: string
  joining: string
  restoring: string
  retry: string
  checkInAgain: string
  yourPlace: string
  today: (rides: number, rupees: number) => string
  ahead: (n: number) => string
  outOfQueue: string
  nextMetro: string
  noTrains: string
  minutes: (n: number) => string
  demand: string
  noDemand: string
  leave: string
  newRide: string
  bay: string
  metro: string
  riders: (n: number) => string
  total: string
  perRider: (fare: number) => string
  trip: (km: string, min: number) => string
  listen: string
  decline: string
  accept: string
  sayYes: string
  listening: string
  heardNo: string
  micError: string
  expired: string
  goTo: (bay: number | null) => string
  pickupCode: string
  codeHint: string
  earnings: string
  train: (time: string) => string
  boardingNow: string
  rideDone: string
  rideDoneSub: (total: number) => string
  outOfLine: string
  outOfLineSub: string
  rejoin: string
  changeDetails: string
  dismiss: string
  announcement: (zone: string, riders: number, total: number) => string
  womenRiders: string
  helpRider: string
  permitChecked: string
  permitCta: string
  permitSub: string
  permitReading: string
  permitFail: string
  late: (min: number) => string
  talk: string
  talkConnecting: string
  talkEnd: string
  talkEnded: string
  talkError: string
  you: string
  dispatch: string
  returnTrip: string
  pickupBy: string
  pickupAt: (area: string, time: string) => string
  dropAt: (station: string) => string
  driveTo: (area: string, time: string) => string
  pickedUp: string
  onBoard: (station: string) => string
  returnAnnouncement: (area: string, time: string, station: string, riders: number, total: number) => string
}

export const DRIVER_COPY: Record<DriverLang, DriverCopy> = {
  en: {
    label: 'English',
    checkInTitle: 'Join the auto line',
    checkInSub: 'Check in at the stand. Rides come to you in line order. No app to install.',
    name: 'Your name',
    namePh: 'e.g. Ganesh Jadhav',
    nameError: 'Enter your name (at least 2 letters).',
    plate: 'Auto number plate',
    platePh: 'MH 12 AB 1234',
    plateError: 'Use a Maharashtra plate like MH 12 AB 1234.',
    station: 'Metro station',
    stationPh: 'Search stations',
    stationError: 'Pick a station from the list.',
    noStations: 'No open station matches',
    language: 'Language',
    join: 'Join the line',
    joining: 'Joining…',
    restoring: 'Finding your place in line…',
    retry: 'Try again',
    checkInAgain: 'Check in again',
    yourPlace: 'Your place in line',
    today: (n, r) => `Today: ${n} ${n === 1 ? 'ride' : 'rides'} · ₹${r} earned`,
    ahead: (n) => (n === 0 ? 'You are first. The next ride is yours.' : `${n} ${n === 1 ? 'auto' : 'autos'} ahead of you`),
    outOfQueue: 'Not in line right now',
    nextMetro: 'Next metro',
    noTrains: 'No more trains today',
    minutes: (n) => `${n} min`,
    demand: 'Riders waiting by area',
    noDemand: 'No bookings yet for the next trains.',
    leave: 'Leave line',
    newRide: 'New shared ride',
    bay: 'Bay',
    metro: 'Metro',
    riders: (n) => `${n} ${n === 1 ? 'rider' : 'riders'}`,
    total: 'you earn',
    perRider: (fare) => `₹${fare} each`,
    trip: (km, min) => `${km} km · ~${min} min`,
    listen: 'Listen',
    decline: 'Skip',
    accept: 'Accept',
    sayYes: 'Say “yes” / “ho” to accept',
    listening: 'Listening…',
    heardNo: 'Didn’t hear a yes. Tap Accept or try again.',
    micError: 'Microphone not available. Tap Accept.',
    expired: 'Time’s up',
    goTo: (bay) => (bay === null ? 'Go to the stand' : `Go to Bay ${bay}`),
    pickupCode: 'Pickup code',
    codeHint: 'Riders will show you this code',
    earnings: 'You earn',
    train: (time) => `Metro arrives ${time}`,
    boardingNow: 'Riders are boarding now',
    rideDone: 'Ride done — rejoin the line',
    rideDoneSub: (total) => `You earned ₹${total} on that ride.`,
    outOfLine: 'You are out of the line',
    outOfLineSub: 'Rejoin to get the next ride from this stand.',
    rejoin: 'Rejoin the line',
    changeDetails: 'Change details',
    dismiss: 'Dismiss',
    announcement: (zone, riders, total) => `New shared ride. ${zone}. ${riders} ${riders === 1 ? 'rider' : 'riders'}. ${total} rupees in total. Say yes to accept.`,
    womenRiders: 'Women riders',
    helpRider: 'Rider needs help boarding · 2 extra min',
    permitChecked: 'Permit checked',
    permitCta: 'Photo your permit',
    permitSub: 'Riders see a “Permit checked” badge on your auto',
    permitReading: 'Reading your permit…',
    permitFail: 'Could not check it',
    late: (m) => `Train ${m} min late · wait at your bay, riders know`,
    talk: 'Talk — answer by voice',
    talkConnecting: 'Connecting…',
    talkEnd: 'Stop talking',
    talkEnded: 'Answer sent.',
    talkError: 'Voice stopped. Tap Accept or Skip.',
    you: 'You',
    dispatch: 'Onward',
    returnTrip: 'Return trip to the metro',
    pickupBy: 'Pick up by',
    pickupAt: (area, time) => `Pick up at ${area} by ${time}`,
    dropAt: (station) => `→ drop at ${station}`,
    driveTo: (area, time) => `Drive to ${area} by ${time}`,
    pickedUp: 'Riders picked up',
    onBoard: (station) => `Riders on board — drop them at ${station}`,
    returnAnnouncement: (area, time, station, riders, total) =>
      `Return trip. Pick up ${riders} ${riders === 1 ? 'rider' : 'riders'} at ${area} by ${time} and drop them at ${station} metro. ${total} rupees in total.`,
  },
  mr: {
    label: 'मराठी',
    checkInTitle: 'रिक्षा रांगेत या',
    checkInSub: 'स्टँडवर चेक-इन करा. भाडं रांगेच्या क्रमाने मिळेल. ॲप लागत नाही.',
    name: 'तुमचं नाव',
    namePh: 'उदा. गणेश जाधव',
    nameError: 'नाव लिहा (किमान २ अक्षरं).',
    plate: 'रिक्षा नंबर',
    platePh: 'MH 12 AB 1234',
    plateError: 'MH 12 AB 1234 असा महाराष्ट्राचा नंबर लिहा.',
    station: 'मेट्रो स्टेशन',
    stationPh: 'स्टेशन शोधा',
    stationError: 'यादीतून स्टेशन निवडा.',
    noStations: 'असं सुरू असलेलं स्टेशन नाही',
    language: 'भाषा',
    join: 'रांगेत या',
    joining: 'जोडत आहे…',
    restoring: 'रांगेत तुमची जागा शोधत आहे…',
    retry: 'पुन्हा प्रयत्न करा',
    checkInAgain: 'पुन्हा चेक-इन करा',
    yourPlace: 'रांगेत तुमचा नंबर',
    today: (n, r) => `आज: ${n} भाडी · ₹${r} कमाई`,
    ahead: (n) => (n === 0 ? 'तुम्ही पहिले आहात. पुढचं भाडं तुमचं.' : `तुमच्या पुढे ${n} रिक्षा`),
    outOfQueue: 'सध्या रांगेत नाही',
    nextMetro: 'पुढची मेट्रो',
    noTrains: 'आज आणखी मेट्रो नाही',
    minutes: (n) => `${n} मि.`,
    demand: 'भागानुसार प्रवासी',
    noDemand: 'पुढच्या मेट्रोसाठी अजून बुकिंग नाही.',
    leave: 'रांग सोडा',
    newRide: 'नवीन शेअर भाडं',
    bay: 'बे',
    metro: 'मेट्रो',
    riders: (n) => `${n} प्रवासी`,
    total: 'तुमची कमाई',
    perRider: (fare) => `प्रत्येकी ₹${fare}`,
    trip: (km, min) => `${km} किमी · ~${min} मि.`,
    listen: 'ऐका',
    decline: 'नको',
    accept: 'स्वीकारा',
    sayYes: '“हो” म्हणा आणि स्वीकारा',
    listening: 'ऐकतोय…',
    heardNo: '“हो” ऐकू आलं नाही. स्वीकारा दाबा किंवा पुन्हा बोला.',
    micError: 'मायक्रोफोन चालत नाही. स्वीकारा दाबा.',
    expired: 'वेळ संपली',
    goTo: (bay) => (bay === null ? 'स्टँडकडे चला' : `बे ${bay} कडे चला`),
    pickupCode: 'प्रवाशांचा कोड',
    codeHint: 'प्रवासी हा कोड दाखवतील',
    earnings: 'तुमची कमाई',
    train: (time) => `मेट्रो ${time} ला येईल`,
    boardingNow: 'प्रवासी बसत आहेत',
    rideDone: 'भाडं पूर्ण — पुन्हा रांगेत या',
    rideDoneSub: (total) => `या भाड्यात तुम्ही ₹${total} कमावले.`,
    outOfLine: 'तुम्ही रांगेत नाही',
    outOfLineSub: 'या स्टँडवरचं पुढचं भाडं हवं असेल तर पुन्हा रांगेत या.',
    rejoin: 'पुन्हा रांगेत या',
    changeDetails: 'माहिती बदला',
    dismiss: 'ठीक आहे',
    announcement: (zone, riders, total) => `नवीन शेअर भाडं. ${zone}. ${riders} प्रवासी. एकूण ${total} रुपये. स्वीकारायचं असेल तर हो म्हणा.`,
    womenRiders: 'महिला प्रवासी',
    helpRider: 'प्रवाशाला बसायला मदत हवी · 2 मिनिटं जास्त',
    permitChecked: 'परमिट तपासलं',
    permitCta: 'परमिटचा फोटो काढा',
    permitSub: 'प्रवाशांना तुमच्या रिक्षावर “परमिट तपासलं” दिसेल',
    permitReading: 'परमिट वाचत आहे…',
    permitFail: 'तपासता आलं नाही',
    late: (m) => `ट्रेन ${m} मिनिटं उशिरा · बे वर थांबा, प्रवाशांना कळवलं आहे`,
    talk: 'बोला — आवाजाने उत्तर द्या',
    talkConnecting: 'जोडत आहे…',
    talkEnd: 'बोलणं थांबवा',
    talkEnded: 'उत्तर पाठवलं.',
    talkError: 'आवाज बंद झाला. स्वीकारा किंवा नको दाबा.',
    you: 'तुम्ही',
    dispatch: 'Onward',
    returnTrip: 'मेट्रोकडे परतीचं भाडं',
    pickupBy: 'पिकअप',
    pickupAt: (area, time) => `${area} येथून ${time} पर्यंत प्रवासी घ्या`,
    dropAt: (station) => `→ ${station} स्टेशनला सोडा`,
    driveTo: (area, time) => `${time} पर्यंत ${area} ला पोहोचा`,
    pickedUp: 'प्रवासी बसले',
    onBoard: (station) => `प्रवासी बसले — ${station} स्टेशनला सोडा`,
    returnAnnouncement: (area, time, station, riders, total) =>
      `परतीचं भाडं. ${area} येथून ${time} पर्यंत ${riders} प्रवासी घ्या आणि ${station} मेट्रो स्टेशनला सोडा. एकूण ${total} रुपये.`,
  },
}
