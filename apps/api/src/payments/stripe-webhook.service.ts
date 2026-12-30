import { createHmac, randomUUID, timingSafeEqual } from 'crypto';
import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

function verifyStripeSignature(rawBody: string, signature: string, secret: string) {
  const parts = Object.fromEntries(
    signature.split(',').map((piece) => {
      const [key, ...rest] = piece.split('=');
      return [key.trim(), rest.join('=')];
    }),
  );
  const timestamp = parts.t;
  const expected = parts.v1;
  if (!timestamp || !expected) return false;
  const ageMs = Math.abs(Date.now() - Number(timestamp) * 1000);
  if (!Number.isFinite(ageMs) || ageMs > 5 * 60 * 1000) return false;
  const digest = createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
  const a = Buffer.from(digest);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

type StripeWebhookPayload = {
  id: string;
  type: string;
  created: number;
  livemode?: boolean;
  data: {
    object: {
      id: string;
      metadata?: Record<string, string>;
      payment_intent?: string;
      mode?: string;
    };
  };
};

@Injectable()
export class StripeWebhookService {
  constructor(private readonly prisma: PrismaService) {}

  async handleRawBody(rawBody: string, signature: string | undefined) {
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    const allowUnsignedDev =
      process.env.NODE_ENV !== 'production' &&
      (process.env.STRIPE_MODE === 'dev' || !secret);
    if (!allowUnsignedDev) {
      if (!secret || !signature || !verifyStripeSignature(rawBody, signature, secret)) {
        throw new UnauthorizedException({ code: 'INVALID_SIGNATURE', message: 'Invalid webhook signature.' });
      }
    }

    let event: StripeWebhookPayload;
    try {
      event = JSON.parse(rawBody) as StripeWebhookPayload;
    } catch {
      throw new BadRequestException({ code: 'INVALID_PAYLOAD', message: 'Webhook payload must be JSON.' });
    }
    if (!event?.id || !event?.type || !event?.data?.object?.id) {
      throw new BadRequestException({ code: 'INVALID_PAYLOAD', message: 'Webhook payload is incomplete.' });
    }
    const existing = await this.prisma.stripeEvent.findUnique({
      where: { stripeEventId: event.id },
    });
    if (existing?.processedAt) {
      return { ok: true, duplicate: true };
    }

    if (!existing) {
      await this.prisma.stripeEvent.create({
        data: {
          id: randomUUID(),
          stripeEventId: event.id,
          eventType: event.type,
          livemode: event.livemode ?? false,
          payload: event as object,
          providerCreatedAt: new Date(event.created * 1000),
        },
      });
    }

    if (event.type === 'checkout.session.completed') {
      await this.handleCheckoutCompleted(event.data.object);
    }

    await this.prisma.stripeEvent.update({
      where: { stripeEventId: event.id },
      data: { processedAt: new Date(), processingAttempts: { increment: 1 } },
    });

    return { ok: true, duplicate: false };
  }

  private async handleCheckoutCompleted(session: {
    id: string;
    metadata?: Record<string, string>;
    payment_intent?: string;
  }) {
    const donation = await this.prisma.donation.findUnique({
      where: { stripeCheckoutSessionId: session.id },
    });
    if (donation) {
      const paymentIntentId = session.payment_intent ?? `pi_dev_${session.id}`;
      await this.prisma.$transaction([
        this.prisma.donation.update({
          where: { id: donation.id },
          data: {
            status: donation.frequency === 'MONTHLY' ? 'ACTIVE' : 'SUCCEEDED',
            stripePaymentIntentId: paymentIntentId,
            succeededAt: new Date(),
          },
        }),
        this.prisma.donationPayment.upsert({
          where: { stripePaymentIntentId: paymentIntentId },
          update: { status: 'PAID', paidAt: new Date() },
          create: {
            id: randomUUID(),
            donationId: donation.id,
            stripePaymentIntentId: paymentIntentId,
            amountMinor: donation.amountMinor,
            currency: donation.currency,
            status: 'PAID',
            paidAt: new Date(),
          },
        }),
      ]);
      return;
    }

    const purchase = await this.prisma.resourcePurchase.findUnique({
      where: { stripeCheckoutSessionId: session.id },
      include: { resource: true },
    });
    if (!purchase || !purchase.userId) return;

    const userId = purchase.userId;
    const paymentIntentId = session.payment_intent ?? `pi_dev_${session.id}`;
    await this.prisma.$transaction(async (tx) => {
      await tx.resourcePurchase.update({
        where: { id: purchase.id },
        data: {
          status: 'PAID',
          stripePaymentIntentId: paymentIntentId,
          paidAt: new Date(),
        },
      });

      const existing = await tx.resourceEntitlement.findUnique({
        where: { resourceId_userId: { resourceId: purchase.resourceId, userId } },
      });
      if (!existing) {
        await tx.resourceEntitlement.create({
          data: {
            id: randomUUID(),
            resourceId: purchase.resourceId,
            userId,
            purchaseId: purchase.id,
            grantedAt: new Date(),
          },
        });
      }
    });
  }
}
