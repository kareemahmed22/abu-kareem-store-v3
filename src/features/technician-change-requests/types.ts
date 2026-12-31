/** What a technician proposes to do with their photo. */
export type PhotoChange = "none" | "replace" | "remove";

/**
 * The technician's own pending proposal, as their page shows it. A field is
 * only proposed when its `*Changed` flag (or `photoChange`) says so; the
 * published record keeps showing until the owner approves.
 */
export type OwnPendingChange = {
  id: string;
  descriptionChanged: boolean;
  newDescription: string | null;
  phoneChanged: boolean;
  newPhone: string | null;
  photoChange: PhotoChange;
  newPhotoPath: string | null;
  /** Signed preview of the proposed photo; filled by the query when there is one. */
  newPhotoUrl: string | null;
  createdAt: string;
  updatedAt: string;
};

/** One pending proposal in the owner's notification bell, current vs proposed. */
export type PendingTechnicianChange = {
  id: string;
  technicianId: string;
  technicianName: string;
  technicianSlug: string;
  isPublished: boolean;
  isActive: boolean;
  currentDescription: string | null;
  descriptionChanged: boolean;
  newDescription: string | null;
  currentPhone: string;
  phoneChanged: boolean;
  newPhone: string | null;
  photoChange: PhotoChange;
  currentPhotoUrl: string | null;
  newPhotoUrl: string | null;
  createdAt: string;
};

/** What the review action tells the bell. */
export type ReviewState = {
  status: "idle" | "success" | "error";
  message?: string;
};

/**
 * The homepage bell's answer. `owner: false` is the ordinary case for every
 * visitor who is not the active owner: no bell is rendered at all.
 */
export type OwnerNotifications = {
  owner: boolean;
  requests: PendingTechnicianChange[];
};
