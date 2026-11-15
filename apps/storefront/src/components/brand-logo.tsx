/* eslint-disable @next/next/no-img-element -- Validated CMS and local brand assets. */
export function BrandLogo({ src, name = "DS Mart" }: { src?: string | null; name?: string }) {
  if (src) return <img className="cms-brand-logo" src={src} alt={name} />;
  if (name !== "DS Mart") return <span>{name}</span>;
  return <span className="ds-logo"><img src="/brand/ds-mart.png" alt={name} width={1254} height={1254} /></span>;
}
