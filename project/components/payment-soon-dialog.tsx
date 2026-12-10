'use client'

import { useEffect } from 'react'
import { X } from 'lucide-react'

export function PaymentSoonDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null

  return (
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
        <h3 id="payment-soon-title">Payments will be available soon</h3>
        <p>We’re working on it. Secure credit top-ups will be available here soon.</p>
        <div className="advisory-actions">
          <button type="button" className="hero-primary" onClick={onClose}>Got it</button>
        </div>
      </section>
    </div>
  )
}
