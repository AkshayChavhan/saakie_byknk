import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth, requireAdmin } from '@/lib/server/auth';
import { apiError } from '@/lib/server/errors';
import { invalidate, TAG } from '@/lib/server/cache';
import { validateBody } from '@/lib/server/validation';
import { IMAGE_ORDER } from '@/lib/server/image-order';
import { watermarkImageUrl } from '@/lib/image-watermark';
import { saleOfferSchema, toSaleData, toSaleRow } from '@/lib/server/sale-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Every offer, and every saree to choose from (at its own, un-offered price). */
export async function GET() {
  try {
    const r = await requireAuth();
    if (r instanceof NextResponse) return r;
    const admin = requireAdmin(r);
    if (admin) return admin;

    const [offers, products] = await Promise.all([
      prisma.saleOffer.findMany({ orderBy: { startsAt: 'desc' } }),
      prisma.product.findMany({
        select: {
          id: true,
          name: true,
          price: true,
          comparePrice: true,
          isActive: true,
          stock: true,
          images: { select: { url: true }, take: 1, orderBy: IMAGE_ORDER },
          category: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return NextResponse.json({
      offers: offers.map(toSaleRow),
      products: products.map(({ images, category, ...p }) => ({
        ...p,
        category: category?.name ?? null,
        image: images[0]?.url ? watermarkImageUrl(images[0].url) : null,
      })),
    });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const r = await requireAuth();
    if (r instanceof NextResponse) return r;
    const admin = requireAdmin(r);
    if (admin) return admin;

    const parsed = validateBody(saleOfferSchema, await request.json().catch(() => null));
    if (parsed instanceof NextResponse) return parsed;

    const offer = await prisma.saleOffer.create({ data: toSaleData(parsed) });
    invalidate(TAG.sales);
    return NextResponse.json(toSaleRow(offer), { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
