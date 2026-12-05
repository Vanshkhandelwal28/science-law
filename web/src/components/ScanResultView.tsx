import { useI18n } from '../lib/i18n'
import type { ScanResult } from '../lib/types'
import { Alert, Badge, Card, CardBody, CardHeader, Facts, Mono } from './ui'

// One shared renderer for every CyberShield result. The wording rules live
// here so no page can accidentally say "safe":
//   no_indicators_found = we looked and found nothing, which is not the same
//   as "this is safe". The verdict badge, the summary and the limitations
//   paragraph are always shown together.

const VERDICT_TONE: Record<string, 'green' | 'amber' | 'red' | 'neutral' | 'violet'> = {
  no_indicators_found: 'green',
  low: 'amber',
  medium: 'amber',
  high: 'red',
  critical: 'red',
  unknown: 'neutral',
}

export function VerdictBadge({ verdict }: { verdict: string }) {
  const { pick } = useI18n()
  const label: Record<string, [string, string]> = {
    no_indicators_found: ['No indicators found', 'कोई संकेत नहीं मिला'],
    low: ['Low risk indicators', 'कम जोखिम के संकेत'],
    medium: ['Medium risk indicators', 'मध्यम जोखिम के संकेत'],
    high: ['High risk indicators', 'उच्च जोखिम के संकेत'],
    critical: ['Critical risk', 'गंभीर जोखिम'],
    unknown: ['Not enough information', 'पर्याप्त जानकारी नहीं'],
  }
  const pair = label[verdict] ?? [verdict, verdict]
  return <Badge tone={VERDICT_TONE[verdict] ?? 'neutral'}>{pick(pair[0], pair[1])}</Badge>
}

export function ScanResultView({ result }: { result: ScanResult }) {
  const { pick, lang } = useI18n()
  const facts = Object.entries(result.facts ?? {}).filter(([, v]) => v !== '')
  const actions = (lang === 'hi' ? result.actions_hi : result.actions_en) ?? []

  return (
    <Card>
      <CardHeader
        title={pick('Scan result', 'स्कैन परिणाम')}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <VerdictBadge verdict={result.verdict} />
            <span className="text-xs text-slate-500">
              {pick('Risk score', 'जोखिम स्कोर')}: {result.risk_score}/100
            </span>
          </span>
        }
      />
      <CardBody className="space-y-5">
        <p className="text-sm leading-relaxed text-slate-800">{pick(result.summary_en, result.summary_hi)}</p>

        {result.indicators.length > 0 ? (
          <div>
            <h3 className="mb-2 text-sm font-semibold text-slate-900">{pick('What we noticed', 'हमने क्या देखा')}</h3>
            <ul className="space-y-2">
              {result.indicators.map((ind, i) => (
                <li key={`${ind.code}-${i}`} className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium text-slate-900">{pick(ind.title_en, ind.title_hi)}</p>
                    <Badge tone={ind.weight >= 45 ? 'red' : ind.weight >= 20 ? 'amber' : 'neutral'}>
                      {ind.weight > 0 ? `+${ind.weight}` : pick('info', 'जानकारी')}
                    </Badge>
                  </div>
                  {ind.detail_en || ind.detail_hi ? (
                    <p className="mt-1 text-sm text-slate-600">{pick(ind.detail_en ?? '', ind.detail_hi ?? '')}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {actions.length > 0 ? (
          <div>
            <h3 className="mb-2 text-sm font-semibold text-slate-900">{pick('What you should do', 'आपको क्या करना चाहिए')}</h3>
            <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-700">
              {actions.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ol>
          </div>
        ) : null}

        {facts.length > 0 ? (
          <div>
            <h3 className="mb-2 text-sm font-semibold text-slate-900">{pick('Technical details', 'तकनीकी विवरण')}</h3>
            <Facts
              items={facts.map(([k, v]) => ({
                label: <span className="normal-case">{k.replace(/_/g, ' ')}</span>,
                value: k.includes('sha256') ? <Mono>{v}</Mono> : v,
              }))}
            />
          </div>
        ) : null}

        {result.unavailable && result.unavailable.length > 0 ? (
          <Alert tone="warning" title={pick('Not checked on this computer', 'इस कंप्यूटर पर जाँचा नहीं गया')}>
            <p>
              {pick(
                'These checks could not run, so the result above does not include them:',
                'ये जाँचें नहीं चल सकीं, इसलिए ऊपर का परिणाम इन्हें शामिल नहीं करता:',
              )}{' '}
              {result.unavailable.join(', ')}.
            </p>
          </Alert>
        ) : null}

        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            {pick('What this check cannot tell you', 'यह जाँच क्या नहीं बता सकती')}
          </p>
          <p className="mt-1 text-sm text-slate-700">{pick(result.limitations_en, result.limitations_hi)}</p>
        </div>

        <p className="text-xs text-slate-500">
          {pick(
            `Checked locally. Nothing from this scan was sent to any outside service. Type: ${result.scan_type}.`,
            `स्थानीय रूप से जाँचा गया। इस स्कैन का कुछ भी किसी बाहरी सेवा को नहीं भेजा गया। प्रकार: ${result.scan_type}।`,
          )}
        </p>
      </CardBody>
    </Card>
  )
}
