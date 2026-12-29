/* 招月嫂: candidates come to the home for an interview. 小團 and 小鼠
   read each résumé, ask questions (each candidate answers in her own
   way), then hire the one they like. The hired 月嫂 comes to the home
   and looks after 小鼠 and the baby — cooking 月子餐， holding and
   soothing the baby, changing nappies, bathing — for a daily wage
   from the wallet. She can be let go and another hired instead. */
export interface YuesaoCandidate {
  id: string;
  name: string;
  age: number;
  /** Years of 月嫂 experience. */
  years: number;
  /** Babies looked after so far. */
  babies: number;
  personality: string;
  /** Daily wage in dollars. */
  wage: number;
  skills: string[];
  resume: string;
  /** Seed for her 3D look; same seed, same person. */
  seed: number;
  /** Her answers, one per interview question. */
  answers: string[];
  /** What she says while working at home; rotates, never twice running. */
  workLines: string[];
}

export const YUESAO_QUESTIONS = [
  "半夜寶寶哭，你會怎麼處理？",
  "月子餐你會做什麼？小鼠要補身體又怕胖。",
  "寶寶洗澡和換尿布，你有什麼講究？",
  "小鼠情緒低落想哭，你會怎麼陪她？",
] as const;

export const YUESAO_CANDIDATES: YuesaoCandidate[] = [
  {
    id: "wang-ayi", name: "王阿姨", age: 52, years: 12, babies: 68,
    personality: "穩重老練，像媽媽一樣安心", wage: 180,
    skills: ["月子餐", "催乳按摩", "新生兒護理", "黃疸觀察"],
    resume: "做月嫂十二年，帶過六十八個寶寶，有育嬰師證和健康證。最拿手酒釀蛋和鯽魚湯，產婦吃得香奶水也足。",
    seed: 501,
    answers: [
      "先看尿布，再摸摸是不是餓了，抱起來拍拍哄。我夜裡睡得淺，寶寶一哼哼我就醒，你們放心睡整覺。",
      "前一周清淡排惡露，第二周補氣血，第三周催乳。少油少鹽一樣香，小鼠吃飽了也不長胖。",
      "水溫三十七度，先洗臉再洗身子，臍帶沒掉之前不泡水。尿布勤換，屁屁晾一晾再包，不紅屁股。",
      "產後想哭太正常了，我陪她說說話，給她燉碗紅棗湯。媽媽心情好，寶寶才好帶。",
    ],
    workLines: ["湯燉好了，小鼠趁熱喝，補氣血的。", "小小团剛換好尿布，屁屁乾乾爽爽。", "我抱著哄一會兒，你們兩個去休息。", "今天給小鼠做酒釀蛋，香得很。"],
  },
  {
    id: "li-jie", name: "李姐", age: 45, years: 8, babies: 41,
    personality: "細心溫柔，說話輕聲細語", wage: 150,
    skills: ["月子餐", "寶寶撫觸", "餵奶指導", "產後修復操"],
    resume: "八年月嫂經驗，學過產後修復和寶寶撫觸。性格溫柔，寶寶到她手裡很快就不哭了。",
    seed: 502,
    answers: [
      "我先輕輕拍拍寶寶的背，哼哼小曲兒。還哭就檢查尿布和餵奶，基本不用驚動你們。",
      "我會按週配餐，雜糧飯、清蒸魚、時蔬湯。補身體又不膩，小鼠恢復得快身材也回得快。",
      "洗澡前把東西都備好，不讓寶寶著涼。換尿布動作輕，擦乾淨晾一晾，寶寶舒服就不鬧。",
      "我陪她聊天散步，教她做修復操。有人陪著說說話，心情慢慢就好了。",
    ],
    workLines: ["寶寶撫觸做完了，睡得香香的。", "小鼠，今天跟我做一組修復操吧。", "奶餵好了，拍出嗝了，真乖。", "月子餐好了，清淡又營養。"],
  },
  {
    id: "zhang-ayi", name: "張阿姨", age: 58, years: 18, babies: 96,
    personality: "經驗最豐富，有點嚴格但靠譜", wage: 220,
    skills: ["月子餐", "雙胞胎護理", "早產兒護理", "通乳"],
    resume: "十八年經驗，帶過九十六個寶寶，雙胞胎和早產兒都帶過。規矩多，但母嬰平安最重要。",
    seed: 503,
    answers: [
      "夜裡我值班，你們睡你們的。寶寶哭先排查原因，不盲目餵奶，養成好習慣以後才好帶。",
      "月子餐我有完整食譜，一天六頓。該補的補，該忌口的忌口，小鼠聽我的，恢復得又快又好。",
      "洗澡水溫、時間都有講究，臍部護理不能馬虎。尿布換完洗手，這是規矩。",
      "產婦情緒我見得多了。讓她多睡覺、吃好喝好，家人多陪陪，慢慢就過去了。",
    ],
    workLines: ["按食譜來，今天第三周，催乳湯安排上。", "寶寶體重長了，很好，繼續這樣餵。", "小鼠多躺躺，月子裡少抱小小团，腰要緊。", "尿布換好了，臍部也護理過了。"],
  },
  {
    id: "chen-jie", name: "陳姐", age: 39, years: 5, babies: 23,
    personality: "年輕有活力，愛笑愛聊天", wage: 120,
    skills: ["月子餐", "寶寶早教", "黑白卡訓練", "產後瑜伽"],
    resume: "五年經驗，年輕有活力，會寶寶早教和黑白卡訓練，還能陪小鼠做產後瑜伽。",
    seed: 504,
    answers: [
      "我反應快，寶寶一哭我就抱起來哄，唱唱歌搖一搖。你們安心睡，我年輕熬得住。",
      "我做的月子餐花樣多，低脂高蛋白，小鼠吃得開心，奶水也夠，體重慢慢就下來了。",
      "洗澡像玩水一樣，寶寶可喜歡了。換尿布我動作快，順便做做排氣操，寶寶不脹氣。",
      "我最會逗人開心了，陪小鼠聊天追劇做瑜伽，心情好什麼都好。",
    ],
    workLines: ["寶寶看黑白卡啦，眼睛追著走呢。", "小鼠，瑜伽墊鋪好了，慢慢來。", "今天月子餐換花樣，低脂又好吃。", "寶寶笑了笑了，快看快看。"],
  },
  {
    id: "liu-ayi", name: "劉阿姨", age: 49, years: 10, babies: 55,
    personality: "勤快能幹，眼裡有活", wage: 165,
    skills: ["月子餐", "家務整理", "寶寶衣物清洗", "催乳湯水"],
    resume: "十年經驗，勤快能幹，除了照顧母嬰，家裡也收拾得井井有條，寶寶衣物手洗晾曬。",
    seed: 505,
    answers: [
      "夜裡寶寶歸我，你們睡整覺。餵奶換尿布我都包了，早上寶寶乾乾淨淨抱給你們看。",
      "湯水我最拿手，豬腳薑、木瓜鯽魚湯輪著來。小鼠吃得好，家裡也香噴噴的。",
      "寶寶衣服我手洗，太陽曬過才穿。洗澡換尿布都是熟練活，你們放心。",
      "我陪她說說家常，給她按摩肩膀。月子裡有人搭把手，心情自然好。",
    ],
    workLines: ["寶寶衣服洗好曬好了，太陽的味道。", "豬腳薑燉上了，晚上小鼠多吃點。", "家裡收拾乾淨了，你們好好休息。", "寶寶洗完澡香香的，換好新衣服啦。"],
  },
  {
    id: "zhou-jie", name: "周姐", age: 43, years: 7, babies: 34,
    personality: "安靜專業，記錄詳細", wage: 140,
    skills: ["月子餐", "餵養記錄", "睡眠訓練", "體溫監測"],
    resume: "七年經驗，做事專業有條理，每天記錄餵奶量、睡眠和體溫，幫寶寶養成規律作息。",
    seed: 506,
    answers: [
      "我會記錄每次夜醒的時間和原因，慢慢調整作息，寶寶很快就能睡長覺，你們也輕鬆。",
      "月子餐按營養配比來，蛋白質、鐵、鈣都算好。吃得科學，恢復快奶水足。",
      "洗澡前測水溫，換尿布記錄次數。數據清楚，寶寶健不健康一眼就知道。",
      "我會留意小鼠的情緒，陪她說話，建議她多休息多曬太陽，必要時提醒家人多關心。",
    ],
    workLines: ["今天餵奶八次，量都夠，記錄好了。", "寶寶睡了三小時，作息越來越規律。", "體溫正常，臍部乾燥，很好。", "月子餐營養配好了，小鼠慢慢吃。"],
  },
];

export const yuesaoById = (id: string | null | undefined): YuesaoCandidate | null =>
  YUESAO_CANDIDATES.find((c) => c.id === id) ?? null;

/** What the couple say while interviewing; rotates by candidate. */
export const interviewIntro = (c: YuesaoCandidate): string =>
  `${c.name}來家裡面試啦：${c.age} 歲，${c.years} 年經驗，帶過 ${c.babies} 個寶寶，${c.personality}，工資 $${c.wage}/天。小團小鼠坐在客廳，看看簡歷、問問問題，再決定錄用誰。`;
