/* LearnTW admin panel: a second Worker on the same D1 database as the API, on its own workers.dev address, behind
   Cloudflare Access (see access.ts and plan/OPERATIONS.md). Not linked from the app.

   Pages:  GET /  (the panel), /admin.js, /admin.css
   App:    GET /manifest.webmanifest, /icons/*.png  (installable as "Zhàntái Admin"; behind Access like everything else,
           so the page links the manifest with crossorigin="use-credentials")
   API:    GET  /api/overview | /api/users?q= | /api/errors?channel= | /api/fails | /api/usage | /api/junk | /api/log
           GET  /api/users/:id/email      the full email (logged)
           GET  /api/users/:id/export     everything stored for the account, as a JSON download (logged)
           GET  /api/users/:id/recovery   what only the owner would know, to check a lost-code request (logged)
           GET  /api/sandbox-link        a link that opens the app's sandbox on Next for this device (sandbox.ts)
           GET  /api/feedback?open=1     messages from Settings › Send feedback; /api/feedback/:id/image its screenshot
           GET  /api/help                messages from Settings › Help with my account; /api/help/:id/pic/:n a picture (../help.ts)
           GET  /api/requests            waiting requests for full access to the books (../books.ts)
           POST /api/users/:id/:action    reset-code, unlink-google, delete, undelete, block, unblock, books-on, books-off, signout
           POST /api/junk/remove          { ids }
           POST /api/flags                { syncPaused }
           POST /api/books-invite        a link that lets one account read the book pages (../books.ts)
           POST /api/feedback/:id/:action, /api/help/:id/:action   done, reopen, delete
           POST /api/requests/:id/:action approve (the books allowlist), decline
   Actions (POST) only work when ADMIN_ACTIONS = "on" (wrangler.admin.toml), so the panel can go live read-only first.
   Cron (daily): wipes accounts deleted DELETE_GRACE_DAYS ago (api.ts). */

import { Env, HttpError, json, rateLimit, withHeaders } from "../http";
import { AccessEnv, requireAdmin } from "./access";
import * as api from "./api";
import { SandboxEnv, sandboxLink } from "./sandbox";
import { CSS, HTML, JS } from "./page";
import * as icons from "./icons";

export interface AdminEnv extends Env, AccessEnv, SandboxEnv {
  ADMIN_LIMIT?: RateLimit;
  ADMIN_ACTIONS?: string;
  /** the app's address, for the sign-in link sent with a new sync code */
  APP_URL?: string;
}

const SECURITY = {
  "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex",
};

const page = (body: string, type: string) => new Response(body, { headers: { "Content-Type": `${type}; charset=utf-8` } });

/* the admin app's manifest: its own name, id and blue 管 seal icons (scripts/icons.mjs), so it installs apart from the app */
const MANIFEST = JSON.stringify({
  id: "/",
  name: "Zhàntái Admin",
  short_name: "ZT Admin",
  description: "Zhàntái admin panel",
  start_url: "/",
  scope: "/",
  display: "standalone",
  background_color: "#f6f4ee",
  theme_color: "#0070bd",
  icons: [
    { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ],
});
const ICON_FILES: Record<string, string> = {
  "/icons/icon-192.png": icons.icon192,
  "/icons/icon-512.png": icons.icon512,
  "/icons/icon-maskable-512.png": icons.maskable512,
  "/icons/apple-touch-icon.png": icons.apple180,
  "/icons/favicon-64.png": icons.favicon64,
};
const png = (b64: string) => new Response(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), { headers: { "Content-Type": "image/png" } });

async function route(req: Request, env: AdminEnv): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const admin = await requireAdmin(req, env);
  await rateLimit(env.ADMIN_LIMIT, `admin:${admin}`);

  if (req.method === "GET") {
    if (path === "/") return page(HTML, "text/html");
    if (path === "/admin.js") return page(JS, "text/javascript");
    if (path === "/admin.css") return page(CSS, "text/css");
    if (path === "/manifest.webmanifest") return page(MANIFEST, "application/manifest+json");
    if (ICON_FILES[path]) return png(ICON_FILES[path]);
    if (path === "/api/me") return json({ admin, actions: env.ADMIN_ACTIONS === "on", graceDays: api.DELETE_GRACE_DAYS });
    if (path === "/api/overview") return api.overview(env);
    if (path === "/api/users") return api.users(url, env);
    if (path === "/api/errors") return api.errors(url, env);
    if (path === "/api/fails") return api.fails(env);
    if (path === "/api/usage") return api.usage(env);
    if (path === "/api/junk") return api.junk(env);
    if (path === "/api/log") return api.auditLog(env);
    if (path === "/api/sandbox-link") return sandboxLink(env);
    if (path === "/api/feedback") return api.feedback(url, env);
    if (path === "/api/requests") return api.requests(env);
    if (path === "/api/help") return api.help(env);
    const hp = /^\/api\/help\/(\d+)\/pic\/([0-2])$/.exec(path);
    if (hp) return api.helpPic(env, hp[1], hp[2]);
    const fi = /^\/api\/feedback\/(\d+)\/image$/.exec(path);
    if (fi) return api.feedbackImage(env, fi[1]);
    const m = /^\/api\/users\/([^/]+)\/(email|export|recovery)$/.exec(path);
    if (m) return m[2] === "email" ? api.showEmail(env, admin, m[1]) : m[2] === "export" ? api.exportUser(env, admin, m[1]) : api.recovery(env, admin, m[1]);
    throw new HttpError(404, "not found");
  }

  if (req.method === "POST") {
    /* A page on another site could post here with the admin's Access cookie. It can't send this header without a
       CORS preflight, which this Worker never answers, and the Origin must be this site. */
    if (req.headers.get("X-LearnTW-Admin") !== "1" || req.headers.get("Origin") !== url.origin) throw new HttpError(403, "cross-site request refused");
    if (env.ADMIN_ACTIONS !== "on") throw new HttpError(403, "actions are switched off (ADMIN_ACTIONS)");
    if (path === "/api/junk/remove") return api.removeJunk(req, env, admin);
    if (path === "/api/flags") return api.setFlags(req, env, admin);
    if (path === "/api/books-invite") return api.bookInvite(env, admin);
    const rq = /^\/api\/requests\/([^/]+)\/([a-z]+)$/.exec(path);
    if (rq) return api.requestAction(env, admin, rq[1], rq[2]);
    const fb = /^\/api\/feedback\/(\d+)\/([a-z]+)$/.exec(path);
    if (fb) return api.feedbackAction(req, env, admin, fb[1], fb[2]);
    const hp = /^\/api\/help\/(\d+)\/([a-z]+)$/.exec(path);
    if (hp) return api.helpAction(env, admin, hp[1], hp[2]);
    const m = /^\/api\/users\/([^/]+)\/([a-z-]+)$/.exec(path);
    if (m) return api.action(req, env, admin, m[1], m[2]);
  }
  throw new HttpError(404, "not found");
}

export default {
  async fetch(req: Request, env: AdminEnv): Promise<Response> {
    try {
      return withHeaders(await route(req, env), SECURITY);
    } catch (e) {
      if (e instanceof HttpError) return withHeaders(json({ error: e.message }, e.status), { ...e.headers, ...SECURITY });
      console.error(e);
      return withHeaders(json({ error: "server error" }, 500), SECURITY);
    }
  },
  async scheduled(_ev: ScheduledController, env: AdminEnv): Promise<void> {
    await api.daily(env);
  },
};
