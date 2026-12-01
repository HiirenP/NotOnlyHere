import { Module, forwardRef } from '@nestjs/common';
import { AnonymousModule } from '../anonymous/anonymous.module';
import { AuthModule } from '../auth/auth.module';
import { ActivityService } from '../activity/activity.service';
import { MediaService } from '../media/media.service';
import { NotificationsModule } from '../notifications/notifications.module';
import { OutboxModule } from '../outbox/outbox.module';
import { BookmarksService } from './bookmarks.service';
import { CommentsService, ReactionsService } from './comments.service';
import {
  BookmarksController,
  CommentsController,
  FeedController,
  LinkPreviewsController,
  PostsController,
} from './feed.controller';
import { FeedPolicyService } from './feed-policy.service';
import { FeedService } from './feed.service';
import { LinkPreviewService } from './link-preview.service';
import { PostsService } from './posts.service';
import { SearchService } from './search.service';

@Module({
  imports: [AuthModule, AnonymousModule, OutboxModule, forwardRef(() => NotificationsModule)],
  controllers: [FeedController, PostsController, BookmarksController, CommentsController, LinkPreviewsController],
  providers: [
    FeedService,
    PostsService,
    FeedPolicyService,
    ActivityService,
    MediaService,
    CommentsService,
    ReactionsService,
    BookmarksService,
    LinkPreviewService,
    SearchService,
  ],
  exports: [FeedPolicyService, PostsService, FeedService, BookmarksService],
})
export class FeedModule {}
