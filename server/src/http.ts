/* Small HTTP helpers shared by the routes: JSON responses, typed errors, CORS, safe body reading. */

export interface Env {
  DB: D1Database;
  /** the book pages (books.ts), a database of their own; without it nobody has any */
  BOOKS?: D1Database;
  /** the books' recordings, the same tables in five databases (one may hold 500 MB) */
  AUDIO_1?: D1Database;
  AUDIO_2?: D1Database;
  AUDIO_3?: D1Database;
  AUDIO_4?: D1Database;
  AUDIO_5?: D1Database;
  /** help messages and their pictures (help.ts), a database of their own that is never backed up; without it none are taken */
  HELP?: D1Database;
  /** public half of SANDBOX_KEY (a JWK): lets the owner's unlocked sandbox on Next read them without an account */
  SANDBOX_PUB?: string;
  /** "test": on Next and the phone previews only a Sandbox test account can be reset (reset.ts) */
  RESET_NEXT?: string;
  GOOGLE_CLIENT_ID: string;
  ALLOWED_ORIGINS: string;
  /* Cloudflare rate limiters (wrangler.toml [[ratelimits]]). Optional so tests and other setups run without them. */
  AUTH_LIMIT?: RateLimit;
  API_LIMIT?: RateLimit;
  IP_LIMIT?: RateLimit;
  ERROR_LIMIT?: RateLimit;
  FEEDBACK_LIMIT?: RateLimit;
  HELP_LIMIT?: RateLimit;
}

/** An error with an HTTP status. Anything else that is thrown becomes a 500 with no details leaked. */
export class HttpError extends Error {
  constructor(public status: number, message: string, public headers: Record<string, string> = {}) {
    super(message);
  }
}

/** Refuses the request with 429 once `key` (an IP address or a user) has used up its allowance for this minute.
    Cloudflare counts per data centre and a little loosely: enough to stop a script hammering the API, not a quota. */
export async function rateLimit(limiter: RateLimit | undefined, key: string): Promise<void> {
  if (!limiter) return;
  const { success } = await limiter.limit({ key });
  if (!success) throw new HttpError(429, "too many requests, try again in a minute", { "Retry-After": "60" });
}

/** The caller's IP address, as Cloudflare saw it. */
export const clientIp = (req: Request): string => req.headers.get("CF-Connecting-IP") ?? "unknown";

/** The address limits count by: an IPv6 address by its first half (/64), because one home or phone has a whole /64 of them
    and could take a new one for every request. */
export function ipNet(ip: string): string {
  if (!ip.includes(":") || ip.includes(".")) return ip;
  const [a, b] = ip.split("::");
  const left = a ? a.split(":") : [];
  const right = b ? b.split(":") : [];
  const all = b === undefined ? left : [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return all.slice(0, 4).map((x) => (parseInt(x, 16) || 0).toString(16)).join(":") + "::/64";
}

export const json = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

/** A phone preview of an allowed site (scripts/preview-phone.mjs: https://wip-<name>.zhantai-app.pages.dev, or the old
    https://wip-<name>-learntw.<sub>.workers.dev).
    Only error reports are taken from these: they can't sign in or sync. Only the account owner can make such an
    address. */
export function wipOrigin(origin: string | null, env: Env): boolean {
  if (!origin) return false;
  const allowed = env.ALLOWED_ORIGINS.split(",").map((s) => s.trim());
  /* Pages: a branch alias is a subdomain of the site (wip-<name>.<site>) */
  const p = /^https:\/\/wip-[a-z0-9]+(?:-[a-z0-9]+)*\.([a-z0-9-]+\.pages\.dev)$/.exec(origin);
  if (p && allowed.includes("https://" + p[1])) return true;
  const m = /^https:\/\/wip-[a-z0-9]+(?:-[a-z0-9]+)*-([a-z0-9-]+\.[a-z0-9.-]+)$/.exec(origin);
  if (!m) return false;
  return allowed.some((a) => a === "https://" + m[1]);
}

export type Channel = "live" | "next" | "wip" | "dev";

/** Which build a request came from, by the page's address (browsers set Origin; the app can't change it). */
export function originChannel(origin: string | null): Channel | null {
  if (!origin) return null;
  let host: string;
  try {
    host = new URL(origin).hostname;
  } catch {
    return null;
  }
  if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(host)) return "dev";
  if (host.startsWith("next-") || host.startsWith("next.")) return "next";
  if (host.startsWith("wip-")) return "wip";
  return "live";
}

/** CORS: only the sites listed in ALLOWED_ORIGINS may call the API from a browser; phone previews only POST /errors
    /feedback and /help (errorsRoute). */
export function corsHeaders(origin: string | null, env: Env, errorsRoute = false): Record<string, string> {
  const allowed = env.ALLOWED_ORIGINS.split(",").map((s) => s.trim()).filter(Boolean);
  const h: Record<string, string> = { Vary: "Origin" };
  if (origin && (allowed.includes(origin) || (errorsRoute && wipOrigin(origin, env)))) {
    h["Access-Control-Allow-Origin"] = origin;
    h["Access-Control-Allow-Methods"] = "GET, POST, DELETE, OPTIONS";
    h["Access-Control-Allow-Headers"] = "Authorization, Content-Type";
    h["Access-Control-Max-Age"] = "86400";
  }
  return h;
}

export function withHeaders(res: Response, extra: Record<string, string>): Response {
  const r = new Response(res.body, res);
  for (const [k, v] of Object.entries(extra)) r.headers.set(k, v);
  return r;
}

/** A request body (or one item in it) as it arrived: the field names of T, one of the request types in shared/api.ts,
    so a misspelled or renamed field fails the typecheck; the values are still unknown until checked below. */
export type Unchecked<T> = { [K in keyof T]?: unknown };

/** Reads a JSON object body, refusing anything larger than maxBytes. T: the request type (shared/api.ts). */
export async function readJson<T>(req: Request, maxBytes: number): Promise<Unchecked<T>> {
  const len = Number(req.headers.get("Content-Length") ?? "0");
  if (len > maxBytes) throw new HttpError(413, "request too large");
  const text = await req.text();
  if (text.length > maxBytes) throw new HttpError(413, "request too large");
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new HttpError(400, "body is not valid JSON");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new HttpError(400, "body must be a JSON object");
  return body as Unchecked<T>;
}

/* ---- validation helpers: every value from the client is checked before it reaches SQL ---- */

export function str(v: unknown, what: string, max: number, min = 1): string {
  if (typeof v !== "string" || v.length < min || v.length > max) throw new HttpError(400, `invalid ${what}`);
  return v;
}

export function int(v: unknown, what: string, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max) throw new HttpError(400, `invalid ${what}`);
  return v;
}

export function list(v: unknown, what: string): unknown[] {
  if (v === undefined) return [];
  if (!Array.isArray(v)) throw new HttpError(400, `${what} must be a list`);
  return v;
}

/** An object inside a request; T: its type in shared/api.ts. */
export function obj<T>(v: unknown, what: string): Unchecked<T> {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new HttpError(400, `invalid ${what}`);
  return v as Unchecked<T>;
}

/** A device id: the app makes a random one per browser. */
export const device = (v: unknown): string => {
  const d = str(v, "device", 64, 8);
  if (!/^[A-Za-z0-9_-]+$/.test(d)) throw new HttpError(400, "invalid device");
  return d;
};

export const DAY_MS = 86_400_000;
