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

export function uploadFormWithProgress<T = Record<string, unknown>>(
  url: string,
  token: string,
  form: FormData,
  onProgress: (pct: number) => void
): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', url)
    xhr.setRequestHeader('Authorization', `Bearer ${token}`)
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)))
      }
    }
    xhr.onload = () => {
      let data: Record<string, unknown> = {}
      try {
        data = JSON.parse(xhr.responseText || '{}')
      } catch {
        // Ignore non-JSON body
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100)
        resolve(data as T)
      } else {
        reject(new Error(typeof data.detail === 'string' ? data.detail : `Upload failed (HTTP ${xhr.status})`))
      }
    }
    xhr.onerror = () => reject(new Error('Network error while uploading video.'))
    xhr.send(form)
  })
}
