/**
 * Large request bodies sent straight to the API instead of through `/api/*`.
 *
 * A console on Vercel answers 413 to any request body over 4.5 MB before our
 * proxy runs, while the API behind it takes files of 100 MB. Where the
 * deployment sets `DIRECT_UPLOADS=true`, a body over the threshold goes to the
 * API's public origin with the access token the browser already holds for its
 * WebSockets. Everything smaller keeps the proxy and its HttpOnly cookie.
 */

/** Below Vercel's 4.5 MB with room for multipart framing. */
export const DIRECT_UPLOAD_THRESHOLD_BYTES = 4_000_000;

let apiOrigin: string | undefined;

/** Seeded by `PublicConfigProvider`; undefined keeps every upload on the proxy. */
export function setDirectUploadOrigin(origin: string | undefined): void {
  apiOrigin = origin;
}

function bodyBytes(body: unknown): number {
  if (body instanceof Blob) return body.size;
  if (!(body instanceof FormData)) return 0;
  let total = 0;
  for (const value of body.values()) total += typeof value === "string" ? value.length : value.size;
  return total;
}

export interface UploadTarget {
  url: string;
  headers: Record<string, string>;
}

/** The console's own route prefix, which the API serves with a version after it. */
const CONSOLE_API = "/api";

/** Where a request to `/api/<path>` goes, given what it carries and who is signed in. */
export function uploadTarget(url: string, body: unknown, accessToken: string | null): UploadTarget {
  if (
    apiOrigin === undefined ||
    accessToken === null ||
    !url.startsWith(`${CONSOLE_API}/`) ||
    bodyBytes(body) <= DIRECT_UPLOAD_THRESHOLD_BYTES
  )
    return { url, headers: {} };
  return {
    url: `${apiOrigin}/api/v1${url.slice(CONSOLE_API.length)}`,
    headers: { Authorization: `Bearer ${accessToken}` },
  };
}
