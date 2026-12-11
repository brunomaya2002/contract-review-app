// ===================== Supabase client =====================
// A tiny wrapper around Supabase's REST API (PostgREST), so the app keeps
// working as plain files with no npm or build step.
// It only ever uses the PUBLIC publishable/anon key from config.js;
// what that key can do is limited by the Row Level Security policies.
const SupabaseDB = (() => {
  const config = window.APP_CONFIG || {};
  const baseUrl = String(config.SUPABASE_URL || "").replace(/\/+$/, "");
  const apiKey = String(config.SUPABASE_ANON_KEY || "");
  const REQUEST_TIMEOUT_MS = 15000;

  // Refuse privileged keys outright, so one can never be used by mistake.
  function isPrivilegedKey(key) {
    if (key.startsWith("sb_secret_")) return true;
    const parts = key.split(".");
    if (parts.length !== 3) return false; // not a JWT (e.g. sb_publishable_…)
    try {
      const payload = JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/")));
      return payload.role === "service_role";
    } catch {
      return false;
    }
  }

  const privileged = isPrivilegedKey(apiKey);
  if (privileged) {
    console.error(
      "[Supabase] A secret/service-role key was found in config.js. It has been ignored. " +
        "Use the publishable (anon) key instead."
    );
  }
  const isConfigured = Boolean(baseUrl && apiKey && !privileged);

  async function request(path, { method = "GET", body, prefer, countOnly = false } = {}) {
    if (!isConfigured) throw new Error("Supabase is not configured.");

    const headers = { apikey: apiKey, Accept: "application/json" };
    // Legacy anon keys are JWTs and also go in the Authorization header
    if (apiKey.split(".").length === 3) headers.Authorization = `Bearer ${apiKey}`;
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (prefer) headers.Prefer = prefer;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(`${baseUrl}/rest/v1/${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
      const text = await res.text();
      if (!res.ok) {
        let detail = "";
        try {
          detail = JSON.parse(text).message || "";
        } catch {
          /* response wasn't JSON */
        }
        const err = new Error(`Supabase request failed (HTTP ${res.status})${detail ? `: ${detail}` : ""}`);
        err.status = res.status;
        throw err;
      }
      if (countOnly) {
        // PostgREST reports the total in the Content-Range header, e.g. "*/42"
        const total = Number((res.headers.get("content-range") || "").split("/")[1]);
        if (!Number.isInteger(total) || total < 0) throw new Error("Supabase didn't return a row count.");
        return total;
      }
      return text ? JSON.parse(text) : null;
    } catch (err) {
      if (err.name === "AbortError") throw new Error("Supabase request timed out.");
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    isConfigured,
    // return=minimal: insert-only tables (like feedback) can't be read back
    insert: (table, row) => request(table, { method: "POST", body: row, prefer: "return=minimal" }),
    // query is a PostgREST query string, e.g. "select=a,b&order=created_at.desc&limit=50"
    select: (table, query) => request(`${table}?${query}`),
    // Number of rows the public key can read (no rows are downloaded)
    count: (table) => request(`${table}?select=id`, { method: "HEAD", prefer: "count=exact", countOnly: true }),
  };
})();
