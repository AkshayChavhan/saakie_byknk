import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  endOfIstDay,
  isDay,
  istDay,
  offerPrice,
  priceUnderOffers,
  saleStatus,
  startOfIstDay,
  type SaleOfferData,
} from '@/lib/sale'
import { loadOpenSaleOffers } from '@/lib/server/sale-store'
import { getLiveOffers, withSaleLines } from '@/lib/server/sales'

const offer = (id: string, percent: number, extra: Partial<SaleOfferData> = {}): SaleOfferData => ({
  id,
  name: `${percent}% sale`,
  percent,
  startsAt: startOfIstDay('2026-01-01').toISOString(),
  endsAt: endOfIstDay('2099-12-31').toISOString(),
  productIds: ['p'],
  createdAt: '2026-01-01T00:00:00.000Z',
  ...extra,
})

const saree = (price: number, comparePrice: number | null = null) => ({ id: 'p', price, comparePrice })

describe('priceUnderOffers', () => {
  it.each([
    ['no discount, 10%', saree(1000), [10], 900, 1000],
    ['no discount, 10% and 30%: the 30% only', saree(1000), [10, 30], 700, 1000],
    ['already 15% off, 10%: no change', saree(850, 1000), [10], 850, 1000],
    ['already 15% off, 20%: 20% in total', saree(850, 1000), [20], 800, 1000],
    ['already 35% off, 30%: no change', saree(650, 1000), [30], 650, 1000],
    ['5% off, 10%: 10% in total, not 15%', saree(950, 1000), [10], 900, 1000],
  ])('%s', (_name, product, percents, price, comparePrice) => {
    const result = priceUnderOffers(product, percents.map((n) => offer(`o${n}`, n)))
    expect(result).toMatchObject({ price, comparePrice })
  })

  it('ignores an offer the saree is not ticked in', () => {
    const result = priceUnderOffers(saree(1000), [offer('o', 30, { productIds: ['other'] })])
    expect(result).toEqual({ price: 1000, comparePrice: null, offerId: null })
  })

  it('rounds to whole rupees', () => {
    expect(offerPrice(saree(999), 10)).toBe(899)
  })
})

describe('offer dates', () => {
  it('runs from the first to the last instant of the days, in India time', () => {
    const window = {
      startsAt: startOfIstDay('2026-12-28').toISOString(),
      endsAt: endOfIstDay('2026-12-29').toISOString(),
    }
    expect(window.startsAt).toBe('2026-12-27T18:30:00.000Z')
    expect(saleStatus(window, Date.parse('2026-12-27T18:29:59.999Z'))).toBe('scheduled')
    expect(saleStatus(window, Date.parse('2026-12-27T18:30:00.000Z'))).toBe('live')
    expect(saleStatus(window, Date.parse('2026-12-29T18:29:59.999Z'))).toBe('live')
    expect(saleStatus(window, Date.parse('2026-12-29T18:30:00.000Z'))).toBe('ended')
    expect(istDay(window.startsAt)).toBe('2026-12-28')
  })

  it('refuses dates that do not exist', () => {
    expect(isDay('2026-02-28')).toBe(true)
    expect(isDay('2026-02-31')).toBe(false)
    expect(isDay('soon')).toBe(false)
  })
})

describe('server pricing', () => {
  beforeEach(() => {
    vi.mocked(loadOpenSaleOffers).mockResolvedValue([
      offer('ten', 10),
      offer('thirty', 30),
      offer('later', 50, { startsAt: startOfIstDay('2099-01-01').toISOString() }),
    ])
  })

  it('returns only live offers, strongest first', async () => {
    expect((await getLiveOffers()).map((o) => o.id)).toEqual(['thirty', 'ten'])
  })

  it('sets a cart line and its product to what checkout will charge', async () => {
    const [line] = await withSaleLines([{ price: 1000, quantity: 2, product: saree(1000) }])
    expect(line).toMatchObject({ price: 700, quantity: 2, product: { price: 700, comparePrice: 1000 } })
  })
})
