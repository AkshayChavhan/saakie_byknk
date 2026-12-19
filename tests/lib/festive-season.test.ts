import { describe, expect, it } from 'vitest'
import { isChristmasSeason } from '@/lib/festive-season'

const at = (iso: string) => isChristmasSeason(new Date(iso))

describe('isChristmasSeason', () => {
  it('starts at midnight in India on 20 December', () => {
    expect(at('2026-12-19T23:59:59+05:30')).toBe(false)
    expect(at('2026-12-20T00:00:00+05:30')).toBe(true)
  })

  it('lasts through the whole of 27 December', () => {
    expect(at('2026-12-27T23:59:59+05:30')).toBe(true)
    expect(at('2026-12-28T00:00:00+05:30')).toBe(false)
  })

  it('comes back every year', () => {
    expect(at('2027-12-25T12:00:00+05:30')).toBe(true)
    expect(at('2031-12-25T12:00:00+05:30')).toBe(true)
  })

  it('stays off in other months', () => {
    expect(at('2027-01-20T12:00:00+05:30')).toBe(false)
    expect(at('2027-11-25T12:00:00+05:30')).toBe(false)
  })
})
