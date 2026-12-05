package contentseed

// Knowledge is the offline knowledge base for the legal assistant.
//
// This is what the assistant uses when no AI provider is configured, and also
// what it uses *before* an AI provider so that basic answers keep working with
// no key, no network and no cost. Each entry is short, plain-language, and
// carries the law reference plus the date a human last checked it.
//
// The assistant must never upgrade these to case-specific advice. They are
// explanations, and the UI labels them as such.
func Knowledge() []KnowledgeItem {
	const vd = "2026-12-01"
	items := []KnowledgeItem{
		{
			Topic: "consumer", Lang: "en", Title: "What can I do if a shop refuses a refund?",
			Body: "First send a written complaint to the seller and keep proof you sent it. If there is no response, you can complain to the consumer commission that has jurisdiction for the amount claimed. Keep the bill, warranty card, payment proof and any chat messages. Complaints are normally filed within two years of the problem. You can also call the National Consumer Helpline on 1915.",
			SourceURL: "https://consumerhelpline.gov.in", LawRef: "Consumer Protection Act, 2019, s. 2(11), s. 69", VerifiedAt: vd,
		},
		{
			Topic: "consumer", Lang: "hi", Title: "दुकानदार धनवापसी से मना करे तो क्या करें?",
			Body: "पहले विक्रेता को लिखित शिकायत भेजें और उसका प्रमाण सहेजें। उत्तर न मिलने पर आप उस उपभोक्ता आयोग में शिकायत कर सकते हैं जिसका आपकी राशि के अनुसार क्षेत्राधिकार हो। बीजक, वारंटी कार्ड, भुगतान प्रमाण और चैट संदेश सहेजें। शिकायत सामान्यतः समस्या के दो वर्ष के भीतर की जाती है। आप राष्ट्रीय उपभोक्ता हेल्पलाइन 1915 पर भी कॉल कर सकते हैं।",
			SourceURL: "https://consumerhelpline.gov.in", LawRef: "उपभोक्ता संरक्षण अधिनियम, 2019, धारा 2(11), 69", VerifiedAt: vd,
		},
		{
			Topic: "rti", Lang: "en", Title: "How do I file an RTI application?",
			Body: "Write your request to the Public Information Officer of the department that holds the information. Describe the information precisely — which file, which period, which office. Pay the prescribed fee and enclose identity proof. The authority should reply within 30 days, or 48 hours if the information concerns a person's life or liberty. If you get no reply or are refused, you can file a first appeal with the appellate authority in the same department.",
			SourceURL: "https://rti.gov.in", LawRef: "Right to Information Act, 2005, s. 6, s. 7, s. 19", VerifiedAt: vd,
		},
		{
			Topic: "rti", Lang: "hi", Title: "आरटीआई आवेदन कैसे करें?",
			Body: "जिस विभाग के पास सूचना है, उसके लोक सूचना अधिकारी को लिखकर अनुरोध करें। सूचना स्पष्ट बताएँ — कौन-सी फ़ाइल, कौन-सी अवधि, कौन-सा कार्यालय। निर्धारित शुल्क दें और पहचान प्रमाण लगाएँ। प्राधिकरण को 30 दिन में, तथा किसी व्यक्ति के जीवन या स्वतंत्रता से संबंधित सूचना होने पर 48 घंटे में उत्तर देना चाहिए। उत्तर न मिलने या मना किए जाने पर आप उसी विभाग के अपीलीय अधिकारी के पास प्रथम अपील कर सकते हैं।",
			SourceURL: "https://rti.gov.in", LawRef: "सूचना का अधिकार अधिनियम, 2005, धारा 6, 7, 19", VerifiedAt: vd,
		},
		{
			Topic: "cyber", Lang: "en", Title: "Someone asked for my OTP. What should I do?",
			Body: "Never share an OTP, PIN or CVV with anyone, including someone claiming to be from a bank. If you already shared it, call your bank immediately to block the card or account, then report the incident on the national cybercrime portal or call 1930. Report quickly: the sooner a fraudulent transfer is reported, the better the chance it can be frozen. Keep screenshots and the phone numbers used.",
			SourceURL: "https://cybercrime.gov.in", LawRef: "IT Act, 2000; RBI customer-protection directions", VerifiedAt: vd,
		},
		{
			Topic: "cyber", Lang: "hi", Title: "किसी ने ओटीपी माँगा, क्या करें?",
			Body: "ओटीपी, पिन या सीवीवी किसी को भी न बताएँ — भले वह स्वयं को बैंक से बता रहा हो। यदि बता दिया है, तो तुरंत बैंक को कॉल कर कार्ड या खाता ब्लॉक कराएँ, फिर राष्ट्रीय साइबर अपराध पोर्टल पर शिकायत करें या 1930 पर कॉल करें। जल्दी शिकायत करें: धोखाधड़ी से जुड़ा हस्तांतरण जितनी जल्दी सूचित होगा, फ्रीज़ होने की संभावना उतनी बेहतर है। स्क्रीनशॉट और इस्तेमाल किए गए नंबर सहेजें।",
			SourceURL: "https://cybercrime.gov.in", LawRef: "आईटी अधिनियम, 2000; आरबीआई ग्राहक संरक्षण निर्देश", VerifiedAt: vd,
		},
		{
			Topic: "documents", Lang: "en", Title: "How do I know if a government certificate is genuine?",
			Body: "A certificate is not genuine merely because it looks right or says so on the page. Verify it through the issuing portal using the certificate's own verification reference, or ask the issuing office. Digital signature verification (for example with DigiLocker-issued documents) checks the issuer's signature. If you cannot verify it through an official channel, treat it as unverified — that is different from fake, and different from genuine.",
			SourceURL: "https://digilocker.gov.in", LawRef: "IT Act, 2000, s. 3A, s. 5", VerifiedAt: vd,
		},
		{
			Topic: "documents", Lang: "hi", Title: "सरकारी प्रमाण पत्र असली है या नहीं, कैसे जानें?",
			Body: "कोई प्रमाण पत्र केवल देखने में सही लगने या उस पर लिखे होने से असली नहीं होता। इसे जारी करने वाले पोर्टल पर प्रमाण पत्र की सत्यापन संख्या से जाँचें, या जारी करने वाले कार्यालय से पूछें। डिजिटल हस्ताक्षर सत्यापन (जैसे डिजिलॉकर से जारी दस्तावेज़ों में) जारीकर्ता के हस्ताक्षर जाँचता है। यदि आप आधिकारिक माध्यम से सत्यापित नहीं कर सकते, तो उसे असत्यापित मानें — यह नकली होने से अलग बात है, और असली होने से भी।",
			SourceURL: "https://digilocker.gov.in", LawRef: "आईटी अधिनियम, 2000, धारा 3ए, 5", VerifiedAt: vd,
		},
		{
			Topic: "notary", Lang: "en", Title: "What does a notary actually do?",
			Body: "A notary verifies that you appeared before them and signed the document in their presence. They do not verify whether the facts in the document are true, and they cannot make an illegal or false document valid. For affidavits, you usually need to buy stamp paper of the value the receiving office specifies, have the affidavit typed on it, and sign before the notary. This app cannot notarise anything.",
			SourceURL: "https://rajasthan.gov.in", LawRef: "Notaries Act, 1952", VerifiedAt: vd,
		},
		{
			Topic: "notary", Lang: "hi", Title: "नोटरी वास्तव में क्या करता है?",
			Body: "नोटरी यह सत्यापित करता है कि आप उसके समक्ष उपस्थित हुए और आपने उसकी उपस्थिति में दस्तावेज़ पर हस्ताक्षर किए। वह दस्तावेज़ में लिखे तथ्यों की सत्यता की जाँच नहीं करता, और वह किसी अवैध या झूठे दस्तावेज़ को वैध नहीं बना सकता। शपथ पत्र के लिए सामान्यतः संबंधित कार्यालय द्वारा निर्धारित मूल्य का स्टाम्प पेपर लेना, उस पर शपथ पत्र टाइप कराना और नोटरी के समक्ष हस्ताक्षर करना होता है। यह ऐप कुछ भी नोटरीकृत नहीं कर सकता।",
			SourceURL: "https://rajasthan.gov.in", LawRef: "नोटरी अधिनियम, 1952", VerifiedAt: vd,
		},
		{
			Topic: "schemes", Lang: "en", Title: "Why does a scheme finder say \"needs more information\"?",
			Body: "Eligibility depends on facts the app may not have — income slab, land size, category, age, employment status. When a rule needs an answer you have not provided, the honest result is \"needs more information\", not \"not eligible\". A positive result here is also not a guarantee: the department decides eligibility after checking your documents. Always confirm on the official scheme portal before applying.",
			SourceURL: "https://scholarships.gov.in", LawRef: "Scheme guidelines as published by the implementing department", VerifiedAt: vd,
		},
		{
			Topic: "schemes", Lang: "hi", Title: "योजना खोजक \"अधिक जानकारी चाहिए\" क्यों कहता है?",
			Body: "पात्रता उन तथ्यों पर निर्भर है जो ऐप के पास नहीं हो सकते — आय वर्ग, भूमि, वर्ग, आयु, रोजगार की स्थिति। जब किसी नियम को ऐसे उत्तर की आवश्यकता हो जो आपने नहीं दिया, तो सही परिणाम \"अधिक जानकारी चाहिए\" है, \"अपात्र\" नहीं। यहाँ सकारात्मक परिणाम भी गारंटी नहीं है: विभाग आपके दस्तावेज़ जाँचने के बाद पात्रता तय करता है। आवेदन से पहले आधिकारिक योजना पोर्टल पर पुष्टि अवश्य करें।",
			SourceURL: "https://scholarships.gov.in", LawRef: "योजना का आधिकारिक दिशानिर्देश", VerifiedAt: vd,
		},
		{
			Topic: "privacy", Lang: "en", Title: "What happens to the documents I upload here?",
			Body: "Uploads to the secure locker are encrypted on your own computer before being written to local storage, and the encryption key is derived from a passphrase only you know. Files are not sent to any external service unless you explicitly turn on a remote AI provider as an administrator. This installation has no telemetry. You can delete an item at any time, and deleting it removes the encrypted file from local storage.",
			SourceURL: "https://www.meity.gov.in", LawRef: "Digital Personal Data Protection Act, 2023; DPDP Rules, 2025", VerifiedAt: vd,
		},
		{
			Topic: "privacy", Lang: "hi", Title: "यहाँ अपलोड किए गए दस्तावेज़ों का क्या होता है?",
			Body: "सुरक्षित लॉकर में अपलोड की गई फ़ाइलें स्थानीय संग्रहण में लिखे जाने से पहले आपके ही कंप्यूटर पर एन्क्रिप्ट होती हैं, और कुंजी केवल आपके जाने हुए पासफ़्रेज़ से बनती है। जब तक व्यवस्थापक के रूप में आप कोई रिमोट एआई प्रदाता स्पष्ट रूप से चालू न करें, फ़ाइलें किसी बाहरी सेवा को नहीं भेजी जातीं। इस इंस्टॉलेशन में कोई टेलीमेट्री नहीं है। आप किसी भी समय कोई आइटम हटा सकते हैं, और हटाने पर एन्क्रिप्टेड फ़ाइल स्थानीय संग्रहण से हट जाती है।",
			SourceURL: "https://www.meity.gov.in", LawRef: "डिजिटल व्यक्तिगत डेटा संरक्षण अधिनियम, 2023; डीपीडीपी नियम, 2025", VerifiedAt: vd,
		},
	}
	return items
}
