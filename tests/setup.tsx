import { afterEach, beforeAll, afterAll, vi } from 'vitest'
import { cleanup } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'

// The logo watermark is on by default; the route tests assert on the plain
// image URLs they were written against, so switch it off here and let the
// watermark tests opt back in with vi.stubEnv.
process.env.WATERMARK_ENABLED = 'false'

// Cleanup after each test
afterEach(() => {
  cleanup()
})

// Mock Next.js router
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
  }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}))

// Mock Next.js Image component
vi.mock('next/image', () => ({
  default: ({ src, alt, ...props }: { src: string; alt: string; [key: string]: unknown }) => {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={alt} {...props} />
  },
}))

// Mock Next.js Link component
vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string; [key: string]: unknown }) => {
    return <a href={href} {...props}>{children}</a>
  },
}))

// Mock the client session seam (lib/auth-client.ts, Clerk-backed)
vi.mock('@/lib/auth-client', () => ({
  useSession: () => ({
    data: null,
    status: 'unauthenticated',
    update: vi.fn(),
  }),
  signOut: vi.fn(),
  openAccountSecurity: vi.fn(),
}))

// Mock the server session seam (`auth()` used by route handlers / server components)
vi.mock('@/auth', () => ({
  auth: vi.fn(() => Promise.resolve(null)),
}))

// Mock environment variables
process.env.DATABASE_URL = 'mongodb://localhost:27017/test'
process.env.NEXT_PUBLIC_APP_URL = 'http://localhost:3000'

// No sale offers unless a test asks for them (tests/lib/sales.test.ts)
vi.mock('@/lib/server/sale-store', () => ({
  loadOpenSaleOffers: vi.fn(() => Promise.resolve([])),
}))

// Global fetch mock
global.fetch = vi.fn()

// Console mock to suppress noise in tests
const originalConsoleError = console.error
const originalConsoleWarn = console.warn

beforeAll(() => {
  console.error = (...args) => {
    if (
      typeof args[0] === 'string' &&
      (args[0].includes('Warning: ReactDOM.render') ||
        args[0].includes('Warning: An update to') ||
        args[0].includes('act(...)'))
    ) {
      return
    }
    originalConsoleError.call(console, ...args)
  }
  console.warn = (...args) => {
    if (
      typeof args[0] === 'string' &&
      args[0].includes('Warning:')
    ) {
      return
    }
    originalConsoleWarn.call(console, ...args)
  }
})

afterAll(() => {
  console.error = originalConsoleError
  console.warn = originalConsoleWarn
})
