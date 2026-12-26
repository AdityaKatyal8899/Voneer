'use client'

import Hls from 'hls.js'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { Play } from 'lucide-react'
import { formatHlsError } from '@/lib/voneer-api'

type LevelOption = { index: number; label: string }
type AudioOption = { index: number; label: string }

export function InlineHlsPlayer({ streamUrl }: { streamUrl: string }) {
  const [urlInput, setUrlInput] = useState(streamUrl)
  const [levels, setLevels] = useState<LevelOption[]>([])
  const [selectedLevel, setSelectedLevel] = useState(-1)
  const [audioTracks, setAudioTracks] = useState<AudioOption[]>([])
  const [selectedAudio, setSelectedAudio] = useState(0)
  const [status, setStatus] = useState('Loading stream...')
  const [isError, setIsError] = useState(false)

  const videoRef = useRef<HTMLVideoElement>(null)
  const hlsRef = useRef<Hls | null>(null)

  const loadSource = (targetUrl: string) => {
    const clean = targetUrl.trim()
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
        setStatus(`Ready — ${data.levels.length} quality level(s), ${Math.max(1, hls.audioTracks.length)} audio track(s).`)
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
          setStatus(formatHlsError(data))
        } else if (data.type === 'networkError') {
          setStatus(`Retrying: ${formatHlsError(data)}`)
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
    setUrlInput(streamUrl)
    if (streamUrl) loadSource(streamUrl)
    return () => {
      if (hlsRef.current) hlsRef.current.destroy()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [streamUrl])

  return (
    <div className="inline-player-wrap">
      <div className="inline-player-head">
        <span className="field-label">LIVE STREAM PREVIEW</span>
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
      </div>

      <form
        className="player-form"
        onSubmit={(e) => {
          e.preventDefault()
          loadSource(urlInput)
        }}
      >
        <input
          type="url"
          required
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          placeholder="https://your-bucket.../master.m3u8"
          className="font-mono"
          aria-label="Test HLS stream URL"
        />
        <button type="submit" className="hero-primary">
          <Play size={13} fill="currentColor" /> Play
        </button>
      </form>

      <video ref={videoRef} controls playsInline className="player-video inline-player-video" />

      <div className={`player-status font-mono ${isError ? 'player-status-err' : ''}`}>
        <span>{status}</span>
        {isError && <Link href="/setup" className="text-link">Check S3/R2 CORS setup &rarr;</Link>}
      </div>
    </div>
  )
}
