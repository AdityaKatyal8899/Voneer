'use client'

import Hls from 'hls.js'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { ArrowRight, AudioLines, Check, Cloud, LockKeyhole, Play, ShieldCheck, Sparkles, UploadCloud, Zap } from 'lucide-react'
import { AppTopbar, AppUser } from '@/components/app-topbar'
import { PublicNav } from '@/components/public-nav'
import { PaymentSoonDialog } from '@/components/payment-soon-dialog'
import { UploadQueuedDialog } from '@/components/upload-queued-dialog'
import { API_BASE, formatHlsError, getCreditRingColor, getVoneerAccessToken, uploadFormWithProgress, voneerAuthHeaders } from '@/lib/voneer-api'

type LevelOption = { index: number; label: string }
type AudioOption = { index: number; label: string }

export function HlsPlayerView({
  user = null,
  initialUrl = '',
}: {
  user?: AppUser | null
  initialUrl?: string
}) {
  const [credits, setCredits] = useState<number | null>(null)
  const [totalGranted, setTotalGranted] = useState(50)
  const [planName, setPlanName] = useState('Free Beta')
  const [freeTestUsed, setFreeTestUsed] = useState(false)
  const [useFreeTest, setUseFreeTest] = useState(false)
  const [apiKey, setApiKey] = useState('')
  const [savedDests, setSavedDests] = useState<{ id: string; provider: string; bucket: string; prefix?: string }[]>([])
  const [selectedDestId, setSelectedDestId] = useState('')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [fileDurationMin, setFileDurationMin] = useState<number | null>(null)
  const [jobBusy, setJobBusy] = useState(false)
  const [jobNotice, setJobNotice] = useState<string | null>(null)
  const [queuedNoticeOpen, setQueuedNoticeOpen] = useState(false)
  const [queuedJobId, setQueuedJobId] = useState<string | null>(null)
  const [topUpOpen, setTopUpOpen] = useState(false)
  const [cfgAbr, setCfgAbr] = useState(true)
  const [cfgAudio, setCfgAudio] = useState(false)
  const [cfgEncrypt, setCfgEncrypt] = useState(true)
  const [cfgDest, setCfgDest] = useState<'r2' | 's3' | 'zip'>('r2')
  const [mobileSlide, setMobileSlide] = useState<0 | 1 | 2>(1)
  const [streamUrl, setStreamUrl] = useState(initialUrl)
  const [levels, setLevels] = useState<LevelOption[]>([])
  const [selectedLevel, setSelectedLevel] = useState(-1)
  const [audioTracks, setAudioTracks] = useState<AudioOption[]>([])
  const [selectedAudio, setSelectedAudio] = useState(0)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [isEncrypted, setIsEncrypted] = useState(false)
  const [status, setStatus] = useState('Paste a master.m3u8 URL and click Load Stream.')
  const [isError, setIsError] = useState(false)

  const videoRef = useRef<HTMLVideoElement>(null)
  const hlsRef = useRef<Hls | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    if (!user?.id && !user?.email) return
    const loadBalance = async () => {
      const key = await getVoneerAccessToken()
      if (!key) return
      setApiKey(key)
      try {
        const res = await fetch(`${API_BASE}/api/me`, { headers: voneerAuthHeaders(key) })
        if (!res.ok) return
        const data = await res.json()
        setCredits(data.credits)
        setTotalGranted(data.total_credits_granted || Math.max(50, data.credits || 50))
        if (data.plan_name) setPlanName(data.plan_name)
        setFreeTestUsed(Boolean(data.free_test_used))
        setSavedDests(data.destinations || [])
      } catch {
        // Backend offline
      }
    }
    loadBalance()
    return () => {
      if (pollRef.current) clearInterval(pollRef.current)
    }
  }, [user?.id, user?.email])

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
    setHasLoaded(false)
    setIsEncrypted(false)
    setIsError(false)

    if (Hls.isSupported()) {
      setStatus('Loading manifest...')
      const hls = new Hls()
      hlsRef.current = hls
      hls.loadSource(clean)
      hls.attachMedia(video)

      hls.on(Hls.Events.MANIFEST_PARSED, (_, data) => {
        setHasLoaded(true)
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

      hls.on(Hls.Events.LEVEL_LOADED, (_, data) => {
        const encrypted = Boolean(
          data.details?.fragments?.some((f) => Boolean(f.decryptdata?.method && f.decryptdata.method !== 'NONE'))
        )
        if (encrypted) setIsEncrypted(true)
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
    if (initialUrl) loadStream(initialUrl)
    return () => {
      if (hlsRef.current) hlsRef.current.destroy()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialUrl])

  const matchingDests = savedDests.filter((d) => d.provider === cfgDest)
  const matchingDest = matchingDests.find((d) => d.id === selectedDestId) || matchingDests[0] || null

  const handleQuickTranscode = async () => {
    if (!selectedFile || !apiKey) return
    if (cfgDest !== 'zip' && !matchingDest) {
      setJobNotice(`Add a saved ${cfgDest.toUpperCase()} bucket in Buckets first.`)
      return
    }
    if (pollRef.current) clearInterval(pollRef.current)
    setJobBusy(true)
    setJobNotice('Uploading video...')
    try {
      const form = new FormData()
      form.append('file', selectedFile)
      form.append('abr', String(cfgAbr))
      form.append('encrypt_and_sprites', String(cfgEncrypt))
      form.append('destination_type', cfgDest)
      form.append('use_free_test', String(useFreeTest))
      if (cfgDest !== 'zip' && matchingDest) {
        form.append('destination_id', matchingDest.id)
      }
      const data = await uploadFormWithProgress<{ job_id: string }>(
        `${API_BASE}/api/jobs`,
        apiKey,
        form,
        (pct) => setJobNotice(`Uploading video (${pct}%)...`)
      )

      const jobId = data.job_id as string
      setQueuedJobId(jobId)
      setQueuedNoticeOpen(true)
      setJobNotice('Queued for worker (0%)...')

      pollRef.current = setInterval(async () => {
        try {
          const jr = await fetch(`${API_BASE}/api/jobs/${jobId}`, { headers: voneerAuthHeaders(apiKey) })
          if (!jr.ok) return
          const jd = await jr.json()
          if (jd.status === 'completed') {
            if (pollRef.current) clearInterval(pollRef.current)
            setJobBusy(false)
            if (jd.output_url && cfgDest !== 'zip') {
              setJobNotice('Completed! Playing stream...')
              setStreamUrl(jd.output_url)
              setMobileSlide(1)
              loadStream(jd.output_url)
            } else {
              setJobNotice('ZIP ready in Jobs.')
            }
          } else if (jd.status === 'failed') {
            if (pollRef.current) clearInterval(pollRef.current)
            setJobBusy(false)
            setJobNotice(jd.error || 'Transcoding failed.')
          } else {
            setJobNotice(`${jd.status === 'processing' ? 'Transcoding' : 'Queued'} (${jd.progress || 0}%)...`)
          }
        } catch {
          // Ignore transient poll error
        }
      }, 2500)
    } catch (err) {
      setJobBusy(false)
      setJobNotice(err instanceof Error ? err.message : 'Upload failed')
    }
  }

  return (
    <div className={user ? 'app-shell' : 'landing-shell'}>
      {user ? (
        <AppTopbar active="player" user={user} credits={credits} totalGranted={totalGranted} />
      ) : (
        <PublicNav user={null} active="player" />
      )}

      <main className="main-content player-page-main">
        <div className="section-heading dashboard-heading">
          <div>
            <span className="section-index">STREAM VERIFIER</span>
            <h2>HLS Test Player<span className="accent-text">.</span></h2>
            <p>Verify playback, ABR quality switching, audio tracks, and AES-128 segment encryption directly from your bucket. Client-side only — pasted .m3u8 URLs are never stored or logged.</p>
          </div>
          <Link href="/setup" className="topup">
            <span>CORS Guide</span> <ArrowRight size={14} />
          </Link>
        </div>

        {(() => {
          const detectedAbr = hasLoaded && levels.length > 1
          const detectedAudio = hasLoaded && audioTracks.length > 1
          const detectedEncrypt = hasLoaded && isEncrypted
          const matchedRate = 10 + (detectedAbr ? 8 : 0) + (detectedAudio ? 2 : 0) + (detectedEncrypt ? 3 : 0)
          const cfgRate = 10 + (cfgAbr ? 8 : 0) + (cfgAudio ? 2 : 0) + (cfgEncrypt ? 3 : 0)
          const estCredits =
            fileDurationMin !== null
              ? useFreeTest
                ? 0
                : Math.max(20, Math.round(fileDurationMin * cfgRate))
              : null
          const insufficientCredits = Boolean(
            estCredits !== null && credits !== null && !useFreeTest && estCredits > credits
          )
          const durationLabel =
            fileDurationMin !== null
              ? `${Math.floor(fileDurationMin)}:${String(Math.round((fileDurationMin % 1) * 60) % 60).padStart(2, '0')}`
              : null
          const workbenchHref = user
            ? `/dashboard?abr=${cfgAbr ? '1' : '0'}&audio=${cfgAudio ? '1' : '0'}&encrypt=${cfgEncrypt ? '1' : '0'}&dest=${cfgDest}`
            : '/dashboard'
          const creditPct = credits !== null ? Math.max(0, Math.min(100, Math.round((credits / Math.max(1, totalGranted)) * 100))) : 0
          const ringColor = credits !== null ? getCreditRingColor(credits, totalGranted) : 'var(--lime)'

          return (
            <>
              <div className="player-slide-tabs" role="tablist" aria-label="Player workbench panels">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mobileSlide === 0}
                  className={`player-slide-tab font-mono ${mobileSlide === 0 ? 'player-slide-tab-active' : ''}`}
                  onClick={() => setMobileSlide(0)}
                >
                  01 · {user ? 'Upload & Config' : 'Modules'}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mobileSlide === 1}
                  className={`player-slide-tab font-mono ${mobileSlide === 1 ? 'player-slide-tab-active' : ''}`}
                  onClick={() => setMobileSlide(1)}
                >
                  02 · Player
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mobileSlide === 2}
                  className={`player-slide-tab font-mono ${mobileSlide === 2 ? 'player-slide-tab-active' : ''}`}
                  onClick={() => setMobileSlide(2)}
                >
                  03 · {user ? 'Wallet & Run' : 'Transcode'}
                </button>
              </div>
              <div className="player-slides-viewport">
                <div className="player-workbench-grid" data-slide={mobileSlide}>
              {/* Left Panel: Stream Inspector (signed out) OR Quick Transcode Config (signed in) */}
              <aside className="player-side-card panel" aria-label={user ? 'Quick transcode configuration' : 'Stream inspector'}>
                <span className="section-index">
                  <Sparkles size={12} /> {user ? 'QUICK TRANSCODE CONFIG' : hasLoaded ? 'STREAM INSPECTOR' : 'TRANSCODE MODULES'}
                </span>
                <h3>{user ? 'Configure next job' : hasLoaded ? 'Detected in stream' : 'Need an .m3u8 from MP4?'}</h3>
                {hasLoaded && (
                  <div className="player-telemetry-pill font-mono">
                    Stream: {levels.length} lvl · {Math.max(1, audioTracks.length)} audio · {isEncrypted ? 'AES-128' : 'Clear'}
                  </div>
                )}
                {!user && (
                  <p>
                    {hasLoaded
                      ? `${levels.length} quality level${levels.length === 1 ? '' : 's'} · ${Math.max(1, audioTracks.length)} audio · ${isEncrypted ? 'AES-128' : 'Unencrypted'}`
                      : 'VONEER converts raw 1080p MP4/MOV into HLS with the modules below:'}
                  </p>
                )}

                {user ? (
                  <>
                    <button
                      type="button"
                      className="player-upload-box"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <UploadCloud size={15} />
                      <span>
                        {selectedFile
                          ? `${selectedFile.name} (${(selectedFile.size / 1024 / 1024).toFixed(1)} MB)`
                          : 'Choose MP4 / MOV file'}
                      </span>
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="video/mp4,video/quicktime"
                      className="sr-only"
                      aria-label="Choose video to transcode"
                      onChange={(e) => {
                        const f = e.target.files?.[0] || null
                        setSelectedFile(f)
                        setJobNotice(null)
                        setUseFreeTest(false)
                        if (!f) {
                          setFileDurationMin(null)
                          return
                        }
                        const objUrl = URL.createObjectURL(f)
                        const probe = document.createElement('video')
                        probe.preload = 'metadata'
                        probe.onloadedmetadata = () => {
                          const mins = Math.max(1 / 60, probe.duration / 60)
                          setFileDurationMin(mins)
                          if (!freeTestUsed && probe.duration <= 60) setUseFreeTest(true)
                          URL.revokeObjectURL(objUrl)
                        }
                        probe.onerror = () => {
                          setFileDurationMin(null)
                          URL.revokeObjectURL(objUrl)
                        }
                        probe.src = objUrl
                      }}
                    />
                    <div className="player-match-pills player-match-col" role="group" aria-label="Transcode modules">
                      <div className="player-match-pill player-match-pill-on font-mono">
                        <Play size={11} /> 720p HLS Base (10 cr/m)
                      </div>
                      <button
                        type="button"
                        onClick={() => setCfgAbr(!cfgAbr)}
                        aria-pressed={cfgAbr}
                        className={`player-match-pill player-cfg-btn font-mono ${cfgAbr ? 'player-match-pill-on' : ''}`}
                      >
                        <Zap size={11} /> ABR Ladder (+8 cr/m)
                      </button>
                      <button
                        type="button"
                        onClick={() => setCfgAudio(!cfgAudio)}
                        aria-pressed={cfgAudio}
                        className={`player-match-pill player-cfg-btn font-mono ${cfgAudio ? 'player-match-pill-on' : ''}`}
                      >
                        <AudioLines size={11} /> Multi-Audio (+2 cr/m)
                      </button>
                      <button
                        type="button"
                        onClick={() => setCfgEncrypt(!cfgEncrypt)}
                        aria-pressed={cfgEncrypt}
                        className={`player-match-pill player-cfg-btn font-mono ${cfgEncrypt ? 'player-match-pill-on' : ''}`}
                      >
                        <LockKeyhole size={11} /> AES-128 + Sprites (+3 cr/m)
                      </button>
                    </div>
                    <div className="player-dest-row" role="group" aria-label="Target destination">
                      {(['r2', 's3', 'zip'] as const).map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => {
                            setCfgDest(d)
                            const first = savedDests.find((item) => item.provider === d)
                            setSelectedDestId(first ? first.id : '')
                          }}
                          className={`player-dest-btn font-mono ${cfgDest === d ? 'player-dest-btn-on' : ''}`}
                        >
                          {d.toUpperCase()}
                        </button>
                      ))}
                    </div>
                    {cfgDest !== 'zip' && matchingDests.length > 0 && (
                      <select
                        className="player-bucket-select font-mono"
                        aria-label={`Select ${cfgDest.toUpperCase()} bucket`}
                        value={matchingDest?.id || ''}
                        onChange={(e) => setSelectedDestId(e.target.value)}
                      >
                        {matchingDests.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.bucket}{d.prefix ? `/${d.prefix}` : ''}
                          </option>
                        ))}
                      </select>
                    )}
                    {cfgDest !== 'zip' && !matchingDest && (
                      <Link href="/buckets" className="text-link player-bucket-warn">
                        No saved {cfgDest.toUpperCase()} bucket — add one &rarr;
                      </Link>
                    )}
                    {jobNotice && <p className="player-job-notice font-mono">{jobNotice}</p>}
                  </>
                ) : (
                  <div className="player-match-pills player-match-col">
                    <span className="player-match-pill player-match-pill-on font-mono">
                      <Play size={11} /> 720p HLS Base (10 cr/m)
                    </span>
                    <span className={`player-match-pill font-mono ${detectedAbr || !hasLoaded ? 'player-match-pill-on' : ''}`}>
                      <Zap size={11} /> ABR Ladder (+8 cr/m)
                    </span>
                    <span className={`player-match-pill font-mono ${detectedAudio ? 'player-match-pill-on' : ''}`}>
                      <AudioLines size={11} /> Multi-Audio (+2 cr/m)
                    </span>
                    <span className={`player-match-pill font-mono ${detectedEncrypt || !hasLoaded ? 'player-match-pill-on' : ''}`}>
                      <LockKeyhole size={11} /> AES-128 + Sprites (+3 cr/m)
                    </span>
                  </div>
                )}
              </aside>

              {/* Center Panel: Compact HLS Player */}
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
                    placeholder="https://your-bucket.../master.m3u8"
                    value={streamUrl}
                    onChange={(e) => setStreamUrl(e.target.value)}
                    className="font-mono"
                    aria-label="HLS master.m3u8 URL"
                  />
                  <button type="submit" className="hero-primary">
                    <Play size={14} fill="currentColor" /> Load
                  </button>
                  <button
                    type="button"
                    className="hero-secondary player-sample-btn"
                    onClick={() => {
                      const sample = 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8'
                      setStreamUrl(sample)
                      loadStream(sample)
                    }}
                  >
                    Sample ABR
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

              {/* Right Panel: Account & Credits (signed in) OR Beta Trial CTA (signed out) */}
              <aside className="player-side-card panel" aria-label={user ? 'Account and remaining credits' : 'Transcode with Voneer'}>
                {user ? (
                  <>
                    <div className="player-account-head">
                      <span className="section-index">ACCOUNT WALLET</span>
                      <strong>{user.name || user.email || 'Creator'}</strong>
                      <small className="font-mono">{planName}</small>
                    </div>
                    <div className="player-transcode-rate">
                      <span>REMAINING CREDITS</span>
                      <strong className="font-mono" style={{ color: ringColor }}>
                        {credits !== null ? `${credits.toLocaleString()} cr` : 'Connect FastAPI'}
                      </strong>
                      <div className="player-credit-bar" aria-hidden="true">
                        <div style={{ width: `${creditPct}%`, background: ringColor }} />
                      </div>
                      <small>
                        {credits !== null ? `${Math.floor(credits / 10).toLocaleString()} base mins left` : '—'}
                      </small>
                    </div>
                    <div className="player-estimate-box">
                      <span>JOB ESTIMATE</span>
                      <strong className="font-mono">
                        {estCredits !== null
                          ? useFreeTest
                            ? '0 cr (FREE TEST)'
                            : `~${estCredits.toLocaleString()} cr`
                          : '—'}
                      </strong>
                      <small className="font-mono">
                        {durationLabel ? `${durationLabel} · ${cfgRate} cr/m` : `Select video (${cfgRate} cr/m)`}
                      </small>
                    </div>
                    {!freeTestUsed && fileDurationMin !== null && fileDurationMin <= 1 && (
                      <label className="player-free-check">
                        <input type="checkbox" checked={useFreeTest} onChange={() => setUseFreeTest(!useFreeTest)} />
                        <span>Use 1-min free test (0 cr)</span>
                      </label>
                    )}
                    {insufficientCredits && (
                      <div className="insufficient-banner" role="alert">
                        <span>Low credits (need {estCredits?.toLocaleString()} cr).</span>
                        <button type="button" className="text-link" onClick={() => setTopUpOpen(true)}>
                          Top up &rarr;
                        </button>
                      </div>
                    )}
                    <div className="player-transcode-actions player-transcode-actions-col">
                      <button
                        type="button"
                        className="hero-primary"
                        disabled={!selectedFile || !apiKey || jobBusy || insufficientCredits || (cfgDest !== 'zip' && !matchingDest)}
                        onClick={handleQuickTranscode}
                      >
                        <UploadCloud size={15} /> {jobBusy ? 'Processing...' : 'Transcode & Play'} <ArrowRight size={14} />
                      </button>
                      <Link href={workbenchHref} className="hero-secondary">
                        Open Full Workbench
                      </Link>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="player-transcode-rate">
                      <span>{hasLoaded ? 'MATCHING VONEER RATE' : 'FREE BETA TRIAL'}</span>
                      <strong className="font-mono">
                        {hasLoaded ? `${matchedRate} cr/min` : '1 min free + 50 cr'}
                      </strong>
                      <small>
                        <Cloud size={12} /> Direct to your R2 / S3 · <Check size={12} /> 0 KB kept
                      </small>
                    </div>
                    <p>
                      {hasLoaded
                        ? 'Generate streams like this directly from raw MP4/MOV files and push to your own bucket.'
                        : 'Upload raw video, pick your HLS modules, and push straight to your R2 ($0 egress) or S3.'}
                    </p>
                    <div className="player-transcode-actions player-transcode-actions-col">
                      <Link href="/dashboard" className="hero-primary">
                        <UploadCloud size={15} /> {hasLoaded ? 'Transcode Like This' : 'Start Free Transcode'} <ArrowRight size={14} />
                      </Link>
                      <Link href="/pricing" className="hero-secondary">
                        Credit Pricing
                      </Link>
                    </div>
                  </>
                )}
              </aside>
                </div>
              </div>
            </>
          )
        })()}
      </main>

      <UploadQueuedDialog
        open={queuedNoticeOpen}
        jobId={queuedJobId}
        filename={selectedFile?.name}
        onClose={() => setQueuedNoticeOpen(false)}
      />
      <PaymentSoonDialog
        open={topUpOpen}
        onClose={() => setTopUpOpen(false)}
        onSuccess={(newBalance) => setCredits(newBalance)}
      />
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
