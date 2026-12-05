import { useRef, useState } from 'react'
import { ScanResultView } from '../components/ScanResultView'
import { Alert, Badge, Button, Card, CardBody, CardHeader, ErrorNote, PageHeader, Spinner } from '../components/ui'
import { useI18n } from '../lib/i18n'
import { useMeta } from '../lib/meta'
import type { ScanResponse } from '../lib/types'
import { useSubmit } from '../lib/useAsync'
import { api } from '../lib/api'

// Fake document / image analysis.
//
// This is the place where a wrong claim would be most tempting and most harmful.
// The backend reports metadata signals and a hash; it never says an image is
// authentic or forged. The UI mirrors that: it shows what was found, and states
// clearly that image forensics would need tools that are not installed.

export default function ImageCheck() {
  const { pick } = useI18n()
  const { meta } = useMeta()
  const [file, setFile] = useState<File | null>(null)
  const [result, setResult] = useState<ScanResponse | null>(null)
  const { busy, error, submit } = useSubmit()
  const inputRef = useRef<HTMLInputElement>(null)
  const caps = meta?.capabilities

  const run = async () => {
    if (!file) return
    const form = new FormData()
    form.set('file', file)
    const res = await submit(() => api.upload<ScanResponse>('/cyber/scan/image', form))
    if (res) setResult(res)
  }

  return (
    <div>
      <PageHeader
        eyebrow={pick('Document and image checks', 'दस्तावेज़ और छवि जाँच')}
        title={pick('Fake document or image analysis', 'नकली दस्तावेज़ या छवि विश्लेषण')}
        description={pick(
          'See what a file actually is, whether it was re-saved or re-encoded, and whether it contains personal identifiers that should be redacted before sharing.',
          'देखें कि फ़ाइल वास्तव में क्या है, क्या उसे दोबारा सहेजा या एनकोड किया गया, और क्या उसमें व्यक्तिगत पहचान जानकारी है जिसे साझा करने से पहले हटाना चाहिए।',
        )}
      />

      <div className="mb-4">
        <Alert tone="warning" title={pick('What no tool here can prove', 'यहाँ कोई टूल क्या साबित नहीं कर सकता')}>
          <p>
            {pick(
              'A clean metadata result does not mean a document is authentic, and a re-saved file is not automatically forged. Proving forgery needs the issuing office, a forensic examiner, or the original digital signature. We will never show "genuine" for an image analysis.',
              'साफ़ मेटाडेटा का अर्थ यह नहीं कि दस्तावेज़ असली है, और दोबारा सहेजी फ़ाइल अपने आप जाली भी नहीं। जालसाज़ी साबित करने के लिए जारी करने वाला कार्यालय, फ़ॉरेंसिक विशेषज्ञ, या मूल डिजिटल हस्ताक्षर चाहिए। छवि विश्लेषण में हम कभी "असली" नहीं दिखाएँगे।',
            )}
          </p>
        </Alert>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
        <Card>
          <CardHeader
            title={pick('Choose a document image', 'दस्तावेज़ की छवि चुनें')}
            subtitle={pick('PDF, JPG, PNG, WEBP or TIFF, up to 25 MB. The file is never uploaded to the internet.', 'PDF, JPG, PNG, WEBP या TIFF, 25 MB तक। फ़ाइल इंटरनेट पर कभी अपलोड नहीं होती।')}
          />
          <CardBody className="space-y-3">
            <input
              ref={inputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.webp,.tif,.tiff"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null)
                setResult(null)
              }}
              className="block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-sm"
            />
            {file ? (
              <p className="text-xs text-slate-600">
                {file.name} · {(file.size / 1024).toFixed(0)} KB
              </p>
            ) : null}

            <div className="flex gap-2">
              <Button onClick={run} loading={busy} disabled={!file}>
                {pick('Analyse this file', 'इस फ़ाइल का विश्लेषण करें')}
              </Button>
              {file ? (
                <Button
                  variant="ghost"
                  onClick={() => {
                    setFile(null)
                    setResult(null)
                    if (inputRef.current) inputRef.current.value = ''
                  }}
                >
                  {pick('Clear', 'साफ़ करें')}
                </Button>
              ) : null}
            </div>

            {error ? <ErrorNote error={error} /> : null}

            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
              <p className="font-semibold text-slate-700">{pick('Optional tools on this computer', 'इस कंप्यूटर पर वैकल्पिक टूल')}</p>
              <ul className="mt-1 space-y-1">
                <li className="flex items-center gap-2">
                  {caps?.antivirus.available ? <Badge tone="green">{pick('Available', 'उपलब्ध')}</Badge> : <Badge tone="amber">{pick('Not available', 'उपलब्ध नहीं')}</Badge>}
                  {pick('Malware scan', 'मैलवेयर स्कैन')}
                </li>
                <li className="flex items-center gap-2">
                  {caps?.ocr.available ? <Badge tone="green">{pick('Available', 'उपलब्ध')}</Badge> : <Badge tone="amber">{pick('Not available', 'उपलब्ध नहीं')}</Badge>}
                  {pick('Text extraction (OCR)', 'पाठ निष्कर्षण (OCR)')}
                </li>
              </ul>
              <p className="mt-2">
                {pick(
                  'If a tool is missing, the result says so instead of pretending the check passed.',
                  'यदि कोई टूल नहीं है, तो परिणाम यही बताता है, जाँच पास होने का दिखावा नहीं करता।',
                )}
              </p>
            </div>
          </CardBody>
        </Card>

        <div>
          {busy && !result ? (
            <Card>
              <CardBody className="flex items-center gap-3 text-sm text-slate-600">
                <Spinner /> {pick('Reading the file…', 'फ़ाइल पढ़ी जा रही है…')}
              </CardBody>
            </Card>
          ) : result ? (
            <ScanResultView result={result.result} />
          ) : (
            <Card>
              <CardBody>
                <p className="text-sm text-slate-600">
                  {pick('Choose a file and press analyse. The result will list what was found and what could not be checked.', 'फ़ाइल चुनें और विश्लेषण दबाएँ। परिणाम बताएगा क्या मिला और क्या जाँचा नहीं जा सका।')}
                </p>
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
