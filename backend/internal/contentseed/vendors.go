package contentseed

// Vendors returns demo directory entries.
//
// These are SYNTHETIC placeholder listings for the exhibition. They are not real
// businesses, they are not scraped from any portal, and officially_verified is
// hard-coded to 0 by the seeder. Before any real launch they must be replaced
// with data transcribed from an official published list, with that source
// recorded in source_url.
func Vendors() []Vendor {
	const demoSource = "https://emitra.rajasthan.gov.in" // source of the *category*, not of these records
	return []Vendor{
		{StateCode: "RJ", Name: "Notary (sample listing) — Civil Lines", Kind: "notary", District: "Jaipur",
			AddressEN: "Sample address, Civil Lines, Jaipur", AddressHI: "नमूना पता, सिविल लाइंस, जयपुर",
			Phone: "", Hours: "10:00–17:00, Mon–Sat", LicenceNo: "",
			SourceURL: demoSource, VerifiedAt: "2026-12-01"},
		{StateCode: "RJ", Name: "Notary (sample listing) — Kota", Kind: "notary", District: "Kota",
			AddressEN: "Sample address, near Collectorate, Kota", AddressHI: "नमूना पता, कलेक्ट्रेट के पास, कोटा",
			Phone: "", Hours: "10:00–17:00, Mon–Sat",
			SourceURL: demoSource, VerifiedAt: "2026-12-01"},
		{StateCode: "RJ", Name: "Stamp vendor (sample listing) — Treasury Road", Kind: "stamp_vendor", District: "Jaipur",
			AddressEN: "Sample address, Treasury Road, Jaipur", AddressHI: "नमूना पता, ट्रेजरी रोड, जयपुर",
			Hours: "10:00–18:00, Mon–Sat", SourceURL: demoSource, VerifiedAt: "2026-12-01"},
		{StateCode: "RJ", Name: "e-Mitra kiosk (sample listing) — Talwandi", Kind: "emitra_kiosk", District: "Kota",
			AddressEN: "Sample address, Talwandi, Kota", AddressHI: "नमूना पता, तलवंडी, कोटा",
			Hours: "09:00–19:00, Mon–Sat", SourceURL: demoSource, VerifiedAt: "2026-12-01"},
		{StateCode: "RJ", Name: "CSC centre (sample listing) — Udaipur", Kind: "csc", District: "Udaipur",
			AddressEN: "Sample address, Sector 4, Udaipur", AddressHI: "नमूना पता, सेक्टर 4, उदयपुर",
			Hours: "10:00–18:00, Mon–Sat", SourceURL: demoSource, VerifiedAt: "2026-12-01"},
		{StateCode: "RJ", Name: "e-Mitra kiosk (sample listing) — Jodhpur", Kind: "emitra_kiosk", District: "Jodhpur",
			AddressEN: "Sample address, Mandore Road, Jodhpur", AddressHI: "नमूना पता, मंडोर रोड, जोधपुर",
			Hours: "09:00–19:00, Mon–Sat", SourceURL: demoSource, VerifiedAt: "2026-12-01"},
	}
}

// Allowlist is the fixed list of government domains used by CyberShield.
func Allowlist() []AllowEntry {
	return []AllowEntry{
		{Domain: "gov.in", NoteEN: "Indian government domain", NoteHI: "भारतीय सरकारी डोमेन"},
		{Domain: "nic.in", NoteEN: "National Informatics Centre", NoteHI: "राष्ट्रीय सूचना विज्ञान केंद्र"},
		{Domain: "rajasthan.gov.in", NoteEN: "Rajasthan state government", NoteHI: "राजस्थान राज्य सरकार"},
		{Domain: "india.gov.in", NoteEN: "National portal of India", NoteHI: "भारत का राष्ट्रीय पोर्टल"},
		{Domain: "uidai.gov.in", NoteEN: "Aadhaar (UIDAI)", NoteHI: "आधार (UIDAI)"},
		{Domain: "digilocker.gov.in", NoteEN: "DigiLocker", NoteHI: "डिजिलॉकर"},
		{Domain: "cybercrime.gov.in", NoteEN: "National cybercrime reporting", NoteHI: "राष्ट्रीय साइबर अपराध रिपोर्टिंग"},
		{Domain: "scholarships.gov.in", NoteEN: "National Scholarship Portal", NoteHI: "राष्ट्रीय छात्रवृत्ति पोर्टल"},
		{Domain: "pmkisan.gov.in", NoteEN: "PM-KISAN", NoteHI: "पीएम-किसान"},
		{Domain: "pmjay.gov.in", NoteEN: "Ayushman Bharat", NoteHI: "आयुष्मान भारत"},
		{Domain: "nsp.gov.in", NoteEN: "Scholarships", NoteHI: "छात्रवृत्ति"},
		{Domain: "epfindia.gov.in", NoteEN: "Employees' Provident Fund", NoteHI: "कर्मचारी भविष्य निधि"},
		{Domain: "incometax.gov.in", NoteEN: "Income Tax Department", NoteHI: "आयकर विभाग"},
		{Domain: "passportindia.gov.in", NoteEN: "Passport Seva", NoteHI: "पासपोर्ट सेवा"},
		{Domain: "apnakhata.rajasthan.gov.in", NoteEN: "Rajasthan land records", NoteHI: "राजस्थान भूमि अभिलेख"},
		{Domain: "janaadhaar.rajasthan.gov.in", NoteEN: "Jan Aadhaar", NoteHI: "जन आधार"},
		{Domain: "sso.rajasthan.gov.in", NoteEN: "Rajasthan single sign-on", NoteHI: "राजस्थान सिंगल साइन-ऑन"},
		{Domain: "emitra.rajasthan.gov.in", NoteEN: "e-Mitra service portal", NoteHI: "ई-मित्र सेवा पोर्टल"},
		{Domain: "food.rajasthan.gov.in", NoteEN: "Rajasthan food & civil supplies", NoteHI: "राजस्थान खाद्य एवं नागरिक आपूर्ति"},
		{Domain: "sje.rajasthan.gov.in", NoteEN: "Social Justice & Empowerment", NoteHI: "सामाजिक न्याय एवं अधिकारिता"},
		{Domain: "rajkisan.rajasthan.gov.in", NoteEN: "Rajasthan farmer portal", NoteHI: "राजस्थान किसान पोर्टल"},
		{Domain: "nalogin.rajasthan.gov.in", NoteEN: "Notary services (if published)", NoteHI: "नोटरी सेवाएँ (यदि प्रकाशित)"},
	}
}
