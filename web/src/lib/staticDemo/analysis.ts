// Browser-side analysis for the static demo build.
//
// These are deliberate ports of the pure functions in `devstub/server.mjs`
// (messageScan, urlScan, qrScan, fileScan, imageScan). They are duplicated rather
// than imported because the stub is a Node server with state and the demo runs in
// a browser; the wording is kept identical so the published demo never says
// something the real app would not say.
//
// Everything here runs locally. No link is opened, no page is fetched, and no
// file leaves the tab.

import type { ScanResult } from '../types'

export type Indicator = {
  code: string
  weight: number
  title_en: string
  title_hi: string
  detail_en: string
  detail_hi: string
}

const LIMITATIONS_EN =
  'This check compares the words and links you gave against known patterns. It does not open the link, does not contact the website, and cannot prove who sent a message. A message with no indicators can still be a scam.'
const LIMITATIONS_HI =
  'यह जाँच आपके दिए शब्दों और लिंक की तुलना ज्ञात पैटर्न से करती है। यह लिंक नहीं खोलती, वेबसाइट से संपर्क नहीं करती, और यह सिद्ध नहीं कर सकती कि संदेश किसने भेजा। बिना संकेत वाला संदेश भी ठगी हो सकता है।'

const SHORTENERS = ['bit.ly', 't.co', 'tinyurl.com', 'rb.gy', 'cutt.ly', 'is.gd', 'shorturl.at', 'rebrand.ly']

function verdictFor(score: number) {
  if (score >= 70) return 'critical'
  if (score >= 45) return 'high'
  if (score >= 20) return 'medium'
  if (score > 0) return 'low'
  return 'no_indicators_found'
}

export function messageScan(text: string, allowlisted: boolean): ScanResult {
  const t = text.toLowerCase()
  const found: Indicator[] = []
  const push = (i: Indicator) => found.push(i)

  if (/\botp\b|one[ -]?time password|ओटीपी/.test(t))
    push({
      code: 'otp_request',
      weight: 40,
      title_en: 'Asks for an OTP',
      title_hi: 'ओटीपी माँगा गया',
      detail_en: 'No bank, government office or courier ever needs your OTP. Treat anyone who asks as a fraudster.',
      detail_hi: 'कोई बैंक, सरकारी कार्यालय या कूरियर कभी ओटीपी नहीं माँगता। माँगने वाले को ठग मानें।',
    })
  if (/password|pin\b|cvv|आधार संख्या|aadhaar number/.test(t))
    push({
      code: 'credential_request',
      weight: 35,
      title_en: 'Asks for a PIN, password or credentials',
      title_hi: 'पिन, पासवर्ड या क्रेडेंशियल माँगे गए',
      detail_en: 'Credentials are never requested over SMS, WhatsApp or a phone call.',
      detail_hi: 'क्रेडेंशियल कभी एसएमएस, व्हाट्सएप या फ़ोन कॉल पर नहीं माँगे जाते।',
    })
  if (/disconnect|block|suspend|deactivat|बंद हो जाएगा/.test(t))
    push({
      code: 'urgency_threat',
      weight: 20,
      title_en: 'Threatens immediate disconnection or blocking',
      title_hi: 'तुरंत बंद होने की धमकी',
      detail_en: 'Artificial urgency is the oldest pressure tactic. Verify on the official number instead.',
      detail_hi: 'कृत्रिम जल्दबाज़ी सबसे पुरानी दबाव रणनीति है। आधिकारिक नंबर पर पुष्टि करें।',
    })
  if (/refund|prize|lottery|cashback|इनाम|लॉटरी/.test(t))
    push({
      code: 'money_lure',
      weight: 25,
      title_en: 'Promises money, a prize or a refund',
      title_hi: 'पैसे, इनाम या रिफ़ंड का वादा',
      detail_en: 'A refund never requires you to pay or share a code first.',
      detail_hi: 'रिफ़ंड के लिए पहले भुगतान या कोड साझा करना कभी आवश्यक नहीं।',
    })
  if (/(https?:\/\/|www\.)[^\s]+/.test(t))
    push({
      code: 'contains_link',
      weight: 10,
      title_en: 'Contains a link',
      title_hi: 'लिंक है',
      detail_en: 'Check the domain letter by letter before tapping. The link itself was not opened.',
      detail_hi: 'टैप करने से पहले डोमेन अक्षरशः जाँचें। लिंक खोला नहीं गया।',
    })
  if (/1930|cybercrime/.test(t))
    push({
      code: 'helpful_reference',
      weight: 0,
      title_en: 'Mentions the official fraud helpline',
      title_hi: 'आधिकारिक धोखाधड़ी हेल्पलाइन का उल्लेख',
      detail_en: 'Mentioning 1930 does not make a message genuine — fraudsters copy official wording.',
      detail_hi: '1930 का उल्लेख संदेश को असली नहीं बनाता — ठग आधिकारिक भाषा की नकल करते हैं।',
    })

  const score = Math.min(100, found.reduce((s, i) => s + i.weight, 0))
  return {
    scan_type: 'message',
    verdict: verdictFor(score),
    risk_score: score,
    indicators: found,
    summary_en: found.length
      ? `Found ${found.length} indicator${found.length === 1 ? '' : 's'}. The strongest is "${found[0].title_en}".`
      : 'No known indicators found in this text. That is not a guarantee that the message is genuine.',
    summary_hi: found.length
      ? `${found.length} संकेत मिले। सबसे प्रबल: "${found[0].title_hi}"।`
      : 'इस पाठ में कोई ज्ञात संकेत नहीं मिला। यह संदेश के असली होने की गारंटी नहीं।',
    limitations_en: LIMITATIONS_EN,
    limitations_hi: LIMITATIONS_HI,
    facts: { characters_checked: String(text.length), links_opened: 'none', checked_in: allowlisted ? 'browser, offline' : 'browser, offline' },
    actions_en: [
      'Do not reply to the message or call the number in it.',
      'If money has already moved, report at cybercrime.gov.in or call 1930.',
      'Report the sender to your bank or operator.',
    ],
    actions_hi: [
      'संदेश का उत्तर न दें और उसमें दिए नंबर पर कॉल न करें।',
      'पैसा जा चुका है तो cybercrime.gov.in पर शिकायत करें या 1930 पर कॉल करें।',
      'प्रेषक की शिकायत बैंक या ऑपरेटर को करें।',
    ],
  } as ScanResult
}

export function urlScan(rawUrl: string, officialDomains: string[], scanType: 'url' | 'website' = 'url'): ScanResult {
  const raw = rawUrl.trim()
  let host = ''
  try {
    host = new URL(raw).hostname.toLowerCase()
  } catch {
    host = ''
  }
  const found: Indicator[] = []
  const push = (i: Indicator) => found.push(i)

  if (!host)
    push({
      code: 'invalid_url',
      weight: 15,
      title_en: 'Not a complete web address',
      title_hi: 'पूरा वेब पता नहीं',
      detail_en: 'A link needs http:// or https:// plus a domain before it can be checked.',
      detail_hi: 'जाँच से पहले लिंक में http:// या https:// और डोमेन होना चाहिए।',
    })
  if (raw.startsWith('http://'))
    push({
      code: 'insecure_link',
      weight: 15,
      title_en: 'Not using https',
      title_hi: 'https का उपयोग नहीं',
      detail_en: 'Anything you type on a plain http page can be read in transit.',
      detail_hi: 'सादा http पृष्ठ पर टाइप किया कुछ भी मार्ग में पढ़ा जा सकता है।',
    })
  if (SHORTENERS.some((d) => host === d || host.endsWith(`.${d}`)))
    push({
      code: 'link_shortener',
      weight: 20,
      title_en: 'Shortened link hides the destination',
      title_hi: 'छोटा लिंक गंतव्य छिपाता है',
      detail_en: 'You cannot see where it goes until you open it. Reach the service from the official portal instead.',
      detail_hi: 'खोलने तक पता नहीं चलता कि यह कहाँ जाता है। सेवा आधिकारिक पोर्टल से खोलें।',
    })
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host))
    push({
      code: 'raw_ip_host',
      weight: 25,
      title_en: 'Uses a raw IP address instead of a domain',
      title_hi: 'डोमेन के बजाय सीधा आईपी पता',
      detail_en: 'Government services are never published on a bare IP address.',
      detail_hi: 'सरकारी सेवाएँ कभी सीधे आईपी पते पर नहीं होतीं।',
    })

  const official = officialDomains.some((d) => host === d || host.endsWith(`.${d}`))
  if (/(gov|emitra|rajasthan|sso|uidai|ayushman)/.test(host) && !official)
    push({
      code: 'lookalike_words',
      weight: 35,
      title_en: 'Official-sounding name on a non-official domain',
      title_hi: 'आधिकारिक जैसा नाम, गैर-आधिकारिक डोमेन',
      detail_en: 'The domain is the only part that matters. Check it letter by letter.',
      detail_hi: 'केवल डोमेन मायने रखता है। उसे अक्षरशः जाँचें।',
    })
  if (/\.(xyz|top|club|online|site|icu|buzz|info)$/.test(host))
    push({
      code: 'cheap_tld',
      weight: 20,
      title_en: 'Cheap top-level extension',
      title_hi: 'सस्ता विस्तार',
      detail_en: 'Common in throwaway fraud domains. Not proof by itself.',
      detail_hi: 'अस्थायी ठगी डोमेन में आम। अकेले प्रमाण नहीं।',
    })
  if (host && !official)
    push({
      code: 'not_official_list',
      weight: 0,
      title_en: 'Not on the official list',
      title_hi: 'आधिकारिक सूची में नहीं',
      detail_en: 'Absence from the list is not proof of fraud.',
      detail_hi: 'सूची में न होना धोखाधड़ी का प्रमाण नहीं।',
    })

  const score = Math.min(100, found.reduce((s, i) => s + i.weight, 0))
  return {
    scan_type: scanType,
    verdict: verdictFor(score),
    risk_score: score,
    indicators: found.filter((f) => f.weight > 0),
    summary_en: found.some((f) => f.weight > 0)
      ? 'This link has patterns that appear in fraud messages. Open it only if you can explain why it needs that exact address.'
      : 'Nothing about the address is a known fraud pattern. That is not the same as being safe.',
    summary_hi: found.some((f) => f.weight > 0)
      ? 'इस लिंक में ऐसे पैटर्न हैं जो ठगी के संदेशों में आते हैं। तभी खोलें जब आप बता सकें कि यही पता क्यों आवश्यक है।'
      : 'पते में कोई ज्ञात ठगी पैटर्न नहीं। इसका अर्थ सुरक्षित होना नहीं।',
    limitations_en: LIMITATIONS_EN,
    limitations_hi: LIMITATIONS_HI,
    facts: {
      domain: host || '(not parseable)',
      page_fetched: 'no',
      link_opened: 'no',
      checked_in: 'browser, offline',
    },
    actions_en: [
      'Delete the message without replying.',
      'Reach the service by typing the official address yourself.',
      'If you already entered a password or OTP, call 1930.',
    ],
    actions_hi: [
      'उत्तर दिए बिना संदेश हटा दें।',
      'सेवा का आधिकारिक पता स्वयं टाइप करके खोलें।',
      'यदि पासवर्ड या ओटीपी डाल दिया है तो 1930 पर कॉल करें।',
    ],
  } as ScanResult
}

export function qrScan(payload: string): ScanResult {
  const p = payload.toLowerCase()
  const found: Indicator[] = []

  if (p.startsWith('upi://')) {
    const isCollect = /(^|[?&])mode=0[0-9]/.test(p) || /pa=/.test(p)
    if (/am=/.test(p))
      found.push({
        code: 'payment_request',
        weight: 30,
        title_en: 'Asks for a payment',
        title_hi: 'भुगतान माँगा गया',
        detail_en: 'A QR code that asks you to pay is not a form or a fine receipt.',
        detail_hi: 'भुगतान माँगने वाला क्यूआर कोड फ़ॉर्म या जुर्माना रसीद नहीं है।',
      })
    if (isCollect)
      found.push({
        code: 'upi_collect',
        weight: 30,
        title_en: 'UPI collect request',
        title_hi: 'यूपीआई कलेक्ट अनुरोध',
        detail_en: 'Approving a collect request takes money out of your account. Nothing is ever "credited" by approving one.',
        detail_hi: 'कलेक्ट अनुरोध स्वीकार करने से खाते से पैसा निकलता है। स्वीकार करने से कभी पैसा "जमा" नहीं होता।',
      })
    if (!/pa=[a-z0-9._-]+@[a-z]+/.test(p))
      found.push({
        code: 'malformed_vpa',
        weight: 10,
        title_en: 'Malformed payment address',
        title_hi: 'गलत भुगतान पता',
        detail_en: 'A valid UPI address looks like name@bank.',
        detail_hi: 'वैध यूपीआई पता name@bank जैसा दिखता है।',
      })
  } else if (p.startsWith('http://')) {
    found.push({
      code: 'insecure_link',
      weight: 15,
      title_en: 'Plain http link',
      title_hi: 'बिना सुरक्षा का http लिंक',
      detail_en: 'Data in transit can be read or changed.',
      detail_hi: 'मार्ग में डेटा पढ़ा या बदला जा सकता है।',
    })
  }

  const score = Math.min(100, found.reduce((s, i) => s + i.weight, 0))
  return {
    scan_type: 'qr',
    verdict: verdictFor(score),
    risk_score: score,
    indicators: found,
    summary_en: found.length
      ? 'This QR payload asks for a payment or uses an insecure link.'
      : 'The payload contains no known payment or phishing pattern.',
    summary_hi: found.length
      ? 'यह क्यूआर पेलोड भुगतान माँगता है या असुरक्षित लिंक का उपयोग करता है।'
      : 'पेलोड में कोई ज्ञात भुगतान या फ़िशिंग पैटर्न नहीं मिला।',
    limitations_en:
      'A QR code cannot be verified by scanning it. This page cannot reach any bank or government registry, so it cannot say a code is genuine — only that it contains known risky patterns.',
    limitations_hi:
      'क्यूआर कोड स्कैन करके सत्यापित नहीं किया जा सकता। यह पृष्ठ किसी बैंक या सरकारी रजिस्ट्री तक नहीं पहुँचता, इसलिए यह नहीं कह सकता कि कोड असली है — केवल यह कि उसमें ज्ञात जोखिम पैटर्न हैं।',
    facts: {
      payload_kind: p.startsWith('upi://') ? 'UPI payment request' : p.startsWith('http') ? 'web link' : 'text',
      registry_check: 'not available',
      checked_in: 'browser, offline',
    },
    actions_en: [
      'Do not approve a collect request you did not expect.',
      'Pay only by typing the payee address yourself.',
      'For a government fee, pay on the official portal, never through a QR sent on WhatsApp.',
    ],
    actions_hi: [
      'अनपेक्षित कलेक्ट अनुरोध स्वीकार न करें।',
      'भुगतान केवल स्वयं पता टाइप करके करें।',
      'सरकारी शुल्क आधिकारिक पोर्टल पर दें, व्हाट्सएप पर भेजे क्यूआर से कभी नहीं।',
    ],
  } as ScanResult
}

export function fileScan(name: string, size: number): ScanResult {
  const ext = (name.split('.').pop() || '').toLowerCase()
  const risky = ['exe', 'bat', 'cmd', 'scr', 'js', 'vbs', 'jar', 'msi'].includes(ext)
  const found = risky
    ? [
        {
          code: 'executable_file',
          weight: 60,
          title_en: 'Executable file type',
          title_hi: 'निष्पादन योग्य फ़ाइल प्रकार',
          detail_en: `A .${ext} file can run code on your computer. Never open one that arrived unexpectedly.`,
          detail_hi: `.${ext} फ़ाइल आपके कंप्यूटर पर कोड चला सकती है। अप्रत्याशित रूप से आई फ़ाइल कभी न खोलें।`,
        },
      ]
    : []
  const score = Math.min(100, found.reduce((s, i) => s + i.weight, 0))
  return {
    scan_type: 'file',
    verdict: verdictFor(score),
    risk_score: score,
    indicators: found,
    summary_en: risky
      ? 'The file type can execute code.'
      : 'Nothing about the file name or type looks dangerous, and this browser-only demo cannot look inside the file.',
    summary_hi: risky
      ? 'फ़ाइल प्रकार कोड चला सकता है।'
      : 'फ़ाइल के नाम या प्रकार में कुछ खतरनाक नहीं दिखा, और यह ब्राउज़र-आधारित डेमो अंदर नहीं देख सकता।',
    limitations_en:
      'No antivirus engine runs in a static page, so the contents were not scanned. A file that looks harmless can still be malicious.',
    limitations_hi:
      'स्थिर पृष्ठ में कोई एंटीवायरस नहीं चलता, इसलिए अंदर की जाँच नहीं हुई। हानिरहित दिखने वाली फ़ाइल भी दुर्भावनापूर्ण हो सकती है।',
    facts: { file_type: ext ? `.${ext}` : 'unknown', size_bytes: String(size), antivirus: 'not available in this demo' },
    unavailable: ['antivirus'],
    actions_en: ['Open the file only if you expected it and know the sender.', 'Run the app locally with ClamAV to scan contents.'],
    actions_hi: ['फ़ाइल तभी खोलें जब उसकी अपेक्षा थी और प्रेषक ज्ञात है।', 'सामग्री स्कैन के लिए ऐप स्थानीय रूप से ClamAV के साथ चलाएँ।'],
  } as ScanResult
}

export function imageScan(name: string, size: number): ScanResult {
  return {
    scan_type: 'image',
    verdict: 'no_indicators_found',
    risk_score: 0,
    indicators: [],
    summary_en: 'The file is an image. Text inside it was not read, because this browser-only demo has no OCR engine.',
    summary_hi: 'फ़ाइल एक छवि है। अंदर का पाठ नहीं पढ़ा गया, क्योंकि इस ब्राउज़र-आधारित डेमो में ओसीआर नहीं है।',
    limitations_en:
      'OCR is not available, so no text was extracted and no comparison against a template was possible. Nothing here says the image is genuine.',
    limitations_hi:
      'ओसीआर उपलब्ध नहीं, इसलिए कोई पाठ नहीं निकाला गया और टेम्पलेट से तुलना संभव नहीं हुई। यहाँ कुछ भी छवि के असली होने का दावा नहीं करता।',
    facts: { file_name: name, size_bytes: String(size), ocr: 'not available in this demo' },
    unavailable: ['ocr'],
    actions_en: [
      'Read the details on the document yourself.',
      'For a government document, verify it on the issuing portal, not from the image.',
    ],
    actions_hi: [
      'दस्तावेज़ का विवरण स्वयं पढ़ें।',
      'सरकारी दस्तावेज़ के लिए जारीकर्ता पोर्टल पर सत्यापन करें, छवि से नहीं।',
    ],
  } as ScanResult
}
