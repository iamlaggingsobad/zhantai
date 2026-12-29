/* Runs the real Worker (server/src) on a local port, with SQLite standing in for D1, and mints Google-style
   sign-in tokens signed by a test key the Worker is told to trust. Needs Node 22.5+ (node:sqlite) and tsx. */
import { createServer } from "node:http";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { ROOT } from "./app.mjs";

// import() needs a file:// URL: a bare Windows path like C:\... is read as a URL with scheme "c:" and fails
function importFromRoot(...parts) {
  return import(pathToFileURL(join(ROOT, ...parts)).href);
}

export async function startApi(allowedOrigin) {
  const { default: worker } = await importFromRoot("server", "src", "index.ts");
  const { b64urlEncode, setCertFetcher } = await importFromRoot("server", "src", "auth.ts");
  const { D1Shim } = await importFromRoot("server", "test", "d1-shim.ts");

  const CLIENT_ID = "test-client.apps.googleusercontent.com";
  const keys = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"],
  );
  const pub = await crypto.subtle.exportKey("jwk", keys.publicKey);
  setCertFetcher(async () => ({ keys: [{ ...pub, kid: "k1" }], maxAge: 3600 }));
  const db = new D1Shim(join(ROOT, "server", "migrations"));
  const books = new D1Shim(join(ROOT, "server", "migrations-books"));
  const audio = new D1Shim(join(ROOT, "server", "migrations-books"));
  const help = new D1Shim(join(ROOT, "server", "migrations-help"));
  const env = { DB: db, HELP: help, BOOKS: books, AUDIO_1: audio, GOOGLE_CLIENT_ID: CLIENT_ID, ALLOWED_ORIGINS: allowedOrigin.replace(/\/$/, "") };

  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const r = await worker.fetch(
      new Request(new URL(req.url, "http://localhost"), {
        method: req.method,
        headers: req.headers,
        body: ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(chunks),
      }),
      env,
    );
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(Buffer.from(await r.arrayBuffer()));
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));

  const enc = (o) => b64urlEncode(new TextEncoder().encode(JSON.stringify(o)));
  /** A Google ID token for account `sub`, as Google's sign-in button would hand to the app. */
  async function googleToken(sub) {
    const now = Math.floor(Date.now() / 1000);
    const head = enc({ alg: "RS256", kid: "k1" });
    const body = enc({ iss: "https://accounts.google.com", aud: CLIENT_ID, sub, email: `${sub}@example.com`, name: sub, iat: now, exp: now + 3600 });
    const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", keys.privateKey, new TextEncoder().encode(`${head}.${body}`)));
    return `${head}.${body}.${b64urlEncode(sig)}`;
  }

  return {
    url: `http://127.0.0.1:${server.address().port}`,
    clientId: CLIENT_ID,
    googleToken,
    rows: (table) => db.db.prepare(`SELECT * FROM ${table}`).all(),
    /** runs one SQL statement on the test database (for setting up states that are hard to reach through the API) */
    exec: (sql, ...args) => db.db.prepare(sql).run(...args),
    /** the same on the help messages' database */
    helpRows: (table) => help.db.prepare(`SELECT * FROM ${table}`).all(),
    execHelp: (sql, ...args) => help.db.prepare(sql).run(...args),
    /** the same on the book pages' database */
    execBooks: (sql, ...args) => books.db.prepare(sql).run(...args),
    execAudio: (sql, ...args) => audio.db.prepare(sql).run(...args),
    /** the Worker's settings, change them for one test, then put them back */
    env,
    close: () => new Promise((ok) => server.close(ok)),
  };
}
