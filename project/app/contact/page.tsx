import Link from 'next/link'
import { Mail, MapPin, ShieldCheck } from 'lucide-react'
import { auth } from '@/auth'
import { PublicNav } from '@/components/public-nav'

export default async function ContactPage() {
  const session = await auth()
  const user = session?.user ?? null

  return (
    <div className="landing-shell">
      <PublicNav user={user} />

      <main className="landing-main">
        <section className="landing-hero hero-animate">
          <span className="landing-pill"><span className="tiny-dot" /> SUPPORT &amp; BILLING</span>
          <h1>
            Contact Us<span className="accent-text">.</span>
          </h1>
          <p className="landing-sub">
            Reach out for billing questions, credit pack support, or technical help with your HLS transcoding setup.
          </p>
        </section>

        <section className="setup-stack">
          <article className="setup-card panel">
            <div className="setup-head">
              <span className="section-index">EMAIL SUPPORT</span>
              <Mail size={17} />
            </div>
            <h2>Direct Support</h2>
            <p>
              For payment receipts, refund inquiries, or technical troubleshooting, email us at{' '}
              <a href="mailto:adityakatyal8899@gmail.com" className="text-link">
                adityakatyal8899@gmail.com
              </a>
              . We respond to all support requests within 1–2 business days.
            </p>
          </article>

          <article className="setup-card panel">
            <div className="setup-head">
              <span className="section-index">OPERATING DETAILS</span>
              <MapPin size={17} />
            </div>
            <h2>Merchant &amp; Service Information</h2>
            <p>
              <strong>Service:</strong> VONEER — Zero-Retention Cloud Video Transcoding (MP4/MOV to HLS, ABR, Multi-Audio &amp; AES-128 packaging).
            </p>
            <p>
              <strong>Operated by:</strong> Aditya Katyal (VONEER), India.
            </p>
            <p>
              <strong>Account Portal:</strong> Signed-in users can view live wallet balances, jobs, and downloadable transaction receipts anytime under{' '}
              <Link href="/profile" className="text-link">Profile</Link>.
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
