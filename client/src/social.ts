import { useSyncExternalStore } from "react";
import { api } from "./api";

/* ------------------------------------------------------------------ */
/* The people of the little world: family and friends on WeChat, and   */
/* everyone the couple meets outside. 小團 and 小鼠 each have their own */
/* phone and their own WeChat account: separate friends, separate     */
/* private chats, separate unread. A message one sends the other      */
/* arrives on the other's phone with a notification — it is not one   */
/* shared WeChat. Kept on this device (localStorage).                 */
/* ------------------------------------------------------------------ */

export type PhoneOwner = "tuan" | "shu";
export const OWNER_NAME: Record<PhoneOwner, string> = { tuan: "小團", shu: "小鼠" };
export const partnerOf = (owner: PhoneOwner): PhoneOwner => (owner === "tuan" ? "shu" : "tuan");
/** The partner as a contact in this owner's address book. */
export const partnerContactId = (owner: PhoneOwner): string => `partner-${partnerOf(owner)}`;

export interface Contact {
  id: string;
  name: string;
  /** Where they are met / who they are: "健身房 · 瑜伽老師". */
  role: string;
  wxid: string;
  color: string;
  sign: string;
  group?: boolean;
  /** Said when tapped outside, or first opened in WeChat. */
  greeting: string;
  /** Quick questions (face to face and in chat) with their answers. */
  topics: readonly (readonly [string, string])[];
  /** Replies to anything else, in rotation. */
  replies: readonly string[];
  /** Already a friend before anyone adds anybody. */
  friend?: boolean;
}

const c = (x: Contact): Contact => x;

/** Family, friends and groups: the WeChat the couple already has. */
export const BASE_CONTACTS: readonly Contact[] = [
  c({ id: "mama", name: "媽媽", role: "家人", wxid: "mama_ade", color: "#c96f7b", sign: "平安健康就是福", friend: true,
    greeting: "在嗎？天冷了記得多穿點，別光顧著玩手機。",
    topics: [["媽，我們搬家快收尾了", "那就好，累了就歇歇，別硬撐。週末回家吃飯，媽燉湯。"], ["libie 最近可乖了", "哎喲那小東西，拍張照片給媽看看。"]],
    replies: ["嗯嗯，媽看到了。", "記得按時吃飯，別餓著。", "有空就回家，媽給你們做好吃的。", "好，媽放心了。"] }),
  c({ id: "baba", name: "爸爸", role: "家人", wxid: "baba_ade", color: "#5b7fa6", sign: "少說話，多做事", friend: true,
    greeting: "嗯。家裡一切都好，你們照顧好自己。",
    topics: [["爸，車該保養了", "知道了，週末就去。你們那邊缺什麼就說。"], ["搬家要幫忙嗎？", "不用，你們自己慢慢來，別累著。"]],
    replies: ["嗯。", "知道了。", "好。", "注意安全。"] }),
  c({ id: "may", name: "阿May", role: "好友 · 大學同學", wxid: "may_may_au", color: "#e08a4c", sign: "阿德萊德吃喝玩樂小能手", friend: true,
    greeting: "！！！你們小家弄得怎麼樣了，快發照片我看看",
    topics: [["週末去海邊嗎？", "去去去！我帶防曬和野餐墊，你們帶 libie！"], ["最近有什麼好吃的？", "唐人街新開了一家火鍋，辣得過癮，約起來！"]],
    replies: ["哈哈哈哈真的假的", "快展開說說", "我跟你說，我昨天也遇到一樣的事", "約約約，週末見！"] }),
  c({ id: "group-home", name: "小家三人組", role: "群聊 · 小團、小鼠、libie", wxid: "group_home3", color: "#61805a", sign: "", group: true, friend: true,
    greeting: "小鼠：今晚吃什麼？小團：火鍋！libie：喵。",
    topics: [["今晚吃什麼？", "小團：火鍋！小鼠：再加一份蝦滑。libie：喵嗚（也要）。"], ["誰去洗碗？", "小團：我洗。小鼠：那我擦桌子。libie：我負責可愛。"]],
    replies: ["小團：收到！", "小鼠：好呀好呀", "libie：喵～", "小團：哈哈哈哈"] }),
  c({ id: "group-move", name: "搬家出清群", role: "群聊 · 二手買賣", wxid: "group_move", color: "#8a6f52", sign: "", group: true, friend: true,
    greeting: "小芬：椅子還在嗎？我想要，先預留一下。",
    topics: [["椅子還在嗎？", "小芬：Sihoo 椅子還在嗎？我週末過去看。"], ["什麼時候自取方便？", "小芬：我開車過去，週末方便嗎？"]],
    replies: ["阿強：好的，我週末過去。", "小芬：收到，謝謝！", "阿強：還有別的要出的嗎？"] }),
  c({ id: "coach", name: "健身房教練", role: "健身房 · 教練阿Leo", wxid: "leo_fitness", color: "#41603b", sign: "自律給我自由", friend: true,
    greeting: "今天練了嗎？記得拉伸，蛋白質吃夠。",
    topics: [["今天練什麼？", "先跑步機熱身 10 分鐘，再啞鈴，最後瑜伽拉伸。"], ["腿好酸怎麼辦？", "正常，今晚泡腳，明天輕量活動就好。"]],
    replies: ["很好，保持！", "記得補水。", "明天同一時間，別遲到。"] }),
  c({ id: "wuye", name: "物業管家", role: "小區物業", wxid: "wuye_service", color: "#766b5c", sign: "有事找管家", friend: true,
    greeting: "您好，這裡是物業管家，有什麼可以幫您？",
    topics: [["水管有點漏水", "好的，我安排師傅明天上午上門，請保持電話暢通。"], ["快遞櫃滿了", "已通知快遞員清理，給您添麻煩了。"]],
    replies: ["好的，已登記。", "收到，我們盡快處理。", "感謝您的反饋。"] }),
  c({ id: "kuaidi", name: "快遞小哥", role: "快遞 · 小哥阿順", wxid: "shun_express", color: "#b34f38", sign: "風雨無阻", friend: true,
    greeting: "您好，您的快遞到了，放門口還是快遞櫃？",
    topics: [["放門口就好", "好嘞，已經放好了，記得及時拿。"], ["今天有我的包裹嗎？", "有一個小件，下午送到。"]],
    replies: ["好嘞！", "馬上到。", "已送達，記得查收。"] }),
  c({ id: "vet", name: "libie 的獸醫", role: "寵物醫院 · 陳醫生", wxid: "dr_chen_vet", color: "#7d9b76", sign: "毛孩子健康第一", friend: true,
    greeting: "libie 最近食慾和精神怎麼樣？",
    topics: [["libie 最近老睡覺", "天氣涼了貓會睡多一點，食慾正常就不用擔心。"], ["該打疫苗了嗎？", "下個月到期，我提前一週提醒你們。"]],
    replies: ["好的，觀察兩天再看看。", "沒事的，放心。", "有異常隨時發照片給我。"] }),
  c({ id: "wang", name: "鄰居王阿姨", role: "鄰居", wxid: "wang_ayi", color: "#a9743f", sign: "遠親不如近鄰", friend: true,
    greeting: "小鼠啊，阿姨做了餃子，給你們留了一盤，過來拿呀。",
    topics: [["謝謝阿姨！", "客氣什麼，你們搬家辛苦，多吃點。"], ["阿姨最近身體好嗎？", "好著呢，天天去公園跳舞，你們也來呀。"]],
    replies: ["哎，好孩子。", "有空來阿姨家坐坐。", "天冷加衣裳啊。"] }),
  /* not friends yet: they ask, or can be found */
  c({ id: "req-chen", name: "鄰居小陳", role: "鄰居 · 同一棟樓", wxid: "chen_neighbour", color: "#5b8a72", sign: "住你們樓下",
    greeting: "你好，我是樓下的小陳，以後多多關照！",
    topics: [["你好呀", "以後收快遞、借東西都可以找我！"]],
    replies: ["好的好的！", "有空一起打羽毛球呀。"] }),
  c({ id: "req-xin", name: "同學阿欣", role: "大學同學", wxid: "xin_classmate", color: "#c9859b", sign: "畢業快樂",
    greeting: "畢業了還沒好好聚聚，加個微信保持聯繫呀！",
    topics: [["最近在忙什麼？", "剛找到工作，還在適應。你們呢？"]],
    replies: ["哈哈是啊", "下次聚會叫我！"] }),
  c({ id: "find-zihan", name: "子涵", role: "大學同學", wxid: "zihan_au", color: "#8fb2cc", sign: "在阿德萊德讀書",
    greeting: "好久不見！你也在阿德萊德呀？",
    topics: [["好久不見", "是呀，什麼時候一起喝咖啡？"]],
    replies: ["好呀好呀", "週末有空嗎？"] }),
];

/* The people outside, in the order each place casts them (places.ts
   CAST, the clinic's roles, the pool's swimmers and lifeguard). */
const npc = (
  place: string, placeName: string, i: number, name: string, role: string, color: string, sign: string,
  greeting: string, topics: Contact["topics"], replies: Contact["replies"],
): Contact => ({
  id: `npc-${place}-${i}`, name, role: `${placeName} · ${role}`, wxid: `${place}_${i + 1}_ade`, color, sign, greeting, topics, replies,
});

export const NPC_CONTACTS: readonly Contact[] = [
  /* IT office */
  npc("it", "公司", 0, "同事阿哲", "後端工程師", "#5b7fa6", "代碼能跑就別動", "等一下，我把這段代碼跑完……好了，找我什麼事？",
    [["在忙什麼？", "修一個藏了三天的 bug，剛找到，頭髮都快掉光了。"], ["中午一起吃飯嗎？", "好啊，樓下那家拉麵，我請客。"]],
    ["嗯，我看看。", "這個需求……有點意思。", "先提交了再說。"]),
  npc("it", "公司", 1, "同事小琳", "產品經理", "#c9859b", "需求又改了", "你來得正好，這個需求我正想跟你對一下。",
    [["需求又改了？", "甲方爸爸說的，我也很無奈。排期我幫你往後挪了兩天。"], ["週末加班嗎？", "不加！誰加誰是小狗。"]],
    ["我記下來了。", "這個排下個版本。", "開會聊，開會聊。"]),
  npc("it", "公司", 2, "同事大偉", "前端工程師", "#61805a", "像素眼", "這個間距差了 2px，我看著難受，正在改。",
    [["在調什麼？", "新版首頁，設計師說要「呼吸感」，我給它吸氧呢。"], ["喝咖啡嗎？", "必須的，美式，不加糖，謝謝。"]],
    ["馬上好。", "這個效果我能做。", "哈哈，被你發現了。"]),
  npc("it", "公司", 3, "同事美琪", "設計師", "#e08a4c", "配色即正義", "哎，你看這個配色，是不是比上一版溫暖多了？",
    [["新設計好看！", "是吧！我熬了兩個晚上，就為了這個暖橙色。"], ["libie 的貼紙能做嗎？", "能！發我照片，我給你做一套表情包。"]],
    ["我再改一版。", "這個字體我喜歡。", "靈感來了，先別打擾我。"]),
  npc("it", "公司", 4, "同事阿Ken", "測試工程師", "#766b5c", "專找 bug", "我剛把你們的新功能測崩了三次，要聽聽嗎？",
    [["又測出 bug 了？", "三個，一個比一個隱蔽。放心，我都寫進報告了。"], ["下班打球嗎？", "打！上次輸給你，這次要贏回來。"]],
    ["這個我復現了。", "邊界情況也要測。", "穩了。"]),
  npc("it", "公司", 5, "同事子豪", "運營", "#b34f38", "乾飯人", "午休時間到！今天食堂有紅燒肉，衝啊。",
    [["食堂今天吃什麼？", "紅燒肉加雞腿，去晚了就沒了，快走快走。"], ["下午茶拼單嗎？", "拼！我點奶茶，你點蛋糕，完美。"]],
    ["吃飽了才有力氣幹活。", "這家外賣不錯。", "哈哈，乾飯最重要。"]),
  /* supermarket */
  npc("market", "超市", 0, "收銀員小芬", "收銀員", "#c96f7b", "微笑服務", "您好，一共這些嗎？有會員卡嗎？",
    [["今天人多嗎？", "週末人多，現在還好，您來得正是時候。"], ["雞蛋在哪邊？", "往裡走第二排，冷藏櫃旁邊就是。"]],
    ["好的，稍等。", "掃碼還是刷卡？", "謝謝惠顧，慢走。"]),
  npc("market", "超市", 1, "收銀員阿強", "收銀員", "#5b8a72", "手速王者", "來來來，這邊不用排隊，我手速快！",
    [["你手速真快", "練出來的，一天掃幾千件商品呢。"], ["有什麼特價？", "今天草莓特價，又大又甜，在水果區。"]],
    ["好嘞！", "袋子要嗎？", "下一位！"]),
  npc("market", "超市", 2, "顧客小雨", "來買菜的鄰居", "#8fb2cc", "今晚做咖哩", "不好意思，我看手機入神了，擋到你了嗎？",
    [["在找什麼？", "找咖哩塊，今晚想做咖哩飯，你知道在哪嗎？"], ["你也住附近？", "是呀，就在旁邊小區，經常來這家超市。"]],
    ["謝謝你呀。", "這家超市東西挺全的。", "下次見！"]),
  npc("market", "超市", 3, "顧客陳伯", "老顧客", "#a9743f", "每天散步買菜", "年輕人，買菜要挑新鮮的，我教你看。",
    [["陳伯教教我", "葉子挺的、根不黃的，就是新鮮。魚要看眼睛，亮的就是好的。"], ["您天天來？", "天天來，散步順便買菜，身體好。"]],
    ["慢慢挑，不著急。", "這家的菜新鮮。", "好，好。"]),
  /* gym */
  npc("gym", "健身房", 0, "阿傑", "跑步愛好者", "#41603b", "每天五公里", "呼……呼……還有最後一公里，你也來跑嗎？",
    [["跑多久了？", "四十分鐘了，配速不錯，今天狀態好。"], ["一起跑嗎？", "好啊，旁邊那台空著，跟上我的節奏。"]],
    ["堅持就是勝利。", "記得拉伸。", "呼，爽！"]),
  npc("gym", "健身房", 1, "小彤", "跑步愛好者", "#c9859b", "跑向夏天", "你好呀，我剛跑完，整個人都通透了。",
    [["跑步有什麼技巧？", "呼吸要穩，步子別太大，鞋子要合腳。"], ["你常來嗎？", "一週三次，雷打不動。"]],
    ["加油加油！", "運動完記得補水。", "下次一起跑呀。"]),
  npc("gym", "健身房", 2, "阿凱", "動感單車", "#5b7fa6", "燃脂中", "跟上節奏！這首歌踩起來特別帶勁。",
    [["累不累？", "累並快樂著，汗出透了才舒服。"], ["新手能跟上嗎？", "能，阻力調小一點，慢慢來。"]],
    ["衝衝衝！", "節奏對了。", "再堅持一首歌。"]),
  npc("gym", "健身房", 3, "靜宜", "動感單車", "#7d9b76", "享受暴汗", "你好，我喜歡邊騎邊聽音樂，放空一下。",
    [["你騎多久了？", "半小時了，再騎十五分鐘就收尾。"], ["效果怎麼樣？", "腿細了一圈，褲子都鬆了。"]],
    ["一起加油。", "音樂選得好就不累。", "下次見。"]),
  npc("gym", "健身房", 4, "大壯", "力量訓練", "#b34f38", "深蹲使我快樂", "來，幫我看一下動作標不標準。",
    [["舉多重了？", "今天衝一下大重量，你在旁邊幫我護著點。"], ["怎麼練肌肉？", "吃夠蛋白質，睡夠覺，別天天練同一塊。"]],
    ["穩住，核心收緊。", "再來一組！", "練完吃牛肉去。"]),
  npc("gym", "健身房", 5, "小敏", "瑜伽學員", "#e0a458", "呼吸，伸展", "噓……跟著呼吸，慢慢伸展，不要勉強自己。",
    [["瑜伽難嗎？", "不難，柔韌性是練出來的，我剛開始也下不去。"], ["你練多久了？", "一年了，腰不酸了，睡眠也好了。"]],
    ["放鬆肩膀。", "呼吸，呼吸。", "做得很好。"]),
  npc("gym", "健身房", 6, "阿玲", "瑜伽學員", "#8fb2cc", "身心平衡", "你好呀，一起上瑜伽課嗎？慧心老師教得特別好。",
    [["老師嚴厲嗎？", "不嚴厲，會一個個幫你調整動作。"], ["要帶什麼？", "瑜伽墊這裡有，帶瓶水就行。"]],
    ["慢慢來。", "這個體式我喜歡。", "下課一起喝果汁。"]),
  npc("gym", "健身房", 7, "慧心老師", "瑜伽老師", "#61805a", "瑜伽是生活", "歡迎來上課，先找個位置坐下，調整呼吸。",
    [["新手能跟上嗎？", "完全可以，我會給每個動作準備簡化版。"], ["腰不好能練嗎？", "能，我們有專門放鬆腰背的序列，課後我教你。"]],
    ["很好，保持呼吸。", "不要和別人比，和昨天的自己比。", "下課記得放鬆休息。"]),
  /* beach */
  npc("travel", "海邊", 0, "椰子攤阿海", "椰子小攤老闆", "#e08a4c", "現開椰子，冰鎮的", "來來來，冰椰子，現開的，又甜又涼快！",
    [["椰子多少錢？", "八塊一個，兩個十五。給你挑個大的！"], ["生意怎麼樣？", "天氣好就忙不過來，你們常來玩啊。"]],
    ["好嘞，馬上開。", "吸管給你。", "慢用，涼快吧！"]),
  npc("travel", "海邊", 1, "遊客小雯", "來拍照的遊客", "#c9859b", "海邊日落絕了", "不好意思，能幫我拍張照嗎？這裡光線太好了。",
    [["我幫你拍", "謝謝！就這個角度，把海和天空都拍進去。拍得真好！"], ["你常來海邊？", "週末就來，阿德萊德的海邊日落看不膩。"]],
    ["這裡太美了。", "我發朋友圈了。", "下次一起看日落呀。"]),
  npc("travel", "海邊", 2, "遊客阿翔", "曬太陽的遊客", "#a9743f", "躺平看海", "嗯……曬著太陽睡一覺，什麼煩惱都沒了。",
    [["睡得香嗎？", "香，就是差點被海鷗偷走薯條。"], ["不怕曬傷？", "塗了防曬了，放心。"]],
    ["舒服……", "海風真涼快。", "再躺五分鐘。"]),
  npc("travel", "海邊", 3, "遊客美玲", "喝茶的遊客", "#7d9b76", "海邊喝茶", "來，坐下喝杯茶，海邊喝茶別有一番滋味。",
    [["什麼茶？", "茉莉花茶，我自己帶的，配海風剛剛好。"], ["你一個人來？", "和朋友來的，她去游泳了，我看東西。"]],
    ["慢慢喝，不著急。", "日子就該這樣過。", "茶香，海也香。"]),
  /* park */
  npc("play", "公園", 0, "遊客阿珍", "散步的鄰居", "#c96f7b", "每天一萬步", "你們也來散步呀？今天天氣真好。",
    [["常來公園？", "天天來，繞湖走兩圈，身體好。"], ["大銀幕放什麼？", "晚上放電影，帶塊野餐墊來，舒服得很。"]],
    ["慢慢走。", "空氣真好。", "下次見。"]),
  npc("play", "公園", 1, "小朋友樂樂", "小朋友", "#e0a458", "我要玩鞦韆", "姐姐哥哥，你們要玩鞦韆嗎？我可以分你們一半！",
    [["你幾歲啦？", "五歲！我馬上上小學了，厲害吧。"], ["爆米花好吃嗎？", "好吃！甜甜的，你們也買一桶吧。"]],
    ["哈哈哈！", "再推高一點！", "我媽媽在那邊。"]),
  npc("play", "公園", 2, "遊客建國", "野餐的遊客", "#5b8a72", "週末野餐", "來，嚐嚐我做的三明治，野餐就得人多熱鬧。",
    [["野餐帶了什麼？", "三明治、水果、果汁，還有我老婆烤的餅乾。"], ["常來野餐？", "天氣好就來，孩子喜歡這裡的滑梯。"]],
    ["吃飽了躺一會兒。", "這地方真不錯。", "下次一起野餐。"]),
  npc("play", "公園", 3, "爆米花阿樂", "爆米花小攤", "#b34f38", "現爆爆米花", "爆米花，現爆的！甜的鹹的都有，來一桶嗎？",
    [["哪種好吃？", "焦糖的賣得最好，孩子們都喜歡。"], ["晚上也擺攤？", "大銀幕放電影的時候最忙，排長隊呢。"]],
    ["好嘞，熱乎的！", "小心燙。", "謝謝惠顧。"]),
  npc("play", "公園", 4, "阿文", "看書的遊客", "#766b5c", "樹下讀書", "噓，我正看到精彩處……好了，你說。",
    [["在看什麼書？", "一本旅行隨筆，看得我想立刻出發。"], ["公園看書舒服嗎？", "樹蔭下有風，比圖書館舒服多了。"]],
    ["這段寫得真好。", "推薦你也看看。", "安靜真好。"]),
  /* clinic (roles in placesClinic order) */
  npc("clinic", "診所", 0, "前台小安", "前台接待", "#8fb2cc", "微笑服務", "您好，請問有預約嗎？我幫您登記。",
    [["要等多久？", "前面還有兩位，大概十五分鐘，您先坐。"], ["第一次來", "好的，填一下這張表，我幫您建檔。"]],
    ["好的，稍等。", "請到候診區坐一下。", "叫到號我喊您。"]),
  npc("clinic", "診所", 1, "林醫生", "醫生", "#5b7fa6", "健康第一", "來，坐。哪裡不舒服？慢慢說。",
    [["最近老睡不好", "先量個血壓，再聊聊作息。少看手機，多運動。"], ["要吃藥嗎？", "先調整生活習慣，一週後複查，不急著吃藥。"]],
    ["放鬆，別緊張。", "記得多喝水。", "按時複查。"]),
  npc("clinic", "診所", 2, "護士小潔", "護士", "#c9859b", "溫柔耐心", "來，我幫你量血壓，手臂放鬆，別說話哦。",
    [["打針疼嗎？", "一下下就好，我手法很輕的，深呼吸。"], ["血壓正常嗎？", "很正常，保持得不錯。"]],
    ["放鬆放鬆。", "好了，壓一會兒。", "多休息。"]),
  npc("clinic", "診所", 3, "急救員阿峰", "急救員", "#b34f38", "爭分奪秒", "讓一讓，急救通道保持暢通，謝謝配合。",
    [["辛苦了", "應該的。你們也注意身體，別熬夜。"], ["救護車常來嗎？", "不常來是好事，說明大家都健康。"]],
    ["保持通道暢通。", "好的，收到。", "注意安全。"]),
  npc("clinic", "診所", 4, "警員阿豪", "警員", "#41603b", "守護平安", "你好，這邊處理一起小事故，不用緊張。",
    [["發生什麼事了？", "小擦碰，人沒事，我們在做記錄。"], ["辛苦了", "應該的，你們看病要緊，快進去吧。"]],
    ["請配合一下。", "沒事了，放心。", "注意安全。"]),
  npc("clinic", "診所", 5, "警員小婷", "警員", "#5b8a72", "溫柔執法", "你好，需要幫忙嗎？診所入口在那邊。",
    [["謝謝你", "不客氣，照顧好自己。"], ["你常在這邊？", "這一片是我的巡邏區，經常見面啦。"]],
    ["好的。", "有事隨時找我。", "保重身體。"]),
  npc("clinic", "診所", 6, "探病阿姨", "探病家屬", "#a9743f", "心疼孩子", "我來看我女兒，她住院幾天了，唉，心疼。",
    [["她好些了嗎？", "好多了，醫生說下週能出院。謝謝你關心。"], ["阿姨別太累", "哎，我燉了湯給她，你們年輕人也要照顧好自己。"]],
    ["謝謝關心。", "健康最重要。", "你們也保重。"]),
  npc("clinic", "診所", 7, "陳爺爺", "候診病人", "#766b5c", "老當益壯", "年輕人也來看病啊？要保重身體，別熬夜。",
    [["爺爺您哪裡不舒服？", "老毛病，來複查。醫生說我恢復得不錯。"], ["您精神真好", "天天打太極，你們也學學。"]],
    ["慢慢來。", "身體是本錢。", "好，好。"]),
  npc("clinic", "診所", 8, "病人小云", "候診病人", "#e0a458", "快點好起來", "等號等得我都困了，你也是來看病的嗎？",
    [["你怎麼了？", "感冒了，嗓子疼。醫生開點藥就好。"], ["多喝水", "嗯嗯，我帶了一大瓶水。謝謝你。"]],
    ["希望快點叫到我。", "感冒真難受。", "你也保重。"]),
  npc("clinic", "診所", 9, "病人小麗", "候診病人", "#c96f7b", "健康生活", "你好，我來做體檢，一年一次，安心。",
    [["體檢要預約嗎？", "要的，提前一週在前台約就行。"], ["結果怎麼樣？", "去年全正常，希望今年也一樣。"]],
    ["預防勝於治療。", "一起健康生活。", "下次見。"]),
  npc("clinic", "診所", 10, "病人阿明", "候診病人", "#5b7fa6", "早日康復", "唉，扭傷了腳，打球太拼了。",
    [["嚴重嗎？", "醫生說休息兩週，以後熱身要做足。"], ["早日康復", "謝謝！好了請你打球，輕點打。"]],
    ["疼啊。", "下次小心。", "謝謝關心。"]),
  npc("clinic", "診所", 11, "病人小雪", "住院病人", "#8fb2cc", "想回家", "在醫院躺了幾天，好想回家，想我的貓。",
    [["你也養貓？", "養了一隻橘貓，叫年糕。libie 是金漸層對吧，好漂亮。"], ["快出院了嗎？", "醫生說明天就能出院，開心！"]],
    ["想年糕了。", "健康真好。", "謝謝你來看我。"]),
  /* 中醫院 (its own building: 陳醫師, 護士阿玲, 藥師小青, then the patients) */
  npc("tcm", "中醫院", 0, "陳醫師", "中醫師", "#61805a", "望聞問切", "來，手放桌上脈枕，我三指搭你手腕把把脈。體質不同，藥方就不同，不能千篇一律。",
    [["濕熱怎麼辦？", "清熱利濕，茵陳黃芩薏苡仁，少吃辛辣油膩。複診濕氣輕了，藥方就跟著改。"], ["氣虛呢？", "補氣健脾，黃芪黨參白朮，早睡別熬夜。"], ["拔罐顏色代表什麼？", "深紫是淤堵，鮮紅是上火，淡粉是濕氣重，看位置和顏色。"]],
    ["脈象不錯。", "按體質調理，慢慢來。", "記得忌口，複診再看脈。"]),
  npc("tcm", "中醫院", 1, "護士阿玲", "護士", "#c9859b", "叫號喊名字", "候診區坐一下，輪到你我喊名字。叫號牌上也有顯示，別走遠哦。",
    [["還要等多久？", "前面還有兩位，大概十五分鐘。把完脈拿藥方去抓藥部等就行。"], ["第一次來", "好的，我幫你登記。先在候診區坐，喊到名字再進診室。"]],
    ["請下一位進中醫診室。", "藥方拿好，去抓藥部等。", "付錢在抓藥部窗口。"]),
  npc("tcm", "中醫院", 2, "藥師小青", "中藥師", "#a9743f", "稱藥精準", "我在抓藥部抓藥稱藥，每味藥份量都要準，包好的藥包顏色按體質分。",
    [["抓藥要多久？", "一副藥五六味，抓加稱加包，大概十分鐘。你在候診區坐著等，我喊你。"], ["藥包為什麼顏色不同？", "黃紙是濕熱、白紙是氣虛、紅紙是血瘀，一看就知道是誰的。"]],
    ["這味稱好了。", "藥包紮緊了。", "煎藥方法寫在包上啦。"]),
  npc("tcm", "中醫院", 3, "病人阿明", "候診病人", "#5b7fa6", "濕熱調理中", "我來複診的。陳醫師說我濕氣輕多了，藥方都改了，臉上痘也少了。",
    [["把脈準嗎？", "準！手放桌上，三指一搭就知道我濕熱。"], ["藥苦嗎？", "苦是苦，喝完大便不黏了，值。"]],
    ["希望快點叫到我。", "複診有進步，開心。", "你也保重。"]),
  npc("tcm", "中醫院", 4, "病人小雪", "候診病人", "#8fb2cc", "補氣中", "我氣虛，陳醫師給我補氣健脾。複診脈有力多了，沒那麼容易累。",
    [["針灸疼嗎？", "足三里扎一下下，酸酸的，不疼。"], ["藥包是白紙的？", "對，白紙是氣虛的，一看就知道是我的。"]],
    ["坐著等叫號。", "精神好多了。", "謝謝你來看我。"]),
  npc("tcm", "中醫院", 5, "陳爺爺", "候診病人", "#766b5c", "老當益壯", "我血瘀，肩背刺痛。刮痧加活血藥，複診脈不澀了，太極照打。",
    [["爺爺您精神真好", "天天打太極，陳醫師說我恢復得不錯。"], ["刮痧疼嗎？", "出痧紅紫紅紫的，刮完肩背鬆快。"]],
    ["慢慢來。", "身體是本錢。", "好，好。"]),
  npc("tcm", "中醫院", 6, "病人小云", "候診病人", "#e0a458", "降火中", "我上火喉嚨痛，陳醫師把脈說脈數。喝了清心降火方，複診睡得著了。",
    [["藥苦嗎？", "金銀花菊花，還好，不算苦。"], ["還上火嗎？", "火退了，現在改養陰，免得反覆。"]],
    ["希望快點叫到我。", "喉嚨不痛了。", "你也保重。"]),
  /* pool */
  npc("pool", "游泳池", 0, "阿濤", "自由泳高手", "#3fa7c9", "泳池見", "呼——剛游完一千米，爽！你也下水嗎？",
    [["游得真快", "練了五年了。自由泳關鍵是換氣節奏。"], ["教教我？", "好啊，先練打腿，扶著池邊來。"]],
    ["水裡舒服。", "再游一圈。", "加油！"]),
  npc("pool", "游泳池", 1, "小萍", "蛙泳愛好者", "#c9859b", "慢慢游", "蛙泳最舒服了，不緊不慢，還能看風景。",
    [["蛙泳難學嗎？", "不難，蹬夾水，記住口訣就行。"], ["常來游泳？", "一週三次，皮膚都變好了。"]],
    ["慢慢來。", "水溫剛好。", "下次一起游。"]),
  npc("pool", "游泳池", 2, "阿宇", "自由泳愛好者", "#5b8a72", "挑戰自我", "我在計時，爭取這圈進一分鐘！",
    [["成績怎麼樣？", "差兩秒，再練練轉身就夠了。"], ["累不累？", "累，但突破自己最開心。"]],
    ["再來一圈！", "計時開始。", "突破！"]),
  npc("pool", "游泳池", 3, "小倩", "蛙泳愛好者", "#e0a458", "享受水中時光", "你好呀，水裡泡著太舒服了，不想上岸。",
    [["水涼嗎？", "剛好，游起來就不涼了。"], ["你游多久了？", "半小時了，再泡一會兒就去躺椅曬太陽。"]],
    ["舒服呀。", "一起游嗎？", "下次見。"]),
  npc("pool", "游泳池", 4, "救生員阿浪", "救生員", "#b34f38", "安全第一", "游泳注意安全，不要跳水，不要在池邊跑。",
    [["辛苦了", "應該的。你們游得不錯，繼續保持。"], ["深水區多深？", "兩米，不會游泳的別去深水區哦。"]],
    ["注意安全。", "眼睛看著你們呢。", "安心游。"]),
  npc("clothing", "衣服店", 0, "店員阿May", "服裝店員", "#c9859b", "穿搭顧問", "歡迎光臨！休閒T恤、牛仔、正裝、晚裝都有，喜歡可以試穿，買完幫你們存衣櫃。",
    [["晚裝在哪邊？", "右邊那排，酒紅和星空藍都好襯小鼠。"], ["能疊穿嗎？", "當然，外套加上衣加褲子或裙子，在衣櫃裡一層層選。"]],
    ["這件很適合你們。", "試衣鏡在那邊。", "新款剛到哦。"]),
  npc("jewelry", "首飾店", 0, "店員小金", "首飾店員", "#b8860b", "閃閃惹人愛", "歡迎光臨！項鏈、耳環、戒指、手錶都有，買完存衣櫃，配衣服一起穿戴。",
    [["有貓咪吊墜嗎？", "有，libie 貓咪吊墜，金漸層同款，戴上超可愛。"], ["送老婆選哪個？", "鑽石戒指或者珍珠耳環，都不會錯。"]],
    ["閃閃的真好看。", "可以試戴哦。", "這一款賣得最好。"]),
  npc("estate", "地產商", 0, "地產經紀阿房", "地產經紀", "#41603b", "幫你們找個家", "歡迎光臨！牆上是房源，旁邊樣板房可以進去參觀客廳、廚房、睡房，喜歡就簽約買下，錢從你們錢包扣。",
    [["可以看房嗎？", "當然，預約了就能進樣板房慢慢看，每個房間都走一遍。"], ["買完能搬進去嗎？", "買完就是你們的房子，可以搬進去住，也可以切換住所。"]],
    ["這間採光很好。", "樣板房在旁邊，請進。", "喜歡就簽約吧。"]),
  npc("hospital", "醫院", 1, "婦產科陳醫生", "婦產科醫生", "#2c5f6e", "陪你們迎接寶寶", "你們好，我是婦產科陳醫生。驗孕、B超、產檢、上課、生產，我陪小鼠一步步來，小團也要陪著哦。",
    [["B超能看性別嗎？", "可以，B超的時候就能揭曉寶寶性別，男寶寶女寶寶都健康可愛。"], ["要上課嗎？", "要的，孕婦教室老師會教抱寶寶、餵奶、換尿布，小團一起學。"]],
    ["寶寶心跳很有力。", "記得按時產檢。", "放輕鬆，深呼吸。"]),
];

/** Each of them in the other's address book. */
export const PARTNER_CONTACTS: readonly Contact[] = [
  c({ id: "partner-tuan", name: "小團", role: "老公 · IT 公司", wxid: "tuan_ade", color: "#5b7fa6", sign: "寫代碼也要陪老婆和 libie", friend: true,
    greeting: "老婆，我在公司，晚上想吃什麼？",
    topics: [["晚上吃什麼？", "火鍋吧，我下班買蝦滑。libie 的罐頭也順便買。"], ["libie 又趴我鍵盤了", "哈哈，它想你了。拍張照片發我看看。"], ["早點回家", "好，今天不加班，陪你和 libie。"]],
    replies: ["收到，老婆。", "哈哈，好。", "我下班就回家。", "libie 呢？拍給我看。"] }),
  c({ id: "partner-shu", name: "小鼠", role: "老婆 · 診所護士", wxid: "shu_ade", color: "#c9859b", sign: "和 libie 一起，日子慢慢過", friend: true,
    greeting: "老公，我在診所，libie 在家乖乖的。",
    topics: [["晚上吃什麼？", "火鍋！你買蝦滑，我洗菜。"], ["今天累不累？", "有點累，回家要抱抱，還要擼 libie。"], ["早點回家", "好，我下班就回，給你帶奶茶。"]],
    replies: ["好呀好呀。", "哈哈，老公最好了。", "我馬上回家。", "libie 說想你了，喵。"] }),
];
export const CONTACTS: readonly Contact[] = [...PARTNER_CONTACTS, ...BASE_CONTACTS, ...NPC_CONTACTS];
export const contactById = (id: string): Contact | undefined => CONTACTS.find((x) => x.id === id);
/** The contacts this owner's phone can see (never themselves). */
export const contactsFor = (owner: PhoneOwner): readonly Contact[] =>
  CONTACTS.filter((x) => x.id !== `partner-${owner}`);

/* ---------------- store ---------------- */

export interface Msg {
  from: "me" | "them";
  kind: "text" | "voice" | "sticker" | "photo";
  photoId?: string;
  text: string;
  /** Voice length in seconds. */
  secs?: number;
  at: number;
  /** Group chats: who said it. */
  who?: string;
}

export interface Moment {
  id: string;
  authorId: string;
  text: string;
  hue: string;
  photoId?: string;
  at: number;
  likes: string[];
  comments: { who: string; text: string }[];
}

export interface AccountState {
  friends: string[];
  /** Friend requests waiting on this phone: contact ids. */
  requests: string[];
  messages: Record<string, Msg[]>;
  unread: Record<string, number>;
}
export interface SocialState {
  /** One WeChat account per phone. Private chats never cross over. */
  accounts: Record<PhoneOwner, AccountState>;
  moments: Moment[];
  /** Face-to-face chat logs, by npc id. */
  met: Record<string, Msg[]>;
  metCount: Record<string, number>;
}

const KEY = "xiaojia-social-v2";
const OLD_KEY = "xiaojia-social-v1";
const seedMoments = (): Moment[] => [
  { id: "m1", authorId: "may", text: "海邊的日落，美到不用濾鏡。下週末誰一起去？", hue: "linear-gradient(150deg,#f7b733,#e07a3f)", at: Date.now() - 3600_000, likes: ["媽媽"], comments: [{ who: "阿May", text: "報名從速！" }] },
  { id: "m2", authorId: "mama", text: "今天燉了雞湯，孩子們週末回家喝。", hue: "linear-gradient(150deg,#e8c39a,#c96f35)", at: Date.now() - 7200_000, likes: [], comments: [] },
  { id: "m3", authorId: "coach", text: "今日訓練打卡：跑步 5 公里 + 力量訓練。堅持的第 100 天！", hue: "linear-gradient(150deg,#a8c3a0,#41603b)", at: Date.now() - 14400_000, likes: ["小團"], comments: [{ who: "小團", text: "教練太強了" }] },
  { id: "m4", authorId: "wang", text: "公園的花開了，跳舞的姐妹們都說好看。", hue: "linear-gradient(150deg,#f5d7e0,#e58aa5)", at: Date.now() - 86400_000, likes: [], comments: [] },
];

const seedAccount = (owner: PhoneOwner): AccountState => ({
  friends: [partnerContactId(owner), ...BASE_CONTACTS.filter((x) => x.friend).map((x) => x.id)],
  requests: owner === "shu" ? ["req-chen", "req-xin"] : ["req-xin"],
  messages: owner === "shu" ? {
    "partner-tuan": [{ from: "them", kind: "text", text: "老婆，我到公司了。晚上火鍋，我買蝦滑。", at: Date.now() - 1500_000 }],
    mama: [{ from: "them", kind: "text", text: "天冷了記得多穿點，週末回家吃飯。", at: Date.now() - 1800_000 }],
    may: [{ from: "them", kind: "text", text: "小家弄好了沒？快發照片！", at: Date.now() - 900_000 }],
    "group-home": [{ from: "them", kind: "text", text: "今晚吃火鍋，誰買蝦滑？", at: Date.now() - 600_000, who: "小團" }],
  } : {
    "partner-shu": [{ from: "them", kind: "text", text: "老公，我到診所啦。libie 早上趴我腿上不肯起來。", at: Date.now() - 1400_000 }],
    mama: [{ from: "them", kind: "text", text: "小團啊，週末帶小鼠回家吃飯，媽燉湯。", at: Date.now() - 2000_000 }],
    coach: [{ from: "them", kind: "text", text: "今天練了嗎？跑步機先熱身。", at: Date.now() - 1000_000 }],
    "group-home": [{ from: "them", kind: "text", text: "今晚吃火鍋，誰買蝦滑？", at: Date.now() - 600_000, who: "小鼠" }],
  },
  unread: owner === "shu"
    ? { "partner-tuan": 1, mama: 1, may: 1, "group-home": 1 }
    : { "partner-shu": 1, mama: 1, coach: 1, "group-home": 1 },
});
const seed = (): SocialState => ({
  accounts: { tuan: seedAccount("tuan"), shu: seedAccount("shu") },
  moments: seedMoments(),
  met: {},
  metCount: {},
});

function load(): SocialState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw) as Partial<SocialState>;
      const base = seed();
      const account = (owner: PhoneOwner): AccountState => {
        const a = s.accounts?.[owner];
        if (!a) return base.accounts[owner];
        return {
          friends: Array.isArray(a.friends) ? [...new Set([partnerContactId(owner), ...a.friends])] : base.accounts[owner].friends,
          requests: a.requests ?? [],
          messages: a.messages ?? {},
          unread: a.unread ?? {},
        };
      };
      return {
        accounts: { tuan: account("tuan"), shu: account("shu") },
        moments: Array.isArray(s.moments) && s.moments.length ? s.moments : base.moments,
        met: s.met ?? {},
        metCount: s.metCount ?? {},
      };
    }
    /* The old shared WeChat becomes 小鼠's own account (it was her phone
       being looked at); 小團 starts with his own. Nothing is copied into
       his private chats. */
    const old = localStorage.getItem(OLD_KEY);
    if (old) {
      const s = JSON.parse(old) as Partial<AccountState> & Partial<SocialState>;
      const base = seed();
      const shu: AccountState = {
        friends: [...new Set([partnerContactId("shu"), ...(Array.isArray(s.friends) ? s.friends : base.accounts.shu.friends)])],
        requests: s.requests ?? base.accounts.shu.requests,
        messages: { ...base.accounts.shu.messages, ...(s.messages ?? {}) },
        unread: s.unread ?? base.accounts.shu.unread,
      };
      return {
        accounts: { tuan: base.accounts.tuan, shu },
        moments: Array.isArray(s.moments) && s.moments.length ? s.moments : base.moments,
        met: s.met ?? {},
        metCount: s.metCount ?? {},
      };
    }
    return seed();
  } catch {
    return seed();
  }
}

let state: SocialState = load();
const listeners = new Set<() => void>();
const emit = () => {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* full/blocked: keep in memory */ }
  for (const fn of listeners) fn();
};
const set = (patch: Partial<SocialState>) => { state = { ...state, ...patch }; emit(); };
const setAccount = (owner: PhoneOwner, patch: Partial<AccountState>) =>
  set({ accounts: { ...state.accounts, [owner]: { ...state.accounts[owner], ...patch } } });

export function useSocial(): SocialState {
  return useSyncExternalStore(
    (fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; },
    () => state,
  );
}
export const socialState = (): SocialState => state;
export const isFriend = (owner: PhoneOwner, id: string): boolean => state.accounts[owner].friends.includes(id);

/* A message arriving on the other phone: the home shows a notification. */
let partnerNotify: ((to: PhoneOwner, fromName: string, text: string) => void) | null = null;
export function onPartnerMessage(fn: ((to: PhoneOwner, fromName: string, text: string) => void) | null): void {
  partnerNotify = fn;
}

/** Reply to what was just said. The server model answers in character;
    this local engine is the fallback and still answers the actual
    content — plans, feelings, questions — never a canned rotation. */
const lastReply = new Map<string, number>();
function pickReply(key: string, pool: string[]): string {
  let i = Math.floor(Math.random() * pool.length);
  if (pool.length > 1 && i === lastReply.get(key)) i = (i + 1) % pool.length;
  lastReply.set(key, i);
  return pool[i]!;
}
export function replyFor(contact: Contact, text: string, salt: number): string {
  void salt;
  const topic = contact.topics.find(([q]) => text.includes(q) || q.includes(text.trim()));
  if (topic) return topic[1];
  const partner = contact.id.startsWith("partner-");
  const me = contact.name;
  const time = text.match(/(今天|明天|後天|週末|星期[一二三四五六日天]|今晚|明早|下午|晚上|中午|早上|\d{1,2}點(?:半|\d{2}分)?)/)?.[1];
  const place = text.match(/(海邊|公園|超市|醫院|診所|公司|母嬰店|衣服店|首飾店|健身房|游泳池|中醫院|地產商|家裡|唐人街|中央市場|餐廳|火鍋店|咖啡店)/)?.[1];
  const invite = /一起|約|去不去|要不要|陪我|見面|出來/.test(text) || (time && place);
  if (invite && (time || place)) {
    const when = time ?? "週末";
    const where = place ?? "老地方";
    return pickReply("invite", [
      `好呀，${when}去${where}，就這麼定了！我提前準備，你別遲到哦。`,
      `${when}${where}，收到！我記在日曆裡了，到時候見。`,
      `可以可以，${when}去${where}。要我帶什麼嗎？libie 先在家睡覺。`,
      `好，${when}${where}見。我負責帶水和零食，你負責開心。`,
    ]);
  }
  if (/傷心|難過|想哭|哭了|委屈|不開心|心情不好|低落/.test(text))
    return pickReply("sad", [
      "怎麼了？跟我說說，我在聽。先抱抱你，慢慢講，不急。",
      "聽起來你今天很不好受。沒關係，我陪著你，想哭就哭一會兒。",
      "哎，辛苦你了。晚上我陪你散散步、吃點好吃的，心情會慢慢好的。",
      "別一個人扛著，告訴我發生什麼事，我們一起想辦法。",
    ]);
  if (/開心|高興|太好了|成功|好消息|哈哈|笑死/.test(text))
    return pickReply("happy", [
      "真的嗎！太好了，我跟著你一起開心！快詳細說說。",
      "哈哈哈，聽你這麼開心我也開心。今晚加菜慶祝一下？",
      "哇，好消息！我就知道你可以的，libie 都要跟著慶祝了。",
    ]);
  if (/累|困|想睡|熬夜|沒睡/.test(text))
    return pickReply("tired", [
      "辛苦了，先休息一下。今晚早點睡，我陪你，不熬夜了。",
      "累了就躺一會兒，我給你倒杯熱水。事情明天再做也來得及。",
      "哎喲，抱抱。週末好好補覺，我負責做飯你負責睡。",
    ]);
  if (/病|不舒服|頭痛|肚子痛|感冒|發燒|咳嗽/.test(text))
    return pickReply("sick", [
      "哪裡不舒服？先量體溫、多喝水，嚴重就去診所，我陪你去。",
      "哎，照顧好自己。今天別硬撐，躺下休息，我來照顧你。",
      "聽起來不輕，藥吃了嗎？不行我們就去看醫生，別拖。",
    ]);
  if (/懷孕|驗孕|寶寶|肚子|產檢|B超/.test(text))
    return pickReply("baby", [
      "寶寶的事慢慢來，順其自然。去醫院檢查的時候我陪你，別緊張。",
      "想到寶寶就期待。母嬰店我們再去逛逛，孕婦裝和嬰兒用品先備著。",
      "不管結果怎麼樣，我們一起面對。肚子有變化記得告訴我哦。",
    ]);
  if (/libie|貓/.test(text))
    return pickReply("cat", [
      "libie 呀，那隻金漸層剛才還趴著睡，毛蓬蓬的，改天拍給你看。",
      "說到 libie，她今天又踩奶了，呼嚕呼嚕的，太可愛了。",
      "libie 向你問好，喵。她最近食慾好得很，圓了一圈。",
    ]);
  if (/吃|飯|火鍋|餓|菜|奶茶|咖啡/.test(text))
    return pickReply("food", [
      "說到吃我可不困了。今晚火鍋怎麼樣，蝦滑毛肚都安排上？",
      "餓啦？冰箱裡有牛奶麵包，我再給你煎個蛋，馬上好。",
      "好呀，吃什麼你定，我負責買菜做飯，你負責誇好吃。",
    ]);
  if (/錢|買|貴|便宜|工資|預算/.test(text))
    return pickReply("money", [
      "錢包我看著呢，喜歡就買，別太委屈自己。明細我都記著。",
      "先看看預算，必需的先買，錦上添花的等發工資再說。",
      "買吧買吧，開心最重要。回來記一筆帳就行。",
    ]);
  if (/工作|上班|代碼|加班|開會|病人|診所/.test(text))
    return pickReply("work", [
      "工作辛苦了，下班早點回來，家裡有熱飯和 libie 等你。",
      "忙歸忙，記得喝水休息。晚上回來跟我講講今天的事。",
      "加油，你最棒了。累了就歇歇，身體比工作重要。",
    ]);
  if (/愛你|想你|喜歡你|抱抱|親/.test(text))
    return pickReply("love", [
      "我也愛你。過來抱抱，今天也要黏在一起。",
      "想你想你，libie 都吃醋了。晚上早點回家陪我。",
      "嘿嘿，聽到這句話一整天都開心。愛你哦。",
    ]);
  if (/天氣|下雨|好冷|好熱|颳風/.test(text))
    return pickReply("weather", [
      "阿德萊德這天氣說變就變，出門記得帶外套，別感冒了。",
      "是呀，今天適合在家窩著，抱著 libie 看電視最舒服。",
    ]);
  if (/你好|在嗎|hi|hello/i.test(text))
    return pickReply("hello", [contact.greeting, `在的在的，${me}來啦，今天怎麼樣？`, "在呀，剛想找你聊天呢，你就來了。"]);
  if (/謝謝|感谢/.test(text)) return pickReply("thanks", ["不客氣，應該的。", "跟我還客氣什麼，嘿嘿。", "不用謝，你開心我就開心。"]);
  if (/再見|拜拜|晚安|bye/i.test(text)) return pickReply("bye", ["拜拜，下次見！", "晚安啦，做個好夢，libie 也說晚安。", "好，早點休息，明天見。"]);
  if (/[？?]|嗎|呢|什麼|怎麼|為什麼|哪裡|幾點|多少/.test(text)) {
    const core = text.replace(/[？?。！!，,\s]/g, "").slice(0, 18);
    return pickReply("question", [
      `你問「${core}」呀，我想想……我覺得可以，細節我們見面慢慢聊。`,
      `關於「${core}」，我站你這邊。你怎麼想的，先說說看？`,
      `嗯，「${core}」這個問題問得好。我先記下來，晚上一起商量。`,
    ]);
  }
  const core = text.trim().slice(0, 20);
  return pickReply(`chat-${contact.id}`, partner ? [
    `嗯嗯，我聽到了。「${core}」這件事我記在心裡了，晚上回家慢慢聊。`,
    `哈哈，你說的我都懂。等我回去，抱著 libie 聽你慢慢講。`,
    `收到收到。你今天過得怎麼樣，有沒有好好吃飯？`,
    `好，我明白你的意思。我們一步一步來，不著急。`,
  ] : [
    `嗯嗯，你說的「${core}」我明白了，謝謝你告訴我。`,
    `原來是這樣，展開說說，我想聽。`,
    `收到！這件事我記下了，有需要隨時找我。`,
    `哈哈，好呀好呀。對了，你最近怎麼樣？`,
  ]);
}

const replyTimers = new Map<string, ReturnType<typeof setTimeout>>();
/** Who is typing right now, per phone and chat, for the 正在輸入… line. */
let typingKey: string | null = null;
export const typingNow = (owner: PhoneOwner, id: string): boolean => typingKey === `${owner}:${id}`;

function pushMsg(owner: PhoneOwner, id: string, msg: Msg, face = false): void {
  if (face) set({ met: { ...state.met, [id]: [...(state.met[id] ?? []), msg] } });
  else {
    const account = state.accounts[owner];
    setAccount(owner, { messages: { ...account.messages, [id]: [...(account.messages[id] ?? []), msg] } });
  }
}
function bumpUnread(owner: PhoneOwner, id: string): void {
  const account = state.accounts[owner];
  setAccount(owner, { unread: { ...account.unread, [id]: (account.unread[id] ?? 0) + 1 } });
}

/** Send from this owner's phone (face=false) or face to face; they answer
    after a moment. Sending to the partner delivers to the partner's own
    phone with a notification, and the partner's reply comes back the
    same way — two accounts, never one shared interface. */
export function sendChat(owner: PhoneOwner, id: string, text: string, kind: Msg["kind"] = "text", secs?: number, face = false, photoId?: string): void {
  const contact = contactById(id);
  if (!contact) return;
  const at = Date.now();
  pushMsg(owner, id, { from: "me", kind, text, secs, photoId, at }, face);
  const partner = partnerOf(owner);
  const toPartner = !face && id === partnerContactId(owner);
  if (toPartner) {
    pushMsg(partner, partnerContactId(partner), { from: "them", kind, text, secs, photoId, at });
    bumpUnread(partner, partnerContactId(partner));
    partnerNotify?.(partner, OWNER_NAME[owner], kind === "voice" ? "[語音]" : kind === "photo" ? "[照片]" : kind === "sticker" ? "[表情]" : text);
  }
  const key = `${owner}:${id}${face ? ":face" : ""}`;
  const old = replyTimers.get(key);
  if (old) clearTimeout(old);
  typingKey = `${owner}:${id}`;
  emit();
  const salt = (state.accounts[owner].messages[id]?.length ?? 0) + (state.met[id]?.length ?? 0);
  const timer = setTimeout(async () => {
    const fallback = kind === "photo" ? "照片收到！拍得真好看，libie 也太可愛了吧。" : kind === "voice" ? "聽到了聽到了，你聲音真好聽。" : kind === "sticker" ? "哈哈，這個表情包我存了。" : replyFor(contact, text, salt);
    let answer = fallback;
    if (kind === "text") {
      try {
        const log = (face ? state.met[id] : state.accounts[owner].messages[id]) ?? [];
        const history = log.slice(-8).map((m) => ({
          who: m.from === "me" ? OWNER_NAME[owner] : contact.name,
          text: m.text.slice(0, 300),
        }));
        const result = await api.wechatReply({
          fromName: OWNER_NAME[owner], toName: contact.name,
          toRole: contact.role || contact.sign, text: text.slice(0, 500), history,
        });
        if (result.reply.trim()) answer = result.reply.trim();
      } catch { /* offline or model busy: the local answer still fits */ }
    }
    typingKey = null;
    const who = contact.group ? (contact.id === "group-home" ? OWNER_NAME[partner] : "阿強") : undefined;
    const replyAt = Date.now();
    pushMsg(owner, id, { from: "them", kind: kind === "voice" ? "voice" : "text", text: answer, secs: kind === "voice" ? 3 : undefined, at: replyAt, who }, face);
    if (!face) bumpUnread(owner, id);
    if (toPartner) {
      // The partner typed that reply on their own phone.
      pushMsg(partner, partnerContactId(partner), { from: "me", kind: kind === "voice" ? "voice" : "text", text: answer, secs: kind === "voice" ? 3 : undefined, at: replyAt });
      partnerNotify?.(owner, OWNER_NAME[partner], answer);
    }
  }, 1100 + Math.random() * 900);
  replyTimers.set(key, timer);
}

export function markRead(owner: PhoneOwner, id: string): void {
  const account = state.accounts[owner];
  if (account.unread[id]) setAccount(owner, { unread: { ...account.unread, [id]: 0 } });
}

/** Add a friend on this owner's phone. Returns true if new. */
export function addFriend(owner: PhoneOwner, id: string): boolean {
  const account = state.accounts[owner];
  if (account.friends.includes(id)) return false;
  const contact = contactById(id);
  setAccount(owner, {
    friends: [...account.friends, id],
    requests: account.requests.filter((r) => r !== id),
    messages: {
      ...account.messages,
      [id]: account.messages[id] ?? [{ from: "them", kind: "text", text: `你好，我是${contact?.name ?? ""}，很高興認識你！`, at: Date.now() }],
    },
    unread: { ...account.unread, [id]: (account.unread[id] ?? 0) + 1 },
  });
  return true;
}

export function declineRequest(owner: PhoneOwner, id: string): void {
  const account = state.accounts[owner];
  setAccount(owner, { requests: account.requests.filter((r) => r !== id) });
}

/** First face-to-face meeting: they say hello. */
export function meetNpc(id: string): void {
  const contact = contactById(id);
  if (!contact) return;
  const count = (state.metCount[id] ?? 0) + 1;
  const log = state.met[id] ?? [];
  set({
    metCount: { ...state.metCount, [id]: count },
    met: log.length ? state.met : { ...state.met, [id]: [{ from: "them", kind: "text", text: contact.greeting, at: Date.now() }] },
  });
}

export function postMoment(owner: PhoneOwner, text: string, photoId?: string): void {
  const hues = ["linear-gradient(150deg,#a8c3a0,#5c9463)", "linear-gradient(150deg,#f7b733,#e07a3f)", "linear-gradient(150deg,#8fb2cc,#5b7fa6)", "linear-gradient(150deg,#f5d7e0,#e58aa5)"];
  set({
    moments: [{ id: `m${Date.now()}`, authorId: owner, text, photoId, hue: hues[state.moments.length % hues.length]!, at: Date.now(), likes: [], comments: [] }, ...state.moments],
  });
}
export function likeMoment(owner: PhoneOwner, id: string): void {
  const name = OWNER_NAME[owner];
  set({
    moments: state.moments.map((m) => m.id === id
      ? { ...m, likes: m.likes.includes(name) ? m.likes.filter((x) => x !== name) : [...m.likes, name] }
      : m),
  });
}
export function commentMoment(owner: PhoneOwner, id: string, text: string): void {
  set({ moments: state.moments.map((m) => (m.id === id ? { ...m, comments: [...m.comments, { who: OWNER_NAME[owner], text }] } : m)) });
}

export const timeLabel = (at: number): string => {
  const d = new Date(at);
  const now = new Date();
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return d.toDateString() === now.toDateString() ? `${hh}:${mm}` : `${d.getMonth() + 1}月${d.getDate()}日`;
};
