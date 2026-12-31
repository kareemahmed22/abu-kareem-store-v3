import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { MAX_DESCRIPTION_LENGTH, MAX_NAME_LENGTH, MAX_SLUG_LENGTH, MAX_SORT_ORDER, MAX_TAG_LENGTH, MAX_TAGS } from "@/features/admin-technicians/schema";
import { technicianColumns } from "@/features/technicians/types";
import type { Database } from "@/lib/supabase/database.types";

// Like the catalog guard: no database in unit tests, so read the migration and check it
// against the hand-written types and the limits the form enforces.
const dir = join(process.cwd(), "supabase", "migrations");
const file = readdirSync(dir).find((name) => name.endsWith("_technicians.sql"));
const sql = readFileSync(join(dir, file ?? "missing"), "utf8");
const photoFile = readdirSync(dir).find((name) => name.endsWith("_technician_photo.sql"));
const photoSql = photoFile ? readFileSync(join(dir, photoFile), "utf8") : "";
const accountsFile = readdirSync(dir).find((name) => name.endsWith("_technician_accounts.sql"));
const accountsSql = accountsFile ? readFileSync(join(dir, accountsFile), "utf8") : "";
const pendingFile = readdirSync(dir).find((name) => name.endsWith("_technician_pending_account_link.sql"));
const pendingSql = pendingFile ? readFileSync(join(dir, pendingFile), "utf8") : "";
const reasonsFile = readdirSync(dir).find((name) => name.endsWith("_account_grant_refusal_reasons.sql"));
const reasonsSql = reasonsFile ? readFileSync(join(dir, reasonsFile), "utf8") : "";

type Row = Database["public"]["Tables"]["technicians"]["Row"];
type Insert = Database["public"]["Tables"]["technicians"]["Insert"];

function sqlColumns() {
  const start = sql.indexOf("create table public.technicians (");
  expect(start).toBeGreaterThanOrEqual(0);
  const body = sql.slice(start, sql.indexOf("\n);", start));
  const columns = [...body.matchAll(/^ {2}([a-z_]+)\s/gm)]
    .map((match) => match[1] ?? "")
    .filter((name) => name !== "constraint");
  if (photoSql.includes("add column photo_path")) columns.push("photo_path");
  if (accountsSql.includes("add column profile_id")) columns.push("profile_id");
  if (pendingSql.includes("add column pending_email")) columns.push("pending_email");
  return columns.sort();
}

describe("technicians migration and TypeScript types", () => {
  it("has a Row type with exactly the table's columns", () => {
    const row: Row = {
      id: "", name: "", slug: "", phone: "", whatsapp: null, description: null, specialties: [],
      service_areas: [], is_active: true, is_published: false, sort_order: 0, photo_path: null, profile_id: null, pending_email: null, created_at: "", updated_at: "",
    };
    expect(Object.keys(row).sort()).toEqual(sqlColumns());
  });

  it("grants writes on exactly the columns an Insert may set, and never id or timestamps", () => {
    const grant = /grant insert \(([^)]+)\),\s*update \(([^)]+)\),\s*delete\s+on table public\.technicians to authenticated/.exec(sql);
    expect(grant).not.toBeNull();
    const list = (raw = "") => raw.split(",").map((name) => name.trim()).sort();
    const insert: Insert = {
      name: "", slug: "", phone: "", whatsapp: null, description: null, specialties: [], service_areas: [],
      is_active: true, is_published: false, sort_order: 0,
    };
    expect(list(grant?.[1])).toEqual(Object.keys(insert).sort());
    // Update may also set photo_path, granted separately by the photo migration.
    expect(list(grant?.[2])).toEqual(Object.keys(insert).sort());
    expect(photoSql).toMatch(/grant update \(photo_path\) on table public\.technicians to authenticated/);
    expect(list(grant?.[1])).not.toEqual(expect.arrayContaining(["id"]));
  });

  it("enables RLS, grants anon only SELECT, and has exactly the two reviewed policies", () => {
    expect(sql).toContain("alter table public.technicians enable row level security");
    expect(sql).toMatch(/grant select on table public\.technicians to anon, authenticated/);
    expect(sql).not.toMatch(/to anon[^;]*\b(insert|update|delete)\b/i);
    expect([...sql.matchAll(/create policy (\w+)/g)].map((match) => match[1]).sort()).toEqual([
      "technicians_admin_all",
      "technicians_select_public",
    ]);
    expect(sql).toMatch(/using \(is_published and is_active\)/);
    expect(sql).toMatch(/using \(\(select private\.is_active_admin\(\)\)\)\s+with check \(\(select private\.is_active_admin\(\)\)\)/);
    expect(sql).not.toMatch(/security definer|service_role.*to (anon|authenticated)/i);
  });

  it("matches the limits the admin form enforces", () => {
    expect(sql).toContain(`char_length(name) between 1 and ${MAX_NAME_LENGTH}`);
    expect(sql).toContain(`char_length(slug) <= ${MAX_SLUG_LENGTH}`);
    expect(sql).toContain(`char_length(description) between 1 and ${MAX_DESCRIPTION_LENGTH}`);
    expect(sql).toContain(`sort_order between 0 and ${MAX_SORT_ORDER}`);
    expect(sql.match(new RegExp(`cardinality\\(\\w+\\) between 1 and ${MAX_TAGS}`, "g"))).toHaveLength(2);
    expect(sql.match(new RegExp(`\\{0,${MAX_TAG_LENGTH - 2}\\}`, "g"))?.length).toBeGreaterThanOrEqual(2);
  });

  it("links accounts in the technician-accounts migration, owner-only", () => {
    expect(accountsFile).toBeTruthy();
    expect(accountsSql).toMatch(
      /add column profile_id uuid unique\s+references public\.profiles \(id\) on delete set null/,
    );
    // Nobody writes the link through the API; the owner RPCs do.
    expect(accountsSql).not.toMatch(/grant (insert|update) \(profile_id\)/);
    expect(accountsSql).toContain("create function private.is_active_technician()");
    expect(accountsSql).toContain("create function public.grant_technician_by_email(");
    for (const refusal of [
      "technician_not_found",
      "technician_already_linked",
      "account_already_linked",
      "technician_not_linked",
      "cannot_modify_self",
      "cannot_modify_owner",
    ]) {
      expect(accountsSql).toContain(refusal);
    }
    // Self read/update policies plus the column-protecting trigger.
    expect(accountsSql).toContain("create policy technicians_technician_select_self");
    expect(accountsSql).toContain("create policy technicians_technician_update_self");
    expect(accountsSql).toContain("technician_columns_protected");
    for (const column of ["slug", "phone", "whatsapp", "is_active", "is_published", "sort_order", "profile_id"]) {
      expect(accountsSql).toContain(`new.${column} is distinct from old.${column}`);
    }
    // Photo files only in the linked technician's own folder.
    for (const verb of ["select", "insert", "update", "delete"]) {
      expect(accountsSql).toContain(`create policy technician_photos_objects_technician_${verb}`);
    }
    expect(accountsSql).toContain("technicians.profile_id = (select auth.uid())");
    // The public directory never reads the account link.
    expect(technicianColumns).not.toContain("profile_id");
  });

  it("adds the pending-email link: private column, guarded RPCs, claim trigger", () => {
    expect(pendingSql).toContain("add column pending_email text");
    expect(pendingSql).toContain("technicians_pending_email_key");
    expect(pendingSql).toContain("technicians_link_state_check");
    // No API grant on the pending email in any direction; admins read it
    // only through the guarded list RPC, and the public directory never does.
    expect(pendingSql).not.toMatch(/grant (select|insert|update|delete)[^;]*pending_email/);
    expect(technicianColumns).not.toContain("pending_email");
    expect(pendingSql).toContain("new.pending_email is distinct from old.pending_email");
    // Owner and manager both pass the active-admin check inside the RPCs.
    expect(pendingSql).toContain("create function public.create_technician_with_account_link(");
    expect(pendingSql).toContain("create function public.set_technician_account_email(");
    expect(pendingSql).toContain("create function public.list_technician_account_links()");
    expect(pendingSql.match(/private\.is_active_admin\(\)/g)?.length).toBeGreaterThanOrEqual(3);
    // Registration claims the pending link only for a confirmed email.
    expect(pendingSql).toContain("create trigger on_auth_user_technician_claim");
    expect(pendingSql).toContain("after insert or update of email, email_confirmed_at on auth.users");
    expect(pendingSql).toContain("new.email_confirmed_at is null");
    for (const refusal of [
      "pending_email_taken",
      "account_is_admin",
      "account_inactive",
      "cannot_modify_self",
      "cannot_modify_owner",
    ]) {
      expect(pendingSql).toContain(refusal);
    }
    // Anon cannot call the link RPCs.
    expect(pendingSql).toMatch(/revoke all on function public\.create_technician_with_account_link\([\s\S]*?from public, anon/);
    expect(pendingSql).toMatch(/revoke all on function public\.set_technician_account_email\(uuid, text\) from public, anon/);
    expect(pendingSql).toMatch(/revoke all on function public\.list_technician_account_links\(\) from public, anon/);
  });

  it("gives every owner grant refusal its own reason in the reasons migration", () => {
    expect(reasonsFile).toBeTruthy();
    // Both grant RPCs distinguish unregistered from unconfirmed, and refuse
    // a deactivated account instead of silently reactivating it.
    for (const refusal of ["account_not_found", "email_not_confirmed", "account_inactive"]) {
      expect(reasonsSql.match(new RegExp(`raise exception '${refusal}'`, "g"))).toHaveLength(2);
    }
    // Granting the technician role also refuses a shop manager, like the
    // technicians-page link step, instead of silently demoting them.
    expect(reasonsSql).toContain("raise exception 'account_is_admin'");
    expect(reasonsSql).toContain("create or replace function public.grant_technician_by_email(");
    expect(reasonsSql).toContain("create or replace function public.grant_admin_by_email(");
    expect(reasonsSql.match(/private\.is_active_owner\(\)/g)).toHaveLength(2);
  });

  it("selects for the public directory only columns that are safe to show", () => {
    const columns = technicianColumns.split(",").map((name) => name.trim());
    for (const column of columns) expect(sqlColumns()).toContain(column);
    expect(columns).not.toEqual(expect.arrayContaining(["is_published"]));
  });
});
