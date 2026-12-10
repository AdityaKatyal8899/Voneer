export const API_BASE = (process.env.NEXT_PUBLIC_VONEER_API_URL || 'https://voneer-api.duckdns.org').replace(/\/$/, '')

export function getCreditRingColor(remaining: number, total: number): string {
  if (total <= 0) return '#16a34a'
  const ratio = remaining / total
  if (ratio > 0.5) return '#16a34a'
  if (ratio > 0.2) return '#eab308'
  return '#dc2626'
}

export async function getVoneerAccessToken(): Promise<string | null> {
  if (typeof window === 'undefined') return null
  try {
    window.localStorage.removeItem('voneer_api_key')
    const response = await fetch('/api/voneer/token', { cache: 'no-store' })
    if (!response.ok) return null
    const data = await response.json()
    return typeof data.token === 'string' ? data.token : null
  } catch {
    return null
  }
}

export function voneerAuthHeaders(token: string, headers: HeadersInit = {}): Headers {
  const result = new Headers(headers)
  result.set('Authorization', `Bearer ${token}`)
  return result
}
