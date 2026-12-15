'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowRight, Menu, X } from 'lucide-react'
import { BrandIcon } from '@/components/brand-icon'
import { AppUser } from '@/components/app-topbar'
import { ThemeToggle } from '@/components/theme-toggle'

export function PublicNav({
  user = null,
  active,
}: {
  user?: AppUser | null
  active?: 'pricing' | 'setup' | 'terms' | 'player'
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [imgError, setImgError] = useState(false)
  const initials = (user?.name || user?.email || 'V').slice(0, 2).toUpperCase()

  return (
    <header className="landing-nav">
      <div className="landing-nav-inner">
        <Link href="/" className="brand" aria-label="Voneer home">
          <span className="brand-mark"><BrandIcon size={16} /></span>
          <span className="brand-text">VONEER<span className="brand-dot">.</span></span>
        </Link>

        <nav className="landing-links" aria-label="Primary">
          <Link href="/#compare">Why Voneer</Link>
          <Link href="/#how-it-works">How it works</Link>
          <Link href="/pricing" className={active === 'pricing' ? 'nav-active' : ''}>Pricing</Link>
          <Link href="/player" className={active === 'player' ? 'nav-active' : ''}>HLS Player</Link>
          <Link href="/setup" className={active === 'setup' ? 'nav-active' : ''}>Setup Guide</Link>
        </nav>

        <div className="landing-nav-actions">
          <ThemeToggle />
          {user ? (
            <Link href="/profile" className="avatar-pill public-avatar" title="Your profile" aria-label="Profile">
              <span className="avatar-ring">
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
            </Link>
          ) : (
            <Link href="/sign-in" className="landing-signin">Sign in</Link>
          )}

          <Link href="/dashboard" className="landing-nav-cta" aria-label="Open Workbench">
            <span className="cta-label">Open Workbench</span>
            <ArrowRight size={14} />
          </Link>

          <button
            type="button"
            className="mobile-menu-btn"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav className="mobile-drawer" aria-label="Mobile navigation">
          <Link href="/#compare" onClick={() => setMenuOpen(false)} className="mobile-drawer-link">Why Voneer</Link>
          <Link href="/#how-it-works" onClick={() => setMenuOpen(false)} className="mobile-drawer-link">How it works</Link>
          <Link href="/pricing" onClick={() => setMenuOpen(false)} className="mobile-drawer-link">Pricing</Link>
          <Link href="/player" onClick={() => setMenuOpen(false)} className="mobile-drawer-link">HLS Player</Link>
          <Link href="/setup" onClick={() => setMenuOpen(false)} className="mobile-drawer-link">Setup Guide</Link>
          <Link href="/dashboard" onClick={() => setMenuOpen(false)} className="mobile-drawer-link">Open Workbench</Link>
        </nav>
      )}
    </header>
  )
}
