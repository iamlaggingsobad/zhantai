// The interactive lessons (src/lesson.ts): book text, so they stay in plan/lessons (private) and reach the app the same
// way as the book pages, as one more volume per book: b1m, whose "page" 001 is lesson 1.
//   node scripts/books/lessons.mjs     checks them all
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const HAN = /[\u3400-\u9fff]/;

/** what is wrong with a lesson, as plain lines (none: it is fine) */
export function checkLesson(l) {
  const bad = [];
  const ids = new Set();
  const id = x => {
    if (!x || ids.has(x)) {
      bad.push(`id missing or used twice: ${x}`);
    }
    ids.add(x);
  };
  const zh = (t, at) => {
    for (const w of String(t).split(" ")) {
      if (HAN.test(w) && !l.words[w]) {
        bad.push(`${at}: ${w} is not in words`);
      }
    }
  };
  /** tiles are cut into words as the app does (lsCut) */
  const cut = t => {
    let out = "";
    for (let i = 0, n; i < t.length; i += n) {
      for (n = t.length - i; n > 1 && !l.words[t.slice(i, i + n)];) {
        n--;
      }
      out += " " + t.slice(i, i + n);
    }
    return out.trim();
  };
  const pic = (p, at) => {
    if (p?.n) {
      if (!(p.alt && /^b\dm$/.test(p.vol) && p.page > 0 && p.wh?.length === 2 && l.pics?.[p.n])) {
        bad.push(`${at}: bad picture`);
      }
      return;
    }
    if (p && !(p.alt && /^b\d[tw]$/.test(p.vol) && p.page > 0 && p.box?.length === 4 && p.box[0] < p.box[2] && p.box[1] < p.box[3] && p.box.every(v => v >= 0 && v <= 1))) {
      bad.push(`${at}: bad picture`);
    }
  };
  /* a place in a recording: [track, from, to], in seconds */
  const au = (a, at) => {
    if (a && !(a.length === 3 && Number.isInteger(a[0]) && a[0] > 0 && a[1] >= 0 && a[1] < a[2])) {
      bad.push(`${at}: bad place in a recording`);
    }
  };
  for (const p of l.parts) {
    id(p.id);
    pic(p.pic, p.id);
    // easily missed when it is printed on the page before the text; nopic: looked for, the book has none
    if (p.type === "text" && !p.pic === !p.nopic) {
      bad.push(`${p.id}: ${p.pic ? "has a picture and nopic" : "no picture: look on the pages before and after too, or mark it nopic"}`);
    }
    p.lines?.forEach(x => {
      zh(x.zh, p.id);
      au(x.au, p.id);
      // when each word starts: one for each word on screen, in order, inside the line's place
      if (x.w && !(x.au && x.w.length === x.zh.split(" ").filter(w => /[\u3400-\u9fff]/.test(w)).length && x.w.every((t, i) => t >= (i ? x.w[i - 1] : x.au[1]) && t < x.au[2]))) {
        bad.push(`${p.id}: bad word times in “${x.zh}”`);
      }
    });
    p.words?.forEach(w => zh(w, p.id));
    // how tones change: a line's groups make the line, and a question's choices are the same sounds in other tones
    if (p.tone) {
      const bare = t => t.normalize("NFD").replace(/[\u0300\u0301\u0304\u030c]/g, "").toLowerCase();
      [...p.tone.rows, ...p.tone.ask].forEach(x => {
        au(x.au, p.id);
        if (x.g && x.g.map(y => y[0]).join("") !== x.h) {
          bad.push(`${p.id}: the groups of ${x.h} don't make it`);
        }
        if (x.no && (new Set([x.p, ...x.no]).size !== 3 || x.no.some(o => bare(o) !== bare(x.p)))) {
          bad.push(`${p.id}: bad choices for ${x.h}`);
        }
      });
    }
    // extra cards: only where the app shows them, each with its own name, its words known and its choices different
    if (p.cards && (p.sets || new Set(p.cards.map(c => c.id)).size !== p.cards.length)) {
      bad.push(`${p.id}: cards in a part of questions, or two with one name`);
    }
    p.cards?.forEach(c => {
      const at = `${p.id} card ${c.id}`;
      pic(c.pic, at);
      [...(c.ex ?? []), ...(c.talk ?? [])].forEach(x => zh(x[0], at));
      if (!c.t || !c.sub || c.rows?.some(r => r.length !== 3 || !r.every(Boolean))) {
        bad.push(`${at}: a title or a word without its pinyin or English`);
      }
      c.ask?.forEach(x => {
        zh(x.zh ?? "", at);
        x.o.forEach(o => zh(o, at));
        x.pics?.forEach(y => pic(y, at));
        if (x.o.length < 2 || new Set(x.o).size !== x.o.length || (x.pics && x.pics.length !== x.o.length)) {
          bad.push(`${at}: bad choices`);
        }
      });
    });
    for (const s of p.sets ?? []) {
      zh(s.zh ?? "", s.en);
      [s.read ?? []].flat().forEach(x => zh(x, s.en));
      pic(s.pic, s.en);
      if (s.vid && !/^[\w-]{11}$/.test(s.vid)) {
        bad.push(`${s.en}: not a YouTube id`);
      }
      s.ex?.forEach(x => {
        zh(x[0], s.en);
        au(x[2], s.en);
      });
      s.not?.forEach(([ok, no, , why]) => {
        zh(ok, s.en);
        zh(no, s.en);
        if (!why || ok === no) {
          bad.push(`${s.en}: a wrong sentence without its why`);
        }
      });
      s.say?.forEach(x => zh(x, s.en));
      au(s.au, s.en);
      [s.hear ?? []].flat().forEach(x => zh(x, s.en));
      for (const i of s.items) {
        id(i.id);
        pic(i.pic, i.id);
        zh(i.q ?? "", i.id);
        [i.hear ?? []].flat().forEach(x => zh(x, i.id));
        i.say?.forEach(x => zh(x, i.id));
        au(i.au, i.id);
        i.op?.forEach(x => pic(x, i.id));
        if (i.op && i.op.length !== i.o?.length) {
          bad.push(`${i.id}: a picture for each choice`);
        }
        if (i.k === "pick") {
          if (!(i.o?.length > 1) || new Set(i.o).size !== i.o.length) {
            bad.push(`${i.id}: needs different choices`);
          }
          if (i.also?.some(o => !i.o.slice(1).includes(o))) {
            bad.push(`${i.id}: another right one that isn't a choice`);
          }
          i.py || i.o.forEach(o => zh(o, i.id));
        } else if (s.opt && i.k === "free" && i.q && !i.a) {
          // about the learner: no example to compare with
        } else if (!["type", "order", "free"].includes(i.k) || !i.a?.length) {
          bad.push(`${i.id}: unknown kind, or no answer`);
        } else {
          i.a.forEach(a => zh(i.k === "order" ? cut(a.replaceAll(" ", "")) : a, i.id));
          if (i.k === "order" && new Set(i.a.map(a => a.split(" ").sort().join())).size > 1) {
            bad.push(`${i.id}: its answers use different tiles`);
          }
        }
      }
    }
  }
  return bad;
}

/** the books' people (people.json, plan/lessons/tools/people.mjs), for the lessons of the books they are in: each lesson of a book has
    all of that book's, so a word ride needs only one of them */
function peopleOf(dir, ls) {
  let all;
  try {
    all = JSON.parse(readFileSync(join(dir, "people.json"), "utf8"));
  } catch (e) {
    if (e.code !== "ENOENT") {
      throw e;
    }
    return [];
  }
  const here = new Set(ls.flatMap(l => l.parts.flatMap(p => [...(p.words ?? []), ...(p.lines ?? []).map(x => x.who)])));
  return all.filter(p => {
    const box = b => b?.length === 4 && b[0] < b[2] && b[1] < b[3] && b.every(v => v >= 0 && v <= 1);
    if (!(p.zh && p.en && p.say && Array.isArray(p.as) && /^B\dL\d\d$/.test(p.g) && /^b\dt$/.test(p.vol) && p.page > 0 && box(p.fig) && box(p.face))) {
      throw new Error(`people.json: something is missing or wrong for ${p.zh}`);
    }
    return [p.zh, ...p.as].some(n => here.has(n));
  });
}

/** the lesson volumes under dir: { b1m: { info, rev, pages: { "001": Buffer } } } */
export function lessonVols(dir = resolve("plan/lessons")) {
  const out = {};
  let books;
  try {
    books = readdirSync(dir).filter(d => /^b[1-6]$/.test(d));
  } catch {
    return out;
  }
  for (const b of books) {
    const pages = {};
    const hash = createHash("sha256");
    // a lesson is its own number; the official test of lessons 4 and 5 (t04.json) is 104
    const fs = readdirSync(join(dir, b)).filter(f => /^t?\d\d\.json$/.test(f)).sort();
    const ns = fs.map(f => f[0] === "t" ? 100 + +f.slice(1, 3) : +f.slice(0, 2));
    const ls = fs.map(f => JSON.parse(readFileSync(join(dir, b, f), "utf8")));
    const people = peopleOf(dir, ls);
    for (const [i, n] of ns.entries()) {
      const l = ls[i];
      if (people.length && n < 100) {
        l.people = people;
      }
      const bad = checkLesson(l);
      if (bad.length) {
        throw new Error(`${b} lesson ${n}:\n  ${bad.join("\n  ")}`);
      }
      const body = Buffer.from(JSON.stringify(l));
      hash.update(body);
      pages[String(n).padStart(3, "0")] = body;
    }
    if (ns.length) {
      out[b + "m"] = { info: { pages: ns.length, sections: ns.map(n => ({ n, from: n, to: n })) }, rev: hash.digest("hex").slice(0, 12), pages };
    }
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const [vol, v] of Object.entries(lessonVols())) {
    console.log(`${vol}: lessons ${v.info.sections.map(s => s.n).join(", ")} are fine`);
  }
}
