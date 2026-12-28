/* Zhàntái · Sound effects, all made in code with Web Audio (nothing to download, works offline).
   Three families (filbert's pick, 2026-12-28; first sketched with Audiorective, here as plain Web Audio):
   - chimes, a soft electric piano in middle notes, for answers and the ride;
   - modern UI, rounded pops, ticks and swishes, for cards, switches, picks, sheets and pages;
   - paper and wood, a low thump, a wood knock, paper swishes, for stamps and the stamp book only.
   Tap and menu sounds (TAP) have a switch of their own and play about 12 dB under the answer sounds.
   Answer sounds always play: word audio still playing is stopped first, and word audio asked for after an answer
   waits until the answer sound has finished (afterSfx), so the two never overlap. Every other sound waits its turn:
   none plays over the word or lesson audio. Nothing plays while the microphone records; fast taps never pile up. */
const SFX = (() => {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let out: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  const on = () => LS.get("sfx", "1") === "1";
  const tapsOn = () => LS.get("sfxt", "1") === "1";
  const vol = () => Math.max(0, Math.min(1, +LS.get("sfxv", ".7")));
  function init(): AudioContext | null {
    if (ctx) {
      return ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) {
      return null;
    }
    ctx = new AC();
    aud.addEventListener("play", hushRide);
    master = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    master.connect(comp);
    comp.connect(ctx.destination);
    /* one small room for everything: a short, dark, quiet echo */
    const send = ctx.createGain();
    const dl = ctx.createDelay(1);
    const fb = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    send.gain.value = .14;
    dl.delayTime.value = .09;
    fb.gain.value = .3;
    lp.type = "lowpass";
    lp.frequency.value = 2200;
    master.connect(send);
    send.connect(dl);
    dl.connect(lp);
    lp.connect(fb);
    fb.connect(dl);
    lp.connect(comp);
    const n = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      d[i] = Math.random() * 2 - 1;
    }
    noise = n;
    return ctx;
  }
  /* browsers only allow sound after a tap: unlock on the first one */
  const unlock = () => {
    const c = init();
    if (c && c.state === "suspended") {
      void c.resume();
    }
  };
  addEventListener("pointerdown", unlock, { passive: true });
  addEventListener("keydown", unlock);
  /* the word or a lesson recording playing, or a voice speaking */
  const talking = () => !aud.paused && !aud.ended || "speechSynthesis" in window && speechSynthesis.speaking;
  const recording = () => typeof lsMic !== "undefined" && !!lsMic;
  const hush = () => {
    aud.pause();
    if ("speechSynthesis" in window) {
      speechSynthesis.cancel();
    }
  };
  function env(g: GainNode, t: number, peak: number, a: number, dur: number): void {
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(.0005, t + dur);
  }
  function osc(f: number, type: OscillatorType = "sine"): OscillatorNode {
    const o = ctx!.createOscillator();
    o.type = type;
    o.frequency.value = f;
    return o;
  }
  function filter(type: BiquadFilterType, f: number, q: number): BiquadFilterNode {
    const fl = ctx!.createBiquadFilter();
    fl.type = type;
    fl.frequency.value = f;
    fl.Q.value = q;
    return fl;
  }
  /** a chime: a two-operator FM electric piano note, round and warm; bright under 1 is softer */
  function ep(t: number, f: number, dur: number, peak: number, bright = 1): void {
    const car = osc(f);
    const mod = osc(f);
    const mg = ctx!.createGain();
    mg.gain.setValueAtTime(f * 1.5 * bright, t);
    mg.gain.exponentialRampToValueAtTime(f * .15 * bright + 1, t + .3);
    mod.connect(mg);
    mg.connect(car.frequency);
    const oct = osc(f * 2);
    const og = ctx!.createGain();
    og.gain.value = .12 * bright;
    const lp = filter("lowpass", 2400, .5);
    const g = ctx!.createGain();
    env(g, t, peak, .006, dur);
    car.connect(lp);
    oct.connect(og);
    og.connect(lp);
    lp.connect(g);
    g.connect(out!);
    for (const o of [car, mod, oct]) {
      o.start(t);
      o.stop(t + dur + .05);
    }
  }
  /** a rounded sine pop gliding from f0 to f1 */
  function pop(t: number, f0: number, f1: number, dur: number, peak: number): void {
    const o = osc(f0);
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur * .7);
    const g = ctx!.createGain();
    env(g, t, peak, .003, dur);
    o.connect(g);
    g.connect(out!);
    o.start(t);
    o.stop(t + dur + .03);
  }
  /** filtered noise sweeping f0 to f1, swelling to its peak at `at` of the way, then away */
  function swish(t: number, dur: number, f0: number, f1: number, peak: number, q = .9, at = .35, type: BiquadFilterType = "bandpass"): void {
    const s = ctx!.createBufferSource();
    s.buffer = noise;
    const fl = filter(type, f0, q);
    fl.frequency.setValueAtTime(f0, t);
    fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const soft = filter("lowpass", Math.min(5000, Math.max(f0, f1) * 1.6), .7);
    const g = ctx!.createGain();
    g.gain.setValueAtTime(.0005, t);
    g.gain.exponentialRampToValueAtTime(peak, t + dur * at);
    g.gain.exponentialRampToValueAtTime(.0005, t + dur);
    s.connect(fl);
    fl.connect(soft);
    soft.connect(g);
    g.connect(out!);
    s.start(t, Math.random() * .3);
    s.stop(t + dur + .03);
  }
  function tick(t: number, peak: number, f = 1800): void {
    swish(t, .018, f, f, peak, 2.5, .15);
    pop(t, f * .5, f * .45, .025, peak * .5);
  }
  /** paper and wood: a pitched thump with a dull burst under it */
  function thump(t: number, f0: number, f1: number, dur: number, peak: number, burst = .5, cut = 450): void {
    pop(t, f0, f1, dur, peak);
    swish(t, dur * .6, cut, cut * .35, peak * burst, .7, .05, "lowpass");
  }
  function knock(t: number, f: number, peak: number): void {
    for (const [m, a, d] of [[1, 1, .09], [2.4, .35, .05], [3.9, .12, .03]]) {
      const o = osc(f * m);
      const g = ctx!.createGain();
      env(g, t, peak * a, .002, d);
      o.connect(g);
      g.connect(out!);
      o.start(t);
      o.stop(t + d + .03);
    }
    swish(t, .025, 1600, 1200, peak * .35, 1.2, .1);
  }
  /** the train's motor: a smooth electric whine gliding with speed (about 250 to 550 Hz pulling away on a Xinzhuang
      line recording) and the soft roll of wheels on rails. No low buzz, so it never reads as an engine */
  function motor(t: number, dur: number, f0: number, f1: number, peak: number, fadeIn: number, hold: number): void {
    const g = ctx!.createGain();
    g.gain.setValueAtTime(.0005, t);
    g.gain.linearRampToValueAtTime(peak, t + fadeIn);
    g.gain.linearRampToValueAtTime(peak, t + hold);
    g.gain.exponentialRampToValueAtTime(.0005, t + dur);
    const lp = filter("lowpass", 1400, .5);
    lp.connect(g);
    g.connect(out!);
    for (const [m, a, type] of [[1, .5, "sine"], [2, .12, "sine"], [1.5, .06, "triangle"]] as const) {
      const o = osc(f0 * m, type);
      o.frequency.setValueAtTime(f0 * m, t);
      o.frequency.exponentialRampToValueAtTime(f1 * m, t + dur);
      const og = ctx!.createGain();
      og.gain.value = a;
      o.connect(og);
      og.connect(lp);
      o.start(t);
      o.stop(t + dur + .03);
    }
    const s = ctx!.createBufferSource();
    s.buffer = noise;
    s.loop = true;
    const bp = filter("bandpass", f0 * 1.6, .5);
    bp.frequency.setValueAtTime(f0 * 1.6, t);
    bp.frequency.exponentialRampToValueAtTime(f1 * 1.6, t + dur);
    const ng = ctx!.createGain();
    ng.gain.value = .5;
    s.connect(bp);
    bp.connect(ng);
    ng.connect(lp);
    s.start(t);
    s.stop(t + dur + .03);
  }
  const A3 = 220, C4 = 261.63, D4 = 293.66, E4 = 329.63, G4 = 392, C5 = 523.25;
  const SOUNDS: Record<string, (t: number) => void> = {
    /* answers (chimes) */
    right(t) {
      ep(t, G4, .4, .42);
      ep(t + .11, C5, .7, .5);
    },
    wrong(t) {
      ep(t, A3, .32, .5, .5);
      ep(t + .17, A3, .4, .36, .45);
    },
    almost(t) {
      ep(t, D4, .55, .45, .8);
    },
    /* the ride (chimes and the motor): depart and arrive are for the lesson header, through rideSfx below */
    depart(t) {
      [E4, G4, C5].forEach((f, i) => ep(t + i * .16, f, i === 2 ? .8 : .4, .42));
      motor(t + .42, 1.5, 230, 540, .32, .3, .8);
    },
    arrive(t) {
      motor(t, .95, 520, 210, .32, .06, .45);
      swish(t + .72, .4, 1100, 500, .25, .6, .2);
      [C5, G4, E4].forEach((f, i) => ep(t + 1 + i * .16, f, i === 2 ? .8 : .4, .42));
    },
    good(t) {
      [C4, E4, G4].forEach((f, i) => ep(t + i * .11, f, .35, .36));
      ep(t + .33, C5, 1.1, .46);
      ep(t + .33, E4, 1, .16, .6);
      ep(t + .33, G4, 1, .16, .6);
    },
    /* stamps (paper and wood) */
    ticket(t) {
      thump(t, 140, 55, .24, .68, .6, 420);
      swish(t, .05, 260, 220, .2, 1.5, .1);
    },
    seal(t) {
      knock(t, 560, .5);
      thump(t, 190, 95, .09, .35, .4, 700);
    },
    newst(t) {
      thump(t, 160, 70, .15, .6, .5, 500);
      ep(t + .17, E4, .4, .24, .6);
      ep(t + .29, G4, .6, .26, .6);
    },
    /* one stamp of several landing in a row: newst's tap alone (its notes come once, after the last) */
    newtap(t) {
      thump(t, 160, 70, .15, .6, .5, 500);
    },
    /* tap and menu sounds (modern UI; the book's pages are paper) */
    deal(t) {
      swish(t, .17, 1800, 700, .7);
      pop(t + .14, 420, 250, .06, .32);
    },
    fback(t) {
      swish(t, .11, 700, 2000, 1.1);
      tick(t + .09, .4, 1800);
    },
    ffront(t) {
      swish(t, .11, 2000, 700, .9);
      tick(t + .09, .28, 1300);
    },
    pnext(t) {
      swish(t, .32, 900, 2400, .55, .7, .45);
      [.06, .13, .22].forEach((a, i) => swish(t + a, .02, 3000, 2800, .15 - i * .03, 3, .2));
    },
    pback(t) {
      swish(t, .42, 1800, 800, .5, .7, .4);
      [.1, .24].forEach(a => swish(t + a, .025, 2400, 2200, .1, 3, .2));
    },
    on(t) {
      pop(t, 330, 620, .07, .4);
      tick(t + .005, .2, 1600);
    },
    off(t) {
      pop(t, 520, 280, .07, .34);
    },
    pick(t) {
      tick(t, .75, 1500);
    },
    saved(t) {
      ep(t, E4, .35, .28, .7);
      ep(t + .1, G4, .55, .3, .7);
    },
    sopen(t) {
      swish(t, .26, 400, 1600, .7, .6, .6);
    },
    sclose(t) {
      swish(t, .24, 1600, 400, .62, .6, .3);
    },
  };
  /* the tap and menu sounds: their own switch, quieter, and a new one cuts the last one short */
  /* the answer sounds: never skipped for the word audio, which stops for them and waits until they end */
  const ANSWER = new Set(["right", "wrong", "almost"]);
  let answerEnd = 0;
  const TAP = new Set(["deal", "fback", "ffront", "pnext", "pback", "on", "off", "pick", "saved", "sopen", "sclose"]);
  /* how long each one rings, in seconds (the rest under half a second), to count what is still sounding */
  const LEN: Record<string, number> = { depart: 1.9, arrive: 1.9, good: 1.4, right: .8, wrong: .6, almost: .6, newst: .9, saved: .7 };
  /* the ride's: a new one takes over from the last, and any word or lesson audio fades it out. Depart's three notes are
     heard first: the first word waits for them, not for the motor */
  const RIDE = new Set(["depart", "arrive", "good"]);
  const DEPART_HOLD = 1.1;
  let rideOut: GainNode | null = null;
  const hushRide = () => {
    if (rideOut && ctx) {
      rideOut.gain.setTargetAtTime(0, ctx.currentTime, .06);
      rideOut = null;
    }
  };
  const GAIN = 1.2;
  const TAP_GAIN = .8;
  const last: Record<string, number> = {};
  let ringing: number[] = [];
  let lastTap: GainNode | null = null;
  let lastTapAt = -1;
  function play(name: string, delay?: number): void {
    const tap = TAP.has(name);
    const answer = ANSWER.has(name);
    if (!on() || tap && !tapsOn() || !SOUNDS[name] || recording() || talking() && !answer) {
      return;
    }
    const c = init();
    if (!c) {
      return;
    }
    if (c.state === "suspended") {
      void c.resume();
    }
    const t = c.currentTime + .01 + (delay || 0);
    /* fast tapping: the same sound again within 70 ms, any tap sound within 45 ms of the last, or a tap sound while
       four are still sounding, is skipped */
    ringing = ringing.filter(e => e > c.currentTime);
    if (t - (last[name] ?? -1) < .07 || tap && (t - lastTapAt < .045 || ringing.length >= 4)) {
      return;
    }
    last[name] = t;
    ringing.push(t + (LEN[name] || .45));
    if (answer) {
      hush();
      answerEnd = Math.max(answerEnd, t + (LEN[name] || .45));
    }
    out = c.createGain();
    out.gain.value = vol() * GAIN * (tap ? TAP_GAIN : 1);
    out.connect(master!);
    if (RIDE.has(name)) {
      hushRide();
      rideOut = out;
      if (name === "depart") {
        answerEnd = Math.max(answerEnd, t + DEPART_HOLD);
      }
    }
    if (tap) {
      if (lastTap && t < lastTapAt + .5) {
        lastTap.gain.setTargetAtTime(0, t, .01);
      }
      lastTap = out;
      lastTapAt = t;
    }
    SOUNDS[name](t);
  }
  /** milliseconds until the last answer sound, or depart's notes, have finished (0 when none is playing) */
  const left = () => ctx ? Math.max(0, (answerEnd - ctx.currentTime) * 1000) : 0;
  return { play, left };
})();
const sfx = (n: string, d?: number) => {
  try {
    SFX.play(n, d);
  }
  catch (e) {
  }
};
/** waits for an answer sound to finish, so word audio played after an answer never sounds on top of it */
const afterSfx = async () => {
  let ms = 0;
  try {
    ms = SFX.left();
  }
  catch (e) {
  }
  if (ms > 0) {
    await new Promise(r => setTimeout(r, ms));
  }
};
/* the ride's sounds, called by the header (train.ts): the train leaving, the train arriving, a good ride */
const rideSfx = {
  depart: (d?: number) => sfx("depart", d),
  arrive: (d?: number) => sfx("arrive", d),
  good: (d?: number) => sfx("good", d),
};
