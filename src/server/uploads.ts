import { get } from "./db";

let _bucket: R2Bucket;

export function initUploads(bucket: R2Bucket) {
  _bucket = bucket;
}

export async function putUpload(
  filename: string,
  data: ArrayBuffer | Uint8Array,
  contentType: string,
): Promise<string> {
  await _bucket.put(filename, data, { httpMetadata: { contentType } });
  return `/api/uploads/${filename}`;
}

export async function getUpload(
  filename: string,
): Promise<{ data: ArrayBuffer; contentType: string } | null> {
  const safe = filename.replace(/[^a-zA-Z0-9._-]/g, "");
  const obj = await _bucket.get(safe);
  if (!obj) return null;
  return {
    data: await obj.arrayBuffer(),
    contentType: obj.httpMetadata?.contentType || "application/octet-stream",
  };
}

export async function deleteUpload(filename: string): Promise<void> {
  const safe = filename.replace(/[^a-zA-Z0-9._-]/g, "");
  await _bucket.delete(safe);
}

/**
 * Delete a photo a place or a trip no longer shows. Only one of ours, and only
 * once nothing else shows it: a trip's cover can be the photo of its best place.
 */
export async function dropUpload(url: string | null | undefined): Promise<void> {
  // Only the exact address an upload is served at: any other spelling of it would miss the check below.
  const file = url?.match(/^\/api\/uploads\/([a-zA-Z0-9._-]+)$/)?.[1];
  if (!file) return;
  try {
    const used = await get("SELECT 1 FROM pois WHERE image_url = ? UNION ALL SELECT 1 FROM trips WHERE cover_url = ? LIMIT 1", [url, url]);
    if (!used) await deleteUpload(file);
  } catch { /* best-effort: a file left behind is better than a failed save */ }
}
