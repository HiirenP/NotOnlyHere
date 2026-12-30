import { randomUUID } from 'crypto';
import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { DonationFrequency, DonationStatus } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { StripeCheckoutService } from './stripe-checkout.service';

const DONATION_STATUSES: DonationStatus[] = [
  'PENDING',
  'SUCCEEDED',
  'ACTIVE',
  'PAST_DUE',
  'CANCELLED',
  'FAILED',
  'REFUNDED',
];
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class DonationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stripe: StripeCheckoutService,
    private readonly audit: AuditService,
  ) {}

  async createCheckoutSession(
    userId: string | null,
    input: {
      frequency: DonationFrequency;
      amountMinor: number;
      currency: string;
      idempotencyKey: string;
    },
  ) {
    try {
      this.stripe.assertAllowedAmount(input.amountMinor, input.currency);
    } catch {
      throw new BadRequestException({ code: 'INVALID_AMOUNT', message: 'Donation amount is not allowed.' });
    }

    if (input.idempotencyKey) {
      const existing = await this.prisma.donation.findFirst({
        where: { idempotencyKey: input.idempotencyKey, ...(userId ? { userId } : {}) },
      });
      if (existing) {
        return this.serializeCheckout(existing);
      }
    }

    const sessionId = this.stripe.createCheckoutSessionId();
    const donation = await this.prisma.donation.create({
      data: {
        id: randomUUID(),
        publicId: randomUUID(),
        userId,
        donorReference: randomUUID(),
        frequency: input.frequency,
        amountMinor: BigInt(input.amountMinor),
        currency: input.currency,
        status: 'PENDING',
        stripeCheckoutSessionId: sessionId,
        idempotencyKey: input.idempotencyKey,
        startedAt: new Date(),
      },
    });

    return this.serializeCheckout(donation);
  }

  async getStatus(publicId: string) {
    const donation = await this.prisma.donation.findUnique({ where: { publicId } });
    if (!donation) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Donation not found.' });
    return {
      publicId: donation.publicId,
      status: donation.status,
      frequency: donation.frequency,
      amountMinor: Number(donation.amountMinor),
      currency: donation.currency,
      succeededAt: donation.succeededAt?.toISOString() ?? null,
    };
  }

  async getForAdmin(id: string) {
    this.assertUuid(id);
    const donation = await this.prisma.donation.findFirst({
      where: { OR: [{ id }, { publicId: id }] },
      include: {
        user: { select: { id: true, email: true, profile: { select: { displayName: true, username: true } } } },
        payments: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!donation) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Donation not found.' });

    return {
      id: donation.id,
      publicId: donation.publicId,
      status: donation.status,
      frequency: donation.frequency,
      amountMinor: Number(donation.amountMinor),
      currency: donation.currency,
      donor: donation.user
        ? {
            id: donation.user.id,
            email: donation.user.email,
            displayName: donation.user.profile?.displayName ?? null,
            username: donation.user.profile?.username ?? null,
          }
        : null,
      stripeCustomerId: donation.stripeCustomerId,
      stripeCheckoutSessionId: donation.stripeCheckoutSessionId,
      stripePaymentIntentId: donation.stripePaymentIntentId,
      stripeSubscriptionId: donation.stripeSubscriptionId,
      startedAt: donation.startedAt?.toISOString() ?? null,
      succeededAt: donation.succeededAt?.toISOString() ?? null,
      cancelledAt: donation.cancelledAt?.toISOString() ?? null,
      refundedAt: donation.refundedAt?.toISOString() ?? null,
      createdAt: donation.createdAt.toISOString(),
      payments: donation.payments.map((payment) => ({
        id: payment.id,
        stripeInvoiceId: payment.stripeInvoiceId,
        stripePaymentIntentId: payment.stripePaymentIntentId,
        amountMinor: Number(payment.amountMinor),
        currency: payment.currency,
        status: payment.status,
        periodStart: payment.periodStart?.toISOString() ?? null,
        periodEnd: payment.periodEnd?.toISOString() ?? null,
        paidAt: payment.paidAt?.toISOString() ?? null,
        refundedAt: payment.refundedAt?.toISOString() ?? null,
        createdAt: payment.createdAt.toISOString(),
      })),
    };
  }

  async refund(id: string, adminUserId: string) {
    this.assertUuid(id);
    const secretKey = process.env.STRIPE_SECRET_KEY;
    if (!secretKey) {
      throw new BadRequestException({
        code: 'STRIPE_NOT_CONFIGURED',
        message: 'Stripe is not configured (STRIPE_SECRET_KEY is missing). Refunds cannot be processed.',
      });
    }

    const donation = await this.prisma.donation.findFirst({
      where: { OR: [{ id }, { publicId: id }] },
      include: { payments: { orderBy: { createdAt: 'desc' } } },
    });
    if (!donation) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Donation not found.' });
    if (donation.status === 'REFUNDED') {
      throw new ConflictException({ code: 'ALREADY_REFUNDED', message: 'Donation has already been refunded.' });
    }

    const payment = donation.payments.find(
      (row) => row.status === 'PAID' && !row.refundedAt && row.stripePaymentIntentId,
    );
    const paymentIntentId = payment?.stripePaymentIntentId ?? donation.stripePaymentIntentId;
    if (!paymentIntentId || !['SUCCEEDED', 'ACTIVE', 'PAST_DUE'].includes(donation.status)) {
      throw new BadRequestException({
        code: 'NOT_REFUNDABLE',
        message: 'Donation has no completed payment to refund.',
      });
    }

    // Dev-mode payment intents (pi_dev_*) never exist at Stripe, so there is nothing to call.
    if (!paymentIntentId.startsWith('pi_dev_')) {
      const response = await fetch('https://api.stripe.com/v1/refunds', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secretKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          'Idempotency-Key': `refund-${donation.id}-${paymentIntentId}`,
        },
        body: new URLSearchParams({ payment_intent: paymentIntentId }),
      });
      if (!response.ok) {
        throw new BadGatewayException({
          code: 'STRIPE_REFUND_FAILED',
          message: 'Stripe rejected the refund request.',
        });
      }
    }

    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.donation.update({
        where: { id: donation.id },
        data: { status: 'REFUNDED', refundedAt: now },
      }),
      ...(payment
        ? [
            this.prisma.donationPayment.update({
              where: { id: payment.id },
              data: { status: 'REFUNDED', refundedAt: now },
            }),
          ]
        : []),
    ]);

    await this.audit.record({
      actorUserId: adminUserId,
      action: 'donation.refund',
      targetType: 'donation',
      targetId: donation.id,
      result: 'SUCCESS',
      metadata: { paymentIntentId },
    });

    return this.getForAdmin(donation.id);
  }

  async listForAdmin(options: { cursor?: string; limit?: number; status?: string }) {
    const limit = Math.min(Math.max(options.limit ?? 20, 1), 50);
    const status = options.status?.toUpperCase();
    const statusFilter = status && DONATION_STATUSES.includes(status as DonationStatus)
      ? (status as DonationStatus)
      : undefined;
    let cursorDate: Date | undefined;
    let cursorId: string | undefined;
    if (options.cursor) {
      const [createdAt, id] = Buffer.from(options.cursor, 'base64url').toString('utf8').split('|');
      cursorDate = new Date(createdAt);
      cursorId = id;
    }

    const rows = await this.prisma.donation.findMany({
      where: {
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(cursorDate && cursorId
          ? {
              OR: [
                { createdAt: { lt: cursorDate } },
                { createdAt: cursorDate, id: { lt: cursorId } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      include: { user: { select: { email: true, profile: { select: { displayName: true } } } } },
    });

    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    return {
      items: page.map((row) => ({
        id: row.id,
        publicId: row.publicId,
        donorName: row.user?.profile?.displayName ?? null,
        donorEmail: row.user?.email ?? null,
        status: row.status,
        frequency: row.frequency,
        amountMinor: Number(row.amountMinor),
        currency: row.currency,
        createdAt: row.createdAt.toISOString(),
      })),
      nextCursor:
        rows.length > limit && last
          ? Buffer.from(`${last.createdAt.toISOString()}|${last.id}`).toString('base64url')
          : null,
    };
  }

  private assertUuid(id: string) {
    if (!UUID_PATTERN.test(id)) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Donation not found.' });
    }
  }

  private serializeCheckout(donation: {
    publicId: string;
    stripeCheckoutSessionId: string | null;
    status: string;
  }) {
    const webUrl = process.env.WEB_URL ?? 'http://localhost:3000';
    return {
      publicId: donation.publicId,
      checkoutSessionId: donation.stripeCheckoutSessionId,
      status: donation.status,
      checkoutUrl: `${webUrl}/app/donations/return?publicId=${donation.publicId}`,
      devMode: this.stripe.isDevMode(),
    };
  }
}
