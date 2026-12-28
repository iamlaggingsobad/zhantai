/* LearnTW · Landmark stamps (plan/design/METRO-THEME.md, canvas MT11, style B "solid shapes with a light fill"): our own
   simple drawings, one per station, never traced from a photo or another map. A station that two books share has one
   drawing, inked in each line's colour. Stations without a drawing keep the 第N站 ring stamp.
   Each drawing sits in a 96 box, between y 9 and 60 (the name and code go under it). f is the line's ink, t a light
   tint of it, bg the paper under the stamp (for cut-outs). */

type LmArt = (f: string, t: string, bg: string) => string;

/* fill and stroke as style, so a colour can be a CSS variable or color-mix() */
const lmF = (c: string) => `style="fill:${c}"`;
const lmS = (c: string, w: number) => `style="fill:none;stroke:${c};stroke-width:${w};stroke-linecap:round;stroke-linejoin:round"`;
/* the ground most drawings stand on */
const lmGround = (f: string, y = 58.4, x0 = 18, x1 = 78) => `<rect x="${x0}" y="${y}" width="${x1 - x0}" height="1.6" ${lmF(f)}/>`;

const LANDMARKS: Record<string, { en: string; art: LmArt }> = {
  tamsui: {
    en: "the old red fort by the river at sunset",
    art: (f, t, bg) => `<path d="M58,46a9,9 0 0 1 18,0z" ${lmF(t)}/><path d="M60,40.5l-3,-2.4M67,35.6v-3.4M74,40.5l3,-2.4" ${lmS(t, 1.4)}/>`
      + `<path d="M19,52V31h2v-2h2v2h2v-2h2v2h1v21z" ${lmF(f)}/><path d="M27,52V36h3v-3h3v3h4v-3h3v3h4v-3h3v3h3V52z" ${lmF(f)}/>`
      + `<path d="M35.5,52v-6a3,3 0 0 1 6,0v6zM30,43v-3a1.5,1.5 0 0 1 3,0v3zM44,43v-3a1.5,1.5 0 0 1 3,0v3zM21.5,40v-3a1.2,1.2 0 0 1 2.4,0v3z" ${lmF(bg)}/>`
      + `<path d="M23,29V19l6,2.5-6,2.5" ${lmS(f, 1.6)}/>` + lmGround(f, 51.2)
      + `<path d="M22,57q4,-2 8,0t8,0t8,0M50,57q4,-2 8,0t8,0t8,0" ${lmS(f, 1.6)}/><path d="M60,53.6h9l-1.6,1.8h-5.8z" ${lmF(f)}/>`,
  },
  beitou: {
    en: "the hot spring museum and a steaming pool",
    art: (f, t, bg) => `<rect x="17" y="35" width="18" height="10" ${lmF(t)}/><path d="M14,36L20,30H32L38,36z" ${lmF(f)}/><rect x="19" y="27.6" width="14" height="2.4" ${lmF(f)}/>`
      + `<path d="M20,38h3v4h-3zM24.5,38h3v4h-3zM29,38h3v4h-3z" ${lmF(bg)}/>`
      + `<path d="M22,52q26,-8 52,0q-26,8 -52,0z" ${lmF(t)}/>`
      + `<path d="M44,42q-4,-5 0,-10t0,-10M53,40q-4,-5 0,-10t0,-11M62,42q-4,-5 0,-10t0,-10" ${lmS(f, 2.4)}/>`
      + `<path d="M15,55q3,-5 7,-2q2,-3 5,0zM67,53q3,-4 6,-1q3,-2 5,2z" ${lmF(f)}/><path d="M32,52q4,2 8,0M56,52q4,2 8,0" ${lmS(f, 1.6)}/>`,
  },
  cks: {
    en: "the white memorial hall with its blue two-tier roof",
    art: (f, t, bg) => `<path d="M18,60h60v-1.8h-4v-1.8H22v1.8h-4z" ${lmF(f)}/><path d="M41,56.4h14l-1.4,-4h-11.2z" ${lmF(t)}/><path d="M42.4,54.2h11.2M41.8,55.4h12.4" ${lmS(bg, .5)}/>`
      + `<rect x="27" y="51" width="42" height="1.6" ${lmF(f)}/><rect x="30" y="38" width="36" height="13" ${lmF(t)}/>`
      + `<path d="M32,39.6h2v11.4h-2zM62,39.6h2v11.4h-2z" ${lmF(f)}/><path d="M44,51v-7.4a4,4 0 0 1 8,0v7.4z" ${lmF(f)}/>`
      + `<path d="M24,39L32.6,31.6H63.4L72,39z" ${lmF(f)}/><path d="M33.6,30.4L41,24.2H55L62.4,30.4z" ${lmF(f)}/>`
      + `<rect x="30" y="35.6" width="36" height=".9" ${lmF(bg)}/>`
      + `<rect x="47.4" y="16.6" width="1.2" height="7.6" ${lmF(f)}/><circle cx="48" cy="16.4" r="1.8" ${lmF(f)}/>`,
  },
  taipei101: {
    en: "the tower of eight stacked sections",
    art: (f, t, bg) => {
      let o = "";
      let w = "";
      for (let k = 0; k < 8; k++) {
        const y = 22 + k * 4.6;
        o += `M41.5,${(y + 4.6).toFixed(1)}L40,${y.toFixed(1)}H56L54.5,${(y + 4.6).toFixed(1)}Z`;
        w += `M44,${(y + 2.4).toFixed(1)}h8`;
      }
      return `<path d="M20,60v-8h6v-4h5v12zM65,60v-10h5v4h6v6zM31,60v-5h4v5zM60,60v-6h4v6z" ${lmF(t)}/><path d="${o}" ${lmF(f)}/><path d="${w}" ${lmS(bg, .7)}/>`
        + `<path d="M47.2,9h1.6V21h-1.6zM44.5,20h7l-1,2.2h-5zM42,58.8v-1.6h12v1.6z" ${lmF(f)}/><rect x="38" y="58.8" width="20" height="1.6" ${lmF(f)}/>` + lmGround(f, 59.6);
    },
  },
  ximen: {
    en: "the red brick octagon hall",
    art: (f, t, bg) => `<circle cx="21" cy="50" r="5.4" ${lmF(t)}/><circle cx="75" cy="50" r="5.4" ${lmF(t)}/><path d="M21,55.4v3M75,55.4v3" ${lmS(f, 1.4)}/>`
      + `<path d="M28,58V38l5,-5h30l5,5V58z" ${lmF(f)}/><rect x="43" y="26" width="10" height="8" ${lmF(f)}/><path d="M41,26.5L48,19L55,26.5z" ${lmF(f)}/><rect x="47.4" y="15" width="1.2" height="4" ${lmF(f)}/>`
      + `<path d="M33,53v-7a2.5,2.5 0 0 1 5,0v7zM45.5,58v-10a2.5,2.5 0 0 1 5,0v10zM58,53v-7a2.5,2.5 0 0 1 5,0v7z" ${lmF(bg)}/>`
      + `<path d="M28,40.6h40M28,55h40M33,38.4V58M63,38.4V58" ${lmS(bg, .8)}/><rect x="46.5" y="28" width="3" height="4" ${lmF(bg)}/>` + lmGround(f),
  },
  arena: {
    en: "the round arena dome on its wide base",
    art: (f, t, bg) => `<path d="M18,50Q48,19 78,50z" ${lmF(t)}/><path d="M32,50Q37,34 48,32.6M64,50Q59,34 48,32.6M48,32.6V50M23.6,44Q48,32 72.4,44" ${lmS(f, 1.4)}/>`
      + `<rect x="44.5" y="29.6" width="7" height="3.4" rx="1" ${lmF(f)}/><rect x="14" y="49.4" width="68" height="9" rx="1" ${lmF(f)}/>`
      + `<path d="M19,52.4v3.6M24,52.4v3.6M29,52.4v3.6M34,52.4v3.6M62,52.4v3.6M67,52.4v3.6M72,52.4v3.6M77,52.4v3.6" ${lmS(bg, 1.4)}/>`
      + `<rect x="40" y="52" width="16" height="6.4" ${lmF(bg)}/><path d="M48,52v6.4" ${lmS(f, 1)}/>`,
  },
  longshan: {
    en: "the temple roof with curled ridge ends",
    art: (f, t, bg) => `<rect x="22" y="42" width="52" height="16" ${lmF(t)}/>`
      + `<path d="M14,40.4Q24,39.4 28,32H68Q72,39.4 82,40.4L78,42.6H18z" ${lmF(f)}/><rect x="25" y="29.6" width="46" height="2.4" ${lmF(f)}/>`
      + `<path d="M25,31q-3,-5 1,-8l1.4,1.2q-2.4,3 -0.4,6.8zM71,31q3,-5 -1,-8l-1.4,1.2q2.4,3 0.4,6.8z" ${lmF(f)}/><circle cx="48" cy="26.6" r="2.6" ${lmF(f)}/>`
      + `<path d="M26,42h2.4v16H26zM36.4,42h2.4v16h-2.4zM57.2,42h2.4v16h-2.4zM67.6,42h2.4v16h-2.4zM43,47h10v11H43z" ${lmF(f)}/><rect x="47.6" y="47" width=".8" height="11" ${lmF(bg)}/>`
      + `<path d="M30.6,45h3.6v5h-3.6zM61.8,45h3.6v5h-3.6z" ${lmF(bg)}/>` + lmGround(f, 58, 16, 80),
  },
  xingtian: {
    en: "the big incense burner before the temple",
    art: (f, t, bg) => `<path d="M14,33.4Q24,32.6 27,27H69Q72,32.6 82,33.4L79,35H17z" ${lmF(t)}/><rect x="20" y="35" width="56" height="8" ${lmF(t)}/>`
      + `<path d="M20.4,37.6v4.6M75.6,37.6v4.6" ${lmS(f, 1)}/><ellipse cx="20.4" cy="44.4" rx="2" ry="2.6" ${lmF(f)}/><ellipse cx="75.6" cy="44.4" rx="2" ry="2.6" ${lmF(f)}/>`
      + `<path d="M48,29q-4,-4 0,-8t0,-8M43.6,31q-3,-3 -1,-7M52.4,31q3,-3 1,-7" ${lmS(f, 1.6)}/>`
      + `<path d="M44,43.5V31.5M48,43.5V29.5M52,43.5V31.5" ${lmS(f, 1.2)}/>`
      + `<path d="M30,46.5h36q0,9 -8,11h-20q-8,-2 -8,-11z" ${lmF(f)}/><rect x="28" y="43.4" width="40" height="3" rx="1.5" ${lmF(f)}/>`
      + `<path d="M30,44v-6h3v6zM63,44v-6h3v6zM36,56l-2,4h3l1.5,-4zM60,56l2,4h-3l-1.5,-4zM46.5,57v3h3v-3z" ${lmF(f)}/>`
      + `<rect x="34" y="49.6" width="28" height="1.2" ${lmF(bg)}/><path d="M42,53.6h12" ${lmS(bg, 1)}/>`,
  },
  banqiao: {
    en: "the garden wall with a round moon gate",
    art: (f, t, bg) => `<rect x="18" y="34" width="60" height="24.4" ${lmF(t)}/><circle cx="48" cy="46.6" r="10" ${lmF(bg)}/>`
      + `<path d="M48,56.6v-6" ${lmS(f, 1.6)}/><circle cx="49.4" cy="47.6" r="4" ${lmF(f)}/>`
      + `<path d="M15,34.4h66l-3.4,-4.4h-59.2z" ${lmF(f)}/><rect x="20" y="28.2" width="56" height="1.6" ${lmF(f)}/>`
      + `<rect x="23" y="41" width="8" height="8" ${lmF(bg)}/><rect x="65" y="41" width="8" height="8" ${lmF(bg)}/><path d="M27,41v8M23,45h8M69,41v8M65,45h8" ${lmS(f, 1)}/>`
      + lmGround(f, 58, 16, 80),
  },
  songshanair: {
    en: "a plane climbing over the runway and the control tower",
    art: (f, t, bg) => `<rect x="66" y="36" width="6" height="22" ${lmF(t)}/><path d="M62,30h14l-2,6h-10z" ${lmF(f)}/><rect x="68.5" y="25" width="1" height="5" ${lmF(f)}/>`
      + `<g transform="rotate(-12 40 34)"><path d="M22,34.5q0,-2.5 3,-2.5h28q6,0 8,2.5q-2,2.5 -8,2.5h-28q-3,0 -3,-2.5zM22,34L18,25.6h4l6,6.4zM36,35l-6,8h4l10,-7z" ${lmF(f)}/>`
      + `<rect x="30" y="33.4" width="22" height="1" ${lmF(bg)}/></g>`
      + `<rect x="16" y="54" width="48" height="4.4" ${lmF(t)}/><path d="M20,56.2h5M30,56.2h5M40,56.2h5M50,56.2h5" ${lmS(f, 1)}/>` + lmGround(f, 58.4, 16, 80),
  },
  zoo: {
    en: "a panda's face, with bamboo",
    art: (f, t, bg) => `<circle cx="35" cy="27.4" r="6" ${lmF(f)}/><circle cx="61" cy="27.4" r="6" ${lmF(f)}/><ellipse cx="48" cy="41" rx="17" ry="15" ${lmF(t)}/>`
      + `<ellipse cx="41" cy="39.4" rx="4" ry="5.6" transform="rotate(25 41 39.4)" ${lmF(f)}/><ellipse cx="55" cy="39.4" rx="4" ry="5.6" transform="rotate(-25 55 39.4)" ${lmF(f)}/>`
      + `<circle cx="41.6" cy="38.6" r="1.4" ${lmF(bg)}/><circle cx="54.4" cy="38.6" r="1.4" ${lmF(bg)}/><ellipse cx="48" cy="46.4" rx="2.6" ry="1.8" ${lmF(f)}/>`
      + `<path d="M48,48.2v1.4M45.4,50.6q2.6,1.6 5.2,0" ${lmS(f, 1.2)}/>`
      + `<path d="M74,58.4V34M74,44l4,-3M74,50l-4,-3" ${lmS(f, 1.6)}/><path d="M73,40.6h2M73,47h2" ${lmS(bg, .8)}/><path d="M78,41q3,-1 4,-4q-3,0 -4,4zM70,47q-3,-1 -4,-4q3,0 4,4z" ${lmF(f)}/>` + lmGround(f, 58.4, 18, 80),
  },
  hongshulin: {
    en: "mangroves on their roots in the water, with an egret",
    art: (f, t, bg) => `<path d="M14,50q34,-4 68,0v6H14z" ${lmF(t)}/><circle cx="30" cy="31" r="10" ${lmF(f)}/><circle cx="40" cy="27" r="8" ${lmF(f)}/><circle cx="60" cy="33" r="9" ${lmF(f)}/>`
      + `<path d="M34,36v14M30,40q-6,4 -8,10M30,40q1,6 -2,10M38,40q4,5 8,10M60,40v12M60,44q-5,3 -7,8M60,44q5,3 7,8" ${lmS(f, 1.6)}/>`
      + `<path d="M72,46q3,-6 0,-12q4,0 5,-3l3,1q-4,1 -4,4q2,6 -2,10zM74,46v5M76,46v5" ${lmF(f)}/><path d="M18,57q4,-2 8,0t8,0M56,57q4,-2 8,0t8,0" ${lmS(f, 1.4)}/>`,
  },
  shilin: {
    en: "the palace museum with its green-tiled roofs",
    art: (f, t, bg) => `<path d="M16,60h64v-2H16zM26,58h44v-2.4H26z" ${lmF(f)}/><rect x="30" y="38" width="36" height="17.6" ${lmF(t)}/>`
      + `<path d="M22,39Q30,38 34,32H62Q66,38 74,39L72,40.6H24z" ${lmF(f)}/><path d="M36,31Q41,30.4 43,26H53Q55,30.4 60,31L58.6,32.4H37.4z" ${lmF(f)}/>`
      + `<path d="M34,42h3v10h-3zM42,42h3v10h-3zM51,42h3v10h-3zM59,42h3v10h-3z" ${lmF(bg)}/><path d="M18,48h8v8h-8zM70,48h8v8h-8z" ${lmF(t)}/><path d="M17,48.4l5,-3 5,3M69,48.4l5,-3 5,3" ${lmS(f, 1.4)}/>`,
  },
  jiantan: {
    en: "the night market stalls under strings of lanterns",
    art: (f, t, bg) => `<path d="M20,26q14,7 28,0q14,7 28,0" ${lmS(f, 1)}/><circle cx="26" cy="29.2" r="2.2" ${lmF(f)}/><circle cx="37" cy="31" r="2.2" ${lmF(f)}/><circle cx="59" cy="31" r="2.2" ${lmF(f)}/><circle cx="70" cy="29.2" r="2.2" ${lmF(f)}/>`
      + `<path d="M16,40l4,-6h20l4,6zM52,40l4,-6h20l4,6z" ${lmF(f)}/><path d="M20,34v6M24,34v6M28,34v6M32,34v6M36,34v6M56,34v6M60,34v6M64,34v6M68,34v6M72,34v6" ${lmS(bg, .9)}/>`
      + `<rect x="18" y="40" width="24" height="18" ${lmF(t)}/><rect x="54" y="40" width="24" height="18" ${lmF(t)}/><path d="M18,46h24M54,46h24" ${lmS(f, 1.4)}/>`
      + `<path d="M24,49h12v9H24zM60,49h12v9H60z" ${lmF(f)}/><path d="M46,58v-22q2,-3 4,0v22" ${lmS(f, 1)}/>` + lmGround(f, 58.4),
  },
  yuanshan: {
    en: "the red palace-style hotel on its hill",
    art: (f, t, bg) => `<path d="M12,60q18,-14 36,-14t36,14z" ${lmF(t)}/><rect x="26" y="33" width="44" height="14" ${lmF(f)}/>`
      + `<path d="M20,34Q28,33 31,27H65Q68,33 76,34L74,35.6H22z" ${lmF(f)}/><path d="M34,26Q39,25 41,20.4H55Q57,25 62,26L60.6,27.4H35.4z" ${lmF(f)}/>`
      + `<path d="M29,37h38M29,41h38M29,45h38" ${lmS(bg, 1)}/><path d="M31,35.6v11M38,35.6v11M45,35.6v11M51,35.6v11M58,35.6v11M65,35.6v11" ${lmS(bg, .7)}/><circle cx="48" cy="19" r="1.6" ${lmF(f)}/>`,
  },
  zhongshan: {
    en: "the white film house among the shade trees",
    art: (f, t, bg) => `<circle cx="20" cy="38" r="7" ${lmF(t)}/><circle cx="76" cy="38" r="7" ${lmF(t)}/><path d="M20,45v13M76,45v13" ${lmS(f, 1.6)}/>`
      + `<rect x="30" y="32" width="36" height="26" ${lmF(f)}/><path d="M27,33l21,-10 21,10z" ${lmF(f)}/>`
      + `<path d="M33,36h30v8H33zM33,48h30v10H33z" ${lmF(bg)}/><path d="M33,40h30M38,36v8M43,36v8M48,36v8M53,36v8M58,36v8M38,48v10M58,48v10" ${lmS(f, 1)}/>`
      + `<path d="M43,58v-6a5,5 0 0 1 10,0v6z" ${lmF(t)}/>` + lmGround(f),
  },
  taipeimain: {
    en: "the big main station hall with its tiled roof",
    art: (f, t, bg) => `<rect x="18" y="36" width="60" height="22" ${lmF(t)}/><path d="M14,37.4Q22,36.6 25,30H71Q74,36.6 82,37.4L80,39H16z" ${lmF(f)}/>`
      + `<rect x="26" y="27.6" width="44" height="2.4" ${lmF(f)}/>`
      + `<path d="M22,42h3v16h-3zM29,42h3v16h-3zM36,42h3v16h-3zM57,42h3v16h-3zM64,42h3v16h-3zM71,42h3v16h-3z" ${lmF(f)}/>`
      + `<path d="M41,58V45h14v13z" ${lmF(f)}/><path d="M43.4,47.6h9.2v4h-9.2z" ${lmF(bg)}/>` + lmGround(f),
  },
  dongmen: {
    en: "a bamboo steamer of soup dumplings",
    art: (f, t, bg) => `<path d="M38,28q-3,-4 0,-8t0,-8M48,26q-3,-4 0,-8t0,-8M58,28q-3,-4 0,-8t0,-8" ${lmS(t, 2)}/>`
      + `<path d="M28,36q2,-6 8,-6t8,6zM40,36q2,-7 8,-7t8,7zM52,36q2,-6 8,-6t8,6z" ${lmF(t)}/>`
      + `<path d="M33,31.4l3,-2 3,2M45,30.4l3,-2 3,2M57,31.4l3,-2 3,2" ${lmS(f, 1)}/>`
      + `<rect x="20" y="36" width="56" height="16" rx="3" ${lmF(f)}/><path d="M20,41h56M20,47h56" ${lmS(bg, 1)}/><path d="M28,41v6M38,41v6M48,41v6M58,41v6M68,41v6" ${lmS(bg, .7)}/>`
      + `<path d="M24,52h48l-2,4H26z" ${lmF(f)}/><path d="M64,36l8,-10M68,37l8,-9" ${lmS(f, 1.6)}/>`,
  },
  daanpark: {
    en: "the park's big trees, its pond and an egret",
    art: (f, t, bg) => `<circle cx="27" cy="30" r="11" ${lmF(f)}/><circle cx="40" cy="26" r="9" ${lmF(f)}/><circle cx="66" cy="32" r="10" ${lmF(f)}/>`
      + `<path d="M30,41v14M40,35v18M66,42v13" ${lmS(f, 2)}/><path d="M18,55q30,-6 60,0q-30,6 -60,0z" ${lmF(t)}/>`
      + `<path d="M50,52q2,-6 0,-11q3,0 4,-3l2.4,.8q-3,1 -3,3.6q2,6 -1,9.6zM51.6,52v3" ${lmF(f)}/><path d="M24,56q3,1.4 6,0M62,56q3,1.4 6,0" ${lmS(bg, 1)}/>`,
  },
  daan: {
    en: "a cup of bubble tea from the shops along the road",
    art: (f, t, bg) => `<path d="M33,30h30l-4,28H37z" ${lmF(t)}/><path d="M31,26h34v4H31z" ${lmF(f)}/><path d="M36,26q12,-8 24,0" ${lmF(f)}/>`
      + `<path d="M52,24l5,-11" ${lmS(f, 2.4)}/><circle cx="41" cy="53" r="2" ${lmF(f)}/><circle cx="46" cy="55" r="2" ${lmF(f)}/><circle cx="51" cy="52.6" r="2" ${lmF(f)}/><circle cx="56" cy="54.6" r="2" ${lmF(f)}/><circle cx="44" cy="50" r="2" ${lmF(f)}/><circle cx="54" cy="49.6" r="2" ${lmF(f)}/>`
      + `<path d="M34.6,36h26.8" ${lmS(f, 1)}/>` + lmGround(f, 58.4, 24, 72),
  },
  xiangshan: {
    en: "the city tower seen from the rocks of Elephant Mountain",
    art: (f, t, bg) => `<path d="M12,58q14,-26 30,-30q10,-2 18,6q12,10 24,24z" ${lmF(t)}/>`
      + `<path d="M58.6,42L58,38.2H63L62.4,42zM58,38.2L57.4,34.4H63.6L63,38.2zM57.4,34.4L56.8,30.6H64.2L63.6,34.4zM56.8,30.6L56.2,26.8H64.8L64.2,30.6z" ${lmF(f)}/><rect x="59.9" y="18" width="1.2" height="9" ${lmF(f)}/>`
      + `<path d="M18,58q4,-8 10,-8q6,0 8,8zM30,52q2,-6 7,-6q5,0 6,6z" ${lmF(f)}/><path d="M44,58l4,-3h4l4,-3h4" ${lmS(f, 1.4)}/>`
      + `<circle cx="33" cy="42" r="2.2" ${lmF(f)}/><path d="M33,44v4M31,46h4M33,48l-2,3M33,48l2,3" ${lmS(f, 1.2)}/>` + lmGround(f),
  },
  guangci: {
    en: "the small temple with its swallowtail roof",
    art: (f, t, bg) => `<rect x="28" y="38" width="40" height="20" ${lmF(t)}/><path d="M18,38Q28,37 31,30H65Q68,37 78,38L75,40H21z" ${lmF(f)}/>`
      + `<path d="M31,31q-4,-4 -1,-8l1.4,1q-2,3 .6,6.4zM65,31q4,-4 1,-8l-1.4,1q2,3 -.6,6.4z" ${lmF(f)}/><path d="M38,28h20" ${lmS(f, 1.6)}/><circle cx="48" cy="25" r="2.2" ${lmF(f)}/>`
      + `<path d="M42,58V46h12v12zM31,43h7v6h-7zM58,43h7v6h-7z" ${lmF(f)}/><path d="M48,46v12" ${lmS(bg, .8)}/>`
      + `<ellipse cx="22" cy="46" rx="2.4" ry="3" ${lmF(f)}/><ellipse cx="74" cy="46" rx="2.4" ry="3" ${lmF(f)}/>` + lmGround(f),
  },
  xindian: {
    en: "the suspension bridge over the green lake, with a swan boat",
    art: (f, t, bg) => `<path d="M14,50h68v8H14z" ${lmF(t)}/><path d="M22,48V22M74,48V22" ${lmS(f, 2.6)}/>`
      + `<path d="M22,24q26,26 52,0" ${lmS(f, 1.6)}/><path d="M16,44q6,-1 6,-20M80,44q-6,-1 -6,-20" ${lmS(f, 1)}/><path d="M14,46h68" ${lmS(f, 2.2)}/>`
      + `<path d="M30,42v4M36,44.6v1.4M42,45.4v.6M54,45.4v.6M60,44.6v1.4M66,42v4" ${lmS(f, .9)}/>`
      + `<path d="M40,55h14q2,-4 -2,-4h-2q0,-4 3,-4l-1,-2q-5,0 -5,6h-6z" ${lmF(f)}/><path d="M20,55q3,-1.4 6,0M64,55q3,-1.4 6,0" ${lmS(bg, 1)}/>`,
  },
  qizhang: {
    en: "the one-stop train on the short branch line",
    art: (f, t, bg) => `<path d="M18,56h60" ${lmS(f, 1.6)}/><path d="M20,59h56" ${lmS(f, 1)}/><path d="M24,56v3M32,56v3M40,56v3M48,56v3M56,56v3M64,56v3M72,56v3" ${lmS(f, 1)}/>`
      + `<path d="M22,52V34q0,-6 6,-6h34q10,0 12,10l2,14z" ${lmF(f)}/>`
      + `<path d="M27,33h7v7h-7zM37,33h7v7h-7zM47,33h7v7h-7zM57,33h6v7h-6zM66,33h4q3,1 4,7h-8z" ${lmF(bg)}/><rect x="22" y="44" width="54" height="2" ${lmF(t)}/>`
      + `<circle cx="32" cy="54" r="2.4" ${lmF(f)}/><circle cx="64" cy="54" r="2.4" ${lmF(f)}/>`,
  },
  dapinglin: {
    en: "the ring line's train on its tall viaduct",
    art: (f, t, bg) => `<path d="M14,36h68v4H14z" ${lmF(f)}/><path d="M24,40v18M48,40v18M72,40v18" ${lmS(f, 3)}/><path d="M18,40l6,4 6,-4M42,40l6,4 6,-4M66,40l6,4 6,-4" ${lmF(f)}/>`
      + `<path d="M20,35V25q0,-4 4,-4h38q8,0 10,8l1,6z" ${lmF(t)}/><path d="M24,25h7v5h-7zM34,25h7v5h-7zM44,25h7v5h-7zM54,25h7v5h-7z" ${lmF(f)}/>`
      + `<path d="M64,24h4q3,1 4,6h-8z" ${lmF(f)}/>` + lmGround(f),
  },
  jingmei: {
    en: "the bridge over the river, with a bike on the riverside path",
    art: (f, t, bg) => `<path d="M14,50h68v6H14z" ${lmF(t)}/><path d="M14,40h68v3H14z" ${lmF(f)}/><path d="M18,50q8,-12 16,0M40,50q8,-12 16,0M62,50q8,-12 16,0" ${lmF(f)}/>`
      + `<path d="M18,40v-4M26,40v-4M34,40v-4M42,40v-4M50,40v-4M58,40v-4M66,40v-4M74,40v-4M16,36h64" ${lmS(f, 1)}/>`
      + `<circle cx="38" cy="29" r="3.4" ${lmS(f, 1.2)}/><circle cx="50" cy="29" r="3.4" ${lmS(f, 1.2)}/><path d="M38,29l4,-6h6l2,6M42,23l2,6h-6M47,21h3" ${lmS(f, 1.2)}/>`
      + `<path d="M22,54q3,-1.4 6,0M66,54q3,-1.4 6,0" ${lmS(bg, 1)}/>` + lmGround(f, 58),
  },
  wanlong: {
    en: "a market stall piled with fruit and greens",
    art: (f, t, bg) => `<path d="M16,34l4,-10h56l4,10z" ${lmF(f)}/><path d="M23,24l-2,10M32,24l-1,10M41,24v10M50,24l0,10M59,24l1,10M68,24l2,10" ${lmS(bg, 1.4)}/>`
      + `<path d="M20,34v24M76,34v24" ${lmS(f, 1.6)}/><path d="M22,46h52v12H22z" ${lmF(t)}/>`
      + `<circle cx="30" cy="42.6" r="3.4" ${lmF(f)}/><circle cx="37" cy="43" r="3" ${lmF(f)}/><circle cx="33.4" cy="38.6" r="3" ${lmF(f)}/>`
      + `<path d="M48,46q-4,-8 0,-10q4,2 0,10M53,46q-2,-9 3,-10q2,4 -3,10" ${lmF(f)}/><path d="M62,46h12l-2,-6h-8z" ${lmF(f)}/><path d="M22,50h52" ${lmS(f, 1)}/>` + lmGround(f),
  },
  gongguan: {
    en: "the university library behind its palm-lined avenue",
    art: (f, t, bg) => `<rect x="34" y="34" width="28" height="24" ${lmF(t)}/><path d="M30,35l18,-9 18,9z" ${lmF(f)}/><path d="M37,38h3v18h-3zM43,38h3v18h-3zM50,38h3v18h-3zM56,38h3v18h-3z" ${lmF(f)}/>`
      + `<path d="M24,58V33M72,58V33" ${lmS(f, 1.8)}/>`
      + `<path d="M24,33q-6,-2 -8,2q4,-4 8,-2q-2,-6 -6,-6q6,0 6,6q2,-6 8,-6q-6,2 -8,6q6,-1 8,3q-4,-3 -8,-3zM72,33q-6,-2 -8,2q4,-4 8,-2q-2,-6 -6,-6q6,0 6,6q2,-6 8,-6q-6,2 -8,6q6,-1 8,3q-4,-3 -8,-3z" ${lmF(f)}/>` + lmGround(f),
  },
  taipower: {
    en: "the tall power company tower and its lines",
    art: (f, t, bg) => `<rect x="38" y="16" width="20" height="42" ${lmF(f)}/><path d="M41,20h14M41,24h14M41,28h14M41,32h14M41,36h14M41,40h14M41,44h14M41,48h14M41,52h14" ${lmS(bg, 1)}/>`
      + `<path d="M24,58l4,-26 4,26M22,38h12M23,44h10M28,32v-4" ${lmS(f, 1.4)}/><path d="M72,58l-4,-26 -4,26M74,38H62M73,44H63M68,32v-4" ${lmS(f, 1.4)}/>`
      + `<path d="M22,38q-10,4 -10,12M74,38q10,4 10,12" ${lmS(t, 1.2)}/><path d="M48,9l-4,6h3l-2,5 6,-7h-3l2,-4z" ${lmF(f)}/>` + lmGround(f),
  },
  guting: {
    en: "the old wooden Japanese house among the trees",
    art: (f, t, bg) => `<circle cx="70" cy="34" r="10" ${lmF(t)}/><path d="M70,44v14" ${lmS(f, 2)}/>`
      + `<rect x="22" y="40" width="40" height="16" ${lmF(t)}/><path d="M16,41L28,30H56L68,41z" ${lmF(f)}/><path d="M24,31h36" ${lmS(f, 2)}/>`
      + `<path d="M25,43h34" ${lmS(f, 1)}/><path d="M27,45h6v9h-6zM36,45h6v9h-6zM45,45h6v9h-6zM54,45h5v9h-5z" ${lmF(f)}/><path d="M30,45v9M39,45v9M48,45v9" ${lmS(bg, .7)}/>`
      + `<path d="M20,56h44v2H20z" ${lmF(f)}/>` + lmGround(f, 58.4, 16, 80),
  },
  beimen: {
    en: "the old North Gate of the city wall",
    art: (f, t, bg) => `<path d="M18,58V40h60v18z" ${lmF(f)}/><path d="M40,58V49a8,8 0 0 1 16,0v9z" ${lmF(bg)}/>`
      + `<path d="M21,38h54v2H21z" ${lmF(f)}/><rect x="28" y="28" width="40" height="10" ${lmF(t)}/><path d="M22,29.4Q30,28.8 33,22H63Q66,28.8 74,29.4L72,31H24z" ${lmF(f)}/>`
      + `<path d="M34,32h4v4h-4zM46,32h4v4h-4zM58,32h4v4h-4z" ${lmF(f)}/><path d="M18,44h22M56,44h22M18,49h22M56,49h22M18,54h22M56,54h22" ${lmS(bg, .7)}/>` + lmGround(f, 58, 16, 80),
  },
  songjiang: {
    en: "the office towers along Nanjing East Road",
    art: (f, t, bg) => `<rect x="18" y="30" width="14" height="28" ${lmF(t)}/><rect x="34" y="16" width="16" height="42" ${lmF(f)}/><rect x="52" y="24" width="12" height="34" ${lmF(t)}/><rect x="66" y="34" width="12" height="24" ${lmF(f)}/>`
      + `<path d="M38,20v34M42,20v34M46,20v34" ${lmS(bg, .9)}/><path d="M69,38h6M69,42h6M69,46h6M69,50h6" ${lmS(bg, 1)}/><path d="M21,34h8M21,39h8M21,44h8M55,28h6M55,33h6M55,38h6" ${lmS(f, 1)}/>` + lmGround(f),
  },
  songshan: {
    en: "the lit gate of the night market and the temple behind",
    art: (f, t, bg) => `<path d="M30,30Q36,29 38,24H58Q60,29 66,30L64,31.6H32z" ${lmF(t)}/><rect x="36" y="31.6" width="24" height="10" ${lmF(t)}/>`
      + `<path d="M18,58V30h4v28zM74,58V30h4v28z" ${lmF(f)}/><path d="M14,30q34,-14 68,0v6q-34,-14 -68,0z" ${lmF(f)}/>`
      + `<path d="M24,40q24,-6 48,0" ${lmS(f, 1)}/><circle cx="30" cy="40.6" r="2" ${lmF(f)}/><circle cx="42" cy="38.6" r="2" ${lmF(f)}/><circle cx="54" cy="38.6" r="2" ${lmF(f)}/><circle cx="66" cy="40.6" r="2" ${lmF(f)}/>`
      + `<path d="M30,58v-8h12v8zM54,58v-8h12v8z" ${lmF(t)}/>` + lmGround(f),
  },
  nangangex: {
    en: "the exhibition hall under its long wavy roof",
    art: (f, t, bg) => `<path d="M14,34q17,-8 34,0t34,0v4q-17,-8 -34,0t-34,0z" ${lmF(f)}/><rect x="18" y="38" width="60" height="20" ${lmF(t)}/>`
      + `<path d="M24,40v18M32,40v18M40,40v18M56,40v18M64,40v18M72,40v18" ${lmS(f, 1)}/><path d="M18,46h60" ${lmS(f, 1)}/><path d="M43,58V48h10v10z" ${lmF(f)}/>`
      + `<path d="M20,28l3,-4M28,25l2,-4" ${lmS(t, 1.4)}/>` + lmGround(f),
  },
  cityhall: {
    en: "the city hall, wide and low, under the tall towers",
    art: (f, t, bg) => `<rect x="62" y="18" width="10" height="28" ${lmF(t)}/><rect x="24" y="22" width="10" height="24" ${lmF(t)}/>`
      + `<rect x="16" y="40" width="64" height="18" ${lmF(f)}/><rect x="38" y="30" width="20" height="10" ${lmF(f)}/>`
      + `<path d="M20,44h56M20,48h56M20,52h56" ${lmS(bg, 1)}/><path d="M41,33h14M41,36h14" ${lmS(bg, 1)}/><path d="M43,58v-6h10v6z" ${lmF(bg)}/><path d="M48,30v-6M48,24h5v3h-5" ${lmS(f, 1.2)}/>` + lmGround(f),
  },
  sysmemorial: {
    en: "the memorial hall with its curving yellow roof",
    art: (f, t, bg) => `<path d="M16,60h64v-2H16zM22,58h52v-2.4H22z" ${lmF(f)}/><rect x="26" y="38" width="44" height="17.6" ${lmF(t)}/>`
      + `<path d="M14,34Q26,38 34,30H62Q70,38 82,34L76,40H20z" ${lmF(f)}/><path d="M34,30Q42,24 48,22Q54,24 62,30z" ${lmF(f)}/>`
      + `<path d="M29,40h2.4v15.6H29zM35,40h2.4v15.6H35zM41,40h2.4v15.6H41zM52.6,40H55v15.6h-2.4zM58.6,40H61v15.6h-2.4zM64.6,40H67v15.6h-2.4z" ${lmF(f)}/><path d="M45,56V44h6v12z" ${lmF(f)}/>`,
  },
  zxdunhua: {
    en: "the tree-lined boulevard and the bookshop that never closes",
    art: (f, t, bg) => `<circle cx="20" cy="30" r="8" ${lmF(f)}/><circle cx="76" cy="30" r="8" ${lmF(f)}/><path d="M20,38v20M76,38v20" ${lmS(f, 2)}/>`
      + `<path d="M48,30q-8,-4 -16,0v24q8,-4 16,0q8,-4 16,0V30q-8,-4 -16,0z" ${lmF(t)}/><path d="M48,30v24M32,30v24q8,-4 16,0q8,-4 16,0V30" ${lmS(f, 1.6)}/>`
      + `<path d="M36,36q5,-2 9,0M36,40q5,-2 9,0M36,44q5,-2 9,0M51,36q5,-2 9,0M51,40q5,-2 9,0M51,44q5,-2 9,0" ${lmS(f, 1)}/>` + lmGround(f),
  },
  zxfuxing: {
    en: "the department store and a shopping bag",
    art: (f, t, bg) => `<rect x="22" y="26" width="30" height="32" ${lmF(t)}/><path d="M26,32h22M26,38h22M26,44h22M26,50h22" ${lmS(f, 1)}/><path d="M20,26h34v-3H20z" ${lmF(f)}/>`
      + `<path d="M56,36h20l2,22H54z" ${lmF(f)}/><path d="M61,36v-4a5,5 0 0 1 10,0v4" ${lmS(f, 1.6)}/><circle cx="66" cy="46" r="4" ${lmF(bg)}/>` + lmGround(f),
  },
  fareastern: {
    en: "the big hospital and its cross",
    art: (f, t, bg) => `<rect x="20" y="28" width="56" height="30" ${lmF(t)}/><rect x="36" y="18" width="24" height="40" ${lmF(f)}/>`
      + `<path d="M24,33h8M24,38h8M24,43h8M24,48h8M64,33h8M64,38h8M64,43h8M64,48h8" ${lmS(f, 1.6)}/>`
      + `<path d="M45,22h6v4h4v6h-4v4h-6v-4h-4v-6h4z" ${lmF(bg)}/><path d="M40,42h16M40,47h16" ${lmS(bg, 1)}/><path d="M44,58v-7h8v7z" ${lmF(bg)}/>` + lmGround(f),
  },
  tucheng: {
    en: "a tung tree in white May blossom",
    art: (f, t, bg) => `<path d="M48,58V36M48,44l-10,-8M48,40l10,-8" ${lmS(f, 2.4)}/><circle cx="48" cy="28" r="18" ${lmF(t)}/>`
      + `<path d="M48,58V38M48,46l-10,-8M48,42l10,-8" ${lmS(f, 2.4)}/>`
      + [[36, 22], [46, 16], [58, 21], [40, 32], [56, 32], [30, 30], [64, 29], [48, 26]].map(([x, y]) => `<g transform="translate(${x} ${y})"><path d="M0,-3l1,2 2.4,-.2 -1.4,1.8 1,2 -2.6,-.6 -2,1.4 .2,-2.4 -2,-1.4 2.6,-.4z" ${lmF(f)}/><circle r=".8" ${lmF(bg)}/></g>`).join("")
      + `<path d="M24,56l2,-2M70,56l-2,-2M62,52l2,-2" ${lmS(f, 1.4)}/>` + lmGround(f),
  },
  dingpu: {
    en: "the end of the line: a train at the buffer stop",
    art: (f, t, bg) => `<path d="M16,56h56" ${lmS(f, 1.6)}/><path d="M18,59h52" ${lmS(f, 1)}/>`
      + `<path d="M16,52V34q0,-6 6,-6h30q8,0 10,10l2,14z" ${lmF(t)}/><path d="M20,33h7v7h-7zM30,33h7v7h-7zM40,33h7v7h-7zM52,33h3q3,1 4,7h-7z" ${lmF(f)}/>`
      + `<circle cx="26" cy="54" r="2.4" ${lmF(f)}/><circle cx="54" cy="54" r="2.4" ${lmF(f)}/>`
      + `<path d="M72,58V44h8v14zM70,44h12v-3H70z" ${lmF(f)}/><path d="M72,48h8M72,52h8" ${lmS(bg, 1)}/>`,
  },
  huilong: {
    en: "green hills at the end of the line",
    art: (f, t, bg) => `<path d="M12,52q12,-22 26,-18q8,-14 22,-8q14,4 24,26z" ${lmF(t)}/><path d="M38,34q4,4 2,10M60,26q-4,6 0,14" ${lmS(f, 1.2)}/>`
      + `<rect x="58" y="42" width="12" height="8" ${lmF(f)}/><path d="M56,42.6l8,-5 8,5z" ${lmF(f)}/><path d="M62,50v-4h3v4" ${lmF(bg)}/>`
      + `<path d="M14,54h68v4H14z" ${lmF(f)}/><path d="M18,56h4M28,56h4M38,56h4M48,56h4M58,56h4M68,56h4" ${lmS(bg, 1)}/><circle cx="26" cy="22" r="4" ${lmF(t)}/>`,
  },
  fujen: {
    en: "the university chapel and its bell tower",
    art: (f, t, bg) => `<rect x="24" y="36" width="32" height="22" ${lmF(t)}/><path d="M22,37l18,-10 18,10z" ${lmF(f)}/>`
      + `<rect x="58" y="26" width="12" height="32" ${lmF(f)}/><path d="M56,27l8,-8 8,8z" ${lmF(f)}/><path d="M64,19V13M61,15.4h6" ${lmS(f, 1.4)}/>`
      + `<path d="M61,32v-2a3,3 0 0 1 6,0v2z" ${lmF(bg)}/><path d="M36,58v-8a4,4 0 0 1 8,0v8z" ${lmF(f)}/><circle cx="40" cy="31.6" r="2.4" ${lmF(bg)}/>`
      + `<path d="M28,42h4v6h-4zM48,42h4v6h-4z" ${lmF(f)}/><path d="M61,38h6M61,44h6M61,50h6" ${lmS(bg, 1)}/>` + lmGround(f),
  },
  xinzhuang: {
    en: "the baseball stadium, its lights and a ball",
    art: (f, t, bg) => `<path d="M14,58q34,-24 68,0z" ${lmF(t)}/><path d="M48,58l-12,-10 12,-10 12,10z" ${lmS(f, 1.4)}/><path d="M48,58l-16,-14M48,58l16,-14" ${lmS(f, 1)}/>`
      + `<path d="M26,46V24M70,46V24" ${lmS(f, 1.6)}/><rect x="21" y="18" width="10" height="6" ${lmF(f)}/><rect x="65" y="18" width="10" height="6" ${lmF(f)}/>`
      + `<path d="M23,21h6M67,21h6" ${lmS(bg, 1)}/><circle cx="48" cy="26" r="6" ${lmF(f)}/><path d="M44,22q2,4 0,8M52,22q-2,4 0,8" ${lmS(bg, .8)}/>` + lmGround(f),
  },
  xianse: {
    en: "the temple's stone gate with three openings",
    art: (f, t, bg) => `<path d="M18,30Q26,29 28,24H68Q70,29 78,30L76,31.6H20z" ${lmF(f)}/><path d="M22,31.6h52v4H22z" ${lmF(t)}/>`
      + `<path d="M30,23q-3,-4 0,-7l1.2,1q-2,2 0,5zM66,23q3,-4 0,-7l-1.2,1q2,2 0,5z" ${lmF(f)}/>`
      + `<path d="M22,35.6h6v22.4h-6zM34,35.6h4v22.4h-4zM58,35.6h4v22.4h-4zM68,35.6h6v22.4h-6z" ${lmF(f)}/><path d="M38,40h20v18H38z" ${lmF(t)}/>`
      + `<path d="M28,42h6v16h-6zM62,42h6v16h-6z" ${lmF(t)}/><path d="M42,44h12v14H42z" ${lmF(f)}/><path d="M48,44v14" ${lmS(bg, .8)}/>` + lmGround(f, 58, 16, 80),
  },
  sanchong: {
    en: "the riverside park, a kite and the bike path",
    art: (f, t, bg) => `<path d="M14,48q34,-6 68,0v10H14z" ${lmF(t)}/><path d="M14,52q34,-6 68,0" ${lmS(f, 1.4)}/>`
      + `<path d="M58,14l8,8 -8,8 -8,-8z" ${lmF(f)}/><path d="M58,14v16M50,22h16" ${lmS(bg, .8)}/><path d="M58,30q-4,6 -10,6q-6,0 -10,6" ${lmS(f, 1)}/>`
      + `<circle cx="28" cy="42" r="3.4" ${lmS(f, 1.2)}/><circle cx="40" cy="42" r="3.4" ${lmS(f, 1.2)}/><path d="M28,42l4,-6h6l2,6M32,36l2,6h-6M37,34h3" ${lmS(f, 1.2)}/>` + lmGround(f),
  },
  taipeibridge: {
    en: "the bridge with its morning stream of scooters",
    art: (f, t, bg) => `<path d="M14,50h68v8H14z" ${lmF(t)}/><path d="M14,40h68v3H14z" ${lmF(f)}/><path d="M18,40q30,-20 60,0" ${lmS(f, 2)}/>`
      + `<path d="M26,40v-7M34,40v-11M42,40v-13M54,40v-13M62,40v-11M70,40v-7" ${lmS(f, 1)}/><path d="M28,43v7M48,43v7M68,43v7" ${lmS(f, 3)}/>`
      + [24, 36, 48, 60, 72].map(x => `<g transform="translate(${x} 37)"><circle cx="-3" cy="1" r="1.6" ${lmF(f)}/><circle cx="3" cy="1" r="1.6" ${lmF(f)}/><path d="M-3,0h5l1,-4h-2" ${lmS(f, 1.2)}/><circle cx="0" cy="-5" r="1.4" ${lmF(f)}/></g>`).join(""),
  },
  daqiaotou: {
    en: "the old shophouses with their carved fronts",
    art: (f, t, bg) => `<path d="M16,58V30h20v28zM38,58V24h20v34zM60,58V32h20v26z" ${lmF(t)}/>`
      + `<path d="M16,30q10,-8 20,0M38,24q10,-8 20,0M60,32q10,-8 20,0" ${lmF(f)}/><path d="M16,30h20M38,24h20M60,32h20" ${lmS(f, 1.6)}/>`
      + `<path d="M20,36h4v6h-4zM28,36h4v6h-4zM42,31h4v7h-4zM50,31h4v7h-4zM64,38h4v5h-4zM72,38h4v5h-4z" ${lmF(f)}/>`
      + `<path d="M18,58v-8a4,4 0 0 1 8,0v8zM27,58v-8a4,4 0 0 1 8,0v8zM40,58v-8a4,4 0 0 1 8,0v8zM49,58v-8a4,4 0 0 1 8,0v8zM62,58v-8a4,4 0 0 1 8,0v8zM71,58v-8a4,4 0 0 1 8,0v8z" ${lmF(f)}/>` + lmGround(f),
  },
  zxxinsheng: {
    en: "the old brick winery, now an arts park, and its chimney",
    art: (f, t, bg) => `<rect x="62" y="20" width="7" height="38" ${lmF(f)}/><path d="M62,26h7M62,32h7" ${lmS(bg, 1)}/><path d="M64,18q-3,-3 -9,-2" ${lmS(t, 2)}/>`
      + `<path d="M16,58V38l10,-6 10,6 10,-6 10,6v20z" ${lmF(f)}/><path d="M20,42h4v6h-4zM30,42h4v6h-4zM40,42h4v6h-4zM50,42h4v6h-4z" ${lmF(bg)}/>`
      + `<path d="M16,52h40" ${lmS(bg, 1)}/><path d="M72,58V40h8v18z" ${lmF(t)}/>` + lmGround(f),
  },
  nanshijiao: {
    en: "a bowl of noodles from the Burmese street",
    art: (f, t, bg) => `<path d="M40,30q-3,-4 0,-7t0,-7M50,29q-3,-4 0,-7t0,-7" ${lmS(t, 2)}/>`
      + `<path d="M18,36h60q0,18 -22,20h-16q-22,-2 -22,-20z" ${lmF(f)}/><path d="M22,36q26,-6 52,0z" ${lmF(t)}/>`
      + `<path d="M30,34q4,-3 8,0t8,0t8,0t8,0" ${lmS(f, 1.2)}/><path d="M58,34l14,-12M62,35l12,-10" ${lmS(f, 1.6)}/>`
      + `<path d="M24,42h48" ${lmS(bg, 1)}/><path d="M38,56h20v2H38z" ${lmF(f)}/>`,
  },
  shisizhang: {
    en: "the fourteen plots of farmland the place is named for",
    art: (f, t, bg) => `<path d="M12,58l10,-18h52l10,18z" ${lmF(t)}/><path d="M16,52h64M19,46h58M30,40l-6,18M42,40l-3,18M54,40l3,18M66,40l6,18" ${lmS(f, 1.2)}/>`
      + `<rect x="58" y="26" width="16" height="12" ${lmF(f)}/><path d="M55,27l11,-7 11,7z" ${lmF(f)}/><path d="M64,38v-5h4v5" ${lmF(bg)}/><circle cx="30" cy="24" r="5" ${lmF(t)}/>`,
  },
  jingan: {
    en: "the stone Buddhist temple on the hillside",
    art: (f, t, bg) => `<path d="M12,58q16,-32 36,-34q20,2 36,34z" ${lmF(t)}/>`
      + `<path d="M34,40h28v18H34z" ${lmF(f)}/><path d="M30,41l18,-10 18,10z" ${lmF(f)}/><path d="M44,58v-8a4,4 0 0 1 8,0v8z" ${lmF(bg)}/>`
      + `<path d="M37,44h4v4h-4zM55,44h4v4h-4z" ${lmF(bg)}/><circle cx="48" cy="36.6" r="2.2" ${lmF(bg)}/>`
      + `<path d="M20,58l4,-2 2,-3 4,-1M76,58l-4,-2 -2,-3 -4,-1" ${lmS(f, 1.2)}/>` + lmGround(f),
  },
  zhonghe: {
    en: "the hilltop shrine to the earth god, over the city lights",
    art: (f, t, bg) => `<path d="M14,58V46h8v12zM24,58V40h6v18zM66,58V42h6v16zM74,58V48h8v10z" ${lmF(t)}/>`
      + `<path d="M32,58q16,-26 32,0z" ${lmF(f)}/><path d="M38,30Q44,29 45,26H51Q52,29 58,30L56,31.4H40z" ${lmF(f)}/><rect x="41" y="31.4" width="14" height="6" ${lmF(f)}/>`
      + `<path d="M45,37.4v-3h6v3z" ${lmF(bg)}/><path d="M48,40v18M44,44h8M44,48h8M44,52h8" ${lmS(bg, .8)}/>`
      + `<path d="M16,50h4M26,44h2M26,50h2M68,46h2M68,52h2M76,52h4" ${lmS(f, 1)}/>` + lmGround(f),
  },
  zhongyuan: {
    en: "a street food cart under its umbrella",
    art: (f, t, bg) => `<path d="M20,30q28,-14 56,0z" ${lmF(f)}/><path d="M48,22v18" ${lmS(f, 1.4)}/><path d="M28,30v4M38,28v3M58,28v3M68,30v4" ${lmS(f, 1)}/>`
      + `<rect x="24" y="40" width="48" height="14" ${lmF(t)}/><path d="M22,40h52" ${lmS(f, 2.4)}/>`
      + `<path d="M30,40v-4h8v4M44,40v-6h8v6M58,40v-4h8v4" ${lmF(f)}/><path d="M28,46h18M50,46h18" ${lmS(f, 1)}/>`
      + `<circle cx="32" cy="56" r="3" ${lmF(f)}/><circle cx="64" cy="56" r="3" ${lmF(f)}/><path d="M72,44h6" ${lmS(f, 1.6)}/>`,
  },
  banxin: {
    en: "the tall lit Christmas tree outside city hall",
    art: (f, t, bg) => `<path d="M48,12l-10,14h5l-10,13h6l-11,15h40l-11,-15h6l-10,-13h5z" ${lmF(f)}/><rect x="45" y="54" width="6" height="4" ${lmF(f)}/>`
      + `<path d="M48,8l1.2,2.4 2.6,.4 -1.9,1.8 .5,2.6 -2.4,-1.2 -2.4,1.2 .5,-2.6 -1.9,-1.8 2.6,-.4z" ${lmF(f)}/>`
      + [[46, 22], [52, 28], [42, 34], [55, 38], [38, 46], [49, 44], [60, 49], [44, 51]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.4" ${lmF(bg)}/>`).join("")
      + `<path d="M20,58v-10h8v10zM68,58v-14h8v14z" ${lmF(t)}/>` + lmGround(f),
  },
  xinpuminsheng: {
    en: "the tall twin-winged city hall tower",
    art: (f, t, bg) => `<rect x="18" y="38" width="18" height="20" ${lmF(t)}/><rect x="60" y="38" width="18" height="20" ${lmF(t)}/>`
      + `<path d="M38,58V16h20v42z" ${lmF(f)}/><path d="M48,16v42" ${lmS(bg, 1)}/><path d="M38,12h20v4H38z" ${lmF(f)}/>`
      + `<path d="M41,20h4M51,20h4M41,25h4M51,25h4M41,30h4M51,30h4M41,35h4M51,35h4M41,40h4M51,40h4M41,45h4M51,45h4" ${lmS(bg, 1.4)}/>`
      + `<path d="M21,42h12M21,47h12M63,42h12M63,47h12" ${lmS(f, 1)}/>` + lmGround(f),
  },
  touqianzhuang: {
    en: "a red-brick courtyard farmhouse",
    art: (f, t, bg) => `<rect x="16" y="42" width="64" height="5" ${lmF(t)}/>`
      + `<rect x="34" y="30" width="28" height="16" ${lmF(f)}/><path d="M30,31Q38,30 40,25H56Q58,30 66,31L64,32.6H32z" ${lmF(f)}/>`
      + `<path d="M16,38h14v20H16zM66,38h14v20H66z" ${lmF(f)}/><path d="M14,38.6l9,-5 9,5zM64,38.6l9,-5 9,5z" ${lmF(f)}/>`
      + `<path d="M44,46v-8a4,4 0 0 1 8,0v8z" ${lmF(bg)}/><path d="M20,44h6v6h-6zM70,44h6v6h-6zM37,35h4v4h-4zM55,35h4v4h-4z" ${lmF(bg)}/>` + lmGround(f),
  },
  ntip: {
    en: "a sawtooth-roofed factory and a gear",
    art: (f, t, bg) => `<path d="M16,58V36l10,-8v8l10,-8v8l10,-8v8l10,-8v30z" ${lmF(f)}/><path d="M26,28v8M36,28v8M46,28v8" ${lmS(bg, 1)}/>`
      + `<path d="M20,42h6v6h-6zM30,42h6v6h-6zM40,42h6v6h-6zM50,42h4v6h-4z" ${lmF(bg)}/>`
      + `<g transform="translate(68 42)"><circle r="9" ${lmF(t)}/>${[0, 45, 90, 135, 180, 225, 270, 315].map(a => `<rect x="-2" y="-12" width="4" height="4" transform="rotate(${a})" ${lmF(t)}/>`).join("")}<circle r="4" ${lmF(bg)}/></g>` + lmGround(f),
  },
  nangangsp: {
    en: "the glass office towers of the software park, with a chip",
    art: (f, t, bg) => `<rect x="18" y="22" width="16" height="36" ${lmF(f)}/><rect x="36" y="30" width="14" height="28" ${lmF(t)}/>`
      + `<path d="M21,26h10M21,30h10M21,34h10M21,38h10M21,42h10M21,46h10M21,50h10" ${lmS(bg, 1.2)}/>`
      + `<rect x="58" y="30" width="18" height="18" rx="2" ${lmF(f)}/><rect x="63" y="35" width="8" height="8" ${lmF(bg)}/>`
      + `<path d="M62,30v-4M67,30v-4M72,30v-4M62,48v4M67,48v4M72,48v4M58,34h-4M58,39h-4M58,44h-4M76,34h4M76,39h4M76,44h4" ${lmS(f, 1.4)}/>` + lmGround(f),
  },
  dahu: {
    en: "the high arched bridge over the lake, a full circle with its reflection",
    art: (f, t, bg) => `<path d="M14,44h68v14H14z" ${lmF(t)}/><path d="M28,44a20,20 0 0 1 40,0" ${lmS(f, 3.2)}/><path d="M32,46a16,12 0 0 0 32,0" ${lmS(f, 1.4)}/>`
      + `<path d="M28,44a20,20 0 0 1 40,0" ${lmS(bg, .8)}/><path d="M36,28v4M42,25v5M48,24v5M54,25v5M60,28v4" ${lmS(f, 1)}/>`
      + `<path d="M18,30q-2,8 2,14M22,28q0,8 4,16M78,30q2,8 -2,14" ${lmS(f, 1.2)}/><path d="M16,28q4,-6 10,-4M74,26q4,-2 8,2" ${lmS(f, 1.6)}/>`
      + `<path d="M18,54q3,-1.4 6,0M70,54q3,-1.4 6,0" ${lmS(bg, 1)}/>`,
  },
  neihu: {
    en: "the lake below the wooded hills, with its red footbridge",
    art: (f, t, bg) => `<path d="M12,46q12,-20 24,-16q10,-14 24,-6q14,6 24,22z" ${lmF(t)}/><path d="M14,46h68v12H14z" ${lmF(t)}/>`
      + `<path d="M26,46q22,-14 44,0" ${lmS(f, 2.6)}/><path d="M32,42v4M40,38.6v7.4M48,37.4V46M56,38.6v7.4M64,42v4" ${lmS(f, 1)}/>`
      + `<path d="M40,30l4,-8 4,8zM48,28l4,-8 4,8zM28,34l3,-6 3,6z" ${lmF(f)}/><path d="M20,52q3,-1.4 6,0M68,52q3,-1.4 6,0" ${lmS(bg, 1)}/>`,
  },
  techbldg: {
    en: "the tall tech building and its dish",
    art: (f, t, bg) => `<rect x="36" y="18" width="24" height="40" ${lmF(f)}/><path d="M40,22v34M45,22v34M51,22v34M56,22v34" ${lmS(bg, 1)}/><path d="M36,30h24M36,42h24" ${lmS(bg, 1.4)}/>`
      + `<path d="M48,18v-6" ${lmS(f, 1.4)}/><circle cx="48" cy="11" r="1.4" ${lmF(f)}/>`
      + `<path d="M16,40a10,10 0 0 0 14,-12z" ${lmF(t)}/><path d="M23,34l5,-5M23,40v18" ${lmS(f, 1.4)}/><path d="M68,58V36h10v22z" ${lmF(t)}/><path d="M70,40h6M70,44h6M70,48h6" ${lmS(f, 1)}/>` + lmGround(f),
  },
  muzha: {
    en: "the gondola over the tea fields on the hills",
    art: (f, t, bg) => `<path d="M12,58q14,-22 32,-16q16,-16 40,0v16z" ${lmF(t)}/>`
      + `<path d="M20,52q6,-4 12,0M24,56q8,-4 16,0M50,46q6,-4 12,0M56,52q8,-4 16,0M64,44q6,-4 12,0" ${lmS(f, 1.4)}/>`
      + `<path d="M24,20l50,10" ${lmS(f, 1.2)}/><path d="M48,24.8v1.4" ${lmS(f, 1.2)}/><rect x="40" y="26" width="16" height="12" rx="3" ${lmF(f)}/>`
      + `<path d="M43,29h4v4h-4zM49,29h4v4h-4z" ${lmF(bg)}/>`,
  },
};

let lmSeq = 0;

/** a station's landmark stamp (style B): the drawing in a double ring, the name under it, then its code and number.
    "" when the station has no drawing yet, or isn't on the Taipei map. ink: the line's colour; big: 第五站 */
function lmStamp(sp: MetroStop | null, ink: string, big: string, rot = 0) {
  const L = sp && netOf(sp.li).id === "taipei" ? LANDMARKS[sp.id] : undefined;
  if (!sp || !L) {
    return "";
  }
  const id = "lm" + (++lmSeq);
  const bg = "var(--card)";
  // the light fill under a drawing: the ink on the paper by day, a lighter grey under it by night (--lm-t)
  const t = `color-mix(in srgb, ${ink} 22%, var(--lm-t))`;
  // both lines fit inside the inner ring at their height: a Hanzi is 1em wide, a Latin letter or digit about .6em
  const ems = (w: string) => [...w].reduce((a, c) => a + (c.charCodeAt(0) > 0x2e7f ? 1 : c === " " || c === "·" ? .3 : .6), 0);
  const sub = sp.code + " · " + big;
  const fs = Math.min(ems(sp.zh) > 3 ? 11 : 12, 54 / ems(sp.zh));
  const fc = Math.min(6.5, 46 / ems(sub));
  return `<svg class="st" viewBox="0 0 96 96" aria-hidden="true"><defs>${grainMask(id, sp.id + big, 96, true)}</defs>`
    // as big as the real stamps (stamp-art.ts STAMP_D)
    + `<g transform="rotate(${rot} 48 48) translate(48 48) scale(${(STAMP_D / 91.2).toFixed(3)}) translate(-48 -48)"><g mask="url(#${id})" opacity=".94">`
    + `<circle cx="48" cy="48" r="44" ${lmS(ink, 3.2)}/><circle cx="48" cy="48" r="39" ${lmS(ink, 1)}/>`
    // the drawing is made in y 9..60; drawn at .86 it sits in y 12..56, clear of the ring and the name
    + `<g transform="matrix(.86 0 0 .86 6.72 4.2)">${L.art(ink, t, bg)}</g>`
    + `<text x="48" y="68.6" text-anchor="middle" style="fill:${ink};font:900 ${fs.toFixed(1)}px var(--tc)">${escH(sp.zh)}</text>`
    + `<text x="48" y="77.4" text-anchor="middle" letter-spacing=".3" style="fill:${ink};font:700 ${fc.toFixed(2)}px var(--tc)">${escH(sub)}</text>`
    + `</g></g></svg>`;
}
