import { describe, it, expect, vi, beforeEach } from 'vitest'
import { auth } from '@/auth'

const mockPrisma = {
  user: { findUnique: vi.fn() },
  saleOffer: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
}
vi.mock('@/lib/prisma', () => ({ prisma: mockPrisma, default: mockPrisma }))

const id = 'a'.repeat(24)
const body = {
  name: 'New Year',
  percent: 10,
  startDate: '2099-01-01',
  endDate: '2099-01-03',
  productIds: [id],
}
const request = (data: unknown) =>
  new Request('http://localhost/api/admin/sales', { method: 'POST', body: JSON.stringify(data) })
const context = { params: Promise.resolve({ id }) }

const signInAs = (role: string) => {
  vi.mocked(auth).mockResolvedValue({ user: { id: 'u' } } as never)
  mockPrisma.user.findUnique.mockResolvedValue({ id: 'u', role })
}

describe('admin sale offers API', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockPrisma.saleOffer.create.mockImplementation(({ data }) =>
      Promise.resolve({ id, createdAt: new Date(), ...data })
    )
  })

  it('is closed to shoppers', async () => {
    signInAs('USER')
    const { POST } = await import('@/app/api/admin/sales/route')
    expect((await POST(request(body))).status).toBe(403)
    expect(mockPrisma.saleOffer.create).not.toHaveBeenCalled()
  })

  it('stores whole India days', async () => {
    signInAs('ADMIN')
    const { POST } = await import('@/app/api/admin/sales/route')
    expect((await POST(request(body))).status).toBe(201)
    const { data } = mockPrisma.saleOffer.create.mock.calls[0][0]
    expect(data.startsAt.toISOString()).toBe('2098-12-31T18:30:00.000Z')
    expect(data.endsAt.toISOString()).toBe('2099-01-03T18:29:59.999Z')
  })

  it.each([
    ['no sarees', { productIds: [] }],
    ['100 percent', { percent: 100 }],
    ['end before start', { endDate: '2098-01-01' }],
    ['a past end date', { startDate: '2020-01-01', endDate: '2020-01-02' }],
  ])('refuses %s', async (_name, change) => {
    signInAs('ADMIN')
    const { POST } = await import('@/app/api/admin/sales/route')
    expect((await POST(request({ ...body, ...change }))).status).toBe(400)
  })

  it('ends only a live offer early', async () => {
    signInAs('ADMIN')
    mockPrisma.saleOffer.findUnique.mockResolvedValue({
      id,
      createdAt: new Date(),
      startsAt: new Date('2099-01-01'),
      endsAt: new Date('2099-01-02'),
      productIds: [id],
    })
    const { PATCH } = await import('@/app/api/admin/sales/[id]/route')
    expect((await PATCH(request({ endNow: true }), context)).status).toBe(400)
    expect(mockPrisma.saleOffer.update).not.toHaveBeenCalled()
  })
})
