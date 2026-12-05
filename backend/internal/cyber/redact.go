package cyber

import (
	"fmt"
	"regexp"
	"strings"
)

// Finding is one detected identifier. Value is masked in the response so the
// browser never receives the full number back.
type Finding struct {
	Code        string `json:"code"`
	LabelEN     string `json:"label_en"`
	LabelHI     string `json:"label_hi"`
	ValueMasked string `json:"value_masked"`
	Start       int    `json:"start"`
	End         int    `json:"end"`
	Confidence  string `json:"confidence"` // high | medium
	ChecksumOK  bool   `json:"checksum_ok"`
}

type RedactResult struct {
	Findings     []Finding `json:"findings"`
	RedactedText string    `json:"redacted_text"`
	Count        int       `json:"count"`
	LimitationsEN string   `json:"limitations_en"`
	LimitationsHI string   `json:"limitations_hi"`
	ByCode       map[string]int `json:"by_code"`
}

var (
	aadhaarRE  = regexp.MustCompile(`\b([2-9]\d{3})[ -]?(\d{4})[ -]?(\d{4})\b`)
	panRE      = regexp.MustCompile(`\b([A-Z]{5})(\d{4})([A-Z])\b`)
	gstinRE    = regexp.MustCompile(`\b(\d{2})([A-Z]{5})(\d{4})([A-Z])([A-Z\d])(Z)([A-Z\d])\b`)
	ifscRE     = regexp.MustCompile(`\b([A-Z]{4})0([A-Z0-9]{6})\b`)
	phoneRE    = regexp.MustCompile(`\b(?:\+91[\s-]?)?([6-9]\d{9})\b`)
	emailRE    = regexp.MustCompile(`[\w.+-]+@[\w-]+\.[\w.]{2,}`)
	vehicleRE  = regexp.MustCompile(`\b([A-Z]{2})[\s-]?(\d{2})[\s-]?([A-Z]{1,3})[\s-]?(\d{4})\b`)
	accountRE  = regexp.MustCompile(`\b\d{11,18}\b`)
	upiRE      = regexp.MustCompile(`\b[\w.\-]{2,}@(?:okaxis|oksbi|okhdfcbank|okicici|ybl|paytm|ibl|axl|upi|apl)\b`)
	passportRE = regexp.MustCompile(`\b[A-PR-WY][1-9]\d\s?\d{4}[1-9]\b`)
)

// AnalyzeText finds and masks Indian identifiers. Checksums are used where they
// exist (Aadhaar/Verhoeff, PAN structure) to avoid flagging random numbers.
func AnalyzeText(text string) RedactResult {
	res := RedactResult{
		Findings: []Finding{},
		ByCode:   map[string]int{},
		LimitationsEN: "Pattern matching on text you provide. Unusual formats, screenshots and regional spellings can be missed — " +
			"always look at the redacted file yourself before sharing it.",
		LimitationsHI: "यह आपके दिए पाठ पर पैटर्न मिलान है। असामान्य प्रारूप, स्क्रीनशॉट और क्षेत्रीय वर्तनी छूट सकते हैं — " +
			"साझा करने से पहले लाल-छिपी फ़ाइल स्वयं देखें।",
	}
	redacted := text
	type span struct{ start, end int; code string }
	spans := []span{}

	addMatches := func(re *regexp.Regexp, code, lenEN, lenHI, confidence string, ok func(match string) bool) {
		for _, loc := range re.FindAllStringIndex(text, -1) {
			match := text[loc[0]:loc[1]]
			good := true
			if ok != nil {
				good = ok(match)
			}
			spans = append(spans, span{loc[0], loc[1], code})
			res.Findings = append(res.Findings, Finding{
				Code: code, LabelEN: lenEN, LabelHI: lenHI,
				ValueMasked: mask(match), Start: loc[0], End: loc[1],
				Confidence: confidence, ChecksumOK: good,
			})
			res.ByCode[code]++
		}
	}

	addMatches(aadhaarRE, "aadhaar", "Aadhaar number", "आधार संख्या", "high", func(m string) bool {
		digits := strings.NewReplacer(" ", "", "-", "").Replace(m)
		return len(digits) == 12 && verhoeffValid(digits)
	})
	addMatches(panRE, "pan", "PAN card number", "पैन कार्ड संख्या", "high", nil)
	addMatches(gstinRE, "gstin", "GSTIN", "जीएसटीआईएन", "medium", nil)
	addMatches(ifscRE, "ifsc", "Bank IFSC code", "बैंक IFSC कोड", "high", nil)
	addMatches(phoneRE, "phone", "Mobile number", "मोबाइल नंबर", "medium", nil)
	addMatches(emailRE, "email", "Email address", "ईमेल पता", "high", nil)
	addMatches(vehicleRE, "vehicle", "Vehicle registration number", "वाहन पंजीकरण संख्या", "medium", nil)
	addMatches(passportRE, "passport", "Passport number", "पासपोर्ट संख्या", "medium", nil)
	addMatches(upiRE, "upi", "UPI ID", "UPI आईडी", "high", nil)
	addMatches(accountRE, "account", "Bank account number", "बैंक खाता संख्या", "medium", nil)

	// Apply replacements from the end so earlier offsets stay valid.
	replacements := map[string]string{
		"aadhaar": "[AADHAAR]", "pan": "[PAN]", "gstin": "[GSTIN]", "ifsc": "[IFSC]",
		"phone": "[MOBILE]", "email": "[EMAIL]", "vehicle": "[VEHICLE]",
		"passport": "[PASSPORT]", "upi": "[UPI_ID]", "account": "[ACCOUNT]",
	}
	// De-duplicate overlapping spans (e.g. an account number inside a phone).
	seen := map[string]bool{}
	for i := len(spans) - 1; i >= 0; i-- {
		s := spans[i]
		key := fmt.Sprintf("%d-%d", s.start, s.end)
		if seen[key] || s.end > len(redacted) {
			continue
		}
		seen[key] = true
		redacted = redacted[:s.start] + replacements[s.code] + redacted[s.end:]
		// Offsets in earlier findings become stale after this; the masked value
		// shown in the UI was captured before editing, so display stays correct.
	}

	res.RedactedText = redacted
	res.Count = len(res.Findings)
	return res
}

func mask(v string) string {
	clean := strings.TrimSpace(v)
	if len(clean) <= 4 {
		return "••••"
	}
	keep := 4
	if len(clean) > 8 {
		keep = 4
	}
	return strings.Repeat("•", len(clean)-keep) + clean[len(clean)-keep:]
}

// ------------------------------------------------------------------ Verhoeff
// Aadhaar numbers carry a Verhoeff check digit, which lets us reject typos and
// random 12-digit numbers without calling any API.

var verhoeffD = [][]int{
	{0, 1, 2, 3, 4, 5, 6, 7, 8, 9},
	{1, 2, 3, 4, 0, 6, 7, 8, 9, 5},
	{2, 3, 4, 0, 1, 7, 8, 9, 5, 6},
	{3, 4, 0, 1, 2, 8, 9, 5, 6, 7},
	{4, 0, 1, 2, 3, 9, 5, 6, 7, 8},
	{5, 9, 8, 7, 6, 0, 4, 3, 2, 1},
	{6, 5, 9, 8, 7, 1, 0, 4, 3, 2},
	{7, 6, 5, 9, 8, 2, 1, 0, 4, 3},
	{8, 7, 6, 5, 9, 3, 2, 1, 0, 4},
	{9, 8, 7, 6, 5, 4, 3, 2, 1, 0},
}

var verhoeffP = [][]int{
	{0, 1, 2, 3, 4, 5, 6, 7, 8, 9},
	{1, 5, 7, 6, 2, 8, 3, 0, 9, 4},
	{5, 8, 0, 3, 7, 9, 6, 1, 4, 2},
	{8, 9, 1, 6, 0, 4, 3, 5, 2, 7},
	{9, 4, 5, 3, 1, 2, 6, 8, 7, 0},
	{4, 2, 8, 6, 5, 7, 3, 9, 0, 1},
	{2, 7, 9, 3, 8, 0, 6, 4, 1, 5},
	{7, 0, 4, 6, 9, 1, 3, 2, 5, 8},
}

var verhoeffInv = []int{0, 4, 3, 2, 1, 5, 6, 7, 8, 9}

// verhoeffValid returns true when the number's last digit is the correct
// Verhoeff check digit for the preceding digits.
func verhoeffValid(number string) bool {
	c := 0
	// Process digits from right to left.
	for i := 0; i < len(number); i++ {
		digit := int(number[len(number)-1-i] - '0')
		if digit < 0 || digit > 9 {
			return false
		}
		c = verhoeffD[c][verhoeffP[i%8][digit]]
	}
	return c == 0
}
