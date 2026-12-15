'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

export function PaymentSoonDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open || !mounted) return null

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
          <span className="section-index">PAYMENTS · COMING SOON</span>
          <button type="button" className="payment-dialog-close" onClick={onClose} aria-label="Close payment notice">
            <X size={18} />
          </button>
        </div>
        <h3 id="payment-soon-title">Top-ups opening soon</h3>
        <p>Payment verification is in progress (3–4 business days). Try the free 1-minute test and 50 bonus beta credits in the meantime.</p>
        <div className="advisory-actions">
          <button type="button" className="hero-primary" onClick={onClose}>Got it</button>
        </div>
      </section>
    </div>,
    document.body
  )
}
