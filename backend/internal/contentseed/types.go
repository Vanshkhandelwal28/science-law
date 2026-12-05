// Package contentseed holds the synthetic, exhibition-ready Rajasthan content.
//
// Every record carries a source URL, a "verified on" date and a reviewer. The
// store refuses to insert anything without them (see store.SeedContent), so an
// unverified fee can never reach a citizen's screen.
//
// NONE of this is legal advice, and none of it should be treated as current:
// it is dated demo content, and the UI shows the date on every card.
package contentseed

// Version is stored in the meta table so the UI can say which content pack is loaded.
const Version = "demo-2026.12"

type State struct {
	Code, NameEN, NameHI     string
	SSOURL                   string
	PortalURL, PortalName    string
	VerifiedAt               string
}

type Step struct {
	TitleEN, TitleHI   string
	DetailEN, DetailHI string
	TipEN, TipHI       string
	OfficialURL        string
}

type RequiredDoc struct {
	NameEN, NameHI               string
	Requirement                  string // mandatory | conditional | optional
	NotesEN, NotesHI             string
}

type Rejection struct {
	ReasonEN, ReasonHI, FixEN, FixHI string
}

type Service struct {
	StateCode, Slug                  string
	NameEN, NameHI                   string
	SummaryEN, SummaryHI             string
	Category                         string
	DepartmentEN, DepartmentHI       string
	OfficialURL, Channel             string
	FeeEN, FeeHI                     string
	DaysMin, DaysMax, ValidityMonths int
	SourceURL, VerifiedAt, ReviewedBy string
	Steps                            []Step
	Documents                        []RequiredDoc
	Rejections                       []Rejection
}

type Vendor struct {
	StateCode, Name, Kind, District      string
	AddressEN, AddressHI, Phone, Hours   string
	LicenceNo, SourceURL, VerifiedAt     string
}

type Rule struct {
	Field, Op, ValueJSON string
	LabelEN, LabelHI     string
	Hard                 bool
}

type Scheme struct {
	Slug, Level, StateCode string
	NameEN, NameHI         string
	DescEN, DescHI         string
	BenefitEN, BenefitHI   string
	Category               string
	OfficialURL, ApplyURL  string
	Helpline               string
	DocumentsEN, DocumentsHI string
	SourceURL, VerifiedAt, ReviewedBy string
	Rules                  []Rule
}

type Variable struct {
	Name, LabelEN, LabelHI, Type string
	Required                     bool
	Options                      []string
	HelpEN, HelpHI               string
}

type Template struct {
	Slug, Kind                     string
	TitleEN, TitleHI               string
	DescEN, DescHI                 string
	BodyEN, BodyHI                 string
	AttestationEN, AttestationHI   string
	StampEN, StampHI               string
	ReviewedBy, VerifiedAt         string
	Variables                      []Variable
}

type KnowledgeItem struct {
	Topic, Lang, Title, Body string
	SourceURL, LawRef        string
	VerifiedAt               string
}

type AllowEntry struct {
	Domain, NoteEN, NoteHI string
}
