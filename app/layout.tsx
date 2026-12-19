import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import { Suspense } from 'react'
import { ClerkProvider } from '@clerk/nextjs'
import { UmamiAnalytics } from '@/components/analytics/umami-analytics'
import './globals.css'
import { Providers } from '@/components/providers'
import { NavigationProgress } from '@/components/ui/navigation-progress'
import { Footer } from '@/components/layout/footer'
import { SiteFooter } from '@/components/layout/site-footer'
import { InstagramCta } from '@/components/layout/instagram-cta'

// One typeface for the whole storefront, body and headings alike: Jost, a
// geometric sans in the Futura tradition, as used by suta.in. Both the
// `font-sans` and `font-serif` utilities resolve to it (tailwind.config.js),
// so the display headings keep their markup and simply take the new face.
//
// The files live in the repo (app/fonts, SIL Open Font License) rather than
// coming from next/font/google: Google's replies intermittently broke builds.
const jost = localFont({
  src: './fonts/jost-latin.woff2',
  weight: '300 700',
  variable: '--font-jost',
  display: 'swap',
})

// Accented letters outside basic Latin. Listed ahead of `jost` in
// tailwind.config.js, and downloaded only when a page uses one of them.
const jostExt = localFont({
  src: './fonts/jost-latin-ext.woff2',
  weight: '300 700',
  variable: '--font-jost-ext',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF',
    },
  ],
})

export const metadata: Metadata = {
  // Resolves relative OG/canonical URLs (product/category pages set their own).
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'),
  title: 'Saakie_byknk - Premium Fashion Online',
  description: 'Shop the finest collection of premium fashion online. Premium quality, authentic designs, and fast delivery across India.',
  keywords: 'fashion, online fashion shopping, designer fashion, premium clothing, style, trends',
  applicationName: 'Saakie_byknk',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Saakie',
  },
  formatDetection: { telephone: false },
  openGraph: {
    title: 'Saakie_byknk - Premium Fashion Online',
    description: 'Shop the finest collection of premium fashion online',
    url: 'https://saakie-byknk.com',
    siteName: 'Saakie_byknk',
    images: [
      {
        url: '/og-image.jpg',
        width: 1200,
        height: 630,
      },
    ],
    locale: 'en_US',
    type: 'website',
  },
}

// Next 15 moves themeColor / viewport settings out of `metadata` into a separate
// `viewport` export. viewportFit:'cover' lets content paint into the iOS notch /
// home-indicator area, which the .pt-safe / .pb-safe utilities then pad around.
// userScalable / maximumScale are intentionally omitted so pinch-zoom stays
// enabled for accessibility.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#161616',
  colorScheme: 'light',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className={`${jost.variable} ${jostExt.variable}`}>
      <body className="font-sans">
        {/* Top-of-page navigation progress bar. Suspense is required because it
            reads useSearchParams; without it Next would opt the whole tree into
            client rendering. */}
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        {/* Clerk session for the whole tree. The app's own code reads it
            through lib/auth-client.ts (client) and auth.ts (server) only. */}
        <ClerkProvider
          signInUrl="/sign-in"
          signUpUrl="/sign-up"
          afterSignOutUrl="/"
          appearance={{ variables: { colorPrimary: '#e11d48' } }}
        >
          <Providers>
            {children}
            {/* One footer for the whole app, shown only on the routes
                SiteFooter lists. Pages no longer render their own. */}
            <SiteFooter>
              <InstagramCta />
              <Footer />
            </SiteFooter>
          </Providers>
        </ClerkProvider>
        {/* Traffic analytics (Umami): page views, visitors, referrers, devices.
            Loads only when NEXT_PUBLIC_UMAMI_WEBSITE_ID is set; see docs/ANALYTICS.md.
            The Vercel Analytics / Speed Insights scripts that used to sit here only
            report to Vercel, so on Netlify they collected nothing. */}
        <UmamiAnalytics />
      </body>
    </html>
  )
}