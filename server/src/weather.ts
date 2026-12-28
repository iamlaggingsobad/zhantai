/* The sky over Taipei now, for the train window in the app (src/train.ts). From Open-Meteo (free, no key, CC BY 4.0;
   the app shows the credit), asked by this server so a user's address never goes there. No sign-in, nothing stored.
     GET /weather      { sky: "clear" | "cloudy" | "rain" | "storm" | "fog" }
   Kept half an hour, here and by Cloudflare's cache; if Open-Meteo doesn't answer, the last sky for three hours, then
   503, and the app shows a clear one. */
import type { WeatherResult } from "../../shared/api";
import { HttpError, json } from "./http";

type Sky = WeatherResult["sky"];
const URL_ = "https://api.open-meteo.com/v1/forecast?latitude=25.0375&longitude=121.5637&current=weather_code,precipitation&timezone=Asia%2FTaipei";
const KEEP = 30 * 60e3;
const RETRY = 5 * 60e3;
const STALE = 3 * 3600e3;

let last: { sky: Sky; at: number } | null = null;
let failed = 0;

/** a WMO weather code as one of the five skies; a drizzle that leaves nothing on the ground is only cloud */
export function skyOf(code: number, rain: number): Sky {
  if (code >= 95) return "storm";
  if (code >= 51 && code <= 55 && !rain) return "cloudy";
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return "rain";
  if (code === 45 || code === 48) return "fog";
  return code >= 3 ? "cloudy" : "clear";
}

export async function weather(): Promise<Response> {
  const now = Date.now();
  if ((!last || now - last.at > KEEP) && now - failed > RETRY) {
    try {
      const r = await fetch(URL_, { cf: { cacheTtl: KEEP / 1000, cacheEverything: true }, signal: AbortSignal.timeout(4000) } as RequestInit);
      const c = ((await r.json()) as { current?: { weather_code?: unknown; precipitation?: unknown } }).current;
      if (!r.ok || typeof c?.weather_code !== "number") throw new Error("open-meteo " + r.status);
      last = { sky: skyOf(c.weather_code, Number(c.precipitation) || 0), at: now };
    } catch (e) {
      failed = now;
      console.error(e);
    }
  }
  if (!last || now - last.at > STALE) throw new HttpError(503, "no weather now");
  return withCache(json({ sky: last.sky } satisfies WeatherResult));
}
const withCache = (r: Response) => {
  r.headers.set("Cache-Control", "public, max-age=900");
  return r;
};
