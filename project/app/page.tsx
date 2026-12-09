import { auth } from '@/auth'
import { Landing } from '@/components/landing'
import { ScrollEffects } from '@/components/scroll-effects'

export default async function Page() {
  const session = await auth()
  return (
    <>
      <ScrollEffects />
      <Landing user={session?.user ?? null} />
    </>
  )
}
