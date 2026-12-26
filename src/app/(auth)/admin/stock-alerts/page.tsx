import { BellRing, Check, Mail, MessageCircle, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Container } from "@/components/layout/container";
import { PageMain } from "@/components/layout/page-main";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requirePermission } from "@/features/auth/session";
import {
  deleteStockAlert,
  markStockAlertNotified,
  sendStockAlertEmails,
} from "@/features/stock-alerts/actions";
import { groupStockAlerts, stockAlertWhatsappHref, type StockAlert } from "@/features/stock-alerts/alerts";
import { stockAlertEmailConfigured } from "@/features/stock-alerts/email";
import { listStockAlerts } from "@/features/stock-alerts/service";
import { formatMobile } from "@/features/technicians/contact";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatNumber } from "@/lib/utils/format";

export const metadata: Metadata = { title: "طلبات تنبيه رجوع منتج" };

function AlertRow({ alert }: { alert: StockAlert }) {
  return (
    <li className="flex flex-wrap items-center gap-2 rounded-2xl border bg-background p-3">
      <div className="min-w-0 flex-1">
        <p dir="ltr" className="truncate text-start font-bold">
          {alert.email}
        </p>
        <p className="text-sm text-muted-foreground">
          {alert.phone ? <span dir="ltr">{formatMobile(alert.phone)}</span> : "من غير رقم"}
          {" · طلب في "}
          {formatDate(new Date(alert.createdAt))}
          {alert.notifiedAt && <> · اتبّلغ في {formatDate(new Date(alert.notifiedAt))}</>}
        </p>
      </div>
      {!alert.notifiedAt && alert.phone && (
        <Button asChild variant="whatsapp" size="sm">
          <a
            href={stockAlertWhatsappHref({ phone: alert.phone, productName: alert.productName })}
            target="_blank"
            rel="noreferrer"
          >
            <MessageCircle aria-hidden="true" className="size-4" />
            واتساب
          </a>
        </Button>
      )}
      {!alert.notifiedAt && (
        <form action={markStockAlertNotified}>
          <input type="hidden" name="id" value={alert.id} />
          <Button type="submit" variant="secondary" size="sm">
            <Check aria-hidden="true" className="size-4" />
            تم التبليغ
          </Button>
        </form>
      )}
      <form action={deleteStockAlert}>
        <input type="hidden" name="id" value={alert.id} />
        <Button type="submit" variant="outline" size="sm" aria-label={`حذف طلب ${alert.email}`}>
          <Trash2 aria-hidden="true" className="size-4" />
          حذف
        </Button>
      </form>
    </li>
  );
}

export default async function AdminStockAlertsPage() {
  await requirePermission("catalog:manage", "/admin");
  const alerts = await listStockAlerts(await createClient());
  const groups = alerts ? groupStockAlerts(alerts) : [];
  const pendingTotal = groups.reduce((sum, group) => sum + group.pending.length, 0);
  const emailReady = stockAlertEmailConfigured();

  return (
    <PageMain>
      <PageHeader
        title="طلبات تنبيه رجوع منتج"
        description={
          alerts === null
            ? "جدول طلبات التنبيه لسه مش مفعّل في قاعدة البيانات."
            : `المنتظرين دلوقتي: ${formatNumber(pendingTotal)}. الإيميل بيتبعت تلقائيًا أول ما المنتج يبقى متوفر.`
        }
      />
      <Container className="py-8 sm:py-10">
      {alerts !== null && !emailReady && (
        <p role="status" className="mb-4 rounded-2xl border bg-card p-4 font-bold shadow-card">
          خدمة الإيميل التلقائي لسه مش مفعّلة (إعدادات Brevo مش مضبوطة)، فالطلبات هتفضل منتظرة
          هنا لحد ما تتفعّل أو تبلّغ العملاء واتساب بنفسك.
        </p>
      )}
      {alerts === null || groups.length === 0 ? (
        <EmptyState
          icon={BellRing}
          title={alerts === null ? "الميزة لسه مش مفعّلة" : "مفيش طلبات تنبيه لسه"}
          description={
            alerts === null
              ? "طبّق ميجريشن طلبات التنبيه على قاعدة البيانات الأول."
              : "لما عميل يسيب إيميله على منتج غير متوفر، طلبه هيظهر هنا."
          }
        />
      ) : (
        <div className="flex flex-col gap-6">
          {groups.map((group) => (
            <section
              key={group.productId}
              aria-labelledby={`alerts-${group.productId}`}
              className="rounded-3xl border bg-card p-5 shadow-card"
            >
              <div className="flex flex-wrap items-center gap-2">
                <h2 id={`alerts-${group.productId}`} className="text-lg font-black">
                  {group.productSlug ? (
                    <Link href={`/products/${group.productSlug}`} className="hover:text-primary">
                      {group.productName}
                    </Link>
                  ) : (
                    group.productName
                  )}
                </h2>
                <Badge variant={group.pending.length > 0 ? "notice" : "outline"}>
                  منتظر: {formatNumber(group.pending.length)}
                </Badge>
                {group.pending.length > 0 && (
                  <form action={sendStockAlertEmails} className="ms-auto">
                    <input type="hidden" name="productId" value={group.productId} />
                    <Button type="submit" size="sm" disabled={!emailReady}>
                      <Mail aria-hidden="true" className="size-4" />
                      ابعت إيميل للمنتظرين
                    </Button>
                  </form>
                )}
              </div>
              {group.pending.length > 0 && (
                <ul className="mt-3 flex flex-col gap-2">
                  {group.pending.map((alert) => (
                    <AlertRow key={alert.id} alert={alert} />
                  ))}
                </ul>
              )}
              {group.notified.length > 0 && (
                <>
                  <h3 className="mt-4 font-black text-muted-foreground">اتبلّغوا قبل كده</h3>
                  <ul className="mt-2 flex flex-col gap-2 opacity-75">
                    {group.notified.map((alert) => (
                      <AlertRow key={alert.id} alert={alert} />
                    ))}
                  </ul>
                </>
              )}
            </section>
          ))}
        </div>
      )}
      </Container>
    </PageMain>
  );
}
