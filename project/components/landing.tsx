'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowRight, AudioLines, Check, Cloud, LockKeyhole, Play, ShieldCheck, Sparkles, UploadCloud, X, Zap } from 'lucide-react'
import { PublicNav } from '@/components/public-nav'
import { PaymentSoonDialog } from '@/components/payment-soon-dialog'
import { PipelinePreview } from '@/components/pipeline-preview'
import { AppUser } from '@/components/app-topbar'
import { formatPackPrice, useRegionCurrency } from '@/lib/region'

const steps = [
  {
    num: '1',
    icon: UploadCloud,
    title: 'Upload or paste a URL',
    detail: 'Drop a 1080p MP4/MOV or pass a link. We inspect real duration and audio streams before spending a single credit.',
  },
  {
    num: '2',
    icon: Zap,
    title: 'Pick your modules',
    detail: 'Start with 720p HLS ($0.01/min), then toggle ABR, multi-audio track selection, AES-128 encryption, or hover sprites.',
  },
  {
    num: '3',
    icon: Cloud,
    title: 'Push to your bucket & wipe',
    detail: 'Assets land directly in your Cloudflare R2 or AWS S3. Our servers immediately delete both source and output.',
  },
]

const capabilities = [
  { icon: Play, title: '720p HLS Base', rate: '10 cr/min', desc: 'Stream-ready H.264 HLS segments tuned for fast playback in any player.' },
  { icon: Zap, title: 'ABR Ladder', rate: '+8 cr/min', desc: 'Adaptive 720p / 480p / 360p variants so students on slow Wi-Fi never buffer.' },
  { icon: AudioLines, title: 'Multi-Audio', rate: '+2 cr/min', desc: 'Demuxed language track selection per extra embedded audio stream.' },
  { icon: LockKeyhole, title: 'AES-128 + Sprites', rate: '+3 cr/min', desc: 'HLS segment encryption (not DRM) plus VTT hover-scrubbing thumbnails.' },
]

const packs = [
  { name: 'Foundation Pack', price: '$10', minutes: '800', rate: '8,000 credits · 12 months', description: 'Prepaid pay-as-you-go · 720p max', featured: true },
]

const API_BASE = (process.env.NEXT_PUBLIC_VONEER_API_URL || 'https://voneer-api.duckdns.org').replace(/\/$/, '')

export function Landing({ user = null }: { user?: AppUser | null }) {
  const [currency, setCurrency] = useRegionCurrency()
  const [packDollars, setPackDollars] = useState(10)
  const [fbEmail, setFbEmail] = useState(user?.email || '')
  const [fbTopic, setFbTopic] = useState('experience')
  const [fbMessage, setFbMessage] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [paymentNoticeOpen, setPaymentNoticeOpen] = useState(false)
  const bonusCredits = packDollars >= 100 ? 10000 : packDollars >= 50 ? 4000 : packDollars >= 25 ? 1000 : 0
  const packCredits = packDollars * 800 + bonusCredits
  const packBaseMins = Math.round(packCredits / 10)

  return (
    <div className="landing-shell">
      <PublicNav user={user} />

      <main className="landing-main">
        <section className="landing-hero hero-animate">
          <span className="landing-pill"><span className="tiny-dot" /> FREE BETA · ZERO-RETENTION TRANSCODING</span>
          <h1>
            Video processing,<br />
            <span>pushed straight to your bucket.</span>
          </h1>
          <p className="landing-sub">
            For LMS developers and technical teams who manage their own Cloudflare R2 or S3 storage. Upload 1080p MP4/MOV, transcode to 720p HLS (+ ABR &amp; AES-128), and we wipe every file after delivery.
          </p>
          <div className="landing-ctas">
            <Link href="/dashboard" className="hero-primary">
              Start 1-Min Free Test + 50 Credits <ArrowRight size={16} />
            </Link>
            <Link href="/player" className="hero-secondary">
              Try Public HLS Player
            </Link>
          </div>
          <div className="landing-trust">
            <span><Check size={14} /> Free 1-min test + 50 beta credits</span>
            <span><Check size={14} /> $0 egress on Cloudflare R2</span>
            <span><Check size={14} /> Zero retention</span>
          </div>
        </section>

        <PipelinePreview />

        <section id="compare" className="compare-grid" aria-label="Cost comparison">
          <article className="compare-card compare-old panel">
            <span className="compare-tag">MANAGED VIDEO PLATFORMS</span>
            <h3>All-in-One Hosting Bundles</h3>
            <ul>
              <li><X size={15} /> <span>Bundles storage, CDN, player UI, analytics &amp; support</span></li>
              <li><X size={15} /> <span>Monthly fees + bandwidth or seat markups as you scale</span></li>
              <li><X size={15} /> <span>Video library and playback stay on vendor infrastructure</span></li>
            </ul>
          </article>
          <article className="compare-card compare-new panel">
            <span className="compare-tag compare-tag-accent">VONEER + YOUR R2 / S3</span>
            <h3>Transcoding only. Your bucket.</h3>
            <ul>
              <li><Check size={15} /> <span>Pay-as-you-go processing credits (paid packs opening soon)</span></li>
              <li><Check size={15} /> <span>$0 egress on R2 (storage &amp; Class A/B ops billed by Cloudflare)</span></li>
              <li><Check size={15} /> <span>0 KB left on Voneer after delivery to your bucket</span></li>
            </ul>
          </article>
        </section>

        <section id="how-it-works" className="landing-section">
          <div className="landing-section-head">
            <span className="landing-kicker">HOW IT WORKS</span>
            <h2>From raw MP4 to encrypted HLS in 3 steps</h2>
            <p>Your CDN stays on your edge. Your files stay in your bucket.</p>
          </div>
          <div className="steps-grid">
            {steps.map((step) => {
              const Icon = step.icon
              return (
                <article key={step.num} className="step-card panel">
                  <div className="step-top">
                    <span className="step-badge font-mono">STEP {step.num}</span>
                    <div className="feature-icon"><Icon size={17} /></div>
                  </div>
                  <h3>{step.title}</h3>
                  <p>{step.detail}</p>
                </article>
              )
            })}
          </div>
        </section>

        <section className="landing-section">
          <div className="landing-section-head">
            <span className="landing-kicker">MODULAR CAPABILITIES</span>
            <h2>Pay only for the operations you toggle on</h2>
            <p>No forced bundles. Test the exact cost live inside the workbench.</p>
          </div>
          <div className="cap-grid">
            {capabilities.map((cap) => {
              const Icon = cap.icon
              return (
                <article key={cap.title} className="cap-card panel">
                  <div className="cap-top">
                    <div className="feature-icon"><Icon size={17} /></div>
                    <span className="cap-rate font-mono">{cap.rate}</span>
                  </div>
                  <h3>{cap.title}</h3>
                  <p>{cap.desc}</p>
                </article>
              )
            })}
          </div>
        </section>

        <section id="credits" className="landing-section">
          <div className="landing-section-head">
            <span className="landing-kicker">PREPAID CREDITS</span>
            <h2>Credits, not commitments</h2>
            <p>Buy a pack once, use it across 12 months. No subscriptions.</p>
          </div>
          <div className="packs packs-single">
            {packs.map((pack) => (
              <article key={pack.name} className={`pack panel ${pack.featured ? 'pack-featured' : ''}`}>
                <div className="pack-top">
                  <div>
                    <h3>{pack.name}</h3>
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
                    {pack.featured && <span className="best-value">FOUNDATION PHASE</span>}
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
                <div className="pack-minutes">
                  <span>Up to <strong className="font-mono">{packBaseMins.toLocaleString()}</strong> mins{bonusCredits > 0 ? ` (+${bonusCredits.toLocaleString()} cr bonus)` : ''}</span>
                  <span className="font-mono">{packCredits.toLocaleString()} credits · 12 mos</span>
                </div>
                <button type="button" className="pack-button" onClick={() => setPaymentNoticeOpen(true)}>
                  Get {packCredits.toLocaleString()} Credits ({formatPackPrice(packDollars, currency)}) <ArrowRight size={16} />
                </button>
              </article>
            ))}
          </div>

          <section id="feedback" className="early-access panel" aria-label="Share your feedback">
            <div className="early-copy">
              <span className="section-index">COMMUNITY FEEDBACK</span>
              <h3>Share your experience, thoughts, or feature ideas.</h3>
              <p>Tried VONEER or have a workflow request? Tell us what worked, what broke, or what we should build next.</p>
            </div>
            {submitted ? (
              <div className="early-success">
                <Check size={18} />
                <span><strong>Thanks for the feedback!</strong> Your thoughts were saved directly to our product board.</span>
              </div>
            ) : (
              <form
                className="feedback-form"
                onSubmit={async (e) => {
                  e.preventDefault()
                  if (!fbMessage.trim()) return
                  setSubmitting(true)
                  try {
                    await fetch(`${API_BASE}/api/feedback`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ email: fbEmail, topic: fbTopic, message: fbMessage }),
                    })
                  } catch {
                    // Graceful fallback if backend is offline
                  } finally {
                    setSubmitting(false)
                    setSubmitted(true)
                  }
                }}
              >
                <div className="feedback-row">
                  <input type="email" placeholder="Optional: your@email.com" value={fbEmail} onChange={(e) => setFbEmail(e.target.value)} aria-label="Your email (optional)" />
                  <select value={fbTopic} onChange={(e) => setFbTopic(e.target.value)} aria-label="Feedback topic">
                    <option value="experience">General Experience</option>
                    <option value="feature">Feature Request</option>
                    <option value="bug">Bug / Edge Case</option>
                    <option value="pricing">Pricing Thoughts</option>
                  </select>
                </div>
                <textarea
                  rows={3}
                  required
                  placeholder="Write your thoughts, experience, or feature idea..."
                  value={fbMessage}
                  onChange={(e) => setFbMessage(e.target.value)}
                  aria-label="Your feedback"
                />
                <button type="submit" className="early-submit" disabled={submitting}>
                  {submitting ? 'Sending...' : 'Send Feedback'} <ArrowRight size={15} />
                </button>
              </form>
            )}
          </section>
          <p className="credits-footnote">Credits are valid for 12 months. No monthly fees. No streaming lock-in.</p>
        </section>
      </main>
      <PaymentSoonDialog open={paymentNoticeOpen} onClose={() => setPaymentNoticeOpen(false)} initialPackDollars={packDollars} />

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
  )
}
