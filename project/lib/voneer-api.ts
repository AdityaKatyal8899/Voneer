export const API_BASE = (process.env.NEXT_PUBLIC_VONEER_API_URL || 'https://voneer-api.duckdns.org').replace(/\/$/, '')

let apiKeyRequest: Promise<string | null> | null = null

export function getCreditRingColor(remaining: number, total: number): string {
  if (total <= 0) return '#16a34a'
  const ratio = remaining / total
  if (ratio > 0.5) return '#16a34a' // Green (>50% remaining)
  if (ratio > 0.2) return '#eab308' // Yellow (20%-50% remaining)
  return '#dc2626' // Red (<20% remaining)
}

export async function ensureVoneerApiKey(email?: string | null): Promise<string | null> {
  if (typeof window === 'undefined') return null
  if (!apiKeyRequest) {
    apiKeyRequest = (async () => {
      const stored = window.localStorage.getItem('voneer_api_key') || ''
      if (stored) {
        try {
          const check = await fetch(`${API_BASE}/api/me`, { headers: { 'X-API-Key': stored } })
          if (check.ok) return stored
        } catch {
          return stored
        }
      }
      if (!email) return null
      try {
        const res = await fetch(`${API_BASE}/api/users/bootstrap`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email }),
        })
        if (!res.ok) return null
        const data = await res.json()
        if (data.api_key) {
          window.localStorage.setItem('voneer_api_key', data.api_key)
          return data.api_key
        }
      } catch {
        return null
      }
      return null
    })()
  }

  const pending = apiKeyRequest
  try {
    return await pending
  } finally {
    if (apiKeyRequest === pending) apiKeyRequest = null
  }
}
