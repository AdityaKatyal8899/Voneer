'use client'

import { useEffect, useState } from 'react'

export type RegionCurrency = 'INR' | 'USD'

export const INR_PER_USD = 93

export function formatPackPrice(usdAmount: number, currency: RegionCurrency): string {
  if (currency === 'INR') {
    return `₹${(usdAmount * INR_PER_USD).toLocaleString()}`
  }
  return `$${usdAmount}`
}

function detectClientIndia(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''
    if (tz === 'Asia/Kolkata' || tz === 'Asia/Calcutta') return true
    const lang = navigator.language || ''
    if (lang.toUpperCase().endsWith('-IN')) return true
  } catch {
    // Ignore browser locale errors
  }
  return false
}

export function useRegionCurrency(): [RegionCurrency, (c: RegionCurrency) => void] {
  const [currency, setCurrency] = useState<RegionCurrency>('USD')

  useEffect(() => {
    let active = true
    const detect = async () => {
      try {
        const res = await fetch('/api/geo', { cache: 'no-store' })
        if (res.ok) {
          const data = await res.json()
          if (active && (data.currency === 'INR' || data.currency === 'USD')) {
            setCurrency(data.currency)
            return
          }
        }
      } catch {
        // Fallback to client timezone/locale when local
      }
      if (active && detectClientIndia()) {
        setCurrency('INR')
      }
    }
    detect()
    return () => {
      active = false
    }
  }, [])

  return [currency, setCurrency]
}
