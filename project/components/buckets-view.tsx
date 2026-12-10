'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowRight, Cloud, LockKeyhole, Plus, ShieldCheck, Trash2 } from 'lucide-react'
import { AppTopbar, AppUser } from '@/components/app-topbar'
import { API_BASE, getVoneerAccessToken, voneerAuthHeaders } from '@/lib/voneer-api'

type SavedBucket = {
  id: string
  provider: 'r2' | 's3'
  endpoint_url?: string | null
  region?: string | null
  bucket: string
  prefix: string
  key_hint: string
}

export function BucketsView({ user }: { user: AppUser }) {
  const [apiKey, setApiKey] = useState('')
  const [credits, setCredits] = useState<number | null>(null)
  const [totalGranted, setTotalGranted] = useState(50)
  const [buckets, setBuckets] = useState<SavedBucket[]>([])
  const [accountError, setAccountError] = useState<string | null>(null)

  const [provider, setProvider] = useState<'r2' | 's3'>('r2')
  const [bucket, setBucket] = useState('')
  const [endpointUrl, setEndpointUrl] = useState('')
  const [region, setRegion] = useState('ap-south-1')
  const [prefix, setPrefix] = useState('module-1')
  const [accessKeyId, setAccessKeyId] = useState('')
  const [secretAccessKey, setSecretAccessKey] = useState('')
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const loadVault = async (key: string) => {
    try {
      const res = await fetch(`${API_BASE}/api/me`, { headers: voneerAuthHeaders(key) })
      if (!res.ok) throw new Error(`Account API returned ${res.status}`)
      const data = await res.json()
      setCredits(data.credits)
      setTotalGranted(data.total_credits_granted || Math.max(50, data.credits || 50))
      setBuckets(data.destinations || [])
    } catch {
      setAccountError('Could not load your account or saved buckets. Refresh the page or sign in again; your saved data has not been deleted.')
    }
  }

  useEffect(() => {
    const init = async () => {
      setApiKey('')
      setCredits(null)
      setBuckets([])
      setAccountError(null)
      const key = await getVoneerAccessToken()
      if (key) {
        setApiKey(key)
        await loadVault(key)
      } else {
        setAccountError('Could not authenticate with VONEER. Refresh the page or sign in again; your saved data has not been deleted.')
      }
    }
    init()
  }, [user.id, user.email])

  const addBucket = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!apiKey) return
    setSaving(true)
    setNotice(null)
    try {
      const res = await fetch(`${API_BASE}/api/destinations`, {
        method: 'POST',
        headers: voneerAuthHeaders(apiKey, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          provider,
          endpoint_url: provider === 'r2' ? endpointUrl.trim() || null : null,
          region: provider === 'r2' ? 'auto' : region.trim() || 'us-east-1',
          bucket: bucket.trim(),
          prefix: prefix.trim().replace(/^\/+|\/+$/g, ''),
          access_key_id: accessKeyId.trim(),
          secret_access_key: secretAccessKey.trim(),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || 'Could not save bucket')
      setBucket('')
      setEndpointUrl('')
      setAccessKeyId('')
      setSecretAccessKey('')
      setNotice(`Saved ${data.bucket} (${data.key_hint}) to your encrypted vault.`)
      await loadVault(apiKey)
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to save bucket')
    } finally {
      setSaving(false)
    }
  }

  const removeBucket = async (id: string) => {
    if (!apiKey) return
    await fetch(`${API_BASE}/api/destinations/${id}`, {
      method: 'DELETE',
      headers: voneerAuthHeaders(apiKey),
    })
    await loadVault(apiKey)
  }

  return (
    <div className="app-shell">
      <AppTopbar active="buckets" user={user} credits={credits} totalGranted={totalGranted} />

      <main className="main-content">
        <div className="section-heading dashboard-heading">
          <div>
            <span className="section-index">ENCRYPTED STORAGE VAULT</span>
            <h2>Your Buckets<span className="accent-text">.</span></h2>
            <p>Add your Cloudflare R2 or AWS S3 buckets once, then select them in 1 click while transcoding.</p>
          </div>
          <Link href="/setup" className="topup">
            <span>CORS &amp; IAM Guide</span> <ArrowRight size={14} />
          </Link>
        </div>

        {accountError && <p className="account-load-error" role="alert">{accountError}</p>}
        <section className="profile-grid" aria-label="Bucket vault">
          <article className="profile-card panel">
            <div className="vault-card-head">
              <h3>Add a Bucket</h3>
              <span className="step-badge font-mono">FERNET ENCRYPTED</span>
            </div>
            <div className="destination-options" role="group" aria-label="Storage provider">
              <button
                type="button"
                onClick={() => setProvider('r2')}
                className={`destination ${provider === 'r2' ? 'destination-active' : ''}`}
              >
                <Cloud size={15} />
                <span>Cloudflare R2<small>$0 egress</small></span>
              </button>
              <button
                type="button"
                onClick={() => setProvider('s3')}
                className={`destination ${provider === 's3' ? 'destination-active' : ''}`}
              >
                <Cloud size={15} />
                <span>AWS S3</span>
              </button>
            </div>

            <form className="dest-form vault-add-form" onSubmit={addBucket}>
              <input type="text" required placeholder="Bucket name (e.g. voneer-bucket)" value={bucket} onChange={(e) => setBucket(e.target.value)} />
              {provider === 'r2' ? (
                <input type="url" required placeholder="https://<account>.r2.cloudflarestorage.com" value={endpointUrl} onChange={(e) => setEndpointUrl(e.target.value)} />
              ) : (
                <input type="text" required placeholder="Region (e.g. ap-south-1)" value={region} onChange={(e) => setRegion(e.target.value)} />
              )}
              <input type="text" placeholder="Default folder prefix (e.g. module-1)" value={prefix} onChange={(e) => setPrefix(e.target.value)} />
              <input type="text" required placeholder="Write-only Access Key ID" value={accessKeyId} onChange={(e) => setAccessKeyId(e.target.value)} />
              <input type="password" required placeholder="Secret Access Key (encrypted)" value={secretAccessKey} onChange={(e) => setSecretAccessKey(e.target.value)} />
              <button type="submit" disabled={saving || !apiKey}>
                <Plus size={14} /> {saving ? 'Encrypting & Saving...' : `Save ${provider.toUpperCase()} Bucket`}
              </button>
            </form>
            {notice && <p className="api-bar-note">{notice}</p>}
            <p className="input-note"><LockKeyhole size={13} /> Use write-only, single-bucket tokens. Secrets are never shown again after saving.</p>
          </article>

          <article className="profile-card panel">
            <div className="vault-card-head">
              <h3>Saved Buckets ({buckets.length})</h3>
              <Link href="/dashboard" className="text-link">Use in Workbench &rarr;</Link>
            </div>
            {buckets.length === 0 ? (
              <div className="output-empty">
                <Cloud size={20} />
                <div>
                  <strong>No saved buckets yet</strong>
                  <p>Add an R2 or S3 bucket on the left to select it with 1 click in your Workbench.</p>
                </div>
              </div>
            ) : (
              <div className="vault-list">
                {buckets.map((b) => (
                  <div key={b.id} className="vault-item">
                    <div className="vault-select">
                      <Cloud size={15} />
                      <span>
                        <strong>{b.bucket}</strong> ({b.provider.toUpperCase()})
                        <br />
                        <small className="font-mono">{b.region || 'auto'} · /{b.prefix || 'root'} · {b.key_hint}</small>
                      </span>
                    </div>
                    <button type="button" className="vault-del" onClick={() => removeBucket(b.id)} aria-label={`Delete ${b.bucket}`}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </article>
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
