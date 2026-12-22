'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowDownToLine,
  ArrowRight,
  AudioLines,
  Check,
  ChevronRight,
  CircleHelp,
  Cloud,
  Copy,
  FileVideo,
  FolderOpen,
  Link2,
  LockKeyhole,
  Play,
  ShieldCheck,
  Sparkles,
  Trash2,
  UploadCloud,
  Zap,
} from 'lucide-react'
import { AppTopbar, AppUser } from '@/components/app-topbar'
import { InlineHlsPlayer } from '@/components/inline-hls-player'
import { PaymentSoonDialog } from '@/components/payment-soon-dialog'
import { UploadQueuedDialog } from '@/components/upload-queued-dialog'
import { API_BASE, getVoneerAccessToken, uploadFormWithProgress, voneerAuthHeaders } from '@/lib/voneer-api'

type Destination = 'r2' | 's3' | 'zip'

type SavedDestination = {
  id: string
  provider: string
  endpoint_url?: string | null
  region?: string | null
  bucket: string
  prefix: string
  key_hint: string
}

const destinations: { id: Destination; label: string; detail?: string }[] = [
  { id: 'r2', label: 'Cloudflare R2', detail: '$0 egress' },
  { id: 's3', label: 'AWS S3' },
  { id: 'zip', label: '24h Temp ZIP' },
]

function Switch({ label, checked, onChange, disabled = false }: { label: string; checked: boolean; onChange?: () => void; disabled?: boolean }) {
  return <button type="button" role="switch" aria-label={label} aria-checked={checked} disabled={disabled} onClick={onChange} className={`switch ${checked ? 'switch-on' : ''}`}><span /></button>
}

function Feature({ icon: Icon, title, description, price, checked, onChange, disabled, children }: { icon: typeof Zap; title: string; description: string; price: string; checked: boolean; onChange?: () => void; disabled?: boolean; children?: React.ReactNode }) {
  return <div className={`feature ${checked ? 'feature-selected' : ''}`}>
    <div className="feature-main"><div className="feature-icon"><Icon size={17} /></div><div className="feature-copy"><div className="feature-title">{title} {disabled && <span className="included">INCLUDED</span>}</div><p>{description}</p></div><div className="feature-end"><span className="feature-price font-mono">{price}</span><Switch label={title} checked={checked} onChange={onChange} disabled={disabled} /></div></div>
    {children}
  </div>
}

export function Workbench({ user }: { user: AppUser }) {
  const [destination, setDestination] = useState<Destination>('zip')
  const [abr, setAbr] = useState(true)
  const [multiAudio, setMultiAudio] = useState(false)
  const [encrypt, setEncrypt] = useState(true)
  const [tracks, setTracks] = useState({ English: true, Hindi: true })
  const [rawFile, setRawFile] = useState<File | null>(null)
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [file, setFile] = useState<{ name: string; size: string; duration: number } | null>(null)
  const [prefix, setPrefix] = useState('Temporary download (24 hours)')
  const [copied, setCopied] = useState(false)

  // Live backend state
  const [apiKey, setApiKey] = useState('')
  const [liveCredits, setLiveCredits] = useState<number | null>(null)
  const [totalGranted, setTotalGranted] = useState(50)
  const [freeTestUsed, setFreeTestUsed] = useState(false)
  const [useFreeTest, setUseFreeTest] = useState(false)
  const [savedDests, setSavedDests] = useState<SavedDestination[]>([])
  const [selectedDestId, setSelectedDestId] = useState<string>('')
  const [termsAccepted, setTermsAccepted] = useState(false)
  const [accountError, setAccountError] = useState<string | null>(null)

  // Job state
  const [jobState, setJobState] = useState<'idle' | 'submitting' | 'queued' | 'processing' | 'completed' | 'failed'>('idle')
  const [progress, setProgress] = useState(0)
  const [liveOutputUrl, setLiveOutputUrl] = useState<string | null>(null)
  const [liveOutputBytes, setLiveOutputBytes] = useState<number | null>(null)
  const [jobError, setJobError] = useState<string | null>(null)
  const [uploadPct, setUploadPct] = useState(0)
  const [activeJobId, setActiveJobId] = useState<string | null>(null)
  const [queuedNoticeOpen, setQueuedNoticeOpen] = useState(false)
  const [topUpOpen, setTopUpOpen] = useState(false)

  const inputRef = useRef<HTMLInputElement>(null)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const audioCount = Object.values(tracks).filter(Boolean).length
  const creditsPerMin = 10 + (abr ? 8 : 0) + (multiAudio ? Math.max(0, audioCount - 1) * 2 : 0) + (encrypt ? 3 : 0)
  const durationMin = file?.duration ?? 0
  const credits = !file ? 0 : useFreeTest ? 0 : Math.max(20, Math.round(durationMin * creditsPerMin))
  const size = !file ? 0 : Math.round(durationMin * (abr ? 10 : 7.5) + (encrypt ? durationMin * 1.8 : 0) + (multiAudio ? Math.max(0, audioCount - 1) * durationMin * 1.2 : 0))

  const refreshMe = async (key: string) => {
    try {
      const res = await fetch(`${API_BASE}/api/me`, { headers: voneerAuthHeaders(key) })
      if (!res.ok) {
        setAccountError(`Could not load your wallet and saved buckets (HTTP ${res.status}).`)
        return false
      }
      const data = await res.json()
      setLiveCredits(data.credits)
      setTotalGranted(data.total_credits_granted || Math.max(50, data.credits || 50))
      setFreeTestUsed(Boolean(data.free_test_used))
      setSavedDests(data.destinations || [])
      const matching = (data.destinations || []).filter((d: SavedDestination) => d.provider === destination)
      if (matching.length > 0 && !selectedDestId) {
        setSelectedDestId(matching[0].id)
      }
      return true
    } catch {
      setAccountError('Could not connect to VONEER. Refresh the page or sign in again; your data has not been deleted.')
      return false
    }
  }

  useEffect(() => {
    const initSession = async () => {
      setApiKey('')
      setLiveCredits(null)
      setSavedDests([])
      setAccountError(null)
      const termsStored = typeof window !== 'undefined' && window.localStorage.getItem('voneer_terms_accepted') === 'true'
      if (termsStored) setTermsAccepted(true)

      if (typeof window !== 'undefined') {
        const q = new URLSearchParams(window.location.search)
        if (q.has('abr')) setAbr(q.get('abr') === '1')
        if (q.has('audio')) setMultiAudio(q.get('audio') === '1')
        if (q.has('encrypt')) setEncrypt(q.get('encrypt') === '1')
        const destParam = q.get('dest')
        if (destParam === 'r2' || destParam === 's3' || destParam === 'zip') {
          setDest(destParam)
        }
      }

      const key = await getVoneerAccessToken()
      if (key) {
        setApiKey(key)
        await refreshMe(key)
      } else {
        setAccountError('Could not authenticate with VONEER. Refresh the page or sign in again; your data has not been deleted.')
      }
    }
    initSession()
    return () => {
      if (pollRef.current) clearInterval(pollRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.id, user.email])

  const removeDestination = async (destId: string) => {
    if (!apiKey) return
    await fetch(`${API_BASE}/api/destinations/${destId}`, {
      method: 'DELETE',
      headers: voneerAuthHeaders(apiKey),
    })
    if (selectedDestId === destId) setSelectedDestId('')
    await refreshMe(apiKey)
  }

  const submitJob = async () => {
    if (!rawFile || !apiKey) {
      setJobState('failed')
      setJobError(!apiKey ? 'Connect FastAPI above before starting a job.' : 'Select a local MP4/MOV video file first.')
      document.getElementById('output')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }
    if (pollRef.current) clearInterval(pollRef.current)
    setJobState('submitting')
    setJobError(null)
    setLiveOutputUrl(null)
    setLiveOutputBytes(null)
    setUploadPct(0)
    setProgress(2)
    document.getElementById('output')?.scrollIntoView({ behavior: 'smooth', block: 'center' })

    try {
      const form = new FormData()
      form.append('file', rawFile)
      form.append('abr', String(abr))
      form.append('encrypt_and_sprites', String(encrypt))
      form.append('destination_type', destination)
      if ((destination === 'r2' || destination === 's3') && selectedDestId) {
        form.append('destination_id', selectedDestId)
      }
      form.append('use_free_test', String(useFreeTest))

      const data = await uploadFormWithProgress<{ job_id: string }>(
        `${API_BASE}/api/jobs`,
        apiKey,
        form,
        (pct) => {
          setUploadPct(pct)
          setProgress(Math.max(2, Math.round(pct * 0.1)))
        }
      )

      setActiveJobId(data.job_id)
      setJobState('queued')
      setProgress(10)
      setQueuedNoticeOpen(true)

      pollRef.current = setInterval(async () => {
        try {
          const p = await fetch(`${API_BASE}/api/jobs/${data.job_id}`, { headers: voneerAuthHeaders(apiKey) })
          if (!p.ok) return
          const job = await p.json()
          setProgress(job.progress || 10)
          if (job.status === 'processing') setJobState('processing')
          if (job.status === 'completed') {
            if (pollRef.current) clearInterval(pollRef.current)
            setJobState('completed')
            setProgress(100)
            setLiveOutputUrl(job.output_url?.startsWith('/') ? `${API_BASE}${job.output_url}` : job.output_url)
            setLiveOutputBytes(job.output_bytes)
            refreshMe(apiKey)
          } else if (job.status === 'failed') {
            if (pollRef.current) clearInterval(pollRef.current)
            setJobState('failed')
            setJobError(job.error || 'Transcoding failed')
            refreshMe(apiKey)
          }
        } catch {
          // keep polling
        }
      }, 1500)
    } catch (err) {
      setJobState('failed')
      setJobError(err instanceof Error ? err.message : 'Failed to submit job')
    }
  }

  const downloadZip = async () => {
    if (!liveOutputUrl || !apiKey) return
    const res = await fetch(liveOutputUrl, { headers: voneerAuthHeaders(apiKey) })
    if (!res.ok) return
    const blob = await res.blob()
    const blobUrl = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = blobUrl
    a.download = `${activeJobId || 'voneer'}_hls.zip`
    a.click()
    URL.revokeObjectURL(blobUrl)
  }

  const acceptSelectedFile = (selected: File) => {
    setRawFile(selected)
    const videoUrl = URL.createObjectURL(selected)
    const video = document.createElement('video')
    video.preload = 'metadata'
    video.onloadedmetadata = () => {
      const durMin = Math.max(1 / 60, video.duration / 60)
      setFile({ name: selected.name, size: `${(selected.size / 1024 / 1024).toFixed(1)} MB`, duration: durMin })
      if (!freeTestUsed && video.duration <= 60) setUseFreeTest(true)
      URL.revokeObjectURL(videoUrl)
    }
    video.onerror = () => {
      setFile({ name: selected.name, size: `${(selected.size / 1024 / 1024).toFixed(1)} MB`, duration: 10 })
      URL.revokeObjectURL(videoUrl)
    }
    video.src = videoUrl
  }

  const chooseFile = (selected?: File) => {
    if (!selected) return
    const alreadyAccepted = typeof window !== 'undefined' && window.localStorage.getItem('voneer_720p_advisory_accepted') === 'true'
    if (!alreadyAccepted) {
      setPendingFile(selected)
      return
    }
    acceptSelectedFile(selected)
  }

  const setDest = (id: Destination) => {
    setDestination(id)
    setPrefix(id === 'r2' ? 'r2://my-courses/module-1/' : id === 's3' ? 's3://my-courses/module-1/' : 'Temporary download (24 hours)')
    const matching = savedDests.filter(d => d.provider === id)
    setSelectedDestId(matching.length > 0 ? matching[0].id : '')
  }

  const isLiveMode = Boolean(rawFile && apiKey)
  const insufficientCredits = Boolean(file && liveCredits !== null && !useFreeTest && credits > liveCredits)
  const destText = destination === 'zip' ? 'ready as 24h ZIP' : destination === 's3' ? 'pushed to S3' : 'pushed to R2'
  const modeSummary = `${abr ? 'ABR (720p/480p/360p)' : '720p HLS'}${encrypt ? ' • AES-128' : ''}`
  const durationLabel = file ? `${Math.floor(file.duration)}:${String(Math.round((file.duration % 1) * 60) % 60).padStart(2, '0')}` : '0:00'

  return <div className="app-shell">
    <AppTopbar active="dashboard" user={user} credits={liveCredits} totalGranted={totalGranted} />
    <main id="top" className="main-content">
      {accountError && <p className="account-load-error" role="alert">{accountError}</p>}
      <div className="section-heading dashboard-heading"><div><span className="section-index">01 / TRANSCODE WORKBENCH</span><h2>Ready when you are<span className="accent-text">.</span></h2><p>Set up your video, pick your modules, and push straight to your storage.</p></div><span className="demo-badge"><span className="tiny-dot" /> {apiKey ? 'READY' : 'CONNECTING...'}</span></div>

      <section className="workbench panel" aria-label="Transcode workbench"><div className="work-column input-column"><div className="column-heading"><span className="step-number">01</span><div><h3>Input & destination</h3><p>First, tell us what goes where.</p></div></div>
        <div className="field-label"><span>YOUR VIDEO</span><span className="label-right">MP4 OR MOV · 720P MAX OUTPUT</span></div>
        <div className="dropzone" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); chooseFile(e.dataTransfer.files[0]) }}><div className="upload-icon"><UploadCloud size={23} /></div><strong>Drop your video here</strong><p>or <button type="button" className="text-link" onClick={() => inputRef.current?.click()}>browse MP4 / MOV files</button></p><span className="drop-hint">MP4, MOV up to 1080p input</span><input ref={inputRef} type="file" accept="video/mp4,video/quicktime" className="sr-only" aria-label="Choose a video" onChange={e => chooseFile(e.target.files?.[0])} /></div>
        {file && (
          <>
            <div className="file-card"><div className="file-icon"><FileVideo size={18} /></div><div className="file-details"><strong>{file.name}</strong><span className="font-mono">{file.size} <i>•</i> {durationLabel}</span></div><span className="file-check"><Check size={15} /></span></div>
            <div className="detected"><AudioLines size={14} /><span>AUDIO</span><span className="track">Auto-detected on upload via ffprobe</span></div>
          </>
        )}
        <div className="field-label destination-label"><span>DELIVERY DESTINATION</span><CircleHelp size={14} /></div><div className="destination-options" role="group" aria-label="Delivery destination">{destinations.map(d => <button type="button" key={d.id} onClick={() => setDest(d.id)} aria-pressed={destination === d.id} className={`destination ${destination === d.id ? 'destination-active' : ''}`}>{d.id === 'zip' ? <ArrowDownToLine size={15} /> : <Cloud size={15} />}<span>{d.label}{d.detail && <small>{d.detail}</small>}</span>{destination === d.id && <Check className="destination-check" size={14} />}</button>)}</div>
        <label htmlFor="prefix" className="field-label prefix-label"><span>BUCKET PREFIX</span><span className="label-right">DESTINATION PATH</span></label><div className="prefix-input"><FolderOpen size={16} /><input id="prefix" value={prefix} disabled={destination === 'zip'} onChange={e => setPrefix(e.target.value)} /><ChevronRight size={15} /></div>

        {(destination === 'r2' || destination === 's3') && (
          <div className="dest-creds">
            <div className="vault-head">
              <span className="field-label">SELECT SAVED {destination.toUpperCase()} BUCKET</span>
              <Link href="/buckets" className="text-link">+ Add / Manage Buckets &rarr;</Link>
            </div>
            {savedDests.filter(d => d.provider === destination).length > 0 ? (
              <div className="vault-list">
                {savedDests.filter(d => d.provider === destination).map(d => (
                  <div key={d.id} className={`vault-item ${selectedDestId === d.id ? 'vault-item-active' : ''}`}>
                    <button type="button" className="vault-select" onClick={() => setSelectedDestId(d.id)}>
                      <Cloud size={14} />
                      <span><strong>{d.bucket}</strong> <small className="font-mono">{d.region || 'auto'} · {d.key_hint}</small></span>
                      {selectedDestId === d.id && <Check size={14} className="vault-check" />}
                    </button>
                    <button type="button" className="vault-del" onClick={() => removeDestination(d.id)} aria-label={`Remove ${d.bucket}`}>
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="vault-empty-note">
                No saved {destination.toUpperCase()} buckets yet. <Link href="/buckets" className="text-link">Add an encrypted bucket in Vault &rarr;</Link>
              </p>
            )}
          </div>
        )}

        <p className="input-note"><LockKeyhole size={13} /> {apiKey ? 'Keys are encrypted with Fernet at rest. Use write-only bucket tokens.' : 'Connect API above to push to real buckets, or run in demo mode.'} <Link href="/setup" className="text-link">Bucket &amp; CORS Setup Guide &rarr;</Link></p>
      </div><div className="work-column options-column"><div className="column-heading"><span className="step-number">02</span><div><h3>Make it yours</h3><p>Pick the features you need. Skip the ones you don&apos;t.</p></div></div><div className="field-label"><span>PROCESSING OPTIONS</span><span className="label-right">CREDITS PER MINUTE</span></div><div className="features"><Feature icon={Play} title="720p HLS Base" description="Stream-ready, everywhere" price="10 cr/min" checked disabled /><Feature icon={Zap} title="ABR Ladder" description="720p / 480p / 360p" price="+8 cr/min" checked={abr} onChange={() => setAbr(!abr)} /><Feature icon={AudioLines} title="Multi-Audio Track Selection" description="Let viewers choose their language" price="+2 cr/min" checked={multiAudio} onChange={() => setMultiAudio(!multiAudio)}>{multiAudio && <fieldset className="audio-options"><legend className="sr-only">Select audio tracks</legend>{(['English', 'Hindi'] as const).map(track => <label key={track}><input type="checkbox" checked={tracks[track]} onChange={() => { if (tracks[track] && audioCount === 1) return; setTracks({ ...tracks, [track]: !tracks[track] }) }} /> {track}</label>)}<span>per extra track</span></fieldset>}</Feature><Feature icon={LockKeyhole} title="AES-128 + Hover Sprites" description="Encryption & VTT preview thumbnails" price="+3 cr/min" checked={encrypt} onChange={() => setEncrypt(!encrypt)} /></div>
        {!freeTestUsed && file && file.duration <= 1 && (
          <label className="free-test-toggle">
            <input type="checkbox" checked={useFreeTest} onChange={() => setUseFreeTest(!useFreeTest)} />
            <span>Use my <strong>1 free &le;1-min test</strong> (0 credits deducted)</span>
          </label>
        )}
        <div className="estimate"><div><span className="estimate-label">YOUR ESTIMATE <CircleHelp size={13} /></span><div className="estimate-cost font-mono">{!file ? '—' : useFreeTest ? '0 credits (FREE TEST)' : `${credits} credits`}</div><span className="estimate-note">{file ? <>For {durationLabel} of video <span>·</span> {creditsPerMin} cr/min</> : 'Select a video to calculate'}</span></div><div className="estimate-output"><span>EST. OUTPUT</span><strong className="font-mono">{file ? `~${size} MB` : '—'}</strong></div></div>
        {insufficientCredits && (
          <div className="insufficient-banner" role="alert">
            <span>
              Low credit balance (need <strong>{credits.toLocaleString()} cr</strong>, you have <strong>{liveCredits?.toLocaleString()} cr</strong>).
            </span>
            <button type="button" className="text-link" onClick={() => setTopUpOpen(true)}>
              Top up credits &rarr;
            </button>
          </div>
        )}
        <label className="terms-gate">
          <input
            type="checkbox"
            checked={termsAccepted}
            onChange={(e) => {
              const checked = e.target.checked
              setTermsAccepted(checked)
              if (typeof window !== 'undefined') window.localStorage.setItem('voneer_terms_accepted', String(checked))
            }}
          />
          <span>I accept the <Link href="/terms" className="text-link">Terms &amp; Conditions</Link> (zero-retention &amp; 720p rules).</span>
        </label>
        <button type="button" className="process-button" disabled={!termsAccepted || !rawFile || !apiKey || insufficientCredits || jobState === 'submitting' || jobState === 'queued' || jobState === 'processing'} onClick={submitJob}>{jobState === 'submitting' ? `UPLOADING (${uploadPct}%)...` : `PROCESS & PUSH TO ${destination === 'zip' ? 'ZIP' : 'BUCKET'}`} <ArrowRight size={18} /></button><p className="process-note"><ShieldCheck size={14} /> {isLiveMode ? 'Ready — uploads to FastAPI & processes via worker.' : 'Connect FastAPI above and select a local MP4/MOV file.'}</p>
      </div></section>
      <div className="section-heading output-heading" id="output"><div><span className="section-index">02 / THE HANDOFF</span><h2>Delivered, then deleted<span className="accent-text">.</span></h2><p>A little proof that your files are right where they belong.</p></div><span className="sample-label">{jobState === 'idle' ? 'WAITING FOR JOB' : jobState.toUpperCase()} <Sparkles size={14} /></span></div>
      <section className="output-card panel" aria-label="Job output">
        {jobState === 'idle' ? (
          <div className="output-empty">
            <FileVideo size={22} />
            <div>
              <strong>No active job yet</strong>
              <p>Connect your FastAPI key, select a video above, and click Process to stream real progress and output here.</p>
            </div>
          </div>
        ) : (
          <>
            <div className="output-top"><div className="output-file"><div className="output-icon"><FileVideo size={20} /></div><div><strong>{file?.name || 'Video'}</strong><p>{jobState === 'failed' ? 'Failed' : progress < 100 ? 'Processing' : 'Completed'} <span>•</span> {durationLabel} duration <span>•</span> {modeSummary}</p></div></div><div className="complete-badge"><Check size={14} /> {jobState.toUpperCase()}</div></div>
            <div className="progress-label"><span>{jobError ? jobError : jobState === 'submitting' ? `UPLOADING VIDEO (${uploadPct}%)...` : progress < 100 ? 'TRANSCODING & PUSHING...' : 'PROCESSING COMPLETE'}</span><strong className="font-mono">{jobState === 'submitting' ? `${uploadPct}%` : `${progress}%`}</strong></div>
            <div className="progress-track"><div style={{ width: `${progress}%`, transition: 'width 0.25s ease' }} /></div>
            <div className="output-bottom">
              <div className="output-url">
                <span className="field-label">{destination === 'zip' ? 'DOWNLOAD URL' : 'PLAYBACK URL'} <span className="hls-badge">{destination === 'zip' ? 'ZIP' : 'HLS'}</span></span>
                <div className="url-box">
                  <Link2 size={16} />
                  <span className="font-mono">{liveOutputUrl || 'Waiting for worker output...'}</span>
                  {liveOutputUrl && destination === 'zip' ? (
                    <button type="button" onClick={downloadZip} aria-label="Download ZIP output"><ArrowDownToLine size={16} /></button>
                  ) : liveOutputUrl ? (
                    <>
                      <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(liveOutputUrl); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { setCopied(false) } }} aria-label="Copy playback URL">{copied ? <Check size={16} /> : <Copy size={16} />}</button>
                      <Link href={`/player?url=${encodeURIComponent(liveOutputUrl)}`} className="test-play-link" title="Test stream in Player">
                        <Play size={14} />
                      </Link>
                    </>
                  ) : null}
                </div>
              </div>
              <div className="proof">
                <ShieldCheck size={19} />
                <div><strong>Zero-retention, verified <span>✓</span></strong><p>{jobState === 'failed' ? 'Credits refunded · source & temp files deleted' : progress < 100 ? 'Cleaning up after delivery...' : `${destText} · source & temp files deleted`}</p></div>
                <span className="zero-kb font-mono">{liveOutputBytes ? `${(liveOutputBytes / 1024 / 1024).toFixed(1)} MB out · 0 KB kept` : progress < 100 ? '...' : '0 KB'}</span>
              </div>
            </div>
            {jobState === 'completed' && liveOutputUrl && destination !== 'zip' && (
              <InlineHlsPlayer streamUrl={liveOutputUrl} />
            )}
          </>
        )}
      </section>
    </main>
    {pendingFile && (
      <div className="advisory-backdrop" role="dialog" aria-modal="true" aria-labelledby="advisory-title">
        <div className="advisory-modal panel">
          <span className="section-index">FOUNDATION PHASE · 720P NOTICE</span>
          <h3 id="advisory-title">Outputs are capped at 720p for now</h3>
          <p>
            You can upload any resolution (1080p, 4K, etc.), and VONEER will automatically scale your output to <strong>720p max</strong> before packaging. We are actively upgrading VONEER—higher resolutions are coming soon. Stay tuned!
          </p>
          <div className="advisory-actions">
            <button
              type="button"
              className="hero-secondary"
              onClick={() => {
                setPendingFile(null)
                if (inputRef.current) inputRef.current.value = ''
              }}
            >
              Reject
            </button>
            <button
              type="button"
              className="hero-primary"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  window.localStorage.setItem('voneer_720p_advisory_accepted', 'true')
                }
                const f = pendingFile
                setPendingFile(null)
                acceptSelectedFile(f)
              }}
            >
              Accept &amp; Continue <ArrowRight size={15} />
            </button>
          </div>
        </div>
      </div>
    )}
    <UploadQueuedDialog
      open={queuedNoticeOpen}
      jobId={activeJobId}
      filename={file?.name}
      onClose={() => setQueuedNoticeOpen(false)}
    />
    <PaymentSoonDialog
      open={topUpOpen}
      onClose={() => setTopUpOpen(false)}
      onSuccess={(newBalance) => setLiveCredits(newBalance)}
    />
    <footer><div className="footer-inner"><Link href="/" className="footer-brand">VONEER<span>.</span></Link><span>Good video. No strings attached.</span><span className="footer-right"><ShieldCheck size={14} /> Built for zero retention</span></div></footer>
  </div>
}
