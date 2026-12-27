/**
 * The rules of a sale offer, shared by the server (which charges) and the
 * admin page (which previews). Pure functions, safe to import in the browser.
 *
 * Discounts never add up. The percentage comes off the saree's original price
 * (its compare-at price when it is already marked down), and the offer applies
 * only when that is lower than what the saree already sells for.
 */

export const MIN_SALE_PERCENT = 1;
export const MAX_SALE_PERCENT = 90;
export const SALE_PERCENT_PRESETS = [10, 20, 30];

/** An offer as it travels through the cache and the API: dates are ISO strings. */
export interface SaleOfferData {
  id: string;
  name: string;
  percent: number;
  startsAt: string;
  endsAt: string;
  productIds: string[];
  createdAt: string;
}

export interface Priced {
  price: number;
  comparePrice?: number | null;
}

/** The saree's original price: the compare-at price when it is marked down. */
export function originalPrice({ price, comparePrice }: Priced): number {
  return comparePrice != null && comparePrice > price ? comparePrice : price;
}

/** The price under a `percent` offer, or null when the offer would not lower it. */
export function offerPrice(product: Priced, percent: number): number | null {
  const reduced = Math.round((originalPrice(product) * (100 - percent)) / 100);
  return reduced < product.price ? reduced : null;
}

export type SaleStatus = 'scheduled' | 'live' | 'ended';

export function saleStatus(
  offer: Pick<SaleOfferData, 'startsAt' | 'endsAt'>,
  now: number = Date.now()
): SaleStatus {
  if (now < Date.parse(offer.startsAt)) return 'scheduled';
  return now > Date.parse(offer.endsAt) ? 'ended' : 'live';
}

/** Highest percentage first; the newest offer wins a tie. */
export function byStrength(a: SaleOfferData, b: SaleOfferData): number {
  return b.percent - a.percent || Date.parse(b.createdAt) - Date.parse(a.createdAt);
}

export interface Pricing {
  price: number;
  comparePrice: number | null;
  /** The offer that set the price; null when no offer lowers it. */
  offerId: string | null;
}

/** What a saree sells for under `liveOffers` (the offers running right now). */
export function priceUnderOffers(
  product: Priced & { id: string },
  liveOffers: SaleOfferData[]
): Pricing {
  const own = { price: product.price, comparePrice: product.comparePrice ?? null, offerId: null };
  const [best] = liveOffers.filter((o) => o.productIds.includes(product.id)).sort(byStrength);
  if (!best) return own;
  const reduced = offerPrice(product, best.percent);
  if (reduced == null) return own;
  return { price: reduced, comparePrice: originalPrice(product), offerId: best.id };
}

// ─── Dates: offers run whole days in India time ────────────────────────────

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** `YYYY-MM-DD` of an instant, as the calendar in India reads it. */
export function istDay(instant: Date | string | number): string {
  return new Date(new Date(instant).getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** Whether `day` is a real `YYYY-MM-DD` date (31 February is not). */
export function isDay(day: string): boolean {
  if (!DAY_PATTERN.test(day)) return false;
  const parsed = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(day);
}

export const startOfIstDay = (day: string) => new Date(`${day}T00:00:00.000+05:30`);
export const endOfIstDay = (day: string) => new Date(`${day}T23:59:59.999+05:30`);
