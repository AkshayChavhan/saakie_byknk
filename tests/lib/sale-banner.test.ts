import { describe, it, expect, vi, beforeEach } from 'vitest'
import { loadOpenSaleOffers } from '@/lib/server/sale-store'

const mockPrisma = {
  product: { findMany: vi.fn(), findUnique: vi.fn(), fields: { price: 'price' } },
}
vi.mock('@/lib/prisma', () => ({ prisma: mockPrisma, default: mockPrisma }))

const offer = (id: string, percent: number, productIds: string[]) => ({
  id,
  name: `${id} sale`,
  percent,
  startsAt: '2026-01-01T00:00:00.000Z',
  endsAt: '2099-01-01T00:00:00.000Z',
  productIds,
  createdAt: '2026-01-01T00:00:00.000Z',
})

const row = (id: string, price: number, comparePrice: number | null = null) => ({
  id,
  name: id,
  slug: id,
  price,
  comparePrice,
  images: [],
  category: null,
})

describe('loadBestDeal with sale offers', () => {
  beforeEach(() => vi.clearAllMocks())

  it('gives the banner to the highest live offer, even over a bigger own discount', async () => {
    vi.mocked(loadOpenSaleOffers).mockResolvedValue([offer('small', 10, ['a']), offer('big', 30, ['b'])])
    mockPrisma.product.findMany.mockResolvedValueOnce([row('b', 1000)])
    const { loadBestDeal } = await import('@/lib/server/storefront')

    expect(await loadBestDeal()).toMatchObject({
      slug: 'b',
      discount: 30,
      price: 700,
      comparePrice: 1000,
      saleCount: 1,
      offer: { id: 'big' },
    })
  })

  it('passes over an offer that lowers nothing', async () => {
    vi.mocked(loadOpenSaleOffers).mockResolvedValue([offer('big', 30, ['a']), offer('small', 10, ['b'])])
    mockPrisma.product.findMany
      .mockResolvedValueOnce([row('a', 600, 1000)])
      .mockResolvedValueOnce([row('b', 1000)])
    const { loadBestDeal } = await import('@/lib/server/storefront')

    expect(await loadBestDeal()).toMatchObject({ slug: 'b', offer: { id: 'small' } })
  })
})
