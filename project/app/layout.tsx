import type { Metadata, Viewport } from 'next'
import { Inter, JetBrains_Mono, Space_Grotesk } from 'next/font/google'
import './globals.css'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' })
const space = Space_Grotesk({ subsets: ['latin'], variable: '--font-space' })
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-jetbrains' })

export const metadata: Metadata = {
  title: 'VONEER — Video processing without the baggage',
  description: 'A zero-retention video processing workbench. Transcode to HLS, deliver to your storage, and pay only for what you use.',
  icons: { icon: '/icon.svg' },
}
export const viewport: Viewport = { themeColor: '#f7f4eb', colorScheme: 'light dark' }

const themeInitScript = `
(function() {
  try {
    var saved = localStorage.getItem('voneer_theme');
    var theme = saved === 'dark' || saved === 'light'
      ? saved
      : (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    document.documentElement.dataset.theme = theme;
  } catch (e) {}
})();
`

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="bg-background" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className={`${inter.variable} ${space.variable} ${mono.variable} font-sans antialiased`}>{children}</body>
    </html>
  )
}
