import { ProviderPanel } from '../components/ProviderPanel'
import { useI18n } from '../lib/i18n'

export default function NotaryPanel() {
  const { pick } = useI18n()
  return (
    <ProviderPanel
      eyebrow={pick('Notary role', 'नोटरी भूमिका')}
      title={pick('Notary panel', 'नोटरी पैनल')}
      description={pick(
        'Keep your directory entry accurate. This panel does not let you notarise, sign or certify a document — a notary does that in person, and this application has no authority over it.',
        'अपनी निर्देशिका प्रविष्टि सही रखें। यह पैनल आपको दस्तावेज़ नोटरीकृत, हस्ताक्षरित या प्रमाणित करने की अनुमति नहीं देता — नोटरी यह व्यक्तिगत रूप से करता है, और इस एप्लिकेशन का इस पर कोई अधिकार नहीं।',
      )}
    />
  )
}
