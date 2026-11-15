import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Inject,
  Logger,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
  SetMetadata,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import sharp from 'sharp';
import {
  MEDIA_STORAGE,
  type MediaStorage,
  prepareImage,
} from '../media/media-storage.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AdminRequest } from '../auth/auth.guard.js';

@Controller('admin/cms/media')
export class CmsMediaController {
  private readonly logger = new Logger(CmsMediaController.name);
  constructor(
    @Inject(MEDIA_STORAGE) private readonly storage: MediaStorage,
    private readonly db: PrismaService,
  ) {}

  @Post()
  @SetMetadata('roles', ['ADMIN', 'SUPER_ADMIN'])
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0 },
    }),
  )
  async upload(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Req() req: AdminRequest,
  ) {
    if (!file) throw new BadRequestException('Choose an image');
    const { original } = await prepareImage(file);
    const metadata = await sharp(original).metadata();
    const saved = await this.storage.put('cms', file);
    try {
      return await this.db.cmsMediaAsset.create({
        data: {
          storageKey: 'cms/' + saved.key,
          url: saved.url,
          thumbnailUrl: saved.thumbnailUrl,
          mimeType: 'image/webp',
          bytes: original.length,
          width: metadata.width,
          height: metadata.height,
          uploadedBy: req.admin!.id,
        },
      });
    } catch (error) {
      await this.storage.remove('cms', saved.key);
      throw error;
    }
  }

  @Patch(':id')
  @SetMetadata('roles', ['ADMIN', 'SUPER_ADMIN'])
  async metadata(@Param('id') id: string, @Body() body: unknown) {
    if (
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body) ||
      Object.keys(body).length !== 1 ||
      !Object.hasOwn(body, 'altText')
    )
      throw new BadRequestException('Only altText may be updated');
    const altText = (body as { altText: unknown }).altText;
    if (
      typeof altText !== 'string' ||
      altText.length > 500 ||
      [...altText].some((character) => {
        const code = character.charCodeAt(0);
        return code < 32 && ![9, 10, 13].includes(code);
      })
    )
      throw new BadRequestException(
        'Provide alternative text of at most 500 characters',
      );
    return this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'cms-asset:' + id}))`;
      const asset = await tx.cmsMediaAsset.findUnique({ where: { id } });
      if (!asset || asset.deletedAt)
        throw new NotFoundException('Asset not found');
      await tx.cmsMediaAsset.update({ where: { id }, data: { altText } });
      // Updating library metadata never rewrites immutable occurrence overrides.
      return { id, altText };
    });
  }

  @Delete(':id')
  @SetMetadata('roles', ['ADMIN', 'SUPER_ADMIN'])
  async remove(@Param('id') id: string) {
    // Retained versions protect draft, scheduled and historical rollback media.
    const asset = await this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'cms-asset:' + id}))`;
      const current = await tx.cmsMediaAsset.findUnique({
        where: { id },
        include: { references: { take: 1 } },
      });
      if (!current || current.deletedAt)
        throw new NotFoundException('Asset not found');
      if (current.references.length)
        throw new BadRequestException(
          'Cannot delete: media is referenced by a retained CMS version.',
        );
      await tx.cmsMediaAsset.update({
        where: { id },
        data: { deletedAt: new Date() },
      });
      if (current.storageKey) await tx.cmsMediaCleanupJob.upsert({ where: { storageKey: current.storageKey }, create: { storageKey: current.storageKey }, update: {} });
      return current;
    });
    // Clean up physical file if stored
    if (asset.storageKey) {
      const key = asset.storageKey.replace(/^cms\//, '');
      await this.storage.remove('cms', key).then(async () => {
        await this.db.cmsMediaCleanupJob.updateMany({ where: { storageKey: asset.storageKey, completedAt: null }, data: { completedAt: new Date() } });
      }).catch(() => {
        // Keep the database tombstone. Cleanup failure must be observable and
        // must never resurrect a deleted asset or reveal storage details.
        this.logger.error(`CMS media cleanup failed for asset ${id}`);
      });
    }

    return { success: true, id };
  }
}
