import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'

vi.mock('@/lib/auth-client', () => ({
  useSession: () => ({ data: { user: { role: 'ADMIN' } }, status: 'authenticated' }),
}))

const saree = (id: string, name: string, price: number, comparePrice: number | null = null) => ({
  id,
  name,
  price,
  comparePrice,
  isActive: true,
  stock: 1,
  category: 'Silk',
  image: null,
})

const reply = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }))

describe('Sale offers page', () => {
  beforeEach(() => {
    vi.mocked(global.fetch).mockImplementation(() =>
      reply({ offers: [], products: [saree('a', 'Plain Saree', 1000), saree('b', 'Marked Saree', 650, 1000), { ...saree('c', 'Sold Saree', 800), stock: 0 }] })
    )
  })

  it('previews each saree and saves only the ticked ones', async () => {
    const { default: Page } = await import('@/app/admin/sales/page')
    render(<Page />)
    fireEvent.click(await screen.findByRole('button', { name: 'New offer' }))

    expect(screen.queryByText('Sold Saree')).not.toBeInTheDocument()

    // 10% by default: the 35%-off saree is left as it is.
    expect(screen.getByText('Rs. 900')).toBeInTheDocument()
    expect(screen.getByText('No change')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Offer name'), { target: { value: 'New Year' } })
    fireEvent.click(screen.getByRole('button', { name: '30%' }))
    fireEvent.click(screen.getByRole('checkbox', { name: /Plain Saree/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Create offer' }))

    await waitFor(() => {
      const post = vi.mocked(global.fetch).mock.calls.find(([, init]) => init?.method === 'POST')
      expect(JSON.parse(post![1]!.body as string)).toMatchObject({
        name: 'New Year',
        percent: 30,
        productIds: ['a'],
      })
    })
  })
})
