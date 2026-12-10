import 'next-auth'
import 'next-auth/jwt'
import type { DefaultSession } from 'next-auth'

declare module 'next-auth' {
  interface Session {
    user: DefaultSession['user'] & {
      id: string
      voneerProvider: string
      voneerProviderAccountId: string
    }
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    voneerProvider?: string
    voneerProviderAccountId?: string
  }
}
