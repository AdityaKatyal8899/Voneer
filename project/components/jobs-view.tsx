'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowDownToLine, ArrowRight, Check, Copy, FileVideo, Play, RefreshCw, ShieldCheck } from 'lucide-react'
import { AppTopbar, AppUser } from '@/components/app-topbar'
import { API_BASE, getVoneerAccessToken, voneerAuthHeaders } from '@/lib/voneer-api'

type JobRow = {
  id: string
  status: string
  progress: number
  input_filename: string
  duration_sec: number
  destination_type: string
  credits_charged: number
  is_free_test: number
  output_url: string | null
  output_bytes: number
  error: string | null
  created_at: number
  completed_at?: number | null
  zip_expires_at?: number | null
  zip_expired?: boolean
}

export function JobsView({ user }: { user: AppUser }) {
  const [apiKey, setApiKey] = useState('')
  const [credits, setCredits] = useState<number | null>(null)
  const [totalGranted, setTotalGranted] = useState(50)
  const [jobs, setJobs] = useState<JobRow[]>([])
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [accountError, setAccountError] = useState<string | null>(null)

  const loadJobs = async (key: string) => {
    setLoading(true)
    try {
      const [meRes, jobsRes] = await Promise.all([
        fetch(`${API_BASE}/api/me`, { headers: voneerAuthHeaders(key) }),
        fetch(`${API_BASE}/api/jobs`, { headers: voneerAuthHeaders(key) }),
      ])
      if (meRes.ok) {
        const me = await meRes.json()
        setCredits(me.credits)
        setTotalGranted(me.total_credits_granted || Math.max(50, me.credits || 50))
      } else setAccountError(`Could not load account details (HTTP ${meRes.status}).`)
      if (jobsRes.ok) {
        const data = await jobsRes.json()
        setJobs(data.jobs || [])
      } else setAccountError(`Could not load job history (HTTP ${jobsRes.status}).`)
    } catch {
      setAccountError('Could not connect to VONEER. Refresh the page or sign in again; your data has not been deleted.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const init = async () => {
      setApiKey('')
      setCredits(null)
      setJobs([])
      setAccountError(null)
      const key = await getVoneerAccessToken()
      if (key) {
        setApiKey(key)
        await loadJobs(key)
      } else {
        setAccountError('Could not authenticate with VONEER. Refresh the page or sign in again; your data has not been deleted.')
      }
    }
    init()
  }, [user.id, user.email])

  const downloadZip = async (urlPath: string, jobId: string) => {
    if (!apiKey) return
    const fullUrl = urlPath.startsWith('/') ? `${API_BASE}${urlPath}` : urlPath
    const res = await fetch(fullUrl, { headers: voneerAuthHeaders(apiKey) })
    if (res.status === 404 || res.status === 410) {
      setJobs((prev) => prev.map((j) => (j.id === jobId ? { ...j, zip_expired: true } : j)))
      return
    }
    if (!res.ok) return
    const blob = await res.blob()
    const blobUrl = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = blobUrl
    a.download = `${jobId}_hls.zip`
    a.click()
    URL.revokeObjectURL(blobUrl)
  }

  return (
    <div className="app-shell">
      <AppTopbar active="jobs" user={user} credits={credits} totalGranted={totalGranted} />

      <main className="main-content">
        <div className="section-heading dashboard-heading">
          <div>
            <span className="section-index">PROCESSING LOGS</span>
            <h2>Job History<span className="accent-text">.</span></h2>
            <p>Recent transcodes, output links, and credit deductions. Source files are never retained.</p>
          </div>
          <div className="jobs-actions">
            <button type="button" className="topup" onClick={() => apiKey && loadJobs(apiKey)} disabled={loading || !apiKey}>
              <RefreshCw size={14} /> <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
            </button>
            <Link href="/dashboard" className="hero-primary">
              New Job <ArrowRight size={15} />
            </Link>
          </div>
        </div>

        {accountError && <p className="account-load-error" role="alert">{accountError}</p>}
        <section className="receipts-card panel" aria-label="Recent jobs">
          {jobs.length === 0 ? (
            <div className="output-empty">
              <FileVideo size={22} />
              <div>
                <strong>No jobs yet</strong>
                <p>Head to the <Link href="/dashboard" className="text-link">Workbench</Link> to transcode your first video.</p>
              </div>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="receipts-table">
                <thead>
                  <tr>
                    <th>Video</th>
                    <th>Date</th>
                    <th>Status</th>
                    <th>Destination</th>
                    <th>Credits</th>
                    <th>Output</th>
                  </tr>
                </thead>
                <tbody>
                  {jobs.map((j) => (
                    <tr key={j.id}>
                      <td>
                        <strong>{j.input_filename}</strong>
                        <div className="font-mono job-sub">{j.id} · {Math.round(j.duration_sec)}s</div>
                      </td>
                      <td>
                        <span>{new Date(j.created_at * 1000).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                        <div className="font-mono job-sub">{new Date(j.created_at * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                      </td>
                      <td>
                        <span className={`status-pill ${j.status === 'failed' ? 'status-pill-err' : ''}`}>
                          {j.status.toUpperCase()} ({j.progress}%)
                        </span>
                      </td>
                      <td className="font-mono">{j.destination_type.toUpperCase()}</td>
                      <td className="font-mono">{j.is_free_test ? 'FREE TEST' : `${j.credits_charged} cr`}</td>
                      <td>
                        {(() => {
                          if (j.destination_type === 'zip' && j.status === 'completed') {
                            const nowSec = Date.now() / 1000
                            const expiresAt = j.zip_expires_at ?? ((j.completed_at || j.created_at) + 24 * 3600)
                            const isExpired = Boolean(j.zip_expired) || nowSec >= expiresAt
                            if (isExpired) {
                              return <span className="status-pill status-pill-err">EXPIRED (24H)</span>
                            }
                            const hoursLeft = Math.max(1, Math.ceil((expiresAt - nowSec) / 3600))
                            return j.output_url ? (
                              <div className="jobs-actions">
                                <button type="button" className="topup" onClick={() => downloadZip(j.output_url!, j.id)}>
                                  <ArrowDownToLine size={13} /> <span>Download ZIP</span>
                                </button>
                                <span className="job-sub font-mono">{hoursLeft}h left</span>
                              </div>
                            ) : (
                              <span className="status-pill status-pill-err">EXPIRED (24H)</span>
                            )
                          }
                          if (j.output_url) {
                            return (
                              <div className="jobs-actions">
                                <button
                                  type="button"
                                  className="topup"
                                  onClick={async () => {
                                    await navigator.clipboard.writeText(j.output_url!)
                                    setCopiedId(j.id)
                                    setTimeout(() => setCopiedId(null), 1800)
                                  }}
                                >
                                  {copiedId === j.id ? <><Check size={13} /> <span>Copied</span></> : <><Copy size={13} /> <span>Copy .m3u8</span></>}
                                </button>
                                <Link href={`/player?url=${encodeURIComponent(j.output_url)}`} className="topup">
                                  <Play size={13} /> <span>Test</span>
                                </Link>
                              </div>
                            )
                          }
                          return <span className="job-sub">{j.error ? j.error.slice(0, 48) : '—'}</span>
                        })()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      <footer>
        <div className="footer-inner">
          <Link href="/" className="footer-brand">VONEER<span>.</span></Link>
          <span>Good video. No strings attached.</span>
          <Link href="/terms" className="footer-terms">Terms &amp; Conditions</Link>
          <span className="footer-right"><ShieldCheck size={14} /> Built for zero retention</span>
        </div>
      </footer>
    </div>
  )
}
