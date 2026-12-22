'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle2, X } from 'lucide-react'

export function UploadQueuedDialog({
  open,
  jobId,
  filename,
  onClose,
}: {
  open: boolean
  jobId?: string | null
  filename?: string | null
  onClose: () => void
}) {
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
        aria-labelledby="upload-queued-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="payment-dialog-heading">
          <span className="section-index">
            <CheckCircle2 size={12} /> UPLOAD COMPLETE · PROCESSING
          </span>
          <button type="button" className="payment-dialog-close" onClick={onClose} aria-label="Close notice">
            <X size={18} />
          </button>
        </div>
        <h3 id="upload-queued-title">Your video is being processed</h3>
        <p>
          {filename ? <strong>{filename}</strong> : 'Your file'} has been uploaded and queued{jobId ? ` (${jobId})` : ''}. You can safely leave this page or close the tab and come back anytime — your finished stream or ZIP will be waiting in <strong>Jobs</strong>.
        </p>
        <div className="advisory-actions">
          <Link href="/jobs" className="hero-secondary" onClick={onClose}>
            View Jobs
          </Link>
          <button type="button" className="hero-primary" onClick={onClose}>
            Stay &amp; Watch
          </button>
        </div>
      </section>
    </div>,
    document.body
  )
}
