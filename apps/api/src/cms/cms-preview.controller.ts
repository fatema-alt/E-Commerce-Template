import { BadRequestException, Body, Controller, Get, Header, Headers, HttpException, Inject, NotFoundException, Param, Post, Req, SetMetadata } from '@nestjs/common';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { exact, UUID, validateVisualDocument } from '@commerce/visual-document';
import { validateSiteDesign, validateSiteRelease, validateTemplate } from '@commerce/visual-document/site';
import { PrismaService } from '../prisma/prisma.service.js';
import { getCookie, type AdminRequest } from '../auth/auth.guard.js';
import { validateCmsKey } from './cms-validation.js';
import { validateVisualPageKey, visualInteger } from './cms-visual.dto.js';
const digest = (token: string) => createHash('sha256').update(token).digest('hex');
@Controller('admin/cms/visual/preview-sessions')
@SetMetadata('roles', ['ADMIN', 'SUPER_ADMIN'])
export class CmsPreviewController {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}
  private enabled() { if (process.env.CMS_VISUAL_PREVIEW_SESSIONS_ENABLED !== 'true') throw new NotFoundException('Preview sessions are disabled'); }
  private async session(req: AdminRequest) {
    const token = getCookie(req, 'commerce_admin_session');
    const session = token && await this.db.adminSession.findUnique({ where: { tokenHash: digest(token) }, include: { user: true } });
    if (!session || session.userId !== req.admin?.id || session.revokedAt || session.expiresAt <= new Date() || !session.user.isActive || !['ADMIN', 'SUPER_ADMIN'].includes(session.user.role)) throw new NotFoundException('Preview unavailable');
    return session;
  }
  @Post() @Header('Cache-Control', 'private, no-store')
  async create(@Body() body: unknown, @Req() req: AdminRequest) {
    this.enabled();
    try { exact(body, ['kind', 'key', 'version', 'expectedRevision', 'productId'], ['kind', 'key', 'version', 'expectedRevision']); }
    catch { throw new BadRequestException('Invalid preview request'); }
    if (!['PAGE', 'BUILDER_TEMPLATE'].includes(String(body.kind)) || typeof body.key !== 'string' || (body.productId !== undefined && (typeof body.productId !== 'string' || !UUID.test(body.productId)))) throw new BadRequestException('Invalid preview scope');
    if (body.kind === 'PAGE') validateVisualPageKey(body.key); else validateCmsKey(body.key);
    const version = visualInteger(body.version, 1), revision = visualInteger(body.expectedRevision);
    const session = await this.session(req), token = randomBytes(32).toString('hex');
    return this.db.$transaction(async (tx) => {
      const expired = await tx.cmsPreviewSession.findMany({ where: { expiresAt: { lte: new Date() }, createdAt: { lte: new Date(Date.now() - 60000) } }, select: { id: true }, take: 100, orderBy: { expiresAt: 'asc' } });
      if (expired.length) await tx.cmsPreviewSession.deleteMany({ where: { id: { in: expired.map((item) => item.id) } } });
      if (await tx.cmsPreviewSession.count({ where: { actorId: session.userId, createdAt: { gt: new Date(Date.now() - 60000) } } }) >= 20) throw new HttpException('Preview creation rate exceeded', 429);
      const doc = await tx.cmsDocument.findUnique({ where: { kind_key: { kind: body.kind as 'PAGE' | 'BUILDER_TEMPLATE', key: body.key as string } } });
      if (!doc || doc.revision !== revision) throw new BadRequestException('Save/reload the document before preview');
      const snapshot = await tx.cmsVersion.findUnique({ where: { documentId_version: { documentId: doc.id, version } } });
      if (!snapshot) throw new NotFoundException('Preview version unavailable');
      if (doc.kind === 'PAGE') validateVisualDocument(snapshot.content); else validateTemplate(snapshot.content);
      const release = await tx.cmsDocument.findUnique({ where: { kind_key: { kind: 'SITE_RELEASE', key: 'default' } }, include: { publication: true } });
      const designVersionId = release?.state === 'PUBLISHED' && release.publication ? validateSiteRelease(release.publication.content).designVersionId : null;
      const grant = await tx.cmsPreviewSession.create({ data: { tokenHash: digest(token), actorId: session.userId, sessionId: session.id, kind: doc.kind, key: doc.key, versionId: snapshot.id, designVersionId, productId: body.productId as string | undefined, expiresAt: new Date(Math.min(session.expiresAt.getTime(), Date.now() + 300000)) } });
      return { id: grant.id, token, expiresAt: grant.expiresAt.toISOString(), kind: doc.kind, key: doc.key, version };
    }, { isolationLevel: 'Serializable' });
  }
  @Get(':id') @Header('Cache-Control', 'private, no-store')
  async read(@Param('id') id: string, @Headers('x-cms-preview-token') token: string | undefined, @Req() req: AdminRequest) {
    this.enabled();
    if (!UUID.test(id) || !token || !/^[a-f0-9]{64}$/.test(token)) throw new NotFoundException('Preview unavailable');
    const session = await this.session(req);
    const grant = await this.db.cmsPreviewSession.findUnique({ where: { id } });
    if (!grant || grant.sessionId !== session.id || grant.actorId !== session.userId || grant.expiresAt <= new Date() || !timingSafeEqual(Buffer.from(grant.tokenHash, 'hex'), Buffer.from(digest(token), 'hex'))) throw new NotFoundException('Preview unavailable');
    const snapshot = await this.db.cmsVersion.findUniqueOrThrow({ where: { id: grant.versionId } });
    const design = grant.designVersionId ? await this.db.cmsVersion.findUniqueOrThrow({ where: { id: grant.designVersionId } }) : null;
    return { kind: grant.kind, key: grant.key, version: snapshot.version, productId: grant.productId, design: design ? validateSiteDesign(design.content).tokens : null };
  }
}
