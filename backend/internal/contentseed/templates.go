package contentseed

// Templates returns 6 document templates.
//
// Two languages are stored separately rather than translated at render time:
// machine translation of a legal notice would introduce errors nobody reviewed.
// Placeholders use {{snake_case}} and are validated server-side from the
// template_variables table, so the browser cannot skip a required field.
//
// legal_review_status is set to 'approved' by the seeder for the demo. In a real
// deployment that column is flipped only by a reviewer with legal authority,
// and until then the API refuses to render the template.
func Templates() []Template {
	const rv = "legal reviewer (demo pack)"
	const vd = "2026-12-01"
	return []Template{
		{
			Slug: "consumer-complaint", Kind: "complaint",
			TitleEN: "Consumer Complaint Notice", TitleHI: "उपभोक्ता शिकायत सूचना",
			DescEN: "A first written notice to a seller or service provider asking for a refund, replacement or repair under consumer protection law.",
			DescHI: "उपभोक्ता संरक्षण कानून के तहत विक्रेता या सेवा प्रदाता को धनवापसी, बदलाव या मरम्मत के लिए पहली लिखित सूचना।",
			ReviewedBy: rv, VerifiedAt: vd,
			BodyEN: `# Consumer Complaint Notice

**Date:** {{date}}

**To:**
{{opposite_party_name}}
{{opposite_party_address}}

**From:**
{{your_name}}
{{your_address}}
Contact: {{your_phone}}

**Subject:** Written complaint regarding {{product_or_service}} purchased on {{purchase_date}} for {{amount}}

Dear Sir/Madam,

1. I purchased {{product_or_service}} from you on {{purchase_date}} for a consideration of {{amount}}. The invoice / reference number is {{invoice_number}}.

2. The defect or deficiency I experienced is as follows: {{complaint_details}}

3. I informed you on {{first_complaint_date}} and the response received was: {{response_received}}

4. I request one of the following remedies: {{remedy_requested}}.

5. Please treat this as a formal notice. Kindly resolve the matter within **{{response_days}} days** of receipt of this letter.

6. If the matter is not resolved, I may approach the appropriate Consumer Commission or forum under the Consumer Protection Act, 2019 and the rules made under it, and I will rely on this notice and its acknowledgements.

Yours sincerely,

{{your_name}}
Place: {{place}}

**Enclosures:** copy of invoice, copy of previous correspondence (if any), photographs of the defect (if any).`,
			BodyHI: `# उपभोक्ता शिकायत सूचना

**दिनांक:** {{date}}

**सेवा में:**
{{opposite_party_name}}
{{opposite_party_address}}

**प्रेषक:**
{{your_name}}
{{your_address}}
संपर्क: {{your_phone}}

**विषय:** {{purchase_date}} को {{amount}} में खरीदे गए {{product_or_service}} के संबंध में लिखित शिकायत

महोदय/महोदया,

1. मैंने {{purchase_date}} को आपसे {{product_or_service}} {{amount}} में खरीदा। बीजक / संदर्भ संख्या {{invoice_number}} है।

2. जो त्रुटि या कमी हुई वह इस प्रकार है: {{complaint_details}}

3. मैंने {{first_complaint_date}} को आपको सूचित किया और प्राप्त उत्तर था: {{response_received}}

4. मैं निम्नलिखित में से एक उपाय चाहता/चाहती हूँ: {{remedy_requested}}।

5. कृपया इसे औपचारिक सूचना मानें। इस पत्र की प्राप्ति से **{{response_days}} दिन** के भीतर मामले का समाधान करने की कृपा करें।

6. यदि मामला हल नहीं होता है, तो मैं उपभोक्ता संरक्षण अधिनियम, 2019 और उसके अंतर्गत बने नियमों के तहत उपयुक्त उपभोक्ता आयोग या मंच के समक्ष जा सकता/सकती हूँ, और इस सूचना तथा इसकी प्राप्ति-रसीदों पर भरोसा करूँगा/करूँगी।

भवदीय,

{{your_name}}
स्थान: {{place}}

**संलग्न:** बीजक की प्रतिलिपि, पूर्व पत्राचार की प्रतिलिपि (यदि हो), त्रुटि की तस्वीरें (यदि हों)।`,
			AttestationEN: "Sign each page yourself and send the notice by a method that gives you proof of delivery (registered post, speed post or courier receipt). Keep the receipt. This template is a starting point drafted for a demo; a legal reviewer should check it against your facts before you rely on it.",
			AttestationHI: "हर पृष्ठ पर स्वयं हस्ताक्षर करें और सूचना ऐसे माध्यम से भेजें जिसकी प्राप्ति-रसीद मिले (रजिस्टर्ड पोस्ट, स्पीड पोस्ट या कूरियर रसीद)। रसीद सहेजें। यह टेम्पलेट एक डेमो के लिए बनाया गया प्रारंभिक मसौदा है; भरोसा करने से पहले कानूनी समीक्षक से अपने तथ्यों के अनुसार इसे जाँच लें।",
			StampEN: "No stamp paper is usually required to send a notice. If you later file before a Commission, court-fees or stamp duty may apply — confirm the current amount with the Commission's registry.",
			StampHI: "सूचना भेजने के लिए सामान्यतः स्टाम्प पेपर आवश्यक नहीं होता। यदि बाद में आयोग के समक्ष वाद दायर करते हैं, तो कोर्ट-फीस या स्टाम्प शुल्क लग सकता है — वर्तमान राशि आयोग के रजिस्ट्री से पुष्टि करें।",
			Variables: []Variable{
				{Name: "date", LabelEN: "Date of this notice", LabelHI: "इस सूचना की तिथि", Type: "date", Required: true},
				{Name: "your_name", LabelEN: "Your full name", LabelHI: "आपका पूरा नाम", Type: "text", Required: true},
				{Name: "your_address", LabelEN: "Your address", LabelHI: "आपका पता", Type: "textarea", Required: true},
				{Name: "your_phone", LabelEN: "Your phone number", LabelHI: "आपका फ़ोन नंबर", Type: "text", Required: true},
				{Name: "opposite_party_name", LabelEN: "Seller / service provider name", LabelHI: "विक्रेता / सेवा प्रदाता का नाम", Type: "text", Required: true},
				{Name: "opposite_party_address", LabelEN: "Seller / provider address", LabelHI: "विक्रेता / प्रदाता का पता", Type: "textarea", Required: true},
				{Name: "product_or_service", LabelEN: "Product or service", LabelHI: "उत्पाद या सेवा", Type: "text", Required: true},
				{Name: "purchase_date", LabelEN: "Purchase date", LabelHI: "खरीद की तिथि", Type: "date", Required: true},
				{Name: "amount", LabelEN: "Amount paid", LabelHI: "भुगतान की गई राशि", Type: "text", Required: true},
				{Name: "invoice_number", LabelEN: "Invoice / reference number", LabelHI: "बीजक / संदर्भ संख्या", Type: "text", Required: true,
					HelpEN: "If you do not have one, write the mode of payment and the date.", HelpHI: "यदि नहीं है तो भुगतान का माध्यम और तिथि लिखें।"},
				{Name: "complaint_details", LabelEN: "What went wrong", LabelHI: "क्या गड़बड़ हुई", Type: "textarea", Required: true},
				{Name: "first_complaint_date", LabelEN: "Date you first complained", LabelHI: "जिस तिथि को पहली शिकायत की", Type: "date", Required: true},
				{Name: "response_received", LabelEN: "What they replied", LabelHI: "उनका उत्तर क्या था", Type: "textarea", Required: true,
					HelpEN: "Write \"no reply received\" if they were silent.", HelpHI: "यदि कोई उत्तर नहीं आया तो \"कोई उत्तर नहीं मिला\" लिखें।"},
				{Name: "remedy_requested", LabelEN: "What you want (refund / replacement / repair)", LabelHI: "आप क्या चाहते हैं (धनवापसी / बदलाव / मरम्मत)", Type: "enum", Required: true,
					Options: []string{"Refund / धनवापसी", "Replacement / बदलाव", "Repair / मरम्मत", "Compensation / मुआवज़ा"}},
				{Name: "response_days", LabelEN: "Days given to respond", LabelHI: "उत्तर के लिए दिए गए दिन", Type: "number", Required: true,
					HelpEN: "15 days is a common starting point; pick what your facts need.", HelpHI: "15 दिन सामान्य शुरुआत है; अपने तथ्यों के अनुसार चुनें।"},
				{Name: "place", LabelEN: "Place", LabelHI: "स्थान", Type: "text", Required: true},
			},
		},
		{
			Slug: "rti-application", Kind: "application",
			TitleEN: "RTI Application", TitleHI: "सूचना का अधिकार आवेदन",
			DescEN: "A request for information from a public authority under the Right to Information Act, 2005.",
			DescHI: "सूचना का अधिकार अधिनियम, 2005 के तहत लोक प्राधिकरण से सूचना का अनुरोध।",
			ReviewedBy: rv, VerifiedAt: vd,
			BodyEN: `# Application under the Right to Information Act, 2005

**Date:** {{date}}

**To:**
The Public Information Officer
{{public_authority_name}}
{{public_authority_address}}

**From:**
{{your_name}}
{{your_address}}
Contact: {{your_phone}} / {{your_email}}

**Subject:** Request for information under Section 6 of the Right to Information Act, 2005

Sir/Madam,

1. I, {{your_name}}, am a citizen of India and request the following information:

{{information_requested}}

2. Period to which the information relates: {{information_period}}

3. Format in which I request the information: {{preferred_format}}

4. My application fee is enclosed by: {{fee_mode}}. I understand the fee is as prescribed under the rules, and that further charges for copies may be payable.

5. If any part of this request relates to another public authority, please transfer it under Section 6(3) within five days and inform me.

6. I am enclosing my identity and address proof as required for the request to be processed: {{id_proof_description}}

Please provide the information within 30 days, or within 48 hours where the information concerns the life or liberty of a person.

Yours sincerely,

{{your_name}}
Place: {{place}}`,
			BodyHI: `# सूचना का अधिकार अधिनियम, 2005 के अंतर्गत आवेदन

**दिनांक:** {{date}}

**सेवा में:**
लोक सूचना अधिकारी
{{public_authority_name}}
{{public_authority_address}}

**प्रेषक:**
{{your_name}}
{{your_address}}
संपर्क: {{your_phone}} / {{your_email}}

**विषय:** सूचना का अधिकार अधिनियम, 2005 की धारा 6 के अंतर्गत सूचना का अनुरोध

महोदय/महोदया,

1. मैं, {{your_name}}, भारत का नागरिक हूँ और निम्नलिखित सूचना का अनुरोध करता/करती हूँ:

{{information_requested}}

2. सूचना किस अवधि से संबंधित है: {{information_period}}

3. सूचना किस रूप में चाहिए: {{preferred_format}}

4. मेरा आवेदन शुल्क इस प्रकार संलग्न है: {{fee_mode}}। मैं समझता/समझती हूँ कि शुल्क नियमों के अनुसार है और प्रतियों पर अतिरिक्त शुल्क देय हो सकता है।

5. यदि इस अनुरोध का कोई भाग किसी अन्य लोक प्राधिकरण से संबंधित है, तो कृपया धारा 6(3) के अंतर्गत पाँच दिनों में स्थानांतरित करें और मुझे सूचित करें।

6. आवेदन के निस्तारण हेतु आवश्यक पहचान और पता प्रमाण संलग्न है: {{id_proof_description}}

कृपया सूचना 30 दिनों में, तथा किसी व्यक्ति के जीवन या स्वतंत्रता से संबंधित सूचना होने पर 48 घंटों में उपलब्ध कराएँ।

भवदीय,

{{your_name}}
स्थान: {{place}}`,
			AttestationEN: "An RTI application needs no design and no stamp paper. Keep the acknowledgement or postal proof — it is your evidence of the 30-day clock. This template is a demo draft; a reviewer should check it before use.",
			AttestationHI: "आरटीआई आवेदन के लिए कोई विशेष प्रारूप या स्टाम्प पेपर आवश्यक नहीं। पावती या डाक प्रमाण सहेजें — यही 30 दिन की गणना का आधार है। यह टेम्पलेट डेमो मसौदा है; उपयोग से पहले समीक्षक से जाँच लें।",
			StampEN: "Only the prescribed application fee is payable. Do not pay any agent a large sum to \"apply on your behalf\".",
			StampHI: "केवल निर्धारित आवेदन शुल्क देय है। किसी एजेंट को \"आपकी ओर से आवेदन\" के नाम पर बड़ी राशि न दें।",
			Variables: []Variable{
				{Name: "date", LabelEN: "Application date", LabelHI: "आवेदन की तिथि", Type: "date", Required: true},
				{Name: "public_authority_name", LabelEN: "Public authority name", LabelHI: "लोक प्राधिकरण का नाम", Type: "text", Required: true},
				{Name: "public_authority_address", LabelEN: "Public authority address", LabelHI: "लोक प्राधिकरण का पता", Type: "textarea", Required: true},
				{Name: "your_name", LabelEN: "Your full name", LabelHI: "आपका पूरा नाम", Type: "text", Required: true},
				{Name: "your_address", LabelEN: "Your address", LabelHI: "आपका पता", Type: "textarea", Required: true},
				{Name: "your_phone", LabelEN: "Your phone number", LabelHI: "आपका फ़ोन नंबर", Type: "text", Required: true},
				{Name: "your_email", LabelEN: "Your email (optional)", LabelHI: "आपका ईमेल (वैकल्पिक)", Type: "text", Required: false},
				{Name: "information_requested", LabelEN: "Information you are requesting", LabelHI: "आप कौन-सी सूचना चाहते हैं", Type: "textarea", Required: true,
					HelpEN: "Be specific: which files, which period, which office.", HelpHI: "स्पष्ट लिखें: कौन-सी फ़ाइलें, कौन-सी अवधि, कौन-सा कार्यालय।"},
				{Name: "information_period", LabelEN: "Period the information relates to", LabelHI: "सूचना की संबंधित अवधि", Type: "text", Required: true},
				{Name: "preferred_format", LabelEN: "Preferred format", LabelHI: "पसंदीदा रूप", Type: "enum", Required: true,
					Options: []string{"Photocopy / छायाप्रति", "Electronic copy / इलेक्ट्रॉनिक प्रति", "Inspection / निरीक्षण"}},
				{Name: "fee_mode", LabelEN: "How the fee is enclosed", LabelHI: "शुल्क कैसे संलग्न है", Type: "text", Required: true,
					HelpEN: "Court fee stamp, IPO, DD or online reference.", HelpHI: "कोर्ट फीस स्टाम्प, आईपीओ, डीडी या ऑनलाइन संदर्भ।"},
				{Name: "id_proof_description", LabelEN: "Identity proof enclosed", LabelHI: "संलग्न पहचान प्रमाण", Type: "text", Required: true},
				{Name: "place", LabelEN: "Place", LabelHI: "स्थान", Type: "text", Required: true},
			},
		},
		{
			Slug: "police-complaint", Kind: "complaint",
			TitleEN: "Written Police Complaint", TitleHI: "लिखित पुलिस शिकायत",
			DescEN: "A written complaint for a police station, to create a record of what happened and what you are asking for.",
			DescHI: "थाने के लिए लिखित शिकायत, जिससे घटना और आपकी माँग का रिकॉर्ड बने।",
			ReviewedBy: rv, VerifiedAt: vd,
			BodyEN: `# Written Complaint

**Date:** {{date}}

**To:**
The Station House Officer
{{police_station_name}}
{{police_station_address}}

**Complainant:**
{{your_name}}
{{your_address}}
Contact: {{your_phone}}

**Subject:** Written complaint regarding {{incident_type}} on {{incident_date}}

Respected Sir/Madam,

1. I wish to lodge a written complaint about the following incident.

2. **Date and time of incident:** {{incident_date}}, approximately {{incident_time}}
3. **Place of incident:** {{incident_place}}
4. **Persons involved:** {{persons_involved}}
5. **Facts:** {{incident_description}}
6. **Witnesses, if any:** {{witnesses}}
7. **Loss or injury:** {{loss_or_injury}}
8. **Evidence available:** {{evidence_available}}

I request that this complaint be registered and that I be given a copy of the acknowledgement (FIR copy or complaint receipt, as applicable) with its number.

I understand that if the police do not register the complaint, I may pursue the remedies available under the law, including approaching a superior officer or a court.

Yours sincerely,

{{your_name}}
Place: {{place}}

*Enclosures: {{enclosures}}*`,
			BodyHI: `# लिखित शिकायत

**दिनांक:** {{date}}

**सेवा में:**
थाना प्रभारी
{{police_station_name}}
{{police_station_address}}

**शिकायतकर्ता:**
{{your_name}}
{{your_address}}
संपर्क: {{your_phone}}

**विषय:** {{incident_date}} की घटना के संबंध में लिखित शिकायत

आदरणीय महोदय/महोदया,

1. मैं निम्नलिखित घटना के बारे में लिखित शिकायत दर्ज करना चाहता/चाहती हूँ।

2. **घटना की तिथि व समय:** {{incident_date}}, लगभग {{incident_time}}
3. **घटना का स्थान:** {{incident_place}}
4. **शामिल व्यक्ति:** {{persons_involved}}
5. **तथ्य:** {{incident_description}}
6. **गवाह (यदि हों):** {{witnesses}}
7. **हानि या चोट:** {{loss_or_injury}}
8. **उपलब्ध साक्ष्य:** {{evidence_available}}

अनुरोध है कि यह शिकायत दर्ज की जाए और मुझे पावती (लागू होने पर एफआईआर प्रति या शिकायत रसीद) उसके क्रमांक के साथ दी जाए।

मैं समझता/समझती हूँ कि यदि पुलिस शिकायत दर्ज नहीं करती, तो मैं कानून के अंतर्गत उपलब्ध उपायों को अपना सकता/सकती हूँ, जिसमें वरिष्ठ अधिकारी या न्यायालय से संपर्क शामिल है।

भवदीय,

{{your_name}}
स्थान: {{place}}

*संलग्न: {{enclosures}}*`,
			AttestationEN: "Submit two copies and ask for a receipt with a stamp or number on your copy. Nothing in this app files a complaint for you; you must hand it in yourself or through an authorised channel.",
			AttestationHI: "दो प्रतियाँ जमा करें और अपनी प्रति पर मुहर या क्रमांक के साथ रसीद माँगें। यह ऐप आपकी ओर से कोई शिकायत दर्ज नहीं करता; आपको स्वयं या अधिकृत माध्यम से जमा करनी होगी।",
			StampEN: "No stamp paper is normally required for a complaint at a police station.",
			StampHI: "थाने में शिकायत के लिए सामान्यतः स्टाम्प पेपर आवश्यक नहीं।",
			Variables: []Variable{
				{Name: "date", LabelEN: "Date of writing", LabelHI: "लिखने की तिथि", Type: "date", Required: true},
				{Name: "police_station_name", LabelEN: "Police station name", LabelHI: "थाने का नाम", Type: "text", Required: true},
				{Name: "police_station_address", LabelEN: "Police station address / district", LabelHI: "थाने का पता / ज़िला", Type: "text", Required: true},
				{Name: "your_name", LabelEN: "Your full name", LabelHI: "आपका पूरा नाम", Type: "text", Required: true},
				{Name: "your_address", LabelEN: "Your address", LabelHI: "आपका पता", Type: "textarea", Required: true},
				{Name: "your_phone", LabelEN: "Your phone number", LabelHI: "आपका फ़ोन नंबर", Type: "text", Required: true},
				{Name: "incident_type", LabelEN: "Type of incident", LabelHI: "घटना का प्रकार", Type: "text", Required: true},
				{Name: "incident_date", LabelEN: "Date of incident", LabelHI: "घटना की तिथि", Type: "date", Required: true},
				{Name: "incident_time", LabelEN: "Approximate time", LabelHI: "अनुमानित समय", Type: "text", Required: true},
				{Name: "incident_place", LabelEN: "Place of incident", LabelHI: "घटना का स्थान", Type: "text", Required: true},
				{Name: "persons_involved", LabelEN: "Persons involved", LabelHI: "शामिल व्यक्ति", Type: "textarea", Required: true},
				{Name: "incident_description", LabelEN: "What happened", LabelHI: "क्या हुआ", Type: "textarea", Required: true},
				{Name: "witnesses", LabelEN: "Witnesses", LabelHI: "गवाह", Type: "textarea", Required: false},
				{Name: "loss_or_injury", LabelEN: "Loss or injury", LabelHI: "हानि या चोट", Type: "textarea", Required: true},
				{Name: "evidence_available", LabelEN: "Evidence you can provide", LabelHI: "आप जो साक्ष्य दे सकते हैं", Type: "textarea", Required: false},
				{Name: "enclosures", LabelEN: "List of enclosures", LabelHI: "संलग्न दस्तावेज़ों की सूची", Type: "text", Required: false},
				{Name: "place", LabelEN: "Place", LabelHI: "स्थान", Type: "text", Required: true},
			},
		},
		{
			Slug: "leave-and-licence-rent-notice", Kind: "notice",
			TitleEN: "Tenant Rent Demand Notice", TitleHI: "किरायेदार को किराया माँग सूचना",
			DescEN: "A written demand to a tenant for unpaid rent. It records what is owed and gives a deadline before further steps.",
			DescHI: "बकाया किराए के लिए किरायेदार को लिखित माँग। इसमें बकाया और आगे की कार्रवाई से पहले की समय-सीमा दर्ज होती है।",
			ReviewedBy: rv, VerifiedAt: vd,
			BodyEN: `# Demand Notice for Unpaid Rent

**Date:** {{date}}

**To:**
{{tenant_name}}
{{rented_premises_address}}

**From:**
{{your_name}}
{{your_address}}
Contact: {{your_phone}}

**Subject:** Demand for unpaid rent of {{amount_due}} for {{rented_premises_address}}

Dear {{tenant_name}},

1. Under the tenancy arrangement recorded in the rent agreement dated {{agreement_date}}, the monthly rent for the premises is {{monthly_rent}}.

2. Rent for the following months is unpaid: {{unpaid_periods}}. As on {{date}}, the total amount due is {{amount_due}}, calculated as follows: {{calculation}}

3. You have not responded to my earlier reminders of {{earlier_reminder_dates}}.

4. I therefore call upon you to pay {{amount_due}} within **{{notice_days}} days** of receiving this notice, by {{payment_method}}.

5. If the amount is not paid, I may take further steps available under the law and the rent agreement, including termination of the tenancy and approaching the competent authority or court. In that case I will rely on this notice, the rent agreement and the record of payments.

6. This notice also requests you to confirm in writing any genuine dispute about the amount, with details, within the same period.

Yours sincerely,

{{your_name}}
Place: {{place}}

*Enclosures: rent agreement copy, bank statement or rent receipts showing unpaid months.*`,
			BodyHI: `# बकाया किराए के लिए माँग सूचना

**दिनांक:** {{date}}

**सेवा में:**
{{tenant_name}}
{{rented_premises_address}}

**प्रेषक:**
{{your_name}}
{{your_address}}
संपर्क: {{your_phone}}

**विषय:** {{rented_premises_address}} के लिए {{amount_due}} बकाया किराए की माँग

प्रिय {{tenant_name}},

1. {{agreement_date}} की किराया संधि के अनुसार परिसर का मासिक किराया {{monthly_rent}} है।

2. निम्न माह का किराया बाकी है: {{unpaid_periods}}। {{date}} तक कुल देय राशि {{amount_due}} है, जिसकी गणना इस प्रकार है: {{calculation}}

3. आपने मेरी पूर्व सूचनाओं {{earlier_reminder_dates}} का कोई उत्तर नहीं दिया।

4. अतः आपसे अनुरोध है कि यह सूचना मिलने के **{{notice_days}} दिन** के भीतर {{payment_method}} द्वारा {{amount_due}} का भुगतान करें।

5. यदि राशि नहीं चुकाई जाती, तो मैं कानून और किराया संधि के अंतर्गत आगे की कार्रवाई कर सकता/सकती हूँ, जिसमें किरायेदारी समाप्त करना और सक्षम प्राधिकरण या न्यायालय में जाना शामिल है। उस स्थिति में मैं इस सूचना, किराया संधि और भुगतान रिकॉर्ड पर भरोसा करूँगा/करूँगी।

6. यह सूचना आपसे यह भी अनुरोध करती है कि राशि के संबंध में कोई वास्तविक विवाद हो तो उसी अवधि में विवरण सहित लिखित रूप में बताएँ।

भवदीय,

{{your_name}}
स्थान: {{place}}

*संलग्न: किराया संधि की प्रतिलिपि, बैंक विवरण या किराया रसीदें जो बकाया माह दर्शाती हैं।*`,
			AttestationEN: "Send by a method with proof of delivery and keep the receipt. Rent laws and eviction procedure differ by state and by the size of the town; a genuine legal question here needs a qualified lawyer, not a generated letter.",
			AttestationHI: "प्राप्ति-प्रमाण वाले माध्यम से भेजें और रसीद सहेजें। किराया कानून और बेदखली की प्रक्रिया राज्य तथा शहर के आकार के अनुसार भिन्न होती है; यहाँ वास्तविक कानूनी प्रश्न के लिए योग्य वकील आवश्यक है, जनरेट किया गया पत्र नहीं।",
			StampEN: "A demand notice itself does not need stamp paper. A rent agreement usually does, and the amount depends on the term and rent — check with the Sub-Registrar.",
			StampHI: "माँग सूचना के लिए स्टाम्प पेपर आवश्यक नहीं। किराया संधि पर सामान्यतः आवश्यक होता है, और राशि अवधि व किराए पर निर्भर है — सब-रजिस्ट्रार से पुष्टि करें।",
			Variables: []Variable{
				{Name: "date", LabelEN: "Date of notice", LabelHI: "सूचना की तिथि", Type: "date", Required: true},
				{Name: "tenant_name", LabelEN: "Tenant name", LabelHI: "किरायेदार का नाम", Type: "text", Required: true},
				{Name: "rented_premises_address", LabelEN: "Rented premises address", LabelHI: "किराए के परिसर का पता", Type: "textarea", Required: true},
				{Name: "your_name", LabelEN: "Your full name (landlord)", LabelHI: "आपका पूरा नाम (मकान मालिक)", Type: "text", Required: true},
				{Name: "your_address", LabelEN: "Your address", LabelHI: "आपका पता", Type: "textarea", Required: true},
				{Name: "your_phone", LabelEN: "Your phone number", LabelHI: "आपका फ़ोन नंबर", Type: "text", Required: true},
				{Name: "agreement_date", LabelEN: "Rent agreement date", LabelHI: "किराया संधि की तिथि", Type: "date", Required: true},
				{Name: "monthly_rent", LabelEN: "Monthly rent", LabelHI: "मासिक किराया", Type: "text", Required: true},
				{Name: "unpaid_periods", LabelEN: "Unpaid months", LabelHI: "बकाया माह", Type: "text", Required: true},
				{Name: "amount_due", LabelEN: "Total amount due", LabelHI: "कुल देय राशि", Type: "text", Required: true},
				{Name: "calculation", LabelEN: "How the total is calculated", LabelHI: "कुल राशि की गणना कैसे हुई", Type: "textarea", Required: true},
				{Name: "earlier_reminder_dates", LabelEN: "Dates of earlier reminders", LabelHI: "पूर्व सूचनाओं की तिथियाँ", Type: "text", Required: false},
				{Name: "notice_days", LabelEN: "Days given to pay", LabelHI: "भुगतान के लिए दिए गए दिन", Type: "number", Required: true},
				{Name: "payment_method", LabelEN: "How to pay", LabelHI: "भुगतान कैसे करें", Type: "text", Required: true},
				{Name: "place", LabelEN: "Place", LabelHI: "स्थान", Type: "text", Required: true},
			},
		},
		{
			Slug: "affidavit-general", Kind: "affidavit",
			TitleEN: "General Affidavit (Self-Declaration)", TitleHI: "सामान्य शपथ पत्र (स्वघोषणा)",
			DescEN: "A sworn statement of facts for a specific purpose, to be signed before a notary or the authorised officer.",
			DescHI: "किसी विशेष प्रयोजन के लिए तथ्यों का शपथ पत्र, जिस पर नोटरी या अधिकृत अधिकारी के समक्ष हस्ताक्षर होते हैं।",
			ReviewedBy: rv, VerifiedAt: vd,
			BodyEN: `# Affidavit

**In the matter of:** {{purpose}}

I, **{{your_name}}**, aged {{your_age}} years, son/daughter/wife of {{parent_spouse_name}}, residing at {{your_address}}, do hereby solemnly affirm and state on oath as follows:

1. That I am the deponent in this affidavit and am competent to swear it.

2. That the facts stated below are true to the best of my knowledge and belief: {{facts_to_depose}}

3. That I make this affidavit for the purpose of {{purpose}}, and for no other purpose.

4. That no part of this affidavit is false and nothing material has been concealed from it.

5. That I understand that a false statement in an affidavit may have legal consequences for me.

**Deponent**

Signature: ____________________________
Name: {{your_name}}
Date: {{date}}
Place: {{place}}

**Verification**

Verified at {{place}} on {{date}} that the contents of the above affidavit are true and correct to my knowledge and belief, and that nothing material has been concealed.

Deponent's signature: ____________________________

---
*To be completed in the presence of the attesting officer:*

Sworn before me on {{date}} at {{place}}.

Notary / Authorised Officer: ____________________________
Registration / Licence No.: ____________________________`,
			BodyHI: `# शपथ पत्र

**प्रयोजन:** {{purpose}}

मैं, **{{your_name}}**, आयु {{your_age}} वर्ष, पुत्र/पुत्री/पत्नी {{parent_spouse_name}}, निवासी {{your_address}}, शपथपूर्वक घोषित करता/करती हूँ कि:

1. मैं इस शपथ पत्र का शपथकर्ता हूँ और इसे शपथ लेने के लिए सक्षम हूँ।

2. नीचे लिखे तथ्य मेरी जानकारी और विश्वास के अनुसार सत्य हैं: {{facts_to_depose}}

3. मैं यह शपथ पत्र {{purpose}} के प्रयोजन से बना रहा/रही हूँ, किसी अन्य प्रयोजन से नहीं।

4. इस शपथ पत्र का कोई भाग असत्य नहीं है और कोई महत्वपूर्ण तथ्य छिपाया नहीं गया है।

5. मैं समझता/समझती हूँ कि शपथ पत्र में असत्य कथन के मेरे लिए कानूनी परिणाम हो सकते हैं।

**शपथकर्ता**

हस्ताक्षर: ____________________________
नाम: {{your_name}}
दिनांक: {{date}}
स्थान: {{place}}

**सत्यापन**

मैं {{place}} में {{date}} को सत्यापित करता/करती हूँ कि उपरोक्त शपथ पत्र की विषय-वस्तु मेरी जानकारी और विश्वास के अनुसार सत्य एवं सही है और कोई महत्वपूर्ण तथ्य छिपाया नहीं गया है।

शपथकर्ता के हस्ताक्षर: ____________________________

---
*सत्यापनकर्ता अधिकारी की उपस्थिति में भरें:*

मेरे समक्ष {{date}} को {{place}} में शपथ ली गई।

नोटरी / अधिकृत अधिकारी: ____________________________
पंजीकरण / लाइसेंस संख्या: ____________________________`,
			AttestationEN: "This app cannot notarise anything. The affidavit only becomes a sworn document when you sign it before a notary or the officer the receiving office accepts, in their presence. Check whether your receiving office needs a specific format or stamp value before you pay for stamp paper.",
			AttestationHI: "यह ऐप किसी दस्तावेज़ को नोटरीकृत नहीं कर सकता। शपथ पत्र तभी शपथ-बद्ध दस्तावेज़ बनता है जब आप उसे नोटरी या स्वीकार्य अधिकारी के समक्ष, उनकी उपस्थिति में हस्ताक्षरित करते हैं। स्टाम्प पेपर खरीदने से पहले जाँचें कि संबंधित कार्यालय कोई विशेष प्रारूप या स्टाम्प मूल्य माँगता है या नहीं।",
			StampEN: "Affidavits are usually typed on stamp paper of a value the receiving office specifies, and notarised. The value varies by purpose and state — confirm it before buying. A blank stamp paper is not a valid affidavit.",
			StampHI: "शपथ पत्र सामान्यतः संबंधित कार्यालय द्वारा निर्धारित मूल्य के स्टाम्प पेपर पर टाइप होकर नोटरीकृत होता है। मूल्य प्रयोजन और राज्य के अनुसार बदलता है — खरीदने से पहले पुष्टि करें। खाली स्टाम्प पेपर वैध शपथ पत्र नहीं होता।",
			Variables: []Variable{
				{Name: "purpose", LabelEN: "Purpose of the affidavit", LabelHI: "शपथ पत्र का प्रयोजन", Type: "text", Required: true,
					HelpEN: "For example: name change, address proof, lost document declaration.", HelpHI: "उदाहरण: नाम परिवर्तन, पता प्रमाण, खोए दस्तावेज़ की घोषणा।"},
				{Name: "your_name", LabelEN: "Your full name", LabelHI: "आपका पूरा नाम", Type: "text", Required: true},
				{Name: "your_age", LabelEN: "Your age", LabelHI: "आपकी आयु", Type: "number", Required: true},
				{Name: "parent_spouse_name", LabelEN: "Father's / husband's name", LabelHI: "पिता / पति का नाम", Type: "text", Required: true},
				{Name: "your_address", LabelEN: "Your address", LabelHI: "आपका पता", Type: "textarea", Required: true},
				{Name: "facts_to_depose", LabelEN: "Facts you are declaring", LabelHI: "जो तथ्य आप घोषित कर रहे हैं", Type: "textarea", Required: true,
					HelpEN: "Write numbered facts, one per line. Only state what you can prove.", HelpHI: "क्रमांकित तथ्य लिखें, प्रति पंक्ति एक। केवल वही लिखें जो साबित कर सकें।"},
				{Name: "date", LabelEN: "Date", LabelHI: "दिनांक", Type: "date", Required: true},
				{Name: "place", LabelEN: "Place", LabelHI: "स्थान", Type: "text", Required: true},
			},
		},
		{
			Slug: "grievance-officer-letter", Kind: "application",
			TitleEN: "Grievance Letter to a Department", TitleHI: "विभाग को शिकायत पत्र",
			DescEN: "A letter to a department's grievance officer about a pending application or a service problem.",
			DescHI: "लंबित आवेदन या सेवा समस्या के बारे में विभाग के शिकायत अधिकारी को पत्र।",
			ReviewedBy: rv, VerifiedAt: vd,
			BodyEN: `# Grievance Letter

**Date:** {{date}}

**To:**
{{officer_designation}}
{{department_name}}
{{office_address}}

**From:**
{{your_name}}
{{your_address}}
Contact: {{your_phone}}

**Subject:** Grievance regarding application {{application_reference}} submitted on {{application_date}}

Sir/Madam,

1. I applied for **{{service_name}}** on {{application_date}} at {{office_or_portal}}, and my application reference is {{application_reference}}.

2. At the time of applying, I was informed the service would be completed in about {{promised_timeline}}. The current status shown to me is: {{current_status}}.

3. I have followed up on {{followup_dates}} through {{followup_channel}}, but the matter is still pending.

4. The problem I am facing is: {{grievance_details}}

5. I request that:
   - the status of my application be confirmed in writing; and
   - the service be completed, or the specific reason for delay be communicated to me.

6. Kindly treat this as a grievance under the department's grievance mechanism. If it cannot be resolved at your level, please forward it to the appropriate appellate or grievance authority and inform me of the reference number.

Yours sincerely,

{{your_name}}
Place: {{place}}

*Enclosures: application acknowledgement / receipt, identity proof, previous follow-up correspondence.*`,
			BodyHI: `# शिकायत पत्र

**दिनांक:** {{date}}

**सेवा में:**
{{officer_designation}}
{{department_name}}
{{office_address}}

**प्रेषक:**
{{your_name}}
{{your_address}}
संपर्क: {{your_phone}}

**विषय:** {{application_date}} को जमा आवेदन {{application_reference}} के संबंध में शिकायत

महोदय/महोदया,

1. मैंने {{application_date}} को {{office_or_portal}} पर **{{service_name}}** के लिए आवेदन किया, और मेरा आवेदन संदर्भ {{application_reference}} है।

2. आवेदन के समय बताया गया था कि सेवा लगभग {{promised_timeline}} में पूरी हो जाएगी। मुझे दिखाई जा रही वर्तमान स्थिति है: {{current_status}}।

3. मैंने {{followup_dates}} को {{followup_channel}} के माध्यम से अनुसरण किया, पर मामला अभी लंबित है।

4. मेरी समस्या यह है: {{grievance_details}}

5. मेरा अनुरोध है कि:
   - मेरे आवेदन की स्थिति लिखित रूप से बताई जाए; तथा
   - सेवा पूरी की जाए, या देरी का विशिष्ट कारण मुझे बताया जाए।

6. कृपया इसे विभाग की शिकायत व्यवस्था के अंतर्गत शिकायत मानें। यदि आपके स्तर पर समाधान संभव न हो, तो कृपया इसे उपयुक्त अपीलीय या शिकायत प्राधिकरण को अग्रेषित करें और मुझे संदर्भ संख्या बताएँ।

भवदीय,

{{your_name}}
स्थान: {{place}}

*संलग्न: आवेदन पावती / रसीद, पहचान प्रमाण, पूर्व अनुसरण पत्राचार।*`,
			AttestationEN: "Attach the acknowledgement you received when you applied. Without a reference number, a grievance is much harder to trace — if you never got one, say so clearly in the letter.",
			AttestationHI: "आवेदन करते समय मिली पावती संलग्न करें। संदर्भ संख्या के बिना शिकायत का पता लगाना कठिन होता है — यदि कभी नहीं मिली, तो पत्र में स्पष्ट लिखें।",
			StampEN: "No stamp paper is required for a grievance letter.",
			StampHI: "शिकायत पत्र के लिए स्टाम्प पेपर आवश्यक नहीं।",
			Variables: []Variable{
				{Name: "date", LabelEN: "Letter date", LabelHI: "पत्र की तिथि", Type: "date", Required: true},
				{Name: "officer_designation", LabelEN: "Officer designation", LabelHI: "अधिकारी का पदनाम", Type: "text", Required: true,
					HelpEN: "Grievance Officer, Tehsildar, Block Development Officer, etc.", HelpHI: "शिकायत अधिकारी, तहसीलदार, खंड विकास अधिकारी आदि।"},
				{Name: "department_name", LabelEN: "Department name", LabelHI: "विभाग का नाम", Type: "text", Required: true},
				{Name: "office_address", LabelEN: "Office address", LabelHI: "कार्यालय का पता", Type: "textarea", Required: true},
				{Name: "your_name", LabelEN: "Your full name", LabelHI: "आपका पूरा नाम", Type: "text", Required: true},
				{Name: "your_address", LabelEN: "Your address", LabelHI: "आपका पता", Type: "textarea", Required: true},
				{Name: "your_phone", LabelEN: "Your phone number", LabelHI: "आपका फ़ोन नंबर", Type: "text", Required: true},
				{Name: "service_name", LabelEN: "Service applied for", LabelHI: "जिस सेवा के लिए आवेदन किया", Type: "text", Required: true},
				{Name: "application_date", LabelEN: "Date you applied", LabelHI: "आवेदन की तिथि", Type: "date", Required: true},
				{Name: "office_or_portal", LabelEN: "Where you applied", LabelHI: "कहाँ आवेदन किया", Type: "text", Required: true},
				{Name: "application_reference", LabelEN: "Application / transaction ID", LabelHI: "आवेदन / ट्रांज़ैक्शन आईडी", Type: "text", Required: true},
				{Name: "promised_timeline", LabelEN: "Timeline you were told", LabelHI: "जो समय-सीमा बताई गई थी", Type: "text", Required: true},
				{Name: "current_status", LabelEN: "Current status shown", LabelHI: "दिखाई जा रही वर्तमान स्थिति", Type: "text", Required: true},
				{Name: "followup_dates", LabelEN: "Dates you followed up", LabelHI: "जिन तिथियों पर अनुसरण किया", Type: "text", Required: false},
				{Name: "followup_channel", LabelEN: "How you followed up", LabelHI: "कैसे अनुसरण किया", Type: "text", Required: false},
				{Name: "grievance_details", LabelEN: "Describe the problem", LabelHI: "समस्या का विवरण", Type: "textarea", Required: true},
				{Name: "place", LabelEN: "Place", LabelHI: "स्थान", Type: "text", Required: true},
			},
		},
	}
}
