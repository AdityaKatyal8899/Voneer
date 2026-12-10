import NextAuth from 'next-auth'
import GitHub from 'next-auth/providers/github'
import Google from 'next-auth/providers/google'

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Google({
      clientId: process.env.AUTH_GOOGLE_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET,
    }),
    GitHub({
      clientId: process.env.AUTH_GITHUB_ID,
      clientSecret: process.env.AUTH_GITHUB_SECRET,
    }),
  ],
  pages: {
    signIn: '/sign-in',
  },
  callbacks: {
    jwt({ token, account }) {
      if (account) {
        token.voneerProvider = account.provider
        token.voneerProviderAccountId = account.providerAccountId
      }
      return token
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub || ''
        session.user.voneerProvider = String(token.voneerProvider || '')
        session.user.voneerProviderAccountId = String(token.voneerProviderAccountId || '')
      }
      return session
    },
  },
})
