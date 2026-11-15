# Step 8 deployment and rollback requirements

This is an operator checklist, not evidence of a production deployment. No
production database, session, media object or publication was changed by this work.
The current implementation/verification status is in `builder-step8-integration.md`.

## Deployment order

1. Verify deployed PostgreSQL migrations, immutable triggers, publication pointers,
   active schedules and available media. Take a backup and perform a restore drill.
2. Review the four additive migrations:
   `20261114160000_visual_site_release` and
   `20261114180000_cms_operational_workers`. They add kinds/dependencies and
   operational tables without converting any existing PAGE or rewriting history.
   `20261115120000_cms_save_operations` adds immutable retry receipts and nullable
   media caption/original-filename metadata; `20261115130000_cms_preview_sessions`
   adds expiring actor/session-bound preview grants. Deploy regenerated Prisma
   clients after these migrations, before enabling the new flags.
3. Build the canonical contract runtime and generate Prisma clients. Deploy dual
   readers and API format guards before enabling any visual publication. Apply
   migrations through the approved deployment process, not an application request.
4. Deploy Admin and Storefront with the same supported contract/registry versions.
   Keep the old Homepage Builder and legacy renderer deployed. Verify the actual
   HTTPS session hostname/cookie path and Admin-to-API CORS/origin configuration.
5. Pilot a new custom-page key. Save and inspect it before a SUPER_ADMIN explicitly
   publishes the exact version. Compare SEO, HTTP status, media, responsive layout,
   error handling and accessibility. Do not bulk-convert legacy pages.
6. Pilot a pinned site release separately. Verify header/body/footer selection,
   dependency CAS, schedule actor revocation, retained media and live rollback.
   Commerce routes retain their existing native transaction services.

## Configuration

- API `CMS_VISUAL_AUTOSAVE_ENABLED=true` enables retry-safe manual/automatic PAGE
  and template saves. The editor debounces valid edits for two seconds, has one
  in-flight write, skips unchanged content and pauses offline/conflicted. A lost
  acknowledgement offers an explicit retry of the exact same operation UUID,
  body and revision. It never silently rebases a stale write. Initial creation
  remains an explicit manual save; reload to acquire enabled capabilities.
- Set `CMS_VISUAL_PREVIEW_SESSIONS_ENABLED=true` on both API and Admin after the
  preview migration. Preview creation checks the saved revision and exact version,
  pins the published design, expires within five minutes, and rechecks the actual
  Admin session on every read. The Admin same-origin route exchanges the grant
  for a scoped HttpOnly/SameSite=Strict/Secure cookie; URLs contain only a grant ID.
  Enable coherently: with the Admin flag enabled, unsigned old preview URLs are
  deliberately rejected. Use HTTPS and verify proxy origin/cookie behavior.
  Grant creation is limited to 20 per actor per minute; bounded expired-grant
  cleanup runs on subsequent creations. Preserve immutable save receipts as part
  of history/backups; do not prune them independently or retry old operations
  after deleting receipts.

- API `CMS_VISUAL_PAGES_ENABLED=true`: explicit-version visual PAGE publication
  and scheduling. Absent/false retains the previous publication block.
- Storefront `CMS_VISUAL_PAGES_ENABLED=true` (or its site flag) enables the public
  preflight that establishes actual 404 status before the streaming layout.
  Configure `STOREFRONT_INTERNAL_ORIGIN` to the trusted server origin used to render
  `/cms/not-found`; it accepts HTTPS or loopback HTTP. If omitted, it uses loopback
  and `PORT` (default 3000). This origin must never come from a request Host header.
  The internal presentation fetch forwards no cookies or authorization. A failed
  presentation read returns a controlled 503, rather than a false 200/404.
- API and Storefront `CMS_VISUAL_SITE_ENABLED=true`: persistent template/design
  management and published release resolution. Enable coherently after migration.
- API and Storefront `CMS_VISUAL_COMMERCE_ENABLED=true`: registry 2 live bindings.
  Enable only after the final commerce browser/end-to-end gates pass. The public
  Storefront requires real catalog visibility and inventory/pricing DTOs.
- Admin `NEXT_PUBLIC_API_URL` and Storefront API URL settings must point to the
  intended API. Use HTTPS media delivery in production. Development HTTP CMS
  delivery is restricted to the configured API origin, CMS upload paths and
  persistent asset identities. No Lab process-memory media is imported.
- Set Storefront `NEXT_PUBLIC_STOREFRONT_API_URL` at build time for native browser
  cart/catalog/media helpers. It must be the public API URL, never a private
  service address or credential. Server rendering uses `STOREFRONT_API_BASE_URL`
  separately. The local verification artifact was built for loopback API delivery;
  rebuild it with the deployment's HTTPS public URL before release.
- Existing `ADMIN_ORIGINS`, secure HttpOnly session cookies and same-origin
  `/api/v1/cms/visual-*-preview/` topology remain required. Native previews recheck
  the authoritative API session and exact immutable version; they are private,
  no-store and noindex. There is no public query-token draft reader.
- Existing `MEDIA_STORAGE=s3`, bucket/public URL/credentials, or production
  `MEDIA_ROOT` on a durable local volume remain required. Test S3 compensation,
  immutable delivery and cleanup with deployment credentials before rollout.
- `CMS_MEDIA_CLEANUP_ENABLED=true` enables the bounded durable image cleanup worker.
  Inspect pending `cms_media_cleanup_jobs`, attempts and next-attempt times. A
  referenced retained asset must never be physically removed.
- `CMS_CACHE_WORKER_ENABLED=true`, an HTTPS `CMS_REVALIDATION_URL` pointing to the
  Storefront `/api/cms-revalidate` route, and a random `CMS_REVALIDATION_SECRET` of
  at least 32 characters enable signed event delivery. Configure the same secret
  only on the API worker and Storefront server. Never expose it as NEXT_PUBLIC.
  Checkpoint advances only after invalidation succeeds; retries are idempotent.
- CMS public reads remain no-store. The worker does not establish a price/stock
  cache, purge an unrelated CDN automatically or refresh an already-open tab.
  Verify reverse-proxy/CDN behavior and purge policy independently.

## Media and operational boundaries

Persistent uploads currently accept the existing decoded/re-encoded JPG/PNG/WebP
image pipeline. Production video upload must remain unavailable until a reviewed,
resource-limited decoder/probe/transcode worker is provisioned and verified.
`ffmpeg`/`ffprobe` were not available in this environment. Lab MP4 structural checks
are not a production decoder guarantee. No executable was downloaded or installed.

Run the existing orphan inspection script in dry-run mode first. `--apply` queues
CMS orphan cleanup after its 24-hour grace period; product/category semantics are
unchanged. Run cleanup jobs and monitor retries. Failed metadata commits that
cannot reach PostgreSQL are recovered by the grace-period sweep rather than a
claim of an object-storage/database transaction.

## Rollback

Retain last-good PAGE, SITE_SETTINGS and release version IDs. For a visual page,
publish an explicitly selected retained version using current revision CAS. A
restore-to-draft is not a live rollback. Release rollback atomically restores its
pinned dependencies through the release coordinator, without editing snapshots.

For homepage migration, use a distinct visual page key initially and retain the
original legacy homepage/settings publication. Reverting the reviewed settings
version restores homepage selection without losing either page history.

Do not disable a renderer or deploy an older binary while its unsupported format
is still published. Republish compatible content first. Do not drop added enum
values/tables, remove version/dependency references, delete retained media or
rewrite immutable snapshots as a rollback shortcut.

## Required release evidence

Fresh Admin/Storefront production builds, current browser suites, API RBAC/CSRF
and draft-leak tests, isolated PostgreSQL constraints/races, real Admin-to-API-to-
Storefront journeys, actual 404/withdrawal status, S3/durable-volume checks,
schedule/revocation monitoring and a deployment rollback drill are required.
Fixture browsers and local disposable databases do not establish production
readiness. Preserve and report unrelated existing failures separately.
