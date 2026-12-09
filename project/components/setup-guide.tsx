'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowRight, Check, Cloud, Copy, LockKeyhole, ShieldCheck } from 'lucide-react'
import { PublicNav } from '@/components/public-nav'
import { AppUser } from '@/components/app-topbar'

const iamPolicy = `{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:PutObject"],
      "Resource": "arn:aws:s3:::YOUR_BUCKET_NAME/*"
    }
  ]
}`

const s3Cors = `[
  {
    "AllowedHeaders": ["*"],
    "AllowedMethods": ["GET", "HEAD"],
    "AllowedOrigins": ["https://your-app.com", "http://localhost:3000"],
    "ExposeHeaders": ["Content-Length", "Content-Range", "ETag"],
    "MaxAgeSeconds": 86400
  }
]`

const r2Cors = `[
  {
    "AllowedOrigins": ["https://your-app.com", "http://localhost:3000"],
    "AllowedMethods": ["GET", "HEAD"],
    "AllowedHeaders": ["Range", "Origin", "Accept"],
    "ExposeHeaders": ["Content-Length", "Content-Range", "ETag"],
    "MaxAgeSeconds": 86400
  }
]`

function CopyBlock({ label, code }: { label: string; code: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="code-block">
      <div className="code-head">
        <span className="font-mono">{label}</span>
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(code)
              setCopied(true)
              setTimeout(() => setCopied(false), 1800)
            } catch {
              setCopied(false)
            }
          }}
        >
          {copied ? <><Check size={13} /> Copied</> : <><Copy size={13} /> Copy</>}
        </button>
      </div>
      <pre className="font-mono">{code}</pre>
    </div>
  )
}

export function SetupGuide({ user = null }: { user?: AppUser | null }) {
  return (
    <div className="landing-shell">
      <PublicNav user={user} active="setup" />

      <main className="landing-main">
        <section className="landing-hero hero-animate">
          <span className="landing-pill"><span className="tiny-dot" /> 2-MINUTE BUCKET SETUP</span>
          <h1>
            Connect your bucket.<br />
            <span>Play streams anywhere.</span>
          </h1>
          <p className="landing-sub">
            Two quick steps so VONEER can push HLS files into your bucket securely, and your browser player can stream them without CORS errors.
          </p>
        </section>

        <section className="setup-stack">
          <article className="setup-card panel">
            <div className="setup-head">
              <span className="step-badge font-mono">STEP 1 · WRITE ACCESS</span>
              <LockKeyhole size={18} />
            </div>
            <h2>Create a write-only, single-bucket token</h2>
            <p>Never paste root or admin credentials. Scope your token strictly to uploading objects into one bucket:</p>
            <ul className="tier-list">
              <li><Check size={14} /> <span><strong>Cloudflare R2:</strong> R2 &rarr; Manage R2 API Tokens &rarr; <strong>Object Read &amp; Write</strong> &rarr; Apply to <em>Specific bucket only</em>.</span></li>
              <li><Check size={14} /> <span><strong>AWS S3:</strong> IAM &rarr; Create User &rarr; Attach inline policy below (only <code>s3:PutObject</code>).</span></li>
            </ul>
            <CopyBlock label="AWS S3 · MINIMAL IAM POLICY (JSON)" code={iamPolicy} />
          </article>

          <article className="setup-card panel">
            <div className="setup-head">
              <span className="step-badge font-mono">STEP 2 · BROWSER PLAYBACK</span>
              <Cloud size={18} />
            </div>
            <h2>Add CORS headers for HLS playback</h2>
            <p>Browsers block <code>hls.js</code> / Vidstack from reading <code>.m3u8</code>, <code>.ts</code>, <code>enc.key</code>, and <code>sprites.vtt</code> unless your bucket allows <code>GET</code> + <code>HEAD</code> and exposes <code>Content-Range</code>:</p>
            <div className="compare-grid">
              <CopyBlock label="AWS S3 · CORS POLICY" code={s3Cors} />
              <CopyBlock label="CLOUDFLARE R2 · CORS POLICY" code={r2Cors} />
            </div>
          </article>

          <article className="setup-card panel">
            <div className="setup-head">
              <span className="step-badge font-mono">STEP 3 · EDGE DELIVERY</span>
              <ShieldCheck size={18} />
            </div>
            <h2>Serve through your own CDN / Custom Domain</h2>
            <p>VONEER already sets <code>Cache-Control: public, max-age=31536000, immutable</code> on <code>.ts</code> segments and <code>no-cache</code> on <code>.m3u8</code> manifests. Simply attach a custom domain to R2 (for $0 egress) or CloudFront in front of S3, and paste the resulting <code>master.m3u8</code> link into any HLS player.</p>
            <div className="setup-cta-row">
              <Link href="/dashboard" className="hero-primary">
                Go to Workbench &amp; Connect Bucket <ArrowRight size={16} />
              </Link>
            </div>
          </article>
        </section>
      </main>

      <footer>
        <div className="footer-inner">
          <Link href="/" className="footer-brand">VONEER<span>.</span></Link>
          <span>Good video. No strings attached.</span>
          <span className="footer-right"><ShieldCheck size={14} /> Built for zero retention</span>
        </div>
      </footer>
    </div>
  )
}
