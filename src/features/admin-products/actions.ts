"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requirePermission } from "@/features/auth/session";
import { createClient } from "@/lib/supabase/server";

import {
  createProductRecord,
  deleteProductRecord,
  abandonImageUploadRecord,
  finalizeImageUploadRecord,
  manageProductImageRecord,
  requestImageUploadRecord,
  type UploadTicket,
  updateProductRecord,
} from "./service";
import type { FormState, ImageState } from "./types";

// Every export below is reachable by anyone who can send a POST, so each one starts
// with the same server-side check as the admin pages: an active admin, role read
// from the database. Hiding buttons is not security. RLS and the Storage policies
// then check the same thing a third time, in the database.
async function adminClient() {
  await requirePermission("catalog:manage", "/admin");
  return createClient();
}

function refresh(productId?: string) {
  revalidatePath("/admin/products");
  if (productId) revalidatePath(`/admin/products/${productId}`);
  // The storefront reads the catalog on every request; this also drops the client-side cache.
  revalidatePath("/", "layout");
}

export async function createProduct(_previous: FormState, formData: FormData): Promise<FormState> {
  const db = await adminClient();
  const result = await createProductRecord(db, formData);
  if (!result.ok) return result.state;
  refresh(result.id);
  // Outside any `try`: `redirect` works by throwing.
  redirect(`/admin/products/${result.id}?created=1`);
}

export async function updateProduct(
  productId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const db = await adminClient();
  const state = await updateProductRecord(db, productId, formData);
  if (state.status === "success") refresh(productId);
  return state;
}

export async function deleteProduct(
  productId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const db = await adminClient();
  const state = await deleteProductRecord(db, productId, formData.get("confirm") === "yes");
  if (state.status !== "success") return state;
  refresh();
  redirect("/admin/products?deleted=1");
}

/** Edits to existing pictures: description, main picture, order, delete. */
export async function updateProductImages(
  productId: string,
  previous: ImageState,
  formData: FormData,
): Promise<ImageState> {
  const db = await adminClient();
  const state = await manageProductImageRecord(db, productId, formData, previous.count);
  if (state.status === "success") refresh(productId);
  return state;
}

// Adding a picture is three steps so the picture itself never travels through these
// actions (Netlify caps a request near 6 MB, below what a 5 MiB file needs once encoded):
//   1. `requestImageUpload`  -> a one-file permission, after the admin check;
//   2. the browser sends the bytes straight to Supabase Storage with it;
//   3. `finalizeImageUpload` -> the server checks the stored file and saves its record,
//      or `abandonImageUpload` if the browser gave up.
// Each step checks the active admin again. The arguments come from the browser, so the
// service treats them as untrusted input.

export async function requestImageUpload(productId: string, input: { mime: string; size: number }): Promise<UploadTicket> {
  const db = await adminClient();
  return requestImageUploadRecord(db, productId, input);
}

export async function finalizeImageUpload(
  productId: string,
  input: { path: string; alt: string },
  count = 0,
): Promise<ImageState> {
  const db = await adminClient();
  const state = await finalizeImageUploadRecord(db, productId, input, count);
  if (state.status === "success") refresh(productId);
  return state;
}

export async function abandonImageUpload(productId: string, input: { path: string }): Promise<ImageState> {
  const db = await adminClient();
  return abandonImageUploadRecord(db, productId, input);
}
