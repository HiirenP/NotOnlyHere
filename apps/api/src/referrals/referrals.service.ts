import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ReferralsService {
  constructor(private readonly prisma: PrismaService) {}

  async getMyStats(userId: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { userId },
      select: { username: true, displayName: true },
    });
    const inviteCode = profile?.username ?? 'member';
    const webUrl = process.env.WEB_URL ?? 'http://localhost:3000';
    const inviteLink = `${webUrl}/register?ref=${encodeURIComponent(inviteCode)}`;

    const attributions = await this.prisma.referralAttribution.findMany({
      where: { referrerUserId: userId },
      orderBy: { createdAt: 'desc' },
      include: {
        referee: { include: { profile: { select: { displayName: true } } } },
      },
    });

    return {
      inviteCode,
      inviteLink,
      sent: attributions.length,
      opened: attributions.length,
      joined: attributions.length,
      recent: attributions.slice(0, 10).map((row) => ({
        name: row.referee.profile?.displayName ?? 'Member',
        joinedAt: row.createdAt.toISOString(),
      })),
    };
  }
}
