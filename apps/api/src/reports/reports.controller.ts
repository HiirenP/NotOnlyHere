import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AdminGuard, AdminPermission } from '../admin/admin.guard';
import { AuthGuard } from '../auth/auth.guard';
import { ReportsService } from './reports.service';

@Controller('reports')
@UseGuards(AuthGuard)
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Post()
  create(
    @Req() req: Request & { user: { id: string } },
    @Body() body: { targetType: string; targetId: string; reason: string; details?: string },
  ) {
    return this.reports.create(req.user.id, body);
  }

  @Get()
  listMine(@Req() req: Request & { user: { id: string } }, @Query('limit') limit?: string) {
    return this.reports.listMine(req.user.id, limit ? Number(limit) : undefined);
  }
}

@Controller('admin/reports')
@UseGuards(AuthGuard, AdminGuard)
export class AdminReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get()
  @AdminPermission('member_reports.review')
  list(
    @Query('status') status?: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
  ) {
    return this.reports.listAdmin({
      status,
      cursor,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Patch(':id')
  @AdminPermission('member_reports.review')
  update(
    @Req() req: Request & { user: { id: string } },
    @Param('id') id: string,
    @Body() body: { status: string; resolutionNote?: string | null },
  ) {
    return this.reports.updateAdmin(id, req.user.id, body);
  }
}
