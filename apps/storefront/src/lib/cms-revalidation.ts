import { createHmac, timingSafeEqual } from 'node:crypto';

const kinds = new Set(['PAGE', 'THEME', 'SITE_SETTINGS', 'NAVIGATION', 'BUILDER_TEMPLATE', 'DESIGN_SYSTEM', 'BUILDER_LIBRARY', 'SITE_RELEASE']);
const actions = new Set(['PUBLISHED', 'ROLLED_BACK', 'UNPUBLISHED', 'ARCHIVED']);
export function validateRevalidation(body: string, timestamp: string | null, signature: string | null, secret: string, now = Date.now()) {
  if (secret.length < 32 || !timestamp || !/^\d{13}$/.test(timestamp) || Math.abs(now - Number(timestamp)) > 60000 || !signature || !/^[a-f0-9]{64}$/.test(signature)) throw Error('Unauthorized');
  const expected = createHmac('sha256', secret).update(timestamp + '.' + body).digest();
  if (!timingSafeEqual(Buffer.from(signature, 'hex'), expected)) throw Error('Unauthorized');
  const value = JSON.parse(body);
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).sort().join(',') !== 'action,key,kind,sequence' || !/^[1-9]\d{0,18}$/.test(value.sequence) || !kinds.has(value.kind) || !actions.has(value.action) || typeof value.key !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(value.key)) throw Error('Invalid event');
  return value as { sequence: string; kind: string; key: string; action: string };
}
