import Link from 'next/link'
import { ArrowLeft, ArrowRight, ShieldCheck, Sparkles } from 'lucide-react'
import { auth, signIn, signOut } from '@/auth'
import { BrandIcon } from '@/components/brand-icon'

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const session = await auth()
  const params = await searchParams
  const googleConfigured = Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET)
  const githubConfigured = Boolean(process.env.AUTH_GITHUB_ID && process.env.AUTH_GITHUB_SECRET)

  return (
    <div className="auth-shell app-shell">
      <header className="auth-header">
        <Link href="/" className="brand" aria-label="Voneer home">
          <span className="brand-mark"><BrandIcon size={16} /></span>
          <span>VONEER<span className="brand-dot">.</span></span>
        </Link>
        <Link href="/dashboard" className="auth-back">
          <ArrowLeft size={15} /> Back to workbench
        </Link>
      </header>
      <main className="auth-main">
        <div className="auth-card panel hero-animate">
          <div className="auth-top-row">
            <div className="auth-symbol"><BrandIcon size={24} /></div>
            <span className="demo-badge"><Sparkles size={12} /> 1-MIN FREE TEST + 50 CREDITS</span>
          </div>
          <span className="section-index">YOUR VIDEO WORKBENCH</span>
          <h1>{session?.user ? 'You are in' : 'Welcome back'}<span className="accent-text">.</span></h1>
          <p>
            {session?.user
              ? `Signed in as ${session.user.email || session.user.name}. Ready to process and push to your storage.`
              : 'Sign in with Google or GitHub to save your R2/S3 destinations, run a free 1-min test, and claim 50 bonus credits.'}
          </p>

          {params.error && (
            <div className="auth-error" role="alert">
              OAuth sign-in could not complete ({params.error}). Check your `.env.local` provider keys and callback URL.
            </div>
          )}

          {session?.user ? (
            <div className="oauth-stack">
              <Link href="/dashboard" className="magic-button">
                Open Workbench <ArrowRight size={16} />
              </Link>
              <form
                action={async () => {
                  'use server'
                  await signOut({ redirectTo: '/sign-in' })
                }}
              >
                <button className="oauth-button" type="submit">
                  Sign out
                </button>
              </form>
            </div>
          ) : (
            <div className="oauth-stack">
              <form
                action={async () => {
                  'use server'
                  await signIn('google', { redirectTo: '/dashboard' })
                }}
              >
                <button className="oauth-button" type="submit" disabled={!googleConfigured}>
                  <span className="google-letter" aria-hidden="true">G</span>
                  <span>Continue with Google</span>
                  <ArrowRight size={16} className="oauth-arrow" />
                </button>
              </form>

              <form
                action={async () => {
                  'use server'
                  await signIn('github', { redirectTo: '/dashboard' })
                }}
              >
                <button className="oauth-button oauth-github" type="submit" disabled={!githubConfigured}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
                  </svg>
                  <span>Continue with GitHub</span>
                  <ArrowRight size={16} className="oauth-arrow" />
                </button>
              </form>

              {(!googleConfigured || !githubConfigured) && (
                <p className="auth-setup">
                  Add your <code>AUTH_GOOGLE_*</code> and <code>AUTH_GITHUB_*</code> keys in <code>.env.local</code> (see <code>.env.example</code>) to enable OAuth buttons.
                </p>
              )}
            </div>
          )}

          <div className="auth-trust">
            <ShieldCheck size={18} />
            <span>Your videos, your storage. By signing in you agree to our <Link href="/terms" className="text-link">Terms &amp; Conditions</Link>.</span>
          </div>
        </div>
      </main>
    </div>
  )
}
