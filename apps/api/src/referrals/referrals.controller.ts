import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AuthGuard } from '../auth/auth.guard';
import { ReferralsService } from './referrals.service';

@Controller('referrals')
@UseGuards(AuthGuard)
export class ReferralsController {
  constructor(private readonly referrals: ReferralsService) {}

  @Get('me')
  getMine(@Req() req: Request & { user: { id: string } }) {
    return this.referrals.getMyStats(req.user.id);
  }
}
