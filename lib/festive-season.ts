// The Christmas navbar scene runs from 20 to 27 December, both days included,
// every year. Dates are India's, where the store is, whatever the visitor's own
// time zone.
const INDIA_MONTH_DAY = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Kolkata',
  month: 'numeric',
  day: 'numeric',
})

export function isChristmasSeason(now: Date = new Date()): boolean {
  const parts = INDIA_MONTH_DAY.formatToParts(now)
  const part = (type: 'month' | 'day') => Number(parts.find((p) => p.type === type)?.value)
  return part('month') === 12 && part('day') >= 20 && part('day') <= 27
}
