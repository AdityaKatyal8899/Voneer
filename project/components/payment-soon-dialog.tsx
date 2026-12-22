'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ShieldCheck, X } from 'lucide-react'
import { API_BASE, getVoneerAccessToken, voneerAuthHeaders } from '@/lib/voneer-api'
import { useRegionCurrency } from '@/lib/region'

type PayPalConfig = {
  enabled: boolean
  client_id: string
  mode: string
}

type CashfreeConfig = {
  enabled: boolean
  mode: string
}

type Gateway = 'paypal' | 'cashfree'

declare global {
  interface Window {
    paypal?: {
      Buttons: (opts: {
        style?: {
          layout?: string
          shape?: string
          label?: string
          height?: number
        }
        createOrder: () => Promise<string>
        onApprove: (data: { orderID: string }) => Promise<void>
        onError?: (err: unknown) => void
      }) => { render: (el: HTMLElement) => Promise<void>; close?: () => void }
    }
    Cashfree?: (opts: { mode: 'sandbox' | 'production' }) => {
      checkout: (opts: {
        paymentSessionId: string
        redirectTarget?: '_modal' | '_self' | '_blank'
      }) => Promise<{ error?: { message?: string }; paymentDetails?: unknown }>
    }
  }
}

function calcPackCredits(dollars: number): number {
  const bonus = dollars >= 100 ? 10000 : dollars >= 50 ? 4000 : dollars >= 25 ? 1000 : 0
  return dollars * 800 + bonus
}

export function PaymentSoonDialog({
  open,
  onClose,
  initialPackDollars = 10,
  onSuccess,
}: {
  open: boolean
  onClose: () => void
  initialPackDollars?: number
  onSuccess?: (credits: number) => void
}) {
  const [mounted, setMounted] = useState(false)
  const [regionCurrency] = useRegionCurrency()
  const [packDollars, setPackDollars] = useState(initialPackDollars)
  const [gateway, setGateway] = useState<Gateway>('paypal')
  const [ppConfig, setPpConfig] = useState<PayPalConfig | null>(null)
  const [cfConfig, setCfConfig] = useState<CashfreeConfig | null>(null)
  const [apiKey, setApiKey] = useState<string | null>(null)
  const [sdkReady, setSdkReady] = useState(false)
  const [cfSdkReady, setCfSdkReady] = useState(false)
  const [cfBusy, setCfBusy] = useState(false)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [completedCredits, setCompletedCredits] = useState<number | null>(null)

  const containerRef = useRef<HTMLDivElement>(null)
  const packRef = useRef(packDollars)
  packRef.current = packDollars

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    setPackDollars(initialPackDollars)
  }, [initialPackDollars])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  useEffect(() => {
    if (!open) return
    setStatusMsg(null)
    setErrorMsg(null)
    setCompletedCredits(null)

    const load = async () => {
      try {
        const [ppRes, cfRes, token] = await Promise.all([
          fetch(`${API_BASE}/api/payments/paypal/config`),
          fetch(`${API_BASE}/api/payments/cashfree/config`),
          getVoneerAccessToken(),
        ])
        setApiKey(token || null)
        const pp: PayPalConfig = ppRes.ok ? await ppRes.json() : { enabled: false, client_id: '', mode: 'sandbox' }
        const cf: CashfreeConfig = cfRes.ok ? await cfRes.json() : { enabled: false, mode: 'sandbox' }
        setPpConfig(pp)
        setCfConfig(cf)
        if (regionCurrency === 'INR' && cf.enabled) setGateway('cashfree')
        else if (pp.enabled) setGateway('paypal')
        else if (cf.enabled) setGateway('cashfree')
      } catch {
        setPpConfig({ enabled: false, client_id: '', mode: 'sandbox' })
        setCfConfig({ enabled: false, mode: 'sandbox' })
      }
    }
    load()
  }, [open])

  useEffect(() => {
    if (!open || gateway !== 'paypal' || !ppConfig?.enabled || !ppConfig.client_id) return
    if (window.paypal) {
      setSdkReady(true)
      return
    }
    const existing = document.querySelector<HTMLScriptElement>('script[data-voneer-paypal="true"]')
    if (existing) {
      existing.addEventListener('load', () => setSdkReady(true))
      return
    }
    const script = document.createElement('script')
    script.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(ppConfig.client_id)}&currency=USD&intent=capture`
    script.async = true
    script.dataset.voneerPaypal = 'true'
    script.onload = () => setSdkReady(true)
    script.onerror = () => setErrorMsg('Could not load PayPal SDK. Check your connection or ad-blocker.')
    document.body.appendChild(script)
  }, [open, gateway, ppConfig])

  useEffect(() => {
    if (!open || gateway !== 'cashfree' || !cfConfig?.enabled) return
    if (window.Cashfree) {
      setCfSdkReady(true)
      return
    }
    const existing = document.querySelector<HTMLScriptElement>('script[data-voneer-cashfree="true"]')
    if (existing) {
      existing.addEventListener('load', () => setCfSdkReady(true))
      return
    }
    const script = document.createElement('script')
    script.src = 'https://sdk.cashfree.com/js/v3/cashfree.js'
    script.async = true
    script.dataset.voneerCashfree = 'true'
    script.onload = () => setCfSdkReady(true)
    script.onerror = () => setErrorMsg('Could not load Cashfree SDK. Check your connection or ad-blocker.')
    document.body.appendChild(script)
  }, [open, gateway, cfConfig])

  useEffect(() => {
    if (!open || gateway !== 'paypal' || !sdkReady || !ppConfig?.enabled || !apiKey || !containerRef.current || !window.paypal) return
    const el = containerRef.current
    el.innerHTML = ''
    let activeButtons: { render: (el: HTMLElement) => Promise<void>; close?: () => void } | null = null

    try {
      activeButtons = window.paypal.Buttons({
        style: { layout: 'vertical', shape: 'rect', label: 'paypal', height: 40 },
        createOrder: async () => {
          setErrorMsg(null)
          setStatusMsg('Creating PayPal order...')
          const headers = voneerAuthHeaders(apiKey)
          headers.set('Content-Type', 'application/json')
          const res = await fetch(`${API_BASE}/api/payments/paypal/create-order`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ pack_dollars: packRef.current }),
          })
          const data = await res.json()
          if (!res.ok) throw new Error(data.detail || 'Could not create order')
          setStatusMsg(null)
          return data.order_id
        },
        onApprove: async (data) => {
          setStatusMsg('Capturing payment and adding credits...')
          setErrorMsg(null)
          const headers = voneerAuthHeaders(apiKey)
          headers.set('Content-Type', 'application/json')
          const res = await fetch(`${API_BASE}/api/payments/paypal/capture-order`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ order_id: data.orderID }),
          })
          const payload = await res.json()
          if (!res.ok) {
            setErrorMsg(payload.detail || 'Payment capture failed.')
            setStatusMsg(null)
            return
          }
          setStatusMsg(null)
          setCompletedCredits(payload.credits)
          if (onSuccess) onSuccess(payload.credits)
        },
        onError: (err) => {
          setStatusMsg(null)
          setErrorMsg(err instanceof Error ? err.message : 'PayPal checkout encountered an error.')
        },
      })
      activeButtons.render(el).catch((err) => {
        setErrorMsg(err instanceof Error ? err.message : 'Could not render PayPal buttons.')
      })
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'PayPal checkout failed to initialize.')
    }

    return () => {
      try {
        activeButtons?.close?.()
      } catch {
        // Ignore cleanup errors
      }
      el.innerHTML = ''
    }
  }, [open, gateway, sdkReady, ppConfig, apiKey, onSuccess])

  const handleCashfreeCheckout = async () => {
    if (!apiKey || !cfConfig?.enabled || !window.Cashfree) return
    setCfBusy(true)
    setErrorMsg(null)
    setStatusMsg('Creating UPI / INR order...')
    try {
      const headers = voneerAuthHeaders(apiKey)
      headers.set('Content-Type', 'application/json')
      const res = await fetch(`${API_BASE}/api/payments/cashfree/create-order`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ pack_dollars: packDollars }),
      })
      const order = await res.json()
      if (!res.ok) throw new Error(order.detail || 'Could not create Cashfree order')

      setStatusMsg('Complete payment in Cashfree popup...')
      const cf = window.Cashfree({ mode: cfConfig.mode === 'production' ? 'production' : 'sandbox' })
      const checkoutRes = await cf.checkout({
        paymentSessionId: order.payment_session_id,
        redirectTarget: '_modal',
      })
      if (checkoutRes.error) {
        throw new Error(checkoutRes.error.message || 'Cashfree checkout cancelled or failed.')
      }

      setStatusMsg('Verifying payment and adding credits...')
      const vRes = await fetch(`${API_BASE}/api/payments/cashfree/verify-order`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ order_id: order.order_id }),
      })
      const payload = await vRes.json()
      if (!vRes.ok) throw new Error(payload.detail || 'Payment verification failed.')

      setStatusMsg(null)
      setCompletedCredits(payload.credits)
      if (onSuccess) onSuccess(payload.credits)
    } catch (err) {
      setStatusMsg(null)
      setErrorMsg(err instanceof Error ? err.message : 'Cashfree checkout failed.')
    } finally {
      setCfBusy(false)
    }
  }

  if (!open || !mounted) return null

  const packCredits = calcPackCredits(packDollars)
  const packInr = packDollars * 93
  const anyEnabled = Boolean(ppConfig?.enabled || cfConfig?.enabled)
  const activeMode = gateway === 'cashfree' ? cfConfig?.mode : ppConfig?.mode

  return createPortal(
    <div className="advisory-backdrop" onClick={onClose}>
      <section
        className="advisory-modal panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="payment-soon-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="payment-dialog-heading">
          <span className="section-index">
            {anyEnabled
              ? `${gateway === 'cashfree' ? 'CASHFREE UPI/INR' : 'PAYPAL USD'} · ${(activeMode || 'sandbox').toUpperCase()}`
              : 'PAYMENTS · COMING SOON'}
          </span>
          <button type="button" className="payment-dialog-close" onClick={onClose} aria-label="Close payment dialog">
            <X size={18} />
          </button>
        </div>

        {!ppConfig && !cfConfig ? (
          <>
            <h3 id="payment-soon-title">Loading checkout...</h3>
            <p>Checking payment availability.</p>
          </>
        ) : !anyEnabled ? (
          <>
            <h3 id="payment-soon-title">Top-ups opening soon</h3>
            <p>Payment verification is in progress. Try the free 1-minute test and 50 bonus beta credits in the meantime.</p>
            <div className="advisory-actions">
              <button type="button" className="hero-primary" onClick={onClose}>Got it</button>
            </div>
          </>
        ) : completedCredits !== null ? (
          <>
            <h3 id="payment-soon-title">Credits added!</h3>
            <p>
              Payment verified. Your wallet balance is now <strong className="font-mono">{completedCredits.toLocaleString()} credits</strong>.
            </p>
            <div className="advisory-actions">
              <button
                type="button"
                className="hero-primary"
                onClick={() => {
                  onClose()
                  window.location.reload()
                }}
              >
                <Check size={15} /> Done
              </button>
            </div>
          </>
        ) : (
          <>
            <h3 id="payment-soon-title">Top up VONEER credits</h3>
            <p>
              One-time pack valid for 12 months, no auto-renewal.
            </p>

            {ppConfig?.enabled && cfConfig?.enabled && (
              <div className="gateway-tabs" role="tablist" aria-label="Payment method">
                <button
                  type="button"
                  role="tab"
                  aria-selected={gateway === 'paypal'}
                  className={`gateway-tab font-mono ${gateway === 'paypal' ? 'gateway-tab-active' : ''}`}
                  onClick={() => {
                    setGateway('paypal')
                    setErrorMsg(null)
                    setStatusMsg(null)
                  }}
                >
                  Global · PayPal (USD)
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={gateway === 'cashfree'}
                  className={`gateway-tab font-mono ${gateway === 'cashfree' ? 'gateway-tab-active' : ''}`}
                  onClick={() => {
                    setGateway('cashfree')
                    setErrorMsg(null)
                    setStatusMsg(null)
                  }}
                >
                  India · UPI / INR
                </button>
              </div>
            )}

            <div className="pack-presets paypal-presets" role="group" aria-label="Choose credit pack">
              {[10, 25, 50, 100].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setPackDollars(amt)}
                  className={`pack-preset font-mono ${packDollars === amt ? 'pack-preset-active' : ''}`}
                >
                  {gateway === 'cashfree' ? `₹${amt * 93}` : `$${amt}`}
                </button>
              ))}
            </div>

            <div className="paypal-summary font-mono">
              <span>{gateway === 'cashfree' ? `₹${packInr.toLocaleString()} INR` : `$${packDollars} USD`}</span>
              <div className="paypal-summary-right">
                <strong>{packCredits.toLocaleString()} credits</strong>
                <small>up to {Math.floor(packCredits / 10).toLocaleString()} base mins</small>
              </div>
            </div>

            {!apiKey ? (
              <div className="advisory-actions">
                <Link href="/sign-in" className="hero-primary" onClick={onClose}>
                  Sign in to Top Up
                </Link>
              </div>
            ) : gateway === 'paypal' ? (
              <>
                <div ref={containerRef} className="paypal-btn-slot" />
                {statusMsg && <p className="paypal-status font-mono">{statusMsg}</p>}
                {errorMsg && <p className="account-load-error" role="alert">{errorMsg}</p>}
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="hero-primary cashfree-pay-btn"
                  disabled={!cfSdkReady || cfBusy}
                  onClick={handleCashfreeCheckout}
                >
                  {cfBusy ? 'Processing...' : `Pay ₹${packInr.toLocaleString()} via UPI / Card`}
                </button>
                {statusMsg && <p className="paypal-status font-mono">{statusMsg}</p>}
                {errorMsg && <p className="account-load-error" role="alert">{errorMsg}</p>}
              </>
            )}

            <p className="paypal-footnote">
              <ShieldCheck size={13} />{' '}
              {gateway === 'cashfree'
                ? 'Verified server-side via Cashfree Orders API & Webhook.'
                : 'Verified server-side via PayPal Orders v2 & Webhook.'}
            </p>
          </>
        )}
      </section>
    </div>,
    document.body
  )
}
