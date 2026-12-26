import "server-only";

import type { createClient } from "@/lib/supabase/server";

import { PRODUCT_IMAGES_BUCKET, SIGNED_URL_SECONDS } from "./image-rules";

type Db = Awaited<ReturnType<typeof createClient>>;

/**
 * Short-lived URLs for private images, signed with the caller's own rights: Storage
 * only signs a path the caller may read (visitors: published products' images).
 * A path that cannot be signed is simply left out, so a broken or missing file
 * never takes a page down.
 */
export async function signImagePaths(
  supabase: Db,
  paths: readonly string[],
  bucket: string = PRODUCT_IMAGES_BUCKET,
) {
  const urls = new Map<string, string>();
  const unique = [...new Set(paths)];
  if (unique.length === 0) return urls;

  const { data, error } = await supabase.storage.from(bucket).createSignedUrls(unique, SIGNED_URL_SECONDS);
  if (error || !data) {
    console.error(`[${bucket}] Could not sign image URLs`, { message: error?.message });
    return urls;
  }
  for (const item of data) {
    if (!item.error && item.path && item.signedUrl) urls.set(item.path, item.signedUrl);
  }
  return urls;
}
