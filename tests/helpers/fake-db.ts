/**
 * A small in-memory stand-in for the parts of the Supabase client the admin
 * service uses: query builders over three tables, and Storage. It applies filters,
 * unique slugs and ON DELETE CASCADE, and records the order of side effects.
 * It does NOT check RLS: that is what the pgTAP tests are for.
 */
type Row = Record<string, unknown>;
type DbError = { code?: string; message: string };

export type FakeOptions = {
  products?: Row[];
  categories?: Row[];
  product_images?: Row[];
  technicians?: Row[];
  technician_change_requests?: Row[];
  /** Auth accounts for the technician link RPCs: email, confirmation, role. */
  accounts?: Array<{
    id: string;
    email: string;
    confirmed?: boolean;
    role?: string;
    isActive?: boolean;
  }>;
  /** The signed-in admin/owner calling the link RPCs (self-link checks). */
  actorId?: string;
  /** Make the approve/reject RPC fail with this error. */
  failReview?: { code: string; message: string };
  /** Make the technician link RPCs fail with this error (e.g. migration not applied). */
  failLinkRpc?: { code: string; message: string };
  /** Existing Storage objects: a path, or a path with its bytes. */
  objects?: Array<string | { path: string; bytes: Uint8Array; size?: number }>;
  failUpload?: boolean;
  failRemove?: boolean;
  failSign?: boolean;
  failInfo?: boolean;
  failDownload?: boolean;
  failList?: boolean;
  failInsert?: string; // table name
  failUpdate?: string;
  failDelete?: string;
  failSelect?: string;
  /** Fail only the Nth select (1-based, counted per table) on `table`; the others work. */
  failSelectNth?: { table: string; nth: number };
  /** With `failDelete`: stop failing after this many failed deletes (a transient error). */
  failDeleteTimes?: number;
};

let counter = 0;
const nextId = () => `00000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`;

export function makeFakeDb(options: FakeOptions = {}) {
  const tables: Record<string, Row[]> = {
    categories: options.categories ?? [],
    products: options.products ?? [],
    product_images: options.product_images ?? [],
    technicians: options.technicians ?? [],
    technician_change_requests: options.technician_change_requests ?? [],
  };
  const stored = new Map<string, { bytes: Uint8Array; size: number }>();
  for (const item of options.objects ?? []) {
    if (typeof item === "string") stored.set(item, { bytes: new Uint8Array(0), size: 0 });
    else stored.set(item.path, { bytes: item.bytes, size: item.size ?? item.bytes.length });
  }
  const objects = {
    has: (path: string) => stored.has(path),
    get size() {
      return stored.size;
    },
    keys: () => [...stored.keys()],
    /** Test helper: what the browser did after getting a ticket. */
    put: (path: string, bytes: Uint8Array, size = bytes.length) => stored.set(path, { bytes, size }),
  };
  const calls: string[] = [];
  const selects: Record<string, number> = {};
  let deleteFailures = 0;
  const tickets: string[] = [];

  function builder(table: string) {
    const filters: Array<(row: Row) => boolean> = [];
    const orders: string[] = [];
    let op: "select" | "insert" | "update" | "delete" = "select";
    let payload: Row = {};
    let returning = false;
    let single: "single" | "maybe" | null = null;

    const run = (): { data: unknown; error: DbError | null } => {
      const fail = (kind: keyof FakeOptions) =>
        options[kind] === table ? ({ data: null, error: { code: "XX000", message: `${kind} ${table}` } } as const) : null;
      const matching = () => tables[table]!.filter((row) => filters.every((test) => test(row)));

      if (op === "select") {
        const failure = fail("failSelect");
        if (failure) return failure;
        selects[table] = (selects[table] ?? 0) + 1;
        if (options.failSelectNth?.table === table && options.failSelectNth.nth === selects[table]) {
          return { data: null, error: { code: "XX000", message: `failSelectNth ${table}` } };
        }
        let rows = matching().map((row) => ({ ...row }));
        for (const key of [...orders].reverse()) {
          rows = rows.sort((a, b) => String(a[key] ?? "").localeCompare(String(b[key] ?? ""), "en", { numeric: true }));
        }
        if (single) return { data: rows[0] ?? null, error: null };
        return { data: rows, error: null };
      }
      if (op === "insert") {
        const failure = fail("failInsert");
        if (failure) return failure;
        if ((table === "products" || table === "technicians") && tables[table]!.some((row) => row.slug === payload.slug)) {
          return { data: null, error: { code: "23505", message: "duplicate key value violates unique constraint" } };
        }
        const defaults: Row =
          table === "technician_change_requests"
            ? {
                status: "pending",
                description_changed: false,
                new_description: null,
                phone_changed: false,
                new_phone: null,
                photo_change: "none",
                new_photo_path: null,
                created_at: "2026-12-31T00:00:00Z",
                updated_at: "2026-12-31T00:00:00Z",
              }
            : {};
        const row: Row = { id: nextId(), display_order: 0, ...defaults, ...payload };
        tables[table]!.push(row);
        calls.push(`insert ${table}`);
        return { data: single ? { id: row.id } : returning ? [{ id: row.id }] : null, error: null };
      }
      if (op === "update") {
        const failure = fail("failUpdate");
        if (failure) return failure;
        if ((table === "products" || table === "technicians") && payload.slug !== undefined) {
          const clash = tables[table]!.some(
            (row) => row.slug === payload.slug && !filters.every((test) => test(row)),
          );
          if (clash) return { data: null, error: { code: "23505", message: "duplicate key" } };
        }
        const rows = matching();
        for (const row of rows) Object.assign(row, payload);
        calls.push(`update ${table}`);
        return { data: returning ? rows.map((row) => ({ id: row.id })) : null, error: null };
      }
      const failure = fail("failDelete");
      if (failure && (options.failDeleteTimes === undefined || deleteFailures < options.failDeleteTimes)) {
        deleteFailures += 1;
        return failure;
      }
      const rows = matching();
      tables[table] = tables[table]!.filter((row) => !rows.includes(row));
      if (table === "products") {
        const ids = new Set(rows.map((row) => row.id));
        tables.product_images = tables.product_images!.filter((row) => !ids.has(row.product_id));
      }
      if (table === "technicians") {
        const ids = new Set(rows.map((row) => row.id));
        tables.technician_change_requests = tables.technician_change_requests!.filter(
          (row) => !ids.has(row.technician_id),
        );
      }
      calls.push(`delete ${table}`);
      return { data: returning ? rows.map((row) => ({ id: row.id })) : null, error: null };
    };

    const api = {
      select: () => {
        if (op !== "select") returning = true;
        return api;
      },
      insert: (value: Row) => ((op = "insert"), (payload = value), api),
      update: (value: Row) => ((op = "update"), (payload = value), api),
      delete: () => ((op = "delete"), api),
      eq: (column: string, value: unknown) => (filters.push((row) => row[column] === value), api),
      neq: (column: string, value: unknown) => (filters.push((row) => row[column] !== value), api),
      in: (column: string, values: unknown[]) => (filters.push((row) => values.includes(row[column])), api),
      order: (column: string) => (orders.push(column), api),
      single: () => ((single = "single"), api),
      maybeSingle: () => ((single = "maybe"), api),
      then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
        Promise.resolve(run()).then(resolve, reject),
    };
    return api;
  }

  const storage = {
    from: (bucket: string) => ({
      createSignedUploadUrl: async (path: string) => {
        calls.push(`storage.sign ${bucket}`);
        if (options.failSign) return { data: null, error: { message: "sign failed" } };
        tickets.push(path);
        return { data: { signedUrl: `https://storage.test/upload/${path}?token=t`, path, token: "ticket-token" }, error: null };
      },
      createSignedUrls: async (paths: string[]) => {
        calls.push(`storage.signUrls ${bucket}`);
        if (options.failSign) return { data: null, error: { message: "sign failed" } };
        return {
          data: paths.map((path) => ({
            path,
            signedUrl: stored.has(path) ? `https://storage.test/${bucket}/${path}` : null,
            error: stored.has(path) ? null : "Object not found",
          })),
          error: null,
        };
      },
      info: async (path: string) => {
        calls.push("storage.info");
        const found = stored.get(path);
        if (options.failInfo || !found) return { data: null, error: { message: "Object not found" } };
        return { data: { name: path, size: found.size }, error: null };
      },
      download: async (path: string) => {
        calls.push("storage.download");
        const found = stored.get(path);
        if (options.failDownload || !found) return { data: null, error: { message: "Object not found" } };
        return { data: new Blob([found.bytes as BlobPart]), error: null };
      },
      list: async (prefix: string) => {
        calls.push(`storage.list ${prefix}`);
        if (options.failList) return { data: null, error: { message: "list failed" } };
        const entries = [...stored.keys()]
          .filter((key) => key.startsWith(`${prefix}/`) && !key.slice(prefix.length + 1).includes("/"))
          .map((key) => ({ name: key.slice(prefix.length + 1), id: `obj-${key}` }));
        return { data: entries, error: null };
      },
      remove: async (paths: string[]) => {
        calls.push(`storage.remove ${paths.length}`);
        if (options.failRemove) return { data: null, error: { message: "remove failed" } };
        for (const path of paths) stored.delete(path);
        return { data: [], error: null };
      },
    }),
  };

  const accounts = (options.accounts ?? []).map((account) => ({
    confirmed: true,
    role: "customer",
    isActive: true,
    ...account,
  }));

  /** Mirrors private.link_technician_by_email in the pending-link migration. */
  type LinkOutcome =
    | { status: "linked" | "pending" | "none"; error: null }
    | { status: null; error: { code: string; message: string } };
  function linkTechnician(technician: Row, rawEmail: unknown): LinkOutcome {
    const email =
      typeof rawEmail === "string" && rawEmail.trim() ? rawEmail.trim().toLowerCase() : null;
    const fail = (code: string, message: string): LinkOutcome => ({
      status: null,
      error: { code, message },
    });
    if (technician.profile_id) {
      const linked = accounts.find((account) => account.id === technician.profile_id);
      if (email && linked && linked.email.toLowerCase() === email) return { status: "linked", error: null };
      return fail("23505", "technician_already_linked");
    }
    if (!email) {
      technician.pending_email = null;
      return { status: "none", error: null };
    }
    if (
      tables.technicians!.some(
        (row) => row.id !== technician.id && row.pending_email === email,
      )
    ) {
      return fail("23505", "pending_email_taken");
    }
    const account = accounts.find((item) => item.email.toLowerCase() === email);
    if (!account || !account.confirmed) {
      technician.pending_email = email;
      return { status: "pending", error: null };
    }
    if (account.id === options.actorId) return fail("42501", "cannot_modify_self");
    if (account.role === "owner") return fail("42501", "cannot_modify_owner");
    if (account.role === "admin") return fail("42501", "account_is_admin");
    if (!account.isActive) return fail("42501", "account_inactive");
    if (
      tables.technicians!.some(
        (row) => row.id !== technician.id && row.profile_id === account.id,
      )
    ) {
      return fail("23505", "account_already_linked");
    }
    account.role = "technician";
    account.isActive = true;
    technician.profile_id = account.id;
    technician.pending_email = null;
    return { status: "linked", error: null };
  }

  /** Mirrors the technician link RPCs and approve/reject_technician_change. */
  async function rpc(fn: string, args: Record<string, unknown> = {}) {
    calls.push(`rpc ${fn}`);
    if (
      options.failLinkRpc &&
      (fn === "create_technician_with_account_link" || fn === "set_technician_account_email")
    ) {
      return { data: null, error: options.failLinkRpc };
    }
    if (fn === "list_technician_account_links") {
      return {
        data: tables.technicians!
          .filter((row) => row.profile_id || row.pending_email)
          .map((row) => ({
            technician_id: row.id,
            link_status: row.profile_id ? "linked" : "pending",
            email: row.profile_id
              ? (accounts.find((account) => account.id === row.profile_id)?.email.toLowerCase() ??
                null)
              : row.pending_email,
          })),
        error: null,
      };
    }
    if (fn === "create_technician_with_account_link") {
      if (options.failInsert === "technicians") {
        return { data: null, error: { code: "XX000", message: "failInsert technicians" } };
      }
      if (tables.technicians!.some((row) => row.slug === args.p_slug)) {
        return {
          data: null,
          error: {
            code: "23505",
            message: 'duplicate key value violates unique constraint "technicians_slug_key"',
          },
        };
      }
      const row: Row = {
        id: nextId(),
        name: args.p_name,
        slug: args.p_slug,
        phone: args.p_phone,
        whatsapp: args.p_whatsapp,
        description: args.p_description,
        specialties: args.p_specialties,
        service_areas: args.p_service_areas,
        is_active: true,
        is_published: args.p_is_published,
        sort_order: 0,
        profile_id: null,
        pending_email: null,
      };
      const linked = linkTechnician(row, args.p_email);
      if (linked.error) return { data: null, error: linked.error }; // atomic: no record kept
      tables.technicians!.push(row);
      calls.push("insert technicians");
      return { data: [{ technician_id: row.id, link_status: linked.status }], error: null };
    }
    if (fn === "set_technician_account_email") {
      const technician = tables.technicians!.find((row) => row.id === args.p_technician_id);
      if (!technician) return { data: null, error: { code: "P0002", message: "technician_not_found" } };
      const linked = linkTechnician(technician, args.p_email);
      if (linked.error) return { data: null, error: linked.error };
      return {
        data: [{ technician_id: technician.id, link_status: linked.status }],
        error: null,
      };
    }
    if (options.failReview) return { data: null, error: options.failReview };
    const request = tables.technician_change_requests!.find((row) => row.id === args.request_id);
    if (!request) return { data: null, error: { code: "P0002", message: "change_request_not_found" } };
    if (request.status !== "pending") {
      return { data: null, error: { code: "23505", message: "change_request_not_pending" } };
    }
    const technician = tables.technicians!.find((row) => row.id === request.technician_id);
    if (fn === "approve_technician_change") {
      if (!technician) return { data: null, error: { code: "P0002", message: "change_request_not_found" } };
      const previousPhoto = (technician.photo_path as string | null) ?? null;
      if (request.description_changed) technician.description = request.new_description;
      if (request.phone_changed) technician.phone = request.new_phone;
      if (request.photo_change === "replace") technician.photo_path = request.new_photo_path;
      if (request.photo_change === "remove") technician.photo_path = null;
      request.status = "approved";
      const obsolete =
        (request.photo_change === "replace" || request.photo_change === "remove") &&
        previousPhoto &&
        previousPhoto !== request.new_photo_path
          ? previousPhoto
          : null;
      return {
        data: [{ technician_id: request.technician_id, obsolete_photo_path: obsolete }],
        error: null,
      };
    }
    if (fn === "reject_technician_change") {
      request.status = "rejected";
      return {
        data: [{ technician_id: request.technician_id, obsolete_photo_path: request.new_photo_path ?? null }],
        error: null,
      };
    }
    return { data: null, error: { code: "42883", message: `unknown function ${fn}` } };
  }

  return {
    // The service only needs these members of the real client.
    db: { from: builder, storage, rpc } as never,
    tables,
    accounts,
    objects,
    calls,
    tickets,
  };
}

export const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
export const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
export const GIF = Uint8Array.from(Buffer.from("GIF89a\u0001\u0000\u0001\u0000"));
export const TEXT = Uint8Array.from(Buffer.from("<script>alert(1)</script>"));
