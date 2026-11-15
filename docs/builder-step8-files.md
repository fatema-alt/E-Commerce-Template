# Remaining Step 8 — source inventory

This inventory identifies the remaining-Step-8 integration files. Some files
already existed in Steps 2A–8C.2 and were extended; it is not an inventory of all
uncommitted changes. In particular, the user's seed script, .vscode settings and
unrelated edits were preserved. Ignored build/log/test-worker output is excluded.

## Shared contracts and rendering

```text
packages/visual-document/index.ts
packages/visual-document/registry.ts
packages/visual-document/validation.ts
packages/visual-document/design.ts
packages/visual-document/site.ts
packages/visual-document/package.json
packages/visual-document/tsconfig.json
packages/visual-document/tests/contract.test.mjs
packages/visual-document/tests/site.test.mjs
packages/visual-document/runtime/index.js
packages/visual-document/runtime/index.d.ts
packages/visual-document/runtime/registry.js
packages/visual-document/runtime/registry.d.ts
packages/visual-document/runtime/validation.js
packages/visual-document/runtime/validation.d.ts
packages/visual-document/runtime/design.js
packages/visual-document/runtime/design.d.ts
packages/visual-document/runtime/site.js
packages/visual-document/runtime/site.d.ts
packages/visual-renderer/package.json
packages/visual-renderer/tsconfig.json
packages/visual-renderer/src/config.tsx
packages/visual-renderer/src/elements.tsx
packages/visual-renderer/src/foundation.ts
packages/visual-renderer/src/design-tokens.ts
packages/visual-renderer/src/design-rendering.tsx
packages/visual-renderer/src/interactive.tsx
packages/visual-renderer/src/renderer.tsx
```

## API, migrations and generated client

```text
apps/api/nest-cli.json
apps/api/package.json
apps/api/prisma/schema.prisma
apps/api/prisma/migrations/20261114160000_visual_site_release/migration.sql
apps/api/prisma/migrations/20261114180000_cms_operational_workers/migration.sql
apps/api/scripts/cleanup-media.ts
apps/api/scripts/verify-api-artifact.mjs
apps/api/scripts/verify-visual-cms-e2e.mjs
apps/api/src/catalog/storefront.controller.ts
apps/api/src/catalog/storefront.controller.spec.ts
apps/api/src/cms/cms.service.ts
apps/api/src/cms/cms.controller.ts
apps/api/src/cms/cms.module.ts
apps/api/src/cms/cms-validation.ts
apps/api/src/cms/cms-validation.spec.ts
apps/api/src/cms/cms-schema.ts
apps/api/src/cms/publish-due.ts
apps/api/src/cms/cms-media.controller.ts
apps/api/src/cms/cms-asset-capabilities.ts
apps/api/src/cms/cms-media-safety.spec.ts
apps/api/src/cms/cms-media-cleanup.service.ts
apps/api/src/cms/cms-media-cleanup.spec.ts
apps/api/src/cms/cms-commerce-bindings.ts
apps/api/src/cms/cms-commerce-bindings.spec.ts
apps/api/src/cms/cms-cache-worker.service.ts
apps/api/src/cms/cms-cache-worker.spec.ts
apps/api/src/cms/cms-operations.integration.spec.ts
apps/api/src/cms/cms-site-policy.ts
apps/api/src/cms/cms-site.service.ts
apps/api/src/cms/cms-site.controller.ts
apps/api/src/cms/cms-site.integration.spec.ts
apps/api/src/cms/cms-visual.controller.ts
apps/api/src/cms/cms-visual.service.ts
apps/api/src/cms/cms-visual.dto.ts
apps/api/src/cms/cms-visual.spec.ts
apps/api/src/cms/cms-visual.integration.spec.ts
apps/api/src/generated/prisma/browser.ts
apps/api/src/generated/prisma/client.ts
apps/api/src/generated/prisma/enums.ts
apps/api/src/generated/prisma/internal/class.ts
apps/api/src/generated/prisma/internal/prismaNamespace.ts
apps/api/src/generated/prisma/internal/prismaNamespaceBrowser.ts
apps/api/src/generated/prisma/models.ts
apps/api/src/generated/prisma/models/CmsPublicationEvent.ts
apps/api/src/generated/prisma/models/CmsVersion.ts
apps/api/src/generated/prisma/models/CmsVersionDependency.ts
apps/api/src/generated/prisma/models/CmsConsumerCheckpoint.ts
apps/api/src/generated/prisma/models/CmsMediaCleanupJob.ts
```

## Admin

```text
apps/admin/next.config.ts
apps/admin/package.json
apps/admin/src/proxy.ts
apps/admin/src/components/admin/admin-shell.tsx
apps/admin/src/components/admin/sidebar.tsx
apps/admin/src/components/visual-builder/puck-adapter.ts
apps/admin/src/components/visual-builder/editor-document.ts
apps/admin/src/components/visual-builder/config.tsx
apps/admin/src/components/visual-builder/editor.tsx
apps/admin/src/components/visual-builder/editor.css
apps/admin/src/components/visual-builder/visual-api.ts
apps/admin/src/components/visual-builder/persistence.ts
apps/admin/src/components/visual-builder/published-design.ts
apps/admin/src/components/visual-builder/commerce-config.tsx
apps/admin/src/components/visual-builder/commerce-preview.tsx
apps/admin/src/components/visual-builder/commerce-preview-data.ts
apps/admin/src/components/visual-builder/page-manager.tsx
apps/admin/src/components/visual-builder/media-upload.tsx
apps/admin/src/components/visual-builder/media-manager.tsx
apps/admin/src/components/visual-builder/site-api.ts
apps/admin/src/components/visual-builder/site-manager.tsx
apps/admin/src/components/visual-builder/site-manager.css
apps/admin/src/components/builder-lab/editor.tsx
apps/admin/src/components/builder-lab/config.tsx
apps/admin/src/components/builder-lab/elements.tsx
apps/admin/src/components/builder-lab/foundation.ts
apps/admin/src/components/builder-lab/interactive.tsx
apps/admin/src/components/builder-lab/design-tokens.ts
apps/admin/src/components/builder-lab/design-rendering.tsx
apps/admin/src/components/builder-lab/design-workspace.tsx
apps/admin/src/lib/visual-preview.ts
apps/admin/src/lib/visual-commerce-preview.tsx
apps/admin/src/app/cms/visual/pages/page.tsx
apps/admin/src/app/cms/visual/pages/[key]/page.tsx
apps/admin/src/app/cms/visual/media/page.tsx
apps/admin/src/app/cms/visual/site/page.tsx
apps/admin/src/app/api/v1/cms/visual-preview/[key]/[version]/page.tsx
apps/admin/src/app/api/v1/cms/visual-template-preview/[key]/[version]/page.tsx
apps/admin/scripts/verify-builder-lab-browser.mjs
apps/admin/scripts/verify-builder-lab-production.mjs
apps/admin/scripts/verify-visual-document.mjs
apps/admin/scripts/verify-visual-editor.mjs
apps/admin/scripts/verify-visual-editor-browser.mjs
apps/admin/scripts/verify-visual-renderer.mjs
apps/admin/scripts/verify-site-manager-browser.mjs
apps/admin/scripts/verify-visual-media-browser.mjs
apps/admin/scripts/verify-visual-commerce-browser.mjs
```

## Storefront

```text
apps/storefront/next.config.ts
apps/storefront/package.json
apps/storefront/scripts/verify-cms.mjs
apps/storefront/src/proxy.ts
apps/storefront/src/lib/cms.ts
apps/storefront/src/lib/cms-site.ts
apps/storefront/src/lib/cms-revalidation.ts
apps/storefront/src/lib/visual-catalog.ts
apps/storefront/src/lib/visual-media.ts
apps/storefront/src/lib/storefront.ts
apps/storefront/src/components/cms-page-content.tsx
apps/storefront/src/components/site-region.tsx
apps/storefront/src/components/visual-commerce/document.tsx
apps/storefront/src/components/visual-commerce/product-state.tsx
apps/storefront/src/components/product-purchase.tsx
apps/storefront/src/app/layout.tsx
apps/storefront/src/app/default.tsx
apps/storefront/src/app/page.tsx
apps/storefront/src/app/[key]/page.tsx
apps/storefront/src/app/product/[slug]/page.tsx
apps/storefront/src/app/category/[slug]/page.tsx
apps/storefront/src/app/shop/page.tsx
apps/storefront/src/app/search/page.tsx
apps/storefront/src/app/not-found.tsx
apps/storefront/src/app/cms/not-found/page.tsx
apps/storefront/src/app/api/cms-revalidate/route.ts
apps/storefront/src/app/@siteHeader/default.tsx
apps/storefront/src/app/@siteHeader/page.tsx
apps/storefront/src/app/@siteHeader/[key]/page.tsx
apps/storefront/src/app/@siteHeader/[...rest]/page.tsx
apps/storefront/src/app/@siteHeader/product/[slug]/page.tsx
apps/storefront/src/app/@siteHeader/category/[slug]/page.tsx
apps/storefront/src/app/@siteHeader/shop/page.tsx
apps/storefront/src/app/@siteHeader/search/page.tsx
apps/storefront/src/app/@siteHeader/cms/not-found/page.tsx
apps/storefront/src/app/@siteFooter/default.tsx
apps/storefront/src/app/@siteFooter/page.tsx
apps/storefront/src/app/@siteFooter/[key]/page.tsx
apps/storefront/src/app/@siteFooter/[...rest]/page.tsx
apps/storefront/src/app/@siteFooter/product/[slug]/page.tsx
apps/storefront/src/app/@siteFooter/category/[slug]/page.tsx
apps/storefront/src/app/@siteFooter/shop/page.tsx
apps/storefront/src/app/@siteFooter/search/page.tsx
apps/storefront/src/app/@siteFooter/cms/not-found/page.tsx
```

## Workspace and reports

```text
pnpm-lock.yaml
docs/builder-production-integration-plan.md
docs/builder-step8-progress.md
docs/builder-step8-deployment.md
docs/builder-step8-integration.md
docs/builder-step8-files.md
```

Next may also refresh generated Admin `tsconfig.json` output-type paths while
using isolated build directories; those are generated verification paths, not a
new application feature. No unrelated seed/Order/Checkout business source is
part of this integration inventory.

## Autosave and durable preview completion follow-up

Exact additional changed paths for the 2026-11-15 follow-up (generated Prisma
client updates included):

```text
apps/admin/scripts/verify-visual-editor.mjs
apps/admin/src/app/api/v1/cms/preview-session/route.ts
apps/admin/src/app/api/v1/cms/visual-preview/[key]/[version]/page.tsx
apps/admin/src/app/api/v1/cms/visual-template-preview/[key]/[version]/page.tsx
apps/admin/src/components/visual-builder/editor.tsx
apps/admin/src/components/visual-builder/editor-document.ts
apps/admin/src/components/visual-builder/media-manager.tsx
apps/admin/src/components/visual-builder/persistence.ts
apps/admin/src/components/visual-builder/site-api.ts
apps/admin/src/components/visual-builder/site-manager.tsx
apps/admin/src/components/visual-builder/visual-api.ts
apps/admin/src/lib/visual-preview.ts
apps/admin/src/proxy.ts
apps/api/prisma/migrations/20261115120000_cms_save_operations/migration.sql
apps/api/prisma/migrations/20261115130000_cms_preview_sessions/migration.sql
apps/api/prisma/schema.prisma
apps/api/scripts/verify-visual-cms-e2e.mjs
apps/api/src/cms/cms.module.ts
apps/api/src/cms/cms.service.ts
apps/api/src/cms/cms-media.controller.ts
apps/api/src/cms/cms-media-safety.spec.ts
apps/api/src/cms/cms-preview.controller.ts
apps/api/src/cms/cms-site.controller.ts
apps/api/src/cms/cms-visual.controller.ts
apps/api/src/cms/cms-visual.dto.ts
apps/api/src/cms/cms-visual.integration.spec.ts
apps/api/src/cms/cms-visual.service.ts
apps/api/src/generated/prisma/browser.ts
apps/api/src/generated/prisma/client.ts
apps/api/src/generated/prisma/internal/class.ts
apps/api/src/generated/prisma/internal/prismaNamespace.ts
apps/api/src/generated/prisma/internal/prismaNamespaceBrowser.ts
apps/api/src/generated/prisma/models.ts
apps/api/src/generated/prisma/models/CmsMediaAsset.ts
apps/api/src/generated/prisma/models/CmsPreviewSession.ts
apps/api/src/generated/prisma/models/CmsSaveOperation.ts
docs/builder-production-integration-plan.md
docs/builder-step8-deployment.md
docs/builder-step8-files.md
docs/builder-step8-integration.md
```
