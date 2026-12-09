import { redirect } from 'next/navigation'
import { auth, signOut } from '@/auth'
import { ProfileView } from '@/components/profile-view'
import { ScrollEffects } from '@/components/scroll-effects'

export default async function ProfilePage() {
  const session = await auth()
  if (!session?.user) {
    redirect('/sign-in')
  }

  const handleSignOut = async () => {
    'use server'
    await signOut({ redirectTo: '/' })
  }

  return (
    <>
      <ScrollEffects />
      <ProfileView user={session.user} onSignOut={handleSignOut} />
    </>
  )
}
