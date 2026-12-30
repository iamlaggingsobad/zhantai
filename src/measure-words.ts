/* LearnTW · Measure word drill: 一＿書, pick 本 */

/* Which measure words go with which nouns, checked by hand against the six books: every noun here is a word in them.
   Each line is "nouns: measure words", and every measure word listed counts as right for those nouns (一本書 and
   一套書 are both fine). A measure word missing from a noun's line is offered as a wrong choice, so a line lists all
   the common ones. Measure words of time and counting (天, 年, 次, 種…) aren't drilled: they don't pair with nouns. */
const MW_TABLE = `
人: 個
朋友: 個 位
孩子 小孩: 個 名
學生 同學 員工: 個 位 名
老師 客人 教授 醫生 同事 顧客 病人 老人 作家 畫家 專家 觀眾: 個 位 名
小姐 先生 太太: 個 位
問題: 個 道
國家 地方 字 例子 答案 理由 夢想 星期 月 小時 鐘頭 週末 學期 女兒 兒子 女孩 弟弟 妹妹 哥哥 姐姐 叔叔 阿姨: 個
家庭: 個 戶
目標: 個 項
機會: 個 次
方法: 個 種 套
意見 建議: 個 條 項 點
城市 公園 島: 個 座
蘋果: 個 顆
西瓜: 個 顆 片 塊
蛋: 個 顆
書: 本 套
雜誌 漫畫 字典: 本
小說: 本 部 篇
茶 咖啡: 杯 包
紅茶 飲料 啤酒: 杯
水: 杯 碗
湯: 碗 杯 份 道
麵: 碗 包 份
照片 桌子 紙 票 床 名片 信用卡 罰單 成績單: 張
椅子: 張 把
地圖: 張 幅 份
傘 刀 尺: 把
鹽: 包 把
筆: 支 枝
手機: 支 個 部
蛋糕: 塊 個 片 份
巧克力: 塊 片 顆 包 份
雞排: 塊 個 片 份
肉: 塊 片
麵包: 塊 個 片 條
餐廳 店 公司 商店 旅館 飯店 銀行 便利商店 超商 健身房: 家 間 個
工廠: 家 間 個 座
醫院: 家 間 個 座 所 棟
大樓: 棟 座 個
房子: 棟 間 個 座 套 所
建築: 棟 座 個
教室 房間 客廳: 間 個
公寓: 間 棟 個 套
學校 大學: 所 間 個 家
報告: 份 個 篇
報紙: 份 張
作業 功課: 份 個 項
文件 合約: 份 個
菜單: 份 張 本
履歷表: 份 張
衣服: 件 套
外套 襯衫: 件
西裝: 套 件
事: 件
事情 行李 禮物 商品: 件 個 份
話: 句 段
名言: 句 則
自行車 腳踏車 機車 汽車 摩托車 計程車: 輛 部 台
樓: 層 棟 座
課: 門 堂 節 個
課程: 門 個
菜: 道 盤 個 碗 樣 份
街 巷子 馬路 河流 路線: 條
魚: 條 隻
狗: 隻 條
貓 雞 猴子 老鼠 松鼠 鹿: 隻
手: 隻 雙
腿: 條 隻 雙
眼睛: 雙 隻 對
鞋: 雙 隻
新聞: 條 則 個
消息: 個 條 則
故事: 個 段 則 篇
簡訊: 則 封 個 條
廣告: 則 個 支
電影: 部 場 個
影片: 部 段 個 支
比賽: 場 個 項
會議: 場 個 次
地震: 場 次 個
表演: 場 個 段
音樂會 球賽: 場
活動: 項 個 場 次
時間 歷史 旅程: 段
工作: 份 個 項
任務 政策: 項 個
錢: 筆 塊
費用: 筆 項
山: 座
橋: 座 條
廟 教堂: 座 間 個 棟
夫妻 夫婦 雙胞胎: 對
藥: 顆 包
水餃: 顆 個 盤 份
電池: 顆 個 節
種子: 顆
眼鏡: 副 個
窗戶: 扇 個
門: 扇 道 個
畫: 幅 張 個
午餐: 份 頓 個
晚飯: 頓
公牛: 頭 隻
`;

/* noun → the measure words that fit it */
const MW_FOR = new Map<string, string[]>();
for (const line of MW_TABLE.trim().split("\n")) {
  const [nouns, ms] = line.split(":");
  const fit = ms.trim().split(/\s+/);
  for (const n of nouns.trim().split(/\s+/)) {
    MW_FOR.set(n, [...(MW_FOR.get(n) || []), ...fit]);
  }
}
/* every measure word that is the answer for some noun */
const MW_ALL = new Set([...MW_FOR.values()].flat());
/* never a wrong choice: these sound the same (筆 takes both), so the other one would look like a trick */
const MW_TWIN: Record<string, string> = { 支: "枝", 枝: "支" };

/** a measure word: e every meaning the books give it, a its audio, hot in the lessons picked, nouns the nouns it goes with */
interface MwWord {
  h: string;
  p: string;
  e: string[];
  a: string;
  hot: boolean;
  nouns?: MwNoun[];
}

/** a noun from the books; n: its card is a noun (not a verb with the same hanzi) */
interface MwNoun {
  h: string;
  p: string;
  e: string;
  n: boolean;
}

interface MwPool {
  ms: MwWord[];
  other: MwWord[];
}

/** a question: the noun, and the measure word it is asked for */
interface MwQ {
  m: MwWord;
  noun: MwNoun;
}

interface MwOpt {
  m: MwWord;
  ok: boolean;
}

/** a measure word drill under way: k questions asked, ok right */
interface MwDrill {
  pool: MwPool;
  qs: MwQ[];
  k: number;
  ok: number;
  missed: MwQ[];
  answered: boolean;
  cur?: MwQ;
  opts?: MwOpt[];
}

/* the word itself, without the book's notes: "臺灣（＝台灣）" → "臺灣", "（台）斤" → "斤" */
const mwBare = (h: string | undefined) => String(h || "").replace(/（[^）]*）|\([^)]*\)/g, "").replace(/[^\u3400-\u9fff]/g, "");
const mwPy = (p: string | undefined) => String(p || "").replace(/（[^）]*）|\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
const mwIsM = (c: Card) => posParts(c.ps).includes("M");

/* 一 is said yí before a 4th tone (一個 yí ge: 個 is gè on its own) and yì before the others */
function mwYi(m: { h: string; p: string }) {
  const s = pySyls(m.p)[0];
  const t = m.h === "個" ? 4 : s ? s.t : 1;
  return t === 4 ? "yí" : "yì";
}

/* Measure words in the lessons picked, and those before them (in this book and earlier books on this device), with
   the nouns from the same lessons that go with them. Books without lesson tags only use their own words. */
async function mwPool(): Promise<MwPool> {
  let lim = lr ? lr[1] : "";
  if (!lr) {
    for (const c of deck!.cards) {
      if (c.g && c.g > lim) {
        lim = c.g;
      }
    }
  }
  const upTo = (c: Card, d: Deck) => d.id === deck!.id ? (!c.g || !lim || c.g <= lim) : !!(lim && c.g && c.g <= lim);
  const decks = [deck!, ...(await dbAll("decks")).filter(d => d.id !== deck!.id && Array.isArray(d.cards))];
  /* measure word hanzi → { h, p, e (every meaning the books give it), a (audio), hot (in the lessons picked) } */
  const ms = new Map<string, MwWord>();
  /* every measure word on this device, for wrong choices when the lessons so far have too few */
  const other = new Map<string, MwWord>();
  const nouns = new Map<string, MwNoun>();
  for (const d of decks) {
    for (const c of d.cards) {
      const h = mwBare(c.h);
      if (!h) {
        continue;
      }
      if (mwIsM(c)) {
        if (!MW_ALL.has(h)) {
          continue;
        }
        const to = upTo(c, d) ? ms : other;
        const m = to.get(h) || { h, p: mwPy(c.p), e: [] as string[], a: c.a && d === deck ? c.a : "", hot: false };
        if (c.e && !m.e.includes(c.e)) {
          m.e.push(c.e);
        }
        m.hot = m.hot || (!!lr && d === deck && inL(c, d));
        to.set(h, m);
      } else if (MW_FOR.has(h) && upTo(c, d) && mwPy(c.p)) {
        /* the noun card, not a verb card with the same hanzi before it (工作 "to work" comes before 工作 "job") */
        const isN = posParts(c.ps).includes("N");
        if (!nouns.has(h) || (isN && !nouns.get(h)!.n)) {
          nouns.set(h, { h, p: mwPy(c.p), e: c.e, n: isN });
        }
      }
    }
  }
  for (const h of ms.keys()) {
    other.delete(h);
  }
  /* each measure word with the nouns that go with it */
  for (const m of ms.values()) {
    m.nouns = [...nouns.values()].filter(n => MW_FOR.get(n.h)!.includes(m.h));
  }
  return { ms: [...ms.values()], other: [...other.values()] };
}

/* misses from earlier drills come back first: hanzi → count, lowered by each right answer */
const mwMissGet = (): Record<string, number> => {
  try {
    const o = JSON.parse(LS.get("mwMiss", "{}"));
    return o && typeof o === "object" ? o : {};
  }
  catch (e) {
    return {};
  }
};
function mwMissAdd(h: string, d: number) {
  const o = mwMissGet();
  const v = Math.max(0, (+o[h] || 0) + d);
  if (v) {
    o[h] = v;
  } else {
    delete o[h];
  }
  LS.set("mwMiss", JSON.stringify(o));
}

/* Up to n questions: missed and newly picked measure words first, each measure word in turn, each noun once. */
function mwQuestions(pool: MwPool, n: number) {
  const miss = mwMissGet();
  const ready = pool.ms.filter(m => m.nouns!.length);
  const first = (m: MwWord) => (miss[m.h] > 0 ? 2 : 0) + (m.hot ? 1 : 0);
  const order = tshuf(ready).sort((a, b) => first(b) - first(a));
  const left = new Map(order.map((m): [string, MwNoun[]] => [m.h, tshuf(m.nouns!)]));
  const asked = new Set<string>();
  const qs: MwQ[] = [];
  for (let more = true; more && qs.length < n;) {
    more = false;
    for (const m of order) {
      if (qs.length >= n) {
        break;
      }
      const L = left.get(m.h)!;
      while (L.length && asked.has(L[0].h)) {
        L.shift();
      }
      if (!L.length) {
        continue;
      }
      const noun = L.shift()!;
      asked.add(noun.h);
      qs.push({ m, noun });
      more = true;
    }
  }
  return tshuf(qs);
}

/* a measure word that is clearly wrong for the question's noun */
const mwWrong = (q: MwQ, m: MwWord) => !MW_FOR.get(q.noun.h)!.includes(m.h) && MW_TWIN[q.m.h] !== m.h;

/* the right one and up to three that don't fit the noun, from the lessons so far first */
function mwOptions(q: MwQ, pool: MwPool): MwOpt[] {
  const wrong = (m: MwWord) => mwWrong(q, m);
  const pick = [...tshuf(pool.ms.filter(wrong)), ...tshuf(pool.other.filter(wrong))].slice(0, 3);
  return tshuf([{ m: q.m, ok: true }, ...pick.map(m => ({ m, ok: false }))]);
}

let mw: MwDrill | null = null;

async function mwStart() {
  const pool = await mwPool();
  /* a question needs at least one wrong choice */
  const all = [...pool.ms, ...pool.other];
  const qs = mwQuestions(pool, 15).filter(q => all.some(m => mwWrong(q, m)));
  if (!qs.length) {
    void uiAlert("No measure words yet", "The lessons picked don’t have measure words with nouns to go with them yet. Pick more lessons, or later ones.");
    return;
  }
  mw = { pool, qs, k: 0, ok: 0, missed: [], answered: true };
  lineRidden(deck!.id);
  show_("mw");
  mwNext();
}

function mwNext() {
  if (mw!.k >= mw!.qs.length) {
    return mwFinish();
  }
  {
    const sl = document.querySelector<HTMLElement>("#mw .slip")!;
    sl.classList.remove("deal");
    void sl.offsetWidth;
    sl.classList.add("deal");
    sfx("deal");
  }
  const q = mw!.cur = mw!.qs[mw!.k];
  mw!.answered = false;
  mw!.opts = mwOptions(q, mw!.pool);
  $("mwp").textContent = "一＿" + q.noun.h;
  $("mwn").textContent = q.noun.p + (q.noun.e ? "  ·  " + q.noun.e : "");
  $("mwo").innerHTML = "";
  mw!.opts.forEach((o, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "topt stg";
    b.lang = "zh-TW";
    b.textContent = o.m.h;
    const py = document.createElement("small");
    py.textContent = o.m.p;
    b.appendChild(py);
    b.setAttribute("aria-label", o.m.h + " " + o.m.p);
    b.onclick = () => mwAnswer(i);
    b.style.setProperty("--i", i);
    $("mwo").appendChild(b);
  });
  $("mwfb").className = "fb hid";
  $("mwnext").classList.add("hid");
  $("mwleft").textContent = (mw!.qs.length - mw!.k) + " left";
  $("mwscore").textContent = mw!.ok + " / " + mw!.k + " right";
  $("mwpb").style.width = (100 * mw!.k / mw!.qs.length) + "%";
}

/* "一本書" with its pinyin, for the answer and the end screen */
const mwPhrase = (m: MwWord, noun: MwNoun) => ({ h: "一" + m.h + noun.h, p: mwYi(m) + " " + m.p + " " + noun.p });

async function mwAnswer(i: number) {
  if (mw!.answered) {
    return;
  }
  mw!.answered = true;
  const o = mw!.opts![i];
  const q = mw!.cur!;
  const good = o.ok;
  sfx(good ? "right" : "wrong");
  ([...$("mwo").children] as HTMLButtonElement[]).forEach((b, j) => {
    b.disabled = true;
    const ok = mw!.opts![j].ok;
    if (ok || j === i) {
      b.classList.add(ok ? "ok" : "bad");
      const sign = lsEl("span", "ls-sg");
      sign.innerHTML = ic(ok ? "check" : "x");
      b.append(sign);
    }
  });
  mw!.k++;
  if (good) {
    mw!.ok++;
  } else {
    mw!.missed.push(q);
  }
  mwMissAdd(q.m.h, good ? -1 : 1);
  const f = $("mwfb");
  f.className = "fb " + (good ? "ok" : "bad");
  f.textContent = "";
  const t = document.createElement("div");
  t.style.cssText = "font-weight:700;margin-bottom:4px";
  t.textContent = good ? "Right!" : "Not quite. It’s:";
  f.appendChild(t);
  inkOn(f, good);
  const ph = mwPhrase(q.m, q.noun);
  const hz = document.createElement("div");
  hz.style.fontSize = "30px";
  hz.style.lineHeight = "1.9";
  hz.appendChild(rubyNode(ph.h, ph.p) || document.createTextNode(ph.h + "  " + ph.p));
  f.appendChild(hz);
  const line = (s: string, size: number) => {
    const e = document.createElement("div");
    e.style.cssText = "font-size:" + size + "px;color:var(--mut)";
    e.textContent = s;
    f.appendChild(e);
  };
  line(q.m.h + " " + q.m.p + (q.m.e.length ? "  ·  " + q.m.e.join("; ") : ""), 15);
  /* other measure words from the books that fit too (一個朋友, 一位朋友) */
  const also = MW_FOR.get(q.noun.h)!.filter(h => h !== q.m.h && h !== MW_TWIN[q.m.h] && mw!.pool.ms.some(m => m.h === h));
  if (also.length) {
    line("Also right: " + also.map(h => "一" + h + q.noun.h).join(", "), 14);
  }
  if (!good) {
    line("You picked " + o.m.h + " " + o.m.p + (o.m.e.length ? "  ·  " + o.m.e.join("; ") : ""), 14);
  }
  $("mwscore").textContent = mw!.ok + " / " + mw!.k + " right";
  $("mwpb").style.width = (100 * mw!.k / mw!.qs.length) + "%";
  $("mwnext").textContent = mw!.k >= mw!.qs.length ? "Finish" : "Next";
  $("mwnext").classList.remove("hid");
  $("mwnext").focus();
  await logBump(today(), 1, good ? 1 : 0);
  LS.set("lastEdit", String(Date.now()));
}

function mwFinish() {
  chain = [];
  const t = mw!;
  mw = null;
  const missed = t.missed.map(q => ({ i: -1, c: { ...mwPhrase(q.m, q.noun), e: q.noun.e, a: q.m.a } }));
  void finishSession({ right: t.ok, total: t.qs.length, missed, kind: "mw", title: "Measure words" });
}

/* the drill is offered only for books that have measure words */
/* a book has the measure word drill when some of its words are measure words the drill knows */
const mwHas = (d: Deck | null) => !!d && d.cards.some(c => mwIsM(c) && MW_ALL.has(mwBare(c.h)));
const mwPaint = () => $("pmw").classList.toggle("hid", !mwHas(deck));
$("pmw").onclick = mwStart;
$("mwnext").onclick = () => mwNext();
$("mwq").onclick = () => {
  mw = null;
  void openDeck(deck!.id, true);
};
document.addEventListener("keydown", e => {
  if ($("mw").classList.contains("hid") || !mw || e.ctrlKey || e.metaKey || e.altKey) {
    return;
  }
  if (/^[1-4]$/.test(e.key) && !mw.answered) {
    e.preventDefault();
    if (mw.opts![+e.key - 1]) {
      void mwAnswer(+e.key - 1);
    }
  } else if (e.key === "Enter" && mw.answered) {
    e.preventDefault();
    mwNext();
  }
});
