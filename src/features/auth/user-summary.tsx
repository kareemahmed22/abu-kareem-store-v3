import type { ReactNode } from "react";

import { Container } from "@/components/layout/container";
import { Card } from "@/components/ui/card";

import type { CurrentUser } from "./access";
import { LogoutButton } from "./logout-button";
import { roleLabels } from "./roles";

/** Welcome card with the signed-in user's own data. */
export function UserSummary({ user, children }: { user: CurrentUser; children?: ReactNode }) {
  return (
    <Container className="py-10 sm:py-14">
      <Card className="mx-auto flex max-w-xl flex-col gap-5 p-6">
        <h2 className="text-xl font-bold break-words">
          أهلًا{user.fullName ? ` ${user.fullName}` : " بك"}
        </h2>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
          <dt className="text-muted-foreground">البريد الإلكتروني</dt>
          <dd className="break-all">
            <bdi dir="ltr">{user.email ?? "—"}</bdi>
          </dd>
          <dt className="text-muted-foreground">الدور</dt>
          <dd className="font-bold">{roleLabels[user.role]}</dd>
        </dl>
        {children}
        <LogoutButton />
      </Card>
    </Container>
  );
}
