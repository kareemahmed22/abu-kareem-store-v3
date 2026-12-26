import { describe, expect, it, vi } from "vitest";

import { runUpload, type UploadSteps } from "@/features/admin-products/components/upload-flow";
import { imageMessages } from "@/features/products/image-rules";

import type { ImageState } from "@/features/admin-products/types";

const PATH = "p/i.png";
const ok = { ok: true as const, path: PATH, token: "t" };

function steps(over: Partial<UploadSteps> = {}) {
  const log: string[] = [];
  const base: UploadSteps = {
    cancelled: () => false,
    request: async () => (log.push("request"), ok),
    send: async () => void log.push("send"),
    finalize: async () => (log.push("finalize"), { status: "success", message: "saved", count: 1 } as ImageState),
    abandon: async () => (log.push("abandon"), { status: "success", count: 0 } as ImageState),
  };
  return { log, steps: { ...base, ...over } };
}
const err = (extra: Partial<ImageState> = {}): ImageState => ({ status: "error", message: "refused", count: 0, ...extra });

describe("upload flow (the browser side)", () => {
  it("success: no cleanup call", async () => {
    const { log, steps: s } = steps();
    expect(await runUpload(s)).toMatchObject({ ok: true, saved: true, message: "saved" });
    expect(log).toEqual(["request", "send", "finalize"]);
  });

  it("a refused ticket never uploads or cleans up", async () => {
    const { log, steps: s } = steps({ request: async () => ({ ok: false, message: "no" }) });
    expect(await runUpload(s)).toMatchObject({ ok: false, message: "no" });
    expect(log).toEqual([]);
  });

  it("finalize answered with a plain error: the server owns cleanup, the browser does not abandon", async () => {
    const abandon = vi.fn();
    const { steps: s } = steps({ finalize: async () => err(), abandon });
    expect(await runUpload(s)).toMatchObject({ ok: false, message: "refused", saved: false });
    expect(abandon).not.toHaveBeenCalled();
  });

  it("keeps the path until the finalize result is known: finalize throws, so it abandons that path", async () => {
    const abandon = vi.fn(async () => ({ status: "success", count: 0 }) as ImageState);
    const { steps: s } = steps({ finalize: async () => Promise.reject(new Error("network")), abandon });
    expect(await runUpload(s)).toMatchObject({ ok: false, message: imageMessages.uploadNetwork });
    expect(abandon).toHaveBeenCalledExactlyOnceWith(PATH);
  });

  it("finalize throws and abandon finds a saved record: still no data loss, no leftover note", async () => {
    const { steps: s } = steps({
      finalize: async () => Promise.reject(new Error("timeout")),
      abandon: async () => ({ status: "success", message: "already saved", count: 0 }) as ImageState,
    });
    expect((await runUpload(s)).message).toBe(imageMessages.uploadNetwork);
  });

  it("finalize throws and abandon fails too: says the file may remain", async () => {
    const { steps: s } = steps({
      finalize: async () => Promise.reject(new Error("x")),
      abandon: async () => Promise.reject(new Error("y")),
    });
    expect((await runUpload(s)).message).toContain(imageMessages.leftover);
  });

  it("the server reports a leftover file: one more cleanup attempt, success hides the note", async () => {
    const abandon = vi.fn(async () => ({ status: "success", count: 0 }) as ImageState);
    const { steps: s } = steps({ finalize: async () => err({ leftover: true }), abandon });
    const result = await runUpload(s);
    expect(abandon).toHaveBeenCalledExactlyOnceWith(PATH);
    expect(result).toMatchObject({ ok: false, message: "refused" });
  });

  it("the server reports a leftover file and the retry fails too: explicit error", async () => {
    const abandon = vi.fn(async () => err({ leftover: true }));
    const { steps: s } = steps({ finalize: async () => err({ leftover: true }), abandon });
    expect((await runUpload(s)).message).toBe(`refused ${imageMessages.leftover}`);
    expect(abandon).toHaveBeenCalledTimes(1);
  });

  it("a failed transfer abandons; a cancelled one says it was cancelled", async () => {
    const abandon = vi.fn(async () => ({ status: "success", count: 0 }) as ImageState);
    const failing = steps({ send: async () => Promise.reject(new Error("net")), abandon });
    expect((await runUpload(failing.steps)).message).toBe(imageMessages.uploadNetwork);
    const cancelled = steps({ send: async () => Promise.reject(new Error("abort")), cancelled: () => true, abandon });
    expect((await runUpload(cancelled.steps)).message).toBe(imageMessages.uploadCancelled);
    expect(abandon).toHaveBeenCalledTimes(2);
  });

  it("abandon is never called with a path before a ticket exists", async () => {
    const abandon = vi.fn();
    const { steps: s } = steps({ request: async () => Promise.reject(new Error("down")), abandon });
    expect((await runUpload(s)).ok).toBe(false);
    expect(abandon).not.toHaveBeenCalled();
  });
});
