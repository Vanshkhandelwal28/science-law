// Package schemes implements the three-valued eligibility rule engine.
//
// Every rule evaluates to TRUE, FALSE or UNKNOWN. A missing answer is UNKNOWN —
// never FALSE. That single property is what stops the finder from telling a
// citizen "you are not eligible" when it simply does not know their income.
package schemes

import (
	"encoding/json"
	"fmt"
	"sort"
	"strconv"
	"strings"
)

// Tri is a three-valued truth value.
type Tri int

const (
	False Tri = iota
	True
	Unknown
)

func (t Tri) String() string {
	switch t {
	case True:
		return "true"
	case False:
		return "false"
	default:
		return "unknown"
	}
}

// Profile is the citizen's answers. Pointers make "not answered" explicit.
type Profile struct {
	State              *string  `json:"state"`
	Age                *int     `json:"age"`
	Gender             *string  `json:"gender"`
	Category           *string  `json:"category"`
	EducationLevel     *string  `json:"education_level"`
	AnnualFamilyIncome *int     `json:"annual_family_income"`
	AreaType           *string  `json:"area_type"`
	IsBPL              *bool    `json:"is_bpl"`
	IsStudent          *bool    `json:"is_student"`
	IsGovEmployee      *bool    `json:"is_government_employee"`
	DisabilityPercent  *int     `json:"disability_percent"`
	Occupation         *string  `json:"occupation"`
	HasBankAccount     *bool    `json:"has_bank_account"`
	LandHectares       *float64 `json:"land_hectares"`
}

// value returns the answer as an `any` plus whether it was provided.
func (p Profile) value(field string) (any, bool) {
	switch field {
	case "state":
		return derefS(p.State)
	case "age":
		return derefI(p.Age)
	case "gender":
		return derefS(p.Gender)
	case "category":
		return derefS(p.Category)
	case "education_level":
		return derefS(p.EducationLevel)
	case "annual_family_income":
		return derefI(p.AnnualFamilyIncome)
	case "area_type":
		return derefS(p.AreaType)
	case "is_bpl":
		return derefB(p.IsBPL)
	case "is_student":
		return derefB(p.IsStudent)
	case "is_government_employee":
		return derefB(p.IsGovEmployee)
	case "disability_percent":
		return derefI(p.DisabilityPercent)
	case "occupation":
		return derefS(p.Occupation)
	case "has_bank_account":
		return derefB(p.HasBankAccount)
	case "land_hectares":
		if p.LandHectares == nil {
			return nil, false
		}
		return *p.LandHectares, true
	}
	return nil, false
}

func derefS(v *string) (any, bool) {
	if v == nil || strings.TrimSpace(*v) == "" {
		return nil, false
	}
	return *v, true
}
func derefI(v *int) (any, bool) {
	if v == nil {
		return nil, false
	}
	return *v, true
}
func derefB(v *bool) (any, bool) {
	if v == nil {
		return nil, false
	}
	return *v, true
}

// Rule mirrors one row of scheme_rules.
type Rule struct {
	ID        string
	Field     string
	Op        string
	ValueJSON string
	LabelEN   string
	LabelHI   string
	Hard      bool
}

// Match is the per-rule explanation shown in the UI ("Family income ₹1.8L is
// below the ₹2.5L limit").
type Match struct {
	RuleID    string `json:"rule_id"`
	Field     string `json:"field"`
	Op        string `json:"op"`
	Expected  string `json:"expected"`
	Actual    string `json:"actual"`
	Result    string `json:"result"` // true | false | unknown
	LabelEN   string `json:"label_en"`
	LabelHI   string `json:"label_hi"`
	Hard      bool   `json:"hard"`
	humanEN   string
	humanHI   string
}

// Evaluate runs a group of rules combined with `logic` (all/any/none).
func Evaluate(rules []Rule, logic string, p Profile) (Tri, []Match) {
	if len(rules) == 0 {
		return True, nil
	}
	matches := make([]Match, 0, len(rules))
	trues, falses, unknowns := 0, 0, 0

	for _, r := range rules {
		val, ok := p.value(r.Field)
		t := Unknown
		if ok {
			t = evalOp(r.Op, val, r.ValueJSON)
		}
		switch t {
		case True:
			trues++
		case False:
			falses++
		default:
			unknowns++
		}
		m := Match{
			RuleID: r.ID, Field: r.Field, Op: r.Op,
			Expected: humanExpectation(r.Op, r.ValueJSON),
			Actual:   humanValue(val, ok),
			Result:   t.String(),
			LabelEN:  r.LabelEN, LabelHI: r.LabelHI, Hard: r.Hard,
		}
		matches = append(matches, m)
	}

	// Order results so the useful ones appear first in the UI.
	sort.SliceStable(matches, func(i, j int) bool { return rank(matches[i].Result) < rank(matches[j].Result) })

	switch logic {
	case "any":
		if trues > 0 {
			return True, matches
		}
		if unknowns > 0 {
			return Unknown, matches
		}
		return False, matches
	case "none":
		if falses == len(rules) {
			return True, matches
		}
		if trues > 0 {
			return False, matches
		}
		return Unknown, matches
	default: // "all"
		if falses > 0 {
			return False, matches
		}
		if unknowns > 0 {
			return Unknown, matches
		}
		return True, matches
	}
}

func rank(result string) int {
	switch result {
	case "false":
		return 0 // a reason you are excluded is the most useful thing to show
	case "unknown":
		return 1
	default:
		return 2
	}
}

func evalOp(op string, actual any, expectedJSON string) Tri {
	switch op {
	case "truthy":
		b, ok := toBool(actual)
		if !ok {
			return Unknown
		}
		if b {
			return True
		}
		return False
	case "falsy":
		b, ok := toBool(actual)
		if !ok {
			return Unknown
		}
		if !b {
			return True
		}
		return False
	case "eq", "neq", "in":
		var exp any
		if err := json.Unmarshal([]byte(expectedJSON), &exp); err != nil {
			return Unknown
		}
		equal := deepEqualLoose(actual, exp)
		if op == "neq" {
			equal = !equal
		}
		if equal {
			return True
		}
		return False
	case "gte", "lte", "gt", "lt", "between":
		a, ok := toFloat(actual)
		if !ok {
			return Unknown
		}
		if op == "between" {
			var bounds []float64
			if err := json.Unmarshal([]byte(expectedJSON), &bounds); err != nil || len(bounds) != 2 {
				return Unknown
			}
			if a >= bounds[0] && a <= bounds[1] {
				return True
			}
			return False
		}
		var b float64
		if err := json.Unmarshal([]byte(expectedJSON), &b); err != nil {
			return Unknown
		}
		switch op {
		case "gte":
			return triBool(a >= b)
		case "lte":
			return triBool(a <= b)
		case "gt":
			return triBool(a > b)
		case "lt":
			return triBool(a < b)
		}
	}
	return Unknown
}

func triBool(b bool) Tri {
	if b {
		return True
	}
	return False
}

func toFloat(v any) (float64, bool) {
	switch x := v.(type) {
	case int:
		return float64(x), true
	case int64:
		return float64(x), true
	case float64:
		return x, true
	case json.Number:
		f, err := x.Float64()
		return f, err == nil
	}
	return 0, false
}

func toBool(v any) (bool, bool) {
	if b, ok := v.(bool); ok {
		return b, true
	}
	return false, false
}

// deepEqualLoose compares a profile value with a rule value, tolerating
// "RJ" vs "rj" and number/string mismatches that JSON decoding introduces.
func deepEqualLoose(actual, expected any) bool {
	if list, ok := expected.([]any); ok {
		for _, e := range list {
			if deepEqualLoose(actual, e) {
				return true
			}
		}
		return false
	}
	as := strings.ToLower(strings.TrimSpace(stringify(actual)))
	es := strings.ToLower(strings.TrimSpace(stringify(expected)))
	if as == es {
		return true
	}
	af, aok := toFloat(actual)
	ef, eok := toFloat(expected)
	if aok && eok {
		return af == ef
	}
	return false
}

func stringify(v any) string {
	switch x := v.(type) {
	case nil:
		return ""
	case string:
		return x
	case bool:
		if x {
			return "true"
		}
		return "false"
	case int:
		return strconv.Itoa(x)
	case float64:
		return strconv.FormatFloat(x, 'f', -1, 64)
	case json.Number:
		return x.String()
	default:
		return fmt.Sprint(x)
	}
}

func humanValue(v any, ok bool) string {
	if !ok || v == nil {
		return "not answered"
	}
	return stringify(v)
}

func humanExpectation(op, expectedJSON string) string {
	var v any
	_ = json.Unmarshal([]byte(expectedJSON), &v)
	switch op {
	case "gte":
		return "at least " + stringify(v)
	case "lte":
		return "at most " + stringify(v)
	case "gt":
		return "more than " + stringify(v)
	case "lt":
		return "less than " + stringify(v)
	case "between":
		if arr, ok := v.([]any); ok && len(arr) == 2 {
			return "between " + stringify(arr[0]) + " and " + stringify(arr[1])
		}
		return "in range"
	case "in":
		if arr, ok := v.([]any); ok {
			parts := make([]string, 0, len(arr))
			for _, a := range arr {
				parts = append(parts, stringify(a))
			}
			return "one of: " + strings.Join(parts, ", ")
		}
		return stringify(v)
	case "truthy":
		return "yes"
	case "falsy":
		return "no"
	default:
		return stringify(v)
	}
}

// Outcome maps the combined truth value to the only three allowed answers.
func Outcome(t Tri) string {
	switch t {
	case True:
		return "likely_eligible"
	case False:
		return "likely_not_eligible"
	default:
		return "needs_more_info"
	}
}

// MissingFields lists the answers that would change an UNKNOWN result. The UI
// uses it to ask "2 more questions and we can tell you".
func MissingFields(matches []Match) []string {
	seen := map[string]bool{}
	out := []string{}
	for _, m := range matches {
		if m.Result == "unknown" && !seen[m.Field] {
			seen[m.Field] = true
			out = append(out, m.Field)
		}
	}
	return out
}
