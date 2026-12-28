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

/* the numbers 0 to 9, 5 lights wide and 7 high, a row a number: type this small drawn from a font would blur */
const LED_NUM = [[14, 17, 17, 17, 17, 17, 14], [4, 12, 4, 4, 4, 4, 14], [14, 17, 1, 2, 4, 8, 31], [31, 2, 4, 2, 1, 17, 14], [2, 6, 10, 18, 31, 2, 2],
  [31, 16, 30, 1, 1, 17, 14], [6, 8, 16, 30, 17, 17, 14], [31, 1, 2, 4, 8, 8, 8], [14, 17, 17, 14, 17, 17, 14], [14, 17, 17, 15, 1, 2, 12]];

/** a number with its middle at X and its top at Y */
function ledNum(x: CanvasRenderingContext2D, n: number, X: number, Y: number, col = LED.on) {
  const s = String(n);
  let l = Math.round(X - (s.length * 6 - 1) / 2);
  x.fillStyle = col;
  for (const ch of s) {
    LED_NUM[+ch].forEach((r, j) => {
      for (let i = 0; i < 5; i++) {
        if (r >> (4 - i) & 1) {
          x.fillRect(l + i, Y + j, 1, 1);
        }
      }
    });
    l += 6;
  }
}
