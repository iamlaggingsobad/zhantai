/* LearnTW · "Draw after the answer": once an answer is shown, a small pad asks you to draw the word's characters
   stroke by stroke (hanzi-writer checks each stroke). It is practice only: nothing here changes the card's
   schedule, the score or the review log. Next, Enter or Skip moves on at any time, so it never holds you up.
   While the pad shows, it is also where stroke order lives (Animate, Practise), instead of the note drawer.
   Looking back (Back) shows it for that earlier card too, without starting a drawing. */
const DRAW_PX = 200; /* the pad's size: big enough for a finger on a phone, small enough to keep the answer in view */
const DRAW_MAX = 4; /* longer entries (whole phrases) are skipped: drawing them would slow every review down */
/** the pad for one card: n the character in use, m slips so far, list the characters and their stroke data, w the
    hanzi-writer, t a timer, how what it is doing ("quiz", "show", "animate") */
interface DrawRun {
  c: Card;
  mode: string;
  n: number;
  m: number;
  list: { ch: string; data: unknown }[];
  w: HanziWriterChar | null;
  t: number;
  how: string;
}
let drawRun: DrawRun | null = null;

const drawOn = () => LS.get("dr", "0") === "1";

/* the characters to draw: the first form of the hanzi field ("一點兒/一點" → 一點兒), hanzi only */
function drawChars(h: string | undefined) {
  const w = String(h || "").split(/[/／（(,，;；、]/)[0];
  return [...w].filter(ch => CJK.test(ch));
}

/* the stroke data saved with the book on import. If any character lacks it, nothing is returned: drawing only part
   of a word would teach it wrong. So an old import, or a restored backup without audio and strokes, shows no pad. */
async function drawData(chars: string[]) {
  const out: { ch: string; data: unknown }[] = [];
  for (const ch of chars) {
    const r = await dbGet("media", deck!.id + "|hw|" + ch).catch(() => null);
    if (!r || !r.d) {
      return [];
    }
    out.push({ ch, data: JSON.parse(new TextDecoder().decode(r.d)) });
  }
  return out;
}

/* shows the pad for a card, if the setting is on and the card has stroke data; true if it may show.
   mode "live": after an answer, the drawing starts at once. mode "peek": an earlier card seen with Back; the
   first character is shown, and Animate or Practise starts something. */
function drawStart(c: Card | null | undefined, mode?: string) {
  drawStop();
  if (!drawOn() || !c || sess.sent || sess.cl || !deck) {
    return false;
  }
  const chars = drawChars(c.h);
  if (!chars.length || chars.length > DRAW_MAX) {
    return false;
  }
  const R: DrawRun = { c, mode: mode || "live", n: 0, m: 0, list: [], w: null, t: 0, how: "" };
  drawRun = R;
  Promise.all([drawData(chars), need("strokes")]).then(([list]) => {
    if (drawRun !== R) {
      return;
    }
    if (!list.length) {
      /* no stroke data for this word: carry on as if the setting were off */
      drawRun = null;
      if (R.mode === "live") {
        drawAutoNext(1400);
      }
      return;
    }
    R.list = list;
    $("draw").classList.remove("hid");
    $("draws").classList.toggle("hid", R.mode !== "live");
    moreStrokes(false);
    drawChar(0, R.mode === "live" ? "quiz" : "show");
    if (R.mode === "live") {
      $("draw").scrollIntoView({ block: "nearest", behavior: lessMotion() ? "auto" : "smooth" });
    }
  }).catch(() => {
    /* the stroke library isn't saved yet (first use while offline): stay quiet, the answer card is enough */
    if (drawRun === R) {
      drawRun = null;
      if (R.mode === "live") {
        drawAutoNext(1400);
      }
    }
  });
  return true;
}

/* the characters above the pad: tap one to show it; the one in use is marked, the drawn ones fade */
function drawPaintChars() {
  const R = drawRun!;
  const box = $("drawc");
  box.textContent = "";
  if (R.list.length < 2) {
    return;
  }
  R.list.forEach((x, k) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = x.ch;
    b.className = k === R.n ? "p" : k < R.n && R.how === "quiz" ? "done" : "";
    b.setAttribute("aria-label", "Character " + (k + 1) + ": " + x.ch);
    b.onclick = () => {
      if (drawRun === R) {
        drawChar(k, R.how === "quiz" ? "quiz" : "show");
      }
    };
    box.appendChild(b);
  });
}

/* how: "quiz" draw it yourself, "show" the finished character, "animate" the strokes in order */
function drawChar(k: number, how: string) {
  const R = drawRun!;
  clearTimeout(R.t);
  if (R.w) {
    try {
      R.w.cancelQuiz();
    }
    catch (e) {
    }
  }
  R.n = k;
  R.how = how;
  drawPaintChars();
  const b = $("drawb");
  b.textContent = "";
  const many = R.list.length > 1;
  $("drawm").textContent = how === "quiz" ? (many ? "Draw character " + (k + 1) + " of " + R.list.length + "." : "Draw the strokes in order.") : how === "animate" ? "Stroke order." : "Animate the stroke order, or practise writing it.";
  $("draws").textContent = "Skip";
  const x = R.list[k];
  try {
    R.w = HanziWriter.create(b, x.ch, { width: DRAW_PX, height: DRAW_PX, padding: 12, showCharacter: how === "show", showOutline: how !== "quiz", showHintAfterMisses: 3,
      strokeColor: cv("--tx"), outlineColor: cv("--rule"), drawingColor: cv("--ac"), highlightColor: cv("--ok"), drawingWidth: 6,
      strokeAnimationSpeed: 1.2, delayBetweenStrokes: 200, charDataLoader: (ch, ok) => ok(x.data) });
    if (how === "animate") {
      R.w.animateCharacter();
    } else if (how === "quiz") {
      R.w.quiz({ onMistake: s => {
          $("drawm").textContent = s.mistakesOnStroke >= 3 ? "Follow the hint." : "Not quite, try that stroke again.";
        }, onComplete: s => {
          if (drawRun === R && R.n === k && R.how === "quiz") {
            drawDone(R, s.totalMistakes || 0);
          }
        } });
    }
  }
  catch (e) {
    $("drawm").textContent = "Couldn’t start the drawing pad.";
  }
}

function drawDone(R: DrawRun, slips: number) {
  R.m += slips;
  if (R.n < R.list.length - 1) {
    const k = R.n + 1;
    R.t = setTimeout(() => {
      if (drawRun === R) {
        drawChar(k, "quiz");
      }
    }, 450);
    return;
  }
  R.n = R.list.length;
  drawPaintChars();
  $("drawm").textContent = R.m ? "Done, with " + R.m + (R.m === 1 ? " slip." : " slips.") + " (Not graded.)" : "Done, no slips ✓";
  $("draws").textContent = "Next";
  R.m = 0;
  sfx("pick");
  if (R.mode !== "live") {
    return;
  }
  drawAutoNext(1200);
  if (!flashNow()) {
    $("go").focus({ preventScroll: true });
  }
}

/* "Auto-advance when right": a right typed answer moves on by itself after drawing (or when there was nothing to
   draw), as it would have without the pad */
function drawAutoNext(ms: number) {
  const L = lastRec;
  if (flashNow() || !checked || !L || L.card !== cur || L.r !== "ok" || !$("aa").checked) {
    return;
  }
  const me = cur;
  clearTimeout(autoT);
  autoT = setTimeout(() => {
    if (checked && cur === me && !$("quiz").classList.contains("hid") && !peeking()) {
      next();
    }
  }, ms);
}

/* hides the pad and forgets it; called on every new card, so callbacks from the last one do nothing.
   Stroke order goes back to the note drawer. */
function drawStop() {
  const R = drawRun;
  drawRun = null;
  if (R) {
    clearTimeout(R.t);
    if (R.w) {
      try {
        R.w.cancelQuiz();
      }
      catch (e) {
      }
    }
    if (R.list.length) {
      moreStrokes(true);
    }
  }
  $("draw").classList.add("hid");
  $("drawb").textContent = "";
  $("drawc").textContent = "";
  $("drawm").textContent = "";
  $("draws").textContent = "Skip";
}

/* Animate and Practise: the character picked above the pad (the first one once all are drawn) */
const drawPick = () => drawRun && drawRun.list.length ? (drawRun.n < drawRun.list.length ? drawRun.n : 0) : -1;
$("drawa").onclick = () => {
  const k = drawPick();
  if (k >= 0) {
    clearTimeout(autoT);
    drawChar(k, "animate");
  }
};
$("drawq").onclick = () => {
  const k = drawPick();
  if (k >= 0) {
    clearTimeout(autoT);
    drawRun!.m = 0;
    drawChar(k, "quiz");
  }
};

/* Skip: on a typed answer it moves on (like Next); on a flashcard the grade buttons still need a tap, so it only
   closes the pad */
$("draws").onclick = () => {
  if (flashNow()) {
    drawStop();
    $("fcr").querySelector<HTMLElement>(".g3")!.focus({ preventScroll: true });
    return;
  }
  if (checked) {
    next();
  }
};
$("draw").addEventListener("pointerdown", () => clearTimeout(autoT));
$("dr").checked = drawOn();
$("dr").onchange = () => LS.set("dr", $("dr").checked ? "1" : "0");
