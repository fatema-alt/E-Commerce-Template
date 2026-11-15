import { BadRequestException } from '@nestjs/common';
import { exact } from '@commerce/visual-document';
import { validateCmsKey } from './cms-validation.js';

const reserved = new Set([
  'api',
  'admin',
  'cms',
  'account',
  'cart',
  'categories',
  'category',
  'checkout',
  'contact',
  'help',
  'order-success',
  'orders',
  'product',
  'search',
  'shop',
  'track',
  'wishlist',
  'uploads',
  '_next',
  'robots',
  'sitemap',
]);
export function validateVisualPageKey(key: string) {
  validateCmsKey(key);
  if (reserved.has(key))
    throw new BadRequestException('Reserved storefront route key');
}

export function visualInteger(
  value: unknown,
  minimum = 0,
  maximum = 2147483646,
): number {
  if (
    typeof value !== 'number' ||
    !Number.isSafeInteger(value) ||
    value < minimum ||
    value > maximum
  )
    throw new BadRequestException('Invalid bounded integer');
  return value;
}
export function visualQueryInteger(
  value: unknown,
  fallback: number,
  maximum: number,
): number {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value))
    throw new BadRequestException('Invalid pagination/version');
  return visualInteger(Number(value), 1, maximum);
}
export function visualDraftBody(value: unknown) {
  try {
    exact(value, ['content', 'expectedRevision']);
  } catch {
    throw new BadRequestException('Expected content and expectedRevision only');
  }
  return {
    content: value.content,
    expectedRevision: visualInteger(value.expectedRevision),
  };
}
export function visualRestoreBody(value: unknown) {
  try {
    exact(value, ['sourceVersion', 'expectedRevision']);
  } catch {
    throw new BadRequestException(
      'Expected sourceVersion and expectedRevision only',
    );
  }
  return {
    sourceVersion: visualInteger(value.sourceVersion, 1),
    expectedRevision: visualInteger(value.expectedRevision),
  };
}
export function visualPublicationBody(value: unknown, schedule = false) {
  try { exact(value, schedule ? ['expectedRevision', 'version', 'scheduledAt'] : ['expectedRevision', 'version']); }
  catch { throw new BadRequestException('Expected exact version and revision only'); }
  if (schedule && (typeof value.scheduledAt !== 'string' || value.scheduledAt.length > 40 || !Number.isFinite(Date.parse(value.scheduledAt))))
    throw new BadRequestException('Invalid schedule date');
  return { expectedRevision: visualInteger(value.expectedRevision), version: visualInteger(value.version, 1), scheduledAt: value.scheduledAt as string | undefined };
}
export function visualRevisionBody(value: unknown) {
  try { exact(value, ['expectedRevision']); }
  catch { throw new BadRequestException('Expected revision only'); }
  return visualInteger(value.expectedRevision);
}
