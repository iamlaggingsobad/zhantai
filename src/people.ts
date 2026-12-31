/* ---------- The books' people ----------
   The textbooks introduce the people of their dialogues on a page of their own (人物介紹). Here each is met right before the first
   dialogue they speak in: the step of their name is their card, and the check asks who is who. Their pictures and what is said of
   them are the book's, so they come with the lesson (people, added by scripts/books/lessons.mjs) and its scanned pages. */
interface Person {
  zh: string;
  /** other ways a speaker, a word or a card names them */
  as: string[];
  /** the lesson they first speak in, "B1L02" */
  g: string;
  /** who they are, in a few words, and more about them */
  en: string;
  say: string;
  /** where their picture is on a scanned page: all of them, and their face */
  vol: string;
  page: number;
  fig: [number, number, number, number];
  face: [number, number, number, number];
}
const pplOf = (l: Lesson | null, name: string) => l?.people?.find(p => p.zh === name || p.as.includes(name));

/** faces cut out once: a dialogue shows the same two on every line */
const pplCut = new Map<string, Promise<HTMLCanvasElement>>();
/** px: a face is shown at 72 px at most, on a sharp screen */
const PPL_PX = 160;
function pplFaceOf(p: Person): Promise<HTMLCanvasElement> {
  let c = pplCut.get(p.zh);
  if (!c) {
    c = lsPage(p.vol, p.page).then(async b => {
      const i = await createImageBitmap(b);
      const [x0, y0, x1, y1] = p.face;
      const out = document.createElement("canvas");
      out.width = out.height = PPL_PX;
      out.getContext("2d")!.drawImage(i, x0 * i.width, y0 * i.height, (x1 - x0) * i.width, (y1 - y0) * i.height, 0, 0, PPL_PX, PPL_PX);
      i.close();
      return out;
    });
    pplCut.set(p.zh, c);
    // offline: tried again the next time
    c.catch(() => pplCut.delete(p.zh));
  }
  return c;
}
/** a round picture of a face; without it (offline) nothing, or what stands there already. Who it is, is always said beside it */
function pplFace(p: Person): HTMLElement {
  const e = lsEl("span", "ppl-f");
  e.setAttribute("aria-hidden", "true");
  void pplFaceOf(p).then(c => {
    const mine = document.createElement("canvas");
    mine.width = mine.height = PPL_PX;
    mine.getContext("2d")!.drawImage(c, 0, 0);
    e.append(mine);
    e.classList.add("in");
  }).catch(() => undefined);
  return e;
}

/** the card of a person: their picture, their name (w, as the book's word list has it) and who they are */
function pplCard(p: Person, w: string): HTMLElement {
  const [py, en] = ls.l!.words[w];
  const name = lsEl("div", "ls-hero", ...lsOver(w, pyShow(w, py, en)));
  name.lang = "zh-TW";
  const snd = lsBtn("ls-rd", "", () => void lsSay(w));
  snd.innerHTML = ic("volume");
  snd.setAttribute("aria-label", "Hear it");
  const pic = lsPic({ vol: p.vol, page: p.page, box: p.fig, alt: "Picture of " + p.zh });
  return lsEl("div", "ppl-c", lsEl("div", "ppl-p", pic), lsEl("div", "", name, lsEl("div", "ppl-n", lsEl("p", "ls-mean", p.en), snd), lsEl("p", "ppl-t", p.say)));
}
/** a face and who it is, to pick */
const pplPick = (p: Person) => lsEl("span", "ppl-o", pplFace(p), lsEl("span", "", p.en));

/** three others to pick from: met with this one, then met before, the latest first, then still to come */
function pplOthers(all: Person[], p: Person, g: string): Person[] {
  const far = (x: Person) => x.g === p.g ? 0 : x.g <= g ? 1 : 2;
  const out: Person[] = [];
  for (const x of lsMix(all).sort((a, b) => far(a) - far(b) || (far(a) === 1 ? b.g.localeCompare(a.g) : a.g.localeCompare(b.g)))) {
    if (out.length < 3 && x !== p && x.en !== p.en && !out.some(y => y.en === x.en)) {
      out.push(x);
    }
  }
  return out;
}

/** a person tapped in a dialogue: who they are, in the sheet a tapped word has */
function pplTell(p: Person, from: HTMLElement) {
  lsShut();
  from.classList.add("on");
  const x = lsBtn("ls-snd ls-x", "", () => {
    lsShut();
    from.focus();
  });
  x.innerHTML = ic("x");
  x.setAttribute("aria-label", "Close");
  const m = lsEl("p", "", lsEl("b", "", p.en), " " + p.say);
  $("lss").replaceChildren(lsEl("div", "ls-sr", pplFace(p), lsZhText(p.zh, "b"), x), m);
  $("lss").classList.remove("hid");
}
