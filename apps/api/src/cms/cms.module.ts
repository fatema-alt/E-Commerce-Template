import { Module } from '@nestjs/common';
import { CmsAdminController, CmsPublicController } from './cms.controller.js';
import { CmsService } from './cms.service.js';
import { CmsMediaController } from './cms-media.controller.js';
import { CmsScheduler } from './cms-scheduler.service.js';
import { CmsVisualController } from './cms-visual.controller.js';
import { CmsVisualService } from './cms-visual.service.js';
import { CmsSiteService } from './cms-site.service.js';
import { CmsSiteController, CmsSitePublicController } from './cms-site.controller.js';
import { CmsMediaCleanup } from './cms-media-cleanup.service.js';
import { CmsCacheWorker } from './cms-cache-worker.service.js';
import { CmsPreviewController } from './cms-preview.controller.js';
@Module({
  controllers: [
    CmsPreviewController,
    CmsSiteController,
    CmsSitePublicController,
    CmsVisualController,
    CmsAdminController,
    CmsPublicController,
    CmsMediaController,
  ],
  providers: [CmsService, CmsVisualService, CmsScheduler, CmsSiteService, CmsMediaCleanup, CmsCacheWorker],
})
export class CmsModule {}
