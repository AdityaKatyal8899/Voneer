import Link from 'next/link'
import { ShieldCheck } from 'lucide-react'
import { auth } from '@/auth'
import { PublicNav } from '@/components/public-nav'

export default async function TermsPage() {
  const session = await auth()
  const user = session?.user ?? null

  return (
    <div className="landing-shell">
      <PublicNav user={user} active="terms" />

      <main className="landing-main">
        <section className="landing-hero hero-animate">
          <span className="landing-pill"><span className="tiny-dot" /> LEGAL &amp; USAGE TERMS</span>
          <h1>
            Terms &amp; Conditions<span className="accent-text">.</span>
          </h1>
          <p className="landing-sub">
            Plain-English rules for using VONEER&apos;s zero-retention video processing platform.
          </p>
        </section>

        <section className="setup-stack">
          <article className="setup-card panel">
            <h2>1. Zero-Retention Processing</h2>
            <p>
              VONEER is strictly a transcoding and packaging service. Uploaded source files and temporary processing artifacts are deleted immediately after delivery to your configured S3/R2 bucket. If you choose the 24h Temp ZIP option, the archive is automatically purged after 24 hours. You are solely responsible for maintaining backups of your original media.
            </p>
          </article>

          <article className="setup-card panel">
            <h2>2. Destination Credentials &amp; Security</h2>
            <p>
              Saved S3/R2 credentials are encrypted at rest using symmetric encryption. You agree to provide scoped, write-only, single-bucket credentials whenever possible. VONEER is not responsible for egress, storage, or CDN charges incurred on your own cloud provider account.
            </p>
          </article>

          <article className="setup-card panel">
            <h2>3. Credits, Free Trial &amp; Limits</h2>
            <p>
              New authenticated accounts receive 1 free test (up to 1 minute) and 50 bonus credits. Prepaid credit packs ($10 to $100) are one-time purchases valid for 12 months from purchase. Credits are non-refundable once consumed by completed jobs; if a job fails due to a platform error, held credits are automatically returned to your balance. Foundation-phase outputs are capped at 720p and up to 2 concurrent jobs per account.
            </p>
          </article>

          <article className="setup-card panel">
            <h2>4. Acceptable Use</h2>
            <p>
              You confirm that you own or hold valid distribution rights for all media submitted to VONEER. Processing illegal, abusive, or copyright-infringing material—or attempting to bypass credit limits, file-size caps, or worker timeouts—will result in immediate account suspension.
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
