/* The Taipei Metro: the six lines the six ACICC books ride, their stations, and which station each lesson is.
   x, y and side here are our older schematic redraw (plan/design/gen/metro/metro_data.py, map units, y down), no longer
   drawn: the Trip map draws Taipei from the traced layout in src/metro-map.ts (TAIPEI_NET below). Names and codes are Taipei Metro's own.
   METRO_LINES[i] is line --l(i+1) and ACICC Book i+1.
   Lesson word counts are not kept here: the app counts them from the installed deck, so they always match it. */

interface MetroLine {
  /** Taipei Metro's line code: R, G, BL, O, Y, BR */
  code: string;
  /** 淡水信義線 */
  zh: string;
  /** Tamsui-Xinyi Line */
  en: string;
  /** the line's Hanzi in the square at each end of the line: 紅 */
  short: string;
  /** fill and text on paper, light mode; the same in css/base.css (--lN, --lN-tx) */
  fill: string;
  text: string;
  /** fill and text on paper, dark mode */
  fillDark: string;
  textDark: string;
  /** text on the fill is ink, not white, in light mode (the light fills: orange, yellow, brown) */
  inkOn: boolean;
}

interface MetroStation {
  zh: string;
  en: string;
  /** every code the station has, one per line through it: ["R10", "BL12"] */
  codes: string[];
  /** place on our schematic map, map units, y down */
  x: number;
  y: number;
  /** where its name goes: n s e w ne nw se sw */
  side: string;
}

/** a route point: a station id, or a bend [x, y] between stations */
type MetroPoint = string | [number, number];

interface MetroBook {
  /** the line's code */
  line: string;
  /** one station id per lesson, in lesson order (strict line order); a lesson over two stops: its first */
  stations: string[];
  /** what every station of the line is, when the book fills them all (plan/BOOKS.md §4) */
  stops?: Record<string, StopPlan>;
  /** the book's lesson titles, one per lesson */
  titles: string[];
  /** what each lesson is about, in our own words (the book's own English titles stay with its lesson files) */
  en: string[];
}

/** what a stop is for. les: lesson a, or its half (1: its first dialogue and words, w of them; 2: the rest); rev: a review
    of lessons a to b; x: a review that brings back earlier books too, where the line meets theirs; side: a side trip off
    the line; book: the review of the whole book at its last station */
interface StopPlan {
  k: "les" | "rev" | "x" | "side" | "book";
  a: number;
  b: number;
  half?: 1 | 2;
  /** half 1: how many of the lesson's words, in the deck's order, are its own */
  w?: number;
  /** x: the earlier books */
  bk?: number[];
  /** side: a listening drill, not the tones */
  hear?: 1;
}
const lesStop = (a: number, half?: 1 | 2, w?: number): StopPlan => ({ k: "les", a, b: a, half, w });
const revStop = (a: number, b: number): StopPlan => ({ k: "rev", a, b });
/** b: this book's lessons so far (0: a warm-up at its start) */
const crossStop = (bk: number[], b: number): StopPlan => ({ k: "x", a: 1, b, bk });

const METRO_LINES: MetroLine[] = [
  { code: "R", zh: "淡水信義線", en: "Tamsui-Xinyi Line", short: "紅", fill: "#E3002C", text: "#C8102E", fillDark: "#F0324B", textDark: "#FF5468", inkOn: false },
  { code: "G", zh: "松山新店線", en: "Songshan-Xindian Line", short: "綠", fill: "#008659", text: "#007A50", fillDark: "#16A673", textDark: "#2BB583", inkOn: false },
  { code: "BL", zh: "板南線", en: "Bannan Line", short: "藍", fill: "#0070BD", text: "#005FA3", fillDark: "#2F8FDB", textDark: "#4DA3E8", inkOn: false },
  { code: "O", zh: "中和新蘆線", en: "Zhonghe-Xinlu Line", short: "橘", fill: "#F8B61C", text: "#8F5F00", fillDark: "#F8B61C", textDark: "#F8B61C", inkOn: true },
  { code: "Y", zh: "環狀線", en: "Circular Line", short: "黃", fill: "#FFDB00", text: "#7A5E00", fillDark: "#FFDB00", textDark: "#FFDB00", inkOn: true },
  { code: "BR", zh: "文湖線", en: "Wenhu Line", short: "棕", fill: "#C48C31", text: "#8A5E10", fillDark: "#D29C45", textDark: "#E0B060", inkOn: true },
];

const METRO_STATIONS: Record<string, MetroStation> = {
  tamsui: { zh: "淡水", en: "Tamsui", codes: ["R28"], x: 230, y: 0, side: "w" },
  hongshulin: { zh: "紅樹林", en: "Hongshulin", codes: ["R27"], x: 265, y: 35, side: "w" },
  zhuwei: { zh: "竹圍", en: "Zhuwei", codes: ["R26"], x: 300, y: 70, side: "w" },
  guandu: { zh: "關渡", en: "Guandu", codes: ["R25"], x: 335, y: 105, side: "w" },
  zhongyi: { zh: "忠義", en: "Zhongyi", codes: ["R24"], x: 370, y: 140, side: "w" },
  fuxinggang: { zh: "復興崗", en: "Fuxinggang", codes: ["R23"], x: 405, y: 175, side: "w" },
  beitou: { zh: "北投", en: "Beitou", codes: ["R22"], x: 440, y: 210, side: "w" },
  xinbeitou: { zh: "新北投", en: "Xinbeitou", codes: ["R22A"], x: 480, y: 170, side: "e" },
  qiyan: { zh: "奇岩", en: "Qiyan", codes: ["R21"], x: 440, y: 250, side: "w" },
  qilian: { zh: "唭哩岸", en: "Qilian", codes: ["R20"], x: 440, y: 290, side: "w" },
  shipai: { zh: "石牌", en: "Shipai", codes: ["R19"], x: 440, y: 330, side: "w" },
  mingde: { zh: "明德", en: "Mingde", codes: ["R18"], x: 440, y: 370, side: "w" },
  zhishan: { zh: "芝山", en: "Zhishan", codes: ["R17"], x: 440, y: 410, side: "w" },
  shilin: { zh: "士林", en: "Shilin", codes: ["R16"], x: 440, y: 450, side: "w" },
  jiantan: { zh: "劍潭", en: "Jiantan", codes: ["R15"], x: 440, y: 490, side: "e" },
  yuanshan: { zh: "圓山", en: "Yuanshan", codes: ["R14"], x: 440, y: 530, side: "e" },
  minquanw: { zh: "民權西路", en: "Minquan W. Rd.", codes: ["R13", "O11"], x: 440, y: 575, side: "nw" },
  shuanglian: { zh: "雙連", en: "Shuanglian", codes: ["R12"], x: 440, y: 615, side: "w" },
  zhongshan: { zh: "中山", en: "Zhongshan", codes: ["R11", "G14"], x: 440, y: 660, side: "ne" },
  taipeimain: { zh: "台北車站", en: "Taipei Main Station", codes: ["R10", "BL12"], x: 440, y: 710, side: "sw" },
  ntuh: { zh: "台大醫院", en: "NTU Hospital", codes: ["R09"], x: 440, y: 755, side: "e" },
  cks: { zh: "中正紀念堂", en: "Chiang Kai-shek Memorial Hall", codes: ["R08", "G10"], x: 440, y: 805, side: "sw" },
  dongmen: { zh: "東門", en: "Dongmen", codes: ["R07", "O06"], x: 510, y: 805, side: "ne" },
  daanpark: { zh: "大安森林公園", en: "Daan Park", codes: ["R06"], x: 590, y: 805, side: "s" },
  daan: { zh: "大安", en: "Daan", codes: ["R05", "BR09"], x: 670, y: 805, side: "ne" },
  xinyianhe: { zh: "信義安和", en: "Xinyi Anhe", codes: ["R04"], x: 750, y: 805, side: "s" },
  taipei101: { zh: "台北101/世貿", en: "Taipei 101/World Trade Center", codes: ["R03"], x: 830, y: 805, side: "n" },
  xiangshan: { zh: "象山", en: "Xiangshan", codes: ["R02"], x: 910, y: 805, side: "s" },
  guangci: { zh: "廣慈/奉天宮", en: "Guangci/Fengtian Temple", codes: ["R01"], x: 975, y: 805, side: "n" },
  xindian: { zh: "新店", en: "Xindian", codes: ["G01"], x: 590, y: 1235, side: "e" },
  xindiando: { zh: "新店區公所", en: "Xindian District Office", codes: ["G02"], x: 590, y: 1190, side: "e" },
  qizhang: { zh: "七張", en: "Qizhang", codes: ["G03"], x: 590, y: 1145, side: "e" },
  xiaobitan: { zh: "小碧潭", en: "Xiaobitan", codes: ["G03A"], x: 535, y: 1145, side: "w" },
  dapinglin: { zh: "大坪林", en: "Dapinglin", codes: ["G04", "Y07"], x: 590, y: 1090, side: "e" },
  jingmei: { zh: "景美", en: "Jingmei", codes: ["G05"], x: 590, y: 1045, side: "e" },
  wanlong: { zh: "萬隆", en: "Wanlong", codes: ["G06"], x: 550, y: 985, side: "e" },
  gongguan: { zh: "公館", en: "Gongguan", codes: ["G07"], x: 515, y: 950, side: "e" },
  taipower: { zh: "台電大樓", en: "Taipower Building", codes: ["G08"], x: 480, y: 915, side: "e" },
  guting: { zh: "古亭", en: "Guting", codes: ["G09", "O05"], x: 440, y: 875, side: "w" },
  xiaonanmen: { zh: "小南門", en: "Xiaonanmen", codes: ["G11"], x: 405, y: 770, side: "w" },
  ximen: { zh: "西門", en: "Ximen", codes: ["G12", "BL11"], x: 370, y: 710, side: "sw" },
  beimen: { zh: "北門", en: "Beimen", codes: ["G13"], x: 370, y: 660, side: "nw" },
  songjiang: { zh: "松江南京", en: "Songjiang Nanjing", codes: ["G15", "O08"], x: 510, y: 660, side: "ne" },
  nanjingfx: { zh: "南京復興", en: "Nanjing Fuxing", codes: ["G16", "BR11"], x: 610, y: 660, side: "se" },
  arena: { zh: "台北小巨蛋", en: "Taipei Arena", codes: ["G17"], x: 690, y: 660, side: "n" },
  nanjingsm: { zh: "南京三民", en: "Nanjing Sanmin", codes: ["G18"], x: 770, y: 660, side: "s" },
  songshan: { zh: "松山", en: "Songshan", codes: ["G19"], x: 850, y: 660, side: "n" },
  nanshijiao: { zh: "南勢角", en: "Nanshijiao", codes: ["O01"], x: 290, y: 1025, side: "w" },
  jingan: { zh: "景安", en: "Jingan", codes: ["O02", "Y11"], x: 320, y: 995, side: "sw" },
  yongan: { zh: "永安市場", en: "Yongan Market", codes: ["O03"], x: 360, y: 955, side: "w" },
  dingxi: { zh: "頂溪", en: "Dingxi", codes: ["O04"], x: 400, y: 915, side: "w" },
  zxxinsheng: { zh: "忠孝新生", en: "Zhongxiao Xinsheng", codes: ["BL14", "O07"], x: 510, y: 710, side: "ne" },
  xingtian: { zh: "行天宮", en: "Xingtian Temple", codes: ["O09"], x: 510, y: 620, side: "w" },
  zhongshanes: { zh: "中山國小", en: "Zhongshan Elementary School", codes: ["O10"], x: 510, y: 575, side: "n" },
  daqiaotou: { zh: "大橋頭", en: "Daqiaotou", codes: ["O12"], x: 370, y: 575, side: "n" },
  taipeibridge: { zh: "台北橋", en: "Taipei Bridge", codes: ["O13"], x: 335, y: 610, side: "s" },
  cailiao: { zh: "菜寮", en: "Cailiao", codes: ["O14"], x: 285, y: 610, side: "n" },
  sanchong: { zh: "三重", en: "Sanchong", codes: ["O15"], x: 235, y: 610, side: "s" },
  xianse: { zh: "先嗇宮", en: "Xianse Temple", codes: ["O16"], x: 185, y: 610, side: "n" },
  touqianzhuang: { zh: "頭前庄", en: "Touqianzhuang", codes: ["O17", "Y18"], x: 130, y: 610, side: "nw" },
  xinzhuang: { zh: "新莊", en: "Xinzhuang", codes: ["O18"], x: 80, y: 610, side: "s" },
  fujen: { zh: "輔大", en: "Fu Jen University", codes: ["O19"], x: 30, y: 610, side: "n" },
  danfeng: { zh: "丹鳳", en: "Danfeng", codes: ["O20"], x: -20, y: 610, side: "s" },
  huilong: { zh: "迴龍", en: "Huilong", codes: ["O21"], x: -70, y: 610, side: "n" },
  sanchonges: { zh: "三重國小", en: "Sanchong Elementary School", codes: ["O50"], x: 335, y: 540, side: "w" },
  sanhe: { zh: "三和國中", en: "Sanhe Junior High School", codes: ["O51"], x: 300, y: 505, side: "w" },
  stignatius: { zh: "徐匯中學", en: "St. Ignatius High School", codes: ["O52"], x: 265, y: 470, side: "w" },
  sanmin: { zh: "三民高中", en: "Sanmin Senior High School", codes: ["O53"], x: 230, y: 435, side: "w" },
  luzhou: { zh: "蘆洲", en: "Luzhou", codes: ["O54"], x: 195, y: 400, side: "w" },
  dingpu: { zh: "頂埔", en: "Dingpu", codes: ["BL01"], x: -80, y: 920, side: "w" },
  yongning: { zh: "永寧", en: "Yongning", codes: ["BL02"], x: -45, y: 885, side: "w" },
  tucheng: { zh: "土城", en: "Tucheng", codes: ["BL03"], x: -10, y: 850, side: "w" },
  haishan: { zh: "海山", en: "Haishan", codes: ["BL04"], x: 25, y: 815, side: "w" },
  fareastern: { zh: "亞東醫院", en: "Far Eastern Hospital", codes: ["BL05"], x: 60, y: 780, side: "w" },
  fuzhong: { zh: "府中", en: "Fuzhong", codes: ["BL06"], x: 95, y: 745, side: "w" },
  banqiao: { zh: "板橋", en: "Banqiao", codes: ["BL07", "Y16"], x: 130, y: 710, side: "sw" },
  xinpu: { zh: "新埔", en: "Xinpu", codes: ["BL08"], x: 190, y: 710, side: "s" },
  jiangzicui: { zh: "江子翠", en: "Jiangzicui", codes: ["BL09"], x: 250, y: 710, side: "n" },
  longshan: { zh: "龍山寺", en: "Longshan Temple", codes: ["BL10"], x: 310, y: 710, side: "s" },
  shandao: { zh: "善導寺", en: "Shandao Temple", codes: ["BL13"], x: 475, y: 710, side: "s" },
  zxfuxing: { zh: "忠孝復興", en: "Zhongxiao Fuxing", codes: ["BL15", "BR10"], x: 610, y: 710, side: "sw" },
  zxdunhua: { zh: "忠孝敦化", en: "Zhongxiao Dunhua", codes: ["BL16"], x: 680, y: 710, side: "s" },
  sysmemorial: { zh: "國父紀念館", en: "Sun Yat-sen Memorial Hall", codes: ["BL17"], x: 750, y: 710, side: "n" },
  cityhall: { zh: "市政府", en: "Taipei City Hall", codes: ["BL18"], x: 820, y: 710, side: "s" },
  yongchun: { zh: "永春", en: "Yongchun", codes: ["BL19"], x: 890, y: 710, side: "n" },
  houshanpi: { zh: "後山埤", en: "Houshanpi", codes: ["BL20"], x: 960, y: 710, side: "s" },
  kunyang: { zh: "昆陽", en: "Kunyang", codes: ["BL21"], x: 1030, y: 710, side: "n" },
  nangang: { zh: "南港", en: "Nangang", codes: ["BL22"], x: 1100, y: 710, side: "s" },
  nangangex: { zh: "南港展覽館", en: "Nangang Exhibition Center", codes: ["BL23", "BR24"], x: 1170, y: 710, side: "se" },
  zoo: { zh: "動物園", en: "Taipei Zoo", codes: ["BR01"], x: 870, y: 1145, side: "e" },
  muzha: { zh: "木柵", en: "Muzha", codes: ["BR02"], x: 830, y: 1105, side: "e" },
  wanfangc: { zh: "萬芳社區", en: "Wanfang Community", codes: ["BR03"], x: 790, y: 1065, side: "e" },
  wanfangh: { zh: "萬芳醫院", en: "Wanfang Hospital", codes: ["BR04"], x: 750, y: 1025, side: "e" },
  xinhai: { zh: "辛亥", en: "Xinhai", codes: ["BR05"], x: 710, y: 985, side: "e" },
  linguang: { zh: "麟光", en: "Linguang", codes: ["BR06"], x: 670, y: 945, side: "e" },
  liuzhangli: { zh: "六張犁", en: "Liuzhangli", codes: ["BR07"], x: 670, y: 900, side: "e" },
  techbldg: { zh: "科技大樓", en: "Technology Building", codes: ["BR08"], x: 670, y: 855, side: "e" },
  zhongshanjh: { zh: "中山國中", en: "Zhongshan Junior High School", codes: ["BR12"], x: 610, y: 615, side: "e" },
  songshanair: { zh: "松山機場", en: "Songshan Airport", codes: ["BR13"], x: 610, y: 570, side: "e" },
  dazhi: { zh: "大直", en: "Dazhi", codes: ["BR14"], x: 610, y: 525, side: "w" },
  jiannan: { zh: "劍南路", en: "Jiannan Rd.", codes: ["BR15"], x: 690, y: 460, side: "n" },
  xihu: { zh: "西湖", en: "Xihu", codes: ["BR16"], x: 760, y: 460, side: "s" },
  gangqian: { zh: "港墘", en: "Gangqian", codes: ["BR17"], x: 830, y: 460, side: "n" },
  wende: { zh: "文德", en: "Wende", codes: ["BR18"], x: 900, y: 460, side: "s" },
  neihu: { zh: "內湖", en: "Neihu", codes: ["BR19"], x: 970, y: 460, side: "n" },
  dahu: { zh: "大湖公園", en: "Dahu Park", codes: ["BR20"], x: 1040, y: 460, side: "s" },
  huzhou: { zh: "葫洲", en: "Huzhou", codes: ["BR21"], x: 1110, y: 460, side: "n" },
  donghu: { zh: "東湖", en: "Donghu", codes: ["BR22"], x: 1170, y: 520, side: "e" },
  nangangsp: { zh: "南港軟體園區", en: "Nangang Software Park", codes: ["BR23"], x: 1170, y: 600, side: "e" },
  shisizhang: { zh: "十四張", en: "Shisizhang", codes: ["Y08"], x: 525, y: 1090, side: "s" },
  xiulang: { zh: "秀朗橋", en: "Xiulang Bridge", codes: ["Y09"], x: 460, y: 1090, side: "s" },
  jingping: { zh: "景平", en: "Jingping", codes: ["Y10"], x: 367, y: 1042, side: "w" },
  zhonghe: { zh: "中和", en: "Zhonghe", codes: ["Y12"], x: 257, y: 932, side: "e" },
  qiaohe: { zh: "橋和", en: "Qiaohe", codes: ["Y13"], x: 193, y: 868, side: "e" },
  zhongyuan: { zh: "中原", en: "Zhongyuan", codes: ["Y14"], x: 130, y: 805, side: "e" },
  banxin: { zh: "板新", en: "Banxin", codes: ["Y15"], x: 130, y: 757, side: "e" },
  xinpuminsheng: { zh: "新埔民生", en: "Xinpu Minsheng", codes: ["Y17"], x: 130, y: 660, side: "w" },
  xingfu: { zh: "幸福", en: "Xingfu", codes: ["Y19"], x: 130, y: 565, side: "w" },
  ntip: { zh: "新北產業園區", en: "New Taipei Industrial Park", codes: ["Y20"], x: 130, y: 520, side: "n" },
};

/** each line's paths: the main line first, then any branch, which starts at the station it leaves from */
const METRO_ROUTES: Record<string, MetroPoint[][]> = {
  R: [
    ["tamsui", "hongshulin", "zhuwei", "guandu", "zhongyi", "fuxinggang", "beitou", "qiyan", "qilian", "shipai", "mingde", "zhishan", "shilin", "jiantan", "yuanshan", "minquanw", "shuanglian", "zhongshan", "taipeimain", "ntuh", "cks", "dongmen", "daanpark", "daan", "xinyianhe", "taipei101", "xiangshan", "guangci"],
    ["beitou", "xinbeitou"],
  ],
  G: [
    ["xindian", "xindiando", "qizhang", "dapinglin", "jingmei", [590, 1025], "wanlong", "gongguan", "taipower", "guting", "cks", "xiaonanmen", [370, 735], "ximen", "beimen", "zhongshan", "songjiang", "nanjingfx", "arena", "nanjingsm", "songshan"],
    ["qizhang", "xiaobitan"],
  ],
  BL: [
    ["dingpu", "yongning", "tucheng", "haishan", "fareastern", "fuzhong", "banqiao", "xinpu", "jiangzicui", "longshan", "ximen", "taipeimain", "shandao", "zxxinsheng", "zxfuxing", "zxdunhua", "sysmemorial", "cityhall", "yongchun", "houshanpi", "kunyang", "nangang", "nangangex"],
  ],
  O: [
    ["nanshijiao", "jingan", "yongan", "dingxi", "guting", "dongmen", "zxxinsheng", "songjiang", "xingtian", "zhongshanes", "minquanw", "daqiaotou", "taipeibridge", "cailiao", "sanchong", "xianse", "touqianzhuang", "xinzhuang", "fujen", "danfeng", "huilong"],
    ["daqiaotou", "sanchonges", "sanhe", "stignatius", "sanmin", "luzhou"],
  ],
  Y: [
    ["dapinglin", "shisizhang", "xiulang", [415, 1090], "jingping", "jingan", "zhonghe", "qiaohe", "zhongyuan", "banxin", "banqiao", "xinpuminsheng", "touqianzhuang", "xingfu", "ntip"],
  ],
  BR: [
    ["zoo", "muzha", "wanfangc", "wanfangh", "xinhai", "linguang", "liuzhangli", "techbldg", "daan", [610, 745], "zxfuxing", "nanjingfx", "zhongshanjh", "songshanair", "dazhi", [610, 520], [670, 460], "jiannan", "xihu", "gangqian", "wende", "neihu", "dahu", "huzhou", [1170, 460], "donghu", "nangangsp", "nangangex"],
  ],
};

/** ACICC Book N is METRO_BOOKS[N - 1] (metro-stations-draft.md, kleo OK'd) */
const METRO_BOOKS: MetroBook[] = [
  {
    line: "R",
    stations: ["tamsui", "hongshulin", "zhuwei", "zhongyi", "fuxinggang", "qiyan", "shipai", "shilin", "jiantan", "minquanw", "shuanglian", "taipeimain", "cks", "daan", "taipei101"],
    stops: {
      R28: lesStop(1), R27: lesStop(2), R26: lesStop(3), R25: revStop(1, 3), R24: lesStop(4), R23: lesStop(5), R22: revStop(4, 5), R22A: { k: "side", a: 1, b: 5 },
      R21: lesStop(6, 1, 23), R20: lesStop(6, 2), R19: lesStop(7, 1, 17), R18: lesStop(7, 2), R17: revStop(6, 7), R16: lesStop(8), R15: lesStop(9), R14: revStop(8, 9),
      R13: lesStop(10), R12: lesStop(11), R11: revStop(10, 11), R10: lesStop(12, 1, 22), R09: lesStop(12, 2), R08: lesStop(13, 1, 23), R07: lesStop(13, 2), R06: revStop(12, 13),
      R05: lesStop(14, 1, 18), R04: lesStop(14, 2), R03: lesStop(15, 1, 21), R02: lesStop(15, 2), R01: { k: "book", a: 1, b: 15 },
    },
    titles: ["歡迎你來臺灣！", "我的家人", "週末做什麼？", "請問一共多少錢？", "牛肉麵真好吃", "他們學校在山上", "早上九點去KTV", "坐火車去臺南", "放假去哪裡玩？", "臺灣的水果很好吃", "我要租房子", "你在臺灣學多久的中文？", "生日快樂", "天氣這麼冷！", "我很不舒服"],
    en: ["Nice to have you in Taiwan", "About my family", "Plans for the weekend", "How much is it altogether?", "Beef noodles taste great", "Their school is on a mountain", "Off to karaoke at nine", "By train to Tainan", "Where to go on vacation", "Taiwan’s fruit is tasty", "Looking for a room to rent", "How long are you learning Chinese here?", "Celebrating a birthday", "Why is it this cold?", "Feeling sick"],
  },
  {
    line: "G",
    stations: ["xindian", "xindiando", "qizhang", "dapinglin", "wanlong", "gongguan", "taipower", "guting", "xiaonanmen", "ximen", "beimen", "zhongshan", "songjiang", "arena", "nanjingsm"],
    stops: {
      G01: lesStop(1), G02: lesStop(2), G03: lesStop(3), G03A: { k: "side", a: 1, b: 3, hear: 1 }, G04: lesStop(4), G05: revStop(1, 4), G06: lesStop(5), G07: lesStop(6), G08: lesStop(7),
      G09: lesStop(8), G10: crossStop([1], 8), G11: lesStop(9), G12: lesStop(10), G13: lesStop(11), G14: lesStop(12), G15: lesStop(13, 1, 23), G16: lesStop(13, 2), G17: lesStop(14), G18: lesStop(15),
      G19: { k: "book", a: 1, b: 15 },
    },
    titles: ["請問，到師大怎麼走？", "還是坐捷運吧！", "你的中文進步了！", "我打工，我教法文", "吃喜酒", "我打算搬到學校附近", "垃圾車來了！", "學功夫", "那個城市好漂亮", "歡迎到我家來包餃子", "台灣好玩的地方真多", "怎麼吃才健康？", "我的手機掉了", "我要開始找工作了", "過春節"],
    en: ["Asking the way to the university", "The metro is the better choice", "Your Chinese is getting better", "My part-time job teaching French", "Going to a wedding dinner", "Moving somewhere near school", "Here comes the garbage truck", "Taking up kung fu", "What a pretty city", "Making dumplings at my home", "So many fun places in Taiwan", "Eating in a healthy way", "My phone is gone", "Time to look for work", "Celebrating the New Year"],
  },
  {
    line: "BL",
    stations: ["nangangex", "nangang", "kunyang", "cityhall", "sysmemorial", "zxfuxing", "shandao", "ximen", "longshan", "xinpu", "fuzhong", "tucheng"],
    stops: {
      BL23: lesStop(1), BL22: lesStop(2), BL21: lesStop(3, 1, 37), BL20: lesStop(3, 2), BL19: revStop(1, 3), BL18: lesStop(4), BL17: lesStop(5, 1, 33), BL16: lesStop(5, 2),
      BL15: lesStop(6, 1, 32), BL14: lesStop(6, 2), BL13: lesStop(7), BL12: crossStop([1, 2], 7), BL11: lesStop(8), BL10: lesStop(9), BL09: revStop(7, 9), BL08: lesStop(10, 1, 33),
      BL07: lesStop(10, 2), BL06: lesStop(11, 1, 42), BL05: lesStop(11, 2), BL04: revStop(10, 11), BL03: lesStop(12, 1, 42), BL02: lesStop(12, 2), BL01: { k: "book", a: 1, b: 12 },
    },
    titles: ["開學了", "八折起", "外套帶了沒有？", "我愛台灣的人情味", "現在流行什麼？", "到鄉下住一晚！", "我最親的家「人」", "我想做自己", "網購時代", "我住院了", "台灣故事", "我要去投票"],
    en: ["The new term begins", "Sales, from 20% off", "Have you got your jacket?", "How warm people in Taiwan are", "What is in fashion now?", "A night in the country", "The people who feel like family", "Being who I am", "Shopping online", "In the hospital", "Stories from Taiwan’s past", "Off to vote"],
  },
  {
    line: "O",
    stations: ["huilong", "danfeng", "fujen", "xianse", "sanchong", "taipeibridge", "daqiaotou", "zhongshanes", "zxxinsheng", "dongmen", "guting", "yongan"],
    stops: {
      O21: lesStop(1), O20: lesStop(2), O19: lesStop(3, 1, 35), O18: lesStop(3, 2), O17: revStop(1, 3), O16: lesStop(4), O15: lesStop(5, 1, 31), O14: lesStop(5, 2), O13: lesStop(6), O12: lesStop(7),
      O50: { k: "side", a: 1, b: 2, hear: 1 }, O51: { k: "side", a: 1, b: 4 }, O52: { k: "side", a: 3, b: 4, hear: 1 }, O53: { k: "side", a: 5, b: 7 }, O54: { k: "side", a: 5, b: 7, hear: 1 },
      O11: crossStop([1], 7), O10: lesStop(8, 1, 37), O09: lesStop(8, 2), O08: crossStop([2, 3], 8), O07: lesStop(9), O06: lesStop(10), O05: lesStop(11), O04: revStop(9, 11),
      O03: lesStop(12, 1, 42), O02: lesStop(12, 2), O01: { k: "book", a: 1, b: 12 },
    },
    titles: ["十七歲還是二十五歲？", "眼睛、耳朵的饗宴", "雲端科技", "床該擺哪裡？", "有夢最美", "天搖地動", "大學生的事", "他們的選擇", "再談台灣故事", "應徵", "文化、種族的大熔爐", "期待美好的未來"],
    en: ["Seventeen, or twenty-five?", "Shows to watch and hear", "Life with the cloud", "Where to put the bed", "It is good to have a dream", "When an earthquake hits", "Life at university", "The paths they chose", "More stories from Taiwan’s past", "Going for a job interview", "Many cultures, one place", "Hopes for the future"],
  },
  {
    line: "Y",
    stations: ["shisizhang", "xiulang", "jingping", "zhonghe", "qiaohe", "zhongyuan", "banxin", "xinpuminsheng", "touqianzhuang", "xingfu"],
    stops: {
      Y07: crossStop([2], 0), Y08: lesStop(1), Y09: lesStop(2), Y10: lesStop(3), Y11: crossStop([4], 3), Y12: lesStop(4), Y13: lesStop(5), Y14: lesStop(6), Y15: lesStop(7), Y16: crossStop([3], 7),
      Y17: lesStop(8), Y18: lesStop(9), Y19: lesStop(10), Y20: { k: "book", a: 1, b: 10 },
    },
    titles: ["言論自由的界線", "關於基改食品", "整型好不好", "傳統與現代", "代理孕母", "死刑的存廢", "增富人稅", "難民問題", "有核到底可不可？", "同性婚姻合法化"],
    en: ["How far can free speech go?", "About genetically modified food", "For and against cosmetic surgery", "Old ways and new ways", "Carrying a baby for someone else", "Keep or end the death penalty?", "Higher taxes for the rich", "What to do about refugees", "For and against nuclear power", "Making same-sex marriage legal"],
  },
  {
    line: "BR",
    stations: ["nangangsp", "huzhou", "neihu", "gangqian", "jiannan", "songshanair", "zxfuxing", "techbldg", "linguang", "wanfangh"],
    stops: {
      BR24: crossStop([3], 0), BR23: lesStop(1, 1, 36), BR22: lesStop(1, 2), BR21: lesStop(2, 1, 43), BR20: lesStop(2, 2), BR19: lesStop(3, 1, 57), BR18: lesStop(3, 2), BR17: lesStop(4, 1, 43), BR16: lesStop(4, 2),
      BR15: lesStop(5, 1, 35), BR14: lesStop(5, 2), BR13: lesStop(6, 1, 62), BR12: lesStop(6, 2), BR11: crossStop([2], 6), BR10: lesStop(7), BR09: crossStop([1], 7), BR08: lesStop(8, 1, 56), BR07: lesStop(8, 2),
      BR06: lesStop(9, 1, 60), BR05: lesStop(9, 2), BR04: lesStop(10, 1, 46), BR03: lesStop(10, 2), BR02: revStop(7, 10), BR01: { k: "book", a: 1, b: 10 },
    },
    titles: ["職校教育", "科技與生活", "舞蹈藝術", "做人心法", "國際語言", "貓熊角色", "感情世界", "奧運黑洞", "鄉關何處", "智慧與能力"],
    en: ["Schools that teach a trade", "How technology changes daily life", "Dance as an art", "Getting along with others", "Languages the world shares", "What pandas stand for", "Love and relationships", "The hidden cost of the Olympics", "Where do I belong?", "Being wise and being able"],
  },
];

/** a lesson as a station: what the ticket, the route, the practice header and the stamps show */
interface MetroStop {
  /** station id in METRO_STATIONS */
  id: string;
  zh: string;
  en: string;
  /** the station's real code on this line: R15 */
  code: string;
  /** the code split for the tag: R over 15 */
  head: string;
  num: string;
  /** the app's own number: 紅05 (line Hanzi and the lesson number) */
  no: string;
  /** the lesson's title, 歡迎你來臺灣！ */
  title: string;
  /** the station at the end of the line in the direction you ride */
  to: MetroStation;
  /** its line: 0-5 a book's, 6 on a free line */
  li: number;
  /** lesson number, 1-based */
  n: number;
  plan?: StopPlan;
}

/** "B1L05" (a lesson group of an ACICC book) → its station, or null for other decks and lessons past the line */
function metroStop(g: string | undefined): MetroStop | null {
  const m = /^B(\d+)L(\d+)/i.exec(g || "");
  if (!m) {
    return null;
  }
  return metroStopAt(+m[1] - 1, +m[2]);
}

function metroStopAt(li: number, n: number): MetroStop | null {
  const b = METRO_BOOKS[li];
  const id = b ? b.stations[n - 1] : undefined;
  if (!b || !id) {
    return null;
  }
  if (b.stops) {
    // a lesson over two stops is at its first until that one is stamped
    const [one, two] = lineStops(li).filter(p => p.lesson === n);
    return stopAtCode(li, two && stampsGot()["S:" + one.code] ? two.code : one.code);
  }
  const l = METRO_LINES[li];
  const s = METRO_STATIONS[id];
  // the code on this line: "BL15", not the "BR10" of the same station; R must not match "BR"
  const code = s.codes.find(c => new RegExp("^" + l.code + "\\d").test(c)) || s.codes[0];
  return {
    id,
    zh: s.zh,
    en: s.en,
    code,
    head: l.code,
    num: code.slice(l.code.length),
    no: l.short + String(n).padStart(2, "0"),
    title: b.titles[n - 1] || "",
    to: METRO_STATIONS[b.stations[b.stations.length - 1]],
    li,
    n,
  };
}

/** what a stop that isn't a lesson says it is, short (複習 Review 1–3) and which lessons it goes over */
const stopKind = (p: StopPlan) => p.k === "les" ? { zh: "測驗", en: "Test" } : p.k === "rev" || p.k === "x" ? { zh: "複習", en: "Review" } : p.k === "side" ? { zh: "支線", en: "Side trip" } : { zh: "總複習", en: "Book review" };
const stopSpan = (p: StopPlan) => p.k === "les" ? `Lesson ${p.a}${p.half ? ", part " + p.half : ""}` : p.k === "book" ? "The whole book" : p.k === "side" ? p.hear ? "Listening" : "Tones"
  : (p.bk ? (p.bk.length > 1 ? "Books " : "Book ") + p.bk.join(" and ") : "") + (p.bk && p.b ? ", " : "") + (p.b ? "Lessons " + p.a + "–" + p.b : "");

/* ---------- every station of a book's line, each with its official stamp (plan/BOOKS.md §4) ----------
   A line's stops are all its stations by their official code, in the order you ride the book (its first lesson to its
   last). A branch's stations come right after the station they leave from: 北投 R22 → 新北投 R22A, 七張 G03 → 小碧潭
   G03A, 大橋頭 O12 → O50…O54 (蘆洲). Every book fills them all: lessons, halves of a long lesson, reviews, a side trip. */
interface LineStop {
  /** the official code: R22A */
  code: string;
  /** station id in METRO_STATIONS */
  st: string;
  /** the lesson at this stop, 1-based; 0: none */
  lesson: number;
  plan?: StopPlan;
}

/* stations off the main line whose code has no letter: their branch leaves from this station */
const BRANCH_FROM: Record<string, string> = { O50: "O12", O51: "O12", O52: "O12", O53: "O12", O54: "O12" };
const lineStopsMemo: LineStop[][] = [];

function lineStops(li: number): LineStop[] {
  if (lineStopsMemo[li]) {
    return lineStopsMemo[li];
  }
  const l = METRO_LINES[li];
  const b = METRO_BOOKS[li];
  if (!l || !b) {
    return [];
  }
  // "R" must not take "BR10"
  const re = new RegExp("^" + l.code + "(\\d+)([A-Z]?)$");
  const all: { code: string; st: string; n: number; from: string }[] = [];
  Object.entries(METRO_STATIONS).forEach(([st, s]) => s.codes.forEach(code => {
    const m = re.exec(code);
    if (m) {
      all.push({ code, st, n: +m[1], from: m[2] ? l.code + m[1] : BRANCH_FROM[code] || "" });
    }
  }));
  const codeOf = (st: string) => all.find(x => x.st === st && !x.from)?.n ?? 0;
  const down = codeOf(b.stations[0]) > codeOf(b.stations[b.stations.length - 1]);
  const out: LineStop[] = [];
  const stop = (x: { code: string; st: string }) => {
    const plan = b.stops?.[x.code];
    out.push({ code: x.code, st: x.st, lesson: !b.stops ? b.stations.indexOf(x.st) + 1 : plan?.k === "les" ? plan.a : 0, plan });
  };
  all.filter(x => !x.from).sort((x, y) => down ? y.n - x.n : x.n - y.n).forEach(x => {
    stop(x);
    all.filter(y => y.from === x.code).sort((p, q) => p.n - q.n || p.code.localeCompare(q.code)).forEach(stop);
  });
  return (lineStopsMemo[li] = out);
}

/** any stop of a book's line as a MetroStop: its lesson's (metroStopAt) when it has one, else the station alone (n 0) */
function stopAtCode(li: number, code: string): MetroStop | null {
  const p = lineStops(li).find(x => x.code === code);
  if (!p) {
    return null;
  }
  const l = METRO_LINES[li];
  const b = METRO_BOOKS[li];
  const s = METRO_STATIONS[p.st];
  const n = p.lesson;
  const end = b.stops ? lineStops(li)[lineStops(li).length - 1].st : b.stations[b.stations.length - 1];
  return {
    id: p.st, zh: s.zh, en: s.en, code, head: l.code, num: code.slice(l.code.length), to: METRO_STATIONS[end], li, n, plan: p.plan,
    no: n ? l.short + String(n).padStart(2, "0") : "", title: n ? b.titles[n - 1] || "" : p.plan ? stopKind(p.plan).zh : "",
  };
}

/** how big a station's Chinese name may be, as a factor for --sz: it never breaks over two lines (no 忠孝復 / 興), so
    long names shrink a step instead (5 characters: 88%, 6 or more: 76%); the English goes on its own line when it
    doesn't fit beside */
function stopSize(zh: string): string {
  const n = [...zh].length;
  return n <= 4 ? "1" : n === 5 ? ".88" : ".76";
}

/* a station's code tag, as on the map: the line's letters over the number, in a box with the line colour */
/* a long deck runs onto a second line, so the tag takes its own line's colour */
const stopTag = (s: MetroStop, cls = "") => '<span class="tag' + (cls ? " " + cls : "") + (s.head ? "" : " solo") + '" aria-hidden="true" style="--ln:var(--l' + (s.li + 1) + ");--ln-tx:var(--l" + (s.li + 1) + "-tx);--on-ln:var(--on-" + (ALL_LINES[s.li].inkOn ? "lt" : "dk") + ')">' + (s.head ? "<i>" + s.head + "</i>" : "") + "<b>" + s.num + "</b></span>";
/* the Chinese name at a size that keeps it on one line (stopSize), with its English beside or under it */
function stopName(el: Element, s: MetroStop | null, fallback: string) {
  el.textContent = "";
  const zh = document.createElement("b");
  zh.lang = "zh-TW";
  zh.className = "st-zh";
  zh.textContent = s ? s.zh : fallback;
  if (s) {
    zh.style.setProperty("--sz", stopSize(s.zh));
  }
  el.append(zh);
  if (s) {
    const en = document.createElement("span");
    en.className = "st-en";
    en.textContent = s.en;
    el.append(" ", en);
  }
}

/* ---------- the free lines: Taiwan's other metro lines and the high speed rail, one per deck that isn't an ACICC book
   (plan/design/gen/metro/gen_spare.py, gen_cities.py, gen_taiwan.py). Every station open as of December 2026, from the
   operators' station lists. A deck's lessons fill a line from its first station; a longer deck carries on onto the next
   free line. FREE_LINES[i] is line --l(7+i), after the six books. ---------- */

interface FreeLine extends MetroLine {
  /** the city map the line is drawn on */
  city: string;
  /** a code of this line, as a pattern: Kaohsiung's R10 is not Taipei's, so codes are only read within one city */
  re: string;
  /** stations in line order, from the end a deck starts at: [code, zh, en] */
  st: [string, string, string][];
}

const FREE_LINES: FreeLine[] = [
  { code: "A", zh: "機場捷運", en: "Taoyuan Airport MRT", short: "機", fill: "#8246AF", text: "#6E3A98", fillDark: "#A77BD1", textDark: "#B892DC", inkOn: false, city: "airport", re: "^A\\d", st: [
    ["A1", "台北車站", "Taipei Main Station"], ["A2", "三重", "Sanchong"], ["A3", "新北產業園區", "New Taipei Industrial Park"], ["A4", "新莊副都心", "Xinzhuang Fuduxin"],
    ["A5", "泰山", "Taishan"], ["A6", "泰山貴和", "Taishan Guihe"], ["A7", "體育大學", "National Taiwan Sport University"], ["A8", "長庚醫院", "Chang Gung Memorial Hospital"],
    ["A9", "林口", "Linkou"], ["A10", "山鼻", "Shanbi"], ["A11", "坑口", "Kengkou"], ["A12", "機場第一航廈", "Airport Terminal 1"], ["A13", "機場第二航廈", "Airport Terminal 2"],
    ["A14a", "機場旅館", "Airport Hotel"], ["A15", "大園", "Dayuan"], ["A16", "橫山", "Hengshan"], ["A17", "領航", "Linghang"], ["A18", "高鐵桃園站", "Taoyuan HSR Station"],
    ["A19", "桃園體育園區", "Taoyuan Sports Park"], ["A20", "興南", "Xingnan"], ["A21", "環北", "Huanbei"], ["A22", "老街溪", "Laojie River"]] },
  { code: "TG", zh: "台中捷運綠線", en: "Taichung Green Line", short: "中", fill: "#8EC31F", text: "#4F6B0F", fillDark: "#A6D84A", textDark: "#A6D84A", inkOn: true, city: "taichung", re: "^\\d", st: [
    ["103a", "北屯總站", "Beitun Main"], ["103", "舊社", "Jiushe"], ["104", "松竹", "Songzhu"], ["105", "四維國小", "Sihwei Elementary School"], ["106", "文心崇德", "Wenxin Chongde"],
    ["107", "文心中清", "Wenxin Zhongqing"], ["108", "文華高中", "Wenhua Senior High School"], ["109", "文心櫻花", "Wenxin Yinghua"], ["110", "市政府", "Taichung City Hall"],
    ["111", "水安宮", "Shui-an Temple"], ["112", "文心森林公園", "Wenxin Forest Park"], ["113", "南屯", "Nantun"], ["114", "豐樂公園", "Feng-le Park"], ["115", "大慶", "Daqing"],
    ["116", "九張犁", "Jiuzhangli"], ["117", "九德", "Jiude"], ["118", "烏日", "Wuri"], ["119", "高鐵臺中站", "HSR Taichung Station"]] },
  { code: "KR", zh: "高雄捷運紅線", en: "Kaohsiung Red Line", short: "高紅", fill: "#E20B65", text: "#C2094F", fillDark: "#F0468A", textDark: "#F26A9F", inkOn: false, city: "kaohsiung", re: "^RK?\\d", st: [
    ["R3", "小港", "Siaogang"], ["R4", "高雄國際機場", "Kaohsiung International Airport"], ["R4A", "草衙", "Caoya"], ["R5", "前鎮高中", "Cianjhen Senior High School"],
    ["R6", "凱旋", "Kaisyuan"], ["R7", "獅甲", "Shihjia"], ["R8", "三多商圈", "Sanduo Shopping District"], ["R9", "中央公園", "Central Park"], ["R10", "美麗島", "Formosa Boulevard"],
    ["R11", "高雄車站", "Kaohsiung Main Station"], ["R12", "後驛", "Houyi"], ["R13", "凹子底", "Aozihdi"], ["R14", "巨蛋", "Kaohsiung Arena"], ["R15", "生態園區", "Ecological District"],
    ["R16", "左營", "Zuoying"], ["R17", "世運", "World Games"], ["R18", "油廠國小", "Oil Refinery Elementary School"], ["R19", "楠梓科技園區", "Nanzih Technology Industrial Park"],
    ["R20", "後勁", "Houjing"], ["R21", "都會公園", "Metropolitan Park"], ["R22", "青埔", "Cingpu"], ["R22A", "橋頭糖廠", "Ciaotou Sugar Refinery"], ["R23", "橋頭火車站", "Ciaotou Station"],
    ["R24", "岡山高醫", "KMU Gangshan Hospital"], ["RK1", "岡山車站", "Gangshan Station"]] },
  { code: "KO", zh: "高雄捷運橘線", en: "Kaohsiung Orange Line", short: "高橘", fill: "#FABF00", text: "#8A6400", fillDark: "#FABF00", textDark: "#FABF00", inkOn: true, city: "kaohsiung", re: "^OT?\\d", st: [
    ["O1", "哈瑪星", "Hamasen"], ["O2", "鹽埕埔", "Yanchengpu"], ["O4", "前金", "Cianjin"], ["O5", "美麗島", "Formosa Boulevard"], ["O6", "信義國小", "Sinyi Elementary School"],
    ["O7", "文化中心", "Cultural Center"], ["O8", "五塊厝", "Wukuaicuo"], ["O9", "苓雅運動園區", "Lingya Sports Park"], ["O10", "衛武營", "Weiwuying"], ["O11", "鳳山西站", "Fongshan West"],
    ["O12", "鳳山", "Fongshan"], ["O13", "大東", "Dadong"], ["O14", "鳳山國中", "Fongshan Junior High School"], ["OT1", "大寮", "Daliao"]] },
  { code: "HSR", zh: "台灣高鐵", en: "Taiwan High Speed Rail", short: "高鐵", fill: "#E46C15", text: "#B4500A", fillDark: "#F08A3C", textDark: "#F49A55", inkOn: true, city: "hsr", re: "^[A-Z]{3}$", st: [
    ["NAG", "南港", "Nangang"], ["TPE", "台北", "Taipei"], ["BAQ", "板橋", "Banqiao"], ["TAY", "桃園", "Taoyuan"], ["HSC", "新竹", "Hsinchu"], ["MIL", "苗栗", "Miaoli"],
    ["TAC", "台中", "Taichung"], ["CHH", "彰化", "Changhua"], ["YUL", "雲林", "Yunlin"], ["CHY", "嘉義", "Chiayi"], ["TAN", "台南", "Tainan"], ["ZUY", "左營", "Zuoying"]] },
];
/** every line, books first: ALL_LINES[i] is --l(i+1) */
const ALL_LINES: MetroLine[] = [...METRO_LINES, ...FREE_LINES];
/** changes to other systems, shown as a small square beside the station: "A:A1" is the Airport MRT's A1 */
const METRO_XFER: Record<string, string> = { "A:A1": "北捷", "A:A18": "高鐵", "TG:119": "高鐵", "KR:R16": "高鐵", "HSR:TPE": "北捷", "HSR:TAY": "機", "HSR:TAC": "中", "HSR:ZUY": "高紅" };

/** a map's network: Taipei, or one free line's city */
interface MetroNet {
  id: string;
  zh: string;
  en: string;
  /** its lines, as indexes into ALL_LINES */
  lis: number[];
  st: Record<string, MetroStation>;
  /** each line's paths, by line index */
  routes: Record<number, MetroPoint[][]>;
  /** the paths drawn, where they differ from routes (Taipei: a split station's other tag) */
  draw?: Record<number, MetroPoint[][]>;
  /** a traced layout with every name placed (Taipei); without one, names are placed as the map is drawn */
  layout?: MetroMap;
}

/* Taipei's map is the traced layout (src/metro-map.ts): its stations sit where the layout puts them, and its routes are
   the layout's, with each station of a split change (板橋) in line order, so a line's stations read as in METRO_ROUTES.
   draw keeps the layout's own routes, which reach a split station's other tag */
const TAIPEI_NET: MetroNet = {
  id: "taipei",
  zh: "台北捷運",
  en: "Taipei Metro",
  lis: METRO_LINES.map((_, i) => i),
  st: Object.fromEntries(Object.entries(METRO_STATIONS).map(([id, v]) => [id, { ...v, x: TAIPEI_MAP.S[id][0], y: TAIPEI_MAP.S[id][1] }])),
  routes: Object.fromEntries(METRO_LINES.map((l, i) => [i, TAIPEI_MAP.R[l.code].map(r => r.map(p => {
    if (typeof p === "string") {
      return p;
    }
    // a bend on a split station's tag (BL07 or Y16) is that station
    const at = Object.keys(TAIPEI_MAP.SPLIT).find(id => [TAIPEI_MAP.S[id], ...Object.values(TAIPEI_MAP.SPLIT[id])].some(q => q[0] === p[0] && q[1] === p[1]));
    return at ?? p;
  }))])),
  draw: Object.fromEntries(METRO_LINES.map((l, i) => [i, TAIPEI_MAP.R[l.code]])),
  layout: TAIPEI_MAP,
};

/* the city maps: our own octilinear sketch, one step of 40 map units per station; station order and rough shape follow
   the real lines (gen_cities.py) */
const MM_STEP: Record<string, [number, number]> = { W: [-40, 0], E: [40, 0], S: [0, 40], N: [0, -40], SW: [-30, 30], SE: [30, 30], NW: [-30, -30], NE: [30, -30] };
function mmWalk(x: number, y: number, moves: [string, number][], k: number): [number, number][] {
  const pts: [number, number][] = [[x, y]];
  for (const [d, n] of moves) {
    for (let i = 0; i < n; i++) {
      const [px, py] = pts[pts.length - 1];
      pts.push([px + MM_STEP[d][0] * k, py + MM_STEP[d][1] * k]);
    }
  }
  return pts;
}
/** a free line's station id: "A_A1" */
const freeId = (li: number, code: string) => FREE_LINES[li - METRO_LINES.length].code + "_" + code;
const FREE_CITY: { id: string; zh: string; en: string; walk: [number, [number, number], [string, number][], number, boolean][] }[] = [
  { id: "airport", zh: "桃園機場捷運", en: "Taoyuan Airport MRT", walk: [[6, [760, 40], [["W", 3], ["SW", 4], ["W", 1], ["NW", 2], ["W", 2], ["SW", 2], ["S", 3], ["SE", 2], ["E", 2]], 1, false]] },
  { id: "taichung", zh: "台中捷運", en: "Taichung MRT", walk: [[7, [520, 40], [["W", 3], ["SW", 4], ["S", 6], ["SW", 3], ["S", 1]], 1, false]] },
  { id: "kaohsiung", zh: "高雄捷運", en: "Kaohsiung MRT", walk: [[8, [300, 0], [["S", 10], ["SE", 5], ["S", 9]], .85, true]] },
  { id: "hsr", zh: "台灣高鐵", en: "Taiwan High Speed Rail", walk: [[10, [560, 40], [["W", 2], ["SW", 3], ["S", 6]], 1.5, false]] },
];
const METRO_NETS: Record<string, MetroNet> = { taipei: TAIPEI_NET };
for (const c of FREE_CITY) {
  const net: MetroNet = { id: c.id, zh: c.zh, en: c.en, lis: [], st: {}, routes: {} };
  for (const [li, [x, y], moves, k, rev] of c.walk) {
    const L = FREE_LINES[li - METRO_LINES.length];
    const sts = rev ? L.st.slice().reverse() : L.st;
    const pts = mmWalk(x, y, moves, k);
    const path: string[] = [];
    sts.forEach(([code, zh, en], i) => {
      const id = freeId(li, code);
      net.st[id] = { zh, en, codes: [code], x: pts[i][0], y: pts[i][1], side: "e" };
      path.push(id);
    });
    net.lis.push(li);
    net.routes[li] = [rev ? path.slice().reverse() : path];
  }
  METRO_NETS[c.id] = net;
}
/* Kaohsiung's Orange crosses Red at 美麗島 (R10 and O5): three stations west of it, ten east */
{
  const net = METRO_NETS.kaohsiung;
  const li = 9;
  const mid = net.st[freeId(8, "R10")];
  mid.codes.push("O5");
  const k = .85;
  const pts: [number, number][] = [[mid.x - 120 * k, mid.y], [mid.x - 80 * k, mid.y], [mid.x - 40 * k, mid.y], [mid.x, mid.y], ...mmWalk(mid.x, mid.y, [["E", 7], ["SE", 3]], k).slice(1)];
  const path: string[] = [];
  FREE_LINES[li - METRO_LINES.length].st.forEach(([code, zh, en], i) => {
    if (code === "O5") {
      path.push(freeId(8, "R10"));
      return;
    }
    const id = freeId(li, code);
    net.st[id] = { zh, en, codes: [code], x: pts[i][0], y: pts[i][1], side: "e" };
    path.push(id);
  });
  net.lis.push(li);
  net.routes[li] = [path];
}
/** the map a line is drawn on */
const netOf = (li: number) => li < METRO_LINES.length ? TAIPEI_NET : METRO_NETS[FREE_LINES[li - METRO_LINES.length].city];
/** a line's stations in line order (its main path), as ids in its network */
const lineStations = (li: number) => (netOf(li).routes[li][0] || []).filter((p): p is string => typeof p === "string");
/** a station's code on a line: Taipei's 台北車站 is R10 on the red line and BL12 on the blue */
function codeOn(net: MetroNet, sid: string, li: number) {
  const s = net.st[sid];
  const l = ALL_LINES[li] as MetroLine & { re?: string };
  const re = new RegExp(l.re || "^" + l.code + "\\d");
  return s.codes.find(c => re.test(c)) || s.codes[0];
}
/** a code split for the tag: R over 15, A over 14a, RK over 1; Taichung's 103 and the high speed rail's TPE have no letters over them */
function codeParts(code: string): [string, string] {
  if (/^[A-Z]+$/.test(code)) {
    return ["", code];
  }
  const m = /^([A-Z]*)(.*)$/.exec(code)!;
  return [m[1], m[2]];
}

/* ---------- Taiwan, for the 全台 view: our own simplified island outline (lon, lat), not traced from any map ---------- */
const TW_ISLAND: [number, number][] = [[121.52, 25.30], [121.75, 25.15], [121.93, 25.03], [121.85, 24.75], [121.80, 24.45], [121.62, 24.05], [121.50, 23.60], [121.35, 23.15],
  [121.15, 22.75], [120.95, 22.45], [120.88, 22.10], [120.83, 21.90], [120.70, 21.95], [120.62, 22.30], [120.45, 22.48], [120.28, 22.62],
  [120.16, 22.98], [120.10, 23.35], [120.20, 23.75], [120.40, 24.15], [120.62, 24.45], [120.88, 24.78], [121.05, 25.05], [121.30, 25.15], [121.45, 25.22]];
const TW_TAIPEI: [number, number] = [121.517, 25.048];
const TW_CITIES: [string, string, number, number, string][] = [["新竹", "Hsinchu", 120.97, 24.80, "e"], ["花蓮", "Hualien", 121.60, 23.98, "e"], ["台東", "Taitung", 121.15, 22.76, "e"], ["台南", "Tainan", 120.20, 22.99, "w"]];
/** each free line's rough course on the island, by line index */
const TW_TRACE: Record<number, [number, number][]> = {
  6: [[121.517, 25.048], [121.49, 25.06], [121.36, 25.07], [121.23, 25.08], [121.21, 25.01], [121.21, 24.96]],
  7: [[120.72, 24.17], [120.68, 24.15], [120.62, 24.11]],
  8: [[120.29, 22.80], [120.31, 22.69], [120.30, 22.64], [120.34, 22.57]],
  9: [[120.27, 22.625], [120.39, 22.625]],
  10: [[121.61, 25.05], [121.517, 25.048], [121.46, 25.01], [121.21, 25.01], [121.04, 24.81], [120.82, 24.61], [120.62, 24.11], [120.57, 23.87], [120.42, 23.74], [120.32, 23.46], [120.29, 22.92], [120.31, 22.69]],
};

/** a free line's station as a lesson: n is the lesson number in its deck; there is no lesson title */
function freeStop(li: number, sid: string, n: number): MetroStop | null {
  const net = netOf(li);
  const s = net.st[sid];
  if (!s) {
    return null;
  }
  const l = ALL_LINES[li];
  const code = codeOn(net, sid, li);
  const [head, num] = codeParts(code);
  const sts = lineStations(li);
  return { id: sid, zh: s.zh, en: s.en, code, head, num, no: l.short + String(n).padStart(2, "0"), title: "", to: net.st[sts[sts.length - 1]], li, n };
}
