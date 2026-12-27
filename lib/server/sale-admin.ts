import 'server-only';
import { z } from 'zod';
import {
  endOfIstDay,
  isDay,
  istDay,
  MAX_SALE_PERCENT,
  MIN_SALE_PERCENT,
  saleStatus,
  startOfIstDay,
} from '@/lib/sale';

/** Input and output shapes of the admin sale-offer routes. */

const day = z.string().refine(isDay, 'Enter a valid date');

export const saleOfferSchema = z
  .object({
    name: z.string().trim().min(1, 'Name the offer').max(60),
    percent: z.number().int().min(MIN_SALE_PERCENT).max(MAX_SALE_PERCENT),
    startDate: day,
    endDate: day,
    productIds: z
      .array(z.string().regex(/^[a-f\d]{24}$/i, 'Invalid product id'))
      .min(1, 'Select at least one saree')
      .max(5000),
  })
  .refine((o) => o.endDate >= o.startDate, {
    message: 'The end date is before the start date',
    path: ['endDate'],
  })
  .refine((o) => o.endDate >= istDay(Date.now()), {
    message: 'The end date has already passed',
    path: ['endDate'],
  });

export type SaleOfferInput = z.infer<typeof saleOfferSchema>;

export function toSaleData({ startDate, endDate, productIds, ...rest }: SaleOfferInput) {
  return {
    ...rest,
    startsAt: startOfIstDay(startDate),
    endsAt: endOfIstDay(endDate),
    productIds: Array.from(new Set(productIds)),
  };
}

export function toSaleRow(offer: {
  id: string;
  name: string;
  percent: number;
  startsAt: Date;
  endsAt: Date;
  productIds: string[];
  createdAt: Date;
}) {
  const startsAt = offer.startsAt.toISOString();
  const endsAt = offer.endsAt.toISOString();
  return {
    id: offer.id,
    name: offer.name,
    percent: offer.percent,
    startsAt,
    endsAt,
    startDate: istDay(offer.startsAt),
    endDate: istDay(offer.endsAt),
    productIds: offer.productIds,
    createdAt: offer.createdAt.toISOString(),
    status: saleStatus({ startsAt, endsAt }),
  };
}
