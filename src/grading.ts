/* LearnTW · Checking answers (English, pinyin, hanzi) */
const STOP = new Set(["a", "an", "the", "to", "be", "is", "are", "of", "ones", "someones", "somebodys", "sbs", "sths", "somethings", "someone", "something", "somebody", "sb", "sth", "lit", "ie", "eg", "etc", "xx", "x"]);

/* small linking words that do not count against coverage ("agree" for "to agree with") */
const MINOR = new Set(["with", "for", "at", "on", "in", "from", "about", "as", "into", "by", "oneself", "one", "s", "i", "am", "im", "it", "its"]);
const PRON = new Set(["i", "me", "you", "he", "she", "we", "they", "him", "her", "us", "them", "my", "your", "his", "their", "our"]);
const EXP: Record<string, string> = { dont: "do not", doesnt: "does not", didnt: "did not", cant: "can not", cannot: "can not", wont: "will not", isnt: "is not", arent: "are not", wasnt: "was not", werent: "were not", havent: "have not", hasnt: "has not", hadnt: "had not", shouldnt: "should not", wouldnt: "would not", couldnt: "could not", im: "i am", ive: "i have", youre: "you are", theyre: "they are", weve: "we have", hes: "he is", shes: "she is", thats: "that is", whats: "what is", lets: "let us", no: "not", never: "not" };

/* one stem for both sides, so grade/grades, bike/bikes, like/liked, use/used all meet */
const NOSTEM = new Set(["need", "needs", "speed", "feed", "seed", "breed", "bleed", "exceed", "proceed", "succeed", "indeed", "shred", "hundred", "sacred", "wicked", "naked", "kindred", "bed", "red", "wed", "shed", "sled", "fled", "bred", "embed", "evening", "evenings", "during", "ceiling", "pudding", "nothing", "anything", "everything", "something", "sibling", "siblings", "spring", "string", "news", "bus", "gas"]);
const stem = (w: string) => {
  if (w.length <= 3 || /\d/.test(w) || NOSTEM.has(w)) {
    return w.replace(/^evenings$/, "evening");
  }
  let x = w;
  /* plural / 3rd person first, then -ing / -ed, then the soft endings, so mornings → morning → morn and movies/movie both → movi */
  if (/ies$/.test(x) && x.length > 4) {
    x = x.slice(0, -3) + "y";
  } else if (/(ss|x|z|ch|sh)es$/.test(x)) {
    x = x.slice(0, -2);
  } else if (/s$/.test(x) && !/(ss|us|is)$/.test(x)) {
    x = x.slice(0, -1);
  }
  if (/ing$/.test(x) && x.length > 5) {
    x = x.slice(0, -3);
    if (/([^aeiou])\1$/.test(x) && !/(ll|ss|ff|zz)$/.test(x)) {
      x = x.slice(0, -1);
    }
  } else if (/ied$/.test(x) && x.length > 4) {
    x = x.slice(0, -3) + "y";
  } else if (/ed$/.test(x) && x.length > 4) {
    x = x.slice(0, -2);
    if (/([^aeiou])\1$/.test(x) && !/(ll|ss)$/.test(x)) {
      x = x.slice(0, -1);
    }
  } else if (/[^aeiou]ed$/.test(x) && x.length === 4) {
    x = x.slice(0, -1);
  }
  if (x.length > 3 && /e$/.test(x)) {
    x = x.slice(0, -1);
  }
  if (x.length > 3 && /y$/.test(x)) {
    x = x.slice(0, -1) + "i";
  }
  return x;
};

/* everyday equivalents a learner is likely to type */
const SYN: Record<string, string> = { bike: "bicycle", cellphone: "phone", cellular: "phone", mobile: "phone", telephone: "phone", tv: "television", telly: "television", movie: "film", flick: "film", mister: "mr", mrs: "mrs", ok: "okay", hi: "hello", bye: "goodbye", midday: "noon", photo: "photograph", pic: "picture", pals: "friend", pal: "friend", buddy: "friend", kid: "child", kids: "children", mom: "mother", mum: "mother", mommy: "mother", dad: "father", daddy: "father",
  favourite: "favorite", colour: "color", centre: "center", theatre: "theater", metre: "meter", kilometre: "kilometer", neighbour: "neighbor", apologise: "apologize", organise: "organize", realise: "realize", travelling: "traveling", cancelled: "canceled", grey: "gray", programme: "program", cheque: "check", licence: "license", practise: "practice",
  ma: "madam", maam: "madam", sir: "sir", automobile: "car", auto: "car", taxicab: "taxi", cab: "taxi", subway: "metro", underground: "metro", mrt: "metro", lorry: "truck", holiday: "vacation", autumn: "fall", shop: "store", sweets: "candy", biscuit: "cookie", chips: "fries", flat: "apartment", lift: "elevator", trousers: "pants", rubbish: "trash", garbage: "trash" };

/* country names said several ways ("the US", "America", "USA"); done before lower-casing so the pronoun "us" is left alone */
const PLACES = (t: string) => t.replace(/\b(?:the\s+)?(?:U\.?S\.?A?\.?|United States(?: of America)?|America)(?![a-z])/gi, m => /^(the\s+)?us$/i.test(m.replace(/\./g, "").trim()) && !/US/.test(m) ? m : " america ")
  .replace(/\b(?:the\s+)?(?:U\.?K\.?|United Kingdom|Great Britain|Britain)(?![a-z])/gi, m => /^(the\s+)?uk$/i.test(m.replace(/\./g, "").trim()) && !/UK/.test(m) ? m : " britain ");

/* "to be" and its forms all meet as "be" */
const BE = new Set(["am", "is", "are", "was", "were", "be", "been", "being"]);

/* loose mode (word meanings, not sentences): "one's / your / my / his" and "oneself / yourself" are interchangeable */
const POSS = new Set(["my", "your", "his", "her", "their", "our"]);
const REFL: Record<string, string> = { myself: "oneself", yourself: "oneself", himself: "oneself", herself: "oneself", themselves: "oneself", ourselves: "oneself", yourselves: "oneself", itself: "oneself" };
const NUM: Record<string, string> = { "0": "zero", "1": "one", "2": "two", "3": "three", "4": "four", "5": "five", "6": "six", "7": "seven", "8": "eight", "9": "nine", "10": "ten", "11": "eleven", "12": "twelve", "13": "thirteen", "14": "fourteen", "15": "fifteen", "16": "sixteen", "17": "seventeen", "18": "eighteen", "19": "nineteen", "20": "twenty", "30": "thirty", "40": "forty", "50": "fifty", "60": "sixty", "70": "seventy", "80": "eighty", "90": "ninety", "100": "hundred", "1000": "thousand", "10000": "ten thousand", "1st": "first", "2nd": "second", "3rd": "third", "4th": "fourth", "5th": "fifth" };
const MEAS = (t: string) => t.replace(/\b(?:classifiers?|counters?|m\.?\s?w\.?|measures?)(?:\s+words?)?\s+for\b/gi, "measure for").replace(/\bmeasure\s+words?\b|\bclassifiers?\b|\bm\.w\.?(?![a-z])/gi, "measure");
/* loose: possessives (my, your…) don't count */
const words = (t: string, loose?: number) => {
  const all = MEAS(PLACES(t)).toLowerCase().replace(/\b(you all|you guys|y[’']?all|all of you|you two|you lot)\b/g, "you plural").replace(/\b(last|family|sur) ?names?\b/g, "surname").replace(/\([^)]*\)|\[[^\]]*\]/g, " ").replace(/['’]/g, "").replace(/[^a-z0-9\u00c0-\u024f ]/g, " ").split(/\s+/).filter(Boolean).flatMap(w => (EXP[w] || SYN[w] || (w.length > 3 && SYN[w.replace(/s$/, "")]) || NUM[w] || (loose && REFL[w]) || w).split(" "));
  const f = all.filter(w => !STOP.has(w) && !(loose && POSS.has(w)));
  if (f.length && !f.every(w => BE.has(w))) {
    return f.map(stem);
  }
  /* only small words ("to be", "is"): keep the verb, drop "to" and articles */
  const g = all.map(w => BE.has(w) ? "be" : w).filter(w => !/^(to|a|an|the)$/.test(w));
  return (g.length ? g : all).map(stem);
};

/* word families a definition may name by one of its members. Close families are true synonyms, so one member in the
   meaning is enough ("beautiful" for "pretty"). Loose families have words with other senses ("a well", "fine (penalty)",
   "a little" is not "small"), so they only count when the meaning already names two others from the family. */
const FAM_CLOSE = [["pretty", "beautiful", "lovely", "good-looking"], ["big", "large"], ["fast", "quick", "rapid"], ["start", "begin"], ["happy", "glad"]];
const FAM_LOOSE = [["good", "fine", "well", "nice", "okay", "ok"], ["small", "little", "tiny"], ["big", "large", "huge"], ["happy", "glad", "pleased", "joyful"], ["finish", "end", "complete"], ["start", "begin", "commence"]];

function famOk(a: string, def: string) {
  const w = a.trim().toLowerCase().replace(/^to\s+/, "");
  if (/\s/.test(w)) {
    return false;
  }
  const d = def.toLowerCase().replace(/\([^)]*\)/g, " ").split(/[;,/]| or /).map(x => x.trim().replace(/^(to|a|an|the)\s+/, ""));
  const hits = (f: string[]) => f.filter(x => x !== w && d.includes(x)).length;
  return FAM_CLOSE.some(f => f.includes(w) && hits(f) >= 1) || FAM_LOOSE.some(f => f.includes(w) && hits(f) >= 2);
}

/* right answers the deck leaves out because they are a different phrase, not a different spelling ("no problem" for
   不客氣). Keyed by hanzi; each one is graded like the deck's own meaning, so typos still pass. */
const ALSO: Record<string, string[]> = {
  "不客氣": ["no problem", "not at all", "don't mention it", "my pleasure", "you are welcome"],
  "沒關係": ["it doesn't matter", "never mind", "that's okay", "it's okay", "no problem"],
  "對不起": ["my apologies", "I apologize"],
  "謝謝": ["thanks"],
};

function alsoOk(a: string, h: string) {
  const xs = altForms(h).flatMap(x => ALSO[x.trim()] || []);
  return xs.some(x => meaningCore(a, x));
}

function lev(a: string, b: string) {
  const n = a.length;
  const m = b.length;
  const D = [...Array(n + 1)].map((_, i) => {
    const r = new Array(m + 1).fill(0);
    r[0] = i;
    return r;
  });
  for (let j = 0; j <= m; j++) {
    D[0][j] = j;
  }
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        D[i][j] = Math.min(D[i][j], D[i - 2][j - 2] + 1);
      }
    }
  }
  return D[n][m];
}

/* pairs of real words one slip apart: never accepted as typos of each other */
const CONF = new Set("grades grapes,brother bother,mother mother,dairy diary,fried fired,angel angle,quiet quite,trail trial,casual causal,united untied,sacred scared,martial marital,desert dessert,breath breathe,loose lose,adopt adapt,advice advise,later latter,sweat sweet,heart heard,bread break,three there,lunch launch,glass grass,house horse,write white,tired tried,store stove,dinner diner,super supper,shirt skirt,plate place,count court,match march,worse worst,bring being,think thing,thank think,sleep sheep,drink drunk,black block,money monkey,month mouth,father farther,train trail,smell spell,chair chain,clock click,shoes shops,metal medal,price prize,plane plain,steal steel,cloths clothes,sauce source,fourth forth,quite quit,widow window,personal personnel,moral morale,since sense,cancel cancer,brown brow,crown crow,sweater sweeter,sweater swearer,pilot plot,world word,words worlds,bottle battle,litter letter,patient patience,hotel motel,beach bench,river rover,chicken chicked,leave leaf,lettuce letter,boring born,blind bind,spoon spool,tough touch,dessert deserts,though through,thought though,principal principle,stationary stationery,complement compliment,elicit illicit,ensure insure,receipt recipe,lightning lightening,crowd crown,wander wonder,model modal,radio ratio".split(",").flatMap(x => {
  const [a, b] = x.split(" ");
  return [a + "|" + b, b + "|" + a];
}));

/* typo tolerance: same first letter, one slip for words of 5+ letters, two for 10+ (so book/cook, back/bank, teach/each, basketball/baseball are different words) */
/* the same pairs after stemming ("dairy" and "diary" are compared as "dairi" and "diari") */
const CONF_STEMS = new Set([...CONF].map(p => p.split("|").map(stem).join("|")));
const weq = (a: string, b: string) => a === b || (a[0] === b[0] && !CONF.has(a + "|" + b) && !CONF_STEMS.has(a + "|" + b) && lev(a, b) <= (Math.min(a.length, b.length) >= 10 ? 2 : Math.min(a.length, b.length) >= 5 ? 1 : 0));
const within = (xs: string[], ys: string[]) => xs.length > 0 && xs.every(x => ys.some(y => weq(x, y)));

/* does typed word-list T match one definition part P?
   - fewer words than the definition: must cover at least 60% of it ("vietnam" alone is not "a woman from vietnam")
   - extra words: at most half as many extras as the definition has words, and never a pronoun ("thank you" is not "you") */

function partOk(T: string[], P: string[]) {
  if (!T.length || !P.length) {
    return false;
  }
  if (T.includes("not") !== P.includes("not")) {
    return false;
  }
  const Pm = P.filter(x => !MINOR.has(x));
  const Tm = T.filter(x => !MINOR.has(x));
  if (within(T, P)) {
    return Tm.length >= Math.ceil((Pm.length || P.length) * .6) || T.length >= Math.ceil(P.length * .6);
  }
  if (!within(P, T)) {
    return false;
  }
  const extra = T.filter(x => !P.some(y => weq(x, y)));
  return extra.length <= Math.floor(P.length / 2) && !extra.some(x => PRON.has(x));
}

/* literal glosses ("lit. good to drink") are accepted too; litHit tells the answer card to show what the word actually means */
let litHit = "";
const litParts = (def: string) => {
  const out: string[] = [];
  def.replace(/\blit\.\s*([^)\];]+)/gi, (_: string, g: string) => {
    out.push(g.replace(/["“”]/g, "").trim());
    return _;
  });
  return out.filter(Boolean);
};
const litMeaning = (def: string) => def.replace(/\(?\s*\blit\.[^)\];]*\)?\s*[;,]?/gi, " ").replace(/\s+/g, " ").replace(/^[\s;,]+|[\s;,]+$/g, "");

function meaningOk(a: string, def: string, h?: string) {
  litHit = "";
  a = String(a || "");
  if (h && alsoOk(a, h)) {
    return true;
  }
  const pf = placeFix(a, def);
  const tries = [a, pf, compounds(pf, def), typoFix(compounds(pf, def), def), /\b(someone|somebody|sb)\b/i.test(def) ? pf.replace(/\b(other people|people|others|a person)\b/gi, "someone") : a].filter((x, i, A) => A.indexOf(x) === i);
  if (tries.some(x => meaningCore(x, def)) || famOk(a, def)) {
    return true;
  }
  const L = litParts(def);
  if (L.some(g => tries.some(x => meaningCore(x, g)))) {
    litHit = litMeaning(def) || def;
    return true;
  }
  return false;
}

/* the card says America (the US, the United States) or Britain: any "us" / "usa" / "uk" typed is the country, whatever the case */

function placeFix(a: string, def: string) {
  const d = PLACES(def).toLowerCase();
  let x = a;
  if (/\bamerica\b/.test(d) && !/\b(we|us)\b/.test(def.replace(/\bUS\b|\bU\.S\./g, ""))) {
    x = x.replace(/\bu\.?s\.?a?\.?(?![a-z])/gi, "America");
  }
  if (/\bbritain\b/.test(d)) {
    x = x.replace(/\bu\.?k\.?(?![a-z])/gi, "Britain");
  }
  return x;
}

/* spelling slips checked against the card's own words before stemming ("sereis" → "series", "paintnig" → "painting") */

function typoFix(a: string, def: string) {
  const V = [...new Set(def.toLowerCase().split(/[^a-z]+/).filter(w => w.length >= 4))];
  return a.replace(/[A-Za-z]{5,}/g, w => {
    const l = w.toLowerCase();
    if (V.includes(l)) {
      return w;
    }
    const hit = V.find(v => v[0] === l[0] && !CONF.has(l + "|" + v) && Math.min(l.length, v.length) >= 5 && lev(l, v) <= (Math.min(l.length, v.length) >= 10 ? 2 : 1));
    return hit || w;
  });
}

/* words run together or split apart: "sentencefinal" / "sentence-final", "e mail" / "email" */

function compounds(a: string, def: string) {
  const V = new Set(def.toLowerCase().split(/[^a-z]+/).filter(Boolean));
  const t = a.split(/(\s+)/);
  for (let i = 0; i < t.length; i++) {
    const w = t[i].toLowerCase().replace(/[^a-z]/g, "");
    if (w.length < 6 || V.has(w)) {
      continue;
    }
    for (let k = 2; k <= w.length - 2; k++) {
      if (V.has(w.slice(0, k)) && V.has(w.slice(k))) {
        t[i] = w.slice(0, k) + " " + w.slice(k);
        break;
      }
    }
  }
  let out = t.join("");
  const ws = out.split(/\s+/);
  for (let i = 0; i < ws.length - 1; i++) {
    const j = (ws[i] + ws[i + 1]).toLowerCase().replace(/[^a-z]/g, "");
    if (j.length >= 5 && V.has(j) && !V.has(ws[i].toLowerCase())) {
      ws.splice(i, 2, j);
    }
  }
  return ws.join(" ");
}

function meaningCore(a: string, def: string) {
  if (norm(a) && norm(a) === norm(def)) {
    return true;
  }
  /* split at commas, semicolons, slashes, "or", and sentence ends ("How are you? Hello." is two answers), but not "Mr." or "lit." */
  const SEP = /[;/,!?！？。…]|\.{2,}| or |(?<![Ll]it)(?<!\b(?:Mr|Ms|Mrs|Dr|St|Mt|Jr|Sr|vs|No))(?<=[A-Za-z]{2})\.(?=\s|$)/;
  const clean = (t: string) => t.replace(/\([^)]*\)|\[[^\]]*\]/g, " ");
  const open = (t: string) => t.replace(/[()[\]]/g, " ");
  /* definition parts with the brackets dropped, and with their words kept ("to play (ball games)" accepts "play" and "play ball games") */
  const D = [...clean(def).split(SEP), ...open(def).split(SEP), ...def.replace(/(\w)\((\w+)\)/g, "$1$2").split(SEP)].map(t => t.replace(/\blit\..*$/i, "")).map(t => words(t, 1)).filter(x => x.length);
  const T = words(a, 1);
  if (!T.length || !D.length) {
    return false;
  }
  const J = (x: string[]) => x.join("");
  if (D.some(P => partOk(T, P) || J(P) === J(T))) {
    return true;
  }
  const ok = (ps: string[][]) => ps.length > 1 && new Set(ps.map(x => x.join(" "))).size === ps.length && ps.every(t => D.some(P => partOk(t, P)));
  /* two meanings in one answer: "fine, well" or "fine and well" */
  return ok(clean(a).split(SEP).map(t => words(t, 1)).filter(x => x.length)) || ok(clean(a).split(/\s+(?:and|&)\s+|\s*&\s*|\s+or\s+/).map(t => words(t, 1)).filter(x => x.length));
}
const normS = (s: string) => s.replace(/[^\p{L}\p{N}]/gu, "").toLowerCase(); /* sentences: ignore all punctuation and spacing */

/* a typed English sentence counts if it carries most of the reference's content words, without much extra, and keeps who/not the same */

function sentOk(a: string, def: string) {
  a = placeFix(a, def);
  const T = words(a);
  const P = words(def);
  if (!T.length || !P.length) {
    return false;
  }
  if (T.includes("not") !== P.includes("not")) {
    return false;
  }
  const pt = T.filter(x => PRON.has(x));
  const pp = P.filter(x => PRON.has(x));
  if (pt.length && pp.length && (pt.some(x => !pp.some(y => weq(x, y))) || pp.some(y => !pt.some(x => weq(x, y))))) {
    return false;
  }
  const hit = P.filter(y => T.some(x => weq(x, y))).length;
  const prec = T.filter(x => P.some(y => weq(x, y))).length;
  return hit / P.length >= .6 && prec / T.length >= .6;
}

/* "公共汽車（公車）", "忘（了）", "臺灣（＝台灣）": the main form, the bracketed form, or both together all count */

function altForms(t: string | undefined) {
  t = String(t || "");
  const m = /^(.*?)[（(]\s*[＝=]?\s*(.+?)\s*[）)](.*)$/.exec(t);
  if (!m) {
    return [t];
  }
  const out = new Set([t, m[1] + m[3], m[2], m[1] + m[2] + m[3]]);
  return [...out].filter(x => x.trim());
}

/* second readings the book gives and the deck leaves out, by the card's key (那 "then" has only nà) */
const ALSO_P: Record<string, string> = {
  "這|zhè|this": "zhèi",
  "哪|nǎ|which": "něi",
  "哪國|nǎ guó|Which country?": "něi guó",
  "那|nà|that": "nèi",
  "那邊|nà bian|over there, yonder": "nèi biān",
};
const readings = (c: Card): string[] => [...altForms(c.p), ...(Object.hasOwn(ALSO_P, kk(c)) ? [ALSO_P[kk(c)]] : [])];

/** the pinyin as it is shown, with the second reading the recording also says: "zhè / zhèi". By the word, its first
    reading and how its meaning starts, so that a lesson's word is found too and 那 "then" (only nà) is not */
function pyShow(h: string, p: string, e: string): string {
  const bare = (x: string) => x.replace(/\s/g, "").replace("bian", "biān");
  const k = Object.keys(ALSO_P).find(x => {
    const [kh, kp, ke] = x.split("|");
    return kh === h && bare(kp) === bare(p) && e.toLowerCase().startsWith(ke.toLowerCase());
  });
  return k ? p + " / " + ALSO_P[k] : p;
}
const pyOf = (c: Card) => pyShow(c.h, c.p, c.e);

function gradeField(f: string, v: string, c: Card): Res {
  v = String(v || "").normalize("NFC");
  if (f === "h") {
    const N0 = sess.sent ? normS : norm;
    const N = (x: string) => hzVar(N0(x));
    return (sess.cl ? [clozeOf(cur!).ans] : altForms(c.h)).some(h => N(v) === N(h)) ? "ok" : "bad";
  }
  if (f === "p" && ZYRE.test(v)) {
    let best: Res = "bad";
    for (const a of readings(c)) {
      const g = zyGrade(v, a);
      if (g === "ok") {
        return g;
      }
      if (g === "warn") {
        best = g;
      }
    }
    return best;
  }
  if (f === "p") {
    let best: Res = "bad";
    for (const a of readings(c)) {
      const g = pyGrade(v, a, c.h);
      if (g === "ok") {
        return g;
      }
      if (g === "warn") {
        best = g;
      }
    }
    return best;
  }
  return (sess.sent ? sentOk(v, c.e) : meaningOk(v, c.e, c.h) || nameAnswerOk(v, c)) ? "ok" : "bad";
}

/* hanzi: variant forms Taiwanese keyboards and textbooks both use count as the same character */
const HZV: Record<string, string> = { "臺": "台", "裏": "裡", "着": "著", "爲": "為", "羣": "群", "牀": "床", "汙": "污", "衞": "衛", "册": "冊", "滙": "匯", "啓": "啟", "峯": "峰", "祕": "秘", "鈎": "鉤", "麪": "麵", "喫": "吃", "歎": "嘆", "恒": "恆", "粧": "妝", "綫": "線", "妳": "你", "鷄": "雞", "竈": "灶", "衆": "眾", "眞": "真", "敎": "教", "説": "說", "癡": "痴" };
const hzVar = (s: string) => [...s].map(c => HZV[c] || c).join("");

/* pinyin, syllable by syllable: tone marks or numbers, spaces or not, v or u: for ü.
   A neutral tone in the answer accepts any tone typed there (Taiwan often says the full tone: péngyǒu, dōngxī),
   一 and 不 accept their changed tones (yí ge, bú shì), and leaving every tone off is "tones missing", not wrong. */

function pyGrade(v: string, ans: string, h?: string): Res {
  const T = pySyls(v);
  const E = pySyls(ans);
  const B = (x: PySyl) => pyBase(x.s).replace(/^([jqxy])ü/, "$1u").replace(/^ü/, "yu");
  if (!T.length || T.length !== E.length || T.some((x, i) => B(x) !== B(E[i]))) {
    const x = pin(v);
    const y = pin(ans);
    if (x.L !== y.L) {
      return "bad";
    }
    return x.T === y.T ? "ok" : x.T === "" ? "warn" : "bad";
  }
  const hz = [...String(h || "")].filter(ch => /[\u3400-\u9fff]/.test(ch));
  const al = hz.length === E.length;
  if (T.every(x => x.t === 5)) {
    return E.every(x => x.t === 5) ? "ok" : "warn";
  }
  let miss = false;
  for (let i = 0; i < E.length; i++) {
    const e = E[i].t;
    const t = T[i].t;
    const ch = al ? hz[i] : "";
    if (t === e || e === 5 || (ch === "一" && [1, 2, 4].includes(t)) || (ch === "不" && [2, 4].includes(t))) {
      continue;
    }
    if (t === 5) {
      miss = true;
      continue;
    }
    return "bad";
  }
  return miss ? "warn" : "ok";
}

function grade(): { res: Record<string, Res>; r: Res } {
  litHit = "";
  const res: Record<string, Res> = {};
  ins().forEach(i => {
    res[i.dataset.f!] = gradeField(i.dataset.f!, i.value, cur!.c);
  });
  const v = Object.values(res);
  return { res, r: v.every(x => x === "ok") ? "ok" : v.includes("bad") ? "bad" : "warn" };
}
