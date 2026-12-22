import Link from 'next/link'
import { RefreshCw, ShieldCheck } from 'lucide-react'
import { auth } from '@/auth'
import { PublicNav } from '@/components/public-nav'

export default async function RefundsPage() {
  const session = await auth()
  const user = session?.user ?? null

  return (
    <div className="landing-shell">
      <PublicNav user={user} />

      <main className="landing-main">
        <section className="landing-hero hero-animate">
          <span className="landing-pill"><span className="tiny-dot" /> BILLING POLICY</span>
          <h1>
            Refunds &amp; Cancellations<span className="accent-text">.</span>
          </h1>
          <p className="landing-sub">
            Clear, no-surprise rules for prepaid VONEER credit packs.
          </p>
        </section>

        <section className="setup-stack">
          <article className="setup-card panel">
            <div className="setup-head">
              <span className="section-index">1 · NO SUBSCRIPTIONS</span>
              <RefreshCw size={17} />
            </div>
            <h2>Cancellations</h2>
            <p>
              VONEER does not use recurring subscriptions or automatic monthly renewals. All credit packs (₹930 / $10 to ₹9,300 / $100) are one-time prepaid purchases valid for 12 months, so there is nothing to cancel.
            </p>
          </article>

          <article className="setup-card panel">
            <h2>2. Automatic Credit Refunds on Failed Jobs</h2>
            <p>
              When you submit a video, credits are temporarily held. If a job fails due to a platform or worker error, held credits are automatically returned to your wallet balance immediately.
            </p>
          </article>

          <article className="setup-card panel">
            <h2>3. Unused Credit Pack Refunds</h2>
            <p>
              If you purchased a credit pack by mistake and have not consumed any credits from that pack, you may request a full refund within <strong>7 days</strong> of purchase by emailing{' '}
              <a href="mailto:adityakatyal8899@gmail.com" className="text-link">
                adityakatyal8899@gmail.com
              </a>{' '}
              with your Receipt ID from your <Link href="/profile" className="text-link">Profile</Link>. Approved refunds are processed back to the original payment method within 5–7 business days.
            </p>
          </article>

          <article className="setup-card panel">
            <h2>4. Consumed Credits</h2>
            <p>
              Credits already consumed by completed transcoding jobs are non-refundable, as compute resources have already been utilized and outputs delivered. We provide a free 1-minute test + 50 bonus credits on signup so you can verify output quality before purchasing.
            </p>
          </article>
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
  )
}
