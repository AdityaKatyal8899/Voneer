import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import { HlsPlayerView } from '@/components/hls-player-view'
import { ScrollEffects } from '@/components/scroll-effects'

export default async function PlayerPage({
  searchParams,
}: {
  searchParams: Promise<{ url?: string }>
}) {
  const session = await auth()
  if (!session?.user) {
    redirect('/sign-in')
  }
  const params = await searchParams
  return (
    <>
      <ScrollEffects />
      <HlsPlayerView user={session.user} initialUrl={params.url || ''} />
    </>
  )
}
