'use client'

import Hls from 'hls.js'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Play, ShieldCheck } from 'lucide-react'
import { AppTopbar, AppUser } from '@/components/app-topbar'
import { API_BASE, getVoneerAccessToken, voneerAuthHeaders } from '@/lib/voneer-api'

type LevelOption = { index: number; label: string }
type AudioOption = { index: number; label: string }

export function HlsPlayerView({
  user,
  initialUrl = '',
}: {
  user: AppUser
  initialUrl?: string
}) {
  const [credits, setCredits] = useState<number | null>(null)
  const [totalGranted, setTotalGranted] = useState(50)
  const [streamUrl, setStreamUrl] = useState(initialUrl)
  const [levels, setLevels] = useState<LevelOption[]>([])
  const [selectedLevel, setSelectedLevel] = useState(-1)
  const [audioTracks, setAudioTracks] = useState<AudioOption[]>([])
  const [selectedAudio, setSelectedAudio] = useState(0)
  const [status, setStatus] = useState('Paste a master.m3u8 URL and click Load Stream.')
  const [isError, setIsError] = useState(false)

  const videoRef = useRef<HTMLVideoElement>(null)
  const hlsRef = useRef<Hls | null>(null)

  useEffect(() => {
    const loadBalance = async () => {
      const key = await getVoneerAccessToken()
      if (!key) return
      try {
        const res = await fetch(`${API_BASE}/api/me`, { headers: voneerAuthHeaders(key) })
        if (!res.ok) return
        const data = await res.json()
        setCredits(data.credits)
        setTotalGranted(data.total_credits_granted || Math.max(50, data.credits || 50))
      } catch {
        // Backend offline
      }
    }
    loadBalance()
  }, [user.id, user.email])

  const loadStream = (urlToLoad: string) => {
    const clean = urlToLoad.trim()
    const video = videoRef.current
    if (!clean || !video) return

    if (hlsRef.current) {
      hlsRef.current.destroy()
      hlsRef.current = null
    }
    setLevels([])
    setAudioTracks([])
    setSelectedLevel(-1)
    setSelectedAudio(0)
    setIsError(false)

    if (Hls.isSupported()) {
      setStatus('Loading manifest...')
      const hls = new Hls()
      hlsRef.current = hls
      hls.loadSource(clean)
      hls.attachMedia(video)

      hls.on(Hls.Events.MANIFEST_PARSED, (_, data) => {
        setStatus(`Ready — ${data.levels.length} quality level(s), ${hls.audioTracks.length || 1} audio track(s).`)
        setLevels(
          data.levels.map((lvl, idx) => ({
            index: idx,
            label: `${lvl.height || '?'}p (${Math.round((lvl.bitrate || 0) / 1000)} kbps)`,
          }))
        )
        setAudioTracks(
          hls.audioTracks.map((t, idx) => ({
            index: idx,
            label: t.name || t.lang || `Track ${idx + 1}`,
          }))
        )
        video.play().catch(() => {})
      })

      hls.on(Hls.Events.ERROR, (_, data) => {
        if (data.fatal) {
          setIsError(true)
          setStatus(`Playback error (${data.type}: ${data.details}). Check your bucket CORS & public read policy.`)
        }
      })
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = clean
      setStatus('Using native browser HLS playback.')
      video.play().catch(() => {})
    } else {
      setIsError(true)
      setStatus('HLS is not supported in this browser.')
    }
  }

  useEffect(() => {
    if (initialUrl) loadStream(initialUrl)
    return () => {
      if (hlsRef.current) hlsRef.current.destroy()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialUrl])

  return (
    <div className="app-shell">
      <AppTopbar active="player" user={user} credits={credits} totalGranted={totalGranted} />

      <main className="main-content">
        <div className="section-heading dashboard-heading">
          <div>
            <span className="section-index">STREAM VERIFIER</span>
            <h2>HLS Test Player<span className="accent-text">.</span></h2>
            <p>Verify playback, ABR quality switching, audio tracks, and AES-128 directly from your bucket.</p>
          </div>
          <Link href="/setup" className="topup">
            <span>CORS Guide</span> <ArrowRight size={14} />
          </Link>
        </div>

        <section className="player-card panel" aria-label="HLS stream player">
          <form
            className="player-form"
            onSubmit={(e) => {
              e.preventDefault()
              loadStream(streamUrl)
            }}
          >
            <input
              type="url"
              required
              placeholder="https://your-bucket.s3.ap-south-1.amazonaws.com/.../master.m3u8"
              value={streamUrl}
              onChange={(e) => setStreamUrl(e.target.value)}
              className="font-mono"
              aria-label="HLS master.m3u8 URL"
            />
            <button type="submit" className="hero-primary">
              <Play size={14} fill="currentColor" /> Load Stream
            </button>
          </form>

          <div className="player-controls">
            <label>
              <span>Quality</span>
              <select
                value={selectedLevel}
                disabled={levels.length <= 1}
                onChange={(e) => {
                  const val = Number(e.target.value)
                  setSelectedLevel(val)
                  if (hlsRef.current) hlsRef.current.currentLevel = val
                }}
              >
                <option value={-1}>Auto</option>
                {levels.map((l) => (
                  <option key={l.index} value={l.index}>{l.label}</option>
                ))}
              </select>
            </label>

            <label>
              <span>Audio</span>
              <select
                value={selectedAudio}
                disabled={audioTracks.length === 0}
                onChange={(e) => {
                  const val = Number(e.target.value)
                  setSelectedAudio(val)
                  if (hlsRef.current) hlsRef.current.audioTrack = val
                }}
              >
                {audioTracks.length === 0 ? (
                  <option value={0}>Default</option>
                ) : (
                  audioTracks.map((a) => (
                    <option key={a.index} value={a.index}>{a.label}</option>
                  ))
                )}
              </select>
            </label>
          </div>

          <video ref={videoRef} controls playsInline className="player-video" />

          <div className={`player-status font-mono ${isError ? 'player-status-err' : ''}`}>
            <span>{status}</span>
            {isError && <Link href="/setup" className="text-link">Check S3/R2 CORS setup &rarr;</Link>}
          </div>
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
