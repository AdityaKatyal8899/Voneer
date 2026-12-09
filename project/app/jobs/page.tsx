import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import { JobsView } from '@/components/jobs-view'
import { ScrollEffects } from '@/components/scroll-effects'

export default async function JobsPage() {
  const session = await auth()
  if (!session?.user) {
    redirect('/sign-in')
  }
  return (
    <>
      <ScrollEffects />
      <JobsView user={session.user} />
    </>
  )
}
