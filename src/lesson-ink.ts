/* ---------- Stamps in a lesson: a teacher's for an answer, a station's for a milestone ----------
   The ink is a mask (icons/ink), coloured by a token, so one drawing serves light and dark. Every one was drawn anew after a
   photo of a real stamp or place, listed in plan/design/LESSON-STAMP-SOURCES.md. Three wooden stamps press them: a small
   block for answers, the round knob for small milestones, the old turned grip for big ones. */

/** a mark: its file, what it says, pinyin, English, and how wide (px) and tall it stands */
type InkMark = [file: string, zh: string, py: string, en: string, w: number, h: number];
const INK_OK: InkMark[] = [
  ["bang", "棒", "bàng", "great", 68, 68], ["zan", "讚", "zàn", "nice one", 70, 70], ["you", "優", "yōu", "excellent", 68, 68],
  ["apple", "棒", "bàng", "great", 66, 66], ["hen", "很棒", "hěn bàng", "really great", 74, 74],
];
const INK_NO: InkMark[] = [
  ["ding", "訂正", "dìngzhèng", "correct it", 88, 68], ["qing", "請訂正", "qǐng dìngzhèng", "please correct it", 108, 42],
  ["zai", "再加油", "zài jiāyóu", "keep going", 108, 38], ["duo", "多練習", "duō liànxí", "practise more", 108, 38],
];
/** a question missed before, right this time */
const INK_BACK: InkMark = ["jin", "有進步", "yǒu jìnbù", "you improved", 74, 74];
let inkWas = "";
/** any of them, never the same one twice in a row */
function inkPick(all: InkMark[]): InkMark {
  const left = all.filter(m => m[0] !== inkWas);
  const m = left[Math.floor(Math.random() * left.length)];
  inkWas = m[0];
  return m;
}
/** the milestones a lesson shares with the stamp book: one drawing for both (own-stamps.ts) */
const INK_OWN: Partial<Record<InkMile, string>> = { start: "first", seven: "streak-7", km: "ans-100", ten: "perfect" };
const inkUrl = (f: string) => `url("${new URL("icons/ink/" + f, document.baseURI).href}")`;

/** a mark, pressed by the small block. still: already on the paper */
function inkMark([f, , , , w, h]: InkMark, ok: boolean, still = false): HTMLElement {
  const mark = lsEl("span", "ik " + (ok ? "ok" : "bad"), lsEl("i", ""), ...(still ? [] : [lsEl("b", "ik-bk", lsEl("u", ""))]));
  mark.setAttribute("aria-hidden", "true");
  mark.dataset.k = f;
  mark.style.setProperty("--ik", inkUrl(f + ".webp"));
  mark.style.width = w + "px";
  mark.style.aspectRatio = w + "/" + h;
  return mark;
}
/** the stamp of an answer, and what it says in words. back: missed before, right this time */
function inkAnswer(ok: boolean, back: boolean): { mark: HTMLElement; says: HTMLElement; k: InkMark } {
  const k = ok && back ? INK_BACK : inkPick(ok ? INK_OK : INK_NO);
  return { mark: inkMark(k, ok), says: lsEl("p", "ls-says", lsZhText(k[1], "b"), ` ${k[2]}, ${k[3]}`), k };
}

/** a finished section's mark, in the line's ink; the tick on the line says the same. press: just finished, so it is stamped now */
function inkDone(press = false): HTMLElement {
  const mark = lsEl("em", "ik-dn", lsZhText("完成", "i"));
  mark.setAttribute("role", "img");
  mark.setAttribute("aria-label", "Done");
  mark.title = "Done";
  if (press) {
    mark.classList.add("wood");
    mark.append(lsEl("b", "ik-bk", lsEl("u", "")));
    sfx("newtap", lessMotion() ? 0 : .43);
    setTimeout(() => mark.isConnected && buzz(12), lessMotion() ? 0 : 430);
  }
  return mark;
}

/** stamps an answer box right or wrong, as in a lesson (once: a new stamp takes the place of the one before). back: missed before
    in this ride, right this time */
function inkOn(box: Element, ok: boolean, back = false) {
  box.querySelector(":scope>.ik")?.remove();
  box.append(inkMark(ok && back ? INK_BACK : inkPick(ok ? INK_OK : INK_NO), ok));
}

/* ---------- milestones ---------- */
type InkMile = "start" | "seven" | "km" | "lesson" | "ten";
/** the words cut into a lesson's stamp that change: along the ring's top and foot */
interface InkWords { top?: string; foot?: string }
let inkSeq = 0;
/** letters round the ring, each turned to stand on it. r: how far out their feet are; foot: along the bottom, heads inward */
function inkRing(t: string, px: number, r: number, foot = false): string {
  const wide = (c: string) => LS_HAN.test(c) || c === "（" || c === "）" ? 1.14 : /[.·]/.test(c) ? .42 : .7;
  const cs = [...t];
  const turn = px / r * 180 / Math.PI;
  let at = -cs.reduce((a, c) => a + wide(c), 0) / 2;
  return cs.map(c => {
    const a = (at + wide(c) / 2) * turn;
    at += wide(c);
    return `<text x="500" y="${foot ? 500 + r : 500 - r}" font-size="${px}" transform="rotate(${(foot ? -a : a).toFixed(2)} 500 500)">${escH(c)}</text>`;
  }).join("");
}
function inkText({ top = "", foot = "" }: InkWords): string {
  const id = "ik" + ++inkSeq;
  // a long title gets smaller letters, so it never runs into the foot
  const px = Math.min(72, 1080 / Math.max(1, [...top].length));
  const words = inkRing(top, px, 431 - px * .36) + inkRing(foot, 44, 446, true);
  return `<svg viewBox="0 0 1000 1000" lang="zh-TW"><defs>${grainMask(id, top + foot, 1000, true)}</defs><g mask="url(#${id})" text-anchor="middle">${words}</g></svg>`;
}
/** a big stamp, pressed by its wooden one: the grip for a lesson, all right and a book test, the knob for the rest. still: already
    pressed, only its ink */
function inkBig(k: InkMile, ink: string, name: string, words: InkWords, still = false): HTMLElement {
  const own = INK_OWN[k];
  return inkPress(k, own ? `url("${ownUrl(own)}")` : inkUrl(k + ".webp"), ink, name, k === "seven", k === "lesson" || k === "ten" ? "grip" : "knob", words, still);
}
/** a milestone's or a whole book's stamp at the end of a ride, pressed by the knob */
const inkOwn = (art: string, ink: string, name: string, shape?: string) => inkPress(art, `url("${ownUrl(art)}")`, ink, name, shape === "square", "knob", {}, false);
function inkPress(k: string, url: string, ink: string, name: string, square: boolean, hand: string, words: InkWords, still: boolean): HTMLElement {
  const box = lsEl("div", "ik-big" + (still ? " still" : ""));
  box.dataset.k = k;
  box.setAttribute("role", "img");
  box.setAttribute("aria-label", "Stamp: " + name);
  box.style.setProperty("--ik", url);
  box.style.setProperty("--ik-c", ink);
  const shape = square ? "square" : "round";
  const img = (f: string) => Object.assign(document.createElement("img"), { src: `icons/ink/${f}-${shape}.svg`, alt: "" });
  const text = lsEl("span", "ik-tx");
  text.innerHTML = words.top || words.foot ? inkText(words) : "";
  box.append(lsEl("i", ""), text);
  if (!still) {
    box.append(lsEl("span", "ik-tl", lsEl("u", shape), lsEl("span", "", img("base"), lsEl("em", ""), img(hand))));
    sfx("newst", lessMotion() ? 0 : .4);
  }
  return box;
}
const inkDay = () => today().replace(/-/g, ".");

/** what the answers on this device add up to: right ones, the day of the last one, and how many days in a row */
interface InkSum { ok: number; d: string; n: number; /** the day missed last that was forgiven (streakTo, stats.ts) */ f?: number }
/** counts an answer; gives the small milestones it reached */
function inkCount(ok: boolean): InkMile[] {
  const was = lsMap("lsMl") as unknown as Partial<InkSum>;
  const s: InkSum = { ok: (was.ok || 0) + +ok, d: today(), n: was.n || 0, ...(was.f ? { f: was.f } : {}) };
  const out: InkMile[] = [];
  if (was.d !== s.d) {
    const t = dayNo(s.d);
    const gap = was.d ? t - dayNo(was.d) : 9;
    const free = gap === 2 && t - 1 - (was.f || 0) >= 7;
    s.n = gap === 1 || free ? s.n + 1 : 1;
    if (free) {
      s.f = t - 1;
    }
    if (s.n === 7) {
      out.push("seven");
    }
  }
  if (ok && s.ok === 1) {
    out.push("start");
  }
  if (ok && s.ok % 100 === 0) {
    out.push("km");
  }
  LS.set("lsMl", JSON.stringify(s));
  return out;
}
/** a small milestone, between two questions */
function inkMile(k: InkMile): HTMLElement[] {
  const n = (lsMap("lsMl") as unknown as InkSum).ok;
  const [ink, h, p] = k === "seven" ? ["var(--l3-tx)", "Seven days in a row", "Some of a lesson every day this week."]
    : k === "km" ? ["var(--l2-tx)", n.toLocaleString("en") + " right answers", "Your place is kept, so you can stop here any time."]
      : ["var(--ink)", "Your first right answer", "The line starts here."];
  return [inkBig(k, ink, h, {}), lsEl("small", "ik-day", fmtDay(today())), lsEl("h2", "", h), lsEl("p", "ls-sub", p)];
}
/** the stamp at the end of a lesson: the whole book's when it was the last one left and the book's test is stamped, all right first time, or the lesson's own */
function inkEnd(still: boolean): { big: HTMLElement; book: boolean } {
  const l = ls.l!;
  const t = lsTryGet();
  const fin = lsMap("lsFin");
  const mine = lsSpot();
  const li = l.book - 1;
  // only the lesson that completes it, not one gone through again later
  const last = lineStops(li).find(s => s.plan?.k === "book");
  const book = lsw.fresh && (!last || !!stampsGot()["S:" + last.code]) && lineStops(li).filter(s => s.lesson).every(s => {
    const g = `B${l.book}L${pad2(s.lesson!)}${s.plan?.half || ""}`;
    return g === mine || !!fin[g];
  });
  const all = t.n > 9 && t.ok === t.n;
  const no = l.to ? "" : `第${zhNum(l.n)}課${ls.half ? "（" + zhNum(ls.half) + "）" : ""}·`;
  const big = book ? inkBig("lesson", "var(--seal)", `Book ${l.book} finished`, { top: `第${zhNum(l.book)}冊全部完成`, foot: inkDay() }, still)
    : all ? inkBig("ten", "var(--seal)", "All right first time", {}, still)
      : inkBig("lesson", "var(--ln-tx)", `Lesson ${l.n} finished`, { top: l.zh || ls.zh, foot: no + inkDay() }, still);
  return { big, book };
}

/* Settings › Accent colour shows the answer stamps beside the line squares: the first right and wrong ones */
document.querySelector(".acc-k")!.append(inkMark(INK_OK[0], true, true), inkMark(INK_NO[0], false, true));
