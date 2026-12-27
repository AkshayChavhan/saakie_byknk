'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import Link from 'next/link'
import { ArrowLeft, Loader2, Pencil, Percent, Plus, StopCircle, Trash2 } from 'lucide-react'
import { useSession } from '@/lib/auth-client'
import { fetchApi } from '@/lib/api'
import { cn, formatPrice } from '@/lib/utils'
import {
  istDay,
  MAX_SALE_PERCENT,
  MIN_SALE_PERCENT,
  offerPrice,
  originalPrice,
  SALE_PERCENT_PRESETS,
  type SaleStatus,
} from '@/lib/sale'

interface Offer {
  id: string
  name: string
  percent: number
  startDate: string
  endDate: string
  productIds: string[]
  status: SaleStatus
}

interface Saree {
  id: string
  name: string
  price: number
  comparePrice: number | null
  isActive: boolean
  stock: number
  category: string | null
  image: string | null
}

interface Form {
  /** Null while creating a new offer. */
  id: string | null
  name: string
  percent: string
  startDate: string
  endDate: string
  selected: Set<string>
}

const emptyForm = (): Form => ({
  id: null,
  name: '',
  percent: String(SALE_PERCENT_PRESETS[0]),
  startDate: istDay(Date.now()),
  endDate: istDay(Date.now()),
  selected: new Set(),
})

const STATUS_STYLE: Record<SaleStatus, string> = {
  live: 'bg-green-100 text-green-800',
  scheduled: 'bg-blue-100 text-blue-800',
  ended: 'bg-gray-100 text-gray-600',
}

/** `2026-12-27` as "27 Dec 2026". */
const showDay = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })

/** The API's message, whether it sends `{ error: "…" }` or `{ error: { message } }`. */
async function errorMessage(response: Response): Promise<string> {
  const body = await response.json().catch(() => null)
  return body?.error?.message ?? body?.error ?? 'Something went wrong.'
}

export default function SaleOffersPage() {
  const { data: session, status } = useSession()
  const authorized = session?.user?.role === 'ADMIN' || session?.user?.role === 'SUPER_ADMIN'

  const [offers, setOffers] = useState<Offer[]>([])
  const [sarees, setSarees] = useState<Saree[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState<Form | null>(null)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')

  const load = useCallback(async () => {
    try {
      const response = await fetchApi('/api/admin/sales')
      if (!response.ok) {
        setError(await errorMessage(response))
        return
      }
      const data = await response.json()
      setOffers(data.offers)
      setSarees(data.products)
    } catch {
      setError('Could not load the sale offers.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (status === 'loading') return
    if (!authorized) {
      setLoading(false)
      return
    }
    load()
  }, [status, authorized, load])

  /** Sends a change, then reloads the list. Returns whether it was accepted. */
  const send = async (url: string, method: string, body?: unknown) => {
    setSaving(true)
    setError(null)
    try {
      const response = await fetchApi(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      })
      if (!response.ok) {
        setError(await errorMessage(response))
        return false
      }
      await load()
      return true
    } catch {
      setError('Could not save the change.')
      return false
    } finally {
      setSaving(false)
    }
  }

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!form) return
    const saved = await send(
      form.id ? `/api/admin/sales/${form.id}` : '/api/admin/sales',
      form.id ? 'PATCH' : 'POST',
      {
        name: form.name,
        percent: Number(form.percent),
        startDate: form.startDate,
        endDate: form.endDate,
        // Sarees deleted since the offer was made are dropped.
        productIds: sarees.filter((s) => form.selected.has(s.id)).map((s) => s.id),
      }
    )
    if (saved) setForm(null)
  }

  const openForm = (offer?: Offer) => {
    setError(null)
    setSearch('')
    setCategory('')
    setForm(
      offer
        ? {
            id: offer.id,
            name: offer.name,
            percent: String(offer.percent),
            startDate: offer.startDate,
            endDate: offer.endDate,
            selected: new Set(offer.productIds),
          }
        : emptyForm()
    )
  }

  // Sold-out sarees are not offered for selection. One already in an offer
  // stays in it when the offer is saved.
  const pickable = useMemo(() => sarees.filter((s) => s.stock > 0), [sarees])

  const categories = useMemo(
    () => Array.from(new Set(pickable.flatMap((s) => s.category ?? []))).sort(),
    [pickable]
  )

  // The list is already loaded, so it is filtered here.
  const shown = pickable.filter(
    (s) =>
      s.name.toLowerCase().includes(search.trim().toLowerCase()) &&
      (!category || s.category === category)
  )

  const percent = Number(form?.percent)
  const validPercent = Number.isInteger(percent) && percent >= MIN_SALE_PERCENT && percent <= MAX_SALE_PERCENT
  const unchanged = form && validPercent
    ? pickable.filter((s) => form.selected.has(s.id) && offerPrice(s, percent) == null).length
    : 0
  const selectedCount = form ? pickable.filter((s) => form.selected.has(s.id)).length : 0
  const hiddenSelected = form ? sarees.filter((s) => s.stock <= 0 && form.selected.has(s.id)).length : 0
  const allShown = !!form && shown.length > 0 && shown.every((s) => form.selected.has(s.id))

  const toggle = (ids: string[], on: boolean) => {
    if (!form) return
    const selected = new Set(form.selected)
    for (const id of ids) {
      if (on) selected.add(id)
      else selected.delete(id)
    }
    setForm({ ...form, selected })
  }

  /** Other unfinished offers that include a saree. */
  const otherOffers = (sareeId: string) =>
    offers.filter((o) => o.id !== form?.id && o.status !== 'ended' && o.productIds.includes(sareeId))

  if (status === 'loading' || loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-red-600" aria-label="Loading" />
      </div>
    )
  }

  if (!authorized) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center gap-4 p-4">
        <h1 className="text-2xl font-bold text-red-600">Access Denied</h1>
        <Link href="/" className="rounded-lg bg-red-600 px-6 py-2 text-white hover:bg-red-700">
          Go to Home
        </Link>
      </div>
    )
  }

  const field = 'mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900'

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="container mx-auto max-w-4xl px-4 py-6 sm:py-8">
        <Link href="/admin" className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-gray-600 hover:text-gray-900">
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          Back to Dashboard
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-gray-900 p-2 text-white">
              <Percent className="h-5 w-5" aria-hidden="true" />
            </div>
            <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">Sale Offers</h1>
          </div>
          {!form && (
            <button type="button" onClick={() => openForm()} className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-white hover:bg-red-700">
              <Plus className="h-4 w-4" aria-hidden="true" />
              New offer
            </button>
          )}
        </div>
        <p className="mt-2 text-sm text-gray-600">
          Offers run on whole days, India time. A saree gets its lowest price; discounts never add up,
          and your saved prices are not changed. The live offer with the highest percentage takes the home banner.
        </p>

        {error && (
          <p role="alert" className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        )}

        {!form && (
          <ul className="mt-6 space-y-3">
            {offers.length === 0 && (
              <li className="rounded-xl border border-gray-100 bg-white p-8 text-center text-gray-500">
                No offers yet.
              </li>
            )}
            {offers.map((offer) => (
              <li key={offer.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
                <div className="min-w-0">
                  <p className="font-semibold text-gray-900">
                    {offer.percent}% · {offer.name}
                    <span className={cn('ml-2 rounded-full px-2 py-0.5 text-xs font-medium capitalize', STATUS_STYLE[offer.status])}>
                      {offer.status}
                    </span>
                  </p>
                  <p className="text-sm text-gray-600">
                    {showDay(offer.startDate)} to {showDay(offer.endDate)} · {offer.productIds.length} sarees
                  </p>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => openForm(offer)} className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50">
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                    Edit
                  </button>
                  {offer.status === 'live' && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => {
                        if (window.confirm(`End "${offer.name}" now? Prices go back immediately.`)) {
                          send(`/api/admin/sales/${offer.id}`, 'PATCH', { endNow: true })
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
                    >
                      <StopCircle className="h-4 w-4" aria-hidden="true" />
                      End now
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      if (window.confirm(`Delete "${offer.name}"? This cannot be undone.`)) {
                        send(`/api/admin/sales/${offer.id}`, 'DELETE')
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {form && (
          <form onSubmit={save} className="mt-6 space-y-4 rounded-xl border border-gray-100 bg-white p-4 shadow-sm sm:p-6">
            <h2 className="text-lg font-semibold text-gray-900">{form.id ? 'Edit offer' : 'New offer'}</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-medium text-gray-700">
                Offer name
                <input required maxLength={60} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="New Year Sale" className={field} />
              </label>
              <div>
                <label className="text-sm font-medium text-gray-700">
                  Percentage off
                  <input required type="number" min={MIN_SALE_PERCENT} max={MAX_SALE_PERCENT} step={1} value={form.percent} onChange={(e) => setForm({ ...form, percent: e.target.value })} className={field} />
                </label>
                <div className="mt-2 flex gap-2">
                  {SALE_PERCENT_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      aria-pressed={percent === preset}
                      onClick={() => setForm({ ...form, percent: String(preset) })}
                      className={cn('rounded-full border px-3 py-1 text-sm', percent === preset ? 'border-gray-900 bg-gray-900 text-white' : 'text-gray-700 hover:bg-gray-50')}
                    >
                      {preset}%
                    </button>
                  ))}
                </div>
              </div>
              <label className="text-sm font-medium text-gray-700">
                Start date
                <input required type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} className={field} />
              </label>
              <label className="text-sm font-medium text-gray-700">
                End date
                <input required type="date" min={form.startDate} value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} className={field} />
              </label>
            </div>

            <fieldset className="border-t pt-4">
              <legend className="sr-only">Sarees in this offer</legend>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input type="search" aria-label="Search sarees" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search sarees" className="flex-1 rounded-lg border border-gray-300 px-3 py-2" />
                <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-lg border border-gray-300 px-3 py-2">
                  <option value="">All categories</option>
                  {categories.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div className="mt-3 flex items-center justify-between gap-3 text-sm">
                <label className="flex items-center gap-2 font-medium text-gray-900">
                  <input type="checkbox" checked={allShown} onChange={(e) => toggle(shown.map((s) => s.id), e.target.checked)} />
                  Select all shown ({shown.length})
                </label>
                <span className="text-gray-600" aria-live="polite">
                  {selectedCount} selected{unchanged > 0 && `, ${unchanged} unchanged`}
                </span>
              </div>

              {hiddenSelected > 0 && (
                <p className="mt-1 text-xs text-gray-500">
                  Also in this offer: {hiddenSelected} sold-out {hiddenSelected === 1 ? 'saree' : 'sarees'}, not listed.
                </p>
              )}

              <ul className="mt-2 max-h-[28rem] divide-y overflow-y-auto rounded-lg border">
                {shown.map((saree) => {
                  const original = originalPrice(saree)
                  const current = original > saree.price ? Math.round(((original - saree.price) / original) * 100) : 0
                  const reduced = validPercent ? offerPrice(saree, percent) : null
                  const others = otherOffers(saree.id)
                  return (
                    <li key={saree.id}>
                      <label className="flex cursor-pointer items-center gap-3 p-3 hover:bg-gray-50">
                        <input type="checkbox" checked={form.selected.has(saree.id)} onChange={(e) => toggle([saree.id], e.target.checked)} />
                        {saree.image && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={saree.image} alt="" loading="lazy" className="h-14 w-11 shrink-0 rounded object-cover" />
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-gray-900">{saree.name}</span>
                          <span className="block text-xs text-gray-500">
                            {formatPrice(saree.price)}
                            {current > 0 && ` · already ${current}% off`}
                            {!saree.isActive && ' · inactive'}
                            {others.length > 0 && ` · also in ${others.map((o) => `${o.name} (${o.percent}%)`).join(', ')}`}
                          </span>
                        </span>
                        <span className="shrink-0 text-right text-sm">
                          {reduced != null ? (
                            <span className="font-semibold text-gray-900">{formatPrice(reduced)}</span>
                          ) : (
                            <span className="text-gray-500">No change</span>
                          )}
                        </span>
                      </label>
                    </li>
                  )
                })}
                {shown.length === 0 && <li className="p-6 text-center text-sm text-gray-500">No sarees match.</li>}
              </ul>
            </fieldset>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setForm(null)} className="rounded-lg border px-4 py-2 text-gray-700 hover:bg-gray-50">
                Cancel
              </button>
              <button type="submit" disabled={saving || selectedCount + hiddenSelected === 0} className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-white hover:bg-red-700 disabled:opacity-60">
                {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {form.id ? 'Save changes' : 'Create offer'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
