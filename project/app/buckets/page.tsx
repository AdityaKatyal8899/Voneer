import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import { BucketsView } from '@/components/buckets-view'
import { ScrollEffects } from '@/components/scroll-effects'

export default async function BucketsPage() {
  const session = await auth()
  if (!session?.user) {
    redirect('/sign-in')
  }
  return (
    <>
      <ScrollEffects />
      <BucketsView user={session.user} />
    </>
  )
}
