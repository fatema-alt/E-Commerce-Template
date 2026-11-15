import { randomUUID } from "node:crypto";

type Preview = { document: string; owner: string; expires: number };
const globalLab = globalThis as typeof globalThis & {
  dsMartLabPreviews?: Map<string, Preview>;
};
const previews = (globalLab.dsMartLabPreviews ??= new Map<string, Preview>());

export async function labSession(
  cookie: string | null,
): Promise<{ id: string } | null> {
  const session = (cookie || "")
    .split(";")
    .map((v) => v.trim())
    .find((v) => v.startsWith("commerce_admin_session="));
  if (!session) return null;
  const api = (
    process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1"
  ).replace(/\/$/, "");
  const response = await fetch(`${api}/auth/me`, {
    headers: { Cookie: session },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return null;
  const { user } = await response.json();
  return user &&
    typeof user.id === "string" &&
    ["ADMIN", "SUPER_ADMIN"].includes(user.role)
    ? { id: user.id }
    : null;
}
export function createLabPreview(document: string, owner: string) {
  if (process.env.NODE_ENV !== "development") throw new Error("Lab disabled");
  for (const [key, value] of previews)
    if (value.expires < Date.now()) previews.delete(key);
  while (previews.size >= 20) previews.delete(previews.keys().next().value!);
  const token = randomUUID();
  previews.set(token, { document, owner, expires: Date.now() + 5 * 60000 });
  return `/api/v1/builder-lab/preview/${token}`;
}
export function readLabPreview(token: string, owner: string) {
  const value = previews.get(token);
  return process.env.NODE_ENV === "development" &&
    value?.owner === owner &&
    value.expires > Date.now()
    ? value.document
    : null;
}
