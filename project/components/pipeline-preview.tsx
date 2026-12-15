'use client'

import Link from 'next/link'
import { useState } from 'react'
import {
  ArrowRight,
  AudioLines,
  Check,
  Cloud,
  FileCode2,
  Film,
  LockKeyhole,
  Play,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react'

const SAMPLE_STREAM_URL = 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8'

export function PipelinePreview() {
  const [abr, setAbr] = useState(true)
  const [multiAudio, setMultiAudio] = useState(false)
  const [encrypt, setEncrypt] = useState(true)

  const creditsPerMin = 10 + (abr ? 8 : 0) + (multiAudio ? 2 : 0) + (encrypt ? 3 : 0)

  return (
    <section className="pipeline-showcase panel hero-animate" aria-label="Interactive transcoding pipeline preview">
      <div className="pipeline-bar">
        <div className="pipeline-dots" aria-hidden="true">
          <span /><span /><span />
        </div>
        <span className="pipeline-title font-mono">
          VONEER WORKBENCH · LIVE PIPELINE PREVIEW
        </span>
        <Link
          href={`/player?url=${encodeURIComponent(SAMPLE_STREAM_URL)}`}
          className="pipeline-sample-link font-mono"
        >
          <Play size={11} fill="currentColor" /> Play Sample HLS
        </Link>
      </div>

      <div className="pipeline-grid">
        {/* Stage 1: Raw Input */}
        <div className="pipeline-stage">
          <div className="pipeline-stage-head">
            <span className="step-badge font-mono">01 · SOURCE</span>
            <span className="pipeline-meta font-mono">RAW INPUT</span>
          </div>
          <div className="pipeline-video-frame">
            <div className="pipeline-frame-badge font-mono">1080p · H.264</div>
            <div className="pipeline-frame-center">
              <div className="pipeline-play-ring">
                <Film size={18} />
              </div>
              <strong className="font-mono">lecture_04_raw.mp4</strong>
              <span className="font-mono">1920×1080 · 284 MB · 12:40</span>
            </div>
            <div className="pipeline-timeline" aria-hidden="true">
              <span className="pipeline-timeline-fill" />
            </div>
          </div>
        </div>

        {/* Stage 2: Interactive FFmpeg Modules */}
        <div className="pipeline-stage pipeline-stage-mid">
          <div className="pipeline-stage-head">
            <span className="step-badge font-mono">02 · TRANSCODE</span>
            <span className="pipeline-rate font-mono">{creditsPerMin} cr/min</span>
          </div>
          <div className="pipeline-modules" role="group" aria-label="Toggle transcoding modules">
            <div className="pipeline-mod pipeline-mod-locked">
              <Play size={13} />
              <span>720p HLS Base</span>
              <small className="font-mono">10 cr/m</small>
            </div>
            <button
              type="button"
              onClick={() => setAbr(!abr)}
              aria-pressed={abr}
              className={`pipeline-mod ${abr ? 'pipeline-mod-on' : ''}`}
            >
              <Zap size={13} />
              <span>ABR Ladder (720/480/360p)</span>
              <small className="font-mono">+8 cr/m</small>
            </button>
            <button
              type="button"
              onClick={() => setMultiAudio(!multiAudio)}
              aria-pressed={multiAudio}
              className={`pipeline-mod ${multiAudio ? 'pipeline-mod-on' : ''}`}
            >
              <AudioLines size={13} />
              <span>Multi-Audio Track</span>
              <small className="font-mono">+2 cr/m</small>
            </button>
            <button
              type="button"
              onClick={() => setEncrypt(!encrypt)}
              aria-pressed={encrypt}
              className={`pipeline-mod ${encrypt ? 'pipeline-mod-on' : ''}`}
            >
              <LockKeyhole size={13} />
              <span>AES-128 + VTT Sprites</span>
              <small className="font-mono">+3 cr/m</small>
            </button>
          </div>
          <p className="pipeline-hint">
            <Sparkles size={12} /> Click modules to preview output files &amp; credit rate
          </p>
        </div>

        {/* Stage 3: Bucket Output */}
        <div className="pipeline-stage">
          <div className="pipeline-stage-head">
            <span className="step-badge font-mono">03 · YOUR R2 / S3</span>
            <span className="pipeline-zero font-mono"><ShieldCheck size={12} /> 0 KB KEPT</span>
          </div>
          <div className="pipeline-tree font-mono">
            <div className="pipeline-tree-root">
              <Cloud size={13} /> <span>r2://course-assets/mod-4/</span>
            </div>
            <div className="pipeline-tree-row pipeline-tree-highlight">
              <FileCode2 size={12} /> <span>master.m3u8</span> <small>HLS manifest</small>
            </div>
            <div className="pipeline-tree-row">
              <Check size={12} /> <span>720p/seg_001.ts …</span> <small>H.264</small>
            </div>
            {abr && (
              <div className="pipeline-tree-row">
                <Check size={12} /> <span>480p/ &amp; 360p/</span> <small>ABR variants</small>
              </div>
            )}
            {multiAudio && (
              <div className="pipeline-tree-row">
                <Check size={12} /> <span>audio_0/ &amp; audio_1/</span> <small>demuxed AAC</small>
              </div>
            )}
            {encrypt && (
              <div className="pipeline-tree-row pipeline-tree-highlight">
                <LockKeyhole size={12} /> <span>enc.key + sprites.vtt</span> <small>AES-128</small>
              </div>
            )}
          </div>
          <Link href="/dashboard" className="pipeline-cta">
            Transcode your own video <ArrowRight size={13} />
          </Link>
        </div>
      </div>
    </section>
  )
}
