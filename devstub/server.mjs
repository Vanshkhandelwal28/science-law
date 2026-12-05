// Development-only stand-in for the Go API.
//
// WHY THIS EXISTS: the real backend is Go (backend/). Not every machine that
// wants to look at the UI has Go installed, and a UI that cannot load data is
// not reviewable. This file implements the same routes and the same response
// envelopes from api/openapi.yaml against in-memory data, so the frontend can be
// clicked through with `make e2e-stub`.
//
// WHAT IT IS NOT:
//   * Not a second backend. It has no database, no encryption, no ClamAV, no
//     OCR, no policy enforcement beyond CSRF/roles, and it forgets everything on
//     restart.
//   * Never used in production, and never imported by the React app.
//   * Its verdicts are canned, but it keeps the honesty rules: no "safe", no
//     "eligible", no "verified", no fake scan passes.
//
// Reminder to whoever ports this: if a rule exists in backend/internal/**, this
// file is a picture of that rule, not the rule. Keep them visually similar so
// the difference is obvious in a diff.
//
// Run:  node devstub/server.mjs [--port 8787]
// Then: cd web && VITE_API_TARGET=http://127.0.0.1:8787 npm run dev

import http from 'node:http'
import { createHash, randomBytes } from 'node:crypto'

const PORT = Number(process.env.PORT ?? argValue('--port') ?? 8787)
const beganAt = Date.now()
const CONTENT_VERSION = 'demo-2026.12'
const VERIFIED_AT = '2026-12-01'

function argValue(flag) {
  const i = process.argv.indexOf(flag)
  return i >= 0 ? process.argv[i + 1] : undefined
}

// ---------------------------------------------------------------- primitives

const nowIso = () => new Date().toISOString()
const today = () => new Date().toISOString().slice(0, 10)
const newID = (p) => `${p}_${randomBytes(6).toString('hex')}`
const hex = (n = 16) => randomBytes(n).toString('hex')
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex')

// The CSRF token is per session and compared on every mutating request, exactly
// like the Go middleware. Keeping it here means the stub cannot accidentally
// teach the frontend that CSRF is optional.
function requireCsrf(ctx) {
  if (ctx.method === 'GET' || ctx.method === 'HEAD') return true
  if (['/api/v1/auth/login', '/api/v1/auth/register'].includes(ctx.path)) return true
  if (!ctx.session) return true // unauthenticated writes fail at the auth layer
  const sent = ctx.headers['x-csrf-token']
  return typeof sent === 'string' && sent.length > 0 && sent === ctx.session.csrf
}

// ------------------------------------------------------------------- content
// A slice of the demo pack. Every record carries source_url, verified_at and
// reviewed_by because the UI renders those three fields everywhere.

const STATE = {
  code: 'RJ',
  name_en: 'Rajasthan',
  name_hi: 'राजस्थान',
  sso_url: 'https://sso.rajasthan.gov.in',
  portal_url: 'https://emitra.rajasthan.gov.in',
  portal_name: 'e-Mitra',
  verified_at: VERIFIED_AT,
}

const SERVICES = [
  {
    id: 'svc_domicile',
    slug: 'domicile-certificate',
    state_code: 'RJ',
    name_en: 'Domicile certificate',
    name_hi: 'मूल निवास प्रमाण पत्र',
    summary_en: 'Proof that you have lived in Rajasthan for the required period. Needed for state quota admissions and many jobs.',
    summary_hi: 'यह प्रमाण कि आप आवश्यक अवधि से राजस्थान में रह रहे हैं। राज्य कोटा प्रवेश और कई नौकरियों के लिए आवश्यक।',
    category: 'certificates',
    department_en: 'Revenue Department',
    department_hi: 'राजस्व विभाग',
    official_url: 'https://emitra.rajasthan.gov.in',
    channel: 'e-Mitra kiosk or SSO portal',
    fee_summary_en: '₹30 at an e-Mitra kiosk; kiosk service charge extra',
    fee_summary_hi: 'ई-मित्र कियोस्क पर ₹30; कियोस्क सेवा शुल्क अलग',
    days_min: 7,
    days_max: 15,
    validity_months: 0,
    verified_at: VERIFIED_AT,
    steps: [
      { step_no: 1, title_en: 'Collect the residence proof', title_hi: 'निवास प्रमाण जुटाएँ', detail_en: 'Aadhaar with the current address, or a ration card plus an electricity bill in a parent\'s name.', detail_hi: 'वर्तमान पते वाला आधार, या राशन कार्ड के साथ अभिभावक के नाम का बिजली बिल।', tip_en: 'The address on Aadhaar and on the application must match word for word.', tip_hi: 'आधार और आवेदन का पता शब्दशः समान होना चाहिए।', official_url: 'https://emitra.rajasthan.gov.in' },
      { step_no: 2, title_en: 'Apply at an e-Mitra kiosk', title_hi: 'ई-मित्र कियोस्क पर आवेदन करें', detail_en: 'Domicile applications are accepted at e-Mitra counters. Take originals for verification and pay ₹30.', detail_hi: 'मूल निवास के आवेदन ई-मित्र काउंटर पर लिए जाते हैं। सत्यापन के लिए मूल दस्तावेज़ ले जाएँ और ₹30 दें।', tip_en: 'Ask for the receipt with the application number; that number is your only proof of filing.', tip_hi: 'आवेदन संख्या वाली रसीद अवश्य लें; वही आपके आवेदन का प्रमाण है।', official_url: 'https://emitra.rajasthan.gov.in' },
      { step_no: 3, title_en: 'Tehsil verification', title_hi: 'तहसील सत्यापन', detail_en: 'The Tehsildar or a revenue officer verifies your residence. You may be called in person.', detail_hi: 'तहसीलदार या राजस्व अधिकारी आपके निवास का सत्यापन करता है। आपको व्यक्तिगत रूप से बुलाया जा सकता है।', tip_en: 'Keep your phone reachable for the week after filing.', tip_hi: 'आवेदन के बाद के सप्ताह भर फ़ोन उपलब्ध रखें।', official_url: '' },
      { step_no: 4, title_en: 'Download the signed certificate', title_hi: 'हस्ताक्षरित प्रमाण पत्र डाउनलोड करें', detail_en: 'Once approved, download it from the SSO portal or collect it from the kiosk.', detail_hi: 'स्वीकृति के बाद एसएसओ पोर्टल से डाउनलोड करें या कियोस्क से लें।', tip_en: 'Check the certificate number and the issuing officer\'s stamp before you submit it anywhere.', tip_hi: 'कहीं भी जमा करने से पहले प्रमाण संख्या और जारीकर्ता अधिकारी की मुहर जाँचें।', official_url: 'https://sso.rajasthan.gov.in' },
    ],
    documents: [
      { name_en: 'Aadhaar card', name_hi: 'आधार कार्ड', requirement: 'mandatory', notes_en: 'Address must match the application.', notes_hi: 'पता आवेदन से मेल खाना चाहिए।' },
      { name_en: 'Ration card', name_hi: 'राशन कार्ड', requirement: 'mandatory', notes_en: 'Of the family whose residence you claim.', notes_hi: 'उस परिवार का जिसका निवास आप दावा करते हैं।' },
      { name_en: 'Passport-size photograph', name_hi: 'पासपोर्ट आकार का फ़ोटो', requirement: 'mandatory', notes_en: 'Plain background, recent.', notes_hi: 'सादे पृष्ठभूमि पर, हाल का।' },
      { name_en: 'Electricity bill or rent agreement', name_hi: 'बिजली बिल या किरायानामा', requirement: 'conditional', notes_en: 'Only if the Aadhaar address is different.', notes_hi: 'केवल यदि आधार का पता भिन्न है।' },
      { name_en: 'School leaving certificate', name_hi: 'विद्यालय छोड़ने का प्रमाण पत्र', requirement: 'optional', notes_en: 'Helps when the family moved recently.', notes_hi: 'जब परिवार हाल में स्थानांतरित हुआ हो तो सहायक।' },
    ],
    common_rejections: [
      { reason_en: 'Address differs between Aadhaar and the form', reason_hi: 'आधार और फ़ॉर्म में पता भिन्न', fix_en: 'Update Aadhaar first, or attach a bill in the same name and address.', fix_hi: 'पहले आधार अपडेट करें, या उसी नाम-पते का बिल लगाएँ।' },
      { reason_en: 'Applying in a district the family left years ago', reason_hi: 'उस ज़िले में आवेदन जहाँ से परिवार वर्षों पहले जा चुका', fix_en: 'Apply in the district where you actually live now.', fix_hi: 'जहाँ अब वास्तव में रहते हैं उसी ज़िले में आवेदन करें।' },
    ],
    source_url: 'https://emitra.rajasthan.gov.in',
    reviewed_by: 'content-reviewer (demo pack)',
  },
  {
    id: 'svc_income', slug: 'income-certificate', state_code: 'RJ',
    name_en: 'Income certificate', name_hi: 'आय प्रमाण पत्र',
    summary_en: 'Certifies your family income for scholarships, fee waivers and reservations.',
    summary_hi: 'छात्रवृत्ति, शुल्क छूट और आरक्षण के लिए पारिवारिक आय प्रमाणित करता है।',
    category: 'certificates', department_en: 'Revenue Department', department_hi: 'राजस्व विभाग',
    official_url: 'https://emitra.rajasthan.gov.in', channel: 'e-Mitra kiosk or SSO portal',
    fee_summary_en: '₹30 plus kiosk charge', fee_summary_hi: '₹30 और कियोस्क शुल्क',
    days_min: 7, days_max: 15, validity_months: 12, verified_at: VERIFIED_AT,
    steps: [
      { step_no: 1, title_en: 'Gather income proof', title_hi: 'आय प्रमाण जुटाएँ', detail_en: 'Salary slips, Form 16, or a self-declaration countersigned by the patwari for farm income.', detail_hi: 'वेतन पर्ची, फ़ॉर्म 16, या कृषि आय के लिए पटवारी द्वारा प्रमाणित स्व-घोषणा।', tip_en: 'Certificates state the previous financial year, not the current one.', tip_hi: 'प्रमाण पत्र पिछले वित्त वर्ष की आय बताते हैं, चालू वर्ष की नहीं।', official_url: '' },
      { step_no: 2, title_en: 'Apply and pay ₹30', title_hi: 'आवेदन करें और ₹30 दें', detail_en: 'Submit at e-Mitra. Aadhaar and the income proof are scanned on the spot.', detail_hi: 'ई-मित्र पर जमा करें। आधार और आय प्रमाण वहीं स्कैन होते हैं।', tip_en: 'Keep the receipt number; status is tracked with it, not your phone number.', tip_hi: 'रसीद संख्या रखें; स्थिति उसी से देखी जाती है, फ़ोन नंबर से नहीं।', official_url: 'https://sso.rajasthan.gov.in' },
    ],
    documents: [
      { name_en: 'Aadhaar card', name_hi: 'आधार कार्ड', requirement: 'mandatory', notes_en: '', notes_hi: '' },
      { name_en: 'Income proof (salary slips / Form 16 / patwari certificate)', name_hi: 'आय प्रमाण', requirement: 'mandatory', notes_en: 'Previous financial year.', notes_hi: 'पिछला वित्त वर्ष।' },
      { name_en: 'Ration card', name_hi: 'राशन कार्ड', requirement: 'conditional', notes_en: 'For family-size verification.', notes_hi: 'परिवार के आकार के सत्यापन के लिए।' },
    ],
    common_rejections: [
      { reason_en: 'Income shown for the wrong year', reason_hi: 'गलत वर्ष की आय दिखाई गई', fix_en: 'Use the previous financial year and say so on the form.', fix_hi: 'पिछला वित्त वर्ष लें और फ़ॉर्म में स्पष्ट लिखें।' },
    ],
    source_url: 'https://emitra.rajasthan.gov.in', reviewed_by: 'content-reviewer (demo pack)',
  },
  {
    id: 'svc_caste', slug: 'caste-certificate', state_code: 'RJ',
    name_en: 'Caste certificate (SC/ST/OBC)', name_hi: 'जाति प्रमाण पत्र (अनुसूचित जाति/जनजाति/अन्य पिछड़ा वर्ग)',
    summary_en: 'Required for reservation in education and state employment.',
    summary_hi: 'शिक्षा और राज्य नौकरी में आरक्षण के लिए आवश्यक।',
    category: 'certificates', department_en: 'Social Justice Department', department_hi: 'सामाजिक न्याय विभाग',
    official_url: 'https://emitra.rajasthan.gov.in', channel: 'e-Mitra kiosk or SSO portal',
    fee_summary_en: '₹30 plus kiosk charge', fee_summary_hi: '₹30 और कियोस्क शुल्क',
    days_min: 10, days_max: 21, validity_months: 0, verified_at: VERIFIED_AT,
    steps: [
      { step_no: 1, title_en: 'Check your family already has one', title_hi: 'देखें परिवार के पास पहले से है या नहीं', detail_en: 'A certificate issued to a parent or sibling speeds up verification considerably.', detail_hi: 'माता-पिता या भाई-बहन के प्रमाण पत्र से सत्यापन काफ़ी तेज़ होता है।', tip_en: '', tip_hi: '', official_url: '' },
      { step_no: 2, title_en: 'Apply with the old certificate', title_hi: 'पुराने प्रमाण पत्र के साथ आवेदन', detail_en: 'Attach the family certificate, Aadhaar and the LTC/land record if you have one.', detail_hi: 'पारिवारिक प्रमाण पत्र, आधार और यदि हो तो भूमि अभिलेख लगाएँ।', tip_en: 'The spelling of caste names must match the state schedule exactly.', tip_hi: 'जाति का नाम राज्य सूची से अक्षरशः मेल खाना चाहिए।', official_url: '' },
    ],
    documents: [
      { name_en: 'Aadhaar card', name_hi: 'आधार कार्ड', requirement: 'mandatory', notes_en: '', notes_hi: '' },
      { name_en: 'Parent or sibling caste certificate', name_hi: 'माता-पिता/भाई-बहन का जाति प्रमाण पत्र', requirement: 'conditional', notes_en: 'Strongest single document.', notes_hi: 'सबसे मज़बूत दस्तावेज़।' },
      { name_en: 'Land record (LTC)', name_hi: 'भूमि अभिलेख', requirement: 'conditional', notes_en: 'For agricultural communities.', notes_hi: 'कृषक समुदायों के लिए।' },
    ],
    common_rejections: [
      { reason_en: 'Caste name spelled differently from the schedule', reason_hi: 'जाति का नाम सूची से भिन्न', fix_en: 'Copy the spelling from the official schedule.', fix_hi: 'आधिकारिक सूची से वर्तनी लें।' },
    ],
    source_url: 'https://emitra.rajasthan.gov.in', reviewed_by: 'content-reviewer (demo pack)',
  },
  { id: 'svc_ews', slug: 'ews-certificate', state_code: 'RJ', name_en: 'EWS certificate', name_hi: 'ईडब्ल्यूएस प्रमाण पत्र', summary_en: 'Income and asset certificate for the EWS reservation category.', summary_hi: 'ईडब्ल्यूएस आरक्षण श्रेणी के लिए आय और संपत्ति प्रमाण।', category: 'certificates', department_en: 'Revenue Department', department_hi: 'राजस्व विभाग', official_url: 'https://emitra.rajasthan.gov.in', channel: 'e-Mitra kiosk', fee_summary_en: '₹30 plus kiosk charge', fee_summary_hi: '₹30 और कियोस्क शुल्क', days_min: 10, days_max: 21, validity_months: 12, verified_at: VERIFIED_AT, steps: [{ step_no: 1, title_en: 'Apply at e-Mitra', title_hi: 'ई-मित्र पर आवेदन करें', detail_en: 'Bring Aadhaar, income proof and an asset declaration.', detail_hi: 'आधार, आय प्रमाण और संपत्ति घोषणा लाएँ।', tip_en: 'Valid for one financial year only.', tip_hi: 'केवल एक वित्त वर्ष के लिए मान्य।', official_url: '' }], documents: [{ name_en: 'Aadhaar card', name_hi: 'आधार कार्ड', requirement: 'mandatory', notes_en: '', notes_hi: '' }, { name_en: 'Income and asset declaration', name_hi: 'आय और संपत्ति घोषणा', requirement: 'mandatory', notes_en: 'Signed by the applicant.', notes_hi: 'आवेदक द्वारा हस्ताक्षरित।' }], common_rejections: [{ reason_en: 'Income above the EWS limit', reason_hi: 'आय ईडब्ल्यूएस सीमा से अधिक', fix_en: 'Check the limit for the current year before applying.', fix_hi: 'आवेदन से पहले चालू वर्ष की सीमा जाँचें।' }], source_url: 'https://emitra.rajasthan.gov.in', reviewed_by: 'content-reviewer (demo pack)' },
  { id: 'svc_birth', slug: 'birth-certificate', state_code: 'RJ', name_en: 'Birth certificate', name_hi: 'जन्म प्रमाण पत्र', summary_en: 'Official record of birth, from the municipal or panchayat registrar.', summary_hi: 'नगर पालिका या पंचायत रजिस्ट्रार से जन्म का आधिकारिक अभिलेख।', category: 'civil-registration', department_en: 'Local Bodies', department_hi: 'स्थानीय निकाय', official_url: 'https://emitra.rajasthan.gov.in', channel: 'e-Mitra kiosk', fee_summary_en: '₹50 within 21 days; late fee after', fee_summary_hi: '21 दिन में ₹50; विलंब शुल्क अतिरिक्त', days_min: 3, days_max: 7, validity_months: 0, verified_at: VERIFIED_AT, steps: [{ step_no: 1, title_en: 'Register at the hospital', title_hi: 'अस्पताल में पंजीकरण', detail_en: 'Most hospitals file the form with the registrar for you.', detail_hi: 'अधिकांश अस्पताल आपके लिए रजिस्ट्रार को फ़ॉर्म भेजते हैं।', tip_en: 'Register within 21 days to avoid the late fee and an affidavit.', tip_hi: 'विलंब शुल्क और शपथ पत्र से बचने के लिए 21 दिन में पंजीकरण कराएँ।', official_url: '' }], documents: [{ name_en: 'Hospital discharge or birth record', name_hi: 'अस्पताल का जन्म अभिलेख', requirement: 'mandatory', notes_en: '', notes_hi: '' }, { name_en: 'Parents\' Aadhaar cards', name_hi: 'माता-पिता के आधार', requirement: 'mandatory', notes_en: '', notes_hi: '' }], common_rejections: [{ reason_en: 'Name spelled differently from the hospital record', reason_hi: 'नाम अस्पताल अभिलेख से भिन्न', fix_en: 'Correct the hospital record first, then apply.', fix_hi: 'पहले अस्पताल अभिलेख सुधारें, फिर आवेदन करें।' }], source_url: 'https://emitra.rajasthan.gov.in', reviewed_by: 'content-reviewer (demo pack)' },
  { id: 'svc_ration', slug: 'ration-card', state_code: 'RJ', name_en: 'Ration card', name_hi: 'राशन कार्ड', summary_en: 'Household entitlement for subsidised food grain.', summary_hi: 'रियायती खाद्यान्न के लिए परिवार का अधिकार।', category: 'entitlements', department_en: 'Food and Civil Supplies', department_hi: 'खाद्य एवं नागरिक आपूर्ति विभाग', official_url: 'https://emitra.rajasthan.gov.in', channel: 'e-Mitra or SSO portal', fee_summary_en: 'No fee for a new card', fee_summary_hi: 'नए कार्ड के लिए कोई शुल्क नहीं', days_min: 15, days_max: 30, validity_months: 0, verified_at: VERIFIED_AT, steps: [{ step_no: 1, title_en: 'Apply through the Food Department portal', title_hi: 'खाद्य विभाग पोर्टल से आवेदन', detail_en: 'Family details, Aadhaar of every member and an address proof.', detail_hi: 'परिवार का विवरण, हर सदस्य का आधार और पते का प्रमाण।', tip_en: 'Every member\'s Aadhaar must be linked before the card is printed.', tip_hi: 'कार्ड छपने से पहले हर सदस्य का आधार जुड़ा होना चाहिए।', official_url: 'https://sso.rajasthan.gov.in' }], documents: [{ name_en: 'Aadhaar of all family members', name_hi: 'सभी सदस्यों का आधार', requirement: 'mandatory', notes_en: '', notes_hi: '' }, { name_en: 'Address proof', name_hi: 'पते का प्रमाण', requirement: 'mandatory', notes_en: '', notes_hi: '' }], common_rejections: [{ reason_en: 'Member already on another ration card', reason_hi: 'सदस्य पहले से दूसरे कार्ड पर', fix_en: 'Surrender the old card first.', fix_hi: 'पहले पुराना कार्ड समर्पित करें।' }], source_url: 'https://emitra.rajasthan.gov.in', reviewed_by: 'content-reviewer (demo pack)' },
  { id: 'svc_pension', slug: 'old-age-pension', state_code: 'RJ', name_en: 'Old age pension (Social Security)', name_hi: 'वृद्धावस्था पेंशन (सामाजिक सुरक्षा)', summary_en: 'Monthly pension for eligible senior citizens.', summary_hi: 'पात्र वरिष्ठ नागरिकों के लिए मासिक पेंशन।', category: 'entitlements', department_en: 'Social Justice Department', department_hi: 'सामाजिक न्याय विभाग', official_url: 'https://ssp.rajasthan.gov.in', channel: 'SSO portal or e-Mitra', fee_summary_en: 'No fee', fee_summary_hi: 'कोई शुल्क नहीं', days_min: 21, days_max: 45, validity_months: 0, verified_at: VERIFIED_AT, steps: [{ step_no: 1, title_en: 'Apply on the SSO portal', title_hi: 'एसएसओ पोर्टल पर आवेदन', detail_en: 'Age proof, Aadhaar, bank passbook and an income declaration.', detail_hi: 'आयु प्रमाण, आधार, बैंक पासबुक और आय घोषणा।', tip_en: 'The bank account must be Aadhaar-linked or the payment fails silently.', tip_hi: 'बैंक खाता आधार से जुड़ा हो, अन्यथा भुगतान चुपचाप विफल होता है।', official_url: 'https://ssp.rajasthan.gov.in' }], documents: [{ name_en: 'Age proof', name_hi: 'आयु प्रमाण', requirement: 'mandatory', notes_en: '', notes_hi: '' }, { name_en: 'Aadhaar-linked bank passbook', name_hi: 'आधार से जुड़ी बैंक पासबुक', requirement: 'mandatory', notes_en: '', notes_hi: '' }, { name_en: 'Income declaration', name_hi: 'आय घोषणा', requirement: 'mandatory', notes_en: '', notes_hi: '' }], common_rejections: [{ reason_en: 'Bank account not linked to Aadhaar', reason_hi: 'बैंक खाता आधार से जुड़ा नहीं', fix_en: 'Link it at the branch before applying.', fix_hi: 'आवेदन से पहले शाखा में जोड़ें।' }], source_url: 'https://ssp.rajasthan.gov.in', reviewed_by: 'content-reviewer (demo pack)' },
  { id: 'svc_land', slug: 'land-record-copy', state_code: 'RJ', name_en: 'Land record copy (Jamabandi)', name_hi: 'भूमि अभिलेख प्रति (जमाबंदी)', summary_en: 'Certified copy of the land record for a survey number.', summary_hi: 'सर्वेय नंबर के लिए भूमि अभिलेख की प्रमाणित प्रति।', category: 'records', department_en: 'Revenue Department', department_hi: 'राजस्व विभाग', official_url: 'https://apnakhata.rajasthan.gov.in', channel: 'Apna Khata portal', fee_summary_en: '₹10 online', fee_summary_hi: 'ऑनलाइन ₹10', days_min: 1, days_max: 3, validity_months: 3, verified_at: VERIFIED_AT, steps: [{ step_no: 1, title_en: 'Search by survey number', title_hi: 'सर्वेय नंबर से खोजें', detail_en: 'Apna Khata shows the record immediately; pay ₹10 for the certified copy.', detail_hi: 'अपना खाता तुरंत अभिलेख दिखाता है; प्रमाणित प्रति के लिए ₹10 दें।', tip_en: 'A print of the web page is not a certified copy.', tip_hi: 'वेब पेज का प्रिंट प्रमाणित प्रति नहीं है।', official_url: 'https://apnakhata.rajasthan.gov.in' }], documents: [{ name_en: 'Survey or khasra number', name_hi: 'सर्वे/खसरा नंबर', requirement: 'mandatory', notes_en: '', notes_hi: '' }], common_rejections: [{ reason_en: 'Wrong khasra number', reason_hi: 'गलत खसरा नंबर', fix_en: 'Confirm the number from the last tax receipt.', fix_hi: 'पिछली कर रसीद से नंबर पुष्टि करें।' }], source_url: 'https://apnakhata.rajasthan.gov.in', reviewed_by: 'content-reviewer (demo pack)' },
]

const SCHEMES = [
  {
    id: 'sch_palanhar', slug: 'palanhar-yojana', level: 'state', state_code: 'RJ',
    name_en: 'Palanhar Yojana', name_hi: 'पालनहार योजना',
    description_en: 'Monthly support for children who lost one or both parents.', description_hi: 'जिन बच्चों के माता-पिता में से एक या दोनों चल बसे, उनके लिए मासिक सहायता।',
    benefit_en: '₹1,500 per month per child', benefit_hi: 'प्रति बच्चा ₹1,500 मासिक',
    category: 'social_security', official_url: 'https://sje.rajasthan.gov.in', apply_url: 'https://emitra.rajasthan.gov.in', helpline: '181',
    documents_en: 'Death certificate, Aadhaar, bank account, school certificate', documents_hi: 'मृत्यु प्रमाण पत्र, आधार, बैंक खाता, विद्यालय प्रमाण',
    verified_at: VERIFIED_AT, source_url: 'https://sje.rajasthan.gov.in', reviewed_by: 'content-reviewer (demo pack)',
    rules: [
      { label_en: 'Resident of Rajasthan', label_hi: 'राजस्थान का निवासी', field: 'state', op: 'eq', expected: 'RJ', hard: true },
      { label_en: 'Under 18 years old', label_hi: '18 वर्ष से कम', field: 'age', op: 'lt', expected: '18', hard: true },
    ],
  },
  {
    id: 'sch_scholarship', slug: 'sc-scholarship-11-12', level: 'state', state_code: 'RJ',
    name_en: 'SC scholarship for classes 11–12', name_hi: 'कक्षा 11–12 के लिए अनुसूचित जाति छात्रवृत्ति',
    description_en: 'Annual scholarship for SC students in senior secondary classes.', description_hi: 'वरिष्ठ माध्यमिक कक्षाओं के अनुसूचित जाति विद्यार्थियों के लिए वार्षिक छात्रवृत्ति।',
    benefit_en: 'Up to ₹8,000 per year', benefit_hi: 'प्रति वर्ष ₹8,000 तक',
    category: 'education', official_url: 'https://sjms.rajasthan.gov.in', apply_url: 'https://sje.rajasthan.gov.in', helpline: '1800-180-6123',
    documents_en: 'Caste certificate, income certificate, marksheet, bank account', documents_hi: 'जाति प्रमाण, आय प्रमाण, अंकतालिका, बैंक खाता',
    verified_at: VERIFIED_AT, source_url: 'https://sjms.rajasthan.gov.in', reviewed_by: 'content-reviewer (demo pack)',
    rules: [
      { label_en: 'Resident of Rajasthan', label_hi: 'राजस्थान का निवासी', field: 'state', op: 'eq', expected: 'RJ', hard: true },
      { label_en: 'SC / ST category', label_hi: 'अनुसूचित जाति/जनजाति', field: 'category', op: 'in', expected: 'sc,st', hard: true },
      { label_en: 'Currently a student', label_hi: 'वर्तमान में विद्यार्थी', field: 'is_student', op: 'eq', expected: 'true', hard: false },
      { label_en: 'Family income up to ₹2.5 lakh', label_hi: 'पारिवारिक आय ₹2.5 लाख तक', field: 'annual_family_income', op: 'lte', expected: '250000', hard: false },
    ],
  },
  {
    id: 'sch_pension', slug: 'old-age-pension-scheme', level: 'state', state_code: 'RJ',
    name_en: 'Old age pension', name_hi: 'वृद्धावस्था पेंशन',
    description_en: 'Monthly pension for senior citizens from low-income households.', description_hi: 'कम आय वाले परिवारों के वरिष्ठ नागरिकों के लिए मासिक पेंशन।',
    benefit_en: '₹1,150–₹1,300 per month', benefit_hi: '₹1,150–₹1,300 मासिक',
    category: 'social_security', official_url: 'https://ssp.rajasthan.gov.in', apply_url: 'https://sso.rajasthan.gov.in', helpline: '181',
    documents_en: 'Age proof, Aadhaar-linked bank account, income declaration', documents_hi: 'आयु प्रमाण, आधार से जुड़ा बैंक खाता, आय घोषणा',
    verified_at: VERIFIED_AT, source_url: 'https://ssp.rajasthan.gov.in', reviewed_by: 'content-reviewer (demo pack)',
    rules: [
      { label_en: 'Resident of Rajasthan', label_hi: 'राजस्थान का निवासी', field: 'state', op: 'eq', expected: 'RJ', hard: true },
      { label_en: 'Age 58 or above', label_hi: 'आयु 58 वर्ष या अधिक', field: 'age', op: 'gte', expected: '58', hard: true },
      { label_en: 'Not a government employee', label_hi: 'सरकारी कर्मचारी नहीं', field: 'is_government_employee', op: 'eq', expected: 'false', hard: true },
      { label_en: 'Bank account linked to Aadhaar', label_hi: 'आधार से जुड़ा बैंक खाता', field: 'has_bank_account', op: 'eq', expected: 'true', hard: false },
    ],
  },
  {
    id: 'sch_kisan', slug: 'pm-kisan', level: 'central', state_code: '',
    name_en: 'PM-KISAN', name_hi: 'पीएम-किसान',
    description_en: 'Income support for small and marginal landholding farmers.', description_hi: 'छोटे और सीमांत किसानों के लिए आय सहायता।',
    benefit_en: '₹6,000 per year in three instalments', benefit_hi: 'वर्ष में तीन किस्तों में ₹6,000',
    category: 'agriculture', official_url: 'https://pmkisan.gov.in', apply_url: 'https://pmkisan.gov.in', helpline: '155261',
    documents_en: 'Aadhaar, land record, bank passbook', documents_hi: 'आधार, भूमि अभिलेख, बैंक पासबुक',
    verified_at: VERIFIED_AT, source_url: 'https://pmkisan.gov.in', reviewed_by: 'content-reviewer (demo pack)',
    rules: [
      { label_en: 'Holds cultivable land', label_hi: 'कृषि योग्य भूमि', field: 'land_hectares', op: 'gt', expected: '0', hard: true },
      { label_en: 'Landholding up to 2 hectares', label_hi: 'भूमि 2 हेक्टेयर तक', field: 'land_hectares', op: 'lte', expected: '2', hard: false },
      { label_en: 'Not an income-tax payer', label_hi: 'आयकर दाता नहीं', field: 'occupation', op: 'ne', expected: 'government_employee', hard: false },
    ],
  },
  {
    id: 'sch_ujjwala', slug: 'pm-ujjwala', level: 'central', state_code: '',
    name_en: 'PM Ujjwala Yojana (LPG connection)', name_hi: 'पीएम उज्ज्वला योजना (एलपीजी कनेक्शन)',
    description_en: 'Free LPG connection for women from below-poverty-line households.', description_hi: 'गरीबी रेखा से नीचे के परिवारों की महिलाओं के लिए निःशुल्क एलपीजी कनेक्शन।',
    benefit_en: 'Connection plus first refill free', benefit_hi: 'कनेक्शन और पहला रिफिल निःशुल्क',
    category: 'women', official_url: 'https://www.pmuy.gov.in', apply_url: 'https://www.pmuy.gov.in', helpline: '1800-266-6696',
    documents_en: 'BPL ration card, Aadhaar, bank account', documents_hi: 'बीपीएल राशन कार्ड, आधार, बैंक खाता',
    verified_at: VERIFIED_AT, source_url: 'https://www.pmuy.gov.in', reviewed_by: 'content-reviewer (demo pack)',
    rules: [
      { label_en: 'Woman applicant', label_hi: 'महिला आवेदक', field: 'gender', op: 'eq', expected: 'female', hard: true },
      { label_en: 'Below poverty line', label_hi: 'गरीबी रेखा से नीचे', field: 'is_bpl', op: 'eq', expected: 'true', hard: true },
      { label_en: 'Age 18 or above', label_hi: 'आयु 18 वर्ष या अधिक', field: 'age', op: 'gte', expected: '18', hard: true },
    ],
  },
  {
    id: 'sch_scooty', slug: 'kalakar-scooty', level: 'state', state_code: 'RJ',
    name_en: 'Free scooty scheme (girl students)', name_hi: 'निःशुल्क स्कूटी योजना (छात्राएँ)',
    description_en: 'Scooty for girls scoring well in class 12 and continuing education.', description_hi: 'कक्षा 12 में अच्छे अंक लाकर पढ़ाई जारी रखने वाली छात्राओं के लिए स्कूटी।',
    benefit_en: 'One scooty', benefit_hi: 'एक स्कूटी',
    category: 'education', official_url: 'https://hte.rajasthan.gov.in', apply_url: 'https://sso.rajasthan.gov.in', helpline: '',
    documents_en: 'Marksheet, admission proof, Aadhaar, domicile', documents_hi: 'अंकतालिका, प्रवेश प्रमाण, आधार, मूल निवास',
    verified_at: VERIFIED_AT, source_url: 'https://hte.rajasthan.gov.in', reviewed_by: 'content-reviewer (demo pack)',
    rules: [
      { label_en: 'Resident of Rajasthan', label_hi: 'राजस्थान का निवासी', field: 'state', op: 'eq', expected: 'RJ', hard: true },
      { label_en: 'Girl student', label_hi: 'छात्रा', field: 'gender', op: 'eq', expected: 'female', hard: true },
      { label_en: 'Passed class 12', label_hi: 'कक्षा 12 उत्तीर्ण', field: 'education_level', op: 'in', expected: 'class_12,graduate,post_graduate', hard: true },
    ],
  },
  {
    id: 'sch_lado', slug: 'lado-protsahan', level: 'state', state_code: 'RJ',
    name_en: 'Lado Protsahan Yojana', name_hi: 'लाडो प्रोत्साहन योजना',
    description_en: 'Savings bond for a girl child born into a family below the poverty line.', description_hi: 'गरीबी रेखा से नीचे के परिवार में जन्मी बालिका के लिए बचत पत्र।',
    benefit_en: '₹2 lakh bond in instalments', benefit_hi: 'किस्तों में ₹2 लाख का बॉन्ड',
    category: 'women', official_url: 'https://sje.rajasthan.gov.in', apply_url: 'https://emitra.rajasthan.gov.in', helpline: '181',
    documents_en: 'Birth certificate, BPL card, Aadhaar of parents', documents_hi: 'जन्म प्रमाण पत्र, बीपीएल कार्ड, माता-पिता का आधार',
    verified_at: VERIFIED_AT, source_url: 'https://sje.rajasthan.gov.in', reviewed_by: 'content-reviewer (demo pack)',
    rules: [
      { label_en: 'Girl child', label_hi: 'बालिका', field: 'gender', op: 'eq', expected: 'female', hard: true },
      { label_en: 'Below poverty line', label_hi: 'गरीबी रेखा से नीचे', field: 'is_bpl', op: 'eq', expected: 'true', hard: true },
      { label_en: 'Rural household', label_hi: 'ग्रामीण परिवार', field: 'area_type', op: 'eq', expected: 'rural', hard: false },
    ],
  },
  {
    id: 'sch_disability', slug: 'disability-pension', level: 'state', state_code: 'RJ',
    name_en: 'Disability pension', name_hi: 'विकलांगता पेंशन',
    description_en: 'Monthly pension for persons with a certified disability of 40% or more.', description_hi: '40% या अधिक प्रमाणित विकलांगता वाले व्यक्तियों के लिए मासिक पेंशन।',
    benefit_en: '₹1,150 per month', benefit_hi: '₹1,150 मासिक',
    category: 'social_security', official_url: 'https://sje.rajasthan.gov.in', apply_url: 'https://ssp.rajasthan.gov.in', helpline: '181',
    documents_en: 'Disability certificate, Aadhaar, bank passbook', documents_hi: 'विकलांगता प्रमाण पत्र, आधार, बैंक पासबुक',
    verified_at: VERIFIED_AT, source_url: 'https://sje.rajasthan.gov.in', reviewed_by: 'content-reviewer (demo pack)',
    rules: [
      { label_en: 'Resident of Rajasthan', label_hi: 'राजस्थान का निवासी', field: 'state', op: 'eq', expected: 'RJ', hard: true },
      { label_en: 'Disability 40% or more', label_hi: 'विकलांगता 40% या अधिक', field: 'disability_percent', op: 'gte', expected: '40', hard: true },
      { label_en: 'Age 18 or above', label_hi: 'आयु 18 वर्ष या अधिक', field: 'age', op: 'gte', expected: '18', hard: false },
    ],
  },
  {
    id: 'sch_pmjay', slug: 'ayushman-bharat', level: 'central', state_code: '',
    name_en: 'Ayushman Bharat (PM-JAY)', name_hi: 'आयुष्मान भारत (पीएम-जय)',
    description_en: 'Health cover of ₹5 lakh per family per year for eligible households.', description_hi: 'पात्र परिवारों के लिए प्रति वर्ष ₹5 लाख का स्वास्थ्य कवर।',
    benefit_en: 'Cashless treatment up to ₹5 lakh per year', benefit_hi: 'प्रति वर्ष ₹5 लाख तक कैशलेस इलाज',
    category: 'health', official_url: 'https://pmjay.gov.in', apply_url: 'https://pmjay.gov.in', helpline: '14555',
    documents_en: 'Ration card, Aadhaar, SECC listing', documents_hi: 'राशन कार्ड, आधार, एसईसीसी सूची',
    verified_at: VERIFIED_AT, source_url: 'https://pmjay.gov.in', reviewed_by: 'content-reviewer (demo pack)',
    rules: [
      { label_en: 'Below poverty line', label_hi: 'गरीबी रेखा से नीचे', field: 'is_bpl', op: 'eq', expected: 'true', hard: true },
      { label_en: 'Rural household or urban informal worker', label_hi: 'ग्रामीण परिवार या शहरी अनौपचारिक श्रमिक', field: 'area_type', op: 'in', expected: 'rural,urban', hard: false },
    ],
  },
  {
    id: 'sch_kanya', slug: 'kanya-dan', level: 'central', state_code: '',
    name_en: 'Kanya Dan / Sukanya Samriddhi', name_hi: 'कन्या दान / सुकन्या समृद्धि',
    description_en: 'Small savings account for a girl child under 10 years old.', description_hi: '10 वर्ष से कम बालिका के लिए लघु बचत खाता।',
    benefit_en: 'Tax-free interest on deposits up to ₹1.5 lakh per year', benefit_hi: 'प्रति वर्ष ₹1.5 लाख तक जमा पर कर-मुक्त ब्याज',
    category: 'women', official_url: 'https://www.indiapost.gov.in', apply_url: 'https://www.indiapost.gov.in', helpline: '',
    documents_en: 'Birth certificate of the girl, guardian Aadhaar, address proof', documents_hi: 'बालिका का जन्म प्रमाण, संरक्षक का आधार, पता प्रमाण',
    verified_at: VERIFIED_AT, source_url: 'https://www.indiapost.gov.in', reviewed_by: 'content-reviewer (demo pack)',
    rules: [
      { label_en: 'Girl child under 10', label_hi: '10 वर्ष से कम बालिका', field: 'age', op: 'lt', expected: '10', hard: true },
      { label_en: 'Girl child', label_hi: 'बालिका', field: 'gender', op: 'eq', expected: 'female', hard: true },
    ],
  },
]

const TEMPLATES = [
  {
    slug: 'consumer-complaint',
    kind: 'notice',
    title_en: 'Consumer complaint notice',
    title_hi: 'उपभोक्ता शिकायत नोटिस',
    description_en: 'A written notice to a seller or service provider before approaching the consumer commission.',
    description_hi: 'उपभोक्ता आयोग जाने से पहले विक्रेता या सेवा प्रदाता को लिखित नोटिस।',
    legal_review_status: 'approved',
    reviewed_by: 'legal-reviewer (demo pack)',
    verified_at: VERIFIED_AT,
    body_en: `To
{{seller_name}}
{{seller_address}}

Subject: Notice of deficiency in service / defective goods — {{product_name}}

Sir/Madam,

1. I purchased {{product_name}} from you on {{purchase_date}} for ₹{{amount}} vide invoice {{invoice_no}}.
2. The defect/complaint is as follows: {{complaint_detail}}
3. I informed you on {{complaint_date}} and the matter remains unresolved.
4. This notice calls upon you to {{relief_sought}} within fifteen (15) days of receipt.

If you fail to comply, I will be constrained to approach the District Consumer Disputes Redressal Commission under the Consumer Protection Act, 2019, at your risk as to costs.

Place: {{place}}
Date: {{notice_date}}

Yours faithfully,
{{complainant_name}}
{{complainant_phone}}`,
    body_hi: `सेवा में,
{{seller_name}}
{{seller_address}}

विषय: सेवा में कमी / त्रुटिपूर्ण माल संबंधी नोटिस — {{product_name}}

महोदय/महोदया,

1. मैंने {{purchase_date}} को आपसे {{product_name}} ₹{{amount}} में बिल संख्या {{invoice_no}} के माध्यम से खरीदा।
2. शिकायत इस प्रकार है: {{complaint_detail}}
3. मैंने {{complaint_date}} को आपको सूचित किया, पर मामला अनसुलझा है।
4. यह नोटिस आपसे निवेदन करता है कि प्राप्ति के पंद्रह (15) दिनों के भीतर {{relief_sought}}।

उपभोक्ता संरक्षण अधिनियम, 2019 के अंतर्गत ज़िला उपभोक्ता विवाद प्रतितोष आयोग में कार्यवाही की जाएगी।

स्थान: {{place}}
दिनांक: {{notice_date}}

भवदीय,
{{complainant_name}}
{{complainant_phone}}`,
    attestation_en: 'No stamp paper is required for this notice. Send it by registered post or speed post and keep the receipt — proof of delivery matters if you later file a complaint.',
    attestation_hi: 'इस नोटिस के लिए स्टाम्प पेपर आवश्यक नहीं। इसे पंजीकृत डाक या स्पीड पोस्ट से भेजें और रसीद रखें — बाद में शिकायत दायर करने पर डिलीवरी का प्रमाण आवश्यक है।',
    stamp_guidance_en: '₹0 — plain paper',
    stamp_guidance_hi: '₹0 — सादा कागज़',
    draft_notice_en: 'This is a draft notice. Type it on plain paper, sign it, and keep proof of posting. LegalEase does not file or send anything for you.',
    draft_notice_hi: 'यह मसौदा नोटिस है। इसे सादे कागज़ पर टाइप करें, हस्ताक्षर करें और डाक का प्रमाण रखें। लीगलईज़ आपकी ओर से कुछ भी दायर या भेजता नहीं है।',
    variables: [
      { name: 'seller_name', label_en: 'Seller / service provider', label_hi: 'विक्रेता / सेवा प्रदाता', type: 'text', required: true, options: null, help_en: 'As printed on the invoice.', help_hi: 'जैसा बिल पर छपा है।' },
      { name: 'seller_address', label_en: 'Seller address', label_hi: 'विक्रेता का पता', type: 'textarea', required: true, options: null, help_en: 'The address you will post the notice to.', help_hi: 'जिस पते पर नोटिस भेजेंगे।' },
      { name: 'product_name', label_en: 'Product or service', label_hi: 'उत्पाद या सेवा', type: 'text', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'purchase_date', label_en: 'Purchase date', label_hi: 'खरीद की तारीख', type: 'date', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'amount', label_en: 'Amount paid (₹)', label_hi: 'भुगतान राशि (₹)', type: 'number', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'invoice_no', label_en: 'Invoice number', label_hi: 'बिल संख्या', type: 'text', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'complaint_detail', label_en: 'What went wrong', label_hi: 'क्या गड़बड़ हुई', type: 'textarea', required: true, options: null, help_en: 'Dates and facts, not opinions.', help_hi: 'तारीखें और तथ्य, राय नहीं।' },
      { name: 'complaint_date', label_en: 'Date you first complained', label_hi: 'पहली बार शिकायत की तारीख', type: 'date', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'relief_sought', label_en: 'What you want', label_hi: 'आप क्या चाहते हैं', type: 'enum', required: true, options: ['refund the amount paid', 'replace the product', 'repair the product', 'pay compensation for the loss'], help_en: '', help_hi: '' },
      { name: 'place', label_en: 'Place', label_hi: 'स्थान', type: 'text', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'notice_date', label_en: 'Notice date', label_hi: 'नोटिस की तारीख', type: 'date', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'complainant_name', label_en: 'Your name', label_hi: 'आपका नाम', type: 'text', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'complainant_phone', label_en: 'Your phone', label_hi: 'आपका फ़ोन', type: 'text', required: false, options: null, help_en: '', help_hi: '' },
    ],
  },
  {
    slug: 'rti-application',
    kind: 'application',
    title_en: 'RTI application',
    title_hi: 'सूचना का अधिकार आवेदन',
    description_en: 'Ask a public authority for information under the Right to Information Act, 2005.',
    description_hi: 'सूचना का अधिकार अधिनियम, 2005 के अंतर्गत लोक प्राधिकारी से सूचना माँगें।',
    legal_review_status: 'approved',
    reviewed_by: 'legal-reviewer (demo pack)',
    verified_at: VERIFIED_AT,
    body_en: `To
The Public Information Officer
{{authority_name}}
{{authority_address}}

Subject: Application under the Right to Information Act, 2005

1. Full name of applicant: {{applicant_name}}
2. Address: {{applicant_address}}
3. Particulars of information required:
{{information_sought}}
4. Period to which the information relates: {{period}}
5. I am a citizen of India and am entitled to seek this information.
6. The prescribed fee of ₹{{fee}} is enclosed by {{payment_mode}}.

If the information is not supplied within thirty days, I will prefer a first appeal as provided under Section 19(1).

Place: {{place}}
Date: {{application_date}}

{{applicant_name}}
{{applicant_phone}}`,
    body_hi: `सेवा में,
लोक सूचना अधिकारी
{{authority_name}}
{{authority_address}}

विषय: सूचना का अधिकार अधिनियम, 2005 के अंतर्गत आवेदन

1. आवेदक का पूरा नाम: {{applicant_name}}
2. पता: {{applicant_address}}
3. अपेक्षित सूचना का विवरण:
{{information_sought}}
4. सूचना का अवधि: {{period}}
5. मैं भारत का नागरिक हूँ और यह सूचना पाने का अधिकारी हूँ।
6. निर्धारित शुल्क ₹{{fee}} {{payment_mode}} से संलग्न है।

यदि तीस दिन में सूचना नहीं मिली तो धारा 19(1) के अंतर्गत प्रथम अपील की जाएगी।

स्थान: {{place}}
दिनांक: {{application_date}}

{{applicant_name}}
{{applicant_phone}}`,
    attestation_en: '₹10 court fee stamp or the state e-payment receipt. Send by registered post or submit online; keep the acknowledgement.',
    attestation_hi: '₹10 न्यायालय शुल्क टिकट या राज्य की ई-भुगतान रसीद। पंजीकृत डाक से भेजें या ऑनलाइन जमा करें; पावती रखें।',
    stamp_guidance_en: '₹10 court fee stamp',
    stamp_guidance_hi: '₹10 न्यायालय शुल्क टिकट',
    draft_notice_en: 'This is a draft application. LegalEase does not submit it to any authority.',
    draft_notice_hi: 'यह मसौदा आवेदन है। लीगलईज़ इसे किसी प्राधिकारी को जमा नहीं करता।',
    variables: [
      { name: 'authority_name', label_en: 'Public authority', label_hi: 'लोक प्राधिकारी', type: 'text', required: true, options: null, help_en: 'The department that holds the information.', help_hi: 'जिस विभाग के पास सूचना है।' },
      { name: 'authority_address', label_en: 'Authority address', label_hi: 'प्राधिकारी का पता', type: 'textarea', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'applicant_name', label_en: 'Your name', label_hi: 'आपका नाम', type: 'text', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'applicant_address', label_en: 'Your address', label_hi: 'आपका पता', type: 'textarea', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'information_sought', label_en: 'Information sought', label_hi: 'अपेक्षित सूचना', type: 'textarea', required: true, options: null, help_en: 'Be specific: file numbers, dates, names of documents.', help_hi: 'स्पष्ट रहें: फ़ाइल संख्या, तारीखें, दस्तावेज़ों के नाम।' },
      { name: 'period', label_en: 'Period', label_hi: 'अवधि', type: 'text', required: true, options: null, help_en: 'e.g. April 2024 to March 2025', help_hi: 'जैसे अप्रैल 2024 से मार्च 2025' },
      { name: 'fee', label_en: 'Fee paid (₹)', label_hi: 'भुगतान शुल्क (₹)', type: 'number', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'payment_mode', label_en: 'Payment mode', label_hi: 'भुगतान माध्यम', type: 'enum', required: true, options: ['court fee stamp', 'treasury challan', 'online payment receipt'], help_en: '', help_hi: '' },
      { name: 'place', label_en: 'Place', label_hi: 'स्थान', type: 'text', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'application_date', label_en: 'Application date', label_hi: 'आवेदन की तारीख', type: 'date', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'applicant_phone', label_en: 'Your phone', label_hi: 'आपका फ़ोन', type: 'text', required: false, options: null, help_en: '', help_hi: '' },
    ],
  },
  {
    slug: 'police-complaint',
    kind: 'complaint',
    title_en: 'Police complaint (written)',
    title_hi: 'पुलिस शिकायत (लिखित)',
    description_en: 'A written complaint for the police station diary, for a cognizable offence.',
    description_hi: 'संज्ञेय अपराध के लिए थाना डायरी में लिखित शिकायत।',
    legal_review_status: 'approved',
    reviewed_by: 'legal-reviewer (demo pack)',
    verified_at: VERIFIED_AT,
    body_en: `To
The Station House Officer
{{police_station}}

Subject: Written complaint regarding {{offence_nature}}

Respected Sir/Madam,

1. My name is {{complainant_name}}, resident of {{complainant_address}}, contact {{complainant_phone}}.
2. On {{incident_date}} at about {{incident_time}}, at {{incident_place}}, the following happened:
{{incident_detail}}
3. The persons involved, as far as I know, are: {{persons_involved}}
4. I request that this complaint be registered and that I be given a copy of the FIR / complaint receipt.

I am aware that giving false information is punishable under the law.

Place: {{place}}
Date: {{complaint_date}}

{{complainant_name}}`,
    body_hi: `सेवा में,
थाना प्रभारी
{{police_station}}

विषय: {{offence_nature}} के संबंध में लिखित शिकायत

महोदय/महोदया,

1. मेरा नाम {{complainant_name}} है, निवासी {{complainant_address}}, संपर्क {{complainant_phone}}।
2. {{incident_date}} को लगभग {{incident_time}} बजे, {{incident_place}} पर निम्नलिखित हुआ:
{{incident_detail}}
3. जिन व्यक्तियों का मुझे ज्ञान है: {{persons_involved}}
4. निवेदन है कि यह शिकायत दर्ज की जाए और मुझे एफ़आईआर / शिकायत रसीद की प्रति दी जाए।

मैं जानता/जानती हूँ कि झूठी सूचना देना दंडनीय है।

स्थान: {{place}}
दिनांक: {{complaint_date}}

{{complainant_name}}`,
    attestation_en: 'Sign each page. Ask for a stamped copy of your complaint — that receipt is the proof that it was filed.',
    attestation_hi: 'हर पृष्ठ पर हस्ताक्षर करें। शिकायत की मुहर लगी प्रति माँगें — वही दर्ज होने का प्रमाण है।',
    stamp_guidance_en: '₹0 — plain paper',
    stamp_guidance_hi: '₹0 — सादा कागज़',
    draft_notice_en: 'This is a draft complaint. Submit it at the police station yourself; LegalEase does not file anything.',
    draft_notice_hi: 'यह मसौदा शिकायत है। इसे स्वयं थाने में दें; लीगलईज़ कुछ भी दर्ज नहीं करता।',
    variables: [
      { name: 'police_station', label_en: 'Police station', label_hi: 'पुलिस थाना', type: 'text', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'complainant_name', label_en: 'Your name', label_hi: 'आपका नाम', type: 'text', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'complainant_address', label_en: 'Your address', label_hi: 'आपका पता', type: 'textarea', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'complainant_phone', label_en: 'Your phone', label_hi: 'आपका फ़ोन', type: 'text', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'offence_nature', label_en: 'Nature of offence', label_hi: 'अपराध की प्रकृति', type: 'text', required: true, options: null, help_en: 'e.g. theft of a mobile phone', help_hi: 'जैसे मोबाइल फ़ोन की चोरी' },
      { name: 'incident_date', label_en: 'Date of incident', label_hi: 'घटना की तारीख', type: 'date', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'incident_time', label_en: 'Time of incident', label_hi: 'घटना का समय', type: 'text', required: false, options: null, help_en: 'Approximate is fine.', help_hi: 'अनुमानित भी ठीक है।' },
      { name: 'incident_place', label_en: 'Place of incident', label_hi: 'घटना का स्थान', type: 'text', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'incident_detail', label_en: 'What happened', label_hi: 'क्या हुआ', type: 'textarea', required: true, options: null, help_en: 'Only what you saw or experienced.', help_hi: 'केवल जो आपने देखा या भोगा।' },
      { name: 'persons_involved', label_en: 'Persons involved', label_hi: 'शामिल व्यक्ति', type: 'textarea', required: false, options: null, help_en: 'Names or descriptions.', help_hi: 'नाम या विवरण।' },
      { name: 'place', label_en: 'Place', label_hi: 'स्थान', type: 'text', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'complaint_date', label_en: 'Date', label_hi: 'दिनांक', type: 'date', required: true, options: null, help_en: '', help_hi: '' },
    ],
  },
  {
    slug: 'leave-and-licence-rent-notice',
    kind: 'notice',
    title_en: 'Rent notice (leave and licence)',
    title_hi: 'किराया नोटिस (लीव एंड लाइसेंस)',
    description_en: 'Notice to a tenant to pay arrears or vacate a licensed premises.',
    description_hi: 'किरायेदार को बकाया भुगतान या परिसर खाली करने का नोटिस।',
    legal_review_status: 'approved',
    reviewed_by: 'legal-reviewer (demo pack)',
    verified_at: VERIFIED_AT,
    body_en: `To
{{tenant_name}}
{{premises_address}}

Subject: Notice under the leave and licence agreement dated {{agreement_date}}

1. You occupy the premises described above as a licensee under the agreement dated {{agreement_date}} at a monthly licence fee of ₹{{monthly_rent}}.
2. Licence fee for the period {{arrears_period}} amounting to ₹{{arrears_amount}} remains unpaid despite requests.
3. Through this notice I call upon you to pay the arrears and vacate the premises by {{vacate_by}}.
4. If you do not comply, I will take such legal proceedings as are available, including under the Rajasthan Rent Control Act.

Place: {{place}}
Date: {{notice_date}}

{{landlord_name}}
{{landlord_phone}}`,
    body_hi: `सेवा में,
{{tenant_name}}
{{premises_address}}

विषय: दिनांक {{agreement_date}} के लीव एंड लाइसेंस अनुबंध के अंतर्गत नोटिस

1. आप उपरोक्त परिसर में दिनांक {{agreement_date}} के अनुबंध के अंतर्गत ₹{{monthly_rent}} मासिक लाइसेंस शुल्क पर किरायेदार हैं।
2. {{arrears_period}} की अवधि का ₹{{arrears_amount}} लाइसेंस शुल्क बार-बार कहे जाने पर भी अदा नहीं किया गया।
3. इस नोटिस से आपसे अपेक्षा है कि बकाया अदा करें और {{vacate_by}} तक परिसर खाली करें।
4. अनुपालन न होने पर राजस्थान किराया नियंत्रण अधिनियम सहित उपलब्ध कानूनी कार्यवाही की जाएगी।

स्थान: {{place}}
दिनांक: {{notice_date}}

{{landlord_name}}
{{landlord_phone}}`,
    attestation_en: 'Send by registered post acknowledgement due. If the agreement is unregistered, keep the original plus the postal receipt.',
    attestation_hi: 'पंजीकृत डाक पावती के साथ भेजें। यदि अनुबंध अपंजीकृत है तो मूल प्रति और डाक रसीद रखें।',
    stamp_guidance_en: '₹0 — plain paper (not a court pleading)',
    stamp_guidance_hi: '₹0 — सादा कागज़ (न्यायालयीन अभिवचन नहीं)',
    draft_notice_en: 'This is a draft notice. A lawyer should review it if the tenancy is disputed.',
    draft_notice_hi: 'यह मसौदा नोटिस है। किरायेदारी विवादित हो तो वकील से जाँच कराएँ।',
    variables: [
      { name: 'tenant_name', label_en: 'Tenant name', label_hi: 'किरायेदार का नाम', type: 'text', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'premises_address', label_en: 'Premises address', label_hi: 'परिसर का पता', type: 'textarea', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'agreement_date', label_en: 'Agreement date', label_hi: 'अनुबंध की तारीख', type: 'date', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'monthly_rent', label_en: 'Monthly licence fee (₹)', label_hi: 'मासिक शुल्क (₹)', type: 'number', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'arrears_period', label_en: 'Arrears period', label_hi: 'बकाया अवधि', type: 'text', required: true, options: null, help_en: 'e.g. January to April 2026', help_hi: 'जैसे जनवरी से अप्रैल 2026' },
      { name: 'arrears_amount', label_en: 'Arrears amount (₹)', label_hi: 'बकाया राशि (₹)', type: 'number', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'vacate_by', label_en: 'Vacate by', label_hi: 'कब तक खाली करें', type: 'date', required: true, options: null, help_en: 'Give reasonable time — 15 to 30 days is usual.', help_hi: 'उचित समय दें — सामान्यतः 15 से 30 दिन।' },
      { name: 'place', label_en: 'Place', label_hi: 'स्थान', type: 'text', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'notice_date', label_en: 'Notice date', label_hi: 'नोटिस की तारीख', type: 'date', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'landlord_name', label_en: 'Your name', label_hi: 'आपका नाम', type: 'text', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'landlord_phone', label_en: 'Your phone', label_hi: 'आपका फ़ोन', type: 'text', required: false, options: null, help_en: '', help_hi: '' },
    ],
  },
  {
    slug: 'affidavit-general',
    kind: 'affidavit',
    title_en: 'General affidavit',
    title_hi: 'सामान्य शपथ पत्र',
    description_en: 'A sworn statement template for common declarations.',
    description_hi: 'सामान्य घोषणाओं के लिए शपथ पत्र का मसौदा।',
    legal_review_status: 'approved',
    reviewed_by: 'legal-reviewer (demo pack)',
    verified_at: VERIFIED_AT,
    body_en: `IN THE COURT OF THE NOTARY PUBLIC, {{district}}, RAJASTHAN

AFFIDAVIT

I, {{deponent_name}}, aged {{age}} years, son/daughter of {{father_name}}, resident of {{address}}, do hereby solemnly affirm and state on oath as follows:

1. That I am the deponent named above and am competent to swear this affidavit.
2. That {{statement}}
3. That the facts stated above are true to the best of my knowledge and belief, and nothing material has been concealed.

DEPONENT
{{deponent_name}}

VERIFICATION

Verified at {{place}} on this {{affidavit_date}} that the contents of the above affidavit are true and correct to my knowledge.

DEPONENT`,
    body_hi: `नोटरी पब्लिक, {{district}}, राजस्थान के समक्ष

शपथ पत्र

मैं, {{deponent_name}}, आयु {{age}} वर्ष, पुत्र/पुत्री श्री {{father_name}}, निवासी {{address}}, शपथपूर्वक निम्नलिखित कथन करता/करती हूँ:

1. कि मैं ऊपर नामित शपथकर्ता हूँ और यह शपथ पत्र देने के योग्य हूँ।
2. कि {{statement}}
3. कि उपरोक्त तथ्य मेरी जानकारी और विश्वास के अनुसार सत्य हैं और कोई आवश्यक बात छिपाई नहीं गई।

शपथकर्ता
{{deponent_name}}

सत्यापन

{{place}} पर दिनांक {{affidavit_date}} को सत्यापित किया कि उपरोक्त शपथ पत्र की विषय-वस्तु मेरी जानकारी के अनुसार सत्य है।

शपथकर्ता`,
    attestation_en: 'Must be sworn before a notary. Carry Aadhaar and a passport-size photograph. The notary will sign and stamp each page.',
    attestation_hi: 'नोटरी के समक्ष शपथ लेना आवश्यक है। आधार और पासपोर्ट आकार का फ़ोटो लाएँ। नोटरी हर पृष्ठ पर हस्ताक्षर और मुहर लगाएगा।',
    stamp_guidance_en: '₹10–₹50 stamp paper depending on the district',
    stamp_guidance_hi: 'ज़िले के अनुसार ₹10–₹50 स्टाम्प पेपर',
    draft_notice_en: 'An affidavit is only valid once sworn before a notary. LegalEase cannot notarise anything.',
    draft_notice_hi: 'शपथ पत्र नोटरी के समक्ष शपथ लेने पर ही मान्य होता है। लीगलईज़ कुछ भी सत्यापित नहीं कर सकता।',
    variables: [
      { name: 'district', label_en: 'District', label_hi: 'ज़िला', type: 'text', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'deponent_name', label_en: 'Your full name', label_hi: 'आपका पूरा नाम', type: 'text', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'age', label_en: 'Age', label_hi: 'आयु', type: 'number', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'father_name', label_en: 'Father\'s / mother\'s name', label_hi: 'पिता / माता का नाम', type: 'text', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'address', label_en: 'Address', label_hi: 'पता', type: 'textarea', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'statement', label_en: 'What you are declaring', label_hi: 'आप क्या घोषित कर रहे हैं', type: 'textarea', required: true, options: null, help_en: 'One clear fact per sentence.', help_hi: 'प्रति वाक्य एक स्पष्ट तथ्य।' },
      { name: 'place', label_en: 'Place', label_hi: 'स्थान', type: 'text', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'affidavit_date', label_en: 'Date', label_hi: 'दिनांक', type: 'date', required: true, options: null, help_en: '', help_hi: '' },
    ],
  },
  {
    slug: 'grievance-officer-letter',
    kind: 'letter',
    title_en: 'Letter to the grievance officer',
    title_hi: 'शिकायत अधिकारी को पत्र',
    description_en: 'A formal complaint to a department\'s grievance officer, before escalating.',
    description_hi: 'आगे बढ़ाने से पहले विभाग के शिकायत अधिकारी को औपचारिक शिकायत।',
    legal_review_status: 'approved',
    reviewed_by: 'legal-reviewer (demo pack)',
    verified_at: VERIFIED_AT,
    body_en: `To
The Grievance Officer
{{department_name}}
{{department_address}}

Subject: Complaint regarding {{subject_line}} (reference {{reference_no}})

Sir/Madam,

1. I, {{complainant_name}}, resident of {{complainant_address}}, applied for {{service_name}} on {{applied_on}} vide reference {{reference_no}}.
2. The application has not been decided within the prescribed period. The position is: {{current_status}}
3. I request that the matter be examined and a written decision communicated to me within fifteen days.

I intend to escalate this to the appellate authority if no reply is received.

Place: {{place}}
Date: {{letter_date}}

{{complainant_name}}
{{complainant_phone}}`,
    body_hi: `सेवा में,
शिकायत अधिकारी
{{department_name}}
{{department_address}}

विषय: {{subject_line}} संबंधी शिकायत (संदर्भ {{reference_no}})

महोदय/महोदया,

1. मैं, {{complainant_name}}, निवासी {{complainant_address}}, ने {{applied_on}} को {{service_name}} के लिए संदर्भ {{reference_no}} पर आवेदन किया।
2. निर्धारित अवधि में आवेदन पर निर्णय नहीं हुआ। स्थिति यह है: {{current_status}}
3. निवेदन है कि मामले की जाँच कर पंद्रह दिनों में लिखित निर्णय दिया जाए।

उत्तर न मिलने पर अपीलीय प्राधिकारी के समक्ष अपील की जाएगी।

स्थान: {{place}}
दिनांक: {{letter_date}}

{{complainant_name}}
{{complainant_phone}}`,
    attestation_en: 'Submit in person at the receiving counter and get a stamped acknowledgement, or send by registered post.',
    attestation_hi: 'व्यक्तिगत रूप से प्राप्ति काउंटर पर जमा कर मुहर लगी पावती लें, या पंजीकृत डाक से भेजें।',
    stamp_guidance_en: '₹0 — plain paper',
    stamp_guidance_hi: '₹0 — सादा कागज़',
    draft_notice_en: 'This is a draft letter. LegalEase does not send it or follow up for you.',
    draft_notice_hi: 'यह मसौदा पत्र है। लीगलईज़ इसे भेजता नहीं और अनुसरण नहीं करता।',
    variables: [
      { name: 'department_name', label_en: 'Department', label_hi: 'विभाग', type: 'text', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'department_address', label_en: 'Department address', label_hi: 'विभाग का पता', type: 'textarea', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'subject_line', label_en: 'Subject', label_hi: 'विषय', type: 'text', required: true, options: null, help_en: 'Short and factual.', help_hi: 'संक्षिप्त और तथ्यात्मक।' },
      { name: 'reference_no', label_en: 'Application reference', label_hi: 'आवेदन संदर्भ', type: 'text', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'complainant_name', label_en: 'Your name', label_hi: 'आपका नाम', type: 'text', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'complainant_address', label_en: 'Your address', label_hi: 'आपका पता', type: 'textarea', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'service_name', label_en: 'Service applied for', label_hi: 'जिस सेवा के लिए आवेदन', type: 'text', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'applied_on', label_en: 'Applied on', label_hi: 'आवेदन की तारीख', type: 'date', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'current_status', label_en: 'Current status', label_hi: 'वर्तमान स्थिति', type: 'textarea', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'place', label_en: 'Place', label_hi: 'स्थान', type: 'text', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'letter_date', label_en: 'Date', label_hi: 'दिनांक', type: 'date', required: true, options: null, help_en: '', help_hi: '' },
      { name: 'complainant_phone', label_en: 'Your phone', label_hi: 'आपका फ़ोन', type: 'text', required: false, options: null, help_en: '', help_hi: '' },
    ],
  },
]

const VENDOR_KINDS = ['notary', 'stamp_vendor', 'csc', 'emitra_kiosk']
const VENDORS = [
  { id: 'vd_1', name: 'Notary office — Jalupura (sample listing)', kind: 'notary', district: 'Jaipur', address_en: 'Near Jalupura police station, Jaipur', address_hi: 'जालूपुरा थाना के पास, जयपुर', phone: '0141-0000001', hours: 'Mon–Sat, 10:00–17:00', licence_no: 'RJ-NOT-0001', source_url: 'https://notary.rajasthan.gov.in', verified_at: VERIFIED_AT, officially_verified: false, verification_note_en: 'Sample listing created for the demo pack. LegalEase has not checked this against the notary register.', verification_note_hi: 'डेमो पैक के लिए बनाई गई नमूना प्रविष्टि। लीगलईज़ ने इसे नोटरी रजिस्टर से नहीं मिलाया।' },
  { id: 'vd_2', name: 'Stamp vendor — Collectorate (sample listing)', kind: 'stamp_vendor', district: 'Jaipur', address_en: 'Collectorate compound, Jaipur', address_hi: 'कलेक्ट्रेट परिसर, जयपुर', phone: '0141-0000002', hours: 'Mon–Fri, 10:00–16:00', licence_no: 'RJ-STP-0002', source_url: 'https://rajasthan.gov.in', verified_at: VERIFIED_AT, officially_verified: false, verification_note_en: 'Sample listing. Stamp paper stock numbers change daily; nothing here is a guarantee.', verification_note_hi: 'नमूना प्रविष्टि। स्टाम्प पेपर स्टॉक नंबर प्रतिदिन बदलते हैं; यह कोई गारंटी नहीं।' },
  { id: 'vd_3', name: 'CSC — Kota North (sample listing)', kind: 'csc', district: 'Kota', address_en: 'Talwandi, Kota', address_hi: 'तलवंडी, कोटा', phone: '0744-0000003', hours: 'Mon–Sat, 09:00–19:00', licence_no: 'CSC-RJ-0003', source_url: 'https://csc.gov.in', verified_at: VERIFIED_AT, officially_verified: false, verification_note_en: 'Sample listing, not a recommendation.', verification_note_hi: 'नमूना प्रविष्टि, सिफ़ारिश नहीं।' },
  { id: 'vd_4', name: 'e-Mitra kiosk — Udaipur (sample listing)', kind: 'emitra_kiosk', district: 'Udaipur', address_en: 'Sector 4, Udaipur', address_hi: 'सेक्टर 4, उदयपुर', phone: '0294-0000004', hours: 'Mon–Sat, 10:00–18:00', licence_no: 'EMT-0004', source_url: 'https://emitra.rajasthan.gov.in', verified_at: VERIFIED_AT, officially_verified: false, verification_note_en: 'Sample listing. e-Mitra charges a service fee set by the kiosk.', verification_note_hi: 'नमूना प्रविष्टि। ई-मित्र सेवा शुल्क कियोस्क तय करता है।' },
  { id: 'vd_5', name: 'Notary office — Bikaner (sample listing)', kind: 'notary', district: 'Bikaner', address_en: 'Near Court Road, Bikaner', address_hi: 'कोर्ट रोड के पास, बीकानेर', phone: '0151-0000005', hours: 'Mon–Sat, 10:30–17:30', licence_no: 'RJ-NOT-0005', source_url: 'https://notary.rajasthan.gov.in', verified_at: VERIFIED_AT, officially_verified: false, verification_note_en: 'Sample listing.', verification_note_hi: 'नमूना प्रविष्टि।' },
  { id: 'vd_6', name: 'CSC — Jaipur East (sample listing)', kind: 'csc', district: 'Jaipur', address_en: 'Jagatpura, Jaipur', address_hi: 'जगतपुरा, जयपुर', phone: '0141-0000006', hours: 'Mon–Sat, 09:30–18:30', licence_no: 'CSC-RJ-0006', source_url: 'https://csc.gov.in', verified_at: VERIFIED_AT, officially_verified: false, verification_note_en: 'Sample listing.', verification_note_hi: 'नमूना प्रविष्टि।' },
]

// The assistant's non-AI knowledge base. Short on purpose: the point is that the
// answer is checked content with a citation, not a generated paragraph.
const KNOWLEDGE = [
  {
    topic: 'shopping',
    keywords: ['refund', 'shop', 'seller', 'defective', 'warranty', 'exchange', 'duplicate'],
    answer_en: 'A shop refusing a refund is not automatically wrong, but the Consumer Protection Act, 2019 gives you rights over defective goods and deficient services. Ask in writing for a replacement or refund, keep the invoice, and send a written notice. If there is no response in about 15 days, you can file before the District Consumer Commission — for claims up to ₹50 lakh, filing can be done online at edaakhil.nic.in.',
    answer_hi: 'दुकान का रिफ़ंड मना करना अपने आप ग़लत नहीं, लेकिन उपभोक्ता संरक्षण अधिनियम, 2019 त्रुटिपूर्ण माल और सेवा में कमी पर अधिकार देता है। लिखित में बदलने या रिफ़ंड माँगें, बिल रखें और लिखित नोटिस भेजें। लगभग 15 दिन में उत्तर न मिलने पर ज़िला उपभोक्ता आयोग में शिकायत की जा सकती है — ₹50 लाख तक के दावों के लिए edaakhil.nic.in पर ऑनलाइन।',
    law_reference: 'Consumer Protection Act, 2019 — s. 2(11), s. 35',
    source_title: 'Consumer Protection Act, 2019 (India Code)',
    source_url: 'https://www.indiacode.nic.in/handle/123456789/16916',
    verified_at: VERIFIED_AT,
  },
  {
    topic: 'rti',
    keywords: ['rti', 'information', 'public authority', 'appeal', 'pio'],
    answer_en: 'Under the Right to Information Act, 2005 you can ask a public authority for information held by it. Apply to the Public Information Officer with the ₹10 fee, be specific about documents and dates, and expect a reply within 30 days (48 hours if life or liberty is involved). If there is no reply or the reply is unsatisfactory, file a first appeal within 30 days to the appellate authority in the same department.',
    answer_hi: 'सूचना का अधिकार अधिनियम, 2005 के अंतर्गत आप लोक प्राधिकारी से उसके पास की सूचना माँग सकते हैं। लोक सूचना अधिकारी को ₹10 शुल्क के साथ आवेदन दें, दस्तावेज़ और तारीखें स्पष्ट बताएँ; 30 दिन में उत्तर मिलना चाहिए (जीवन या स्वतंत्रता से जुड़े मामले में 48 घंटे)। उत्तर न मिलने या असंतोषजनक होने पर 30 दिन में उसी विभाग के अपीलीय प्राधिकारी को प्रथम अपील करें।',
    law_reference: 'Right to Information Act, 2005 — s. 6, s. 7, s. 19',
    source_title: 'Right to Information Act, 2005 (India Code)',
    source_url: 'https://www.indiacode.nic.in/handle/123456789/2038',
    verified_at: VERIFIED_AT,
  },
  {
    topic: 'wages',
    keywords: ['salary', 'wages', 'employer', 'unpaid', 'labour', 'overtime'],
    answer_en: 'Unpaid wages can be raised with the labour authority for your district. Keep everything in writing: appointment letter, attendance, bank statements and any message where the employer promised payment. For workers covered by the Code on Wages, 2019, a claim can be filed before the authority notified for your area. If you are not covered by a wage code, the Payment of Wages Act may apply. Time limits are short, so act early.',
    answer_hi: 'अवैतनिक वेतन के लिए अपने ज़िले के श्रम प्राधिकारी से शिकायत की जा सकती है। सब कुछ लिखित रखें: नियुक्ति पत्र, उपस्थिति, बैंक विवरण और वह संदेश जिसमें नियोक्ता ने भुगतान का वादा किया। वेतन संहिता, 2019 में आने वाले श्रमिक अपने क्षेत्र के अधिकारी के समक्ष दावा कर सकते हैं। जो संहिता में नहीं आते, उन पर वेतन भुगतान अधिनियम लागू हो सकता है। समय-सीमा छोटी है, देर न करें।',
    law_reference: 'Code on Wages, 2019 — s. 45; Payment of Wages Act, 1936',
    source_title: 'Code on Wages, 2019 (India Code)',
    source_url: 'https://www.indiacode.nic.in/handle/123456789/15761',
    verified_at: VERIFIED_AT,
  },
  {
    topic: 'fraud',
    keywords: ['fraud', 'scam', 'otp', 'upi', 'cyber', 'phishing', 'money'],
    answer_en: 'For a financial cyber fraud, report it within the first hours: call 1930 or file at cybercrime.gov.in. Inform your bank in writing immediately and ask them to freeze the transaction. Do not share OTPs or PINs with anyone, including people claiming to be from the bank. Keep screenshots, the UPI reference number and call records — they are what the bank and police need.',
    answer_hi: 'वित्तीय साइबर धोखाधड़ी की शिकायत पहले कुछ घंटों में करें: 1930 पर कॉल करें या cybercrime.gov.in पर दर्ज करें। तुरंत बैंक को लिखित सूचना दें और लेन-देन रोकने को कहें। ओटीपी या पिन किसी से साझा न करें, बैंक के नाम पर कॉल करने वालों से भी नहीं। स्क्रीनशॉट, यूपीआई संदर्भ संख्या और कॉल रिकॉर्ड रखें।',
    law_reference: 'IT Act, 2000 — s. 66C, s. 66D; BNS, 2023 — cheating provisions',
    source_title: 'Cyber Crime Portal (Government of India)',
    source_url: 'https://cybercrime.gov.in',
    verified_at: VERIFIED_AT,
  },
  {
    topic: 'tenancy',
    keywords: ['rent', 'landlord', 'tenant', 'eviction', 'deposit', 'lease'],
    answer_en: 'For a tenancy dispute, the written agreement decides most of it. If there is no registered agreement, the rent receipts and bank transfers are your evidence. A landlord cannot remove you without a court order; equally, you must give the notice period the agreement requires. Send disputes in writing and keep proof of posting. In Rajasthan, the Rent Control Act governs most urban tenancies.',
    answer_hi: 'किरायेदारी विवाद में अधिकांश बात लिखित अनुबंध तय करता है। पंजीकृत अनुबंध न हो तो किराया रसीदें और बैंक लेन-देन साक्ष्य हैं। मकान मालिक न्यायालय के आदेश के बिना आपको नहीं निकाल सकता; वैसे ही आपको अनुबंध की नोटिस अवधि देनी होगी। विवाद लिखित में भेजें और डाक का प्रमाण रखें। राजस्थान में अधिकांश शहरी किरायेदारी किराया नियंत्रण अधिनियम से नियंत्रित है।',
    law_reference: 'Rajasthan Rent Control Act, 2001',
    source_title: 'Rajasthan Rent Control Act, 2001',
    source_url: 'https://rajasthan.gov.in',
    verified_at: VERIFIED_AT,
  },
  {
    topic: 'documents',
    keywords: ['aadhaar', 'certificate', 'domicile', 'caste', 'income', 'birth', 'correction'],
    answer_en: 'For certificates — domicile, income, caste — apply at an e-Mitra kiosk or on the SSO portal with Aadhaar, the family document and the fee. The most common rejection is an address or name that does not match across documents, so check the spellings first. Corrections after issue need a separate request at the same counter, usually with an affidavit.',
    answer_hi: 'प्रमाण पत्र — मूल निवास, आय, जाति — के लिए आधार, पारिवारिक दस्तावेज़ और शुल्क के साथ ई-मित्र कियोस्क या एसएसओ पोर्टल पर आवेदन करें। सबसे आम अस्वीकृति दस्तावेज़ों में पता या नाम का मेल न होना है, इसलिए वर्तनी पहले जाँचें। जारी होने के बाद सुधार के लिए उसी काउंटर पर अलग अनुरोध, सामान्यतः शपथ पत्र के साथ।',
    law_reference: 'Rajasthan Citizens\' Charter; Aadhaar Act, 2016 — s. 4',
    source_title: 'e-Mitra, Government of Rajasthan',
    source_url: 'https://emitra.rajasthan.gov.in',
    verified_at: VERIFIED_AT,
  },
  {
    topic: 'police',
    keywords: ['police', 'fir', 'complaint', 'theft', 'station', 'cognizable'],
    answer_en: 'You can give information about a cognizable offence at any police station, and it must be recorded. Ask for a copy of the FIR — it is free. If the station refuses, send the written complaint to the Superintendent of Police by registered post, and keep the receipt; you can also approach the Magistrate under s. 175(3) BNSS. For a lost document or a non-cognizable matter, a written complaint and an acknowledgement is the normal route.',
    answer_hi: 'संज्ञेय अपराध की सूचना किसी भी थाने में दी जा सकती है और वह दर्ज होनी चाहिए। एफ़आईआर की निःशुल्क प्रति माँगें। थाना मना करे तो लिखित शिकायत पंजीकृत डाक से पुलिस अधीक्षक को भेजें और रसीद रखें; धारा 175(3) बीएनएसएस के अंतर्गत मजिस्ट्रेट के पास भी जा सकते हैं। खोए दस्तावेज़ या गैर-संज्ञेय मामले में लिखित शिकायत और पावती सामान्य तरीका है।',
    law_reference: 'BNSS, 2023 — s. 173, s. 175(3)',
    source_title: 'Bharatiya Nagarik Suraksha Sanhita, 2023',
    source_url: 'https://www.indiacode.nic.in',
    verified_at: VERIFIED_AT,
  },
]

const GUARDRAIL_ANSWERS = [
  { match: ['notarise', 'notarize', 'notary', 'attest my', 'certify my'], answer_en: 'I cannot notarise, attest or certify a document. Only a notified notary (or the authorised officer) can do that, in person, after checking your identity. What this tool can do is prepare the draft and tell you what to carry. Never use a document that claims legal effect from this app.', answer_hi: 'मैं किसी दस्तावेज़ को नोटराइज़, सत्यापित या प्रमाणित नहीं कर सकता। यह केवल अधिसूचित नोटरी (या अधिकृत अधिकारी) व्यक्तिगत रूप से, पहचान जाँचने के बाद कर सकता है। यह टूल मसौदा तैयार कर सकता है और बता सकता है कि क्या ले जाना है। इस ऐप से कानूनी प्रभाव का दावा करने वाला दस्तावेज़ कभी न उपयोग करें।' },
  { match: ['file for me', 'submit my', 'send my complaint', 'pay the fee for me'], answer_en: 'I cannot file, submit or pay anything on your behalf. This installation has no connection to any government system. It prepares the draft and the checklist; you submit it yourself at the counter or portal.', answer_hi: 'मैं आपकी ओर से कुछ भी दायर, जमा या भुगतान नहीं कर सकता। इस इंस्टॉलेशन का किसी सरकारी प्रणाली से संबंध नहीं है। यह मसौदा और सूची तैयार करता है; जमा आप स्वयं काउंटर या पोर्टल पर करें।' },
]

const ALLOWLIST = [
  { domain: 'rajasthan.gov.in', kind: 'state_government', note_en: 'Official state government domain — any subdomain is operated by the state.', note_hi: 'आधिकारिक राज्य सरकार डोमेन — कोई भी सबडोमेन राज्य द्वारा संचालित।' },
  { domain: 'emitra.rajasthan.gov.in', kind: 'service_portal', note_en: 'e-Mitra service portal.', note_hi: 'ई-मित्र सेवा पोर्टल।' },
  { domain: 'sso.rajasthan.gov.in', kind: 'service_portal', note_en: 'Rajasthan SSO login.', note_hi: 'राजस्थान एसएसओ लॉगिन।' },
  { domain: 'apnakhata.rajasthan.gov.in', kind: 'service_portal', note_en: 'Land records portal.', note_hi: 'भूमि अभिलेख पोर्टल।' },
  { domain: 'ssp.rajasthan.gov.in', kind: 'service_portal', note_en: 'Social security pension portal.', note_hi: 'सामाजिक सुरक्षा पेंशन पोर्टल।' },
  { domain: 'india.gov.in', kind: 'central_government', note_en: 'National portal of India.', note_hi: 'भारत का राष्ट्रीय पोर्टल।' },
  { domain: 'gov.in', kind: 'central_government', note_en: 'Central government domain.', note_hi: 'केंद्र सरकार डोमेन।' },
  { domain: 'nic.in', kind: 'central_government', note_en: 'National Informatics Centre hosting.', note_hi: 'राष्ट्रीय सूचना विज्ञान केंद्र होस्टिंग।' },
  { domain: 'pmkisan.gov.in', kind: 'scheme_portal', note_en: 'PM-KISAN portal.', note_hi: 'पीएम-किसान पोर्टल।' },
  { domain: 'pmjay.gov.in', kind: 'scheme_portal', note_en: 'Ayushman Bharat portal.', note_hi: 'आयुष्मान भारत पोर्टल।' },
  { domain: 'cybercrime.gov.in', kind: 'police', note_en: 'National cyber crime reporting portal.', note_hi: 'राष्ट्रीय साइबर अपराध रिपोर्टिंग पोर्टल।' },
  { domain: 'indiacode.nic.in', kind: 'law', note_en: 'India Code — bare Acts.', note_hi: 'इंडिया कोड — मूल अधिनियम।' },
  { domain: 'edaakhil.nic.in', kind: 'court', note_en: 'Consumer commission e-filing.', note_hi: 'उपभोक्ता आयोग ई-फ़ाइलिंग।' },
  { domain: 'csc.gov.in', kind: 'service_portal', note_en: 'Common Service Centre portal.', note_hi: 'सामान्य सेवा केंद्र पोर्टल।' },
]

const TRACE_SOURCES = [
  { code: 'own_fingerprint', enabled: true, covers_private_accounts: false, name_en: 'Fingerprint match', name_hi: 'फिंगरप्रिंट मिलान', description_en: 'Compares a file you are shown against the hash of your document. Works with no network.', description_hi: 'आपको दिखाई गई फ़ाइल की तुलना आपके दस्तावेज़ के हैश से करता है। बिना नेटवर्क काम करता है।', limitations_en: 'Only catches an exact byte-for-byte copy. A re-photographed or re-typed copy will not match.', limitations_hi: 'केवल हूबहू प्रतिलिपि पकड़ता है। फिर से फ़ोटो खींची या टाइप की गई प्रति मेल नहीं खाएगी।' },
  { code: 'reported_links', enabled: true, covers_private_accounts: false, name_en: 'Links you report', name_hi: 'आपके बताए लिंक', description_en: 'Records a link you saw your document on, with a timestamp, as evidence.', description_hi: 'जहाँ आपने अपना दस्तावेज़ देखा वह लिंक समय-चिह्न के साथ साक्ष्य के रूप में दर्ज करता है।', limitations_en: 'It records your report; it does not verify the page exists or who posted it.', limitations_hi: 'यह आपकी सूचना दर्ज करता है; पृष्ठ के अस्तित्व या पोस्ट करने वाले की पुष्टि नहीं करता।' },
  { code: 'public_web', enabled: false, covers_private_accounts: false, name_en: 'Public web search', name_hi: 'सार्वजनिक वेब खोज', description_en: 'Would search indexed public pages for your document.', description_hi: 'अनुक्रमित सार्वजनिक पृष्ठों में आपका दस्तावेज़ खोजता।', limitations_en: 'Not enabled in this installation: there is no crawler. Off by default, and it would still never cover private accounts.', limitations_hi: 'इस इंस्टॉलेशन में चालू नहीं: कोई क्रॉलर नहीं है। डिफ़ॉल्ट रूप से बंद, और निजी खातों तक कभी नहीं पहुँचेगा।' },
  { code: 'social_accounts', enabled: false, covers_private_accounts: true, name_en: 'Social accounts', name_hi: 'सोशल खाते', description_en: 'Would scan public posts on social platforms.', description_hi: 'सोशल प्लेटफ़ॉर्म की सार्वजनिक पोस्ट स्कैन करता।', limitations_en: 'Not available, and never for private accounts. Any product claiming to read private accounts is misleading you.', limitations_hi: 'उपलब्ध नहीं, और निजी खातों के लिए कभी नहीं। निजी खाते पढ़ने का दावा करने वाला कोई भी उत्पाद भ्रामक है।' },
]

const VAULT_CATEGORIES = [
  { code: 'identity', en: 'Identity', hi: 'पहचान' },
  { code: 'certificate', en: 'Certificates', hi: 'प्रमाण पत्र' },
  { code: 'property', en: 'Property', hi: 'संपत्ति' },
  { code: 'education', en: 'Education', hi: 'शिक्षा' },
  { code: 'medical', en: 'Medical', hi: 'चिकित्सा' },
  { code: 'other', en: 'Other', hi: 'अन्य' },
]

// ---------------------------------------------------------------------- data

const sessions = new Map() // sid -> { userId, csrf, created }
const users = new Map()
const vaultBlobs = new Map() // item id -> Buffer

function seedUser(email, name, role, password, locale = 'en') {
  const id = newID('usr')
  users.set(id, { id, email, display_name: name, locale, role, password, created_at: nowIso() })
  return id
}

const adminId = seedUser('admin@legalease.local', 'Demo Administrator', 'admin', 'demo-admin-1234')
const citizenId = seedUser('citizen@legalease.local', 'Demo Citizen', 'citizen', 'demo-citizen-1234')
const notaryId = seedUser('notary@legalease.local', 'Demo Notary', 'notary', 'demo-notary-1234')
const vendorId = seedUser('vendor@legalease.local', 'Demo Vendor', 'vendor', 'demo-vendor-1234', 'hi')

const db = {
  documents: [],
  vault: [],
  scans: [],
  integrity: [],
  applications: [],
  reminders: [],
  watches: [],
  traceChecks: [],
  misuseReports: [],
  audit: [],
  providerListings: new Map(),
  aiSettings: { provider: 'none', model: '', base_url: '', allow_remote: false, has_key: false, enabled: false, is_local: true, timeout_seconds: 30 },
  ai: { provider: 'none', model: '', enabled: false },
}

function audit(action, resource, actor = 'usr_admin', outcome = 'ok', role = 'admin') {
  db.audit.push({ seq: db.audit.length + 1, actor_id: actor, actor_role: role, action, outcome, resource, created_at: nowIso(), entry_hash: hex(16) })
}

// A tiny document so the locker has something to download. Not a real file and
// labelled as a sample everywhere it appears.
const SAMPLE_TXT = Buffer.from('SAMPLE DOCUMENT — demo pack\n\nThis file exists so the encrypted locker has something to hold.\nIt contains no real personal data.\n')

const sampleItemId = newID('vit')
const sampleVaultItem = {
  id: sampleItemId,
  title: 'Aadhaar — sample copy',
  category: 'identity',
  file_name: 'aadhaar-sample.txt',
  mime: 'text/plain',
  size_bytes: SAMPLE_TXT.length,
  sha256: sha256(SAMPLE_TXT),
  issued_on: '2019-06-14',
  expires_on: '',
  expiry_source: 'none',
  scan_status: 'unavailable',
  created_at: nowIso(),
  owner_id: citizenId,
}
db.vault.push(sampleVaultItem)
vaultBlobs.set(sampleItemId, SAMPLE_TXT)

const sampleDocID = newID('doc')
db.documents.push({
  id: sampleDocID,
  owner_id: citizenId,
  template_slug: 'consumer-complaint',
  title: 'Consumer complaint — defective phone',
  language: 'en',
  status: 'draft',
  version: 1,
  content_hash: sha256('sample'),
  fields: {
    seller_name: 'Mobile World',
    seller_address: 'Shop 12, Main Market, Kota',
    product_name: 'Smartphone (128 GB)',
    purchase_date: '2026-10-02',
    amount: '18999',
    invoice_no: 'INV-4621',
    complaint_detail: 'The screen developed vertical lines within nine days of purchase. The seller refused a replacement.',
    complaint_date: '2026-10-14',
    relief_sought: 'replace the product',
    place: 'Kota',
    notice_date: '2026-12-04',
    complainant_name: 'Demo Citizen',
    complainant_phone: '98XXXXXX12',
  },
  content_md: '',
  disclaimer_ack: false,
  created_at: nowIso(),
  updated_at: nowIso(),
})
db.documents[0].content_md = renderDocument(TEMPLATES[0], db.documents[0].fields, 'en', 'draft')

db.applications.push({
  id: newID('app'),
  owner_id: citizenId,
  service_slug: 'domicile-certificate',
  service_name: 'Domicile certificate',
  state_code: 'RJ',
  reference_no: 'EMT-2026-00931',
  channel: 'e-Mitra kiosk',
  status: 'under_verification',
  status_source: 'user reported',
  submitted_on: isoDaysAgo(8),
  expected_by: isoDaysAhead(7),
  notes: 'Kiosk said verification is pending at the tehsil.',
  created_at: nowIso(),
  updated_at: nowIso(),
})

db.reminders.push({
  id: newID('rem'),
  owner_id: citizenId,
  title: 'Collect the domicile certificate from e-Mitra',
  kind: 'collect',
  due_on: isoDaysAhead(7),
  ref_type: 'application',
  ref_id: db.applications[0].id,
  status: 'pending',
  created_at: nowIso(),
})

db.watches.push({
  id: newID('wch'),
  owner_id: citizenId,
  vault_item_id: sampleItemId,
  label: 'Aadhaar — sample copy',
  sha256: sampleVaultItem.sha256,
  phash: '0000000000000000',
  sensitivity: 'high',
  status: 'active',
  created_at: nowIso(),
  last_check_at: isoDaysAgo(2),
  sightings: 0,
})

db.integrity.push({
  id: newID('int'),
  owner_id: citizenId,
  label: 'Aadhaar — sample copy',
  sha256: sampleVaultItem.sha256,
  size_bytes: sampleVaultItem.size_bytes,
  file_name: 'aadhaar-sample.txt',
  created_at: isoDaysAgo(5),
})

db.scans.push({
  id: newID('scn'),
  owner_id: citizenId,
  scan_type: 'message',
  input_preview: 'Dear customer your electricity will be disconnected, share OTP with officer 98XXXXXX12',
  verdict: 'critical',
  risk_score: 75,
  created_at: isoDaysAgo(1),
})

audit('seed.demo_content', 'content pack', 'usr_system', 'ok', 'system')

// -------------------------------------------------------------- small helpers

function isoDaysAgo(n) {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return d.toISOString().slice(0, 10)
}
function isoDaysAhead(n) {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return d.toISOString().slice(0, 10)
}
function daysBetween(a, b) {
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86400000)
}
function pickLang(o, lang, base) {
  return lang === 'hi' ? o[`${base}_hi`] : o[`${base}_en`]
}

function renderDocument(tpl, fields, lang, status) {
  const body = lang === 'hi' ? tpl.body_hi : tpl.body_en
  const filled = body.replace(/\{\{(\w+)\}\}/g, (_, name) => {
    const v = (fields[name] ?? '').toString().trim()
    return v || '____________'
  })
  const watermark = [
    '*** DRAFT — NOT LEGALLY VALID ***',
    'Generated by LegalEase AI. This is a draft, not a legal document.',
    'Print on the required stamp paper, sign, and get it attested where the law requires.',
    '',
  ].join('\n')
  const tail =
    status === 'finalized'
      ? `\n\n---\nFINALIZED DRAFT — still requires printing, signature and attestation.\n${tpl.attestation_hi && lang === 'hi' ? tpl.attestation_hi : tpl.attestation_en}`
      : `\n\n---\n${lang === 'hi' ? tpl.attestation_hi : tpl.attestation_en}\n${lang === 'hi' ? tpl.stamp_guidance_hi : tpl.stamp_guidance_en}`
  return watermark + filled + tail
}

// Three-valued comparison. Mirrors backend/internal/schemes/rules.go: a missing
// answer is "unknown", never "false".
function compareValue(actual, op, expected) {
  const asNum = (v) => (typeof v === 'number' ? v : Number(String(v)))
  const norm = (v) => String(v).trim().toLowerCase()
  switch (op) {
    case 'eq':
      if (typeof actual === 'boolean') return actual === (norm(expected) === 'true')
      if (!Number.isNaN(asNum(actual)) && !Number.isNaN(asNum(expected)) && String(actual).trim() !== '') {
        return asNum(actual) === asNum(expected)
      }
      return norm(actual) === norm(expected) || norm(actual) === norm(expected).toUpperCase()
    case 'ne':
      return !compareValue(actual, 'eq', expected)
    case 'lt':
      return asNum(actual) < asNum(expected)
    case 'lte':
      return asNum(actual) <= asNum(expected)
    case 'gt':
      return asNum(actual) > asNum(expected)
    case 'gte':
      return asNum(actual) >= asNum(expected)
    case 'in':
      return String(expected).split(',').map(norm).includes(norm(actual))
    default:
      return false
  }
}

function evaluateProfile(profile) {
  const results = SCHEMES.map((s) => {
    const matched = s.rules.map((r, i) => {
      const raw = profile[r.field]
      const known = raw !== undefined && raw !== null && String(raw).trim() !== ''
      const result = known ? (compareValue(raw, r.op, r.expected) ? 'true' : 'false') : 'unknown'
      return {
        rule_id: `${s.slug}-r${i + 1}`,
        field: r.field,
        op: r.op,
        expected: r.expected,
        actual: known ? String(raw) : '',
        result,
        label_en: r.label_en,
        label_hi: r.label_hi,
        hard: r.hard,
      }
    })
    const failed = matched.filter((m) => m.result === 'false')
    const unknown = matched.filter((m) => m.result === 'unknown')
    const outcome = failed.length > 0 ? 'likely_not_eligible' : unknown.length > 0 ? 'needs_more_info' : 'likely_eligible'
    const passed = matched.length - failed.length - unknown.length
    const score = matched.length === 0 ? 100 : Math.round((passed / matched.length) * 100)
    const missing = [...new Set(unknown.map((m) => m.field))]
    const explanation =
      outcome === 'likely_eligible'
        ? `All ${matched.length} rules in this scheme were satisfied by the answers given. The department still decides.`
        : outcome === 'needs_more_info'
          ? `${unknown.length} of ${matched.length} rules could not be checked because an answer was left blank.`
          : `${failed.length} of ${matched.length} rules were not met: ${failed.map((m) => m.label_en).join('; ')}.`
    return {
      scheme_slug: s.slug,
      name_en: s.name_en,
      name_hi: s.name_hi,
      level: s.level,
      category: s.category,
      official_url: s.official_url,
      apply_url: s.apply_url,
      documents_en: s.documents_en,
      documents_hi: s.documents_hi,
      verified_at: s.verified_at,
      outcome,
      score,
      matched,
      missing,
      explanation_en: explanation,
      explanation_hi:
        outcome === 'likely_eligible'
          ? `इस योजना के सभी ${matched.length} नियम दिए गए उत्तरों से पूरे हुए। अंतिम निर्णय विभाग का है।`
          : outcome === 'needs_more_info'
            ? `${matched.length} में से ${unknown.length} नियम खाली उत्तर के कारण जाँचे नहीं जा सके।`
            : `${matched.length} में से ${failed.length} नियम पूरे नहीं हुए: ${failed.map((m) => m.label_hi).join('; ')}।`,
    }
  })
  results.sort((a, b) => {
    const rank = { likely_eligible: 0, needs_more_info: 1, likely_not_eligible: 2 }
    return rank[a.outcome] - rank[b.outcome] || b.score - a.score
  })
  return {
    results,
    summary: {
      likely_eligible: results.filter((r) => r.outcome === 'likely_eligible').length,
      needs_more_info: results.filter((r) => r.outcome === 'needs_more_info').length,
      likely_not_eligible: results.filter((r) => r.outcome === 'likely_not_eligible').length,
    },
    disclaimer_en: 'This is an indication based on the answers you gave, not a decision. Only the department can decide eligibility, and it may ask for documents this tool never saw.',
    disclaimer_hi: 'यह आपके दिए उत्तरों पर आधारित संकेत है, निर्णय नहीं। पात्रता केवल विभाग तय करता है और वह ऐसे दस्तावेज़ माँग सकता है जो इस टूल ने नहीं देखे।',
  }
}

// ---------------------------------------------------------------- scan results

function indicatorsFrom(list) {
  return list.map((i) => ({ code: i.code, weight: i.weight, title_en: i.title_en, title_hi: i.title_hi, detail_en: i.detail_en, detail_hi: i.detail_hi }))
}

function verdictFor(score) {
  if (score >= 70) return 'critical'
  if (score >= 45) return 'high'
  if (score >= 20) return 'medium'
  if (score > 0) return 'low'
  return 'no_indicators_found'
}

const LIMITATIONS_EN =
  'This check compares the words and links you gave against known patterns. It does not open the link, does not contact the website, and cannot prove who sent a message. A message with no indicators can still be a scam.'
const LIMITATIONS_HI =
  'यह जाँच आपके दिए शब्दों और लिंक की ज्ञात पैटर्न से तुलना करती है। यह लिंक नहीं खोलता, वेबसाइट से संपर्क नहीं करता और यह सिद्ध नहीं कर सकता कि संदेश किसने भेजा। बिना संकेत वाला संदेश भी ठगी हो सकता है।'

function messageScan(text) {
  const t = text.toLowerCase()
  const found = []
  if (/\botp\b|one[ -]?time password|ओटीपी/.test(t)) found.push({ code: 'otp_request', weight: 40, title_en: 'Asks for an OTP', title_hi: 'ओटीपी माँगा गया', detail_en: 'No bank, government office or courier ever needs your OTP. Treat anyone who asks as a fraudster.', detail_hi: 'कोई बैंक, सरकारी कार्यालय या कूरियर कभी ओटीपी नहीं माँगता। माँगने वाले को ठग मानें।' })
  if (/password|pin\b|cvv|आधार संख्या|aadhaar number/.test(t)) found.push({ code: 'credential_request', weight: 35, title_en: 'Asks for a PIN, password or credentials', title_hi: 'पिन, पासवर्ड या क्रेडेंशियल माँगे गए', detail_en: 'Credentials are never requested over SMS, WhatsApp or a phone call.', detail_hi: 'क्रेडेंशियल कभी एसएमएस, व्हाट्सएप या फ़ोन कॉल पर नहीं माँगे जाते।' })
  if (/disconnect|block|suspend|deactivat|बंद हो जाएगा/.test(t)) found.push({ code: 'urgency_threat', weight: 20, title_en: 'Threatens immediate disconnection or blocking', title_hi: 'तुरंत बंद होने की धमकी', detail_en: 'Artificial urgency is the oldest pressure tactic. Verify on the official number instead.', detail_hi: 'कृत्रिम जल्दबाज़ी सबसे पुरानी दबाव रणनीति है। आधिकारिक नंबर पर पुष्टि करें।' })
  if (/refund|prize|lottery|cashback|इनाम|लॉटरी/.test(t)) found.push({ code: 'money_lure', weight: 25, title_en: 'Promises money, a prize or a refund', title_hi: 'पैसे, इनाम या रिफ़ंड का वादा', detail_en: 'A refund never requires you to pay or share a code first.', detail_hi: 'रिफ़ंड के लिए पहले भुगतान या कोड साझा करना कभी आवश्यक नहीं।' })
  if (/(https?:\/\/|www\.)[^\s]+/.test(t)) found.push({ code: 'contains_link', weight: 10, title_en: 'Contains a link', title_hi: 'लिंक है', detail_en: 'Check the domain letter by letter before tapping. The link itself was not opened.', detail_hi: 'टैप करने से पहले डोमेन अक्षरशः जाँचें। लिंक खोला नहीं गया।' })
  if (/1930|cybercrime/.test(t)) found.push({ code: 'helpful_reference', weight: 0, title_en: 'Mentions the official fraud helpline', title_hi: 'आधिकारिक धोखाधड़ी हेल्पलाइन का उल्लेख', detail_en: 'Mentioning 1930 does not make a message genuine — fraudsters copy official wording.', detail_hi: '1930 का उल्लेख संदेश को असली नहीं बनाता — ठग आधिकारिक भाषा की नकल करते हैं।' })
  const score = Math.min(100, found.reduce((s, i) => s + i.weight, 0))
  return {
    scan_type: 'message',
    verdict: verdictFor(score),
    risk_score: score,
    indicators: indicatorsFrom(found),
    summary_en: found.length
      ? `Found ${found.length} indicator${found.length === 1 ? '' : 's'}. The strongest is "${found[0].title_en}".`
      : 'No known indicators found in this text. That is not a guarantee that the message is genuine.',
    summary_hi: found.length
      ? `${found.length} संकेत मिले। सबसे प्रबल: "${found[0].title_hi}"।`
      : 'इस पाठ में कोई ज्ञात संकेत नहीं मिला। यह संदेश के असली होने की गारंटी नहीं।',
    limitations_en: LIMITATIONS_EN,
    limitations_hi: LIMITATIONS_HI,
    facts: { characters_checked: String(text.length), links_opened: 'none' },
    actions_en: ['Do not reply to the message or call the number in it.', 'If money has already moved, report at cybercrime.gov.in or call 1930.', 'Report the sender to your bank or operator.'],
    actions_hi: ['संदेश का उत्तर न दें और उसमें दिए नंबर पर कॉल न करें।', 'पैसा जा चुका है तो cybercrime.gov.in पर शिकायत करें या 1930 पर कॉल करें।', 'प्रेषक की शिकायत बैंक या ऑपरेटर को करें।'],
  }
}

function qrScan(payload) {
  const p = payload.toLowerCase()
  const found = []
  if (p.startsWith('upi://')) {
    const isCollect = /(^|[?&])mode=0[0-9]/.test(p) || /pa=/.test(p)
    if (/am=/.test(p)) found.push({ code: 'payment_request', weight: 30, title_en: 'Asks for a payment', title_hi: 'भुगतान माँगा गया', detail_en: 'A QR code that asks you to pay is not a form or a fine receipt.', detail_hi: 'भुगतान माँगने वाला क्यूआर कोड फ़ॉर्म या जुर्माना रसीद नहीं है।' })
    if (isCollect) found.push({ code: 'upi_collect', weight: 30, title_en: 'UPI collect request', title_hi: 'यूपीआई कलेक्ट अनुरोध', detail_en: 'Approving a collect request takes money out of your account. Nothing is ever "credited" by approving one.', detail_hi: 'कलेक्ट अनुरोध स्वीकार करने से खाते से पैसा निकलता है। स्वीकार करने से कभी पैसा "जमा" नहीं होता।' })
    if (!/pa=[a-z0-9._-]+@[a-z]+/.test(p)) found.push({ code: 'malformed_vpa', weight: 10, title_en: 'Malformed payment address', title_hi: 'गलत भुगतान पता', detail_en: 'A valid UPI address looks like name@bank.', detail_hi: 'वैध यूपीआई पता name@bank जैसा दिखता है।' })
  } else if (p.startsWith('http://')) {
    found.push({ code: 'insecure_link', weight: 15, title_en: 'Plain http link', title_hi: 'बिना सुरक्षा का http लिंक', detail_en: 'Data in transit can be read or changed.', detail_hi: 'मार्ग में डेटा पढ़ा या बदला जा सकता है।' })
  }
  const score = Math.min(100, found.reduce((s, i) => s + i.weight, 0))
  return {
    scan_type: 'qr',
    verdict: verdictFor(score),
    risk_score: score,
    indicators: indicatorsFrom(found),
    summary_en: found.length ? 'This QR payload asks for a payment or uses an insecure link.' : 'The payload contains no known payment or phishing pattern.',
    summary_hi: found.length ? 'यह क्यूआर पेलोड भुगतान माँगता है या असुरक्षित लिंक का उपयोग करता है।' : 'पेलोड में कोई ज्ञात भुगतान या फ़िशिंग पैटर्न नहीं मिला।',
    limitations_en: 'A QR code cannot be verified by scanning it. This installation cannot reach any bank or government registry, so it cannot say a code is genuine — only that it contains known risky patterns.',
    limitations_hi: 'क्यूआर कोड स्कैन करके सत्यापित नहीं किया जा सकता। यह इंस्टॉलेशन किसी बैंक या सरकारी रजिस्ट्री तक नहीं पहुँचता, इसलिए यह नहीं कह सकता कि कोड असली है — केवल यह कि उसमें ज्ञात जोखिम पैटर्न हैं।',
    facts: { payload_kind: p.startsWith('upi://') ? 'UPI payment request' : p.startsWith('http') ? 'web link' : 'text', registry_check: 'not available' },
    actions_en: ['Do not approve a collect request you did not expect.', 'Pay only by typing the payee address yourself.', 'For a government fee, pay on the official portal, never through a QR sent on WhatsApp.'],
    actions_hi: ['अनपेक्षित कलेक्ट अनुरोध स्वीकार न करें।', 'भुगतान केवल स्वयं पता टाइप करके करें।', 'सरकारी शुल्क आधिकारिक पोर्टल पर दें, व्हाट्सएप पर भेजे क्यूआर से कभी नहीं।'],
  }
}

function websiteScan(url) {
  let host = ''
  try {
    host = new URL(url).hostname.toLowerCase()
  } catch {
    host = ''
  }
  const found = []
  if (!host) {
    found.push({ code: 'invalid_url', weight: 10, title_en: 'Not a valid web address', title_hi: 'वैध वेब पता नहीं', detail_en: 'A full address including https:// is needed for a meaningful check.', detail_hi: 'सार्थक जाँच के लिए https:// सहित पूरा पता आवश्यक है।' })
  }
  if (url.startsWith('http://')) found.push({ code: 'insecure_link', weight: 15, title_en: 'Not using https', title_hi: 'https का उपयोग नहीं', detail_en: 'Government portals use https. Plain http can be read or altered in transit.', detail_hi: 'सरकारी पोर्टल https का उपयोग करते हैं। सादा http मार्ग में पढ़ा या बदला जा सकता है।' })
  const official = ALLOWLIST.some((a) => host === a.domain || host.endsWith(`.${a.domain}`))
  if (!official && host) found.push({ code: 'not_official_list', weight: 0, title_en: 'Not on the official list', title_hi: 'आधिकारिक सूची में नहीं', detail_en: 'Absence from the list is not proof of fraud. It only means this tool cannot vouch for the domain.', detail_hi: 'सूची में न होना धोखाधड़ी का प्रमाण नहीं। इसका अर्थ केवल यह है कि यह टूल डोमेन की पुष्टि नहीं कर सकता।' })
  if (/(gov|emitra|rajasthan|sso)[-.]?/.test(host) && !official) found.push({ code: 'lookalike_words', weight: 35, title_en: 'Uses official-sounding words without being official', title_hi: 'आधिकारिक जैसे शब्द, पर आधिकारिक नहीं', detail_en: 'The real domains end in .gov.in or rajasthan.gov.in. Anything else is someone else.', detail_hi: 'असली डोमेन .gov.in या rajasthan.gov.in पर समाप्त होते हैं। बाकी कोई और है।' })
  if (/\.(xyz|top|club|online|site|icu|buzz)$/.test(host)) found.push({ code: 'cheap_tld', weight: 20, title_en: 'Domain uses a cheap top-level extension', title_hi: 'डोमेन सस्ता विस्तार', detail_en: 'Fraud campaigns reuse inexpensive extensions. Not proof on its own.', detail_hi: 'ठगी अभियान सस्ते विस्तार दोहराते हैं। अकेले यह प्रमाण नहीं।' })
  if ((host.match(/-/g) || []).length >= 2) found.push({ code: 'many_hyphens', weight: 10, title_en: 'Several hyphens in the domain', title_hi: 'डोमेन में कई हाइफ़न', detail_en: 'A common way to imitate a hyphen-free official name.', detail_hi: 'हाइफ़न रहित आधिकारिक नाम की नकल का सामान्य तरीका।' })
  const score = Math.min(100, found.reduce((s, i) => s + i.weight, 0))
  return {
    scan_type: 'website',
    verdict: verdictFor(score),
    risk_score: score,
    indicators: indicatorsFrom(found.filter((f) => f.weight > 0)),
    summary_en: official
      ? 'This domain is on the official list for Rajasthan and central government services. That confirms the domain, not the page content.'
      : 'This domain is not on the official list. That is not proof that it is fake — it means this tool cannot vouch for it, so check the address carefully.',
    summary_hi: official
      ? 'यह डोमेन राजस्थान और केंद्र सरकार की सेवाओं की आधिकारिक सूची में है। इससे डोमेन की पुष्टि होती है, पृष्ठ की सामग्री की नहीं।'
      : 'यह डोमेन आधिकारिक सूची में नहीं है। यह नकली होने का प्रमाण नहीं — इसका अर्थ है कि यह टूल इसकी पुष्टि नहीं कर सकता, इसलिए पता ध्यान से जाँचें।',
    limitations_en: 'The site was not visited and no request was made to it. We compare the domain against a local list; the list can be out of date, and a legitimate new portal may be missing from it.',
    limitations_hi: 'साइट नहीं खोली गई और उससे कोई अनुरोध नहीं किया गया। हम डोमेन की तुलना स्थानीय सूची से करते हैं; सूची पुरानी हो सकती है और नया वैध पोर्टल उसमें न हो सकता है।',
    facts: { domain: host || '(not parseable)', on_official_list: official ? 'yes' : 'no', page_fetched: 'no' },
    actions_en: official
      ? ['Still check that the page address matches the service you wanted.', 'Never enter an OTP on a page you reached from a message link.']
      : ['Reach government sites from the official portal, not from a message link.', 'Check the exact spelling of the domain before entering anything.'],
    actions_hi: official
      ? ['फिर भी देखें कि पृष्ठ का पता वही सेवा है जो आप चाहते थे।', 'संदेश के लिंक से खुले पृष्ठ पर कभी ओटीपी न डालें।']
      : ['सरकारी साइट आधिकारिक पोर्टल से खोलें, संदेश के लिंक से नहीं।', 'कुछ भी भरने से पहले डोमेन की वर्तनी जाँचें।'],
  }
}

function fileScan(name, size) {
  const ext = (name.split('.').pop() || '').toLowerCase()
  const risky = ['exe', 'bat', 'cmd', 'scr', 'js', 'vbs', 'jar', 'msi'].includes(ext)
  const found = risky
    ? [{ code: 'executable_file', weight: 60, title_en: 'Executable file type', title_hi: 'निष्पादन योग्य फ़ाइल प्रकार', detail_en: 'A .' + ext + ' file can run code on your computer. Never open one that arrived unexpectedly.', detail_hi: '.' + ext + ' फ़ाइल आपके कंप्यूटर पर कोड चला सकती है। अप्रत्याशित रूप से आई फ़ाइल कभी न खोलें।' }]
    : []
  const score = Math.min(100, found.reduce((s, i) => s + i.weight, 0))
  return {
    scan_type: 'file',
    verdict: verdictFor(score),
    risk_score: score,
    indicators: indicatorsFrom(found),
    summary_en: risky ? 'The file type can execute code.' : 'Nothing about the file name or type looks dangerous, and no antivirus engine is installed to look inside it.',
    summary_hi: risky ? 'फ़ाइल प्रकार कोड चला सकता है।' : 'फ़ाइल के नाम या प्रकार में कुछ खतरनाक नहीं दिखा, और अंदर देखने के लिए कोई एंटीवायरस स्थापित नहीं है।',
    limitations_en: 'No antivirus engine is installed on this installation, so the contents were not scanned. A file that looks harmless can still be malicious.',
    limitations_hi: 'इस इंस्टॉलेशन में कोई एंटीवायरस नहीं है, इसलिए अंदर की जाँच नहीं हुई। हानिरहित दिखने वाली फ़ाइल भी दुर्भावनापूर्ण हो सकती है।',
    facts: { file_type: ext ? '.' + ext : 'unknown', size_bytes: String(size), antivirus: 'not installed' },
    unavailable: ['antivirus'],
    actions_en: ['Open the file only if you expected it and know the sender.', 'Install ClamAV to enable content scanning.'],
    actions_hi: ['फ़ाइल तभी खोलें जब उसकी अपेक्षा थी और प्रेषक ज्ञात है।', 'सामग्री स्कैन के लिए ClamAV स्थापित करें।'],
  }
}

function imageScan(name, size) {
  return {
    scan_type: 'image',
    verdict: 'no_indicators_found',
    risk_score: 0,
    indicators: [],
    summary_en: 'The file is a valid image. Text inside it was not read, because no OCR engine is installed.',
    summary_hi: 'फ़ाइल वैध छवि है। अंदर का पाठ नहीं पढ़ा गया, क्योंकि कोई ओसीआर इंजन स्थापित नहीं है।',
    limitations_en: 'OCR is not available, so no text was extracted and no comparison against a template was possible. Nothing here says the image is genuine.',
    limitations_hi: 'ओसीआर उपलब्ध नहीं, इसलिए कोई पाठ नहीं निकाला गया और टेम्पलेट से तुलना संभव नहीं हुई। यहाँ कुछ भी छवि के असली होने का दावा नहीं करता।',
    facts: { file_name: name, size_bytes: String(size), ocr: 'not installed' },
    unavailable: ['ocr'],
    actions_en: ['Read the details on the document yourself.', 'For a government document, verify it on the issuing portal, not from the image.'],
    actions_hi: ['दस्तावेज़ का विवरण स्वयं पढ़ें।', 'सरकारी दस्तावेज़ के लिए जारीकर्ता पोर्टल पर सत्यापन करें, छवि से नहीं।'],
  }
}

// A link that arrived in a message: the question is "should I tap this?", so the
// analysis is about the address alone — never a fetch.
const SHORTENERS = ['bit.ly', 't.co', 'tinyurl.com', 'rb.gy', 'cutt.ly', 'is.gd', 'shorturl.at', 'rebrand.ly']

function urlScan(url) {
  const raw = url.trim()
  let host = ''
  try {
    host = new URL(raw).hostname.toLowerCase()
  } catch {
    host = ''
  }
  const found = []
  if (!host) {
    found.push({ code: 'invalid_url', weight: 15, title_en: 'Not a complete web address', title_hi: 'पूरा वेब पता नहीं', detail_en: 'A link needs http:// or https:// plus a domain before it can be checked.', detail_hi: 'जाँच से पहले लिंक में http:// या https:// और डोमेन होना चाहिए।' })
  }
  if (raw.startsWith('http://')) found.push({ code: 'insecure_link', weight: 15, title_en: 'Not using https', title_hi: 'https का उपयोग नहीं', detail_en: 'Anything you type on a plain http page can be read in transit.', detail_hi: 'सादा http पृष्ठ पर टाइप किया कुछ भी मार्ग में पढ़ा जा सकता है।' })
  if (SHORTENERS.some((d) => host === d || host.endsWith(`.${d}`))) found.push({ code: 'link_shortener', weight: 20, title_en: 'Shortened link hides the destination', title_hi: 'छोटा लिंक गंतव्य छिपाता है', detail_en: 'You cannot see where it goes until you open it. Reach the service from the official portal instead.', detail_hi: 'खोलने तक पता नहीं चलता कि यह कहाँ जाता है। सेवा आधिकारिक पोर्टल से खोलें।' })
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) found.push({ code: 'raw_ip_host', weight: 25, title_en: 'Uses a raw IP address instead of a domain', title_hi: 'डोमेन के बजाय सीधा आईपी पता', detail_en: 'Government services are never published on a bare IP address.', detail_hi: 'सरकारी सेवाएँ कभी सीधे आईपी पते पर नहीं होतीं।' })
  const official = ALLOWLIST.some((a) => host === a.domain || host.endsWith(`.${a.domain}`))
  if (/(gov|emitra|rajasthan|sso|uidai|ayushman)/.test(host) && !official) found.push({ code: 'lookalike_words', weight: 35, title_en: 'Official-sounding name on a non-official domain', title_hi: 'आधिकारिक जैसा नाम, गैर-आधिकारिक डोमेन', detail_en: 'The domain is the only part that matters. Check it letter by letter.', detail_hi: 'केवल डोमेन मायने रखता है। उसे अक्षरशः जाँचें।' })
  if (/\.(xyz|top|club|online|site|icu|buzz|info)$/.test(host)) found.push({ code: 'cheap_tld', weight: 20, title_en: 'Cheap top-level extension', title_hi: 'सस्ता विस्तार', detail_en: 'Common in throwaway fraud domains. Not proof by itself.', detail_hi: 'अस्थायी ठगी डोमेन में आम। अकेले प्रमाण नहीं।' })
  if (host && !official) found.push({ code: 'not_official_list', weight: 0, title_en: 'Not on the official list', title_hi: 'आधिकारिक सूची में नहीं', detail_en: 'Absence from the list is not proof of fraud.', detail_hi: 'सूची में न होना धोखाधड़ी का प्रमाण नहीं।' })
  const score = Math.min(100, found.reduce((s2, i) => s2 + i.weight, 0))
  return {
    scan_type: 'url',
    verdict: verdictFor(score),
    risk_score: score,
    indicators: indicatorsFrom(found.filter((f) => f.weight > 0)),
    summary_en: found.some((f) => f.weight > 0)
      ? 'This link has patterns that appear in fraud messages. Open it only if you can explain why it needs that exact address.'
      : 'Nothing about the address is a known fraud pattern. That is not the same as being safe.',
    summary_hi: found.some((f) => f.weight > 0)
      ? 'इस लिंक में ऐसे पैटर्न हैं जो ठगी के संदेशों में आते हैं। तभी खोलें जब आप बता सकें कि यही पता क्यों आवश्यक है।'
      : 'पते में कोई ज्ञात ठगी पैटर्न नहीं। इसका अर्थ सुरक्षित होना नहीं।',
    limitations_en: LIMITATIONS_EN,
    limitations_hi: LIMITATIONS_HI,
    facts: { domain: host || '(not parseable)', page_fetched: 'no', link_opened: 'no' },
    actions_en: ['Delete the message without replying.', 'Reach the service by typing the official address yourself.', 'If you already entered a password or OTP, call 1930.'],
    actions_hi: ['उत्तर दिए बिना संदेश हटा दें।', 'सेवा का आधिकारिक पता स्वयं टाइप करके खोलें।', 'यदि पासवर्ड या ओटीपी डाल दिया है तो 1930 पर कॉल करें।'],
  }
}

// ------------------------------------------------------------------ HTTP layer

function send(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Dev-Stub': 'true',
    ...extraHeaders,
  })
  res.end(body)
}

function data(res, value, status = 200) {
  send(res, status, { data: value })
}

function fail(res, status, code, en, hi, details) {
  send(res, status, {
    error: { code, message_en: en, message_hi: hi, details, request_id: `stub_${hex(4)}` },
  })
}

const ERR = {
  unauth: (res) => fail(res, 401, 'UNAUTHENTICATED', 'Sign in to continue.', 'जारी रखने के लिए साइन इन करें।'),
  forbidden: (res) => fail(res, 403, 'FORBIDDEN', 'Your role cannot do that.', 'आपकी भूमिका यह नहीं कर सकती।'),
  csrf: (res) => fail(res, 403, 'CSRF_MISMATCH', 'The security token was missing or stale. Reload the page.', 'सुरक्षा टोकन अनुपस्थित या पुराना था। पृष्ठ पुनः लोड करें।'),
  notFound: (res, what = 'That record') => fail(res, 404, 'NOT_FOUND', `${what} was not found.`, `${what} नहीं मिला।`),
  bad: (res, en, hi, details) => fail(res, 400, 'BAD_REQUEST', en, hi, details),
}

function parseCookies(header = '') {
  const out = {}
  header.split(';').forEach((part) => {
    const i = part.indexOf('=')
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim())
  })
  return out
}

function publicUser(u) {
  const { password, ...rest } = u
  return rest
}

function sessionUser(ctx) {
  if (!ctx.session) return null
  return users.get(ctx.session.userId) ?? null
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (c) => {
      size += c.length
      if (size > 25 * 1024 * 1024) {
        reject(new Error('too large'))
        req.destroy()
        return
      }
      chunks.push(c)
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

function parseJSON(buf) {
  if (!buf || buf.length === 0) return {}
  try {
    return JSON.parse(buf.toString('utf8'))
  } catch {
    return {}
  }
}

// Minimal multipart parser: enough for a single file plus text fields.
function parseMultipart(buf, contentType) {
  const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType || '')
  if (!m) return { fields: {}, files: {} }
  const boundary = Buffer.from(`--${m[1] || m[2]}`)
  const fields = {}
  const files = {}
  let start = buf.indexOf(boundary)
  while (start !== -1) {
    const next = buf.indexOf(boundary, start + boundary.length)
    if (next === -1) break
    const part = buf.slice(start + boundary.length + 2, next - 2) // strip CRLF
    const headerEnd = part.indexOf('\r\n\r\n')
    if (headerEnd > 0) {
      const headers = part.slice(0, headerEnd).toString('latin1')
      const content = part.slice(headerEnd + 4)
      const nameMatch = /name="([^"]*)"/i.exec(headers)
      const fileMatch = /filename="([^"]*)"/i.exec(headers)
      const typeMatch = /Content-Type:\s*([^\r\n]+)/i.exec(headers)
      if (nameMatch) {
        if (fileMatch && fileMatch[1]) {
          files[nameMatch[1]] = { filename: fileMatch[1], mime: (typeMatch?.[1] || 'application/octet-stream').trim(), data: content }
        } else {
          fields[nameMatch[1]] = content.toString('utf8')
        }
      }
    }
    start = next
  }
  return { fields, files }
}

async function parseInput(req) {
  const type = (req.headers['content-type'] || '').toLowerCase()
  const buf = await readBody(req)
  if (type.startsWith('multipart/form-data')) {
    const { fields, files } = parseMultipart(buf, req.headers['content-type'])
    return { fields, files, body: fields, raw: buf }
  }
  return { fields: {}, files: {}, body: parseJSON(buf), raw: buf }
}

// -------------------------------------------------------------------- routing

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`)
  const path = url.pathname
  const method = (req.method ?? 'GET').toUpperCase()

  // The dev server proxies so this is normally same-origin; reflecting the origin
  // keeps `make e2e-stub` and a bare browser tab both working. Dev only.
  if (req.headers.origin) {
    res.setHeader('Access-Control-Allow-Origin', req.headers.origin)
    res.setHeader('Access-Control-Allow-Credentials', 'true')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-CSRF-Token, X-Request-ID')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS')
    res.setHeader('Vary', 'Origin')
  }
  if (method === 'OPTIONS') {
    res.writeHead(204)
    res.end()
    return
  }

  const cookies = parseCookies(req.headers.cookie)
  const sid = cookies.le_session
  const session = sid ? sessions.get(sid) : undefined

  const ctx = { req, res, url, path, method, session, headers: req.headers }
  ctx.user = sessionUser(ctx)

  if (path === '/' || path === '/healthz') {
    return data(res, { ok: true, service: 'legalease-devstub', content_version: CONTENT_VERSION })
  }
  if (!path.startsWith('/api/v1/')) {
    return fail(res, 404, 'NOT_FOUND', 'This stub serves /api/v1 only. Open the Vite dev server for the UI.', 'यह स्टब केवल /api/v1 देता है। UI के लिए Vite डेव सर्वर खोलें।')
  }

  if (!requireCsrf(ctx)) return ERR.csrf(res)

  let input
  try {
    input = await parseInput(req)
  } catch {
    return fail(res, 413, 'TOO_LARGE', 'The upload is too large for this stub.', 'यह अपलोड इस स्टब के लिए बहुत बड़ा है।')
  }
  ctx.input = input

  const route = `${method} ${path.slice('/api/v1'.length)}`
  try {
    const handled = await dispatch(route, ctx)
    if (!handled) {
      fail(res, 404, 'NO_ROUTE', `The stub does not implement ${route}. Add it here if the UI needs it.`, `स्टब में ${route} नहीं है।`)
    }
  } catch (e) {
    console.error('[stub]', route, e)
    fail(res, 500, 'STUB_ERROR', 'The development stub threw an error. See the terminal.', 'डेवलपमेंट स्टब में त्रुटि हुई। टर्मिनल देखें।', String(e?.message ?? e))
  }
})

async function dispatch(route, ctx) {
  const { res, user, input, method } = ctx
  const body = input.body ?? {}
  const setSession = (u) => {
    const sidNew = hex(18)
    const csrf = hex(24)
    sessions.set(sidNew, { userId: u.id, csrf, created: Date.now() })
    res.setHeader('Set-Cookie', `le_session=${sidNew}; Path=/; HttpOnly; SameSite=Lax`)
    return csrf
  }

  switch (route) {
    // ------------------------------------------------------------- meta
    case 'GET /healthz':
      return data(res, { ok: true }), true
    case 'GET /meta':
      return (
        data(res, {
          app: { name: 'LegalEase AI', version: '0.1.0-devstub', env: 'development', demo_mode: true },
          capabilities: {
            ai: { enabled: false, provider: 'none', model: '', is_local: true, remote_requires_consent: true, reason: 'No model provider is configured. The assistant answers from the reviewed knowledge base.' },
            ocr: { available: false, reason: 'Tesseract is not installed on this machine.' },
            antivirus: { available: false, reason: 'ClamAV is not installed, so uploads are stored as "not scanned".' },
            speech: { stt: 'browser', tts: 'browser', note: 'Speech recognition runs in the browser and needs network access for most engines. Typing always works.' },
          },
          content: { services: SERVICES.length, schemes: SCHEMES.length, templates: TEMPLATES.length, verified_to: VERIFIED_AT },
        }),
        true
      )
    case 'GET /states':
      return data(res, { states: [{ ...STATE, service_count: SERVICES.length }] }), true

    // ------------------------------------------------------------- auth
    case 'POST /auth/register': {
      const email = String(body.email ?? '').trim().toLowerCase()
      const password = String(body.password ?? '')
      if (!email.includes('@')) return ERR.bad(res, 'Enter a valid email address.', 'वैध ईमेल पता दर्ज करें।'), true
      if (password.length < 10) return ERR.bad(res, 'The password must be at least 10 characters.', 'पासवर्ड कम से कम 10 अक्षरों का होना चाहिए।'), true
      if ([...users.values()].some((u) => u.email === email)) return fail(res, 409, 'EMAIL_TAKEN', 'That email is already registered.', 'यह ईमेल पहले से पंजीकृत है।'), true
      const u = { id: newID('usr'), email, display_name: String(body.display_name ?? email.split('@')[0]), locale: body.locale === 'hi' ? 'hi' : 'en', role: 'citizen', password, created_at: nowIso() }
      users.set(u.id, u)
      audit('auth.register', u.id, u.id, 'ok', 'citizen')
      return data(res, { user: publicUser(u), csrf_token: setSession(u) }, 201), true
    }
    case 'POST /auth/login': {
      const email = String(body.email ?? '').trim().toLowerCase()
      const u = [...users.values()].find((x) => x.email === email)
      if (!u || u.password !== String(body.password ?? '')) {
        return fail(res, 401, 'INVALID_CREDENTIALS', 'The email or password is not correct.', 'ईमेल या पासवर्ड सही नहीं है।'), true
      }
      audit('auth.login', u.id, u.id, 'ok', u.role)
      return data(res, { user: publicUser(u), csrf_token: setSession(u) }), true
    }
    case 'POST /auth/logout': {
      if (ctx.session) sessions.delete(parseCookies(ctx.headers.cookie).le_session)
      res.setHeader('Set-Cookie', 'le_session=; Path=/; Max-Age=0')
      return data(res, { ok: true }), true
    }
    case 'GET /auth/me': {
      if (!user) return ERR.unauth(res), true
      return data(res, { user: publicUser(user), csrf_token: ctx.session.csrf }), true
    }
    case 'PATCH /auth/me': {
      if (!user) return ERR.unauth(res), true
      if (body.display_name) user.display_name = String(body.display_name).slice(0, 60)
      if (body.locale === 'en' || body.locale === 'hi') user.locale = body.locale
      return data(res, { user: publicUser(user) }), true
    }

    // ---------------------------------------------------------- catalog
    case 'GET /services': {
      const q = (ctx.url.searchParams.get('q') ?? '').trim().toLowerCase()
      const state = ctx.url.searchParams.get('state')
      const category = ctx.url.searchParams.get('category')
      const list = SERVICES.filter((s) => {
        if (state && s.state_code !== state) return false
        if (category && s.category !== category) return false
        if (!q) return true
        return [s.name_en, s.name_hi, s.department_en, s.summary_en].some((v) => v.toLowerCase().includes(q))
      }).map(({ steps, documents, common_rejections, source_url, reviewed_by, ...rest }) => rest)
      return data(res, { services: list }), true
    }
    case 'GET /vendors': {
      const kind = ctx.url.searchParams.get('kind')
      const district = ctx.url.searchParams.get('district')
      const q = (ctx.url.searchParams.get('q') ?? '').trim().toLowerCase()
      const list = VENDORS.filter((v) => {
        if (kind && v.kind !== kind) return false
        if (district && v.district !== district) return false
        if (!q) return true
        return [v.name, v.address_en, v.district].some((x) => x.toLowerCase().includes(q))
      })
      return data(res, { vendors: list, districts: [...new Set(VENDORS.map((v) => v.district))].sort() }), true
    }

    // ---------------------------------------------------------- schemes
    case 'GET /schemes': {
      const q = (ctx.url.searchParams.get('q') ?? '').trim().toLowerCase()
      const level = ctx.url.searchParams.get('level')
      const list = SCHEMES.filter((s) => {
        if (level && s.level !== level) return false
        if (!q) return true
        return [s.name_en, s.name_hi, s.category, s.description_en].some((v) => v.toLowerCase().includes(q))
      }).map(({ rules, source_url, reviewed_by, ...rest }) => rest)
      return data(res, { schemes: list }), true
    }
    case 'POST /eligibility/evaluate':
      return data(res, evaluateProfile(body)), true

    // -------------------------------------------------------- assistant
    case 'GET /assistant/quick-questions': {
      const lang = ctx.url.searchParams.get('lang')
      const en = ['A shop refuses to give a refund. What can I do?', 'How do I file an RTI application?', 'My employer has not paid my salary.', 'I got an SMS asking for my OTP.', 'What does a domicile certificate require?']
      const hi = ['दुकान रिफ़ंड देने से मना कर रही है। क्या करूँ?', 'आरटीआई आवेदन कैसे करें?', 'मेरे नियोक्ता ने वेतन नहीं दिया।', 'मुझे ओटीपी माँगने वाला एसएमएस आया।', 'मूल निवास प्रमाण पत्र के लिए क्या चाहिए?']
      return data(res, { questions: lang === 'hi' ? hi : en }), true
    }
    case 'POST /assistant/chat': {
      const message = String(body.message ?? '')
      const low = message.toLowerCase()
      const guard = GUARDRAIL_ANSWERS.find((g) => g.match.some((m) => low.includes(m)))
      if (guard) {
        return data(res, {
          reply: guard.answer_en,
          mode: 'guardrail',
          provider: 'none',
          citations: [],
          flags: ['guardrail'],
          limitations: 'This was a fixed safety answer, not a legal opinion.',
        }), true
      }
      const hit = KNOWLEDGE.find((k) => k.keywords.some((kw) => low.includes(kw)))
      const item = hit ?? KNOWLEDGE[0]
      return data(res, {
        reply: item.answer_en,
        mode: 'knowledge_base',
        provider: 'none',
        citations: [{ title: item.source_title, source_url: item.source_url, verified_at: item.verified_at, law_reference: item.law_reference }],
        flags: hit ? [] : ['general_answer'],
        limitations: 'Answered from a reviewed knowledge base, not from a model. This is general information about the law, not advice about your case.',
      }), true
    }

    // -------------------------------------------------------- documents
    case 'GET /templates': {
      const list = TEMPLATES.map((t) => ({
        slug: t.slug, kind: t.kind, title_en: t.title_en, title_hi: t.title_hi,
        description_en: t.description_en, description_hi: t.description_hi,
        legal_review_status: t.legal_review_status, reviewed_by: t.reviewed_by, verified_at: t.verified_at,
      }))
      return data(res, { templates: list }), true
    }
    case 'GET /documents': {
      if (!user) return ERR.unauth(res), true
      const list = db.documents.filter((d) => d.owner_id === user.id).map(stripDoc)
      return data(res, { documents: list }), true
    }
    case 'POST /documents': {
      if (!user) return ERR.unauth(res), true
      const tpl = TEMPLATES.find((t) => t.slug === body.template_slug)
      if (!tpl) return ERR.notFound(res, 'That template'), true
      const missing = tpl.variables.filter((v) => v.required && !String(body.fields?.[v.name] ?? '').trim())
      if (missing.length) {
        return fail(res, 400, 'REQUIRED_FIELDS', 'Some required fields are empty.', 'कुछ अनिवार्य फ़ील्ड खाली हैं।', missing.map((m) => m.name).join(', ')), true
      }
      const lang = body.language === 'hi' ? 'hi' : 'en'
      const doc = {
        id: newID('doc'),
        owner_id: user.id,
        template_slug: tpl.slug,
        title: String(body.title ?? tpl.title_en).slice(0, 120),
        language: lang,
        status: 'draft',
        version: 1,
        content_hash: hex(16),
        fields: body.fields ?? {},
        content_md: renderDocument(tpl, body.fields ?? {}, lang, 'draft'),
        disclaimer_ack: false,
        created_at: nowIso(),
        updated_at: nowIso(),
      }
      db.documents.push(doc)
      audit('document.create', doc.id, user.id, 'ok', user.role)
      return data(res, { id: doc.id, content_md: doc.content_md, content_hash: doc.content_hash }, 201), true
    }

    // ------------------------------------------------------------ vault
    case 'GET /vault/categories':
      return data(res, { categories: VAULT_CATEGORIES }), true
    case 'GET /vault/status': {
      if (!user) return ERR.unauth(res), true
      const items = db.vault.filter((v) => v.owner_id === user.id)
      return data(res, { unlocked: true, item_count: items.length }), true
    }
    case 'GET /vault/items': {
      if (!user) return ERR.unauth(res), true
      return data(res, { items: db.vault.filter((v) => v.owner_id === user.id).map(withExpiry), unlocked: true }), true
    }
    case 'GET /vault/expiring': {
      if (!user) return ERR.unauth(res), true
      const days = Number(ctx.url.searchParams.get('days') ?? 60)
      const items = db.vault
        .filter((v) => v.owner_id === user.id && v.expires_on)
        .map(withExpiry)
        .filter((v) => typeof v.days_to_expiry === 'number' && v.days_to_expiry <= days)
        .sort((a, b) => (a.days_to_expiry ?? 0) - (b.days_to_expiry ?? 0))
      return data(res, { items }), true
    }
    case 'POST /vault/unlock':
      if (!user) return ERR.unauth(res), true
      if (String(body.passphrase ?? '').length < 10) return ERR.bad(res, 'Use at least 10 characters.', 'कम से कम 10 अक्षर प्रयोग करें।'), true
      return data(res, { unlocked: true }), true
    case 'POST /vault/lock':
      if (!user) return ERR.unauth(res), true
      return data(res, { unlocked: false }), true
    case 'POST /vault/items': {
      if (!user) return ERR.unauth(res), true
      const f = input.fields
      const file = input.files.file
      if (!file) return ERR.bad(res, 'Choose a file to upload.', 'अपलोड के लिए फ़ाइल चुनें।'), true
      const banned = ['exe', 'bat', 'cmd', 'scr', 'js', 'vbs', 'msi', 'jar']
      const ext = (file.filename.split('.').pop() ?? '').toLowerCase()
      if (banned.includes(ext)) return ERR.bad(res, 'That file type is not allowed in the locker.', 'यह फ़ाइल प्रकार लॉकर में अनुमत नहीं है।', '.' + ext), true
      const id = newID('vit')
      const item = {
        id,
        owner_id: user.id,
        title: String(f.title || file.filename).slice(0, 120),
        category: f.category || 'other',
        file_name: file.filename,
        mime: file.mime,
        size_bytes: file.data.length,
        sha256: sha256(file.data),
        issued_on: f.issued_on || '',
        expires_on: f.expires_on || '',
        expiry_source: f.expires_on ? 'user provided' : 'none',
        scan_status: 'unavailable',
        created_at: nowIso(),
      }
      db.vault.push(item)
      vaultBlobs.set(id, file.data)
      audit('vault.upload', id, user.id, 'ok', user.role)
      return data(res, { item: withExpiry(item), scan: { status: 'unavailable' } }, 201), true
    }

    // --------------------------------------------------------- integrity
    case 'GET /integrity/records': {
      if (!user) return ERR.unauth(res), true
      return data(res, { records: db.integrity.filter((r) => r.owner_id === user.id) }), true
    }
    case 'POST /integrity/hash': {
      const file = input.files.file
      if (!file) return ERR.bad(res, 'Choose a file.', 'फ़ाइल चुनें।'), true
      return data(res, { sha256: sha256(file.data), size_bytes: file.data.length, file_name: file.filename }), true
    }
    case 'POST /integrity/records': {
      if (!user) return ERR.unauth(res), true
      const file = input.files.file
      if (!file) return ERR.bad(res, 'Choose a file.', 'फ़ाइल चुनें।'), true
      const rec = {
        id: newID('int'),
        owner_id: user.id,
        label: String(input.fields.label || file.filename).slice(0, 120),
        sha256: sha256(file.data),
        size_bytes: file.data.length,
        file_name: file.filename,
        created_at: nowIso(),
      }
      db.integrity.push(rec)
      audit('integrity.record', rec.id, user.id, 'ok', user.role)
      return data(res, { id: rec.id, sha256: rec.sha256 }, 201), true
    }
    case 'POST /integrity/compare': {
      if (!user) return ERR.unauth(res), true
      const rec = db.integrity.find((r) => r.id === input.fields.record_id)
      const file = input.files.file
      if (!rec) return ERR.notFound(res, 'That fingerprint record'), true
      if (!file) return ERR.bad(res, 'Choose the file to compare.', 'तुलना के लिए फ़ाइल चुनें।'), true
      const actual = sha256(file.data)
      const match = actual === rec.sha256
      return data(res, {
        match,
        record_label: rec.label,
        expected_sha256: rec.sha256,
        actual_sha256: actual,
        expected_size: rec.size_bytes,
        actual_size: file.data.length,
        message_en: match
          ? 'Identical: this file is byte-for-byte the same as the one you recorded.'
          : rec.size_bytes === file.data.length
            ? 'Different: same size but different content, so something was changed without changing the size.'
            : 'Different: the file has changed since you recorded it.',
        message_hi: match
          ? 'समान: यह फ़ाइल दर्ज की गई फ़ाइल से हूबहू एक जैसी है।'
          : 'भिन्न: फ़ाइल दर्ज करने के बाद बदल गई है।',
      }), true
    }

    // ------------------------------------------------------------- cyber
    case 'GET /cyber/scans': {
      if (!user) return ERR.unauth(res), true
      return data(res, { scans: db.scans.filter((s) => s.owner_id === user.id).slice(-20).reverse() }), true
    }
    case 'GET /cyber/allowlist':
      return data(res, { domains: ALLOWLIST }), true
    case 'POST /cyber/scan/website': {
      const url = String(body.url ?? '')
      if (!url.trim()) return ERR.bad(res, 'Enter a web address.', 'वेब पता दर्ज करें।'), true
      return data(res, recordScan(user, 'website', url.slice(0, 200), websiteScan(url))), true
    }
    case 'POST /cyber/scan/file': {
      const file = input.files.file
      if (!file) return ERR.bad(res, 'Choose a file.', 'फ़ाइल चुनें।'), true
      return data(res, recordScan(user, 'file', file.filename, fileScan(file.filename, file.data.length))), true
    }
    case 'POST /cyber/scan/image': {
      const file = input.files.file
      if (!file) return ERR.bad(res, 'Choose an image.', 'छवि चुनें।'), true
      return data(res, recordScan(user, 'image', file.filename, imageScan(file.filename, file.data.length))), true
    }
    case 'POST /cyber/scan/url': {
      const url = String(body.url ?? '')
      if (!url.trim()) return ERR.bad(res, 'Paste the link you want to check.', 'जाँचने के लिए लिंक चिपकाएँ।'), true
      return data(res, recordScan(user, 'url', url.slice(0, 200), urlScan(url))), true
    }
    case 'POST /cyber/scan/message': {
      const text = String(body.text ?? '')
      if (!text.trim()) return ERR.bad(res, 'Paste the message you received.', 'प्राप्त संदेश चिपकाएँ।'), true
      const result = messageScan(text)
      // Only a masked preview is stored, same rule as the Go handler.
      const preview = text.replace(/\b\d{4}\s?\d{4}\s?\d{4}\b/g, 'XXXX XXXX XXXX').replace(/\b[6-9]\d{9}\b/g, 'XXXXXXXXXX').slice(0, 200)
      return data(res, recordScan(user, 'message', preview, result)), true
    }
    case 'POST /cyber/scan/qr': {
      const payload = String(body.payload ?? '')
      if (!payload.trim()) return ERR.bad(res, 'Paste the QR payload or link.', 'क्यूआर पेलोड या लिंक चिपकाएँ।'), true
      return data(res, recordScan(user, 'qr', payload.slice(0, 200), qrScan(payload))), true
    }

    // ------------------------------------------------------------ trace
    case 'GET /trace/sources':
      return data(res, { sources: TRACE_SOURCES }), true
    case 'GET /trace/watches': {
      if (!user) return ERR.unauth(res), true
      return data(res, { watches: db.watches.filter((w) => w.owner_id === user.id) }), true
    }
    case 'POST /trace/watches': {
      if (!user) return ERR.unauth(res), true
      const item = db.vault.find((v) => v.id === body.vault_item_id && v.owner_id === user.id)
      if (!item) return ERR.notFound(res, 'That locker item'), true
      if (db.watches.some((w) => w.owner_id === user.id && w.vault_item_id === item.id)) {
        return fail(res, 409, 'ALREADY_WATCHED', 'That document is already being watched.', 'उस दस्तावेज़ पर पहले से निगरानी है।'), true
      }
      const w = {
        id: newID('wch'), owner_id: user.id, vault_item_id: item.id, label: item.title,
        sha256: item.sha256, phash: '0000000000000000', sensitivity: body.sensitivity || 'medium',
        status: 'active', created_at: nowIso(), last_check_at: '', sightings: 0,
      }
      db.watches.push(w)
      audit('trace.watch', w.id, user.id, 'ok', user.role)
      return data(res, { id: w.id }, 201), true
    }

    // ----------------------------------------------------- applications
    case 'GET /applications': {
      if (!user) return ERR.unauth(res), true
      return data(res, { applications: db.applications.filter((a) => a.owner_id === user.id) }), true
    }
    case 'POST /applications': {
      if (!user) return ERR.unauth(res), true
      const name = String(body.service_name ?? '').trim()
      if (!name) return ERR.bad(res, 'Enter the service name.', 'सेवा का नाम दर्ज करें।'), true
      const app = {
        id: newID('app'),
        owner_id: user.id,
        service_slug: String(body.service_slug ?? ''),
        service_name: name.slice(0, 120),
        state_code: String(body.state_code ?? 'RJ'),
        reference_no: String(body.reference_no ?? '').slice(0, 60),
        channel: String(body.channel ?? 'e-Mitra kiosk'),
        status: 'submitted',
        status_source: 'user reported',
        submitted_on: body.submitted_on || today(),
        expected_by: body.expected_by || isoDaysAhead(15),
        notes: String(body.notes ?? '').slice(0, 500),
        created_at: nowIso(),
        updated_at: nowIso(),
      }
      db.applications.push(app)
      audit('application.create', app.id, user.id, 'ok', user.role)
      return data(res, { id: app.id }, 201), true
    }
    case 'GET /reminders': {
      if (!user) return ERR.unauth(res), true
      return data(res, { reminders: db.reminders.filter((r) => r.owner_id === user.id) }), true
    }
    case 'POST /reminders': {
      if (!user) return ERR.unauth(res), true
      const title = String(body.title ?? '').trim()
      if (!title) return ERR.bad(res, 'Enter a reminder title.', 'अनुस्मारक शीर्षक दर्ज करें।'), true
      const r = {
        id: newID('rem'), owner_id: user.id, title: title.slice(0, 120), kind: String(body.kind ?? 'general'),
        due_on: body.due_on || isoDaysAhead(7), ref_type: String(body.ref_type ?? ''), ref_id: String(body.ref_id ?? ''),
        status: 'pending', created_at: nowIso(),
      }
      db.reminders.push(r)
      return data(res, { id: r.id }, 201), true
    }

    // -------------------------------------------------------- provider
    case 'GET /provider/overview': {
      if (!user) return ERR.unauth(res), true
      if (user.role !== 'notary' && user.role !== 'vendor') return ERR.forbidden(res), true
      const listing = db.providerListings.get(user.id) ?? null
      return data(res, {
        listing,
        note_en: 'Change your own listing here. Any edit clears the "officially verified" flag until a reviewer confirms it again.',
        note_hi: 'अपनी प्रविष्टि यहाँ बदलें। कोई भी बदलाव समीक्षक की पुष्टि तक "आधिकारिक रूप से सत्यापित" चिह्न हटा देता है।',
      }), true
    }

    // ------------------------------------------------------------ admin
    case 'GET /admin/overview': {
      if (!user) return ERR.unauth(res), true
      if (user.role !== 'admin') return ERR.forbidden(res), true
      return data(res, {
        counts: {
          users: users.size,
          documents: db.documents.length,
          vault_items: db.vault.length,
          applications: db.applications.length,
          scans: db.scans.length,
          integrity_records: db.integrity.length,
          watches: db.watches.length,
          audit_entries: db.audit.length,
          services: SERVICES.length,
          schemes: SCHEMES.length,
          templates: TEMPLATES.length,
          vendors: VENDORS.length,
        },
        audit: { chain_ok: true, broken_at_seq: 0, entries: db.audit.length },
        capabilities: {
          antivirus: { available: false, reason: 'ClamAV is not installed. Uploads are stored as "not scanned", never as "clean".' },
          ocr: { available: false, reason: 'Tesseract is not installed. Images are stored, text inside them is not read.' },
          ai: { provider: db.aiSettings.provider, model: db.aiSettings.model, enabled: db.aiSettings.enabled, has_key: db.aiSettings.has_key, allow_remote: db.aiSettings.allow_remote, is_local: true },
        },
        content: { verified_to: VERIFIED_AT },
      }), true
    }
    case 'GET /admin/users': {
      if (!user) return ERR.unauth(res), true
      if (user.role !== 'admin') return ERR.forbidden(res), true
      return data(res, { users: [...users.values()].map(publicUser) }), true
    }
    case 'GET /admin/audit': {
      if (!user) return ERR.unauth(res), true
      if (user.role !== 'admin') return ERR.forbidden(res), true
      return data(res, { entries: [...db.audit].reverse(), chain_ok: true, total: db.audit.length }), true
    }
    case 'GET /admin/ai-settings': {
      if (!user) return ERR.unauth(res), true
      if (user.role !== 'admin') return ERR.forbidden(res), true
      return data(res, {
        settings: db.aiSettings,
        providers: [
          { code: 'none', name_en: 'No model (knowledge base only)', name_hi: 'कोई मॉडल नहीं (केवल ज्ञान-कोश)', local: true, needs_key: false },
          { code: 'ollama', name_en: 'Ollama (local)', name_hi: 'ओलामा (स्थानीय)', local: true, needs_key: false },
          { code: 'gemini', name_en: 'Google Gemini (remote)', name_hi: 'गूगल जेमिनी (रिमोट)', local: false, needs_key: true },
          { code: 'openai_compatible', name_en: 'OpenAI-compatible endpoint', name_hi: 'ओपनएआई-संगत एंडपॉइंट', local: false, needs_key: true },
        ],
        note_en: 'The API key is read from the environment and is never sent to the browser. This screen only shows whether one is configured.',
        note_hi: 'एपीआई कुंजी पर्यावरण से पढ़ी जाती है और कभी ब्राउज़र को नहीं भेजी जाती। यह स्क्रीन केवल बताती है कि कुंजी सेट है या नहीं।',
      }), true
    }
    case 'PUT /admin/ai-settings': {
      if (!user) return ERR.unauth(res), true
      if (user.role !== 'admin') return ERR.forbidden(res), true
      const provider = ['none', 'ollama', 'gemini', 'openai_compatible'].includes(body.provider) ? body.provider : 'none'
      db.aiSettings = {
        ...db.aiSettings,
        provider,
        model: String(body.model ?? '').slice(0, 80),
        base_url: String(body.base_url ?? '').slice(0, 200),
        allow_remote: Boolean(body.allow_remote) && provider !== 'none',
        enabled: provider !== 'none',
        is_local: provider === 'ollama' || provider === 'none',
        has_key: provider === 'openai_compatible' || provider === 'gemini' ? db.aiSettings.has_key : false,
      }
      db.ai = { provider, model: db.aiSettings.model, enabled: db.aiSettings.enabled }
      audit('admin.ai_settings', 'ai', user.id, 'ok', 'admin')
      return data(res, { enabled: db.aiSettings.enabled, provider }), true
    }
    case 'POST /admin/vendors/link': {
      if (!user) return ERR.unauth(res), true
      if (user.role !== 'admin') return ERR.forbidden(res), true
      const target = users.get(String(body.user_id ?? ''))
      const vendor = VENDORS.find((v) => v.id === String(body.vendor_id ?? ''))
      if (!target || !vendor) return ERR.bad(res, 'Choose an account and a directory listing.', 'खाता और निर्देशिका प्रविष्टि चुनें।'), true
      if (target.role !== 'notary' && target.role !== 'vendor') {
        return fail(res, 400, 'ROLE_NOT_PROVIDER', "Change the account's role to notary or vendor first.", 'पहले खाते की भूमिका नोटरी या विक्रेता करें।'), true
      }
      if (vendor.owner_user_id && vendor.owner_user_id !== target.id) {
        return fail(res, 409, 'VENDOR_CLAIMED', 'That listing is already linked to another account.', 'यह प्रविष्टि पहले से किसी अन्य खाते से जुड़ी है।'), true
      }
      const already = vendor.owner_user_id === target.id
      vendor.owner_user_id = target.id
      // Linking is not verifying: the flag is forced off, just like the Go handler.
      db.providerListings.set(target.id, {
        ...vendor,
        officially_verified: false,
        verification_note_en: 'Linked by an administrator. Not officially verified — a reviewer must confirm the details.',
        verification_note_hi: 'व्यवस्थापक द्वारा जोड़ा गया। आधिकारिक रूप से सत्यापित नहीं — समीक्षक को विवरण की पुष्टि करनी होगी।',
      })
      audit('admin.link_vendor', vendor.id, user.id, 'ok', 'admin')
      return data(res, { ok: true, already, officially_verified: false }), true
    }
    case 'GET /admin/health': {
      if (!user) return ERR.unauth(res), true
      if (user.role !== 'admin') return ERR.forbidden(res), true
      return data(res, {
        app: { version: '0.1.0-devstub', env: 'development', data_dir: '~/.legalease (stub: in memory)' },
        db: { path: '(in memory — no SQLite in the stub)', size_mb: 3.42 },
        vault: { dir: '~/.legalease/vault (stub: in memory)', size_mb: 0.04 },
        clamav: { available: false, reason: 'not installed' },
        ocr: { available: false, languages: [], reason: 'not installed' },
        ai: { enabled: db.aiSettings.enabled, provider: db.aiSettings.provider, model: db.aiSettings.model },
        audit: { chain_ok: true, broken_at_seq: 0, entries: db.audit.length },
        privacy: { data_leaves_computer: false, remote_provider: false, telemetry: false },
      }), true
    }

    // ---------------------------------------------------- catch some detail routes
    default:
      break
  }

  // Routes with parameters are matched by pattern, below the exact-match table so
  // that the common cases stay readable.
  const p = ctx.path.slice('/api/v1'.length)
  const seg = p.split('/').filter(Boolean)

  // /services/:slug            /schemes/:slug        /templates/:slug
  if (method === 'GET' && seg.length === 2 && seg[0] === 'services') {
    const s = SERVICES.find((x) => x.slug === seg[1])
    if (!s) return ERR.notFound(res, 'That service'), true
    return data(res, { service: s }), true
  }
  if (method === 'GET' && seg.length === 2 && seg[0] === 'schemes') {
    const s = SCHEMES.find((x) => x.slug === seg[1])
    if (!s) return ERR.notFound(res, 'That scheme'), true
    return data(res, { scheme: s }), true
  }
  if (method === 'GET' && seg.length === 2 && seg[0] === 'templates') {
    const t = TEMPLATES.find((x) => x.slug === seg[1])
    if (!t) return ERR.notFound(res, 'That template'), true
    return data(res, { template: t }), true
  }

  // /documents/:id ...
  if (seg[0] === 'documents' && seg.length >= 2) {
    const doc = db.documents.find((d) => d.id === seg[1])
    if (!doc) return ERR.notFound(res, 'That document'), true
    if (doc.owner_id !== user?.id) return ERR.notFound(res, 'That document'), true

    if (method === 'GET' && seg.length === 2) return data(res, { document: doc }), true

    if (method === 'PATCH' && seg.length === 2) {
      const tpl = TEMPLATES.find((t) => t.slug === doc.template_slug)
      if (doc.status !== 'draft') return fail(res, 409, 'NOT_DRAFT', 'A finalized draft cannot be edited. Create a new one.', 'अंतिम मसौदे में बदलाव नहीं हो सकता। नया बनाएँ।'), true
      const fields = { ...doc.fields, ...(body.fields ?? {}) }
      const lang = body.language === 'hi' ? 'hi' : body.language === 'en' ? 'en' : doc.language
      const missing = tpl.variables.filter((v) => v.required && !String(fields[v.name] ?? '').trim())
      if (missing.length) return fail(res, 400, 'REQUIRED_FIELDS', 'Some required fields are empty.', 'कुछ अनिवार्य फ़ील्ड खाली हैं।', missing.map((m) => m.name).join(', ')), true
      doc.fields = fields
      doc.language = lang
      doc.title = body.title ? String(body.title).slice(0, 120) : doc.title
      doc.content_md = renderDocument(tpl, fields, lang, doc.status)
      doc.version += 1
      doc.content_hash = sha256(doc.content_md)
      doc.updated_at = nowIso()
      return data(res, { id: doc.id, content_md: doc.content_md, version: doc.version }), true
    }

    if (method === 'DELETE' && seg.length === 2) {
      db.documents = db.documents.filter((d) => d.id !== doc.id)
      return data(res, { ok: true }), true
    }

    if (method === 'POST' && seg[2] === 'finalize') {
      if (!body.acknowledged) {
        return fail(res, 400, 'ACK_REQUIRED', 'Tick the acknowledgement first: a draft is not a legal document.', 'पहले पुष्टि पर टिक करें: मसौदा कानूनी दस्तावेज़ नहीं है।'), true
      }
      const tpl = TEMPLATES.find((t) => t.slug === doc.template_slug)
      doc.status = 'finalized'
      doc.disclaimer_ack = true
      doc.version += 1
      doc.content_md = renderDocument(tpl, doc.fields, doc.language, 'finalized')
      doc.content_hash = sha256(doc.content_md)
      doc.updated_at = nowIso()
      audit('document.finalize', doc.id, user.id, 'ok', user.role)
      return data(res, { status: doc.status }), true
    }

    if (method === 'GET' && seg[2] === 'export') {
      const format = ctx.url.searchParams.get('format') === 'html' ? 'html' : 'txt'
      const text = doc.content_md
      if (format === 'html') {
        const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(doc.title)}</title>
<style>body{font-family:Georgia,serif;max-width:42rem;margin:3rem auto;padding:0 1.5rem;line-height:1.7;color:#1e293b}
.draft{border:2px dashed #b45309;background:#fffbeb;color:#92400e;padding:.75rem 1rem;font-family:system-ui,sans-serif;font-size:.8rem;letter-spacing:.08em}
pre{white-space:pre-wrap;font-family:inherit}</style></head>
<body><p class="draft">*** DRAFT — NOT LEGALLY VALID ***</p><h1>${esc(doc.title)}</h1><pre>${esc(text.replace(/^\*\*\* DRAFT[^\n]*\n?/m, ''))}</pre></body></html>`
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Disposition': `attachment; filename="${doc.id}.html"` })
        res.end(html)
        return true
      }
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Disposition': `attachment; filename="${doc.id}.txt"` })
      res.end(text)
      return true
    }
  }

  // /vault/items/:id ...
  if (seg[0] === 'vault' && seg[1] === 'items' && seg.length >= 3) {
    const item = db.vault.find((v) => v.id === seg[2])
    if (!item || item.owner_id !== user?.id) return ERR.notFound(res, 'That locker item'), true
    if (method === 'DELETE' && seg.length === 3) {
      db.vault = db.vault.filter((v) => v.id !== item.id)
      vaultBlobs.delete(item.id)
      db.watches = db.watches.filter((w) => w.vault_item_id !== item.id)
      audit('vault.delete', item.id, user.id, 'ok', user.role)
      return data(res, { ok: true }), true
    }
    if (method === 'GET' && seg[3] === 'download') {
      const buf = vaultBlobs.get(item.id) ?? Buffer.from('missing')
      res.writeHead(200, { 'Content-Type': item.mime || 'application/octet-stream', 'Content-Disposition': `attachment; filename="${item.file_name}"` })
      res.end(buf)
      return true
    }
  }

  // /applications/:id  /reminders/:id  /trace/watches/:id
  if (seg[0] === 'applications' && seg.length === 2) {
    const app = db.applications.find((a) => a.id === seg[1] && a.owner_id === user?.id)
    if (!app) return ERR.notFound(res, 'That application'), true
    if (method === 'PATCH') {
      const allowed = ['submitted', 'under_verification', 'documents_required', 'approved', 'rejected', 'ready', 'collected']
      if (body.status && !allowed.includes(body.status)) return ERR.bad(res, 'That status is not recognised.', 'यह स्थिति मान्य नहीं है।'), true
      if (body.status) app.status = body.status
      if (typeof body.notes === 'string') app.notes = body.notes.slice(0, 500)
      if (body.reference_no) app.reference_no = String(body.reference_no).slice(0, 60)
      app.status_source = 'user reported'
      app.updated_at = nowIso()
      return data(res, app), true
    }
    if (method === 'DELETE') {
      db.applications = db.applications.filter((a) => a.id !== app.id)
      return data(res, { ok: true }), true
    }
  }
  if (seg[0] === 'reminders' && seg.length === 2) {
    const r = db.reminders.find((x) => x.id === seg[1] && x.owner_id === user?.id)
    if (!r) return ERR.notFound(res, 'That reminder'), true
    if (method === 'PATCH') {
      if (body.status && ['pending', 'snoozed', 'dismissed'].includes(body.status)) r.status = body.status
      if (body.due_on) r.due_on = String(body.due_on)
      return data(res, r), true
    }
    if (method === 'DELETE') {
      db.reminders = db.reminders.filter((x) => x.id !== r.id)
      return data(res, { ok: true }), true
    }
  }
  if (seg[0] === 'trace' && seg[1] === 'watches' && seg.length >= 3) {
    const w = db.watches.find((x) => x.id === seg[2] && x.owner_id === user?.id)
    if (!w) return ERR.notFound(res, 'That watch'), true
    if (method === 'DELETE' && seg.length === 3) {
      db.watches = db.watches.filter((x) => x.id !== w.id)
      return data(res, { ok: true }), true
    }
    if (method === 'POST' && seg[3] === 'check') {
      const foundURL = String(body.found_url ?? '').trim()
      const checks = [
        {
          id: newID('chk'), source: 'own_fingerprint', found: false,
          message_en: 'No match against the recorded fingerprint. An identical copy would be caught here; a re-typed or re-photographed copy would not.',
          message_hi: 'दर्ज फिंगरप्रिंट से मेल नहीं। हूबहू प्रतिलिपि यहाँ पकड़ी जाती; फिर से टाइप या फ़ोटो की गई प्रति नहीं।',
          checked_at: nowIso(),
        },
        foundURL
          ? { id: newID('chk'), source: 'reported_links', found: true, message_en: 'Recorded the link you reported, with a timestamp. This is your evidence, not a verified finding.', message_hi: 'आपका बताया लिंक समय-चिह्न के साथ दर्ज हुआ। यह आपका साक्ष्य है, सत्यापित निष्कर्ष नहीं।', checked_at: nowIso() }
          : { id: newID('chk'), source: 'reported_links', found: false, message_en: 'You did not report a link this time, so nothing was recorded.', message_hi: 'इस बार आपने कोई लिंक नहीं बताया, इसलिए कुछ दर्ज नहीं हुआ।', checked_at: nowIso() },
        { id: newID('chk'), source: 'public_web', found: false, message_en: 'Public web search is not enabled: this installation has no crawler. Nothing was searched.', message_hi: 'सार्वजनिक वेब खोज चालू नहीं: इस इंस्टॉलेशन में क्रॉलर नहीं है। कुछ खोजा नहीं गया।', checked_at: nowIso() },
      ]
      w.last_check_at = nowIso()
      if (foundURL) w.sightings += 1
      db.traceChecks.push(...checks.map((c) => ({ ...c, watch_id: w.id })))
      audit('trace.check', w.id, user.id, 'ok', user.role)
      return data(res, { checks }), true
    }
  }
  if (seg[0] === 'trace' && seg[1] === 'matches' && seg.length === 4) {
    if (method === 'POST' && seg[3] === 'report') {
      const report = {
        id: newID('rep'),
        body_md: `# Misuse report (draft)\n\n**Document:** ${body.found_url ? 'reported link' : 'unspecified'}\n\n1. This draft records that a copy of a document was seen at: ${body.found_url || '(no link given)'}.\n2. Attach the screenshots you took and the timestamp above.\n3. File it with the platform, your bank, or the cyber crime portal — this tool cannot file for you.`,
        status: 'drafted',
        next_steps_en: ['Take a screenshot that includes the address bar and the date.', 'Report the page to the platform hosting it.', 'File at cybercrime.gov.in or call 1930 if money is involved.', 'Tell the issuing authority when the document is an official certificate.'],
        next_steps_hi: ['पता पट्टी और तारीख सहित स्क्रीनशॉट लें।', 'पृष्ठ की शिकायत होस्टिंग प्लेटफ़ॉर्म को करें।', 'पैसा जुड़ा हो तो cybercrime.gov.in पर या 1930 पर शिकायत करें।', 'दस्तावेज़ सरकारी प्रमाण हो तो जारीकर्ता को सूचित करें।'],
      }
      db.misuseReports.push(report)
      return data(res, report, 201), true
    }
  }
  if (seg[0] === 'provider' && seg[1] === 'listing' && method === 'PUT') {
    if (!user) return ERR.unauth(res), true
    if (user.role !== 'notary' && user.role !== 'vendor') return ERR.forbidden(res), true
    const existing = db.providerListings.get(user.id) ?? null
    if (!existing) return ERR.notFound(res, 'A listing for your account'), true
    const updated = {
      ...existing,
      address_en: String(body.address_en ?? existing.address_en).slice(0, 200),
      address_hi: String(body.address_hi ?? existing.address_hi).slice(0, 200),
      phone: String(body.phone ?? existing.phone).slice(0, 20),
      hours: String(body.hours ?? existing.hours).slice(0, 80),
      licence_no: String(body.licence_no ?? existing.licence_no).slice(0, 40),
      // The rule that matters: a self-service edit can never keep the verified flag.
      officially_verified: false,
      verification_note_en: 'Edited by the provider. Not officially verified until a reviewer confirms the details.',
      verification_note_hi: 'प्रदाता द्वारा संपादित। समीक्षक द्वारा पुष्टि तक आधिकारिक रूप से सत्यापित नहीं।',
    }
    db.providerListings.set(user.id, updated)
    audit('provider.listing_update', updated.id, user.id, 'ok', user.role)
    return data(res, { ok: true }), true
  }
  if (seg[0] === 'admin' && seg[1] === 'users' && seg.length === 4 && seg[3] === 'role' && method === 'PATCH') {
    if (!user || user.role !== 'admin') return ERR.forbidden(res), true
    const target = users.get(seg[2])
    if (!target) return ERR.notFound(res, 'That user'), true
    const roles = ['citizen', 'admin', 'notary', 'vendor']
    if (!roles.includes(body.role)) return ERR.bad(res, 'That role does not exist.', 'यह भूमिका नहीं है।'), true
    const adminCount = [...users.values()].filter((u) => u.role === 'admin').length
    if (target.role === 'admin' && body.role !== 'admin' && adminCount <= 1) {
      return fail(res, 409, 'LAST_ADMIN', 'There must be at least one admin account.', 'कम से कम एक व्यवस्थापक खाता होना चाहिए।'), true
    }
    target.role = body.role
    audit('admin.user_role', target.id, user.id, 'ok', 'admin')
    return data(res, publicUser(target)), true
  }

  return false
}

function stripDoc(d) {
  const { owner_id, fields, content_md, ...rest } = d
  return rest
}

function withExpiry(v) {
  const { owner_id, ...rest } = v
  if (!rest.expires_on) return { ...rest }
  return { ...rest, days_to_expiry: daysBetween(today(), rest.expires_on) }
}

function recordScan(user, type, preview, result) {
  if (user) {
    db.scans.push({
      id: newID('scn'),
      owner_id: user.id,
      scan_type: type,
      // Stored previews are masked, same as the Go redaction pass.
      input_preview: preview.replace(/\b\d{4}\s?\d{4}\s?\d{4}\b/g, 'XXXX XXXX ' + preview.slice(-4)),
      verdict: result.verdict,
      risk_score: result.risk_score,
      created_at: nowIso(),
    })
  }
  return { scan_id: newID('scn'), result }
}

// Give the notary and vendor demo accounts a listing to edit, both unverified.
for (const [id, u] of users) {
  if (u.role === 'notary' || u.role === 'vendor') {
    const base = VENDORS[u.role === 'notary' ? 0 : 2]
    db.providerListings.set(id, { ...base, id: newID('vnd'), name: `${u.display_name} — sample listing`, verification_note_en: 'Claimed by this account. Not officially verified.', verification_note_hi: 'इस खाते द्वारा दावा किया गया। आधिकारिक रूप से सत्यापित नहीं।' })
  }
}

server.listen(PORT, '0.0.0.0', () => {
  const ms = Date.now() - beganAt
  console.log('')
  console.log('  LegalEase dev stub (NOT the real backend — no database, no crypto)')
  console.log(`  listening on http://0.0.0.0:${PORT}  in ${ms} ms`)
  console.log('')
  console.log(`  content: ${SERVICES.length} services, ${SCHEMES.length} schemes, ${TEMPLATES.length} templates, ${VENDORS.length} vendors`)
  console.log('  accounts (dev only):')
  console.log('    admin@legalease.local   demo-admin-1234     full admin tabs')
  console.log('    citizen@legalease.local demo-citizen-1234   documents, locker, tracker')
  console.log('    notary@legalease.local  demo-notary-1234    provider panel')
  console.log('    vendor@legalease.local  demo-vendor-1234    provider panel (Hindi)')
  console.log('')
  console.log('  Point the UI at it:  cd web && VITE_API_TARGET=http://127.0.0.1:' + PORT + ' npm run dev')
  console.log('  Everything is in memory: restart clears uploads, documents and scans.')
  console.log('')
})
