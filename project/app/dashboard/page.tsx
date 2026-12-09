import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import { Workbench } from '@/components/workbench'
import { ScrollEffects } from '@/components/scroll-effects'

export default async function DashboardPage() {
  const session = await auth()
  if (!session?.user) {
    redirect('/sign-in')
  }
  return (
    <>
      <ScrollEffects />
      <Workbench user={session.user} />
    </>
  )
}
