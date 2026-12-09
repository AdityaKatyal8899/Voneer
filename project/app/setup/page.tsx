import { auth } from '@/auth'
import { SetupGuide } from '@/components/setup-guide'
import { ScrollEffects } from '@/components/scroll-effects'

export default async function SetupPage() {
  const session = await auth()
  return (
    <>
      <ScrollEffects />
      <SetupGuide user={session?.user ?? null} />
    </>
  )
}
