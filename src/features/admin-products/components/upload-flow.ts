import type { ImageState } from "../types";
import type { UploadTicket } from "../service";
import { imageMessages } from "@/features/products/image-rules";

export type UploadSteps = {
  request: () => Promise<UploadTicket>;
  /** Sends the bytes straight to Storage. Throws on failure or cancel. */
  send: (ticket: { path: string; token: string }) => Promise<void>;
  finalize: (path: string) => Promise<ImageState>;
  abandon: (path: string) => Promise<ImageState | unknown>;
  cancelled: () => boolean;
};

export type UploadOutcome = { ok: boolean; message: string; saved: boolean };

const stillThere = (result: unknown) => (result as ImageState | undefined)?.status === "error";

/**
 * The browser side of an upload, with one rule about the file: the path is kept until the
 * result of `finalize` is known.
 *  - finalize answered success or a plain error: the server decided and, on error, already
 *    removed the file. The browser does nothing more (no double cleanup).
 *  - finalize answered `leftover`: the server could not remove it. Ask once more, and if
 *    that fails too, say so.
 *  - finalize never answered (it threw), or the transfer failed or was cancelled: the
 *    result is unknown, so ask the server to clean up. That is safe: the server keeps any
 *    file that has a record.
 */
export async function runUpload(steps: UploadSteps): Promise<UploadOutcome> {
  let path: string | null = null;
  try {
    const ticket = await steps.request();
    if (!ticket.ok) return { ok: false, message: ticket.message, saved: false };
    path = ticket.path;
    await steps.send({ path: ticket.path, token: ticket.token });

    const result = await steps.finalize(ticket.path);
    if (result.status === "success") {
      path = null;
      return { ok: true, message: result.message ?? "", saved: true };
    }
    if (!result.leftover) {
      path = null; // answered: the server owns the outcome.
      return { ok: false, message: result.message ?? "", saved: false };
    }
    // The server tried and could not remove the file: one more attempt, then be explicit.
    const retried = await steps.abandon(ticket.path).catch(() => undefined);
    path = null;
    const message = result.message ?? "";
    const cleaned = retried !== undefined && !stillThere(retried);
    return { ok: false, message: cleaned ? message : `${message} ${imageMessages.leftover}`, saved: false };
  } catch {
    const message = steps.cancelled() ? imageMessages.uploadCancelled : imageMessages.uploadNetwork;
    if (!path) return { ok: false, message, saved: false };
    const cleaned = await steps.abandon(path).catch(() => undefined);
    const leftover = !cleaned || stillThere(cleaned);
    return { ok: false, message: leftover ? `${message} ${imageMessages.leftover}` : message, saved: false };
  }
}

