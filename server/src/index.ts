/* LearnTW API: a Cloudflare Worker in front of a D1 (SQLite) database.

   Routes
     GET    /health          is the API up
     POST   /auth/google     sign in with a Google ID token → session token
     POST   /auth/code/new   make an account with a sync code (no Google) → session token and the code
     POST   /auth/code       sign in with a sync code → session token
     POST   /auth/logout     end this session
     GET    /me              who am I
     DELETE /me              delete my account and all my data
     POST   /me/code         a new sync code (the old one stops working)
     DELETE /me/code         remove the sync code (only with Google linked)
     POST   /me/reset        reset all progress, or undo that (see reset.ts)
     POST   /me/google       link a Google account to a sync code account
     POST   /sync/push       send this device's changes
     GET    /sync/pull       get changes made elsewhere
     GET    /sync/reviews    get the review log from the other devices
     POST   /sync/marks      send marks and notes on the book pages (see marks.ts)
     GET    /sync/marks      get them
     GET    /art             the real station stamps (no sign-in; ?keys=… with the files; see art.ts)
     GET    /art/<key>       one file of it, e.g. stamps/R28
     GET    /books           the book pages this account may read (see books.ts)
     POST   /books/join      an invite link lets this account read them
     GET    /books/request   where this account's request for full access stands
     POST   /books/request   ask the admin for full access (one open request per account)
     GET    /books/pages     some of those pages (?keys=…)
     GET    /weather         the sky over Taipei now (no sign-in; see weather.ts)
     POST   /errors          an error report from the app (no sign-in needed; see errors.ts)
     POST   /feedback        a message from Settings › Send feedback (no sign-in needed; see feedback.ts)
     POST   /help            a message from Settings › Help with my account, POST /help/pic its pictures (no sign-in needed; see help.ts)
   Too many requests in a minute get 429 with Retry-After (see signedIn below).                                                  */

import type { ErrorResult, OkResult } from "../../shared/api";
import { artFile, artList } from "./art";
import { deleteAccount, me, requireUser, signInWithGoogle, signOut } from "./auth";
import { SANDBOX, bookList, bookPages, joinBooks, requestAccess, requestStatus, sandboxReader } from "./books";
import { changeCode, linkGoogle, newCodeAccount, removeCode, signInWithCode } from "./code";
import { reportErrors } from "./errors";
import { sendFeedback } from "./feedback";
import { helpRoom, sendHelp, sendHelpPic } from "./help";
import { Env, HttpError, clientIp, corsHeaders, ipNet, json, rateLimit, withHeaders } from "./http";
import { pullMarks, pushMarks } from "./marks";
import { pullReviews } from "./reviews";
import { resetProgress } from "./reset";
import { pull, push } from "./sync";
import { weather } from "./weather";

export type { Env };

/* Rate limits (wrangler.toml): sign-in (Google or sync code) per IP address, everything else per user. A first sync of all six books takes
   about 20 requests, so normal use never comes near them. The looser per-IP limit comes first: checking a session costs
   a database read, so requests with made-up tokens must be limited before it. */
async function signedIn(req: Request, env: Env) {
  await rateLimit(env.IP_LIMIT, `ip:${clientIp(req)}`);
  const s = await requireUser(req, env);
  await rateLimit(env.API_LIMIT, `user:${s.userId}`);
  return s;
}

/** the book pages: a signed-in account, or the owner's sandbox on Next */
async function bookReader(req: Request, env: Env) {
  if (!req.headers.get("Authorization")?.startsWith("Sandbox ")) return (await signedIn(req, env)).userId;
  await rateLimit(env.IP_LIMIT, `ip:${clientIp(req)}`);
  if (!(await sandboxReader(req, env))) throw new HttpError(401, "this sandbox unlock isn't valid, open a new link");
  return SANDBOX;
}

async function route(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  const key = `${req.method} ${url.pathname.replace(/\/+$/, "") || "/"}`;
  if (key.startsWith("GET /art/")) {
    let k: string;
    try {
      k = decodeURIComponent(key.slice("GET /art/".length));
    } catch {
      throw new HttpError(404, "not found");
    }
    await rateLimit(env.IP_LIMIT, `ip:${clientIp(req)}`);
    return artFile(req, env, k);
  }
  switch (key) {
    case "GET /health":
      return json({ ok: true } satisfies OkResult);
    case "POST /auth/google":
      await rateLimit(env.AUTH_LIMIT, `ip:${clientIp(req)}`);
      return signInWithGoogle(req, env);
    case "POST /auth/code/new":
      await rateLimit(env.AUTH_LIMIT, `ip:${clientIp(req)}`);
      return newCodeAccount(req, env);
    case "POST /auth/code":
      await rateLimit(env.AUTH_LIMIT, `ip:${clientIp(req)}`);
      return signInWithCode(req, env);
    case "POST /me/code":
      return changeCode(env, await signedIn(req, env));
    case "DELETE /me/code":
      return removeCode(env, await signedIn(req, env));
    case "POST /me/google":
      return linkGoogle(req, env, await signedIn(req, env));
    case "POST /me/reset":
      return resetProgress(req, env, (await signedIn(req, env)).userId);
    case "POST /auth/logout":
      return signOut(env, await signedIn(req, env));
    case "GET /me":
      return me(env, await signedIn(req, env));
    case "DELETE /me":
      return deleteAccount(env, await signedIn(req, env));
    case "POST /sync/push":
      return push(req, env, (await signedIn(req, env)).userId);
    case "GET /sync/pull":
      return pull(url, env, (await signedIn(req, env)).userId);
    case "GET /sync/reviews":
      return pullReviews(url, env, (await signedIn(req, env)).userId);
    case "POST /sync/marks":
      return pushMarks(req, env, (await signedIn(req, env)).userId);
    case "GET /sync/marks":
      return pullMarks(url, env, (await signedIn(req, env)).userId);
    case "GET /books":
      return bookList(env, await bookReader(req, env));
    case "GET /books/pages":
      return bookPages(url, env, await bookReader(req, env));
    case "POST /books/join":
      await rateLimit(env.AUTH_LIMIT, `ip:${clientIp(req)}`);
      return joinBooks(req, env, (await signedIn(req, env)).userId);
    case "GET /books/request":
      return requestStatus(env, (await signedIn(req, env)).userId);
    case "POST /books/request":
      await rateLimit(env.AUTH_LIMIT, `ip:${clientIp(req)}`);
      return requestAccess(req, env, (await signedIn(req, env)).userId);
    case "GET /art":
      await rateLimit(env.IP_LIMIT, `ip:${clientIp(req)}`);
      return artList(url, env);
    case "GET /weather":
      await rateLimit(env.IP_LIMIT, `ip:${clientIp(req)}`);
      return weather();
    case "POST /errors":
      await rateLimit(env.ERROR_LIMIT, `ip:${clientIp(req)}`);
      return reportErrors(req, env);
    case "POST /feedback":
      await rateLimit(env.FEEDBACK_LIMIT, `ip:${clientIp(req)}`);
      return sendFeedback(req, env);
    case "GET /help":
      await rateLimit(env.IP_LIMIT, `ip:${clientIp(req)}`);
      return helpRoom(req, env);
    case "POST /help":
      await rateLimit(env.HELP_LIMIT, `ip:${ipNet(clientIp(req))}`);
      return sendHelp(req, env);
    case "POST /help/pic":
      await rateLimit(env.HELP_LIMIT, `ip:${ipNet(clientIp(req))}`);
      return sendHelpPic(req, env);
    default:
      throw new HttpError(404, "not found");
  }
}

/* Failed syncs, counted per day for the admin panel. Not 401 (expired sessions, made-up tokens) or 429 (rate limited):
   strangers can cause those, and each count is a database write. */
async function countFail(req: Request, env: Env, status: number): Promise<void> {
  const path = new URL(req.url).pathname.replace(/\/+$/, "");
  if (!path.startsWith("/sync/") || status === 401 || status === 429 || status === 404) return;
  try {
    await env.DB.prepare(
      "INSERT INTO api_fails (day, route, status, n) VALUES (?, ?, ?, 1) ON CONFLICT (day, route, status) DO UPDATE SET n = n + 1",
    )
      .bind(new Date().toISOString().slice(0, 10), `${req.method} ${path}`, status)
      .run();
  } catch (e) {
    console.error(e);
  }
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const cors = corsHeaders(req.headers.get("Origin"), env, /^\/(errors|feedback|help|help\/pic|weather)\/*$/.test(new URL(req.url).pathname));
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    try {
      return withHeaders(await route(req, env), cors);
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      await countFail(req, env, status);
      if (e instanceof HttpError) return withHeaders(json({ error: e.message } satisfies ErrorResult, e.status), { ...e.headers, ...cors });
      console.error(e); // shows in `wrangler tail` / the Cloudflare dashboard, never in the response
      return withHeaders(json({ error: "server error" } satisfies ErrorResult, 500), cors);
    }
  },
};
