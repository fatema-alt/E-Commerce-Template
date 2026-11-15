"use client";

import { useEffect, useState } from 'react';
import type { ComponentConfig, Fields } from '@puckeditor/core';
import { commerceRegistry, type Rule } from '@commerce/visual-document';
import { common, base, style, type Common } from '../builder-lab/foundation';
import { editorTypes } from './puck-adapter';
import { loadBindingSnapshot, type BindingSnapshot } from './commerce-preview-data';
import { CommercePresentation } from './commerce-preview';
import { designElementCss, metadataDesign } from '../builder-lab/design-rendering';

function LiveBindingPreview({ type, values }: { type: string; values: Record<string, unknown> }) {
  const [result, setResult] = useState<BindingSnapshot | null>(null);
  const [error, setError] = useState('');
  const metadata = (values.puck as { metadata?: { liveProductId?: string } } | undefined)?.metadata;
  const identity = JSON.stringify([type, values.source, values.productId, values.categoryId, values.limit, values.menuKey, metadata?.liveProductId]);
  useEffect(() => {
    let active = true;
    const [, source, productId, categoryId, limit, menuKey, currentProduct] = JSON.parse(identity);
    loadBindingSnapshot(type, { source, productId, categoryId, limit, menuKey }, currentProduct)
      .then((value) => { if (active) { setResult(value); setError(''); } })
      .catch((error) => { if (active) { setResult(null); setError(error instanceof Error ? error.message : 'Catalog unavailable'); } });
    return () => { active = false; };
  }, [identity, type]);
  if (error) return <p role="status">{error}</p>;
  if (!result) return <p>Loading published data…</p>;
  return <CommercePresentation type={type} values={values} snapshot={result} />;
}
function field(rule: Rule) {
  if (rule.type === 'enum') return { type: 'select' as const, options: rule.values!.map((value) => ({ label: value, value })) };
  if (rule.type === 'number') return { type: 'number' as const, min: rule.min, max: rule.max };
  return { type: 'text' as const };
}
export function liveCommerceComponents(): Record<string, ComponentConfig<Record<string, unknown>>> {
  return Object.fromEntries(Object.entries(editorTypes).filter(([, type]) => Object.hasOwn(commerceRegistry, type)).map(([name, type]) => {
    const definition = commerceRegistry[type];
    const defaults: Record<string, unknown> = { ...base, designMode: 'inherit' };
    for (const [key, rule] of Object.entries(definition.props)) defaults[key] = rule.optional ? '' : rule.type === 'enum' ? rule.values![0] : rule.type === 'number' ? rule.min : key === 'menuKey' ? 'main' : key === 'label' ? 'Search' : '';
    return [name, {
      label: name.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^Live /, ''),
      fields: { ...common, ...Object.fromEntries(Object.entries(definition.props).map(([key, rule]) => [key, field(rule)])) } as Fields<Record<string, unknown>>,
      defaultProps: defaults,
      render: (values) => <><style>{designElementCss(type === 'commerce.product-title' ? 'Heading' : 'Paragraph', values, metadataDesign((values.puck as { metadata?: Record<string, unknown> } | undefined)?.metadata))}</style><div data-lab-id={String(values.id)} data-lab-visibility={String(values.visibility ?? 'all')} style={style(values as unknown as Common)}><LiveBindingPreview key={`${type}:${values.source}:${values.productId}:${(values.puck as { metadata?: { liveProductId?: string } } | undefined)?.metadata?.liveProductId}`} type={type} values={values} /></div></>,
    }];
  }));
}
