package cyber

import (
	"fmt"
	"net/url"
	"strings"
)

// AnalyzeQRPayload classifies a QR payload that the browser decoded.
//
// The frontend decodes the QR (jsQR) because that keeps the image on the
// device. We never open the payload; we only classify it. UPI links get extra
// care because that is where money moves.
func AnalyzeQRPayload(payload string) Result {
	payload = strings.TrimSpace(payload)
	res := Result{
		ScanType: "qr",
		Facts:    map[string]string{"payload_preview": maskQuery(payload)},
		LimitationsEN: "We can read what the QR code contains, not whether the person or shop you are paying is genuine. " +
			"Always match the payee name shown in your UPI app with the shop in front of you.",
		LimitationsHI: "हम देख सकते हैं कि QR कोड में क्या है, पर जिसे आप भुगतान कर रहे हैं वह असली है या नहीं — यह नहीं। " +
			"UPI ऐप में दिख रहा प्राप्तकर्ता का नाम सामने की दुकान से मिलाएँ।",
	}
	add := func(code string, weight int, en, hi, den, dhi string) {
		res.Indicators = append(res.Indicators, Indicator{Code: code, Weight: weight, TitleEN: en, TitleHI: hi, DetailEN: den, DetailHI: dhi})
	}

	lower := strings.ToLower(payload)
	switch {
	case strings.HasPrefix(lower, "upi://"):
		return analyzeUPI(payload, res)
	case strings.HasPrefix(lower, "http://"), strings.HasPrefix(lower, "https://"):
		inner := AnalyzeURL(payload)
		inner.ScanType = "qr"
		inner.Facts = res.Facts
		inner.LimitationsEN = res.LimitationsEN
		inner.LimitationsHI = res.LimitationsHI
		return inner
	case strings.HasPrefix(lower, "javascript:"), strings.HasPrefix(lower, "data:"), strings.HasPrefix(lower, "file:"):
		add("unsafe_scheme", 50, "Dangerous content type", "खतरनाक सामग्री प्रकार",
			"This QR contains script or file content instead of a normal link. Do not open it anywhere.",
			"इस QR में सामान्य लिंक के बजाय स्क्रिप्ट या फ़ाइल सामग्री है। इसे कहीं न खोलें।")
	case strings.HasPrefix(lower, "wifi:"):
		add("wifi_config", 15, "Wi-Fi settings, not a payment", "Wi-Fi सेटिंग, भुगतान नहीं",
			"This code joins a Wi-Fi network. Joining unknown networks exposes your traffic.",
			"यह कोड Wi-Fi नेटवर्क से जोड़ता है। अनजान नेटवर्क आपका ट्रैफ़िक खोल देते हैं।")
	case strings.HasPrefix(lower, "tel:"), strings.HasPrefix(lower, "sms:"), strings.HasPrefix(lower, "mailto:"):
		res.Facts["kind"] = "contact or messaging link"
	default:
		res.Facts["kind"] = "plain text"
	}

	res.RiskScore = cap(sumWeights(res.Indicators))
	res.Verdict = verdictFor(res.RiskScore)
	if res.RiskScore == 0 {
		res.SummaryEN = "This QR code contains text, not a payment request. No warning signs."
		res.SummaryHI = "इस QR कोड में पाठ है, भुगतान अनुरोध नहीं। कोई चेतावनी संकेत नहीं।"
	} else {
		res.SummaryEN = "Do not act on this code until you have verified where it came from."
		res.SummaryHI = "जब तक पुष्टि न हो कि यह कोड कहाँ से आया है, इस पर कार्य न करें।"
	}
	return res
}

// analyzeUPI parses a UPI deep link: upi://pay?pa=...&pn=...&am=...&cu=INR&tn=...
func analyzeUPI(payload string, res Result) Result {
	u, err := url.Parse(payload)
	if err != nil {
		res.Verdict = "unknown"
		res.SummaryEN = "This looks like a UPI link but could not be read."
		res.SummaryHI = "यह UPI लिंक जैसा है पर पढ़ा नहीं जा सका।"
		return res
	}
	q := u.Query()
	pa := q.Get("pa") // payee address (VPA)
	pn := q.Get("pn") // payee name
	am := q.Get("am") // amount
	mode := q.Get("mode")
	tn := q.Get("tn") // transaction note

	res.Facts["kind"] = "UPI payment request"
	res.Facts["payee_vpa"] = pa
	res.Facts["payee_name"] = pn
	res.Facts["amount"] = am
	res.Facts["note"] = tn
	if mode == "04" || strings.EqualFold(q.Get("am"), "") && strings.Contains(strings.ToLower(tn), "collect") {
		res.Facts["request_type"] = "collect request (money is pulled from you)"
	} else {
		res.Facts["request_type"] = "pay request (you send money)"
	}

	add := func(code string, weight int, en, hi, den, dhi string) {
		res.Indicators = append(res.Indicators, Indicator{Code: code, Weight: weight, TitleEN: en, TitleHI: hi, DetailEN: den, DetailHI: dhi})
	}

	if pa == "" {
		add("upi_missing_payee", 25, "No payee address", "प्राप्तकर्ता पता नहीं",
			"A payment link without a payee (VPA) is malformed — treat it as suspicious.",
			"बिना प्राप्तकर्ता (VPA) वाला भुगतान लिंक अपूर्ण है — इसे संदिग्ध मानें।")
	} else {
		handle := pa[strings.Index(pa, "@")+1:]
		res.Facts["payee_handle"] = handle
		if isShortenerHandle(handle) {
			add("upi_unknown_handle", 10, "Uncommon UPI handle", "असामान्य UPI हैंडल",
				"The @handle part is not one of the mainstream banks. That is not automatically bad, but check the name.",
				"@हैंडल किसी बड़े बैंक का नहीं है। यह अपने आप बुरा नहीं, पर नाम जाँचें।")
		}
	}
	if pn == "" {
		add("upi_missing_name", 10, "Payee name missing", "प्राप्तकर्ता का नाम नहीं",
			"Good payment QRs include the registered payee name so you can check it before paying.",
			"अच्छे भुगतान QR में पंजीकृत नाम होता है ताकि भुगतान से पहले जाँच सकें।")
	}
	// A collect request is the classic "I am sending you money" fraud pattern.
	if res.Facts["request_type"] == "collect request (money is pulled from you)" {
		add("upi_collect_request", 30, "This is a collect request, not a payment to you", "यह आपसे पैसा लेने का अनुरोध है",
			"Approving a collect request SENDS money from your account. Scammers say 'accept this to receive your refund'.",
			"collect अनुरोध स्वीकार करने पर आपके खाते से पैसा जाता है। ठग कहते हैं 'रिफंड लेने के लिए स्वीकार करें'।")
	}
	if am != "" {
		res.Facts["amount_present"] = "yes"
	}
	if strings.Contains(strings.ToLower(tn), "refund") || strings.Contains(strings.ToLower(tn), "cashback") ||
		strings.Contains(strings.ToLower(tn), "reward") {
		add("upi_bait_note", 20, "Refund or reward wording", "रिफंड या इनाम का शब्द",
			"Banks never ask you to approve a payment in order to receive a refund.",
			"बैंक रिफंड पाने के लिए भुगतान स्वीकृत करने को कभी नहीं कहते।")
	}

	res.RiskScore = cap(sumWeights(res.Indicators))
	res.Verdict = verdictFor(res.RiskScore)
	if res.RiskScore >= 30 {
		res.SummaryEN = "This QR asks you to approve a payment request. Read the payee name in your UPI app before approving anything."
		res.SummaryHI = "यह QR आपसे भुगतान अनुरोध स्वीकृत करने को कहता है। कुछ भी स्वीकार करने से पहले UPI ऐप में प्राप्तकर्ता का नाम पढ़ें।"
	} else {
		res.SummaryEN = fmt.Sprintf("This is a normal UPI payment link with %d warning sign(s). Check the payee name before paying.", len(res.Indicators))
		res.SummaryHI = fmt.Sprintf("यह सामान्य UPI भुगतान लिंक है, %d चेतावनी संकेत मिले। भुगतान से पहले प्राप्तकर्ता का नाम जाँचें।", len(res.Indicators))
	}
	res.ActionsEN = []string{"Open your UPI app and read the payee name before approving", "Never approve a 'collect' request to receive money", "Match the amount with what you actually agreed to pay"}
	res.ActionsHI = []string{"स्वीकार करने से पहले UPI ऐप में प्राप्तकर्ता का नाम पढ़ें", "पैसा पाने के लिए 'collect' अनुरोध कभी स्वीकार न करें", "राशि वही हो जो आपने तय की थी"}
	return res
}

func isShortenerHandle(h string) bool {
	major := map[string]bool{"okaxis": true, "oksbi": true, "okhdfcbank": true, "okicici": true, "ybl": true, "paytm": true, "ibl": true, "axl": true, "upi": true, "apl": true}
	return !major[strings.ToLower(h)]
}

func sumWeights(inds []Indicator) int {
	s := 0
	for _, i := range inds {
		s += i.Weight
	}
	return s
}
