import {
  Body,
  Controller,
  Get,
  Header,
  Inject,
  Param,
  Post,
  Put,
  Query,
  Req,
  SetMetadata,
} from '@nestjs/common';
import type { AdminRequest } from '../auth/auth.guard.js';
import { CmsVisualService } from './cms-visual.service.js';
import {
  visualDraftBody,
  visualRestoreBody,
  visualQueryInteger,
  visualPublicationBody,
  visualRevisionBody,
} from './cms-visual.dto.js';

@Controller('admin/cms/visual/pages')
@SetMetadata('roles', ['ADMIN', 'SUPER_ADMIN'])
export class CmsVisualController {
  constructor(
    @Inject(CmsVisualService) private readonly visual: CmsVisualService,
  ) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  pages(@Query('page') page?: string, @Query('limit') limit?: string) {
    return this.visual.pages(visualQueryInteger(page, 1, 1000000), visualQueryInteger(limit, 25, 100));
  }
  @Post(':key/publish')
  @SetMetadata('roles', ['SUPER_ADMIN'])
  @Header('Cache-Control', 'no-store')
  publish(@Param('key') key: string, @Body() body: unknown, @Req() req: AdminRequest) {
    const dto = visualPublicationBody(body);
    return this.visual.publish(key, dto.expectedRevision, req.admin!.id, dto.version);
  }
  @Post(':key/rollback')
  @SetMetadata('roles', ['SUPER_ADMIN'])
  @Header('Cache-Control', 'no-store')
  rollback(@Param('key') key: string, @Body() body: unknown, @Req() req: AdminRequest) {
    const dto = visualPublicationBody(body);
    return this.visual.publish(key, dto.expectedRevision, req.admin!.id, dto.version, true);
  }
  @Post(':key/schedule')
  @SetMetadata('roles', ['SUPER_ADMIN'])
  @Header('Cache-Control', 'no-store')
  schedule(@Param('key') key: string, @Body() body: unknown, @Req() req: AdminRequest) {
    const dto = visualPublicationBody(body, true);
    return this.visual.schedule(key, dto.expectedRevision, req.admin!.id, dto.version, dto.scheduledAt!);
  }
  @Post(':key/unpublish')
  @SetMetadata('roles', ['SUPER_ADMIN'])
  @Header('Cache-Control', 'no-store')
  withdraw(@Param('key') key: string, @Body() body: unknown, @Req() req: AdminRequest) {
    return this.visual.withdraw(key, visualRevisionBody(body), req.admin!.id);
  }
  @Post(':key/cancel-schedule')
  @SetMetadata('roles', ['SUPER_ADMIN'])
  @Header('Cache-Control', 'no-store')
  cancel(@Param('key') key: string, @Body() body: unknown, @Req() req: AdminRequest) {
    return this.visual.withdraw(key, visualRevisionBody(body), req.admin!.id, true);
  }
  @Get(':key')
  @Header('Cache-Control', 'no-store')
  load(@Param('key') key: string) {
    return this.visual.load(key);
  }
  @Put(':key/draft')
  @Header('Cache-Control', 'no-store')
  save(
    @Param('key') key: string,
    @Body() body: unknown,
    @Req() req: AdminRequest,
  ) {
    const dto = visualDraftBody(body, true);
    return this.visual.save(
      key,
      dto.content,
      dto.expectedRevision,
      req.admin!.id,
      dto.operation,
    );
  }
  @Get(':key/versions')
  @Header('Cache-Control', 'no-store')
  history(
    @Param('key') key: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.visual.history(
      key,
      visualQueryInteger(page, 1, 1000000),
      visualQueryInteger(limit, 25, 100),
    );
  }
  @Get(':key/versions/:version')
  @Header('Cache-Control', 'no-store')
  version(@Param('key') key: string, @Param('version') version: string) {
    return this.visual.version(key, visualQueryInteger(version, 1, 2147483646));
  }
  @Post(':key/restore')
  @Header('Cache-Control', 'no-store')
  restore(
    @Param('key') key: string,
    @Body() body: unknown,
    @Req() req: AdminRequest,
  ) {
    const dto = visualRestoreBody(body);
    return this.visual.restore(
      key,
      dto.sourceVersion,
      dto.expectedRevision,
      req.admin!.id,
    );
  }
}
