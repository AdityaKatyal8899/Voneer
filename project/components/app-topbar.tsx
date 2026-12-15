'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Menu, Plus, X } from 'lucide-react'
import { BrandIcon } from '@/components/brand-icon'
import { getCreditRingColor } from '@/lib/voneer-api'
import { PaymentSoonDialog } from '@/components/payment-soon-dialog'
import { ThemeToggle } from '@/components/theme-toggle'

export type AppUser = {
  id?: string
  name?: string | null
  email?: string | null
  image?: string | null
}

const navItems = [
  { id: 'dashboard', href: '/dashboard', label: 'Workbench' },
  { id: 'buckets', href: '/buckets', label: 'Buckets' },
  { id: 'jobs', href: '/jobs', label: 'Jobs' },
  { id: 'player', href: '/player', label: 'Player' },
  { id: 'profile', href: '/profile', label: 'Profile' },
] as const

export function AppTopbar({
  active,
  user,
  credits,
  totalGranted = 50,
}: {
  active: 'dashboard' | 'buckets' | 'jobs' | 'player' | 'profile'
  user: AppUser
  credits: number | null
  totalGranted?: number
}) {
  const [imgError, setImgError] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [paymentNoticeOpen, setPaymentNoticeOpen] = useState(false)
  const ringColor = credits !== null ? getCreditRingColor(credits, totalGranted) : '#16a34a'
  const initials = (user.name || user.email || 'V').slice(0, 2).toUpperCase()

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Link href="/" className="brand" aria-label="Voneer home">
          <span className="brand-mark"><BrandIcon size={16} /></span>
          <span className="brand-text">VONEER<span className="brand-dot">.</span></span>
        </Link>

        <nav className="app-tabs" aria-label="Dashboard navigation">
          {navItems.map((item) => (
            <Link
              key={item.id}
              href={item.href}
              className={`app-tab ${active === item.id ? 'app-tab-active' : ''}`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="nav-spacer" />

        <div className="balance">
          <span className="balance-label">WALLET</span>
          <span className="font-mono balance-val">
            {credits !== null ? `${credits.toLocaleString()} cr` : '—'}
            <span className="balance-divider">/</span>
            {credits !== null ? `${Math.floor(credits / 10)}m` : '—'}
          </span>
        </div>

        <button type="button" className="topup" aria-label="Top up credits" onClick={() => setPaymentNoticeOpen(true)}>
          <Plus size={15} /> <span>Top up</span>
        </button>

        <ThemeToggle />

        <Link href="/profile" className="avatar-pill" title="View profile & receipts" aria-label="Profile">
          <span className="avatar-ring" style={{ borderColor: ringColor }}>
            {user.image && !imgError ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={user.image}
                alt={user.name || 'Profile'}
                className="avatar-img"
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
              />
            ) : (
              <span className="avatar-fallback">{initials}</span>
            )}
          </span>
          <span className="avatar-name">{user.name?.split(' ')[0] || user.email || 'Account'}</span>
        </Link>

        <button
          type="button"
          className="mobile-menu-btn"
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          {menuOpen ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>

      {menuOpen && (
        <nav className="mobile-drawer" aria-label="Mobile navigation">
          {navItems.map((item) => (
            <Link
              key={item.id}
              href={item.href}
              onClick={() => setMenuOpen(false)}
              className={`mobile-drawer-link ${active === item.id ? 'mobile-drawer-link-active' : ''}`}
            >
              {item.label}
            </Link>
          ))}
          <div className="mobile-drawer-divider" />
          <Link href="/pricing" onClick={() => setMenuOpen(false)} className="mobile-drawer-link">
            Pricing &amp; Credits
          </Link>
          <Link href="/setup" onClick={() => setMenuOpen(false)} className="mobile-drawer-link">
            Bucket &amp; CORS Guide
          </Link>
        </nav>
      )}
      <PaymentSoonDialog open={paymentNoticeOpen} onClose={() => setPaymentNoticeOpen(false)} />
    </header>
  )
}
