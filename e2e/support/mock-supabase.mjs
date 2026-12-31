// Local stand-in for the parts of Supabase Auth and the Data API that the site
// uses. It never talks to the network and holds no real data or credentials.
// Run by Playwright (see playwright.config.ts); tests steer it through
// /__control/* endpoints.
//
// It signs real JWTs (ES256 with a published JWKS, or HS256) so the app's
// signature checks are genuinely exercised, and it emulates the RLS rule that a
// user reads only their own profile (admins may read any).
import crypto from "node:crypto";
import http from "node:http";

const PORT = Number(process.env.MOCK_PORT ?? 54399);
const API_KEY = process.env.MOCK_API_KEY ?? "sb_publishable_e2e_mock_key";
const KID = "mock-key-1";
const HS_SECRET = crypto.randomBytes(32);
const signingKey = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
const rogueKey = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });

const b64u = (value) => Buffer.from(value).toString("base64url");
const now = () => Math.floor(Date.now() / 1000);

function freshState() {
  return {
    config: { alg: "ES256", ttl: 3600, ttlOnce: undefined, profileError: false, rejectRefresh: false, captchaRequired: false },
    users: new Map(), // email -> { id, email, password, profile|null }
    refreshTokens: new Map(), // token -> userId
    lastCaptchaToken: null, // what the last password sign-in carried as captcha_token
    catalog: {
      categories: [
        { id: "00000000-0000-4000-8000-00000000c001", name: "قسم receivers", slug: "receivers", is_active: true, display_order: 1 },
        { id: "00000000-0000-4000-8000-00000000c002", name: "قسم remotes", slug: "remotes", is_active: true, display_order: 2 },
        { id: "00000000-0000-4000-8000-00000000c003", name: "قسم screens", slug: "screens", is_active: true, display_order: 3 },
        { id: "00000000-0000-4000-8000-00000000c004", name: "قسم dishes", slug: "dishes", is_active: true, display_order: 4 },
        { id: "00000000-0000-4000-8000-00000000c005", name: "قسم accessories", slug: "accessories", is_active: true, display_order: 5 },
      ],
      products: [],
      images: [], // product_images rows
      technicians: [],
      changeRequests: [],
    },
    objects: new Map(), // storage path -> { bytes, type }
    tickets: new Map(), // upload token -> { path, used }
    writes: { products: 0, technicians: 0, images: 0, uploads: 0, removals: 0, denied: 0, tickets: 0 },
    stats: { password: 0, refresh: 0, user: 0, logout: 0, profile: 0, categories: 0, products: 0, jwks: 0, badApiKey: 0 },
  };
}
let state = freshState();

function sign(payload, { rogue = false, alg = state.config.alg } = {}) {
  const header = alg === "ES256" ? { alg, typ: "JWT", kid: KID } : { alg, typ: "JWT" };
  const data = `${b64u(JSON.stringify(header))}.${b64u(JSON.stringify(payload))}`;
  const signature =
    alg === "ES256"
      ? crypto.sign("sha256", Buffer.from(data), {
          key: (rogue ? rogueKey : signingKey).privateKey,
          dsaEncoding: "ieee-p1363",
        })
      : crypto.createHmac("sha256", rogue ? crypto.randomBytes(32) : HS_SECRET).update(data).digest();
  return `${data}.${b64u(signature)}`;
}

function verify(token) {
  const [h, p, s] = String(token ?? "").split(".");
  if (!h || !p || !s) return null;
  try {
    const header = JSON.parse(Buffer.from(h, "base64url").toString());
    const payload = JSON.parse(Buffer.from(p, "base64url").toString());
    if (header.alg !== state.config.alg) return null;
    const data = Buffer.from(`${h}.${p}`);
    const signature = Buffer.from(s, "base64url");
    const valid =
      header.alg === "ES256"
        ? crypto.verify("sha256", data, { key: signingKey.publicKey, dsaEncoding: "ieee-p1363" }, signature)
        : crypto.timingSafeEqual(crypto.createHmac("sha256", HS_SECRET).update(data).digest(), signature);
    return valid && payload.exp > now() ? payload : null;
  } catch {
    return null;
  }
}

function claimsFor(user, ttl) {
  const issued = now();
  return {
    iss: `http://127.0.0.1:${PORT}/auth/v1`,
    aud: "authenticated",
    sub: user.id,
    role: "authenticated",
    email: user.email,
    iat: issued,
    exp: issued + ttl,
    session_id: crypto.randomUUID(),
    is_anonymous: false,
    app_metadata: { provider: "email" },
    user_metadata: {},
  };
}

const publicUser = (user) => ({
  id: user.id,
  aud: "authenticated",
  role: "authenticated",
  email: user.email,
  email_confirmed_at: "2026-12-01T00:00:00Z",
  app_metadata: { provider: "email" },
  user_metadata: {},
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
});

function issueSession(user) {
  // `ttlOnce` shortens only the next session (the login), so a test can make a
  // token near its expiry without every refreshed token being short-lived too.
  const ttl = state.config.ttlOnce ?? state.config.ttl;
  state.config.ttlOnce = undefined;
  const claims = claimsFor(user, ttl);
  const refresh = crypto.randomBytes(12).toString("hex");
  state.refreshTokens.set(refresh, user.id);
  return {
    access_token: sign(claims),
    token_type: "bearer",
    expires_in: ttl,
    expires_at: claims.exp,
    refresh_token: refresh,
    user: publicUser(user),
  };
}

const authError = (res, status, code, msg) =>
  send(res, status, { code: status, error_code: code, msg });

function send(res, status, body) {
  const text = body === undefined ? "" : JSON.stringify(body);
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store", "access-control-allow-origin": "*" });
  res.end(text);
}

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString();
  return text ? JSON.parse(text) : {};
}

const bearer = (req) => /^Bearer (.+)$/.exec(req.headers.authorization ?? "")?.[1];


const PRODUCT_FIELDS = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const AVAILABILITY = ["in_stock", "out_of_stock", "on_request"];

function callerUser(req) {
  const claims = verify(bearer(req));
  return claims ? [...state.users.values()].find((candidate) => candidate.id === claims.sub) : undefined;
}
function isActiveAdmin(req) {
  const caller = callerUser(req);
  return Boolean(["admin", "owner"].includes(caller?.profile?.role) && caller.profile.is_active);
}
function isActiveTechnician(req) {
  const caller = callerUser(req);
  return Boolean(caller?.profile?.role === "technician" && caller.profile.is_active);
}
function isActiveOwner(req) {
  const caller = callerUser(req);
  return Boolean(caller?.profile?.role === "owner" && caller.profile.is_active);
}
const publishedProduct = (id) => state.catalog.products.some((row) => row.id === id && row.is_published);

const fail = (status, code, message) => ({ status, body: { code, message } });
function checkProduct(row, selfId) {
  if (typeof row.name !== "string" || row.name.trim() === "") return fail(400, "23514", "products_name_check");
  if (typeof row.slug !== "string" || !PRODUCT_FIELDS.test(row.slug)) return fail(400, "23514", "products_slug_check");
  if (row.price !== null && row.price !== undefined && (!Number.isInteger(row.price) || row.price < 0)) return fail(400, "23514", "products_price_check");
  if (!AVAILABILITY.includes(row.availability_status ?? "on_request")) return fail(400, "22P02", "invalid input value for enum product_availability");
  if (!state.catalog.categories.some((category) => category.id === row.category_id)) return fail(409, "23503", "products_category_id_fkey");
  if (state.catalog.products.some((other) => other.slug === row.slug && other.id !== selfId)) return fail(409, "23505", "duplicate key value violates unique constraint \"products_slug_key\"");
  return null;
}
const MOBILE = /^01[0125][0-9]{8}$/;
const tagsOk = (list) =>
  Array.isArray(list) && list.length >= 1 && list.length <= 10 && list.every((item) => typeof item === "string" && item === item.trim() && item.length >= 1 && item.length <= 60);
function checkTechnician(row, selfId) {
  if (typeof row.name !== "string" || row.name.trim() === "" || row.name !== row.name.trim() || row.name.length > 100) return fail(400, "23514", "technicians_name_check");
  if (typeof row.slug !== "string" || !PRODUCT_FIELDS.test(row.slug) || row.slug.length > 80) return fail(400, "23514", "technicians_slug_check");
  if (typeof row.phone !== "string" || !MOBILE.test(row.phone)) return fail(400, "23514", "technicians_phone_check");
  if (row.whatsapp !== null && row.whatsapp !== undefined && !MOBILE.test(row.whatsapp)) return fail(400, "23514", "technicians_whatsapp_check");
  if (!tagsOk(row.specialties)) return fail(400, "23514", "technicians_specialties_check");
  if (!tagsOk(row.service_areas)) return fail(400, "23514", "technicians_service_areas_check");
  if (!Number.isInteger(row.sort_order ?? 0) || (row.sort_order ?? 0) < 0 || (row.sort_order ?? 0) > 9999) return fail(400, "23514", "technicians_sort_order_check");
  if (state.catalog.technicians.some((other) => other.slug === row.slug && other.id !== selfId)) return fail(409, "23505", "duplicate key value violates unique constraint \"technicians_slug_key\"");
  return null;
}
/** `failStorage` may hold several switches, comma-separated. */
function failing(kind) {
  return String(state.config.failStorage ?? "").split(",").includes(kind);
}
function checkImage(row) {
  if (!state.catalog.products.some((product) => product.id === row.product_id)) return fail(409, "23503", "product_images_product_id_fkey");
  if (typeof row.storage_path !== "string" || !row.storage_path.startsWith(row.product_id + "/")) return fail(400, "23514", "product_images_folder_check");
  if (failing("image-row")) return fail(500, "XX000", "forced failure");
  return null;
}

/** Filters, ordering and paging the way supabase-js encodes them in the query string. */
function applyQuery(rows, url, req, { paginate = true } = {}) {
  let out = [...rows];
  for (const [key, value] of url.searchParams) {
    if (["select", "order", "limit", "offset", "on_conflict", "columns"].includes(key)) continue;
    const [, op, arg] = /^(eq|neq|ilike|in)\.(.*)$/s.exec(value) ?? [];
    if (op === "eq") out = out.filter((row) => String(row[key]) === arg);
    else if (op === "neq") out = out.filter((row) => String(row[key]) !== arg);
    else if (op === "ilike") {
      const regex = new RegExp("^" + arg.replace(/\\(.)/g, "$1").replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*") + "$", "i");
      out = out.filter((row) => regex.test(String(row[key] ?? "")));
    } else if (op === "in") {
      const list = arg.replace(/^\(|\)$/g, "").split(",").map((item) => item.replace(/^"|"$/g, ""));
      out = out.filter((row) => list.includes(String(row[key])));
    }
  }
  const order = (url.searchParams.get("order") ?? "").split(",").filter(Boolean);
  out.sort((a, b) => {
    for (const spec of order) {
      const [column, direction] = spec.split(".");
      const x = a[column] ?? "";
      const y = b[column] ?? "";
      if (x === y) continue;
      return (x < y ? -1 : 1) * (direction === "desc" ? -1 : 1);
    }
    return 0;
  });
  if (!paginate) return out;
  const offset = Number(url.searchParams.get("offset") ?? 0);
  const limit = url.searchParams.get("limit");
  return limit === null ? out.slice(offset) : out.slice(offset, offset + Number(limit));
}

function pick(row, url) {
  const select = url.searchParams.get("select");
  if (!select || select === "*") return row;
  return Object.fromEntries(select.split(",").map((column) => column.trim()).filter((column) => column in row).map((column) => [column, row[column]]));
}

function respondRows(res, req, rows, url) {
  const shaped = rows.map((row) => pick(row, url));
  const headers = { "content-type": "application/json", "cache-control": "no-store" };
  if (/count=exact/.test(req.headers.prefer ?? "")) {
    const total = applyQuery(state.catalog.products, new URL(url.href.replace(/[?&](offset|limit)=[^&]*/g, "")), req, { paginate: false }).length;
    headers["content-range"] = `${rows.length ? "0-" + (rows.length - 1) : "*"}/${total}`;
  }
  if (/vnd\.pgrst\.object/.test(req.headers.accept ?? "")) {
    if (shaped.length !== 1) {
      res.writeHead(406, headers);
      return res.end(JSON.stringify({ code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned" }));
    }
    res.writeHead(200, headers);
    return res.end(JSON.stringify(shaped[0]));
  }
  res.writeHead(200, headers);
  return res.end(JSON.stringify(shaped));
}

function respondWrite(res, req, rows, url) {
  if (!/return=representation/.test(req.headers.prefer ?? "")) {
    res.writeHead(204);
    return res.end();
  }
  return respondRows(res, { headers: { ...req.headers, prefer: "" } }, rows, url);
}

async function handle(req, res) {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const path = url.pathname;

  // The browser sends pictures straight here (like it does to Supabase), so answer CORS preflights.
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
      "access-control-allow-headers": req.headers["access-control-request-headers"] ?? "*",
      "access-control-max-age": "60",
    });
    return res.end();
  }

  // ---- test control ----------------------------------------------------------
  if (path === "/__control/health") return send(res, 200, { ok: true });
  if (path === "/__control/stats") return send(res, 200, state.stats);
  if (path === "/__control/last-captcha") return send(res, 200, { token: state.lastCaptchaToken });
  if (path === "/__control/catalog") {
    return send(res, 200, {
      products: state.catalog.products,
      technicians: state.catalog.technicians,
      changeRequests: state.catalog.changeRequests,
      images: state.catalog.images,
      objects: [...state.objects.keys()],
      tickets: [...state.tickets.values()],
      writes: state.writes,
    });
  }
  if (path === "/__control/products") {
    const row = { id: crypto.randomUUID(), description: null, price: null, availability_status: "on_request", is_published: false, ...(await readJson(req)) };
    row.created_at = row.updated_at = new Date().toISOString();
    state.catalog.products.push(row);
    return send(res, 200, row);
  }
  if (path === "/__control/technicians") {
    const row = {
      id: crypto.randomUUID(), description: null, whatsapp: null, is_published: false, is_active: true, sort_order: 0,
      photo_path: null, profile_id: null,
      specialties: ["استقبال القنوات"], service_areas: ["القاهرة"], phone: "01012345678", ...(await readJson(req)),
    };
    row.created_at = row.updated_at = new Date().toISOString();
    state.catalog.technicians.push(row);
    return send(res, 200, row);
  }
  if (path === "/__control/images") {
    // Seeds a picture row (and, unless told otherwise, its file) the way an older phase would have left it.
    const { store = true, ...row } = await readJson(req);
    state.catalog.images.push({ id: crypto.randomUUID(), alt_text: "legacy", display_order: 0, created_at: new Date().toISOString(), ...row });
    if (store) state.objects.set(row.storage_path, { bytes: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64"), type: "image/png" });
    return send(res, 200, { ok: true });
  }
  if (path === "/__control/fail-storage") {
    state.config.failStorage = (await readJson(req)).on ?? null;
    return send(res, 200, { ok: true });
  }
  if (path === "/__control/reset") {
    state = freshState();
    return send(res, 200, { ok: true });
  }
  if (path === "/__control/config") {
    Object.assign(state.config, await readJson(req));
    return send(res, 200, state.config);
  }
  if (path === "/__control/users") {
    const { email, password, role = "customer", is_active = true, full_name = null, profile = true } =
      await readJson(req);
    const id = crypto.randomUUID();
    state.users.set(email, {
      id,
      email,
      password,
      profile: profile ? { full_name, role, is_active } : null,
    });
    return send(res, 200, { id });
  }
  if (path === "/__control/profile") {
    const { email, ...changes } = await readJson(req);
    const user = state.users.get(email);
    if (!user?.profile) return send(res, 404, { error: "no such profile" });
    Object.assign(user.profile, changes);
    return send(res, 200, { ok: true });
  }
  if (path === "/__control/accounts") {
    return send(res, 200, [...state.users.values()].map((user) => ({
      id: user.id, email: user.email,
      role: user.profile?.role ?? null, is_active: user.profile?.is_active ?? null,
    })));
  }
  if (path === "/__control/revoke-refresh-tokens") {
    state.refreshTokens.clear();
    return send(res, 200, { ok: true });
  }
  if (path === "/__control/forge") {
    // A token with perfect claims, signed by a key the server never published.
    const { email, ttl = 3600 } = await readJson(req);
    const user = state.users.get(email);
    if (!user) return send(res, 404, { error: "unknown user" });
    return send(res, 200, { token: sign(claimsFor(user, ttl), { rogue: true }), user: publicUser(user) });
  }

  // ---- Auth API --------------------------------------------------------------
  if (path.startsWith("/auth/v1/") || path.startsWith("/rest/v1/")) {
    if (req.headers.apikey !== API_KEY) {
      state.stats.badApiKey++;
      return send(res, 401, { message: "Invalid API key" });
    }
  }

  if (path === "/auth/v1/.well-known/jwks.json") {
    state.stats.jwks++;
    const jwk = signingKey.publicKey.export({ format: "jwk" });
    return send(res, 200, { keys: [{ ...jwk, kid: KID, alg: "ES256", use: "sig", key_ops: ["verify"] }] });
  }

  if (path === "/auth/v1/token" && req.method === "POST") {
    const body = await readJson(req);
    const grant = url.searchParams.get("grant_type");
    if (grant === "password") {
      state.stats.password++;
      const captchaToken = body.gotrue_meta_security?.captcha_token ?? null;
      state.lastCaptchaToken = captchaToken;
      // Supabase Attack Protection: a CAPTCHA is required, and a rejected token is
      // answered like an expired or already used one.
      if (state.config.captchaRequired && (!captchaToken || captchaToken === "stub-rejected-token")) {
        return authError(res, 400, "captcha_failed", "captcha protection: request disallowed (no captcha_token found)");
      }
      const user = state.users.get(String(body.email ?? "").toLowerCase()) ?? state.users.get(body.email);
      if (!user || user.password !== body.password) {
        return authError(res, 400, "invalid_credentials", "Invalid login credentials");
      }
      return send(res, 200, issueSession(user));
    }
    if (grant === "refresh_token") {
      if (state.config.rejectRefresh) {
        return authError(res, 400, "refresh_token_not_found", "Invalid Refresh Token: Refresh Token Not Found");
      }
      const userId = state.refreshTokens.get(body.refresh_token);
      const user = [...state.users.values()].find((candidate) => candidate.id === userId);
      if (!user) {
        return authError(res, 400, "refresh_token_not_found", "Invalid Refresh Token: Refresh Token Not Found");
      }
      state.stats.refresh++;
      state.refreshTokens.delete(body.refresh_token); // rotation
      return send(res, 200, issueSession(user));
    }
    return authError(res, 400, "validation_failed", "Unsupported grant type");
  }

  if (path === "/auth/v1/user" && req.method === "GET") {
    state.stats.user++;
    const claims = verify(bearer(req));
    const user = claims && [...state.users.values()].find((candidate) => candidate.id === claims.sub);
    return user ? send(res, 200, publicUser(user)) : authError(res, 401, "bad_jwt", "invalid JWT");
  }

  if (path === "/auth/v1/logout" && req.method === "POST") {
    state.stats.logout++;
    const claims = verify(bearer(req));
    if (!claims) return authError(res, 401, "bad_jwt", "invalid JWT");
    for (const [token, userId] of state.refreshTokens) {
      if (userId === claims.sub) state.refreshTokens.delete(token);
    }
    res.writeHead(204);
    return res.end();
  }

  // ---- Catalog Data API: a small PostgREST, with the RLS rules emulated --------
  // Constraints mirror the real schema (the real ones are tested with pgTAP); this
  // exists so the site can be exercised end to end without a Supabase project.
  if (path === "/rest/v1/categories" && req.method === "GET") {
    state.stats.categories++;
    const rows = applyQuery(state.catalog.categories, url, req);
    return respondRows(res, req, rows, url);
  }

  if (path === "/rest/v1/technicians") {
    const table = state.catalog.technicians;
    const admin = isActiveAdmin(req);
    const caller = callerUser(req);
    if (req.method === "GET") {
      const visible = table.filter(
        (row) =>
          admin ||
          (row.is_published && row.is_active) ||
          (isActiveTechnician(req) && row.profile_id === caller.id),
      );
      return respondRows(res, req, applyQuery(visible, url, req), url);
    }
    if (!admin && req.method !== "PATCH") {
      state.writes.denied++;
      return send(res, 403, { code: "42501", message: "permission denied for table technicians" });
    }
    if (!admin && req.method === "PATCH") {
      // No direct self-edits: a technician proposes changes for the owner to
      // approve, so an update through the API matches no rows.
      await readJson(req);
      return respondWrite(res, req, [], url);
    }
    if (failing("technician-write")) return send(res, 500, { code: "XX000", message: "forced failure" });
    if (req.method === "POST") {
      const body = await readJson(req);
      const error = checkTechnician({ sort_order: 0, ...body }, null);
      if (error) return send(res, error.status, error.body);
      const stamp = new Date().toISOString();
      const row = { id: crypto.randomUUID(), created_at: stamp, updated_at: stamp, description: null, whatsapp: null, is_published: false, is_active: true, sort_order: 0, ...body };
      table.push(row);
      state.writes.technicians++;
      return respondWrite(res, req, [row], url);
    }
    if (req.method === "PATCH" || req.method === "DELETE") {
      const matching = applyQuery(table, url, req, { paginate: false });
      if (req.method === "PATCH") {
        const changes = await readJson(req);
        for (const row of matching) {
          const error = checkTechnician({ ...row, ...changes }, row.id);
          if (error) return send(res, error.status, error.body);
        }
        for (const row of matching) Object.assign(row, changes, { updated_at: new Date().toISOString() });
        state.writes.technicians++;
      } else {
        for (const row of matching) {
          table.splice(table.indexOf(row), 1);
          state.catalog.changeRequests = state.catalog.changeRequests.filter(
            (request) => request.technician_id !== row.id,
          );
        }
        state.writes.technicians++;
      }
      return respondWrite(res, req, matching, url);
    }
  }

  // ---- Technician change requests: technician proposes, owner reviews -------
  if (path === "/rest/v1/technician_change_requests") {
    const table = state.catalog.changeRequests;
    const caller = callerUser(req);
    const ownRecord = caller
      ? state.catalog.technicians.find((row) => row.profile_id === caller.id)
      : undefined;
    const isOwn = (row) =>
      isActiveTechnician(req) && row.requested_by === caller?.id && row.technician_id === ownRecord?.id;
    if (req.method === "GET") {
      const visible = table.filter((row) => isActiveOwner(req) || isOwn(row));
      return respondRows(res, req, applyQuery(visible, url, req), url);
    }
    if (req.method === "POST") {
      const body = await readJson(req);
      if (!isActiveTechnician(req) || body.requested_by !== caller?.id || body.technician_id !== ownRecord?.id) {
        state.writes.denied++;
        return send(res, 403, { code: "42501", message: "permission denied for table technician_change_requests" });
      }
      if (table.some((row) => row.technician_id === body.technician_id && row.status === "pending")) {
        return send(res, 409, { code: "23505", message: "technician_change_requests_one_pending_idx" });
      }
      const stamp = new Date().toISOString();
      const row = {
        id: crypto.randomUUID(), status: "pending",
        description_changed: false, new_description: null,
        phone_changed: false, new_phone: null,
        photo_change: "none", new_photo_path: null,
        created_at: stamp, updated_at: stamp, reviewed_by: null, reviewed_at: null,
        ...body,
      };
      table.push(row);
      return respondWrite(res, req, [row], url);
    }
    if (req.method === "PATCH" || req.method === "DELETE") {
      const matching = applyQuery(table, url, req, { paginate: false })
        .filter((row) => isOwn(row) && row.status === "pending");
      if (req.method === "PATCH") {
        const changes = await readJson(req);
        for (const row of matching) Object.assign(row, changes, { updated_at: new Date().toISOString() });
      } else {
        for (const row of matching) table.splice(table.indexOf(row), 1);
      }
      return respondWrite(res, req, matching, url);
    }
  }

  if (path === "/rest/v1/products" || path === "/rest/v1/product_images") {
    const isProducts = path.endsWith("/products");
    const table = isProducts ? state.catalog.products : state.catalog.images;
    const admin = isActiveAdmin(req);
    if (req.method === "GET") {
      if (isProducts) state.stats.products++;
      const visible = table.filter((row) => admin || (isProducts ? row.is_published : publishedProduct(row.product_id)));
      return respondRows(res, req, applyQuery(visible, url, req), url);
    }
    if (!admin) {
      state.writes.denied++;
      return send(res, 403, { code: "42501", message: `permission denied for table ${isProducts ? "products" : "product_images"}` });
    }
    if (req.method === "POST") {
      const body = await readJson(req);
      const error = isProducts ? checkProduct(body, null) : checkImage(body);
      if (error) return send(res, error.status, error.body);
      const stamp = new Date().toISOString();
      const row = { id: crypto.randomUUID(), created_at: stamp, ...(isProducts ? { updated_at: stamp, description: null, price: null, availability_status: "on_request", is_published: false } : { display_order: 0 }), ...body };
      table.push(row);
      state.writes[isProducts ? "products" : "images"]++;
      return respondWrite(res, req, [row], url);
    }
    if (req.method === "PATCH" || req.method === "DELETE") {
      const matching = applyQuery(table, url, req, { paginate: false });
      if (req.method === "PATCH") {
        const changes = await readJson(req);
        for (const row of matching) {
          const error = isProducts ? checkProduct({ ...row, ...changes }, row.id) : null;
          if (error) return send(res, error.status, error.body);
        }
        for (const row of matching) Object.assign(row, changes, isProducts ? { updated_at: new Date().toISOString() } : {});
        state.writes[isProducts ? "products" : "images"]++;
      } else {
        for (const row of matching) {
          table.splice(table.indexOf(row), 1);
          if (isProducts) state.catalog.images = state.catalog.images.filter((image) => image.product_id !== row.id);
        }
      }
      return respondWrite(res, req, matching, url);
    }
  }

  // ---- Storage API (private bucket "product-images") -----------------------------
  if (path.startsWith("/storage/v1/")) {
    const sub = path.slice("/storage/v1/".length);
    const bucket = "product-images/";
    // A signed link is its own credential (browsers send no API key for an <img>), like in Supabase.
    if (sub.startsWith("object/sign/" + bucket) && req.method === "GET") {
      const object = state.objects.get(decodeURIComponent(sub.slice(("object/sign/" + bucket).length)));
      if (!object || !url.searchParams.get("token")) return send(res, 404, { message: "Object not found" });
      res.writeHead(200, { "content-type": object.type, "cache-control": "no-store", "access-control-allow-origin": "*" });
      return res.end(object.bytes);
    }
    if (sub.startsWith("object/upload/sign/" + bucket) && req.method === "PUT") {
      if (req.headers.apikey !== API_KEY) return send(res, 401, { message: "Invalid API key" });
      const name = decodeURIComponent(sub.slice(("object/upload/sign/" + bucket).length));
      const ticket = state.tickets.get(url.searchParams.get("token") ?? "");
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = Buffer.concat(chunks);
      let aborted = false;
      res.on("close", () => { if (!res.writableEnded) aborted = true; });
      if (!ticket || ticket.path !== name) return send(res, 401, { statusCode: "401", error: "Unauthorized", message: "Invalid token" });
      if (ticket.used || state.objects.has(name)) return send(res, 409, { statusCode: "409", error: "Duplicate", message: "The resource already exists" });
      if (failing("upload")) return send(res, 500, { message: "storage down" });
      // multipart/form-data: the file is the part without a name (as storage-js builds it).
      const type = String(req.headers["content-type"] ?? "");
      const boundary = /boundary=(.+)$/.exec(type)?.[1];
      let bytes = body;
      let contentType = type;
      if (boundary) {
        for (const part of body.toString("latin1").split("--" + boundary)) {
          const split = part.indexOf("\r\n\r\n");
          if (split < 0) continue;
          const headers = part.slice(0, split);
          if (!/name=""/.test(headers) && !/filename=/.test(headers)) continue;
          contentType = /content-type:\s*([^\r\n]+)/i.exec(headers)?.[1] ?? "application/octet-stream";
          bytes = Buffer.from(part.slice(split + 4, part.length - 2), "latin1");
        }
      }
      // The bucket's own limits, enforced by Storage whatever the browser says.
      if (bytes.length > 5 * 1024 * 1024) return send(res, 413, { statusCode: "413", error: "Payload too large", message: "The object exceeded the maximum allowed size" });
      if (!["image/jpeg", "image/png", "image/webp"].includes(contentType)) return send(res, 415, { statusCode: "415", error: "invalid_mime_type", message: "mime type not supported" });
      if (state.config.uploadDelayMs) await new Promise((resolve) => setTimeout(resolve, state.config.uploadDelayMs));
      if (aborted) return;
      ticket.used = true;
      state.objects.set(name, { bytes, type: contentType });
      state.writes.uploads++;
      return send(res, 200, { Key: bucket + name });
    }
    if (req.headers.apikey !== API_KEY) return send(res, 401, { message: "Invalid API key" });
    if (!isActiveAdmin(req) && !(sub.startsWith("object/sign/product-images") && req.method === "POST")) {
      state.writes.denied++;
      return send(res, 403, { statusCode: "403", error: "Unauthorized", message: "new row violates row-level security policy" });
    }
    if (sub === "object/sign/product-images" && req.method === "POST") {
      const { paths = [] } = await readJson(req);
      return send(res, 200, paths.map((p) => {
        const known = state.objects.has(p) && (isActiveAdmin(req) || state.catalog.images.some((image) => image.storage_path === p && publishedProduct(image.product_id)));
        return known
          ? { path: p, signedURL: `/object/sign/product-images/${p}?token=mock`, error: null }
          : { path: p, signedURL: null, error: "Object not found" };
      }));
    }
    const looksLikeOwnPath = (name) =>
      /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/.test(name) && state.catalog.products.some((row) => row.id === name.split("/")[0]);

    // Step 1 (server): an active admin asks for a one-file upload token.
    if (sub.startsWith("object/upload/sign/" + bucket) && req.method === "POST") {
      const name = decodeURIComponent(sub.slice(("object/upload/sign/" + bucket).length));
      if (failing("sign")) return send(res, 500, { message: "storage down" });
      if (!looksLikeOwnPath(name)) return send(res, 403, { statusCode: "403", error: "Unauthorized", message: "new row violates row-level security policy" });
      const token = crypto.randomBytes(16).toString("hex");
      state.tickets.set(token, { path: name, used: false });
      state.writes.tickets++;
      return send(res, 200, { url: `/object/upload/sign/${bucket}${name}?token=${token}` });
    }
    // Step 2 (browser): the bytes arrive here with that token, not through the app.
    // Handled above the admin check below: the token is the credential, as in Supabase.
    if (sub === "object/product-images" && req.method === "DELETE") {
      if (failing("remove")) return send(res, 500, { message: "storage down" });
      const { prefixes = [] } = await readJson(req);
      for (const name of prefixes) state.objects.delete(name);
      state.writes.removals++;
      return send(res, 200, prefixes.map((name) => ({ name })));
    }
    // What the server reads back at step 3.
    if (sub.startsWith("object/info/" + bucket) && req.method === "GET") {
      const name = decodeURIComponent(sub.slice(("object/info/" + bucket).length));
      const object = state.objects.get(name);
      if (!object) return send(res, 404, { statusCode: "404", error: "not_found", message: "Object not found" });
      return send(res, 200, { id: name, name, size: object.bytes.length, content_type: object.type });
    }
    if (sub.startsWith("object/" + bucket) && req.method === "GET") {
      const object = state.objects.get(decodeURIComponent(sub.slice(("object/" + bucket).length)));
      if (!object) return send(res, 404, { statusCode: "404", error: "not_found", message: "Object not found" });
      res.writeHead(200, { "content-type": object.type, "access-control-allow-origin": "*" });
      return res.end(object.bytes);
    }
    if (sub === "object/list/product-images" && req.method === "POST") {
      const { prefix = "" } = await readJson(req);
      const base = prefix ? prefix + "/" : "";
      const names = [...state.objects.keys()].filter((key) => key.startsWith(base) && !key.slice(base.length).includes("/"));
      return send(res, 200, names.map((key) => ({ name: key.slice(base.length), id: key })));
    }
  }

  // ---- Account RPCs, with the owner/admin guards emulated --------------------
  if (path.startsWith("/rest/v1/rpc/") && req.method === "POST") {
    const claims = verify(bearer(req));
    const caller = claims && [...state.users.values()].find((candidate) => candidate.id === claims.sub);
    const isOwner = caller?.profile?.role === "owner" && caller.profile.is_active;
    const isAdmin = ["admin", "owner"].includes(caller?.profile?.role) && caller.profile.is_active;
    const fnName = path.slice("/rest/v1/rpc/".length);
    const adminFns = [
      "create_technician_with_account_link",
      "set_technician_account_email",
      "list_technician_account_links",
    ];
    if (adminFns.includes(fnName)) {
      if (!isAdmin) return send(res, 403, { code: "42501", message: "admin_required" });
    } else if (!isOwner) {
      return send(res, 403, { code: "42501", message: "owner_required" });
    }
    const body = await readJson(req);
    const row = (user) => {
      const linked = state.catalog.technicians.find((t) => t.profile_id === user.id);
      return {
        id: user.id, email: user.email, full_name: user.profile?.full_name ?? null,
        role: user.profile?.role, is_active: user.profile?.is_active,
        created_at: "2026-12-26T00:00:00Z",
        technician_id: linked?.id ?? null, technician_name: linked?.name ?? null,
      };
    };
    const unlink = (userId) => {
      for (const t of state.catalog.technicians) if (t.profile_id === userId) t.profile_id = null;
    };
    const fn = fnName;
    // Mirrors private.link_technician_by_email: link a confirmed account now,
    // save a pending email otherwise, refuse the shop's own accounts.
    const linkByEmail = (record, rawEmail) => {
      const email = String(rawEmail ?? "").trim().toLowerCase() || null;
      const fail = (status, code, message) => ({ status, code, message });
      if (record.profile_id) {
        const linked = [...state.users.values()].find((u) => u.id === record.profile_id);
        if (email && linked?.email.toLowerCase() === email) return { linkStatus: "linked" };
        return fail(409, "23505", "technician_already_linked");
      }
      if (!email) { record.pending_email = null; return { linkStatus: "none" }; }
      if (state.catalog.technicians.some((t) => t.id !== record.id && t.pending_email === email))
        return fail(409, "23505", "pending_email_taken");
      const target = [...state.users.values()]
        .find((u) => u.email.toLowerCase() === email);
      if (!target) { record.pending_email = email; return { linkStatus: "pending" }; }
      if (target.id === caller.id) return fail(403, "42501", "cannot_modify_self");
      if (target.profile?.role === "owner") return fail(403, "42501", "cannot_modify_owner");
      if (target.profile?.role === "admin") return fail(403, "42501", "account_is_admin");
      if (target.profile && !target.profile.is_active) return fail(403, "42501", "account_inactive");
      const existing = state.catalog.technicians.find((t) => t.profile_id === target.id);
      if (existing && existing.id !== record.id)
        return fail(409, "23505", "account_already_linked");
      target.profile = { full_name: target.profile?.full_name ?? null, role: "technician", is_active: true };
      record.profile_id = target.id;
      record.pending_email = null;
      return { linkStatus: "linked" };
    };
    if (fn === "list_technician_account_links") {
      return send(res, 200, state.catalog.technicians
        .filter((t) => t.profile_id || t.pending_email)
        .map((t) => ({
          technician_id: t.id,
          link_status: t.profile_id ? "linked" : "pending",
          email: t.profile_id
            ? ([...state.users.values()].find((u) => u.id === t.profile_id)?.email.toLowerCase() ?? null)
            : t.pending_email,
        })));
    }
    if (fn === "create_technician_with_account_link") {
      if (state.catalog.technicians.some((t) => t.slug === body.p_slug))
        return send(res, 409, { code: "23505", message: 'duplicate key value violates unique constraint "technicians_slug_key"' });
      const record = {
        id: crypto.randomUUID(),
        name: body.p_name, slug: body.p_slug, phone: body.p_phone,
        whatsapp: body.p_whatsapp, description: body.p_description,
        specialties: body.p_specialties, service_areas: body.p_service_areas,
        is_active: true, is_published: body.p_is_published, sort_order: 0,
        photo_path: null, profile_id: null, pending_email: null,
        created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
      };
      const linked = linkByEmail(record, body.p_email);
      if (linked.message) return send(res, linked.status, { code: linked.code, message: linked.message });
      state.catalog.technicians.push(record);
      state.writes.technicians++;
      return send(res, 200, [{ technician_id: record.id, link_status: linked.linkStatus }]);
    }
    if (fn === "set_technician_account_email") {
      const record = state.catalog.technicians.find((t) => t.id === body.p_technician_id);
      if (!record) return send(res, 404, { code: "P0002", message: "technician_not_found" });
      const linked = linkByEmail(record, body.p_email);
      if (linked.message) return send(res, linked.status, { code: linked.code, message: linked.message });
      return send(res, 200, [{ technician_id: record.id, link_status: linked.linkStatus }]);
    }
    if (fn === "approve_technician_change" || fn === "reject_technician_change") {
      const request = state.catalog.changeRequests.find((row) => row.id === body.request_id);
      if (!request) return send(res, 404, { code: "P0002", message: "change_request_not_found" });
      if (request.status !== "pending")
        return send(res, 409, { code: "23505", message: "change_request_not_pending" });
      const record = state.catalog.technicians.find((row) => row.id === request.technician_id);
      let obsolete = null;
      if (fn === "approve_technician_change") {
        if (!record) return send(res, 404, { code: "P0002", message: "change_request_not_found" });
        const previous = record.photo_path ?? null;
        if (request.description_changed) record.description = request.new_description;
        if (request.phone_changed) record.phone = request.new_phone;
        if (request.photo_change === "replace") record.photo_path = request.new_photo_path;
        if (request.photo_change === "remove") record.photo_path = null;
        request.status = "approved";
        obsolete =
          (request.photo_change === "replace" || request.photo_change === "remove") &&
          previous && previous !== request.new_photo_path ? previous : null;
      } else {
        request.status = "rejected";
        obsolete = request.new_photo_path ?? null;
      }
      request.reviewed_by = caller.id;
      request.reviewed_at = new Date().toISOString();
      return send(res, 200, [{ technician_id: request.technician_id, obsolete_photo_path: obsolete }]);
    }
    if (fn === "list_accounts") {
      const rank = { owner: 0, admin: 1, technician: 2 };
      return send(res, 200, [...state.users.values()].filter((u) => u.profile)
        .sort((a, b) => (rank[a.profile.role] ?? 3) - (rank[b.profile.role] ?? 3)).map(row));
    }
    if (fn === "grant_admin_by_email") {
      const target = [...state.users.values()]
        .find((u) => u.email.toLowerCase() === String(body.target_email ?? "").trim().toLowerCase());
      if (!target) return send(res, 404, { code: "P0002", message: "account_not_found" });
      if (target.id === caller.id) return send(res, 403, { code: "42501", message: "cannot_modify_self" });
      if (target.profile?.role === "owner") return send(res, 403, { code: "42501", message: "cannot_modify_owner" });
      if (target.profile && !target.profile.is_active) return send(res, 403, { code: "42501", message: "account_inactive" });
      target.profile = { full_name: target.profile?.full_name ?? null, role: "admin", is_active: true };
      unlink(target.id);
      for (const t of state.catalog.technicians)
        if (t.pending_email === target.email.toLowerCase()) t.pending_email = null;
      return send(res, 200, [row(target)]);
    }
    if (fn === "grant_technician_by_email") {
      const record = state.catalog.technicians.find((t) => t.id === body.target_technician_id);
      if (!record) return send(res, 404, { code: "P0002", message: "technician_not_found" });
      const target = [...state.users.values()]
        .find((u) => u.email.toLowerCase() === String(body.target_email ?? "").trim().toLowerCase());
      if (!target) return send(res, 404, { code: "P0002", message: "account_not_found" });
      if (target.id === caller.id) return send(res, 403, { code: "42501", message: "cannot_modify_self" });
      if (record.profile_id && record.profile_id !== target.id)
        return send(res, 409, { code: "23505", message: "technician_already_linked" });
      if (state.catalog.technicians.some((t) => t.id !== record.id && t.pending_email === target.email.toLowerCase()))
        return send(res, 409, { code: "23505", message: "pending_email_taken" });
      if (target.profile?.role === "owner") return send(res, 403, { code: "42501", message: "cannot_modify_owner" });
      if (target.profile?.role === "admin") return send(res, 403, { code: "42501", message: "account_is_admin" });
      if (target.profile && !target.profile.is_active) return send(res, 403, { code: "42501", message: "account_inactive" });
      const existing = state.catalog.technicians.find((t) => t.profile_id === target.id);
      if (existing && existing.id !== record.id)
        return send(res, 409, { code: "23505", message: "account_already_linked" });
      target.profile = { full_name: target.profile?.full_name ?? null, role: "technician", is_active: true };
      record.profile_id = target.id;
      record.pending_email = null;
      return send(res, 200, [row(target)]);
    }
    if (fn === "set_account_access") {
      if (body.new_role === "owner") return send(res, 403, { code: "42501", message: "owner_role_sql_only" });
      if (!["admin", "technician", "customer"].includes(body.new_role)) return send(res, 403, { code: "42501", message: "role_not_manageable" });
      if (body.target_id === caller.id) return send(res, 403, { code: "42501", message: "cannot_modify_self" });
      const target = [...state.users.values()].find((u) => u.id === body.target_id && u.profile);
      if (!target) return send(res, 404, { code: "P0002", message: "account_not_found" });
      if (target.profile.role === "owner") return send(res, 403, { code: "42501", message: "cannot_modify_owner" });
      if (body.new_role === "technician" &&
          !state.catalog.technicians.some((t) => t.profile_id === target.id))
        return send(res, 403, { code: "42501", message: "technician_not_linked" });
      target.profile.role = body.new_role;
      target.profile.is_active = body.new_is_active;
      if (body.new_role !== "technician") unlink(target.id);
      return send(res, 200, [row(target)]);
    }
    return send(res, 404, { message: "not found in mock" });
  }

  // ---- Data API (profiles), with the RLS rule emulated -------------------------
  if (path === "/rest/v1/profiles" && req.method === "GET") {
    state.stats.profile++;
    if (state.config.profileError) return send(res, 500, { message: "boom" });
    const claims = verify(bearer(req));
    if (!claims) return send(res, 401, { code: "42501", message: "permission denied for table profiles" });

    const target = /^eq\.(.+)$/.exec(url.searchParams.get("id") ?? "")?.[1];
    const caller = [...state.users.values()].find((candidate) => candidate.id === claims.sub);
    const callerIsAdmin = ["admin", "owner"].includes(caller?.profile?.role) && caller.profile.is_active;
    const owner = [...state.users.values()].find((candidate) => candidate.id === target);
    const visible = owner?.profile && (target === claims.sub || callerIsAdmin);
    return send(res, 200, visible ? [owner.profile] : []);
  }

  return send(res, 404, { message: "not found in mock" });
}

http
  .createServer((req, res) => {
    handle(req, res).catch(() => send(res, 500, { message: "mock failure" }));
  })
  .listen(PORT, "127.0.0.1", () => console.log(`mock supabase on http://127.0.0.1:${PORT}`));
