import { Banknote, Box, ScanEye, ScanText, Sparkles } from 'lucide-react'

export type Language = 'te' | 'en'
export const features = [
  { id: 'scene', icon: ScanEye, en: 'Describe scene', te: 'దృశ్యాన్ని వివరించు', route: 'analyze', commands: ['describe scene', 'describe the scene', 'దృశ్యాన్ని వివరించు', 'దృశ్యాన్ని వివరించండి'] },
  { id: 'objects', icon: Box, en: 'Identify objects', te: 'వస్తువులను గుర్తించు', route: 'analyze', commands: ['identify objects', 'వస్తువులను గుర్తించు', 'వస్తువులను గుర్తించండి'] },
  { id: 'text', icon: ScanText, en: 'Read text', te: 'అక్షరాలను చదువు', route: 'read-text', commands: ['read text', 'read the text', 'అక్షరాలను చదువు', 'అక్షరాలను చదవండి'] },
  { id: 'currency', icon: Banknote, en: 'Check currency', te: 'నోటు విలువను గుర్తించు', route: 'currency', commands: ['check currency', 'identify currency', 'నోటు విలువను గుర్తించు', 'నోటు విలువను గుర్తించండి'] },
  { id: 'ask', icon: Sparkles, en: 'Ask AI', te: 'AIని అడుగు', route: 'ask', commands: [] },
] as const
export type Mode = typeof features[number]['id']

export const copy = {
  en: {
    skip: 'Skip to assistant', assistant: 'Assistant', trusted: 'Trusted contact', language: 'Application language',
    tagline: 'Your Voice. Your Vision.',
    title: 'Visual assistant', intro: 'Use your camera or choose a photo, then tell ISEEU AI what you want to know.',
    image: 'Camera & image', emptyImage: 'Camera is off', enable: 'Start camera', close: 'Stop camera', capture: 'Capture photo',
    upload: 'Upload image', selected: 'Photo ready', captured: 'Selected photo for analysis', formats: 'JPEG, PNG or WebP · up to 8 MB',
    cameraUnavailable: 'Camera access requires HTTPS or localhost. You can upload an image.',
    cameraError: 'Could not open the camera. Check your browser permissions or upload a photo.',
    cameraReady: 'Camera ready.', cameraStopped: 'Camera stopped.', captureError: 'Could not capture a photo. Try again.',
    analysisReady: 'Answer ready.', cooldown: 'The AI service is busy. Analysis will be available after a short wait.',
    cameraWaiting: 'Waiting for camera permission…', cameraNotReady: 'Wait for the camera preview before taking a photo.',
    options: 'What would you like to do?', voice: 'Voice commands', mic: 'Start listening', listening: 'Stop listening',
    voiceActive: 'Listening…',
    voiceHelp: 'Say “Take a photo” to capture, or say “Read text,” “Describe scene,” or ask a question to capture and analyze in one step.',
    voicePrivacy: 'Your browser may send microphone audio to its speech service.',
    voiceUnavailable: 'Speech recognition is unavailable in this browser. Use the task buttons or type a question.',
    voiceError: 'Speech recognition could not hear or process your command. Try again or use the controls.',
    voiceLanguage: 'The browser could not recognize speech in the selected language. Use the task buttons or type a question.',
    heard: 'Heard', askLabel: 'Your question about the image', askPlaceholder: 'What is on the table?',
    run: 'Analyze photo', analyzing: 'Analyzing photo…', needImage: 'Capture or upload a photo first.',
    needQuestion: 'Enter a question about the image.', invalidImage: 'Choose a JPEG, PNG, or WebP image up to 8 MB.',
    response: 'AI response', responseEmpty: 'Your answer will appear here after you analyze a photo.',
    responseLanguage: 'Analyze the photo again to get an answer in English.',
    repeat: 'Read / repeat', stop: 'Stop audio', autoplay: 'Read updates and answers aloud',
    noReadableText: 'No readable text was found.',
    noVoice: 'No matching speech voice is available on this device. The answer is available as text.',
    speechSpeed: 'Speech speed',
    audioBlocked: 'Your browser blocked automatic audio. Select Read / repeat to play the answer.',
    speechError: 'Audio playback failed. Read the answer here or try Read / repeat.',
    offline: 'Could not reach the assistant. Check the connection and try again.',
    unconfigured: 'Image analysis requires an AI provider and vision model configured on the server.',
    analysisTimeout: 'AI took too long to respond. Please try again.',
    invalidPhoto: 'The image is invalid, animated, or too large in pixel dimensions.',
    invalidRequest: 'The analysis request is invalid. Check your photo and try again.',
    providerKey: 'The AI provider rejected the API key.',
    providerAccess: 'The AI provider denied access. Check the key, project, and model permissions.',
    providerModel: 'The AI model or endpoint was not found. Check the server configuration.',
    providerQuota: 'The AI provider rate or quota limit was reached. Try again later.',
    providerRejected: 'The AI provider rejected the request. Check model image support and provider availability.',
    providerAnswer: 'The AI provider could not return a usable answer. Try again or check the provider configuration.',
    analysisFailed: 'The photo could not be analyzed. Please try again.',
    currency: 'Currency identification is an estimate. Verify the denomination independently before using it.',
    safety: 'AI can miss details. Use your usual mobility aids and judgment.',
    contactHelp: 'Save a phone number on this device. Calling opens your phone app.',
    phone: 'Phone number', save: 'Save number', call: 'Call trusted contact', remove: 'Remove number',
    invalidPhone: 'Enter a phone number with 7–15 digits and an optional country code.',
    saved: 'Trusted contact saved.', removed: 'Trusted contact removed.', storageError: 'This browser could not save contact settings.',
  },
  te: {
    skip: 'సహాయకానికి వెళ్లండి', assistant: 'సహాయకం', trusted: 'విశ్వసనీయ సంప్రదింపు', language: 'యాప్ భాష',
    tagline: 'మీ స్వరం. మీ దృష్టి.',
    title: 'దృశ్య సహాయకం', intro: 'కెమెరా వాడండి లేదా ఫోటోను ఎంచుకోండి. మీరు తెలుసుకోవాలనుకున్నది ISEEU AIని అడగండి.',
    image: 'కెమెరా & చిత్రం', emptyImage: 'కెమెరా ఆఫ్‌లో ఉంది', enable: 'కెమెరా ఆన్', close: 'కెమెరా ఆఫ్', capture: 'ఫోటో తీయండి',
    upload: 'చిత్రాన్ని ఎంచుకోండి', selected: 'ఫోటో సిద్ధంగా ఉంది', captured: 'విశ్లేషణ కోసం ఎంచుకున్న ఫోటో', formats: 'JPEG, PNG లేదా WebP · గరిష్ఠంగా 8 MB',
    cameraUnavailable: 'కెమెరా కోసం HTTPS లేదా localhost అవసరం. మీరు చిత్రాన్ని ఎంచుకోవచ్చు.',
    cameraError: 'కెమెరా తెరవలేకపోయాము. అనుమతులను తనిఖీ చేయండి లేదా చిత్రాన్ని ఎంచుకోండి.',
    cameraReady: 'కెమెరా సిద్ధంగా ఉంది.', cameraStopped: 'కెమెరా ఆపబడింది.', captureError: 'ఫోటో తీయలేకపోయాము. మళ్లీ ప్రయత్నించండి.',
    analysisReady: 'సమాధానం సిద్ధంగా ఉంది.', cooldown: 'AI సేవ ప్రస్తుతం బిజీగా ఉంది. కొద్దిసేపటి తర్వాత విశ్లేషణ అందుబాటులోకి వస్తుంది.',
    cameraWaiting: 'కెమెరా అనుమతి కోసం వేచి ఉంది…', cameraNotReady: 'ఫోటో తీసే ముందు కెమెరా సిద్ధమయ్యే వరకు ఆగండి.',
    options: 'మీరు ఏం చేయాలనుకుంటున్నారు?', voice: 'వాయిస్ ఆదేశాలు', mic: 'వినడం ప్రారంభించు', listening: 'వినడం ఆపు',
    voiceActive: 'వింటున్నాము…',
    voiceHelp: 'ఫోటో తీయడానికి “ఫోటో తీయండి” అని చెప్పండి. ఒకే దశలో ఫోటో తీసి విశ్లేషించడానికి “అక్షరాలను చదువు”, “దృశ్యాన్ని వివరించు” అని చెప్పండి లేదా ప్రశ్న అడగండి.',
    voicePrivacy: 'మీ బ్రౌజర్ మైక్రోఫోన్ ఆడియోను తన వాయిస్ సేవకు పంపవచ్చు.',
    voiceUnavailable: 'ఈ బ్రౌజర్‌లో మాటలను గుర్తించే సదుపాయం లేదు. బటన్‌లను వాడండి లేదా ప్రశ్నను టైప్ చేయండి.',
    voiceError: 'మీ మాటను గుర్తించలేకపోయాము. మళ్లీ ప్రయత్నించండి లేదా బటన్‌లను వాడండి.',
    voiceLanguage: 'ఎంచుకున్న భాషలో మాటలను బ్రౌజర్ గుర్తించలేకపోయింది. బటన్‌లను వాడండి లేదా ప్రశ్నను టైప్ చేయండి.',
    heard: 'విన్నది', askLabel: 'చిత్రం గురించి మీ ప్రశ్న', askPlaceholder: 'బల్లపై ఏముంది?',
    run: 'ఫోటోను విశ్లేషించండి', analyzing: 'ఫోటోను విశ్లేషిస్తోంది…', needImage: 'ముందుగా ఫోటో తీయండి లేదా చిత్రాన్ని ఎంచుకోండి.',
    needQuestion: 'చిత్రం గురించి ఒక ప్రశ్నను నమోదు చేయండి.', invalidImage: '8 MB లోపు JPEG, PNG లేదా WebP చిత్రాన్ని ఎంచుకోండి.',
    response: 'AI సమాధానం', responseEmpty: 'ఫోటో విశ్లేషణ తర్వాత మీ సమాధానం ఇక్కడ కనిపిస్తుంది.',
    responseLanguage: 'తెలుగులో సమాధానం పొందడానికి ఫోటోను మళ్లీ విశ్లేషించండి.',
    repeat: 'చదువు / మళ్లీ వినండి', stop: 'ఆడియో ఆపు', autoplay: 'స్థితి సమాచారం మరియు సమాధానాలను చదవండి',
    noReadableText: 'చదవగలిగే అక్షరాలు కనిపించలేదు.',
    noVoice: 'ఈ బ్రౌజర్‌లో తెలుగు (te-IN) వాయిస్ అందుబాటులో లేదు. సమాధానాన్ని ఇక్కడ చదవవచ్చు.',
    speechSpeed: 'మాట్లాడే వేగం',
    audioBlocked: 'బ్రౌజర్ ఆడియోను అడ్డుకుంది. సమాధానం వినడానికి చదువు / మళ్లీ వినండి బటన్‌ను ఎంచుకోండి.',
    speechError: 'ఆడియో ప్లే కాలేదు. సమాధానాన్ని ఇక్కడ చదవండి లేదా మళ్లీ ప్రయత్నించండి.',
    offline: 'సహాయకానికి కనెక్ట్ కాలేదు. కనెక్షన్ తనిఖీ చేసి మళ్లీ ప్రయత్నించండి.',
    unconfigured: 'చిత్ర విశ్లేషణ కోసం సర్వర్‌లో AI సేవ, మోడల్ మరియు కీ అమర్చాలి.',
    analysisTimeout: 'AI సమాధానం ఇవ్వడానికి చాలా సమయం తీసుకుంది. మళ్లీ ప్రయత్నించండి.',
    invalidPhoto: 'చిత్రం చెల్లదు, యానిమేషన్‌తో ఉంది లేదా దాని పిక్సెల్ పరిమాణం చాలా పెద్దది.',
    invalidRequest: 'విశ్లేషణ అభ్యర్థన చెల్లదు. ఫోటోను తనిఖీ చేసి మళ్లీ ప్రయత్నించండి.',
    providerKey: 'AI సేవ API కీని తిరస్కరించింది.',
    providerAccess: 'AI సేవ ప్రాప్యతను నిరాకరించింది. కీ, ప్రాజెక్ట్ మరియు మోడల్ అనుమతులను తనిఖీ చేయండి.',
    providerModel: 'AI మోడల్ లేదా ఎండ్‌పాయింట్ కనబడలేదు. సర్వర్ కాన్ఫిగరేషన్‌ను తనిఖీ చేయండి.',
    providerQuota: 'AI సేవ వినియోగ పరిమితి లేదా కోటా ముగిసింది. కొంతసేపటి తర్వాత మళ్లీ ప్రయత్నించండి.',
    providerRejected: 'AI సేవ అభ్యర్థనను తిరస్కరించింది. మోడల్ చిత్రాలను స్వీకరిస్తుందో, సేవ అందుబాటులో ఉందో తనిఖీ చేయండి.',
    providerAnswer: 'AI సేవ సరైన సమాధానం ఇవ్వలేకపోయింది. మళ్లీ ప్రయత్నించండి లేదా సేవ కాన్ఫిగరేషన్‌ను తనిఖీ చేయండి.',
    analysisFailed: 'ఫోటోను విశ్లేషించలేకపోయాము. మళ్లీ ప్రయత్నించండి.',
    currency: 'నోటు లేదా నాణెం విలువ ఒక అంచనా మాత్రమే. ఉపయోగించే ముందు విలువను స్వతంత్రంగా నిర్ధారించుకోండి.',
    safety: 'AI కొన్ని వివరాలను తప్పించవచ్చు. మీ సాధారణ కదలిక సహాయకాలను మరియు మీ విచక్షణను ఉపయోగించండి.',
    contactHelp: 'ఈ పరికరంలో ఫోన్ నంబర్‌ను సేవ్ చేయండి. కాల్ బటన్ మీ ఫోన్ యాప్‌ను తెరుస్తుంది.',
    phone: 'ఫోన్ నంబర్', save: 'నంబర్ సేవ్ చేయండి', call: 'విశ్వసనీయ వ్యక్తికి కాల్ చేయండి', remove: 'నంబర్ తొలగించండి',
    invalidPhone: '7–15 అంకెల ఫోన్ నంబర్‌ను నమోదు చేయండి. దేశ కోడ్‌ను కూడా చేర్చవచ్చు.',
    saved: 'సంప్రదింపు సేవ్ అయింది.', removed: 'సంప్రదింపు తొలగించబడింది.', storageError: 'ఈ బ్రౌజర్ సంప్రదింపును సేవ్ చేయలేకపోయింది.',
  },
}

// The API returns English details to existing clients. Resolve known details to UI copy keys.
const apiDetails = [
  'needQuestion', 'invalidPhoto', 'providerKey', 'providerAccess', 'providerModel',
  'providerQuota', 'providerRejected', 'providerAnswer',
] as const

export function analysisError(status: number, detail: unknown): keyof typeof copy.en {
  if (status === 429) return 'providerQuota'
  if (status === 413 || status === 415) return 'invalidImage'
  if (status === 503) return 'unconfigured'
  if (status === 504) return 'analysisTimeout'
  const knownDetail = apiDetails.find(key => copy.en[key] === detail)
  if (knownDetail) return knownDetail
  if (status === 400 || status === 422) return 'invalidRequest'
  if (status === 502) return 'providerRejected'
  return 'analysisFailed'
}
