import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth, requireAdmin } from '@/lib/server/auth';
import { apiError } from '@/lib/server/errors';
import { invalidate, TAG } from '@/lib/server/cache';
import { validateBody } from '@/lib/server/validation';
import { saleOfferSchema, toSaleData, toSaleRow } from '@/lib/server/sale-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string }> };

async function guard(context: Context) {
  const r = await requireAuth();
  if (r instanceof NextResponse) return r;
  const admin = requireAdmin(r);
  if (admin) return admin;

  const { id } = await context.params;
  const offer = /^[a-f\d]{24}$/i.test(id)
    ? await prisma.saleOffer.findUnique({ where: { id } })
    : null;
  return offer ?? NextResponse.json({ error: 'Offer not found' }, { status: 404 });
}

/** Replace an offer's details, or `{ "endNow": true }` to stop a live one. */
export async function PATCH(request: Request, context: Context) {
  try {
    const offer = await guard(context);
    if (offer instanceof NextResponse) return offer;

    const body = await request.json().catch(() => null);
    let data;
    if (body?.endNow === true) {
      const { status } = toSaleRow(offer);
      if (status !== 'live') {
        return NextResponse.json({ error: 'Only a live offer can be ended' }, { status: 400 });
      }
      data = { endsAt: new Date() };
    } else {
      const parsed = validateBody(saleOfferSchema, body);
      if (parsed instanceof NextResponse) return parsed;
      data = toSaleData(parsed);
    }

    const updated = await prisma.saleOffer.update({ where: { id: offer.id }, data });
    invalidate(TAG.sales);
    return NextResponse.json(toSaleRow(updated));
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(_request: Request, context: Context) {
  try {
    const offer = await guard(context);
    if (offer instanceof NextResponse) return offer;

    await prisma.saleOffer.delete({ where: { id: offer.id } });
    invalidate(TAG.sales);
    return NextResponse.json({ message: 'Offer deleted' });
  } catch (error) {
    return apiError(error);
  }
}
