/** Rules for a technician's photo. Pure, so the server and the tests share them. */

import { buildImagePath, isNewImagePath } from "@/features/products/image-rules";

/** Private bucket, separate from product images. Keep in step with the migration. */
export const TECHNICIAN_PHOTOS_BUCKET = "technician-photos";

/** `<technician id>/<new uuid>.<ext>`: always inside the technician's own folder. */
export const buildTechnicianPhotoPath = buildImagePath;

/** Exactly what an upload ticket creates for this technician. */
export const isTechnicianPhotoPath = isNewImagePath;
