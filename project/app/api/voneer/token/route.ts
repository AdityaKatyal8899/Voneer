import { createHmac } from 'node:crypto'
import { auth } from '@/auth'

const base64url = (value: string) => Buffer.from(value).toString('base64url')

export async function GET() {
  const session = await auth()
  const user = session?.user
  if (!user?.email || !user.voneerProvider || !user.voneerProviderAccountId) {
    return Response.json({ error: 'Sign in again to connect your VONEER account.' }, { status: 401 })
  }

  const secret = process.env.VONEER_AUTH_SECRET
  if (!secret || secret.length < 32) {
    console.error('VONEER_AUTH_SECRET is missing or too short')
    return Response.json({ error: 'Account service is not configured.' }, { status: 503 })
  }

  const now = Math.floor(Date.now() / 1000)
  const header = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const payload = base64url(JSON.stringify({
    iss: 'voneer-web',
    aud: 'voneer-api',
    sub: `${user.voneerProvider}:${user.voneerProviderAccountId}`,
    email: user.email.trim().toLowerCase(),
    iat: now,
    exp: now + 600,
  }))
  const unsigned = `${header}.${payload}`
  const signature = createHmac('sha256', secret).update(unsigned).digest('base64url')

  return Response.json({ token: `${unsigned}.${signature}`, expires_at: now + 600 }, {
    headers: { 'Cache-Control': 'no-store, private' },
  })
}
