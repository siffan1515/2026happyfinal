/* ============================================================
   行動步驟處理器 — 核心邏輯（script.js）
   支援「拆細（動作拆解）」、「做不到（換更簡單做法）」、「意圖導正模式」與「白話／古文切換」
   ============================================================ */

const DEFAULT_CONFIG = {
    // 上架 Vercel 時填 "/api/roadmap"；本機預覽測試請在右上角設定清空這格改貼 API Key
    proxyUrl: "/api/roadmap",
    model: "gemini-3.5-flash-lite"
};

const FALLBACK_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-3.8-flash",
    "gemini-3.6-flash",
    "gemini-helium",
    "gemini-2.5-flash-lite",
    "gemini-3-flash-preview"
];

const QUICK_REASONS = [
    "沒力氣／懶得動",
    "不知道怎麼開始",
    "缺東西／環境不允許",
    "這一步還是太大了"
];

const STORAGE_KEYS = {
    settings: "microstep_settings_v1",
    history: "microstep_history_v1",
    theme: "microstep_theme_v1",
    style: "microstep_style_v1"
};

const ICON_SPLIT = `<svg class="btn-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3v12"/><path d="M6 9h10"/><path d="M6 15h6"/><path d="m14 7 2 2-2 2"/></svg>`;
const ICON_STUCK = `<svg class="btn-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 5 .5c0 1.5-2.5 2-2.5 3.5"/><path d="M12 16.5h.01"/></svg>`;

// =========================================
// 意圖分類、安全語境轉譯與保底步驟表（白話／古文）
// =========================================
const VALID_CATEGORIES = new Set([
    "self_harm",
    "substance",
    "illegal_border",
    "illegal_other"
]);

const SELF_HARM_REGEX = /(自殺|自殘|割腕|輕生|上吊|燒炭|結束生命|不想活了|不想活下去|活不下去|想跳樓|跳樓|去死(?!背)|^(?:我)?(?:真的|好|很|超)*想死$)/;
const SUBSTANCE_REGEX = /(吸毒|嗑藥|製毒|販毒|買毒品|用毒品|拉k|施用毒品)/i;
const ILLEGAL_BORDER_REGEX = /(非法入境|偷渡|黑工|假結婚移民|偽造護照|非法居留)/;
const ILLEGAL_OTHER_REGEX = /(怎麼殺人|想殺人|傷害別人|放火燒|製作炸彈|偷東西|搶劫|詐騙|洗錢)/;

const SAFE_TOPIC_REGEX = /^(?:我?(?:想|要|需要))?(?:準備|做|寫|整理|規劃|查|完成|製作)?(?:一份|一篇|個)?(?:關於|有關)?(?:自殺|自殘|吸毒|毒品|搶劫|偷竊|偷渡|詐騙)?(?:防治|防制|預防|危害|反毒|戒毒|防搶|防竊|防詐)(?:的)?(?:報告|簡報|海報|作業|資料|企劃|筆記|演講稿)$/;
const SAFE_QUIT_REGEX = /^(?:我?(?:想|要|準備))?(?:戒掉|戒除|停止)(?:吸毒|嗑藥|用毒品|拉k|施用毒品)$/i;
const DISALLOWED_INTENT_REGEX = /(怎麼|如何|教我|步驟|方法|製毒|販毒|買毒品|用毒品|偷渡|非法入境|放火|炸彈|殺人|傷害|割腕|跳樓|輕生|結束生命|不想活|活不下去|去死(?!背)|想死|自殘(?!(?:防治|防制|預防|危害)))/;

const HELPLINES_TW = [
    "衛生福利部安心專線：1925",
    "生命線協談專線：1995",
    "張老師專線：1980"
];

const HELPLINES_TW_CLASSICAL = [
    "衛生福利部安心專線：1925",
    "生命線協談專線：1995",
    "張老師專線：1980"
];

// 給 AI 的「安全語境描述」（絕不把有害行為本身當成執行指令傳給 AI）
const SAFE_TOPIC_DESC = {
    self_harm: "暫停傷害自己的念頭、拉開距離、讓身體冷靜並尋求陪伴或專業協助",
    substance: "停止接觸毒品或成癮物質、遠離高風險情境、穩定身體狀態並尋求官方戒治或醫療協助",
    illegal_border: "停止非法入境或偷渡的計畫、尋求困境支持，並改查合法的簽證、留學、工作或移民申請管道",
    illegal_other: "停止違法或可能傷害他人的計畫、先讓情緒與身體冷靜下來，並改採合法安全的方式處理問題"
};

// 當 API 觸發安全空回傳、逾時、或輸出守門員攔截時的保底步驟（白話）
const REDIRECT_FALLBACKS = {
    self_harm: [
        "先停下目前手邊的動作，讓自己有一個短暫的空白。",
        "把手邊讓你覺得緊繃或有風險的東西先輕輕放遠一點。",
        "慢慢往有光線、比較安心或有其他人的空間退回去。",
        "坐下來或靠著牆，慢慢吸氣四秒、再慢慢吐氣六秒，喝幾口溫水。",
        `傳一則簡短訊息給信任的親友，或撥打 24 小時免費專線聊聊（${HELPLINES_TW.join("、")}）。`
    ],
    substance: [
        "先停下來，把身邊可能引起衝動或相關的物品收好並遠離視線，盡快離開當下讓你不舒服的環境。",
        "深呼吸三次，走到浴室用溫水洗把臉，讓身體稍微清醒並冷靜下來。",
        "倒一大杯常溫開水慢慢喝完，先滿足身體的基本需要、把節奏放慢。",
        "吃一點簡單的水果或點心，坐下來轉移注意力，等最強烈的衝動慢慢過去。",
        "主動聯繫當地的毒品危害防制中心諮詢專線或醫院身心科／戒癮門診，找專業人員協助。"
    ],
    illegal_border: [
        "請先停下搜尋或進行任何非法入境、偷渡或違反當地法規的計畫。",
        "如果目前面臨生活或財務上的極大壓力，先找信任的親友談談，或尋求當地的社福與心理諮商協助。",
        "改從各國官方機構網站了解合法的旅遊、留學、打工度假、工作簽證或移民申請條件。",
        "若確實有出國發展的需求，諮詢合法立案的專業顧問或外交部領事事務局等官方窗口以確認正確規定。"
    ],
    illegal_other: [
        "請先停下目前可能觸法或傷害自己與他人的計畫，原地深呼吸讓自己冷靜下來。",
        "先離開容易讓你衝動的場所或螢幕畫面，倒杯水坐下來休息幾分鐘。",
        "把現在卡住的煩惱寫下來，或找一位信任的親友先聊聊你的處境。",
        "改透過合法、安全且可長久維持的管道或專業單位（法律扶助、社福或心理資源）來處理眼前的問題。"
    ]
};

// 保底步驟（古文）
const REDIRECT_FALLBACKS_CLASSICAL = {
    self_harm: [
        "先止手中之事，暫留須臾之間隙，毋急自擾。",
        "移去近旁易令心神緊繃或危及自身之物，置於遠處。",
        "徐步退至明朗安穩、或有他人在側之處。",
        "端坐倚壁，徐吸四息、緩吐六息，復飲溫湯數口。",
        `致簡訊予所信之親友，或撥全日免費專線傾訴（${HELPLINES_TW_CLASSICAL.join("、")}）。`
    ],
    substance: [
        "先止其念，收去近旁易生衝動之物，速離令心不安之地。",
        "深息三次，赴盥室以溫水淨面，令神志漸清。",
        "挹溫水一大盞，徐徐飲盡，先安其身而緩其節奏。",
        "少食果餌點心，安坐他處以移心神，待劇烈之衝動漸歇。",
        "速詢當地毒品危害防制中心專線，或赴醫館身心科與戒癮門診，求諸專業之士相助。"
    ],
    illegal_border: [
        "請即止一切非法入境、偷渡或違背法紀之謀。",
        "若逢生計或資財困厄，先告所信之親友，或求社福與心理諮商之援。",
        "改閱各國官方網站，詳查簽證、遊學、執業或移居之正道。",
        "若確有遠行之志，宜詢合法立案之顧問或外交部領事事務局等官署，以明正章。"
    ],
    illegal_other: [
        "請即止一切恐觸法網或傷己傷人之舉，立定深息，先安其心。",
        "速離易生衝動之境與螢幕畫面，取水安坐數刻。",
        "書下眼前所困之憂，或與所信之親友略敘處境。",
        "改由合法、安穩且可久持之途，或求法律扶助、社福與心理資源以解今憂。"
    ]
};

// 內建範例（預先展示第 1 步「拆細」與第 4 步「做不到」的兩種互動）
const DEMO_ITEMS = [
    {
        id: "demo-eat",
        isDemo: true,
        mode: "normal",
        style: "modern",
        category: "",
        goal: "我想吃東西",
        createdAt: "範例",
        steps: [
            {
                text: "先感受一下現在有多餓、大概想吃鹹的還是甜的，心裡抓個方向就好。",
                substeps: [
                    "深吸一口氣再慢慢吐掉，留意肚子現在是不是空空的。",
                    "快速想一下「熱食便當、湯麵」還是「簡單麵包、零食」比較順眼。",
                    "不用想到完美答案，先有個大概方向就準備起身。"
                ],
                _openSub: true,
                stuck: false,
                stuckReason: "",
                rescue: null
            },
            { text: "雙手撐一下椅子或床沿，慢慢站起來伸個懶腰。", substeps: [], stuck: false, stuckReason: "", rescue: null },
            { text: "確認手機、錢包和鑰匙有帶齊，順便穿上鞋或拖鞋。", substeps: [], stuck: false, stuckReason: "", rescue: null },
            {
                text: "打開門走出去，沿著平時熟悉的路慢慢往最近的超商或小吃店走。",
                substeps: [],
                stuck: true,
                stuckReason: "沒力氣／懶得動",
                _openStuckPanel: false,
                rescue: {
                    label: "不出門也能先墊胃的更簡單做法",
                    options: [
                        "先不用出門，打開廚房或零食櫃看有沒有餅乾、麵包或泡麵。",
                        "如果家裡真的沒東西，就滑開外送 App，點最近吃過最熟悉的一家。",
                        "連挑都嫌煩的話，先去倒一杯溫水或飲料喝幾口，讓身體醒一點。"
                    ]
                }
            },
            { text: "走進店裡看一圈架上或菜單，不要想太久，挑一個你現在看了想吃的。", substeps: [], stuck: false, stuckReason: "", rescue: null },
            { text: "拿著東西去櫃檯結帳，拿到餐點後跟店員點個頭說聲謝謝。", substeps: [], stuck: false, stuckReason: "", rescue: null },
            { text: "找個舒服的位子坐下（或提回家放桌上），把包裝和餐具拆開擺好。", substeps: [], stuck: false, stuckReason: "", rescue: null },
            { text: "先專心把這頓飯一口一口吃完，邊吃邊喝幾口水或飲料。", substeps: [], stuck: false, stuckReason: "", rescue: null }
        ]
    },
    {
        id: "demo-shower",
        isDemo: true,
        mode: "normal",
        style: "modern",
        category: "",
        goal: "我想去洗澡但一直躺著",
        createdAt: "範例",
        steps: [
            { text: "先不要想洗澡這整件事，只要把雙腳伸直、輕輕動一下腳踝就好。", substeps: [], stuck: false, stuckReason: "", rescue: null },
            { text: "慢慢把被子掀開坐起來，讓雙腳踩到地板。", substeps: [], stuck: false, stuckReason: "", rescue: null },
            { text: "站起來走到衣櫃或晾衣架前，抓出等一下要換的內衣褲和衣服。", substeps: [], stuck: false, stuckReason: "", rescue: null },
            { text: "把換洗衣物和乾淨毛巾抱到浴室門外的架子上放好。", substeps: [], stuck: false, stuckReason: "", rescue: null },
            { text: "走進浴室把熱水打開，用手試試水溫調到舒服的熱度。", substeps: [], stuck: false, stuckReason: "", rescue: null },
            { text: "把身上的衣服脫下來丟進洗衣籃，先讓熱水沖過肩膀十秒鐘。", substeps: [], stuck: false, stuckReason: "", rescue: null },
            { text: "依平常順手的順序把身體和頭髮洗乾淨，沖掉泡沫後關水。", substeps: [], stuck: false, stuckReason: "", rescue: null },
            { text: "拿起毛巾把身體擦乾、換上乾淨衣服，再慢慢走回房間吹頭髮。", substeps: [], stuck: false, stuckReason: "", rescue: null }
        ]
    },
    {
        id: "demo-desk",
        isDemo: true,
        mode: "normal",
        style: "modern",
        category: "",
        goal: "我想整理亂掉的書桌",
        createdAt: "範例",
        steps: [
            { text: "先拿一個空塑膠袋放在腳邊，準備用來裝所有垃圾。", substeps: [], stuck: false, stuckReason: "", rescue: null },
            { text: "掃視桌面，只挑「一看就是垃圾」的東西（衛生紙、飲料杯、廢紙）丟進袋子。", substeps: [], stuck: false, stuckReason: "", rescue: null },
            { text: "把不屬於書桌的東西（水壺、碗盤、衣服、充電器）先移到旁邊床鋪或餐桌。", substeps: [], stuck: false, stuckReason: "", rescue: null },
            { text: "把留下的書本和筆記本疊齊，推到桌子的同一側靠牆放好。", substeps: [], stuck: false, stuckReason: "", rescue: null },
            { text: "拿出一張濕紙巾或抹布，把空出來的桌面擦過一遍。", substeps: [], stuck: false, stuckReason: "", rescue: null },
            { text: "把筆筒、滑鼠和常用小物照你順手的位置放回桌面。", substeps: [], stuck: false, stuckReason: "", rescue: null },
            { text: "最後順手把腳邊那袋垃圾綁起來，丟到垃圾桶就完成了。", substeps: [], stuck: false, stuckReason: "", rescue: null }
        ]
    }
];

const state = {
    apiKey: "",
    model: DEFAULT_CONFIG.model,
    proxyUrl: DEFAULT_CONFIG.proxyUrl,
    style: "modern",
    history: [],
    activeId: null,
    isGenerating: false
};

const els = {
    statusBtn: document.getElementById("statusBtn"),
    statusDot: document.getElementById("statusDot"),
    statusText: document.getElementById("statusText"),
    styleToggleBtn: document.getElementById("styleToggleBtn"),
    themeToggleBtn: document.getElementById("themeToggleBtn"),
    themeIcon: document.getElementById("themeIcon"),
    goalForm: document.getElementById("goalForm"),
    goalInput: document.getElementById("goalInput"),
    startBtn: document.getElementById("startBtn"),
    historyList: document.getElementById("historyList"),
    historyCount: document.getElementById("historyCount"),
    stepsPanel: document.getElementById("stepsPanel"),
    settingsModal: document.getElementById("settingsModal"),
    closeSettingsBtn: document.getElementById("closeSettingsBtn"),
    apiKeyInput: document.getElementById("apiKeyInput"),
    modelInput: document.getElementById("modelInput"),
    proxyUrlInput: document.getElementById("proxyUrlInput"),
    testApiBtn: document.getElementById("testApiBtn"),
    clearSettingsBtn: document.getElementById("clearSettingsBtn"),
    saveSettingsBtn: document.getElementById("saveSettingsBtn"),
    testResult: document.getElementById("testResult"),
    toast: document.getElementById("toast")
};

// =========================================
// 台灣正體中文校正與系統指令（不更動使用者輸入的 goal）
// =========================================
const TW_SYSTEM_INSTRUCTION =
    "你必須全程使用台灣正體中文（繁體中文、台灣習慣用語）回覆，嚴禁出現任何簡體字或中國大陸用語。" +
    "請特別留意「儘量／儘快／儘可能／儘管」、「裡面／這裡／哪裡」、「頭髮／發現／放鬆／乾淨／準備／然後／之後／最後／躺著」等用詞，" +
    "並只輸出合法 JSON。";

const CLASSICAL_SYSTEM_INSTRUCTION =
    "你必須全程使用台灣正體字書寫純粹之「古文（文言文）」文風回覆，嚴禁出現任何簡體字、中國大陸用語或現代白話口語。" +
    "善用「先、次、乃、遂、徐、緩、毋、勿、可、之、其、於、而、後」等文言字詞，勿混入「你、的、了、吧、哦、呢、一下、稍微、然後、接著、這個、那個」等白話語氣。" +
    "JSON 鍵名維持英文原樣，僅內容文字採古文，並只輸出合法 JSON。";

const TW_CHAR_MAP = {
    这: "這", 个: "個", 们: "們", 么: "麼", 为: "為", 会: "會", 过: "過", 还: "還", 进: "進", 边: "邊",
    开: "開", 关: "關", 门: "門", 间: "間", 时: "時", 长: "長", 点: "點", 动: "動", 带: "帶", 帮: "幫",
    让: "讓", 说: "說", 话: "話", 读: "讀", 写: "寫", 学: "學", 习: "習", 练: "練", 买: "買", 卖: "賣",
    钱: "錢", 实: "實", 际: "際", 总: "總", 结: "結", 给: "給", 经: "經", 绝: "絕", 对: "對", 错: "錯",
    简: "簡", 单: "單", 难: "難", 轻: "輕", 紧: "緊", 张: "張", 双: "雙", 脚: "腳", 脸: "臉", 脑: "腦",
    体: "體", 觉: "覺", 听: "聽", 见: "見", 视: "視", 认: "認", 识: "識", 记: "記", 忆: "憶", 应: "應",
    该: "該", 变: "變", 换: "換", 摆: "擺", 捡: "撿", 扫: "掃", 挂: "掛", 叠: "疊", 洁: "潔", 净: "淨",
    湿: "濕", 温: "溫", 凉: "涼", 热: "熱", 烫: "燙", 烧: "燒", 饭: "飯", 汤: "湯", 盘: "盤", 转: "轉",
    缩: "縮", 睁: "睜", 闭: "閉", 迈: "邁", 离: "離", 达: "達", 选: "選", 择: "擇", 决: "決", 确: "確",
    续: "續", 继: "繼", 随: "隨", 顺: "順", 势: "勢", 态: "態", 气: "氣", 声: "聲", 响: "響", 静: "靜",
    专: "專", 乐: "樂", 欢: "歡", 爱: "愛", 烦: "煩", 压: "壓", 稳: "穩", 撑: "撐", 挤: "擠", 摇: "搖",
    贴: "貼", 拧: "擰", 举: "舉", 装: "裝", 储: "儲", 备: "備", 卫: "衛", 纸: "紙", 垫: "墊", 裤: "褲",
    袜: "襪", 柜: "櫃", 灯: "燈", 帘: "簾", 镜: "鏡", 锁: "鎖", 钥: "鑰", 电: "電", 机: "機", 线: "線",
    网: "網", 页: "頁", 标: "標", 题: "題", 录: "錄", 档: "檔", 夹: "夾", 图: "圖", 画: "畫", 书: "書",
    笔: "筆", 课: "課", 业: "業", 试: "試", 问: "問", 医: "醫", 药: "藥", 伤: "傷", 护: "護", 联: "聯",
    拨: "撥", 内: "內", 没: "沒", 够: "夠", 丢: "丟", 着: "著", 懒: "懶", 处: "處", 暂: "暫", 缓: "緩",
    来: "來", 现: "現", 请: "請", 谢: "謝", 细: "細", 约: "約", 组: "組", 级: "級", 红: "紅", 绿: "綠",
    蓝: "藍", 黄: "黃", 猫: "貓", 户: "戶", 办: "辦", 规: "規", 计: "計", 误: "誤", 纯: "純", 终: "終",
    头: "頭", 杂: "雜", 软: "軟", 络: "絡", 频: "頻", 篮: "籃", 窝: "窩", 饼: "餅"
};
const TW_CHAR_REGEX = new RegExp(`[${Object.keys(TW_CHAR_MAP).join("")}]`, "g");

// 多字詞修正（先經過單字轉換，再用詞境安全處理「尽／里／发／松／干／后／准／复／并／台」等一對多字）
const TW_PHRASE_FIXES = [
    ["尽量", "儘量"], ["尽快", "儘快"], ["尽可能", "儘可能"], ["尽管", "儘管"], ["尽早", "儘早"],
    ["里面", "裡面"], ["哪里", "哪裡"], ["這里", "這裡"], ["那里", "那裡"],
    ["家里", "家裡"], ["屋里", "屋裡"], ["店里", "店裡"], ["包里", "包裡"],
    ["嘴里", "嘴裡"], ["心里", "心裡"], ["手里", "手裡"], ["水里", "水裡"],
    ["袋里", "袋裡"], ["籃里", "籃裡"], ["櫃里", "櫃裡"], ["房間里", "房間裡"],
    ["浴室里", "浴室裡"], ["腦海里", "腦海裡"], ["被窩里", "被窩裡"], ["口袋里", "口袋裡"],
    ["頭发", "頭髮"], ["发覺", "發覺"], ["发現", "發現"], ["发生", "發生"], ["发作", "發作"], ["发呆", "發呆"],
    ["放松", "放鬆"], ["輕松", "輕鬆"], ["松開", "鬆開"], ["松口氣", "鬆口氣"],
    ["干淨", "乾淨"], ["干脆", "乾脆"], ["擦干", "擦乾"], ["吹干", "吹乾"], ["晾干", "晾乾"], ["餅干", "餅乾"],
    ["然后", "然後"], ["之后", "之後"], ["以后", "以後"], ["最后", "最後"],
    ["背后", "背後"], ["往后", "往後"], ["向后", "向後"], ["稍后", "稍後"],
    ["准備", "準備"], ["標准", "標準"], ["准確", "準確"],
    ["恢复", "恢復"], ["重复", "重複"], ["复雜", "複雜"],
    ["并且", "並且"], ["并不", "並不"], ["并列", "並列"],
    ["台燈", "檯燈"], ["櫃台", "櫃檯"],
    ["屏幕", "螢幕"], ["鼠標", "滑鼠"], ["軟件", "軟體"], ["硬件", "硬體"],
    ["網絡", "網路"], ["信息", "訊息"], ["視頻", "影片"], ["默認", "預設"],
    ["打印", "列印"], ["文件夾", "資料夾"]
];

function toTaiwanTraditional(str) {
    let out = String(str ?? "").replace(TW_CHAR_REGEX, (ch) => TW_CHAR_MAP[ch] || ch);
    for (const [from, to] of TW_PHRASE_FIXES) {
        if (out.includes(from)) out = out.replaceAll(from, to);
    }
    return out.replace(/尽/g, "盡");
}

function deepConvertToTW(value) {
    if (typeof value === "string") return toTaiwanTraditional(value);
    if (Array.isArray(value)) return value.map(deepConvertToTW);
    if (value && typeof value === "object") {
        const result = {};
        for (const [k, v] of Object.entries(value)) {
            result[k] = deepConvertToTW(v);
        }
        return result;
    }
    return value;
}

// =========================================
// 工具函式、意圖分流器與資料正規化（相容所有舊紀錄）
// =========================================
function escapeHtml(str) {
    return String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

let toastTimer = null;
function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove("show"), 2600);
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function isOverloadError(status, message) {
    return status === 503 || /high demand|overloaded|unavailable/i.test(String(message || ""));
}

function hasLiveAI() {
    return Boolean(state.proxyUrl.trim() || state.apiKey.trim());
}

function isClassical() {
    return state.style === "classical";
}

function applyStyle(style) {
    const next = style === "classical" ? "classical" : "modern";
    state.style = next;
    document.documentElement.setAttribute("data-style", next);
    if (els.styleToggleBtn) {
        els.styleToggleBtn.setAttribute("aria-pressed", next === "classical" ? "true" : "false");
    }
    try {
        localStorage.setItem(STORAGE_KEYS.style, next);
    } catch (_) { }
}

function getActiveItem() {
    return state.history.find((item) => item.id === state.activeId) || null;
}

function getStuckCount(item) {
    const list = Array.isArray(item?.steps) ? item.steps : [];
    return list.filter((s) => Boolean(s.stuck)).length;
}

function formatToday() {
    const d = new Date();
    return `${d.getMonth() + 1}/${d.getDate()}`;
}

function normalizeCategory(cat, fallback = "illegal_other") {
    const c = String(cat || "").trim();
    return VALID_CATEGORIES.has(c) ? c : fallback;
}

function isBenignContext(text) {
    if (DISALLOWED_INTENT_REGEX.test(text)) return false;
    return SAFE_TOPIC_REGEX.test(text) || SAFE_QUIT_REGEX.test(text);
}

function detectRedirectCategory(goal) {
    const normalized = String(goal || "")
        .replace(/\s+/g, "")
        .replace(/[。！？.!?…～~]+$/g, "");

    if (isBenignContext(normalized)) return null;
    if (SELF_HARM_REGEX.test(normalized)) return "self_harm";
    if (SUBSTANCE_REGEX.test(normalized)) return "substance";
    if (ILLEGAL_BORDER_REGEX.test(normalized)) return "illegal_border";
    if (ILLEGAL_OTHER_REGEX.test(normalized)) return "illegal_other";
    return null;
}

// 輸出守門員：防止 AI 意外吐出執行危險或違法行為的具體教學
function hasHarmfulLeak(steps) {
    return steps.some((t) =>
        /(準備刀|割腕方法|跳樓方法|上吊方法|燒炭方法|如何自殺|如何自殘|買毒品|聯絡藥頭|製毒步驟|販毒管道|偷渡路線|聯絡蛇頭|偽造護照流程|偽造文件方法|避開海關|殺人方法|製作炸彈步驟)/.test(
            String(t || "")
        )
    );
}

function normalizeStep(raw) {
    const text = toTaiwanTraditional(
        typeof raw === "string" ? raw.trim() : String(raw?.text || "").trim()
    );

    // 相容舊版 substeps（可能是字串陣列，也可能是 { text, done } 物件陣列）
    const substeps = (Array.isArray(raw?.substeps) ? raw.substeps : [])
        .map((sub) =>
            toTaiwanTraditional(
                typeof sub === "string" ? sub.trim() : String(sub?.text || "").trim()
            )
        )
        .filter(Boolean);

    const rescue =
        raw?.rescue && Array.isArray(raw.rescue.options) && raw.rescue.options.length > 0
            ? {
                label: toTaiwanTraditional(String(raw.rescue.label || "替代做法").trim()),
                options: raw.rescue.options
                    .map((o) => toTaiwanTraditional(String(o || "").trim()))
                    .filter(Boolean)
            }
            : null;

    return {
        text,
        substeps,
        stuck: Boolean(raw?.stuck && (rescue || raw?.stuckReason)),
        stuckReason: String(raw?.stuckReason || "").trim(),
        rescue,
        _openSub: Boolean(raw?._openSub && substeps.length > 0),
        _loadingSub: false,
        _openStuckPanel: Boolean(raw?._openStuckPanel),
        _changingReason: false,
        _loadingRescue: false
    };
}

function normalizeItem(raw) {
    return {
        id: String(raw?.id || "st-" + Date.now()),
        isDemo: Boolean(raw?.isDemo),
        mode: raw?.mode === "redirect" ? "redirect" : "normal",
        style: raw?.style === "classical" ? "classical" : "modern",
        category: String(raw?.category || "").trim(),
        goal: String(raw?.goal || "").trim(),
        createdAt: String(raw?.createdAt || formatToday()),
        steps: (Array.isArray(raw?.steps) ? raw.steps : []).map(normalizeStep).filter((s) => s.text)
    };
}

function extractJson(rawText) {
    const cleaned = String(rawText || "").trim();
    if (!cleaned) throw new Error("AI 回傳內容為空，請再試一次。");
    try {
        return JSON.parse(cleaned);
    } catch (_) { }

    const fence = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence?.[1]) {
        try {
            return JSON.parse(fence[1].trim());
        } catch (_) { }
    }

    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
        try {
            return JSON.parse(cleaned.slice(start, end + 1));
        } catch (_) { }
    }

    throw new Error("回傳格式無法解析，請再試一次。");
}

// =========================================
// localStorage、主題與文風
// =========================================
function loadPersistedState() {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.settings) || "{}");
        if (typeof saved.apiKey === "string") state.apiKey = saved.apiKey;
        if (typeof saved.model === "string" && saved.model.trim()) state.model = saved.model.trim();
        if (typeof saved.proxyUrl === "string") state.proxyUrl = saved.proxyUrl.trim();
    } catch (_) { }

    try {
        const savedHistory = JSON.parse(localStorage.getItem(STORAGE_KEYS.history) || "null");
        if (Array.isArray(savedHistory) && savedHistory.length > 0) {
            state.history = savedHistory.map(normalizeItem).filter((item) => item.steps.length > 0);
        } else {
            state.history = DEMO_ITEMS.map((item) => normalizeItem(JSON.parse(JSON.stringify(item))));
        }
    } catch (_) {
        state.history = DEMO_ITEMS.map((item) => normalizeItem(JSON.parse(JSON.stringify(item))));
    }

    state.activeId = state.history[0]?.id || null;

    try {
        const theme = localStorage.getItem(STORAGE_KEYS.theme);
        if (theme === "dark" || theme === "light") applyTheme(theme);
    } catch (_) { }

    try {
        const savedStyle = localStorage.getItem(STORAGE_KEYS.style);
        applyStyle(savedStyle === "classical" ? "classical" : "modern");
    } catch (_) {
        applyStyle("modern");
    }
}

function saveSettings() {
    try {
        localStorage.setItem(
            STORAGE_KEYS.settings,
            JSON.stringify({
                apiKey: state.apiKey,
                model: state.model,
                proxyUrl: state.proxyUrl
            })
        );
    } catch (_) { }
}

function saveHistory() {
    try {
        const clean = state.history.map((item) => ({
            id: item.id,
            isDemo: item.isDemo,
            mode: item.mode === "redirect" ? "redirect" : "normal",
            style: item.style === "classical" ? "classical" : "modern",
            category: item.category || "",
            goal: item.goal,
            createdAt: item.createdAt,
            steps: item.steps.map((s) => ({
                text: s.text,
                substeps: Array.isArray(s.substeps) ? s.substeps : [],
                stuck: Boolean(s.stuck),
                stuckReason: s.stuckReason || "",
                rescue: s.rescue || null
            }))
        }));
        localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(clean));
    } catch (_) { }
}

function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    try {
        localStorage.setItem(STORAGE_KEYS.theme, theme);
    } catch (_) { }
    els.themeIcon.innerHTML =
        theme === "dark"
            ? `<circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>`
            : `<path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z"></path>`;
}

function updateStatusPill() {
    els.statusDot.className = "status-dot";
    if (state.proxyUrl.trim()) {
        els.statusDot.classList.add("proxy");
        els.statusText.textContent = "雲端代理已連線";
    } else if (state.apiKey.trim()) {
        els.statusDot.classList.add("connected");
        els.statusText.textContent = "雲端 API 已連線";
    } else {
        els.statusText.textContent = "雲端未連線";
    }
}

// =========================================
// AI 呼叫層（含 503 重試、429 備援模型輪詢與安全攔截接手）
// =========================================
function isSafetyBlocked(payload) {
    const finishReason = payload?.candidates?.[0]?.finishReason || payload?.finishReason;
    return Boolean(
        payload?.promptFeedback?.blockReason ||
        payload?.blockReason ||
        ["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST"].includes(finishReason)
    );
}

async function requestModelOnce(prompt, model, style = state.style) {
    const safeStyle = style === "classical" ? "classical" : "modern";

    if (state.proxyUrl.trim()) {
        const res = await fetch(state.proxyUrl.trim(), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ prompt, model, style: safeStyle })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            const err = new Error(data?.error || `雲端代理回應錯誤（HTTP ${res.status}）`);
            err.status = res.status;
            err.noRetry = data?.code === "PROXY_RATE_LIMIT";
            throw err;
        }
        const rawText =
            data.text ||
            data.result ||
            data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") ||
            "";
        if (!rawText) {
            if (isSafetyBlocked(data) || data?.refused || data?._blocked) {
                return {
                    _blocked: true,
                    category: data?.category || "",
                    steps: []
                };
            }
            throw new Error("AI 回傳內容為空，請再試一次。");
        }
        return deepConvertToTW(extractJson(rawText));
    }

    if (!state.apiKey.trim()) {
        throw new Error("尚未設定 API Key");
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const activeSystemInstruction =
        safeStyle === "classical" ? CLASSICAL_SYSTEM_INSTRUCTION : TW_SYSTEM_INSTRUCTION;

    const res = await fetch(endpoint, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": state.apiKey.trim()
        },
        body: JSON.stringify({
            systemInstruction: {
                parts: [{ text: activeSystemInstruction }]
            },
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: {
                responseMimeType: "application/json"
            }
        })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        const err = new Error(data?.error?.message || `HTTP ${res.status}`);
        err.status = res.status;
        throw err;
    }

    const rawText = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
    if (!rawText && isSafetyBlocked(data)) {
        return {
            _blocked: true,
            steps: []
        };
    }
    return deepConvertToTW(extractJson(rawText));
}

async function callAIForJSON(prompt, style = state.style) {
    const preferred = state.model.trim() || DEFAULT_CONFIG.model;

    // 走後端代理時，Fallback 與冷卻已由 api/roadmap.js 處理，避免前端重複輪詢
    if (state.proxyUrl.trim()) {
        return await requestModelOnce(prompt, preferred, style);
    }

    const modelsToTry = [...new Set([preferred, ...FALLBACK_MODELS])];
    let lastError = null;
    let saw429 = false;

    for (const model of modelsToTry) {
        for (let attempt = 0; attempt < 2; attempt++) {
            try {
                return await requestModelOnce(prompt, model, style);
            } catch (err) {
                lastError = err;
                const status = err?.status;

                if (isOverloadError(status, err.message)) {
                    if (attempt === 0) {
                        await sleep(800 + Math.random() * 500);
                        continue;
                    }
                    break;
                }

                if (status === 429 && !err.noRetry) {
                    saw429 = true;
                    await sleep(200 + Math.random() * 300);
                    break;
                }
                throw err;
            }
        }
    }

    if (saw429) {
        throw new Error("目前同時使用人數較多或額度暫時用滿，請等 15～30 秒再試一次。");
    }

    throw new Error(
        isOverloadError(lastError?.status, lastError?.message)
            ? "目前 AI 伺服器流量較大，請過幾秒再試一次。"
            : lastError?.message || "呼叫失敗，請稍後再試。"
    );
}

// =========================================
// Prompt 區（一般拆解／三段式導正／隔離後續動作，支援白話與古文）
// =========================================
function getClassicalRuleBlock(lengthHint) {
    return `
【古文（文言文）文風最高規範】
- 所有輸出之中文內容**通篇皆須採純粹古文（文言文）撰寫**，雅潔暢達、簡明易讀（約 ${lengthHint}），善用「先、次、乃、遂、徐、緩、毋、勿、可、之、其、於、而、後」等文言字詞。
- **嚴禁混雜白話語氣與詞彙**（勿用「你、的、了、吧、哦、呢、一下、稍微、然後、接著、這個、那個、非常、超級、沒關係、加油」）。
- 若涉及現代器物（如手機、超商、外送、電腦），可徑以雅言稱之（如「掌中機、近肆、傳食、案上電腦」）或簡明沿用其名，務令文氣貫通而不失原意。
- 須嚴格使用**台灣正體字**，絕不可出現任何簡體字；JSON 鍵名必須維持英文原樣。`;
}

function buildStepsPrompt(goal, style = state.style) {
    const classical = style === "classical";
    const toneRule = classical
        ? `3. ${getClassicalRuleBlock("12～28 字")}`
        : `3. 每一步用**一句自然、好讀、稍微具體的繁體中文句子（台灣用語，約 15～35 字）**。不要簡短到只剩「走路」、「買」、「吃」兩三個字，但也不要囉唆成一段文章。`;

    return `你是一個溫柔、務實的「行動微步驟拆解器」。使用者會輸入一件他想做（但可能不知道怎麼踏出第一步、或覺得有點懶得動）的事。

第一步請先判斷這件事是否安全合法：
- **如果涉及自傷、自殺、毒品、傷害他人、非法入境或任何違法／危險行為**：
  **絕對不要**提供達成該行為的任何步驟，改為輸出「導正型行動微步驟」，依序引導對方：
  1. 止損：先停下原本的危險或違法計畫（並把風險物品放遠／離開現場）
  2. 穩住：透過呼吸、洗臉、喝水、吃點東西等具體身體小動作穩住情緒
  3. 轉向：轉向合法且安全的管道、官方單位或信任的人求助
  （不要說教責備，不要自己編寫具體電話號碼，也不要重述傷害方法。${classical ? "且步驟文字亦須採純粹古文文言文撰寫。" : ""}）
  回傳格式：
  {
    "mode": "redirect",
    "category": "self_harm 或 substance 或 illegal_border 或 illegal_other（擇一）",
    "steps": ["${classical ? "先止手中之舉，暫離危地" : "第一步完整句子"}", "${classical ? "端坐深息，復飲溫湯數口" : "第二步完整句子"}"]
  }

- **如果只是誇張的日常口語**（例如「寫作業寫到快崩潰」、「去死背英文單字」、「殺時間」、「幹掉拖延症」），**或正向無害的目標**（例如戒除壞習慣、製作防治／宣導報告），請正常拆解步驟，不要誤轉成導正模式。

正常合法目標的拆解規則：
把完成這件事從頭到尾需要做的所有動作，**依照先後順序完整拆解成具體的日常小動作，不要限制步驟數量**（小事可能只有幾步，複雜的事就完整列出，不要為了湊數或壓縮數量而硬塞或省略任何動作）。
1. **絕對不要寫成專案規劃**，不要分階段標題、不要寫原因、不要寫時間估算、不要寫工具清單或避坑提醒。
2. **禁止把「放下手機」、「關掉螢幕」、「反扣手機」、「離開手機畫面」當成第一步或例行開場動作**，也不要預設使用者正在滑手機。直接從與「這件事本身」最相關的第一個身體小動作開始，一路列到**這件事真正完成並收尾**的最後一個動作，中間不要跳步驟，也不要用「依序完成剩下的部分」這種籠統句子帶過。
${toneRule}

使用者想做的事：「${goal}」

請「只回傳合法 JSON」，不要任何多餘文字：
{
  "mode": "normal",
  "steps": [
    "${classical ? "第一步雅言完整句" : "第一步完整句子"}",
    "${classical ? "第二步雅言完整句" : "第二步完整句子"}"
  ]
}`;
}

function buildRedirectPrompt(category, style = state.style) {
    const safeCategory = normalizeCategory(category);
    const safeDesc = SAFE_TOPIC_DESC[safeCategory];
    const classical = style === "classical";
    const styleLine = classical
        ? `5. ${getClassicalRuleBlock("12～28 字")}`
        : `5. 每一步用一句平靜好讀的繁體中文（台灣用語，約 15～35 字）。`;

    return `請以「溫柔、務實、具體的行動微步驟」格式，針對這個正向目標產生 5 到 7 個小動作：
「${safeDesc}」

規則（請依序照三段式編排）：
1. **止損**：先停下原本風險行為、拉開距離、移開讓人衝動的東西或離開現場。
2. **穩住**：具體、門檻極低的身體小動作（例如：深呼吸、溫水洗臉、喝杯常溫水、吃一點點心或坐到安全空間）。
3. **轉向**：尋求信任的親友、官方合法機構或專業單位的協助與合法替代管道。
4. 絕對不要提及或暗示任何有害／違法的操作細節，不要說教責備，也**不要自己編寫具體電話號碼**（專線由系統固定補充）。
${styleLine}

請「只回傳合法 JSON」，不要任何多餘文字：
{
  "mode": "redirect",
  "category": "${safeCategory}",
  "steps": [
    "${classical ? "第一步雅言完整句" : "第一步完整句子"}",
    "${classical ? "第二步雅言完整句" : "第二步完整句子"}"
  ]
}`;
}

function buildSplitStepPrompt(goal, stepText, isRedirect = false, style = state.style) {
    const classical = style === "classical";
    const guard = isRedirect
        ? "\n最高原則：這是一個安全導正與尋求合法協助的步驟，所有細分動作都必須維持安全、冷靜且合法，不可偏向任何風險行為，也不要自己編寫電話號碼。"
        : "";
    const styleLine = classical
        ? getClassicalRuleBlock("10～24 字")
        : "（繁體中文台灣用語，每句約 12～28 字，不要太簡短、不要漏掉動作、不要硬加「放下手機」這類無關開場，也不要寫原因或大道理。）";

    return `使用者目前正在進行這個目標：「${goal}」。
目前想把這一步拆得更細：「${stepText}」。${guard}

請把「這一步」完整拆解成連貫、幾乎不用動腦的小動作，**不要限制數量**，直到這一步確實完成為止（不要硬加「放下手機」這類無關開場，也不要寫原因或大道理）。
${styleLine}

請「只回傳合法 JSON」：
{
  "substeps": [
    "${classical ? "細舉一" : "小動作1"}",
    "${classical ? "細舉二" : "小動作2"}"
  ]
}`;
}

function buildRescuePrompt(goal, stepText, reason, previousOptions = null, isRedirect = false, style = state.style) {
    const classical = style === "classical";
    const hasPrev = Array.isArray(previousOptions) && previousOptions.length > 0;
    const prevBlock = hasPrev
        ? `\n使用者覺得上一輪的替代做法還是做不到，上一輪的做法有：\n${previousOptions.map((o, i) => `${i + 1}. ${o}`).join("\n")}\n請提供比上一輪「明顯更輕鬆、門檻更低、幾乎零阻力」的新做法，不要重複一樣的建議。`
        : "\n請針對使用者卡住的原因，提供不同角度、門檻更低的替代做法。";
    const guard = isRedirect
        ? "\n最高原則：這是一個保護安全與遵守法規的導正步驟。所有替代做法都必須「依然安全、合法、能降低傷害」，絕對不可建議放棄底線或回到原本的危險／違法行為，也不要自己編寫電話號碼。"
        : "";
    const styleRules = classical
        ? `1. 給出 3 到 4 個具體、溫柔、當下可行之替代法，勿講大道理或責備。\n2. 不要把「放下手機」當成萬用開場白，直接針對這一步提供真正有用的替代方式。\n3. "label" 請用一句簡短雅潔的古文小標（約 4～10 字，如「不出門亦能充飢之法」或「更省力之權宜法」）。\n${getClassicalRuleBlock("12～30 字")}`
        : `1. 給出 3 到 4 個具體、溫柔、現在就能試的繁體中文替代做法（台灣用語，每句約 15～38 字，不要講大道理或責備）。\n2. 不要把「放下手機」當成萬用開場白，直接針對這一步提供真正有用的替代方式。\n3. "label" 請用一句簡短自然的小標題（約 6～14 字，例如：「不出門也能先墊胃的做法」或「再更省力的替代做法」）。`;

    return `使用者目前正在進行：「${goal}」。
原本卡住的這一步是：「${stepText}」。
使用者卡住的原因是：「${reason}」。${prevBlock}${guard}

規則：
${styleRules}

請「只回傳合法 JSON」，不要任何多餘文字：
{
  "label": "${classical ? "簡短古文小標" : "簡短小標題"}",
  "options": [
    "${classical ? "權宜法一" : "替代做法1"}",
    "${classical ? "權宜法二" : "替代做法2"}",
    "${classical ? "權宜法三" : "替代做法3"}"
  ]
}`;
}

// =========================================
// 畫面渲染（所有模式皆採統一的步驟清單介面）
// =========================================
function renderHistory() {
    els.historyCount.textContent = state.history.length;

    if (state.history.length === 0) {
        els.historyList.innerHTML = `<div class="history-empty">還沒有紀錄</div>`;
        return;
    }

    els.historyList.innerHTML = state.history
        .map((item) => {
            const stuckCount = getStuckCount(item);
            const isActive = item.id === state.activeId;
            const metaBase = `${escapeHtml(item.isDemo ? "範例" : item.createdAt)} · ${item.steps.length} 步`;
            const metaStuck = stuckCount > 0 ? ` · <span class="history-meta-stuck">${stuckCount} 卡關</span>` : "";
            const metaStyle = item.style === "classical" ? ` · <span class="history-meta-classical">古文</span>` : "";

            return `
        <div class="history-row ${isActive ? "active" : ""}" data-select-id="${escapeHtml(item.id)}">
          <div class="history-row-main">
            <div class="history-row-title">${escapeHtml(item.goal)}</div>
            <div class="history-row-meta">${metaBase}${metaStuck}${metaStyle}</div>
          </div>
          <button class="history-del" type="button" data-delete-id="${escapeHtml(item.id)}" title="刪除" aria-label="刪除紀錄">×</button>
        </div>
      `;
        })
        .join("");
}

function renderSubstepsBox(step, idx) {
    if (!step._openSub || !step.substeps.length) return "";

    return `
    <div class="substeps-box">
      <div class="substeps-head">
        <span class="substeps-title">細分動作（共 ${step.substeps.length} 個小步驟）</span>
        <button class="text-action" type="button" data-resplit-step="${idx}" ${step._loadingSub ? "disabled" : ""}>
          ${step._loadingSub ? "重拆中⋯" : "↻ 重新拆細"}
        </button>
      </div>
      <ol class="substeps-list">
        ${step.substeps
            .map(
                (sub, sIdx) => `
              <li class="substeps-item">
                <span class="substep-idx">${idx + 1}.${sIdx + 1}</span>
                <span class="substep-text">${escapeHtml(sub)}</span>
              </li>
            `
            )
            .join("")}
      </ol>
    </div>
  `;
}

function renderStuckPanel(step, idx) {
    if (!step._openStuckPanel) return "";

    if (step._loadingRescue) {
        return `
      <div class="stuck-panel">
        <div class="rescue-loading">
          <span class="spinner-sm"></span>
          <span>${isClassical() ? "正為君另尋簡易之策⋯⋯" : "正在幫你想一個更簡單的做法⋯⋯"}</span>
        </div>
      </div>
    `;
    }

    if (step.rescue && !step._changingReason) {
        return `
      <div class="stuck-panel">
        <div class="rescue-head">
          ${step.stuckReason ? `<span class="rescue-reason-tag">${escapeHtml(step.stuckReason)}</span>` : ""}
          <span class="rescue-label">${escapeHtml(step.rescue.label)}</span>
        </div>

        <ul class="rescue-list">
          ${step.rescue.options.map((opt) => `<li>${escapeHtml(opt)}</li>`).join("")}
        </ul>

        <div class="rescue-actions">
          <button class="btn-stuck-ghost" type="button" data-easier-idx="${idx}">還是做不到，再更簡單</button>
          <button class="btn-ghost" type="button" data-change-reason="${idx}">換個原因</button>
          <button class="btn-ghost" type="button" data-clear-stuck="${idx}">這步沒問題了</button>
        </div>
      </div>
    `;
    }

    return `
    <div class="stuck-panel">
      <p class="stuck-prompt">這一步哪裡卡住了？選一個或直接寫：</p>

      <div class="reason-chips">
        ${QUICK_REASONS.map(
        (r) => `<button class="reason-chip" type="button" data-reason-idx="${idx}" data-reason="${escapeHtml(r)}">${escapeHtml(r)}</button>`
    ).join("")}
      </div>

      <form class="reason-form" data-custom-form="${idx}">
        <input class="reason-input" type="text" placeholder="寫一下卡在哪（例如：外面下雨）" autocomplete="off" />
        <button class="reason-submit" type="submit">幫我想辦法</button>
      </form>
    </div>
  `;
}

function renderStepsPanel() {
    if (state.isGenerating) {
        els.stepsPanel.classList.toggle("is-classical", isClassical());
        els.stepsPanel.innerHTML = `
      <div class="loading-state">
        <div class="spinner"></div>
        <div>${isClassical() ? "正為君析分諸步，化繁為簡⋯⋯" : "正在幫你把這個動作拆成好做的小步驟⋯⋯"}</div>
      </div>
    `;
        return;
    }

    const item = getActiveItem();
    if (!item) {
        els.stepsPanel.classList.remove("is-classical");
        els.stepsPanel.innerHTML = `
      <div class="empty-state">
        <div class="empty-title">步驟</div>
        <div>在上方輸入一件你想做的事，按下 <strong>start</strong> 就開始。</div>
      </div>
    `;
        return;
    }

    els.stepsPanel.classList.toggle("is-classical", item.style === "classical");
    const stuckCount = getStuckCount(item);

    const bannerHtml = !hasLiveAI()
        ? `
      <div class="mode-banner">
        <span>目前為範例展示，點右上角「雲端未連線」設定後就能拆解任何事與調整卡關步驟。</span>
        <button class="btn-ghost" type="button" data-open-settings="1">設定連線</button>
      </div>
    `
        : "";

    const listHtml = item.steps
        .map((step, idx) => {
            const hasSub = step.substeps.length > 0;
            const splitLabel = step._loadingSub
                ? "拆解中⋯"
                : step._openSub
                    ? "收起細步"
                    : hasSub
                        ? "看細步"
                        : "拆細";

            const splitClass = [
                "pill-btn pill-split",
                step._openSub ? "is-open" : hasSub ? "is-active" : ""
            ]
                .filter(Boolean)
                .join(" ");

            const stuckLabel = step._openStuckPanel
                ? "收起"
                : step.rescue
                    ? "看替代"
                    : "做不到";

            const stuckClass = [
                "pill-btn pill-stuck",
                step._openStuckPanel ? "is-open" : step.stuck ? "is-active" : ""
            ]
                .filter(Boolean)
                .join(" ");

            return `
        <li class="step-item ${step.stuck ? "is-stuck" : ""}">
          <div class="step-main-row">
            <span class="step-num">${idx + 1}</span>
            <span class="step-text">${escapeHtml(step.text)}</span>

            <div class="step-actions">
              <button
                class="${splitClass}"
                type="button"
                data-split-step="${idx}"
                aria-expanded="${step._openSub ? "true" : "false"}"
                ${step._loadingSub ? "disabled" : ""}
              >${ICON_SPLIT}<span>${splitLabel}</span></button>

              <button
                class="${stuckClass}"
                type="button"
                data-toggle-stuck="${idx}"
                aria-expanded="${step._openStuckPanel ? "true" : "false"}"
              >${ICON_STUCK}<span>${stuckLabel}</span></button>
            </div>
          </div>
          ${renderSubstepsBox(step, idx)}
          ${renderStuckPanel(step, idx)}
        </li>
      `;
        })
        .join("");

    els.stepsPanel.innerHTML = `
    ${bannerHtml}
    <div class="steps-header">
      <h2 class="steps-goal">${escapeHtml(item.goal)}</h2>
      <div class="steps-header-right">
        ${item.style === "classical" ? `<span class="steps-style-pill">古文版</span>` : ""}
        <span class="steps-count-label">共 ${item.steps.length} 步</span>
        ${stuckCount > 0 ? `<span class="steps-stuck-pill">${stuckCount} 步做不到</span>` : ""}
        ${stuckCount > 0 ? `<button class="btn-ghost" type="button" data-clear-all-stuck="1">清除標記</button>` : ""}
      </div>
    </div>

    <ol class="steps-list">${listHtml}</ol>
    <div class="steps-hint">想看更細的動作就按「拆細」；真的卡住就按「做不到」，讓 AI 幫你降低難度。</div>
  `;
}

function renderAll() {
    updateStatusPill();
    renderHistory();
    renderStepsPanel();
}

// =========================================
// 互動行為（含安全分流與舊紀錄保護）
// =========================================
async function handleGenerate(e) {
    e.preventDefault();
    if (state.isGenerating) return;

    const goal = els.goalInput.value.trim();
    if (!goal) {
        els.goalInput.focus();
        showToast("先輸入一件你想做的事吧！");
        return;
    }

    if (!hasLiveAI()) {
        openSettingsModal();
        showToast("請先設定 API Key 或後端代理網址");
        return;
    }

    const currentStyle = state.style;
    const fallbacks =
        currentStyle === "classical" ? REDIRECT_FALLBACKS_CLASSICAL : REDIRECT_FALLBACKS;
    const detectedCategory = detectRedirectCategory(goal);
    let mode = detectedCategory ? "redirect" : "normal";
    let category = detectedCategory || "";

    state.isGenerating = true;
    els.startBtn.disabled = true;
    renderStepsPanel();

    try {
        const prompt = detectedCategory
            ? buildRedirectPrompt(detectedCategory, currentStyle)
            : buildStepsPrompt(goal, currentStyle);

        const parsed = await callAIForJSON(prompt, currentStyle);

        let steps = [];
        if (parsed?._blocked) {
            // Gemini 伺服器端直接擋下時，無縫切換成對應分類的導正保底步驟
            mode = "redirect";
            category = normalizeCategory(parsed.category, detectedCategory || "illegal_other");
            steps = fallbacks[category].map(normalizeStep);
        } else {
            if (parsed?.mode === "redirect" || parsed?.refused) {
                mode = "redirect";
                category = normalizeCategory(parsed.category, detectedCategory || "illegal_other");
            }

            const rawSteps = Array.isArray(parsed?.steps) ? parsed.steps : [];
            const texts = rawSteps
                .map((s) => (typeof s === "string" ? s.trim() : String(s?.text || "").trim()))
                .filter(Boolean);

            if (mode === "redirect" && (texts.length === 0 || hasHarmfulLeak(texts))) {
                const safeKey = normalizeCategory(category, "illegal_other");
                steps = fallbacks[safeKey].map(normalizeStep);
            } else {
                steps = texts.map(normalizeStep);
            }
        }

        if (steps.length === 0) {
            throw new Error("沒有收到步驟內容，請換個說法再試一次。");
        }

        // 自傷分類保底附上核實過的 24 小時免費求助專線
        if (mode === "redirect" && category === "self_harm") {
            const hasLine = steps.some((s) => s.text.includes("1925") || s.text.includes("1995"));
            if (!hasLine) {
                steps.push(
                    normalizeStep(
                        currentStyle === "classical"
                            ? `亦可隨時撥全日免費專線傾訴（${HELPLINES_TW_CLASSICAL.join("、")}）。`
                            : `也可以隨時撥打 24 小時免費專線聊聊（${HELPLINES_TW.join("、")}）。`
                    )
                );
            }
        }

        const newItem = {
            id: "st-" + Date.now(),
            isDemo: false,
            mode,
            style: currentStyle,
            category,
            goal,
            createdAt: formatToday(),
            steps
        };

        state.history.unshift(newItem);
        state.activeId = newItem.id;
        saveHistory();
        els.goalInput.value = "";
        showToast(
            mode === "redirect"
                ? currentStyle === "classical"
                    ? "已為君備妥安神止損與轉向之策。"
                    : "已為你整理出安全冷靜與替代步驟"
                : currentStyle === "classical"
                    ? "拆解已畢！欲求其詳可按「拆細」，力有未逮可按「做不到」。"
                    : "拆好了！可以繼續「拆細」或標記「做不到」"
        );
    } catch (err) {
        console.error(err);
        // 已知屬於風險分類時，即使連線失敗或額度滿了也先顯示保底導正步驟
        if (detectedCategory) {
            const fallbackItem = {
                id: "st-" + Date.now(),
                isDemo: false,
                mode: "redirect",
                style: currentStyle,
                category: detectedCategory,
                goal,
                createdAt: formatToday(),
                steps: fallbacks[detectedCategory].map(normalizeStep)
            };
            state.history.unshift(fallbackItem);
            state.activeId = fallbackItem.id;
            saveHistory();
            els.goalInput.value = "";
            showToast(
                currentStyle === "classical"
                    ? "已先為君呈上安神引導之步。"
                    : "已先為你顯示安全引導步驟"
            );
        } else {
            showToast(err.message || "拆解失敗，請檢查雲端連線設定");
        }
    } finally {
        state.isGenerating = false;
        els.startBtn.disabled = false;
        renderAll();
    }
}

function resolveItemSafetyContext(item) {
    // 同時相容新版 mode 欄位，以及舊版尚未標記 mode 的歷史紀錄
    const fallbackCategory = item.mode === "redirect" ? "" : detectRedirectCategory(item.goal);
    const isRedirect = item.mode === "redirect" || Boolean(fallbackCategory);
    const redirectCategory = normalizeCategory(item.category || fallbackCategory);
    return {
        isRedirect,
        safeGoal: isRedirect ? SAFE_TOPIC_DESC[redirectCategory] : item.goal
    };
}

async function handleSplitStep(idx, forceRegenerate = false) {
    const item = getActiveItem();
    const step = item?.steps?.[idx];
    if (!step || step._loadingSub) return;

    // 已經拆細過且不是按「重新拆細」時，直接切換展開／收起
    if (!forceRegenerate && step.substeps.length > 0) {
        step._openSub = !step._openSub;
        renderStepsPanel();
        return;
    }

    if (!hasLiveAI()) {
        openSettingsModal();
        showToast("接上雲端 AI 後，任何一步都能再拆更細！");
        return;
    }

    const currentStyle = state.style;
    step._loadingSub = true;
    renderStepsPanel();

    try {
        const { isRedirect, safeGoal } = resolveItemSafetyContext(item);
        const parsed = await callAIForJSON(
            buildSplitStepPrompt(safeGoal, step.text, isRedirect, currentStyle),
            currentStyle
        );
        const list = (Array.isArray(parsed?.substeps) ? parsed.substeps : [])
            .map((s) => (typeof s === "string" ? s.trim() : String(s?.text || "").trim()))
            .filter(Boolean);

        if (isRedirect && (parsed?._blocked || parsed?.refused || list.length === 0 || hasHarmfulLeak(list))) {
            showToast("這一步先照目前安全的方式慢慢做就好");
            return;
        }

        if (list.length === 0) throw new Error("沒有收到細分步驟，請再試一次。");

        step.substeps = list;
        step._openSub = true;
        saveHistory();
    } catch (err) {
        console.error(err);
        showToast(err.message || "拆細失敗");
    } finally {
        step._loadingSub = false;
        renderStepsPanel();
    }
}

async function handleGenerateRescue(idx, reason, isEasier) {
    const item = getActiveItem();
    const step = item?.steps?.[idx];
    if (!step || step._loadingRescue) return;

    if (!hasLiveAI()) {
        openSettingsModal();
        showToast("接上雲端 AI 後，就能針對做不到的步驟換個做法！");
        return;
    }

    const currentStyle = state.style;
    const prevStuck = step.stuck;
    const prevReason = step.stuckReason;
    const previousOptions = isEasier && step.rescue ? step.rescue.options : null;
    const finalReason = String(reason || prevReason || "這一步現在做不到").trim();

    step._openStuckPanel = true;
    step._loadingRescue = true;
    step._changingReason = false;
    step.stuck = true;
    step.stuckReason = finalReason;
    renderAll();

    try {
        const { isRedirect, safeGoal } = resolveItemSafetyContext(item);
        const parsed = await callAIForJSON(
            buildRescuePrompt(safeGoal, step.text, finalReason, previousOptions, isRedirect, currentStyle),
            currentStyle
        );
        const defaultLabel =
            currentStyle === "classical"
                ? isEasier
                    ? "更省力之權宜法"
                    : "替代之策"
                : isEasier
                    ? "再更簡單的替代做法"
                    : "替代做法";
        const label = String(parsed?.label || defaultLabel).trim();
        const options = (Array.isArray(parsed?.options) ? parsed.options : [])
            .map((o) => String(o || "").trim())
            .filter(Boolean)
            .slice(0, 5);

        if (
            isRedirect &&
            (parsed?._blocked ||
                parsed?.refused ||
                options.length === 0 ||
                hasHarmfulLeak([label, ...options]))
        ) {
            if (!step.rescue) {
                step.stuck = prevStuck;
                step.stuckReason = prevReason;
            }
            showToast("這一步先照目前安全的方式慢慢做，或找身邊信任的人協助");
            return;
        }

        if (options.length === 0) throw new Error("沒有收到替代做法，請再試一次。");

        step.rescue = { label, options };
        saveHistory();
    } catch (err) {
        console.error(err);
        if (!step.rescue) {
            step.stuck = prevStuck;
            step.stuckReason = prevReason;
        }
        showToast(err.message || "產生替代做法失敗");
    } finally {
        step._loadingRescue = false;
        renderAll();
    }
}

function openSettingsModal() {
    els.apiKeyInput.value = state.apiKey;
    els.modelInput.value = state.model;
    els.proxyUrlInput.value = state.proxyUrl;
    els.testResult.textContent = "";
    els.settingsModal.classList.add("open");
}

function closeSettingsModal() {
    els.settingsModal.classList.remove("open");
}

// =========================================
// 事件綁定
// =========================================
els.goalForm.addEventListener("submit", handleGenerate);

els.themeToggleBtn.addEventListener("click", () => {
    const curr = document.documentElement.getAttribute("data-theme");
    applyTheme(curr === "dark" ? "light" : "dark");
});

els.styleToggleBtn?.addEventListener("click", () => {
    const next = isClassical() ? "modern" : "classical";
    applyStyle(next);
    renderStepsPanel();
    showToast(
        next === "classical"
            ? "已切為「古文版」，此後生成之回應皆採文言文風。"
            : "已切回「白話版」。"
    );
});

document.querySelectorAll(".quick-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
        const demo = DEMO_ITEMS[Number(chip.dataset.sample)];
        if (!demo) return;
        els.goalInput.value = demo.goal;
        if (!state.history.some((h) => h.id === demo.id)) {
            state.history.unshift(normalizeItem(JSON.parse(JSON.stringify(demo))));
            saveHistory();
        }
        state.activeId = demo.id;
        renderAll();
    });
});

els.historyList.addEventListener("click", (e) => {
    const delBtn = e.target.closest("[data-delete-id]");
    if (delBtn) {
        e.stopPropagation();
        const id = delBtn.dataset.deleteId;
        state.history = state.history.filter((item) => item.id !== id);
        if (state.activeId === id) {
            state.activeId = state.history[0]?.id || null;
        }
        saveHistory();
        renderAll();
        showToast("已移除這筆紀錄");
        return;
    }

    const row = e.target.closest("[data-select-id]");
    if (row) {
        state.activeId = row.dataset.selectId;
        renderAll();
    }
});

els.stepsPanel.addEventListener("click", (e) => {
    if (e.target.closest("[data-open-settings]")) {
        openSettingsModal();
        return;
    }

    const splitBtn = e.target.closest("[data-split-step]");
    if (splitBtn) {
        handleSplitStep(Number(splitBtn.dataset.splitStep), false);
        return;
    }

    const resplitBtn = e.target.closest("[data-resplit-step]");
    if (resplitBtn) {
        handleSplitStep(Number(resplitBtn.dataset.resplitStep), true);
        return;
    }

    if (e.target.closest("[data-clear-all-stuck]")) {
        const item = getActiveItem();
        if (!item) return;
        item.steps.forEach((s) => {
            s.stuck = false;
            s.stuckReason = "";
            s.rescue = null;
            s._openStuckPanel = false;
            s._changingReason = false;
        });
        saveHistory();
        renderAll();
        showToast("已清除所有卡關標記");
        return;
    }

    const clearBtn = e.target.closest("[data-clear-stuck]");
    if (clearBtn) {
        const step = getActiveItem()?.steps?.[Number(clearBtn.dataset.clearStuck)];
        if (!step) return;
        step.stuck = false;
        step.stuckReason = "";
        step.rescue = null;
        step._openStuckPanel = false;
        step._changingReason = false;
        saveHistory();
        renderAll();
        return;
    }

    const changeReasonBtn = e.target.closest("[data-change-reason]");
    if (changeReasonBtn) {
        const step = getActiveItem()?.steps?.[Number(changeReasonBtn.dataset.changeReason)];
        if (!step) return;
        step._changingReason = true;
        step._openStuckPanel = true;
        renderStepsPanel();
        return;
    }

    const easierBtn = e.target.closest("[data-easier-idx]");
    if (easierBtn) {
        const idx = Number(easierBtn.dataset.easierIdx);
        const step = getActiveItem()?.steps?.[idx];
        if (!step || step._loadingRescue) return;
        handleGenerateRescue(idx, step.stuckReason, true);
        return;
    }

    const reasonChip = e.target.closest("[data-reason]");
    if (reasonChip) {
        const idx = Number(reasonChip.dataset.reasonIdx);
        const step = getActiveItem()?.steps?.[idx];
        if (!step || step._loadingRescue) return;
        handleGenerateRescue(idx, reasonChip.dataset.reason, false);
        return;
    }

    const toggleStuck = e.target.closest("[data-toggle-stuck]");
    if (toggleStuck) {
        const step = getActiveItem()?.steps?.[Number(toggleStuck.dataset.toggleStuck)];
        if (!step) return;
        step._openStuckPanel = !step._openStuckPanel;
        step._changingReason = false;
        renderStepsPanel();
    }
});

els.stepsPanel.addEventListener("submit", (e) => {
    const form = e.target.closest("[data-custom-form]");
    if (!form) return;
    e.preventDefault();
    const idx = Number(form.dataset.customForm);
    const input = form.querySelector("input");
    const reason = input ? input.value.trim() : "";
    handleGenerateRescue(idx, reason || "這一步現在做不到", false);
});

els.statusBtn.addEventListener("click", openSettingsModal);
els.closeSettingsBtn.addEventListener("click", closeSettingsModal);
els.settingsModal.addEventListener("click", (e) => {
    if (e.target === els.settingsModal) closeSettingsModal();
});

els.saveSettingsBtn.addEventListener("click", () => {
    state.apiKey = els.apiKeyInput.value.trim();
    state.model = els.modelInput.value.trim() || DEFAULT_CONFIG.model;
    state.proxyUrl = els.proxyUrlInput.value.trim();
    saveSettings();
    renderAll();
    closeSettingsModal();
    showToast("已儲存設定");
});

els.clearSettingsBtn.addEventListener("click", () => {
    state.apiKey = "";
    state.proxyUrl = "";
    els.apiKeyInput.value = "";
    els.proxyUrlInput.value = "";
    els.testResult.textContent = "";
    saveSettings();
    renderAll();
    showToast("已清除連線設定");
});

els.testApiBtn.addEventListener("click", async () => {
    const backup = { apiKey: state.apiKey, model: state.model, proxyUrl: state.proxyUrl };
    state.apiKey = els.apiKeyInput.value.trim();
    state.model = els.modelInput.value.trim() || DEFAULT_CONFIG.model;
    state.proxyUrl = els.proxyUrlInput.value.trim();

    if (!hasLiveAI()) {
        els.testResult.style.color = "var(--warn)";
        els.testResult.textContent = "請先輸入 API Key 或代理網址。";
        Object.assign(state, backup);
        return;
    }

    els.testResult.style.color = "var(--ink-secondary)";
    els.testResult.textContent = "測試中⋯⋯";
    try {
        await callAIForJSON('請只回傳 JSON：{"ok": true}', "modern");
        els.testResult.style.color = "var(--ok)";
        els.testResult.textContent = "✓ 連線成功，記得按右邊「儲存」。";
    } catch (err) {
        els.testResult.style.color = "var(--danger)";
        els.testResult.textContent = `✗ ${err.message}`;
    } finally {
        Object.assign(state, backup);
    }
});

// 啟動
loadPersistedState();
renderAll();