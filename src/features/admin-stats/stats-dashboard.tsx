import { CalendarDays, Eye, UserPlus, Users } from "lucide-react";

import { Container } from "@/components/layout/container";
import { Card } from "@/components/ui/card";
import { roleLabels } from "@/features/auth/roles";
import { formatDate, formatNumber } from "@/lib/utils/format";

import type { OwnerStats, RecentRegistration } from "./service";

function StatCard({
  icon,
  label,
  value,
  hint,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  hint: string;
}) {
  return (
    <Card className="flex flex-col gap-1 p-5">
      <span className="flex items-center gap-2 font-bold text-muted-foreground">
        <span aria-hidden="true" className="text-signal">{icon}</span>
        {label}
      </span>
      <span className="text-4xl font-black">{formatNumber(value)}</span>
      <span className="text-sm text-muted-foreground">{hint}</span>
    </Card>
  );
}

/** The owner's numbers: registrations and anonymous visitors, at a glance. */
export function StatsDashboard({
  dashboard,
}: {
  dashboard: { stats: OwnerStats; recent: RecentRegistration[] } | null;
}) {
  return (
    <Container className="flex flex-col gap-4 pb-14">
      <h2 className="text-2xl font-black">أرقام الموقع</h2>
      {!dashboard ? (
        <Card className="p-5 font-bold text-muted-foreground">
          الإحصائيات لسه مش متاحة. هتظهر هنا أول ما تتفعّل في قاعدة البيانات.
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              icon={<Users className="size-5" />}
              label="المسجلين"
              value={dashboard.stats.registeredCount}
              hint={`منهم ${formatNumber(dashboard.stats.registeredLast7Days)} في آخر ٧ أيام`}
            />
            <StatCard
              icon={<Eye className="size-5" />}
              label="الزوار"
              value={dashboard.stats.uniqueVisitors}
              hint="زائر فريد من أول ما بدأ العدّ"
            />
            <StatCard
              icon={<CalendarDays className="size-5" />}
              label="زيارات النهاردة"
              value={dashboard.stats.visitsToday}
              hint={`${formatNumber(dashboard.stats.uniqueVisitorsToday)} زائر فريد النهاردة`}
            />
            <StatCard
              icon={<UserPlus className="size-5" />}
              label="زيارات آخر ٧ أيام"
              value={dashboard.stats.visitsLast7Days}
              hint={`${formatNumber(dashboard.stats.uniqueVisitorsLast7Days)} زائر فريد في الأسبوع`}
            />
          </div>
          <Card className="flex flex-col gap-3 p-5">
            <h3 className="text-lg font-black">آخر المسجلين</h3>
            {dashboard.recent.length === 0 ? (
              <p className="font-bold text-muted-foreground">لسه مفيش مسجلين.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-border">
                {dashboard.recent.map((person) => (
                  <li
                    key={`${person.email ?? person.createdAt}-${person.createdAt}`}
                    className="flex flex-wrap items-center justify-between gap-2 py-3"
                  >
                    <span className="flex flex-col">
                      <span className="font-bold">{person.fullName ?? "من غير اسم"}</span>
                      <bdi dir="ltr" className="text-sm text-muted-foreground">
                        {person.email ?? "—"}
                      </bdi>
                    </span>
                    <span className="flex items-center gap-3 text-sm text-muted-foreground">
                      <span>{roleLabels[person.role]}</span>
                      <span>{formatDate(new Date(person.createdAt))}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </Container>
  );
}
