import { auth } from '@/auth'
import { Pricing } from '@/components/pricing'
import { ScrollEffects } from '@/components/scroll-effects'

export default async function PricingPage() {
  const session = await auth()
  return (
    <>
      <ScrollEffects />
      <Pricing user={session?.user ?? null} />
    </>
  )
}
