package cyber

import (
	"regexp"
	"strings"
)

// MessageRule is one weighted pattern in the scam rule pack. The pack lives in
// code for v0.1 (easy to read and review); it can move to the database when a
// content reviewer needs to tune it without a developer.
type MessageRule struct {
	Code    string
	Weight  int
	RE      *regexp.Regexp
	TitleEN string
	TitleHI string
	DetailEN string
	DetailHI string
}

var messageRules = []MessageRule{
	{Code: "urgency", Weight: 15,
		RE:      regexp.MustCompile(`(?i)(urgent|immediately|within 24 ?hours|last date|aaj hi|turant|तुरंत|आज ही|अंतिम तिथि|जल्दी करें)`),
		TitleEN: "Artificial urgency", TitleHI: "कृत्रिम जल्दबाज़ी",
		DetailEN: "Pressure to act immediately is the most common scam technique. Real departments give written deadlines.",
		DetailHI: "तुरंत कार्य करने का दबाव ठगी का सबसे आम तरीका है। असली विभाग लिखित समय-सीमा देते हैं।"},
	{Code: "otp_request", Weight: 40,
		RE:      regexp.MustCompile(`(?i)(share (the )?otp|send otp|otp (bhej|batao|share)|ओटीपी (भेज|बता)|otp.{0,15}(share|send))`),
		TitleEN: "Asks for an OTP", TitleHI: "OTP माँग रहा है",
		DetailEN: "No bank, department or officer ever asks for an OTP. Anyone who does is stealing access to your account.",
		DetailHI: "कोई बैंक, विभाग या अधिकारी कभी OTP नहीं माँगता। जो माँगे वह आपके खाते में प्रवेश चुरा रहा है।"},
	{Code: "credential_request", Weight: 35,
		RE:      regexp.MustCompile(`(?i)(pin|cvv|password|net ?banking|एटीएम पिन|पासवर्ड|गोपनीय)`),
		TitleEN: "Asks for a PIN, password or CVV", TitleHI: "PIN, पासवर्ड या CVV माँग रहा है",
		DetailEN: "These are never requested over SMS, WhatsApp or a phone call.",
		DetailHI: "ये कभी SMS, WhatsApp या फ़ोन कॉल पर नहीं माँगे जाते।"},
	{Code: "money_transfer", Weight: 25,
		RE:      regexp.MustCompile(`(?i)(scan (this )?qr|collect request|accept (the )?request|upi id|gpay|phonepe|paytm|स्कैन करें|भुगतान करें|पैसे भेजें)`),
		TitleEN: "Pushes you to pay or approve", TitleHI: "भुगतान या स्वीकृति के लिए दबाव",
		DetailEN: "Government benefits are never released by making a payment or approving a collect request.",
		DetailHI: "सरकारी लाभ कभी भुगतान करने या collect अनुरोध स्वीकार करने से नहीं मिलते।"},
	{Code: "prize_bait", Weight: 25,
		RE:      regexp.MustCompile(`(?i)(you (have )?won|lottery|lucky draw|cashback|reward points|free (gift|iphone)|इनाम|लॉटरी|मुफ़्त)`),
		TitleEN: "Unexpected prize or reward", TitleHI: "अचानक इनाम या पुरस्कार",
		DetailEN: "You cannot win a lottery you never entered. Prizes that require a fee are always fraud.",
		DetailHI: "जिस लॉटरी में भाग नहीं लिया, उसमें जीत नहीं सकते। शुल्क माँगने वाला इनाम हमेशा ठगी है।"},
	{Code: "short_link", Weight: 18,
		RE:      regexp.MustCompile(`(?i)(bit\.ly|tinyurl|rebrand\.ly|t\.co/|cutt\.ly|shorturl|rb\.gy|is\.gd)`),
		TitleEN: "Hidden destination link", TitleHI: "छिपा हुआ लिंक",
		DetailEN: "The link hides where it goes. Ask for the plain website address instead.",
		DetailHI: "लिंक छिपाता है कि वह कहाँ जाता है। सीधा वेबसाइट पता माँगें।"},
	{Code: "impersonation", Weight: 20,
		RE:      regexp.MustCompile(`(?i)(pm kisan|pm-kisan|ayushman|jan aadhaar|janaadhaar|e-?mitra|income tax|uidai|epfo|govt of india|भारत सरकार|जन आधार)`),
		TitleEN: "Uses a real scheme or department name", TitleHI: "असली योजना या विभाग का नाम",
		DetailEN: "Real names are copied to look official. The name proves nothing — check the website domain instead.",
		DetailHI: "असली नाम नकल करके आधिकारिक दिखाया जाता है। नाम कुछ साबित नहीं करता — वेबसाइट का डोमेन जाँचें।"},
	{Code: "grammar", Weight: 8,
		RE:      regexp.MustCompile(`(?i)(dear (customer|user|beneficiary)|kindly do the needful|clickhear|clik here|immediatly|verfy)`),
		TitleEN: "Generic greeting or spelling errors", TitleHI: "सामान्य संबोधन या वर्तनी की गलतियाँ",
		DetailEN: "Official notices usually carry your name, reference number and a written office address.",
		DetailHI: "आधिकारिक सूचना में आमतौर पर आपका नाम, संदर्भ संख्या और कार्यालय का पता होता है।"},
	{Code: "account_threat", Weight: 22,
		RE:      regexp.MustCompile(`(?i)(account (will be )?(blocked|frozen|suspended|deactivated)|kyc (expired|update)|आपका खाता (बंद|ब्लॉक)|केवाईसी)`),
		TitleEN: "Threatens that your account will be blocked", TitleHI: "खाता बंद होने की धमकी",
		DetailEN: "Banks and departments communicate through your registered address or their own portal, not a threatening SMS link.",
		DetailHI: "बैंक और विभाग पंजीकृत पते या अपने पोर्टल से सूचित करते हैं, धमकी भरे SMS लिंक से नहीं।"},
}

var urlInText = regexp.MustCompile(`(?i)\b((?:https?://|www\.)[^\s<>"]+)`)

// AnalyzeMessage returns indicators for pasted SMS / WhatsApp / email text.
func AnalyzeMessage(text string) Result {
	res := Result{
		ScanType: "message",
		Facts:    map[string]string{},
		LimitationsEN: "This looks for known scam patterns in the text. A message that passes can still be a scam, " +
			"and a genuine official message can look unusual. When in doubt, call the department's published number.",
		LimitationsHI: "यह पाठ में ज्ञात ठगी पैटर्न खोजता है। पास हुआ संदेश भी ठगी हो सकता है, " +
			"और असली अधिकारिक संदेश असामान्य लग सकता है। संदेह हो तो विभाग के प्रकाशित नंबर पर कॉल करें।",
	}

	trimmed := strings.TrimSpace(text)
	if len(trimmed) < 8 {
		res.Verdict = "unknown"
		res.SummaryEN = "Paste the full message so we have enough text to look at."
		res.SummaryHI = "पूरा संदेश पेस्ट करें ताकि हम पर्याप्त पाठ देख सकें।"
		return res
	}

	for _, rule := range messageRules {
		if m := rule.RE.FindString(trimmed); m != "" {
			res.Indicators = append(res.Indicators, Indicator{
				Code: rule.Code, Weight: rule.Weight,
				TitleEN: rule.TitleEN, TitleHI: rule.TitleHI,
				DetailEN: rule.DetailEN, DetailHI: rule.DetailHI,
			})
		}
	}

	// Any links inside the message get the URL analyser, and the worst one is
	// surfaced as an additional indicator.
	links := urlInText.FindAllString(trimmed, 3)
	if len(links) > 0 {
		res.Facts["links_found"] = strings.Join(links, " ")
		worst := 0
		var worstRes Result
		for _, l := range links {
			u := AnalyzeURL(l)
			if u.RiskScore > worst {
				worst, worstRes = u.RiskScore, u
			}
		}
		if worst > 0 && worstRes.Verdict != "" {
			res.Indicators = append(res.Indicators, Indicator{
				Code: "risky_link_inside", Weight: worst / 2,
				TitleEN: "The link inside this message looks suspicious", TitleHI: "इस संदेश के अंदर का लिंक संदिग्ध लगता है",
				DetailEN: worstRes.SummaryEN, DetailHI: worstRes.SummaryHI,
			})
		}
	}

	res.RiskScore = cap(sumWeights(res.Indicators))
	res.Verdict = verdictFor(res.RiskScore)
	switch {
	case res.RiskScore >= 45:
		res.SummaryEN = "This message has several classic scam signs. Do not reply, do not click, do not pay."
		res.SummaryHI = "इस संदेश में ठगी के कई पुराने संकेत हैं। जवाब न दें, क्लिक न करें, भुगतान न करें।"
	case res.RiskScore >= 20:
		res.SummaryEN = "Some warning signs were found. Verify with the official number before doing anything."
		res.SummaryHI = "कुछ चेतावनी संकेत मिले। कुछ भी करने से पहले आधिकारिक नंबर से पुष्टि करें।"
	default:
		res.SummaryEN = "No warning signs found in this text. That is not a guarantee that the sender is genuine."
		res.SummaryHI = "इस पाठ में कोई चेतावनी संकेत नहीं मिला। यह गारंटी नहीं कि भेजने वाला असली है।"
	}
	res.ActionsEN = []string{
		"Do not reply, and do not call numbers given in the message",
		"Open the official website by typing the address yourself",
		"Report the message at cybercrime.gov.in or call 1930",
	}
	res.ActionsHI = []string{
		"जवाब न दें, और संदेश में दिए नंबर पर कॉल न करें",
		"आधिकारिक वेबसाइट का पता स्वयं टाइप करके खोलें",
		"cybercrime.gov.in पर रिपोर्ट करें या 1930 पर कॉल करें",
	}
	return res
}

// AnalyzeWebsite answers the narrow, honest question: is this domain on the
// official government list? "Not on the list" is stated as "unofficial or
// unverified", never as "fake".
func AnalyzeWebsite(rawURL string) Result {
	host := hostFrom(rawURL)
	res := Result{
		ScanType: "website",
		Facts:    map[string]string{"domain": host},
		LimitationsEN: "We compare the domain against a fixed list of government domains that we maintain. " +
			"A domain being absent from the list does not prove it is fraudulent; a domain being present does not prove the page is safe.",
		LimitationsHI: "हम डोमेन की तुलना सरकारी डोमेन की हमारी सूची से करते हैं। सूची में न होना धोखाधड़ी साबित नहीं करता, " +
			"और सूची में होना पेज को सुरक्षित साबित नहीं करता।",
	}
	official := isGovDomain(host)
	res.Facts["official_list_match"] = boolWord(official)
	res.Facts["checked_against"] = strings.Join(GovSuffixes, ", ")
	if official {
		res.SummaryEN = "This domain is on the official government list (" + host + "). Confirm the full address in your browser bar."
		res.SummaryHI = "यह डोमेन आधिकारिक सरकारी सूची में है (" + host + ")। ब्राउज़र पट्टी में पूरा पता जाँचें।"
	} else {
		res.Indicators = append(res.Indicators, Indicator{
			Code: "not_official_list", Weight: 0,
			TitleEN: "Not on the official government list", TitleHI: "आधिकारिक सरकारी सूची में नहीं",
			DetailEN: "This does not automatically mean fraud, but treat the site as unofficial until you confirm it on the department's own website.",
			DetailHI: "इसका मतलब अपने आप धोखाधड़ी नहीं है, पर जब तक विभाग की वेबसाइट पर पुष्टि न हो, इसे अनधिकृत मानें।",
		})
		res.SummaryEN = "This domain is not on the official government list. It may be a private site, a news site or a fraud — we cannot tell from the name alone."
		res.SummaryHI = "यह डोमेन आधिकारिक सरकारी सूची में नहीं है। यह निजी साइट, समाचार साइट या ठगी हो सकती है — केवल नाम से नहीं पता चलता।"
	}

	// Reuse the URL analyser for the visible warning signs.
	if host != "" {
		u := AnalyzeURL(rawURL)
		res.Indicators = append(res.Indicators, u.Indicators...)
		res.RiskScore = cap(sumWeights(res.Indicators))
	}
	res.Verdict = verdictFor(res.RiskScore)
	if res.Verdict == "no_indicators_found" && !official {
		res.Verdict = "low" // "not on the list" is itself worth a careful look
	}
	if official && res.RiskScore == 0 {
		res.Verdict = "no_indicators_found"
	}
	return res
}

func boolWord(b bool) string {
	if b {
		return "yes"
	}
	return "no"
}

func hostFrom(raw string) string {
	s := strings.TrimSpace(raw)
	s = strings.TrimPrefix(s, "https://")
	s = strings.TrimPrefix(s, "http://")
	if i := strings.IndexAny(s, "/?#"); i >= 0 {
		s = s[:i]
	}
	if i := strings.Index(s, "@"); i >= 0 {
		s = s[i+1:]
	}
	if i := strings.Index(s, ":"); i >= 0 {
		s = s[:i]
	}
	return strings.ToLower(s)
}
