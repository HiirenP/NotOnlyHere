import { Body, Controller, Delete, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AuthGuard } from '../auth/auth.guard';
import { StoriesService } from './stories.service';

@Controller('stories')
@UseGuards(AuthGuard)
export class StoriesController {
  constructor(private readonly stories: StoriesService) {}

  @Get('rail')
  rail(@Req() req: Request & { user: { id: string } }) {
    return this.stories.rail(req.user.id);
  }

  @Get('users/:userId')
  listForUser(@Req() req: Request & { user: { id: string } }, @Param('userId') userId: string) {
    return this.stories.listUserStories(req.user.id, userId);
  }

  @Post()
  create(
    @Req() req: Request & { user: { id: string } },
    @Body() body: { mediaId: string; caption?: string | null },
  ) {
    return this.stories.create(req.user.id, body);
  }

  @Post(':id/view')
  markViewed(@Req() req: Request & { user: { id: string } }, @Param('id') id: string) {
    return this.stories.markViewed(req.user.id, id);
  }

  @Delete(':id')
  remove(@Req() req: Request & { user: { id: string } }, @Param('id') id: string) {
    return this.stories.delete(req.user.id, id);
  }
}
