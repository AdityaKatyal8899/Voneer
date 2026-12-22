'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowRight, Check, CreditCard, LogOut, Printer, ShieldCheck } from 'lucide-react'
import { AppTopbar, AppUser } from '@/components/app-topbar'
import { PaymentSoonDialog } from '@/components/payment-soon-dialog'
import { API_BASE, getVoneerAccessToken, getCreditRingColor, voneerAuthHeaders } from '@/lib/voneer-api'

type Transaction = {
  id: string
  description: string
  amount_usd: number
  credits_added: number
  status: string
  created_at: number
}

export function ProfileView({
  user,
  onSignOut,
}: {
  user: AppUser
  onSignOut: () => Promise<void>
}) {
  const [credits, setCredits] = useState<number | null>(null)
  const [creditsHeld, setCreditsHeld] = useState(0)
  const [totalGranted, setTotalGranted] = useState(50)
  const [planName, setPlanName] = useState('Free Trial (50 cr + 1-min test)')
  const [freeTestUsed, setFreeTestUsed] = useState(false)
  const [bucketCount, setBucketCount] = useState(0)
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [imgError, setImgError] = useState(false)
  const [paymentNoticeOpen, setPaymentNoticeOpen] = useState(false)
  const [accountError, setAccountError] = useState<string | null>(null)
  const [paymentNotice, setPaymentNotice] = useState<string | null>(null)

  useEffect(() => {
    const load = async () => {
      setCredits(null)
      setTransactions([])
      setAccountError(null)
      const key = await getVoneerAccessToken()
      if (!key) {
        setAccountError('Could not authenticate with VONEER. Refresh the page or sign in again; your data has not been deleted.')
        return
      }
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search)
        const cfOrderId = params.get('cf_order_id')
        if (cfOrderId) {
          try {
            const headers = voneerAuthHeaders(key)
            headers.set('Content-Type', 'application/json')
            const vRes = await fetch(`${API_BASE}/api/payments/cashfree/verify-order`, {
              method: 'POST',
              headers,
              body: JSON.stringify({ order_id: cfOrderId }),
            })
            if (vRes.ok) {
              const vData = await vRes.json()
              setPaymentNotice(
                vData.already_credited
                  ? 'Payment already verified and credited to your wallet.'
                  : `Payment verified! +${Number(vData.credits_added || 0).toLocaleString()} credits added to your wallet.`
              )
            }
          } catch {
            // Webhook will handle fallback if redirect verification failed transiently
          } finally {
            params.delete('cf_order_id')
            const cleanUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`
            window.history.replaceState({}, '', cleanUrl)
          }
        }
      }
      try {
        const res = await fetch(`${API_BASE}/api/me`, { headers: voneerAuthHeaders(key) })
        if (!res.ok) throw new Error(`Account API returned ${res.status}`)
        const data = await res.json()
        setCredits(data.credits)
        setCreditsHeld(data.credits_held || 0)
        setTotalGranted(data.total_credits_granted || Math.max(50, data.credits || 50))
        setPlanName(data.plan_name || 'Free Trial')
        setFreeTestUsed(Boolean(data.free_test_used))
        setBucketCount((data.destinations || []).length)
        setTransactions(data.transactions || [])
      } catch {
        setAccountError('Could not load your account details. Refresh the page or sign in again; your data has not been deleted.')
      }
    }
    load()
  }, [user.id, user.email])

  const remaining = credits ?? 50
  const pct = Math.max(0, Math.min(100, Math.round((remaining / Math.max(1, totalGranted)) * 100)))
  const ringColor = getCreditRingColor(remaining, totalGranted)
  const radius = 54
  const circumference = 2 * Math.PI * radius
  const dashOffset = circumference * (1 - pct / 100)
  const initials = (user.name || user.email || 'V').slice(0, 2).toUpperCase()
  const statusLabel = pct > 50 ? 'Healthy' : pct > 20 ? 'Running Low' : 'Critical'

  return (
    <div className="app-shell">
      <AppTopbar active="profile" user={user} credits={credits} totalGranted={totalGranted} />

      <main className="main-content">
        <div className="section-heading dashboard-heading">
          <div>
            <span className="section-index">ACCOUNT &amp; BILLING</span>
            <h2>Your Profile<span className="accent-text">.</span></h2>
            <p>Plan details, live credit ring, remaining minutes, and transaction receipts.</p>
          </div>
          <form action={onSignOut}>
            <button type="submit" className="topup">
              <LogOut size={14} /> <span>Sign out</span>
            </button>
          </form>
        </div>

        {accountError && <p className="account-load-error" role="alert">{accountError}</p>}
        {paymentNotice && <p className="early-success" role="status"><Check size={16} /> <span>{paymentNotice}</span></p>}
        <section className="profile-grid" aria-label="Account overview">
          <article className="profile-card panel">
            <div className="profile-identity">
              <div className="profile-pfp" style={{ borderColor: ringColor }}>
                {user.image && !imgError ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={user.image}
                    alt={user.name || 'User avatar'}
                    referrerPolicy="no-referrer"
                    onError={() => setImgError(true)}
                  />
                ) : (
                  <span>{initials}</span>
                )}
              </div>
              <div>
                <h3>{user.name || 'Voneer Creator'}</h3>
                <p className="font-mono">{user.email}</p>
                <span className="plan-pill">{planName}</span>
              </div>
            </div>

            <div className="profile-meta">
              <div>
                <span>1-MIN FREE TEST</span>
                <strong>{freeTestUsed ? 'Used' : 'Available (0 cr)'}</strong>
              </div>
              <div>
                <span>SAVED BUCKETS</span>
                <strong>{bucketCount} encrypted</strong>
              </div>
              <div>
                <span>MAX CONCURRENCY</span>
                <strong>2 jobs · 720p max</strong>
              </div>
              <div>
                <span>CREDITS HELD</span>
                <strong className="font-mono">{creditsHeld} cr</strong>
              </div>
            </div>
          </article>

          <article className="ring-card panel">
            <div className="ring-wrap">
              <svg width="136" height="136" viewBox="0 0 136 136" aria-label={`Credit balance ${pct}% remaining`}>
                <circle
                  cx="68"
                  cy="68"
                  r={radius}
                  fill="none"
                  stroke="#efede6"
                  strokeWidth="11"
                />
                <circle
                  cx="68"
                  cy="68"
                  r={radius}
                  fill="none"
                  stroke={ringColor}
                  strokeWidth="11"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  transform="rotate(-90 68 68)"
                  style={{ transition: 'stroke-dashoffset 0.5s ease, stroke 0.3s ease' }}
                />
              </svg>
              <div className="ring-center">
                <strong className="font-mono" style={{ color: ringColor }}>{pct}%</strong>
                <span>LEFT</span>
              </div>
            </div>

            <div className="ring-details">
              <span className="ring-status" style={{ color: ringColor }}>
                ● {statusLabel} Balance
              </span>
              <div className="ring-numbers font-mono">
                {credits !== null ? `${credits.toLocaleString()} credits` : 'Connect FastAPI'}
              </div>
              <p>
                Up to <strong>{credits !== null ? Math.floor(credits / 10).toLocaleString() : '—'} base minutes</strong> remaining (out of {totalGranted.toLocaleString()} cr granted).
              </p>
              <button type="button" className="hero-primary" onClick={() => setPaymentNoticeOpen(true)}>
                Top Up Credits <ArrowRight size={15} />
              </button>
            </div>
          </article>
        </section>

        <div className="section-heading credits-heading">
          <div>
            <span className="section-index">BILLING HISTORY</span>
            <h2>Transaction Receipts<span className="accent-text">.</span></h2>
            <p>All credit pack purchases and signup grants.</p>
          </div>
          <button type="button" className="topup" onClick={() => window.print()}>
            <Printer size={14} /> <span>Print Receipts</span>
          </button>
        </div>

        <section className="receipts-card panel" aria-label="Transaction receipts">
          {transactions.length === 0 ? (
            <div className="output-empty">
              <CreditCard size={20} />
              <div>
                <strong>No transactions loaded yet</strong>
                <p>Start the FastAPI backend to view your live signup grant and credit pack receipts.</p>
              </div>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="receipts-table">
                <thead>
                  <tr>
                    <th>Receipt ID</th>
                    <th>Date</th>
                    <th>Description</th>
                    <th>Credits</th>
                    <th>Amount</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.map((t) => (
                    <tr key={t.id}>
                      <td className="font-mono">{t.id}</td>
                      <td>{new Date(t.created_at * 1000).toLocaleDateString()}</td>
                      <td>{t.description}</td>
                      <td className="font-mono">+{t.credits_added.toLocaleString()} cr</td>
                      <td className="font-mono">${t.amount_usd.toFixed(2)}</td>
                      <td><span className="status-pill"><Check size={12} /> {t.status.toUpperCase()}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
      <PaymentSoonDialog open={paymentNoticeOpen} onClose={() => setPaymentNoticeOpen(false)} />

      <footer>
        <div className="footer-inner">
          <Link href="/" className="footer-brand">VONEER<span>.</span></Link>
          <span>Good video. No strings attached.</span>
          <Link href="/terms" className="footer-terms">Terms &amp; Conditions</Link>
          <span className="footer-right"><ShieldCheck size={14} /> Built for zero retention</span>
        </div>
      </footer>
    </div>
  )
}
