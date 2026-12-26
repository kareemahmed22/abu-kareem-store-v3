#!/usr/bin/env bash
# Applies the migrations to a throwaway PostgreSQL cluster (with a Supabase
# shim) and runs the pgTAP tests, the backfill check and the admin bootstrap.
# Needs PostgreSQL server binaries and the pgTAP extension.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
BIN="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
[ -x "$BIN/initdb" ] || { echo "PostgreSQL server binaries not found (set PG_BIN)" >&2; exit 2; }

WORK="$(mktemp -d)"
RUN=()
if [ "$(id -u)" = "0" ]; then
  # initdb refuses to run as root.
  chown postgres "$WORK"
  RUN=(runuser -u postgres --)
fi

cleanup() {
  "${RUN[@]}" "$BIN/pg_ctl" -D "$WORK/data" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT

cd "$WORK"
# UTF8 like Supabase, so Arabic seed data and length checks behave the same here.
"${RUN[@]}" "$BIN/initdb" -D "$WORK/data" -U postgres -A trust -E UTF8 >/dev/null
export PGCLIENTENCODING=UTF8
"${RUN[@]}" "$BIN/pg_ctl" -D "$WORK/data" -w -l "$WORK/log" \
  -o "-k $WORK -c listen_addresses=''" start >/dev/null

# SQL is piped through stdin so the server user needs no access to the repository.
sql() { psql -X -q -v ON_ERROR_STOP=1 -h "$WORK" -U postgres -d "$1" "${@:2}"; }

migrate() {
  for file in "$ROOT"/supabase/migrations/*.sql; do
    echo "  apply $(basename "$file")"
    sql "$1" --single-transaction < "$file"
  done
}

new_db() {
  sql postgres -c "create database $1"
  # Roles are cluster-wide, so only the first database creates them.
  if [ "$1" = rls ]; then
    sql "$1" < "$ROOT/scripts/db/supabase-shim.sql"
  else
    grep -v '^create role' "$ROOT/scripts/db/supabase-shim.sql" | sql "$1"
  fi
  sql "$1" -c "alter database $1 set search_path = public, extensions"
}

echo "== pgTAP: RLS and triggers"
new_db rls
migrate rls
shopt -s nullglob
test_files=("$ROOT"/supabase/tests/database/*.test.sql)
[ "${#test_files[@]}" -gt 0 ] || { echo "no pgTAP test files found" >&2; exit 1; }
for test_file in "${test_files[@]}"; do
  echo "-- $(basename "$test_file")"
  output="$(sql rls -At < "$test_file")"
  echo "$output" | grep -E '^(ok|not ok|1\.\.|#)' || true
  if echo "$output" | grep -qE '^not ok|Looks like'; then echo "pgTAP FAILED in $(basename "$test_file")" >&2; exit 1; fi
  passed="$(echo "$output" | grep -c '^ok')"
  planned="$(echo "$output" | sed -n 's/^1\.\.//p')"
  [ "$passed" = "$planned" ] || { echo "$(basename "$test_file"): expected $planned results, got $passed" >&2; exit 1; }
  echo "pgTAP $(basename "$test_file"): $passed/$planned passed"
done

echo "== backfill of users created before the migrations"
new_db backfill
sql backfill <<'SQL'
insert into auth.users (id, email, raw_user_meta_data) values
  (gen_random_uuid(), 'old1@test.invalid', '{"full_name": "Old User", "role": "admin"}'),
  (gen_random_uuid(), 'old2@test.invalid', null),
  (gen_random_uuid(), 'old3@test.invalid', jsonb_build_object('full_name', repeat('x', 99) || ' tail'));
SQL
migrate backfill
sql backfill <<'SQL'
do $$ begin
  assert (select count(*) from public.profiles) = 3, 'every existing user has a profile';
  assert not exists (select 1 from public.profiles where role <> 'customer'), 'nobody is privileged';
  assert (select count(*) from public.profiles where full_name = 'Old User') = 1, 'name copied';
  assert (select max(char_length(full_name)) from public.profiles) = 99, 'long name shortened';
end $$;
SQL
echo "backfill: passed"

echo "== first-admin bootstrap script"
BOOTSTRAP="$ROOT/supabase/scripts/bootstrap_admin.sql"
run_bootstrap() { sed "s/'REPLACE_WITH_ADMIN_EMAIL'/'$1'/" "$BOOTSTRAP" | sql backfill 2>"$WORK/err"; }
expect_refusal() {
  if run_bootstrap "$1"; then echo "bootstrap should have refused: $2" >&2; exit 1; fi
  grep -q "$3" "$WORK/err" || { cat "$WORK/err" >&2; exit 1; }
  echo "  refused: $2"
}
if sql backfill < "$BOOTSTRAP" 2>"$WORK/err"; then echo "unedited script ran" >&2; exit 1; fi
echo "  refused: unedited placeholder"
expect_refusal old1@test.invalid "unconfirmed account" "No confirmed account"
sql backfill -c "update auth.users set email_confirmed_at = now()"
expect_refusal nobody@test.invalid "unknown email" "No confirmed account"
run_bootstrap OLD1@test.invalid
expect_refusal old2@test.invalid "second admin" "already exists"
sql backfill <<'SQL'
do $$ begin
  assert (select count(*) from public.profiles where role = 'admin') = 1, 'exactly one admin';
end $$;
SQL
echo "bootstrap: passed"
echo "All local database checks passed."
