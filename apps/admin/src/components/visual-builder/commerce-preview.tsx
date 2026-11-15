/* eslint-disable @next/next/no-img-element -- Read-only published catalog images. */
import { toProductHtml } from '@commerce/product-content';
import type { BindingSnapshot } from './commerce-preview-data';

/** Honest read-only preview: real public data; no cart/account mutations. */
export function CommercePresentation({ type, values, snapshot }: { type: string; values: Record<string, unknown>; snapshot: BindingSnapshot }) {
  const item = snapshot.product;
  const list = snapshot.items && <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Number(values.columns) || 1},minmax(0,1fr))`, gap: 16 }}>{snapshot.items.map((entry) => <article key={entry.id}>{entry.name}</article>)}</div>;
  if (type === 'commerce.product-title' && item) { const Tag = values.level as 'h1' | 'h2' | 'h3'; return <Tag>{item.name}</Tag>; }
  if (type === 'commerce.product-price' && item) return <p>{item.price} BDT</p>;
  if (type === 'commerce.product-compare-at' && item) return item.compare && Number(item.compare) > Number(item.price) ? <del>{item.compare} BDT</del> : null;
  if (type === 'commerce.product-stock' && item) return <p>{item.stock > 0 ? `${item.stock} available` : 'Out of stock'}</p>;
  if (type === 'commerce.product-image' && item) return item.image ? <img src={item.image} alt={item.name} style={{ maxWidth: '100%', height: 'auto' }} /> : <p>No product image.</p>;
  if (type === 'commerce.product-description' && item) return <div dangerouslySetInnerHTML={{ __html: toProductHtml(item.description) }} />;
  if (type === 'commerce.product-rating') return <p>{snapshot.rating?.total ? `${snapshot.rating.average} / 5 (${snapshot.rating.total})` : 'No reviews yet'}</p>;
  if (type === 'commerce.product-variants' && item) return <fieldset disabled><legend>Variants · read-only preview</legend>{item.variants.map((variant) => <button key={variant.id}>{variant.name} · {variant.price} BDT</button>)}</fieldset>;
  if (type === 'commerce.product-add-to-cart' && item) return <div><button disabled>Add to cart · {item.price} BDT</button><small>Purchase controls are interactive on the Storefront.</small></div>;
  if (['commerce.product-related', 'commerce.product-grid', 'commerce.category-grid'].includes(type)) return list ?? <p>No matching items.</p>;
  if (type === 'site.logo') return <span style={{ display: 'inline-block', maxWidth: Number(values.width) }}>{snapshot.logo ? <img src={snapshot.logo} alt={snapshot.name} style={{ maxWidth: '100%' }} /> : snapshot.name}</span>;
  if (type === 'site.navigation') return <nav aria-label="Published navigation preview" style={{ display: 'flex', flexDirection: values.direction === 'vertical' ? 'column' : 'row', gap: 16 }}>{snapshot.links?.map((entry) => <span key={entry.id}>{entry.label}</span>)}</nav>;
  if (type === 'site.account' || type === 'site.cart') return <span>{String(values.label)} · Storefront link</span>;
  if (type === 'commerce.search' || type === 'site.search') return <fieldset disabled><legend>{String(values.label)}</legend><input placeholder={String(values.placeholder)} /><button>Search</button><small>Read-only editor preview.</small></fieldset>;
  if (type === 'commerce.catalog-controls') return <fieldset disabled><legend>Read-only catalog controls</legend>{values.sorting === 'yes' && <label>Sort<select><option>Latest</option><option>Price: low to high</option></select></label>}{values.filtering === 'yes' && <><label>Minimum price<input type="number" /></label><label>Maximum price<input type="number" /></label></>}</fieldset>;
  throw Error('Unsupported commerce preview component');
}
