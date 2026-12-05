// Package cyber implements CyberShield: offline, explainable analysers.
//
// Design rules that show up in every function here:
//   - The verdict is never "safe". With no indicators we say "no_indicators_found".
//   - Every result carries non-empty limitations in both languages.
//   - Nothing is fetched from the network. URL analysis is string + allowlist only.
//   - Risk is a 0-100 score plus a list of human-readable indicators, never a bare label.
package cyber

import (
	"fmt"
	"net/url"
	"regexp"
	"strings"
)

// Result is the single response shape shared by every analyser.
type Result struct {
	ScanType     string      `json:"scan_type"`
	Verdict      string      `json:"verdict"` // no_indicators_found | low | medium | high | critical | unknown
	RiskScore    int         `json:"risk_score"`
	Indicators   []Indicator `json:"indicators"`
	SummaryEN    string      `json:"summary_en"`
	SummaryHI    string      `json:"summary_hi"`
	LimitationsEN string     `json:"limitations_en"`
	LimitationsHI string     `json:"limitations_hi"`
	Facts        map[string]string `json:"facts,omitempty"`
	ActionsEN    []string    `json:"actions_en,omitempty"`
	ActionsHI    []string    `json:"actions_hi,omitempty"`
	Unavailable  []string    `json:"unavailable,omitempty"` // capabilities we could not run
}

type Indicator struct {
	Code      string `json:"code"`
	Weight    int    `json:"weight"`
	TitleEN   string `json:"title_en"`
	TitleHI   string `json:"title_hi"`
	DetailEN  string `json:"detail_en,omitempty"`
	DetailHI  string `json:"detail_hi,omitempty"`
}

func verdictFor(score int) string {
	switch {
	case score >= 70:
		return "critical"
	case score >= 45:
		return "high"
	case score >= 20:
		return "medium"
	case score > 0:
		return "low"
	default:
		return "no_indicators_found"
	}
}

func cap(score int) int {
	if score > 100 {
		return 100
	}
	if score < 0 {
		return 0
	}
	return score
}

// ------------------------------------------------------------------ domain

// GovSuffixes are the domain suffixes that indicate an Indian government site.
// A domain is "official" only if it equals one of these or ends with "."+suffix.
var GovSuffixes = []string{
	"gov.in", "nic.in", "rajasthan.gov.in", "india.gov.in", "ac.in",
	"gov.uk", "gov", "mil.in", "res.in",
}

func isGovDomain(host string) bool {
	h := strings.ToLower(strings.TrimSuffix(host, "."))
	for _, s := range GovSuffixes {
		if h == s || strings.HasSuffix(h, "."+s) {
			return true
		}
	}
	return false
}

// hasHomoglyph reports whether the host contains characters outside ASCII that
// look like Latin letters (Cyrillic а/е/о, Greek ο, etc.), or is punycode.
func hasHomoglyph(host string) bool {
	if strings.HasPrefix(host, "xn--") || strings.Contains(host, ".xn--") {
		return true
	}
	for _, r := range host {
		if r > 127 {
			return true
		}
	}
	return false
}

// -------------------------------------------------------------------- url

var shorteners = []string{
	"bit.ly", "tinyurl.com", "t.co", "goo.gl", "is.gd", "ow.ly", "buff.ly",
	"rebrand.ly", "cutt.ly", "shorturl.at", "rb.gy", "tiny.cc", "bit.do",
}

var riskyTLDs = []string{".top", ".xyz", ".tk", ".ml", ".ga", ".cf", ".gq", ".buzz", ".click", ".rest", ".zip", ".mov"}

var credKeywords = []string{
	"kyc", "verify", "login", "signin", "update", "refund", "reward", "prize",
	"lottery", "otp", "bank", "account", "pan-card", "aadhaar", "aadhar",
	"scholarship", "subsidy", "pm-kisan", "pmkisan", "e-shram", "eshram",
	"certificate", "apply-now", "gov-job", "sarkari",
}

// AnalyzeURL is offline-only on purpose (ADR 008): the link is never opened.
func AnalyzeURL(raw string) Result {
	res := Result{
		ScanType: "url",
		Facts:    map[string]string{"analysed_url": maskQuery(raw)},
		LimitationsEN: "We analyse the link text and its domain only — we do not open the page. " +
			"A site that passes these checks can still be fraudulent, and a site that fails could be innocent.",
		LimitationsHI: "हम केवल लिंक के पाठ और उसके डोमेन की जाँच करते हैं — पेज नहीं खोलते। " +
			"इन जाँचों से गुज़रा साइट भी धोखाधड़ी हो सकता है, और विफल साइट निर्दोष भी हो सकती है।",
	}

	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || u.Host == "" {
		res.Facts["parse_error"] = "The text is not a complete web address."
		res.Verdict = "unknown"
		res.SummaryEN = "That does not look like a complete web address. Ask the sender for the full link before clicking anything."
		res.SummaryHI = "यह पूरा वेब पता नहीं लगता। क्लिक करने से पहले भेजने वाले से पूरा लिंक माँगें।"
		return res
	}

	host := strings.ToLower(u.Hostname())
	isHTTPS := u.Scheme == "https"
	path := strings.ToLower(u.Path + "?" + u.RawQuery)
	add := func(code string, weight int, en, hi string, den, dhi string) {
		res.Indicators = append(res.Indicators, Indicator{Code: code, Weight: weight, TitleEN: en, TitleHI: hi, DetailEN: den, DetailHI: dhi})
	}

	res.Facts["domain"] = host
	res.Facts["official_government_domain"] = fmt.Sprint(isGovDomain(host))

	// 1. Scheme
	if u.Scheme != "https" && u.Scheme != "http" {
		add("unsafe_scheme", 40, "Unusual link type", "असामान्य लिंक प्रकार",
			"The link is not http/https. Links starting with javascript:, data: or file: can run code on your device.",
			"लिंक http/https नहीं है। javascript:, data: या file: वाले लिंक आपके डिवाइस पर कोड चला सकते हैं।")
	}
	if !isHTTPS && u.Scheme == "http" {
		add("no_https", 12, "Not a secure link", "सुरक्षित लिंक नहीं",
			"The address uses http:// so anything you type is sent unencrypted.",
			"पता http:// से है, इसलिए आप जो लिखेंगे वह बिना एन्क्रिप्शन भेजा जाएगा।")
	}

	// 2. IP literal
	if ipRE.MatchString(host) {
		add("ip_literal", 30, "Raw IP address instead of a domain", "डोमेन के बजाय सीधा IP पता",
			"Government sites never use a bare number like 103.21.x.x as their address.",
			"सरकारी साइटें कभी 103.21.x.x जैसे केवल अंकों का पता नहीं दिखाती।")
	}

	// 3. Homoglyph / punycode
	if hasHomoglyph(host) {
		add("lookalike_encoding", 35, "Lookalike characters in the domain", "डोमेन में मिलते-जुलते अक्षर",
			"The address contains non-English letters that look like English ones, a classic impersonation trick.",
			"पते में ऐसे अक्षर हैं जो अंग्रेज़ी जैसे दिखते हैं पर दूसरी भाषा के हैं — नकल का आम तरीका।")
	}

	// 4. Government lookalike: gov-looking words but not a gov domain
	if !isGovDomain(host) {
		lookalike := false
		for _, token := range []string{"gov", "rajasthan", "india", "uidai", "incometax", "epfo", "nsap"} {
			if strings.Contains(host, token) {
				lookalike = true
				break
			}
		}
		if lookalike {
			add("gov_lookalike_domain", 35, "Government-sounding but not a government domain", "सरकारी जैसा नाम, पर सरकारी डोमेन नहीं",
				"The name contains a government word but the domain is not on the official list (gov.in, nic.in, rajasthan.gov.in). "+
					"Official sites are identified by the exact domain, not by how the name reads.",
				"नाम में सरकारी शब्द है, पर डोमेन आधिकारिक सूची (gov.in, nic.in, rajasthan.gov.in) में नहीं है। "+
					"आधिकारिक साइट पहचान उसके सटीक डोमेन से होती है, नाम से नहीं।")
		}
	}

	// 5. Subdomain depth
	if strings.Count(host, ".") >= 4 {
		add("deep_subdomain", 15, "Very deep subdomain", "बहुत गहरा सब-डोमेन",
			"Many levels before the real domain is a trick to hide where the link actually goes.",
			"असली डोमेन से पहले कई स्तर — यह छिपाने की कोशिश है कि लिंक वास्तव में कहाँ जाता है।")
	}

	// 6. Shortener
	for _, s := range shorteners {
		if host == s || strings.HasSuffix(host, "."+s) {
			add("shortened_link", 18, "Shortened link", "छोटा किया गया लिंक",
				"The real destination is hidden. Short links are normal for sharing, but scammers use them to hide bad sites.",
				"असली गंतव्य छिपा है। छोटे लिंक सामान्य हैं, पर ठग इनसे बुरी साइटें छिपाते हैं।")
			break
		}
	}

	// 7. Risky TLD
	for _, t := range riskyTLDs {
		if strings.HasSuffix(host, t) {
			add("risky_tld", 15, "Uncommon domain ending ("+t+")", "असामान्य डोमेन अंत ("+t+")",
				"This ending is cheap to register and is used disproportionately by scam campaigns.",
				"यह अंत सस्ते में मिलता है और ठगी में अधिक इस्तेमाल होता है।")
			break
		}
	}

	// 8. Credential / scheme keywords in the path
	hit := []string{}
	for _, k := range credKeywords {
		if strings.Contains(path, k) {
			hit = append(hit, k)
		}
	}
	if len(hit) > 0 && !isGovDomain(host) {
		add("credential_keywords", 20, "Sensitive words in the link", "लिंक में संवेदनशील शब्द",
			"The address mentions "+strings.Join(dedupe(hit), ", ")+" — the words real services use, but on a non-government domain.",
			"पते में "+strings.Join(dedupe(hit), ", ")+" है — असली सेवाएँ यही शब्द इस्तेमाल करती हैं, पर यहाँ डोमेन सरकारी नहीं है।")
	}

	// 9. Credentials in URL
	if u.User != nil {
		add("credentials_in_url", 25, "Username embedded in the link", "लिंक में यूज़रनेम",
			"Anything before @ in a URL hides the real host — read the part after @.",
			"URL में @ से पहले का भाग असली होस्ट छिपाता है — @ के बाद वाला भाग पढ़ें।")
	}

	// 10. @ trick
	if strings.Contains(raw, "@") && u.User == nil && strings.Contains(strings.SplitN(raw, "/", 4)[2], "@") {
		add("at_symbol_trick", 25, "Link hides its destination with @", "@ से लिंक अपना गंतव्य छिपाता है",
			"Ignore everything before the @ — that is where the link really goes.",
			"@ से पहले की सब बात छोड़ दें — लिंक वहीं जाता है जहाँ @ के बाद लिखा है।")
	}

	score := 0
	for _, ind := range res.Indicators {
		score += ind.Weight
	}
	res.RiskScore = cap(score)
	res.Verdict = verdictFor(res.RiskScore)

	if isGovDomain(host) && len(res.Indicators) == 0 {
		res.SummaryEN = "This domain is on the official government list. Still, type government addresses yourself rather than clicking them from a message."
		res.SummaryHI = "यह डोमेन आधिकारिक सरकारी सूची में है। फिर भी सरकारी पते संदेश से नहीं, स्वयं टाइप करके खोलें।"
	} else if res.RiskScore == 0 {
		res.SummaryEN = "No warning signs found in the link text. That is not a guarantee — we did not open the page."
		res.SummaryHI = "लिंक के पाठ में कोई चेतावनी संकेत नहीं मिला। यह गारंटी नहीं है — हमने पेज नहीं खोला।"
	} else {
		res.SummaryEN = "This link shows warning signs. Do not enter any personal details, OTP or password."
		res.SummaryHI = "इस लिंक में चेतावनी संकेत हैं। कोई व्यक्तिगत जानकारी, OTP या पासवर्ड न डालें।"
	}
	res.ActionsEN = actionsFor(res.RiskScore, isGovDomain(host))
	res.ActionsHI = actionsForHI(res.RiskScore, isGovDomain(host))
	return res
}

var ipRE = regexp.MustCompile(`^\d{1,3}(\.\d{1,3}){3}$`)

func actionsFor(score int, gov bool) []string {
	if gov && score == 0 {
		return []string{"Type the address yourself in the browser", "Check that the padlock and the exact domain match"}
	}
	if score >= 45 {
		return []string{"Do not open this link", "Never share OTP, PIN, CVV or Aadhaar", "Report it at cybercrime.gov.in", "If you already entered details, call 1930 immediately"}
	}
	return []string{"Verify the sender through an official number", "Open the official portal directly instead of this link"}
}

func actionsForHI(score int, gov bool) []string {
	if gov && score == 0 {
		return []string{"पता ब्राउज़र में स्वयं टाइप करें", "पैडलॉक और सटीक डोमेन जाँचें"}
	}
	if score >= 45 {
		return []string{"यह लिंक न खोलें", "OTP, PIN, CVV या आधार कभी साझा न करें", "cybercrime.gov.in पर रिपोर्ट करें", "यदि जानकारी दे दी है तो तुरंत 1930 पर कॉल करें"}
	}
	return []string{"आधिकारिक नंबर से भेजने वाले की पुष्टि करें", "इस लिंक के बजाय आधिकारिक पोर्टल सीधे खोलें"}
}

func dedupe(in []string) []string {
	seen := map[string]bool{}
	out := []string{}
	for _, s := range in {
		if !seen[s] {
			seen[s] = true
			out = append(out, s)
		}
	}
	return out
}

// maskQuery hides query values (they often carry phone numbers or tokens).
func maskQuery(raw string) string {
	u, err := url.Parse(raw)
	if err != nil || u.Host == "" {
		if len(raw) > 120 {
			return raw[:120] + "…"
		}
		return raw
	}
	if u.RawQuery != "" {
		u.RawQuery = "…"
	}
	return u.String()
}
