import { createHash, randomBytes } from 'crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { MediaPurpose } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const MAX_COVER_BYTES = 5 * 1024 * 1024;
const MAX_POST_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_STORY_IMAGE_BYTES = 5 * 1024 * 1024;

function mediaRoot() {
  return process.env.MEDIA_ROOT ?? join(process.cwd(), '.media');
}

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class MediaService {
  constructor(private readonly prisma: PrismaService) {}

  private maxBytesForPurpose(purpose: MediaPurpose) {
    if (purpose === 'AVATAR') return MAX_AVATAR_BYTES;
    if (purpose === 'POST_IMAGE' || purpose === 'STORY_IMAGE') return MAX_STORY_IMAGE_BYTES;
    return MAX_COVER_BYTES;
  }

  private diskPath(objectKey: string) {
    return join(mediaRoot(), objectKey);
  }

  private tokenPath(mediaId: string) {
    return join(mediaRoot(), '.tokens', mediaId);
  }

  createUploadIntent(userId: string, purpose: MediaPurpose, declaredMime: string, byteSize: number) {
    if (!IMAGE_MIME_TYPES.includes(declaredMime)) {
      throw new BadRequestException({
        code: 'INVALID_MIME',
        message: 'Only JPEG, PNG, and WebP images are supported.',
      });
    }

    const maxBytes = this.maxBytesForPurpose(purpose);
    if (byteSize <= 0 || byteSize > maxBytes) {
      throw new BadRequestException({
        code: 'FILE_TOO_LARGE',
        message: `Image must be ${Math.floor(maxBytes / (1024 * 1024))}MB or smaller.`,
      });
    }

    const uploadToken = randomBytes(24).toString('hex');
    const objectKey = `dev/${userId}/${randomBytes(16).toString('hex')}`;

    return this.prisma.mediaAsset
      .create({
        data: {
          ownerUserId: userId,
          purpose,
          status: 'PENDING',
          objectKey,
          declaredMime,
          byteSize: BigInt(byteSize),
          originalFilename: `${purpose.toLowerCase()}.img`,
        },
      })
      .then((asset) => {
        const tokenFile = this.tokenPath(asset.id);
        mkdirSync(dirname(tokenFile), { recursive: true });
        writeFileSync(tokenFile, hashToken(uploadToken), 'utf8');
        return {
          id: asset.id,
          uploadToken,
          maxBytes,
          allowedMimeTypes: IMAGE_MIME_TYPES,
        };
      });
  }

  async putBinary(mediaId: string, userId: string, uploadToken: string, bytes: Buffer, contentType?: string) {
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id: mediaId } });
    if (!asset || asset.ownerUserId !== userId) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Upload not found.' });
    }
    if (asset.status !== 'PENDING') {
      throw new BadRequestException({ code: 'ALREADY_COMPLETE', message: 'Upload is already complete.' });
    }
    this.assertUploadToken(mediaId, uploadToken);

    const maxBytes = this.maxBytesForPurpose(asset.purpose);
    if (bytes.length <= 0 || bytes.length > maxBytes) {
      throw new BadRequestException({
        code: 'FILE_TOO_LARGE',
        message: `Image must be ${Math.floor(maxBytes / (1024 * 1024))}MB or smaller.`,
      });
    }

    if (contentType && !IMAGE_MIME_TYPES.includes(contentType)) {
      throw new BadRequestException({
        code: 'INVALID_MIME',
        message: 'Only JPEG, PNG, and WebP images are supported.',
      });
    }

    const path = this.diskPath(asset.objectKey);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, bytes);

    await this.prisma.mediaAsset.update({
      where: { id: mediaId },
      data: {
        byteSize: BigInt(bytes.length),
        detectedMime: contentType ?? asset.declaredMime,
      },
    });

    return { id: mediaId, bytesWritten: bytes.length };
  }

  async completeUpload(
    mediaId: string,
    userId: string,
    uploadToken: string,
    input: { width?: number; height?: number; detectedMime?: string },
  ) {
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id: mediaId } });
    if (!asset || asset.ownerUserId !== userId) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Upload not found.' });
    }
    if (asset.status !== 'PENDING') {
      return { id: asset.id, status: asset.status };
    }

    this.assertUploadToken(mediaId, uploadToken);

    const path = this.diskPath(asset.objectKey);
    if (!existsSync(path)) {
      throw new BadRequestException({
        code: 'MISSING_BINARY',
        message: 'Upload binary before completing.',
      });
    }

    const now = new Date();
    const updated = await this.prisma.mediaAsset.update({
      where: { id: mediaId },
      data: {
        status: 'READY',
        detectedMime: input.detectedMime ?? asset.detectedMime ?? asset.declaredMime,
        width: input.width,
        height: input.height,
        verifiedAt: now,
      },
    });

    return { id: updated.id, status: updated.status };
  }

  async assertOwnedReadyMedia(userId: string, mediaId: string, purpose: MediaPurpose) {
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id: mediaId } });
    if (!asset || asset.ownerUserId !== userId || asset.status !== 'READY') {
      throw new BadRequestException({
        code: 'INVALID_MEDIA',
        message: 'Media is not ready for use.',
      });
    }
    if (asset.purpose !== purpose) {
      throw new BadRequestException({
        code: 'INVALID_MEDIA_PURPOSE',
        message: 'Media purpose does not match.',
      });
    }
    return asset;
  }

  mediaUrl(mediaId: string | null | undefined) {
    if (!mediaId) return null;
    const webUrl = process.env.WEB_URL ?? 'http://localhost:3000';
    return `${webUrl}/api/media/${mediaId}/file`;
  }

  serializeMedia(mediaId: string | null | undefined) {
    if (!mediaId) return null;
    return { id: mediaId, url: this.mediaUrl(mediaId)! };
  }

  async getReadableAsset(mediaId: string, requesterId: string) {
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id: mediaId } });
    if (!asset || asset.status !== 'READY') {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Media not found.' });
    }

    if (asset.ownerUserId === requesterId) return asset;

    const ownerProfile = await this.prisma.profile.findFirst({
      where: {
        OR: [{ avatarMediaId: mediaId }, { coverMediaId: mediaId }],
      },
    });
    if (ownerProfile) return asset;

    if (asset.purpose === 'POST_IMAGE') {
      const attached = await this.prisma.postMedia.findFirst({
        where: { mediaId },
        include: { post: true },
      });
      if (attached && attached.post.status === 'ACTIVE' && !attached.post.deletedAt) {
        return asset;
      }
    }

    if (asset.purpose === 'STORY_IMAGE') {
      const story = await this.prisma.story.findFirst({
        where: {
          mediaId,
          deletedAt: null,
          expiresAt: { gt: new Date() },
        },
      });
      if (story) {
        if (story.authorUserId === requesterId) return asset;
        const connected = await this.prisma.connection.findFirst({
          where: {
            status: 'ACCEPTED',
            OR: [
              { requesterId: requesterId, addresseeId: story.authorUserId },
              { requesterId: story.authorUserId, addresseeId: requesterId },
            ],
          },
        });
        if (connected) return asset;
      }
    }

    throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Media is not accessible.' });
  }

  async openReadableFile(mediaId: string, requesterId: string) {
    const asset = await this.getReadableAsset(mediaId, requesterId);
    const path = this.diskPath(asset.objectKey);
    if (!existsSync(path)) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Media file missing.' });
    }
    return {
      stream: createReadStream(path),
      mime: asset.detectedMime ?? asset.declaredMime ?? 'application/octet-stream',
      byteSize: asset.byteSize ? Number(asset.byteSize) : undefined,
    };
  }

  private assertUploadToken(mediaId: string, uploadToken: string) {
    if (!uploadToken || uploadToken.length < 16) {
      throw new BadRequestException({ code: 'INVALID_TOKEN', message: 'Invalid upload token.' });
    }
    const tokenFile = this.tokenPath(mediaId);
    if (!existsSync(tokenFile)) {
      throw new BadRequestException({ code: 'INVALID_TOKEN', message: 'Invalid upload token.' });
    }
    const expected = readFileSync(tokenFile, 'utf8').trim();
    if (expected !== hashToken(uploadToken)) {
      throw new BadRequestException({ code: 'INVALID_TOKEN', message: 'Invalid upload token.' });
    }
  }
}
