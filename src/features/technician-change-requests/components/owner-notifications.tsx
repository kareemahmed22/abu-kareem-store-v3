"use client";

import { Bell, Check, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { useCallback, useEffect, useState } from "react";

import { Container } from "@/components/layout/container";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatMobile } from "@/features/technicians/contact";
import { TechnicianAvatar } from "@/features/technicians/components/technician-avatar";
import { formatDate, formatNumber } from "@/lib/utils/format";

import { getOwnerTechnicianNotifications, reviewTechnicianChange } from "../actions";
import type { OwnerNotifications as Notifications, PendingTechnicianChange } from "../types";

function ChangePreview({ request }: { request: PendingTechnicianChange }) {
  return (
    <div className="flex flex-col gap-3 text-sm">
      {request.photoChange !== "none" && (
        <div className="flex flex-wrap items-center gap-4">
          <figure className="flex flex-col items-center gap-1">
            <TechnicianAvatar name={request.technicianName} photoUrl={request.currentPhotoUrl} className="size-16" />
            <figcaption className="text-muted-foreground">الصورة الحالية</figcaption>
          </figure>
          <span aria-hidden="true" className="text-lg font-black text-signal">
            ←
          </span>
          {request.photoChange === "replace" ? (
            <figure className="flex flex-col items-center gap-1">
              <TechnicianAvatar name={request.technicianName} photoUrl={request.newPhotoUrl} className="size-16" />
              <figcaption className="font-bold text-primary">الصورة الجديدة</figcaption>
            </figure>
          ) : (
            <p className="font-bold text-destructive">طلب حذف الصورة الحالية</p>
          )}
        </div>
      )}

      {request.descriptionChanged && (
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="rounded-md border p-3">
            <p className="mb-1 font-bold text-muted-foreground">النبذة الحالية</p>
            <p className="break-words whitespace-pre-wrap">{request.currentDescription ?? "—"}</p>
          </div>
          <div className="rounded-md border border-primary/50 p-3">
            <p className="mb-1 font-bold text-primary">النبذة الجديدة</p>
            <p className="break-words whitespace-pre-wrap">{request.newDescription ?? "— (حذف النبذة)"}</p>
          </div>
        </div>
      )}

      {request.phoneChanged && request.newPhone && (
        <p>
          رقم التليفون:{" "}
          <bdi dir="ltr" className="font-bold">
            {formatMobile(request.currentPhone)}
          </bdi>{" "}
          <span aria-hidden="true">←</span>{" "}
          <bdi dir="ltr" className="font-bold text-primary">
            {formatMobile(request.newPhone)}
          </bdi>
        </p>
      )}
    </div>
  );
}

/**
 * The owner's notification bell on the homepage. It asks the server who is
 * signed in; anyone but the active owner gets nothing rendered. For the
 * owner it shows how many technician change requests are waiting and opens
 * them with a preview and approve/reject for each.
 */
export function OwnerNotifications() {
  const [notifications, setNotifications] = useState<Notifications | null>(null);
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  const load = useCallback(async () => {
    const next = await getOwnerTechnicianNotifications().catch(() => null);
    if (next) setNotifications(next);
  }, []);

  useEffect(() => {
    let cancelled = false;
    getOwnerTechnicianNotifications()
      .then((next) => {
        if (!cancelled) setNotifications(next);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (!notifications?.owner) return null;

  const { requests } = notifications;
  const count = requests.length;

  async function review(request: PendingTechnicianChange, decision: "approve" | "reject") {
    if (busyId) return;
    setBusyId(request.id);
    setResult(null);
    const state = await reviewTechnicianChange(request.id, decision).catch(() => null);
    setBusyId(null);
    if (!state) {
      setResult({ ok: false, message: "تعذر إتمام العملية. حاول مرة أخرى بعد قليل." });
      return;
    }
    setResult({ ok: state.status === "success", message: state.message ?? "" });
    if (state.status === "success") {
      setNotifications((current) =>
        current
          ? { ...current, requests: current.requests.filter((item) => item.id !== request.id) }
          : current,
      );
    } else {
      void load();
    }
  }

  return (
    <Container className="pt-6">
      <section aria-label="إشعارات المالك">
      <Card className="bg-aurora-wash flex flex-wrap items-center gap-3 p-4">
        <span className="relative flex size-11 shrink-0 items-center justify-center rounded-full border border-signal/40 bg-signal-soft text-signal">
          <Bell aria-hidden="true" className="size-5" />
          {count > 0 && (
            <span className="absolute -top-1 -end-1 flex min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-xs font-black text-destructive-foreground">
              {formatNumber(count)}
            </span>
          )}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-extrabold">إشعارات المالك</h2>
          <p className="text-sm text-muted-foreground">
            {count > 0
              ? `في ${formatNumber(count)} طلب تعديل من الفنيين في انتظار موافقتك.`
              : "مفيش طلبات تعديل من الفنيين في الانتظار دلوقتي."}
          </p>
        </div>
        <Dialog.Root
          open={open}
          onOpenChange={(next) => {
            setOpen(next);
            if (next) void load();
          }}
        >
          <Dialog.Trigger asChild>
            <Button type="button" variant={count > 0 ? "default" : "secondary"}>
              <Bell aria-hidden="true" />
              طلبات تعديل الفنيين
              {count > 0 && <span>({formatNumber(count)})</span>}
            </Button>
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in" />
            <Dialog.Content className="bg-aurora-wash fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[min(36rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-3xl border bg-card p-6 text-card-foreground shadow-raised data-[state=open]:animate-in data-[state=open]:fade-in data-[state=open]:zoom-in-95">
              <div aria-hidden="true" className="bg-signal-gold-line -mx-6 -mt-6 h-1 rounded-t-3xl" />
              <div className="flex items-center gap-3">
                <span className="relative flex size-11 shrink-0 items-center justify-center rounded-full border border-signal/40 bg-signal-soft text-signal">
                  <Bell aria-hidden="true" className="size-5" />
                  {count > 0 && (
                    <span className="absolute -top-1 -end-1 flex min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-xs font-black text-destructive-foreground">
                      {formatNumber(count)}
                    </span>
                  )}
                </span>
                <div>
                  <Dialog.Title className="text-lg font-extrabold">طلبات تعديل الفنيين</Dialog.Title>
                  <Dialog.Description className="text-sm text-muted-foreground">
                    التعديل بيظهر في الموقع بعد موافقتك بس، والرفض بيخلي البيانات زي ما هي.
                  </Dialog.Description>
                </div>
              </div>

              {result && (
                <p
                  role={result.ok ? "status" : "alert"}
                  className={
                    result.ok
                      ? "rounded-md border border-primary p-3 text-sm font-bold text-primary"
                      : "rounded-md border border-destructive p-3 text-sm font-bold text-destructive"
                  }
                >
                  {result.message}
                </p>
              )}

              {count === 0 ? (
                <p className="rounded-md border p-4 text-center text-muted-foreground">
                  مفيش طلبات تعديل في الانتظار دلوقتي.
                </p>
              ) : (
                <ul className="flex flex-col gap-4">
                  {requests.map((request) => (
                    <li key={request.id} className="flex flex-col gap-3 rounded-2xl border p-4">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <h3 className="font-extrabold break-words">{request.technicianName}</h3>
                        <span className="text-sm text-muted-foreground">
                          {request.isPublished && request.isActive ? "ظاهر للزوار" : "غير ظاهر للزوار دلوقتي"}
                          {" · "}
                          {formatDate(new Date(request.createdAt))}
                        </span>
                      </div>
                      <ChangePreview request={request} />
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => void review(request, "approve")}
                          className="flex-1"
                        >
                          <Check aria-hidden="true" />
                          {busyId === request.id ? "جارٍ التنفيذ…" : "موافقة ونشر"}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          disabled={busyId !== null}
                          onClick={() => void review(request, "reject")}
                          className="flex-1 border-destructive/70 text-destructive hover:border-destructive hover:bg-destructive/10 hover:text-destructive"
                        >
                          <X aria-hidden="true" />
                          رفض
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              <Dialog.Close asChild>
                <Button type="button" variant="secondary" className="w-fit self-center">
                  إغلاق
                </Button>
              </Dialog.Close>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </Card>
      </section>
    </Container>
  );
}
