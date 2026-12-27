import 'server-only';
import prisma from '@/lib/prisma';
import { cached, TAG } from '@/lib/server/cache';
import type { SaleOfferData } from '@/lib/sale';

/**
 * Every offer that has not ended, from the tagged cache. Whether one is live is
 * decided by the caller against the clock, so an offer starts and ends on time
 * however old the cached list is. Admin writes clear the `sales` tag.
 */
export const loadOpenSaleOffers = cached(
  async (): Promise<SaleOfferData[]> => {
    const offers = await prisma.saleOffer.findMany({
      where: { endsAt: { gte: new Date() } },
    });
    return offers.map((o) => ({
      id: o.id,
      name: o.name,
      percent: o.percent,
      startsAt: o.startsAt.toISOString(),
      endsAt: o.endsAt.toISOString(),
      productIds: o.productIds,
      createdAt: o.createdAt.toISOString(),
    }));
  },
  'open-sale-offers',
  { tags: [TAG.sales] }
);
