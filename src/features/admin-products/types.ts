import type { ProductFieldErrors, ProductFormValues } from "./schema";

/** What a product form action tells the form. `values` echoes the input back after an error. */
export type FormState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: ProductFieldErrors;
  values?: ProductFormValues;
};

export const initialFormState: FormState = { status: "idle" };

/** What the picture actions tell the picture manager. `count` changes after each success. */
export type ImageState = {
  status: "idle" | "success" | "error";
  message?: string;
  count: number;
  /** True when a failed upload may have left its file in Storage: the browser retries cleanup. */
  leftover?: boolean;
};

export const initialImageState: ImageState = { status: "idle", count: 0 };

export type AdminImage = {
  id: string;
  alt: string;
  order: number;
  /** Short-lived signed URL, or `null` when the file could not be signed. */
  url: string | null;
};
