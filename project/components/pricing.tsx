'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowRight, AudioLines, Check, HelpCircle, LockKeyhole, Play, ShieldCheck, Zap } from 'lucide-react'
import { PublicNav } from '@/components/public-nav'
import { AppUser } from '@/components/app-topbar'
import { PaymentSoonDialog } from '@/components/payment-soon-dialog'
import { formatPackPrice, useRegionCurrency } from '@/lib/region'

const modules = [
  { id: 'base', icon: Play, title: '720p HLS Base', credits: 10, desc: 'Required base output. Clean H.264 HLS segments tuned for any player.', locked: true },
  { id: 'abr', icon: Zap, title: 'ABR Ladder (720p / 480p / 360p)', credits: 8, desc: 'Three adaptive streams from one decode so viewers on slow Wi-Fi never buffer.' },
  { id: 'audio', icon: AudioLines, title: 'Extra Audio Track', credits: 2, desc: 'Per additional demuxed language track (1st track is included free).' },
  { id: 'encrypt', icon: LockKeyhole, title: 'AES-128 + VTT Hover Sprites', credits: 3, desc: 'HLS segment encryption (not hardware DRM; pair with auth-gated keys) plus hover-scrubbing thumbnails.' },
]

const rules = [
  {
    title: 'One-time pack, not a monthly trap',
    body: 'Pay $10 once and get 8,000 credits valid for 12 months. No automatic monthly charges—you only top up when your wallet runs low.',
  },
  {
    title: '800 minutes total, used at your pace',
    body: 'Use all 800 base minutes in a single weekend course launch, or spread them across 12 months. Your credits stay ready in your wallet.',
  },
  {
    title: 'Transcoding only — your own storage',
    body: 'We push your finished HLS directly to your own Cloudflare R2 (zero egress; storage and Class A/B ops billed by Cloudflare) or AWS S3 and delete everything from our servers immediately.',
  },
  {
    title: 'Only pay for successful delivery',
    body: 'We run ffprobe before processing to lock the exact credit estimate. If a platform error occurs, unused credits stay in your wallet.',
  },
]

const faqs = [
  {
    q: 'How are credits deducted?',
    a: 'A standard 720p HLS video uses 10 credits per minute, and optional modules add credits per minute as shown above. Minimum charge per job is 20 credits.',
  },
  {
    q: 'How does the free trial work?',
    a: 'Sign in with Google or GitHub to get 1 completely free test (up to 1 minute, 0 credits deducted) plus 50 bonus credits to test ABR, audio, or encryption.',
  },
  {
    q: 'Can I upload 1080p videos?',
    a: 'In our foundation phase, outputs are capped at 720p max to keep compute fast and predictable. Source uploads up to 1080p are scaled cleanly to 720p.',
  },
  {
    q: 'What happens when my 8,000 credits run out?',
    a: 'Processing pauses cleanly until you buy another $10 pack. Your existing videos in your own R2/S3 bucket keep streaming forever with zero interruption.',
  },
]

export function Pricing({ user = null }: { user?: AppUser | null }) {
  const [currency, setCurrency] = useRegionCurrency()
  const [packDollars, setPackDollars] = useState(10)
  const [minutes, setMinutes] = useState(10)
  const [abr, setAbr] = useState(true)
  const [extraAudio, setExtraAudio] = useState(false)
  const [encrypt, setEncrypt] = useState(true)
  const [paymentNoticeOpen, setPaymentNoticeOpen] = useState(false)

  const bonusCredits = packDollars >= 100 ? 10000 : packDollars >= 50 ? 4000 : packDollars >= 25 ? 1000 : 0
  const packCredits = packDollars * 800 + bonusCredits
  const packBaseMins = Math.round(packCredits / 10)
  const creditsPerMin = 10 + (abr ? 8 : 0) + (extraAudio ? 2 : 0) + (encrypt ? 3 : 0)
  const jobCredits = Math.max(20, minutes * creditsPerMin)
  const jobsPerPack = Math.floor(packCredits / jobCredits)

  return (
    <>
    <div className="landing-shell">
      <PublicNav user={user} active="pricing" />

      <main className="landing-main">
        <section className="landing-hero hero-animate">
          <span className="landing-pill"><span className="tiny-dot" /> FREE BETA · TRANSPARENT CREDIT PRICING</span>
          <h1>
            Pay-as-you-go credits.<br />
            <span>Free beta open now.</span>
          </h1>
          <p className="landing-sub">
            Start with a 1-minute free test + 50 bonus credits while payment verification completes. Prepaid credit packs (valid 12 months, no monthly auto-charge) open soon.
          </p>
        </section>

        <section className="pricing-tiers" aria-label="Foundation plans">
          <article className="pack panel">
            <div className="pack-top">
              <div>
                <h3>Free Trial</h3>
                <p>Verify quality before paying a cent</p>
              </div>
              <span className="step-badge font-mono">ON SIGNUP</span>
            </div>
            <div className="pack-price font-mono">$0<span> / free</span></div>
            <ul className="tier-list">
              <li><Check size={14} /> <span><strong>1 free test</strong> (&le;1 min video, 0 credits used)</span></li>
              <li><Check size={14} /> <span><strong>50 bonus credits</strong> (5 base mins)</span></li>
              <li><Check size={14} /> <span>Test ABR, Multi-Audio &amp; AES-128</span></li>
              <li><Check size={14} /> <span>Push directly to your R2 / S3</span></li>
            </ul>
            <Link href="/sign-in" className="pack-button">
              Start Free Test <ArrowRight size={16} />
            </Link>
          </article>

          <article className="pack panel pack-featured">
            <div className="pack-top">
              <div>
                <h3>Foundation Pack</h3>
                <p>Choose {formatPackPrice(10, currency)} to {formatPackPrice(100, currency)} · 720p max</p>
              </div>
              <div className="pack-badges">
                <button
                  type="button"
                  className="currency-switch font-mono"
                  onClick={() => setCurrency(currency === 'INR' ? 'USD' : 'INR')}
                  title="Switch display currency"
                >
                  {currency === 'INR' ? '🇮🇳 INR' : '🌐 USD'}
                </button>
                <span className="best-value">FOUNDATION PHASE</span>
              </div>
            </div>
            <div className="pack-price font-mono">{formatPackPrice(packDollars, currency)}<span> / one-time</span></div>
            <div className="pack-picker">
              <div className="pack-presets" role="group" aria-label="Preset top-up amounts">
                {[10, 25, 50, 100].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setPackDollars(amt)}
                    className={`pack-preset font-mono ${packDollars === amt ? 'pack-preset-active' : ''}`}
                  >
                    {formatPackPrice(amt, currency)}
                  </button>
                ))}
              </div>
              <input
                type="range"
                min={10}
                max={100}
                step={5}
                value={packDollars}
                onChange={(e) => setPackDollars(Number(e.target.value))}
                aria-label="Custom credit pack amount"
              />
            </div>
            <ul className="tier-list">
              <li><Check size={14} /> <span><strong>{packCredits.toLocaleString()} credits</strong> — process up to <strong>{packBaseMins.toLocaleString()} mins</strong>{bonusCredits > 0 ? ` (+${bonusCredits.toLocaleString()} cr bonus)` : ''}</span></li>
              <li><Check size={14} /> <span><strong>Valid for 12 months</strong> — no monthly auto-charge</span></li>
              <li><Check size={14} /> <span>Up to <strong>2 concurrent jobs</strong> · 720p max output</span></li>
              <li><Check size={14} /> <span>Zero retention — 0 KB kept on our servers</span></li>
            </ul>
            <button type="button" className="pack-button" onClick={() => setPaymentNoticeOpen(true)}>
              Get {packCredits.toLocaleString()} Credits ({formatPackPrice(packDollars, currency)}) <ArrowRight size={16} />
            </button>
          </article>
        </section>

        <section className="landing-section">
          <div className="landing-section-head">
            <span className="landing-kicker">WHAT YOU PAY FOR</span>
            <h2>Every credit is accounted for</h2>
            <p>Base 720p HLS is <span className="mono-inline font-mono">10 credits/min</span>. Add modules only when you need them.</p>
          </div>

          <div className="cap-grid">
            {modules.map((m) => {
              const Icon = m.icon
              return (
                <article key={m.id} className="cap-card panel">
                  <div className="cap-top">
                    <div className="feature-icon"><Icon size={17} /></div>
                    <span className="cap-rate font-mono">{m.locked ? `${m.credits} cr/min` : `+${m.credits} cr/min`}</span>
                  </div>
                  <h3>{m.title}</h3>
                  <p>{m.desc}</p>
                </article>
              )
            })}
          </div>
        </section>

        <section className="landing-section">
          <div className="calc-card panel">
            <div className="calc-left">
              <span className="section-index">INTERACTIVE CREDIT CALCULATOR</span>
              <h3>See how far one $10 pack goes</h3>
              <div className="calc-slider-row">
                <label htmlFor="calc-mins">Video length: <strong className="font-mono">{minutes} min{minutes > 1 ? 's' : ''}</strong></label>
                <input
                  id="calc-mins"
                  type="range"
                  min={1}
                  max={60}
                  value={minutes}
                  onChange={(e) => setMinutes(Number(e.target.value))}
                />
              </div>
              <div className="calc-toggles">
                <label className="calc-chip calc-chip-locked"><input type="checkbox" checked disabled /> 720p Base (10 cr/m)</label>
                <label className={`calc-chip ${abr ? 'calc-chip-on' : ''}`}>
                  <input type="checkbox" checked={abr} onChange={() => setAbr(!abr)} /> ABR Ladder (+8 cr/m)
                </label>
                <label className={`calc-chip ${extraAudio ? 'calc-chip-on' : ''}`}>
                  <input type="checkbox" checked={extraAudio} onChange={() => setExtraAudio(!extraAudio)} /> +1 Audio Track (+2 cr/m)
                </label>
                <label className={`calc-chip ${encrypt ? 'calc-chip-on' : ''}`}>
                  <input type="checkbox" checked={encrypt} onChange={() => setEncrypt(!encrypt)} /> AES-128 + Sprites (+3 cr/m)
                </label>
              </div>
            </div>
            <div className="calc-right">
              <div className="calc-stat">
                <span>COST FOR THIS VIDEO</span>
                <strong className="font-mono">{jobCredits} credits</strong>
                <small className="font-mono">{creditsPerMin} cr/min · {minutes} min</small>
              </div>
              <div className="calc-stat calc-stat-accent">
                <span>VIDEOS PER {formatPackPrice(packDollars, currency)} PACK</span>
                <strong className="font-mono">~{jobsPerPack} videos</strong>
                <small>Out of {packCredits.toLocaleString()} credits</small>
              </div>
            </div>
          </div>
        </section>

        <section className="landing-section">
          <div className="landing-section-head">
            <span className="landing-kicker">HOW THE PACK WORKS</span>
            <h2>Clear rules, zero surprises</h2>
            <p>Designed so you never pay for idle months or locked-up videos.</p>
          </div>
          <div className="compare-grid">
            {rules.map((r) => (
              <article key={r.title} className="compare-card panel">
                <h3>{r.title}</h3>
                <p className="rule-body">{r.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="landing-section">
          <div className="landing-section-head">
            <span className="landing-kicker">FAQ</span>
            <h2>Common questions</h2>
          </div>
          <div className="compare-grid">
            {faqs.map((f) => (
              <article key={f.q} className="compare-card panel">
                <div className="faq-q"><HelpCircle size={15} /> <h3>{f.q}</h3></div>
                <p className="rule-body">{f.a}</p>
              </article>
            ))}
          </div>
        </section>
      </main>

      <footer>
        <div className="footer-inner">
          <Link href="/" className="footer-brand">VONEER<span>.</span></Link>
          <div className="footer-links">
            <Link href="/contact" className="footer-terms">Contact Us</Link>
            <Link href="/terms" className="footer-terms">Terms &amp; Conditions</Link>
            <Link href="/refunds" className="footer-terms">Refunds &amp; Cancellations</Link>
          </div>
          <span className="footer-right"><ShieldCheck size={14} /> Built for zero retention</span>
        </div>
      </footer>
    </div>
    <PaymentSoonDialog open={paymentNoticeOpen} onClose={() => setPaymentNoticeOpen(false)} initialPackDollars={packDollars} />
    </>
  )
}
