/* Zhàntái · LED boards, as in a metro car: whatever is drawn becomes lit dots on black. Shared by Home's timetable (home.ts)
   and the lesson header. The picture is only for the eye: the words stay in the page for screen readers and taps. */

/** a board's lights: amber, red, and amber turned low (still 4.5:1 on the board). */
const LED = { on: "#ffb52e", red: "#ff5546", low: "#cf9228", board: "#0a0b0b" };

/** the lights of a board w × h CSS pixels, a light every p pixels: draw paints at one canvas pixel per light, W × H of them.
    The board under it, with its lights that are off (every 2px), is the CSS class led-b; keep the canvas on even pixels */
function led(w: number, h: number, p: number, draw: (x: CanvasRenderingContext2D, W: number, H: number) => void): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.setAttribute("aria-hidden", "true");
  c.className = "led-c";
  const W = Math.floor(w / p), H = Math.floor(h / p);
  if (W < 1 || H < 1) {
    return c;
  }
  const a = document.createElement("canvas");
  a.width = W;
  a.height = H;
  const x = a.getContext("2d", { willReadFrequently: true })!;
  draw(x, W, H);
  const d = x.getImageData(0, 0, W, H).data;
  /* sharp on any screen: three canvas pixels to a CSS one, two on a plain screen */
  const s = p * (devicePixelRatio > 1 ? 3 : 2);
  c.width = W * s;
  c.height = H * s;
  c.style.width = W * p + "px";
  c.style.height = H * p + "px";
  const g = c.getContext("2d")!;
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const k = (j * W + i) * 4;
      const al = d[k + 3] / 255;
      if (al > .25) {
        g.fillStyle = `rgba(${d[k]},${d[k + 1]},${d[k + 2]},${Math.min(1, al * 1.35)})`;
        g.beginPath();
        g.arc((i + .5) * s, (j + .5) * s, s * .5, 0, 7);
        g.fill();
      }
    }
  }
  return c;
}

const ledFont = (px: number) => `700 ${px}px "Noto Sans TC","Han","Source Sans 3",sans-serif`;

/** how wide words are, in lights */
function ledWide(x: CanvasRenderingContext2D, t: string, px: number) {
  x.font = ledFont(px);
  return x.measureText(t).width;
}

/** words on a board, px lights high, from X on the line Y; gives where they end */
function ledText(x: CanvasRenderingContext2D, t: string, X: number, Y: number, px: number, col = LED.on): number {
  x.font = ledFont(px);
  x.fillStyle = col;
  x.textBaseline = "alphabetic";
  x.fillText(t, X, Y);
  return X + x.measureText(t).width;
}
