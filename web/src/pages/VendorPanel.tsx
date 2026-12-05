import { ProviderPanel } from '../components/ProviderPanel'
import { useI18n } from '../lib/i18n'

export default function VendorPanel() {
  const { pick } = useI18n()
  return (
    <ProviderPanel
      eyebrow={pick('Vendor role', 'विक्रेता भूमिका')}
      title={pick('Vendor panel', 'विक्रेता पैनल')}
      description={pick(
        'Keep your stamp vendor or kiosk details current so people can find you. Charging more than the official fee is a complaint people can report, so publish honest hours and charges.',
        'अपने स्टाम्प विक्रेता या कियोस्क का विवरण अद्यतन रखें ताकि लोग आपको खोज सकें। आधिकारिक शुल्क से अधिक लेना शिकायत का आधार है, इसलिए ईमानदार समय और शुल्क बताएँ।',
      )}
    />
  )
}
