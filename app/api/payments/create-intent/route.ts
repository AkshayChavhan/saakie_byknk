import { NextResponse } from 'next/server';
import { isPrebookable } from '@/lib/prebook';
import prisma from '@/lib/prisma';
import { stripe } from '@/lib/stripe';
import { razorpay } from '@/lib/razorpay';
import { requireAuth, verifyAddressOwnership } from '@/lib/server/auth';
import { apiError } from '@/lib/server/errors';
import { storedPaymentMethod } from '@/lib/payment';
import { getStoreSettings } from '@/lib/server/settings';
import { calculateShipping } from '@/lib/shipping';
import { withSaleLines } from '@/lib/server/sales';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SUPPORTED_GATEWAYS = ['razorpay', 'stripe'];

/**
 * Reject a gateway we cannot actually charge, before any order row exists.
 * Without this, anything that wasn't a configured 'stripe'/'razorpay' would
 * produce an unpaid PENDING order that no gateway ever settles.
 */
function gatewayError(gateway: string): NextResponse | null {
  if (!SUPPORTED_GATEWAYS.includes(gateway)) {
    return NextResponse.json({ error: 'Unsupported payment method' }, { status: 400 });
  }
  if ((gateway === 'razorpay' && !razorpay) || (gateway === 'stripe' && !stripe)) {
    return NextResponse.json(
      { error: 'Online payment is unavailable right now. Please try again later.' },
      { status: 503 }
    );
  }
  return null;
}

/**
 * Run the gateway call for a freshly created order. If the gateway refuses,
 * the PENDING order row is removed again so a failed attempt (or a retried
 * click) does not leave an orphan order the customer can never pay for.
 */
async function withGatewayOrder<T>(orderId: string, call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    await prisma.order.delete({ where: { id: orderId } }).catch((cleanupError) => {
      console.error(`[payments] could not remove unpaid order ${orderId}:`, cleanupError);
    });
    throw error;
  }
}

export async function POST(request: Request) {
  try {
    const r = await requireAuth();
    if (r instanceof NextResponse) return r;

    const { paymentGateway, paymentChannel, shippingAddressId, billingAddressId } =
      await request.json();

    if (!shippingAddressId) {
      return NextResponse.json({ error: 'Shipping address is required' }, { status: 400 });
    }

    // Ensure the chosen addresses belong to this user — otherwise an attacker
    // could attach (and later read back) another user's address by id.
    // Three independent reads; one round trip instead of three in a row.
    const [badAddress, cart, settings] = await Promise.all([
      verifyAddressOwnership(r.id, [shippingAddressId, billingAddressId]),
      prisma.cart.findUnique({
        where: { userId: r.id },
        include: { items: { include: { product: true } } },
      }),
      getStoreSettings(),
    ]);
    if (badAddress) return badAddress;

    if (!cart || cart.items.length === 0) {
      return NextResponse.json({ error: 'Cart is empty' }, { status: 400 });
    }

    for (const item of cart.items) {
      // A sold-out saree is a pre-booking: it is made to order, so the stock
      // count does not limit it. Everything else must be in stock.
      if (isPrebookable(item.product)) continue;
      if (item.product.stock < item.quantity) {
        return NextResponse.json(
          { error: `Insufficient stock for ${item.product.name}` },
          { status: 400 }
        );
      }
    }

    // Reject unknown/unconfigured gateways BEFORE writing an order.
    const gateway = String(paymentGateway ?? '').trim().toLowerCase();
    const gatewayIssue = gatewayError(gateway);
    if (gatewayIssue) return gatewayIssue;

    // Charged at today's price, live sale offers included (lib/sale.ts).
    const lines = await withSaleLines(cart.items);
    const subtotal = lines.reduce(
      (total, item) => total + item.product.price * item.quantity,
      0
    );
    const tax = 0;
    // Shipping is an admin switch (/admin/settings): off ⇒ free for everyone.
    // This is the amount actually charged, so it is always recomputed here
    // rather than trusted from the client.
    const itemCount = lines.reduce((n, item) => n + item.quantity, 0);
    const shipping = calculateShipping(subtotal, itemCount, settings);
    const total = subtotal + tax + shipping;

    const orderNumber = `ORD-${Date.now()}-${Math.random()
      .toString(36)
      .substr(2, 9)
      .toUpperCase()}`;

    const order = await prisma.order.create({
      data: {
        orderNumber,
        userId: r.id,
        subtotal,
        tax,
        shipping,
        total,
        shippingAddressId,
        billingAddressId: billingAddressId || shippingAddressId,
        // Records the concrete instrument ("UPI", "CARD", …) for the admin view.
        paymentMethod: storedPaymentMethod(paymentChannel),
        status: 'PENDING',
        paymentStatus: 'PENDING',
        items: {
          create: lines.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
            price: item.product.price,
            total: item.product.price * item.quantity,
            isPrebook: isPrebookable(item.product),
          })),
        },
      },
    });

    if (gateway === 'stripe' && stripe) {
      const stripeClient = stripe;
      const paymentIntent = await withGatewayOrder(order.id, () =>
        stripeClient.paymentIntents.create({
          amount: Math.round(total * 100),
          currency: 'inr',
          metadata: {
            orderId: order.id,
            orderNumber: order.orderNumber,
          },
        })
      );
      await prisma.order.update({
        where: { id: order.id },
        data: { gatewayOrderId: paymentIntent.id },
      });

      return NextResponse.json({
        success: true,
        order: {
          id: order.id,
          orderNumber: order.orderNumber,
          total: order.total,
        },
        clientSecret: paymentIntent.client_secret,
        gateway: 'stripe',
      });
    }

    if (gateway === 'razorpay' && razorpay) {
      const razorpayClient = razorpay;
      const razorpayOrder = await withGatewayOrder(order.id, () =>
        razorpayClient.orders.create({
          amount: Math.round(total * 100),
          currency: 'INR',
          receipt: order.orderNumber,
          notes: { orderId: order.id },
        })
      );
      // The confirm route and the webhook tie the payment back to this store
      // order through the Razorpay order id, so a signature can never be
      // replayed against a different order.
      await prisma.order.update({
        where: { id: order.id },
        data: { gatewayOrderId: razorpayOrder.id },
      });

      return NextResponse.json({
        success: true,
        order: {
          id: order.id,
          orderNumber: order.orderNumber,
          total: order.total,
        },
        razorpayOrderId: razorpayOrder.id,
        gateway: 'razorpay',
      });
    }

    // Unreachable: gatewayError() already guaranteed a configured gateway.
    return NextResponse.json(
      { error: 'Online payment is unavailable right now. Please try again later.' },
      { status: 503 }
    );
  } catch (error) {
    return apiError(error);
  }
}
