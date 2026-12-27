import 'server-only';
import { byStrength, priceUnderOffers, saleStatus, type Priced, type SaleOfferData } from '@/lib/sale';
import { loadOpenSaleOffers } from '@/lib/server/sale-store';

/**
 * Sale prices on the server. Every loader and route that shows or charges a
 * product price passes it through here, after its own cache.
 */

/** The offers running at `now`, strongest first. */
export async function getLiveOffers(now: number = Date.now()): Promise<SaleOfferData[]> {
  const offers = await loadOpenSaleOffers();
  return offers.filter((o) => saleStatus(o, now) === 'live').sort(byStrength);
}

/**
 * One product with its current price. Untouched when no live offer lowers it.
 * `comparePrice` is set only where the input carried the field or an offer
 * applies, so shapes without it (search suggestions) keep their shape.
 */
export function applyOffers<T extends Priced & { id: string }>(
  product: T,
  offers: SaleOfferData[]
): T {
  const { price, comparePrice, offerId } = priceUnderOffers(product, offers);
  if (!offerId) return product;
  return { ...product, price, ...('comparePrice' in product ? { comparePrice } : {}) };
}

export async function withSalePrices<T extends Priced & { id: string }>(products: T[]): Promise<T[]> {
  const offers = await getLiveOffers();
  return offers.length ? products.map((p) => applyOffers(p, offers)) : products;
}

/**
 * Cart or wishlist lines: each line's product at its current price. A cart line
 * also carries its own `price`, which is set to what checkout will charge.
 */
export async function withSaleLines<
  L extends { price?: number; product: Priced & { id: string } },
>(lines: L[]): Promise<L[]> {
  const offers = await getLiveOffers();
  if (!offers.length) return lines;
  return lines.map((line) => {
    const product = applyOffers(line.product, offers);
    return 'price' in line ? { ...line, product, price: product.price } : { ...line, product };
  });
}
