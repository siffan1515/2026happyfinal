/* ============================================================
   StepCraft — 核心邏輯（script.js）
   對應課程概念：
   - 輸入層 (Input)：表單輸入、點擊事件、Firebase 共享藍圖
   - 運算層 (Processing)：JSON 正規化、進度計算、XSS 過濾
   - 傳輸儲存層 (Network / Storage)：fetch + async/await、Gemini API、Firebase REST API、localStorage
   - 輸出層 (Output)：動態渲染步驟卡片、慶祝粒子、匯出 Markdown
   ============================================================ */

// 上架 Vercel 後，若想讓訪客免設定直接連線，可將預設網址填在這裡
const DEFAULT_CONFIG = {
    proxyUrl: "/api/roadmap",
    firebaseUrl: "", // 若有做共享牆，再填入你的 Firebase 網址
    model: "gemini-3.5-flash-lite"
};

const STORAGE_KEYS = {
    settings: "stepcraft_settings_v2",
    history: "stepcraft_history_v2",
    theme: "stepcraft_theme_v2"
};

// 內建 3 份範例藍圖（還沒設定 AI Key 也能完整操作）
const DEMO_ROADMAPS = [
    {
        id: "demo-final-project",
        isDemo: true,
        goal: "用這學期學的技術完成並上架期末網頁",
        title: "從零做出並上架一個高分期末實用網頁",
        summary: "用 HTML/CSS/JS 三層分離打造核心工具，串接 Gemini API 與 Firebase Realtime Database，最後透過 GitHub + Vercel 取得公開連結。",
        category: "程式／專題開發",
        level: "零基礎新手",
        difficulty: "入門友善",
        totalTime: "約 10～14 小時",
        createdAt: "範例藍圖",
        toolkit: ["HTML / CSS / JS 三層分離", "Gemini API", "Firebase Realtime Database", "GitHub + Vercel"],
        steps: [
            {
                phase: "階段一 · 定義問題",
                title: "寫下一句「痛點 + 解法」，決定 3 個核心功能",
                duration: "45 分鐘",
                how: "填寫這句話：「當我遇到［某個麻煩］，打開網站只要［一個動作］，就能得到［清楚結果］。」先做 3 個絕對必要的功能當作第一版，其餘創意留到上架後再加。",
                why: "專題做不完最常見的原因就是一開始想包山包海，最後卡在細節沒上架。",
                pitfall: "不要一開始就花兩小時挑字體或做登入畫面，先確認核心互動跑得通。",
                keywords: ["MVP 最小可行產品", "網頁專題 發想"],
                done: false,
                deepGuide: {
                    substeps: [
                        "列出本週生活中最煩的 3 件小事（例如：不知道怎麼開始做某件事、查工具滿滿廣告）。",
                        "畫出「輸入 → 處理 → 輸出」三個方框，確定每個步驟使用者要點哪個按鈕。",
                        "寫出你要用的至少一個外部 API（例如 Gemini API 或 Firebase）。"
                    ],
                    example: "痛點：有想做的事但不知道第一步該做什麼。\n輸入：一句目標描述。\n輸出：可打勾的步驟卡片 + 每步深入教學。",
                    check: "能不能在 15 秒內向同學講清楚「你的網站幫人省掉什麼麻煩」？可以就過關！"
                }
            },
            {
                phase: "階段二 · 三層架構",
                title: "把 index.html、style.css、script.js 分工建好",
                duration: "2 小時",
                how: "在資料夾裡拆成三個檔案：HTML 只留語意化標籤與骨架，CSS 用 :root 變數統一管理顏色與版面（Flexbox / Grid），JS 先用假資料測試 DOM 選取與點擊事件。",
                why: "結構、樣式與邏輯分開後，後面改配色或除錯都不用在幾百行程式碼裡大海撈針。",
                pitfall: "注意 HTML 裡面引入檔案的檔名大小寫要跟實際檔案完全一樣，不然 Vercel 上線會 404。",
                keywords: ["HTML CSS JS 檔案分離", "CSS Grid 排版教學"],
                done: false,
                deepGuide: null
            },
            {
                phase: "階段三 · 串接 AI",
                title: "使用 fetch() 與 async/await 串接 Gemini API",
                duration: "3 小時",
                how: "送出目標文字給 Gemini API，要求回傳固定欄位的 JSON 格式，再用 try/catch 做好載入中與失敗時的白話提示。如果要公開給全班用，記得加上 Vercel Serverless 代理藏住 API Key。",
                why: "透過 API 讓網頁真的能動態解決不同問題，而不只是展示寫死的靜態內容。",
                pitfall: "千萬別把自己的 API Key 直接寫死在要 push 到公開 GitHub 的 script.js 裡！",
                keywords: ["fetch async await 教學", "Vercel 環境變數 隱藏 API Key"],
                done: false,
                deepGuide: null
            },
            {
                phase: "階段四 · 雲端同步",
                title: "接上 Firebase Realtime Database 做共享牆",
                duration: "2 小時",
                how: "在 Firebase Console 建立 Realtime Database，透過 REST API（網址後面接 /roadmaps.json）讀取或 POST 大家建立的藍圖。同時用 localStorage 存好個人打勾進度。",
                why: "加上即時雲端資料庫後，同學之間就能彼此看到對方產生出來的實用步驟，互動感大幅提升。",
                pitfall: "測試階段讀寫規則要先設好，期末打完分數記得照老師通知關閉或改成限制寫入。",
                keywords: ["Firebase Realtime Database REST API", "localStorage 教學"],
                done: false,
                deepGuide: null
            },
            {
                phase: "階段五 · 正式上架",
                title: "推上 GitHub 並部署 Vercel，用手機實測一次",
                duration: "1 小時",
                how: "建立 GitHub Repository 上傳專案，進到 Vercel 匯入並部署。完成後用「無痕視窗」和「手機」打開公開 HTTPS 網址，從輸入、產生、打勾到分享全部走過一遍。",
                why: "評分時老師點的是公開連結，自己電腦能跑不等於別人手機打開也能跑。",
                pitfall: "若有在 Vercel 設定環境變數（GEMINI_API_KEY），記得按一次 Redeploy 才會生效。",
                keywords: ["GitHub Vercel 部署教學", "RWD 手機版 檢查"],
                done: false,
                deepGuide: null
            }
        ]
    },
    {
        id: "demo-guitar",
        isDemo: true,
        goal: "30 天學會用吉他自彈自唱第一首歌",
        title: "30 天從零突破：用吉他自彈自唱完整一首歌",
        summary: "不從枯燥樂理硬啃，直接鎖定一首「四個開放和弦」就能彈完的愛歌，用每日 20 分鐘高頻短練習練出換和弦肌肉記憶。",
        category: "技能學習",
        level: "零基礎新手",
        difficulty: "持續練習",
        totalTime: "每天 20 分鐘 × 30 天",
        createdAt: "範例藍圖",
        toolkit: ["木吉他（確認弦距別太高）", "調音器 App", "節拍器 App", "4 和弦歌曲譜"],
        steps: [
            {
                phase: "第 1–3 天",
                title: "正確調音與學會左右手放鬆姿勢",
                duration: "每天 15 分鐘",
                how: "下載調音器 App，每天彈之前先把 6 條弦調成 E-A-D-G-B-E。練習拇指貼琴頸後方、指尖垂直壓弦，貼近琴格鐵條右側。",
                why: "音不準會讓耳朵記錯聲音，姿勢不對容易讓手指起泡或手腕痠痛而放棄。",
                pitfall: "剛開始壓弦會痛完全正常，拆成兩次 10 分鐘比一次硬撐 1 小時有效。",
                keywords: ["吉他 調音 教學", "吉他 基礎手型"],
                done: false,
                deepGuide: null
            },
            {
                phase: "第 4–12 天",
                title: "專攻 4 個萬用和弦：C、G、Am、Em",
                duration: "每天 20 分鐘",
                how: "先確認每個和弦單獨撥每條弦都有響，再計時 60 秒在 C ↔ G 或 Am ↔ G 來回切換，每天記錄次數並試著多加 2 次。",
                why: "流行歌很大比例都用這組和弦進行組成，練熟就能直接解鎖好幾十首歌。",
                pitfall: "換和弦別一指一指慢慢找，練習整隻手像印章一樣同時落到定位。",
                keywords: ["吉他 新手 四和弦", "換和弦 練習技巧"],
                done: false,
                deepGuide: null
            },
            {
                phase: "第 13–22 天",
                title: "加入右手節奏，跟著節拍器穩定刷下去",
                duration: "每天 20 分鐘",
                how: "從每小節「下－下－下－下」開始，穩了再升級成抒情刷法（下－下上－上下上）。左手還沒完全按好時，右手絕對不要停！",
                why: "聽眾最在意的是拍子有沒有穩，偶爾一聲沒按響其實不太明顯。",
                pitfall: "換和弦就停下來等左手是最難改的壞習慣，寧可先放慢到 60 BPM。",
                keywords: ["吉他 新手 刷法 節拍器", "自彈自唱 對拍"],
                done: false,
                deepGuide: null
            },
            {
                phase: "第 23–30 天",
                title: "對齊副歌進唱點，錄下一支完整試唱影片",
                duration: "每天 25 分鐘",
                how: "先不彈琴只哼唱拍拍子，接著每小節刷一下邊唱，最後套回刷法並用手機錄影回放檢查。",
                why: "錄影能幫你立刻聽出拍子或換氣飄掉的地方，也最有成就感。",
                pitfall: "不要第一天就硬追原曲速度，降 Key 或放慢一點唱反而最自然。",
                keywords: ["吉他 自彈自唱 節奏分開", "手機 錄吉他 教學"],
                done: false,
                deepGuide: null
            }
        ]
    },
    {
        id: "demo-save-100k",
        isDemo: true,
        goal: "開始記帳並存到人生第一個 10 萬元",
        title: "無痛記帳與自動化儲蓄：存到第一個 10 萬元",
        summary: "捨棄記到 1 塊錢的痛苦細節，改用「先存再花 + 三帳戶法」，把存錢變成不用靠意志力的系統。",
        category: "生活規劃",
        level: "零基礎新手",
        difficulty: "容易堅持",
        totalTime: "設定 1 小時＋每週 5 分鐘",
        createdAt: "範例藍圖",
        toolkit: ["獨立儲蓄帳戶", "雲端發票載具", "簡易記帳工具"],
        steps: [
            {
                phase: "第 1 步 · 盤點現況",
                title: "找出上個月的「固定開銷」與漏財點",
                duration: "30 分鐘",
                how: "打開網銀明細與發票載具，分成三堆：① 房租學費等必要固定支出、② 吃喝交通變動支出、③ 訂閱制或衝動消費。",
                why: "先看清楚每月實際能存多少，訂出來的目標才不會第三週就放棄。",
                pitfall: "不用因為看到上個月亂花錢自責，盤點的目的只是把焦點對準現況。",
                keywords: ["記帳 分類 新手", "固定支出 變動支出"],
                done: false,
                deepGuide: null
            },
            {
                phase: "第 2 步 · 自動轉帳",
                title: "建立「只進不出」儲蓄帳戶並設自動轉帳",
                duration: "20 分鐘",
                how: "拿到薪水或生活費隔天，自動轉固定金額到獨立帳戶，不綁行動支付。金額可抓「100,000 ÷ 預計達成月數」。",
                why: "「收入 − 儲蓄 ＝ 支出」永遠比「花剩才存」成功率高很多。",
                pitfall: "別一開始就硬存 80%，抓一個稍微有感但不至於天天啃吐司的比例。",
                keywords: ["先存再花 自動儲蓄", "三帳戶 理財法"],
                done: false,
                deepGuide: null
            },
            {
                phase: "第 3 步 · 減法記帳",
                title: "改記「每週生活費餘額」取代逐筆瑣碎記帳",
                duration: "每週 5 分鐘",
                how: "把每月娛樂與餐飲預算除以 4，每週日看一眼剩多少，不用再糾結早餐那顆茶葉蛋怎麼分類。",
                why: "大多數人放棄記帳都是因為漏記兩天就整本擺爛，抓大放小才能持久。",
                pitfall: "偶發的大筆聚餐或旅遊記得先另外預留特別預算，別混在一起記。",
                keywords: ["無痛記帳 方法", "信封理財法"],
                done: false,
                deepGuide: null
            },
            {
                phase: "第 4 步 · 里程碑加速",
                title: "拆成 1 萬、3 萬、6 萬、10 萬四個小關卡",
                duration: "每月 10 分鐘",
                how: "每破一關就在紀錄上打勾，有打工獎金、退稅或二手收入時，直接撥一半進儲蓄帳戶加速。",
                why: "10 萬聽起來很遙遠，但「再存 3,000 就破 3 萬」會讓人更有動力。",
                pitfall: "存到第一筆緊急預備金之前，不要急著把全部存款丟進高波動投資。",
                keywords: ["存到第一個十萬", "緊急預備金 怎麼存"],
                done: false,
                deepGuide: null
            }
        ]
    }
];

// 集中管理網頁狀態（State）
const state = {
    apiKey: "",
    model: DEFAULT_CONFIG.model,
    proxyUrl: DEFAULT_CONFIG.proxyUrl,
    firebaseUrl: DEFAULT_CONFIG.firebaseUrl,
    history: [],
    sharedList: [],
    sidebarTab: "history", // "history" | "shared"
    activeId: null,
    viewingSharedId: null,
    isGenerating: false,
    isLoadingShared: false,
    sharedError: "",
    loadingStep: 0,
    pendingDeleteId: null
};

// 互動步驟 1：找到目標（選取 DOM 元素）
const els = {
    goalInput: document.getElementById("goalInput"),
    levelSelect: document.getElementById("levelSelect"),
    timeSelect: document.getElementById("timeSelect"),
    categorySelect: document.getElementById("categorySelect"),
    generateBtn: document.getElementById("generateBtn"),
    tabHistoryBtn: document.getElementById("tabHistoryBtn"),
    tabSharedBtn: document.getElementById("tabSharedBtn"),
    historyCount: document.getElementById("historyCount"),
    sharedCount: document.getElementById("sharedCount"),
    sharedToolbar: document.getElementById("sharedToolbar"),
    refreshSharedBtn: document.getElementById("refreshSharedBtn"),
    historyList: document.getElementById("historyList"),
    mainPanel: document.getElementById("mainPanel"),
    statusDot: document.getElementById("statusDot"),
    statusText: document.getElementById("statusText"),
    openSettingsBtn: document.getElementById("openSettingsBtn"),
    closeSettingsBtn: document.getElementById("closeSettingsBtn"),
    settingsModal: document.getElementById("settingsModal"),
    apiKeyInput: document.getElementById("apiKeyInput"),
    modelInput: document.getElementById("modelInput"),
    proxyUrlInput: document.getElementById("proxyUrlInput"),
    firebaseUrlInput: document.getElementById("firebaseUrlInput"),
    saveSettingsBtn: document.getElementById("saveSettingsBtn"),
    clearKeyBtn: document.getElementById("clearKeyBtn"),
    testApiBtn: document.getElementById("testApiBtn"),
    testResult: document.getElementById("testResult"),
    themeToggleBtn: document.getElementById("themeToggleBtn"),
    themeIcon: document.getElementById("themeIcon"),
    confirmModal: document.getElementById("confirmModal"),
    cancelDeleteBtn: document.getElementById("cancelDeleteBtn"),
    confirmDeleteBtn: document.getElementById("confirmDeleteBtn"),
    toast: document.getElementById("toast"),
    homeLink: document.getElementById("homeLink"),
    confettiCanvas: document.getElementById("confettiCanvas")
};

// =========================================
// 工具函式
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
    toastTimer = setTimeout(() => els.toast.classList.remove("show"), 2700);
}

function getCleanFirebaseBase() {
    const raw = state.firebaseUrl.trim().replace(/\/+$/, "").replace(/\.json$/i, "");
    if (!raw || !raw.startsWith("https://")) return "";
    return raw;
}

function hasLiveAI() {
    return Boolean(state.proxyUrl.trim() || state.apiKey.trim());
}

function getActiveView() {
    if (state.viewingSharedId) {
        const shared = state.sharedList.find((item) => item.id === state.viewingSharedId) || null;
        if (shared) return { item: shared, isSharedView: true };
    }
    const local = state.history.find((item) => item.id === state.activeId) || null;
    return { item: local, isSharedView: false };
}

function getProgress(roadmap) {
    if (!roadmap || !Array.isArray(roadmap.steps) || roadmap.steps.length === 0) {
        return { done: 0, total: 0, pct: 0 };
    }
    const done = roadmap.steps.filter((s) => Boolean(s.done)).length;
    const total = roadmap.steps.length;
    return { done, total, pct: Math.round((done / total) * 100) };
}

function formatToday() {
    const d = new Date();
    return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}`;
}

function extractJson(rawText) {
    const cleaned = String(rawText || "").trim();
    if (!cleaned) throw new Error("AI 回傳內容為空，請再試一次。");
    try {
        return JSON.parse(cleaned);
    } catch (_) { }

    const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch && fenceMatch[1]) {
        try {
            return JSON.parse(fenceMatch[1].trim());
        } catch (_) { }
    }

    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
        try {
            return JSON.parse(cleaned.slice(start, end + 1));
        } catch (_) { }
    }

    throw new Error("AI 回傳格式無法解析為 JSON，請重新產生一次。");
}

function normalizeSteps(rawSteps) {
    const list = Array.isArray(rawSteps) ? rawSteps : [];
    return list.slice(0, 10).map((s, idx) => ({
        phase: String(s?.phase || `步驟 ${idx + 1}`),
        title: String(s?.title || `完成第 ${idx + 1} 個階段`),
        duration: String(s?.duration || "30～60 分鐘"),
        how: String(s?.how || ""),
        why: String(s?.why || "確保後續步驟能順利銜接。"),
        pitfall: String(s?.pitfall || "避免一次跳過基礎確認，小步測試最穩。"),
        keywords: Array.isArray(s?.keywords) ? s.keywords.slice(0, 3).map(String) : [],
        done: Boolean(s?.done),
        deepGuide:
            s?.deepGuide && typeof s.deepGuide === "object"
                ? {
                    substeps: Array.isArray(s.deepGuide.substeps) ? s.deepGuide.substeps.map(String) : [],
                    example: String(s.deepGuide.example || ""),
                    check: String(s.deepGuide.check || "")
                }
                : null
    }));
}

function normalizeRoadmap(parsed, meta) {
    const steps = normalizeSteps(parsed.steps);
    if (steps.length === 0) {
        throw new Error("AI 沒有回傳任何步驟，請換個說法再試一次。");
    }

    return {
        id: meta.id || "rm-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
        isDemo: Boolean(meta.isDemo),
        goal: String(parsed.goal || meta.goal || ""),
        title: String(parsed.title || meta.goal || "未命名藍圖").slice(0, 60),
        summary: String(parsed.summary || "照著以下步驟循序推進，完成這項目標。"),
        category: String(parsed.category || meta.category || "未分類"),
        level: String(parsed.level || meta.level || ""),
        difficulty: String(parsed.difficulty || "循序漸進"),
        totalTime: String(parsed.totalTime || "依個人步調調整"),
        createdAt: String(parsed.createdAt || meta.createdAt || formatToday()),
        sharedAt: Number(parsed.sharedAt || 0),
        toolkit: Array.isArray(parsed.toolkit) ? parsed.toolkit.slice(0, 8).map(String) : [],
        steps: steps.map((s) => ({ ...s, done: Boolean(meta.keepDone ? s.done : false) }))
    };
}

// 輕量級慶祝粒子效果
function launchConfetti() {
    const canvas = els.confettiCanvas;
    const ctx = canvas.getContext("2d");
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const colors = ["#0f766e", "#14b8a6", "#f59e0b", "#e11d48", "#3b82f6", "#10b981"];
    const particles = Array.from({ length: 90 }, () => ({
        x: canvas.width / 2 + (Math.random() - 0.5) * 180,
        y: canvas.height * 0.35,
        vx: (Math.random() - 0.5) * 11,
        vy: Math.random() * -10 - 4,
        size: Math.random() * 6 + 4,
        color: colors[Math.floor(Math.random() * colors.length)],
        rotation: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.25,
        life: 1
    }));

    function tick() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        let alive = false;
        for (const p of particles) {
            p.x += p.vx;
            p.y += p.vy;
            p.vy += 0.26;
            p.rotation += p.vr;
            p.life -= 0.014;
            if (p.life > 0) {
                alive = true;
                ctx.save();
                ctx.globalAlpha = Math.max(0, p.life);
                ctx.translate(p.x, p.y);
                ctx.rotate(p.rotation);
                ctx.fillStyle = p.color;
                ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
                ctx.restore();
            }
        }
        if (alive) {
            requestAnimationFrame(tick);
        } else {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
    }
    tick();
}

// =========================================
// localStorage 與主題
// =========================================
function loadPersistedState() {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.settings) || "{}");
        if (typeof saved.apiKey === "string") state.apiKey = saved.apiKey;
        if (typeof saved.model === "string" && saved.model.trim()) state.model = saved.model.trim();
        if (typeof saved.proxyUrl === "string" && saved.proxyUrl.trim()) state.proxyUrl = saved.proxyUrl.trim();
        if (typeof saved.firebaseUrl === "string" && saved.firebaseUrl.trim()) state.firebaseUrl = saved.firebaseUrl.trim();
    } catch (_) { }

    try {
        const savedHistory = JSON.parse(localStorage.getItem(STORAGE_KEYS.history) || "null");
        if (Array.isArray(savedHistory) && savedHistory.length > 0) {
            state.history = savedHistory;
        } else {
            state.history = JSON.parse(JSON.stringify(DEMO_ROADMAPS));
        }
    } catch (_) {
        state.history = JSON.parse(JSON.stringify(DEMO_ROADMAPS));
    }

    state.activeId = state.history[0]?.id || null;

    try {
        const savedTheme = localStorage.getItem(STORAGE_KEYS.theme);
        if (savedTheme === "dark" || savedTheme === "light") applyTheme(savedTheme);
    } catch (_) { }
}

function saveSettings() {
    try {
        localStorage.setItem(
            STORAGE_KEYS.settings,
            JSON.stringify({
                apiKey: state.apiKey,
                model: state.model,
                proxyUrl: state.proxyUrl,
                firebaseUrl: state.firebaseUrl
            })
        );
    } catch (_) { }
}

function saveHistory() {
    try {
        // 儲存前移除暫時性 UI 狀態
        const clean = state.history.map((item) => ({
            ...item,
            steps: item.steps.map(({ _expanded, _loadingDeep, ...rest }) => rest)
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
    const fbReady = Boolean(getCleanFirebaseBase());
    if (state.proxyUrl.trim()) {
        els.statusDot.classList.add("proxy");
        els.statusText.textContent = fbReady ? "代理 AI + Firebase 已連線" : "雲端代理 AI 已連線";
    } else if (state.apiKey.trim()) {
        els.statusDot.classList.add("connected");
        els.statusText.textContent = fbReady ? "Gemini + Firebase 已連線" : "Gemini API 已連線";
    } else {
        els.statusText.textContent = fbReady ? "展示模式（Firebase 已連線）" : "展示模式（點此設定）";
    }
}

// =========================================
// 外部 API 層：Gemini AI + Firebase Realtime DB
// =========================================
async function callAIForJSON(prompt) {
    const model = state.model.trim() || DEFAULT_CONFIG.model;

    if (state.proxyUrl.trim()) {
        const res = await fetch(state.proxyUrl.trim(), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ prompt, model, jsonMode: true })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            throw new Error(data?.error || `後端代理伺服器回應錯誤（HTTP ${res.status}）`);
        }
        const text =
            data.text ||
            data.result ||
            data?.candidates?.[0]?.content?.parts?.[0]?.text ||
            JSON.stringify(data);
        return extractJson(text);
    }

    if (!state.apiKey.trim()) {
        throw new Error("尚未設定 API Key");
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const res = await fetch(endpoint, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": state.apiKey.trim()
        },
        body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: {
                temperature: 0.7,
                responseMimeType: "application/json"
            }
        })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        throw new Error(`Gemini API 呼叫失敗：${data?.error?.message || "HTTP " + res.status}`);
    }

    const rawText = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
    return extractJson(rawText);
}

// Firebase Realtime Database：讀取共享目標牆
async function fetchSharedRoadmaps(showFeedback = false) {
    const base = getCleanFirebaseBase();
    if (!base) {
        state.sharedList = [];
        state.sharedError = "";
        renderSidebar();
        return;
    }

    state.isLoadingShared = true;
    state.sharedError = "";
    renderSidebar();

    try {
        const res = await fetch(`${base}/roadmaps.json`);
        if (!res.ok) {
            throw new Error(`無法讀取資料庫（HTTP ${res.status}），請檢查 Firebase 讀寫規則`);
        }
        const raw = await res.json();
        if (!raw || typeof raw !== "object") {
            state.sharedList = [];
        } else {
            state.sharedList = Object.entries(raw)
                .filter(([, val]) => val && typeof val === "object" && Array.isArray(val.steps))
                .map(([key, val]) =>
                    normalizeRoadmap(val, { id: "fb-" + key, keepDone: false })
                )
                .sort((a, b) => (b.sharedAt || 0) - (a.sharedAt || 0))
                .slice(0, 30);
        }
        if (showFeedback) showToast("已更新 Firebase 共享目標牆");
    } catch (err) {
        console.error(err);
        state.sharedError = err.message || "讀取共享牆失敗";
        if (showFeedback) showToast(state.sharedError);
    } finally {
        state.isLoadingShared = false;
        renderSidebar();
        if (state.viewingSharedId) renderMainPanel();
    }
}

// Firebase Realtime Database：發佈藍圖到共享目標牆
async function shareRoadmapToFirebase(roadmap) {
    const base = getCleanFirebaseBase();
    if (!base) {
        openSettingsModal();
        showToast("請先在設定貼上 Firebase Realtime Database 網址！");
        return;
    }

    const payload = {
        goal: roadmap.goal,
        title: roadmap.title,
        summary: roadmap.summary,
        category: roadmap.category,
        level: roadmap.level,
        difficulty: roadmap.difficulty,
        totalTime: roadmap.totalTime,
        toolkit: roadmap.toolkit || [],
        createdAt: formatToday(),
        sharedAt: Date.now(),
        steps: roadmap.steps.map(({ _expanded, _loadingDeep, done, ...rest }) => ({
            ...rest,
            done: false
        }))
    };

    try {
        const res = await fetch(`${base}/roadmaps.json`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });
        if (!res.ok) {
            throw new Error(`發佈失敗（HTTP ${res.status}），請檢查 Firebase 寫入規則`);
        }
        showToast("已發佈到 Firebase 共享目標牆！");
        await fetchSharedRoadmaps(false);
    } catch (err) {
        console.error(err);
        showToast(err.message || "發佈失敗");
    }
}

function buildRoadmapPrompt(goal, level, timeBudget, category) {
    return `你是一位務實、擅長拆解與教學的行動教練。請用繁體中文（台灣習慣用語），將使用者的目標拆解成清晰、照著做就能完成的行動藍圖。

使用者輸入：
- 目標：${goal}
- 目前程度：${level}
- 每週可用時間：${timeBudget}
- 領域偏好：${category}

請「只回傳合法 JSON」，不要包含額外說明文字或 Markdown 標記，結構必須完全符合：
{
  "title": "清楚有感的藍圖標題（20字內）",
  "summary": "一句到兩句摘要策略與終點成果（70字內）",
  "category": "分類名稱（例如：程式開發／技能學習／生活規劃／創作）",
  "difficulty": "入門友善 | 循序漸進 | 具挑戰性",
  "totalTime": "預估總耗時（例如：約 3 週／每天 30 分鐘）",
  "toolkit": ["事前準備工具或資源1", "工具2", "工具3"],
  "steps": [
    {
      "phase": "階段標記（例如：階段一 · 啟動準備）",
      "title": "具體行動標題（動詞開頭）",
      "duration": "預估時間（例如：30 分鐘）",
      "how": "詳細且具體地教使用者『這一步到底怎麼做』（約60-140字）",
      "why": "為什麼要先做這步（約25-50字）",
      "pitfall": "新手最容易踩的坑或避雷提醒（約25-50字）",
      "keywords": ["適合丟去搜尋的精準關鍵字1", "關鍵字2"]
    }
  ]
}

要求：產生 5 到 7 個循序漸進、可立即執行的步驟，符合「${level}」的起點與「${timeBudget}」的節奏。`;
}

function buildDeepDivePrompt(roadmap, step) {
    return `你是一位耐心手把手教學的導師。請針對以下行動藍圖中的「其中一步」提供更深入的執行教學（繁體中文、台灣習慣用語）。

整體目標：${roadmap.goal}
使用者程度：${roadmap.level || "一般"}
目前步驟：${step.title}
原本說明：${step.how}

請「只回傳合法 JSON」，格式如下：
{
  "substeps": [
    "可照著點擊或執行的具體小動作1",
    "具體小動作2",
    "具體小動作3",
    "具體小動作4"
  ],
  "example": "提供一個可直接套用或參考的範例、模板、草稿",
  "check": "一句自我檢查標準：做到什麼程度就算完成這一步？"
}`;
}

// =========================================
// 畫面渲染（Output 層）
// =========================================
function renderSidebar() {
    els.historyCount.textContent = state.history.length;
    els.sharedCount.textContent = state.sharedList.length;

    const isSharedTab = state.sidebarTab === "shared";
    els.tabHistoryBtn.classList.toggle("active", !isSharedTab);
    els.tabHistoryBtn.setAttribute("aria-selected", String(!isSharedTab));
    els.tabSharedBtn.classList.toggle("active", isSharedTab);
    els.tabSharedBtn.setAttribute("aria-selected", String(isSharedTab));
    els.sharedToolbar.classList.toggle("is-hidden", !isSharedTab);

    if (!isSharedTab) {
        if (state.history.length === 0) {
            els.historyList.innerHTML = `<div class="sidebar-empty">還沒有紀錄，在上方輸入第一個目標吧！</div>`;
            return;
        }

        els.historyList.innerHTML = state.history
            .map((item) => {
                const { done, total, pct } = getProgress(item);
                const isActive = !state.viewingSharedId && item.id === state.activeId;
                return `
          <button class="history-item ${isActive ? "active" : ""}" type="button" data-select-id="${escapeHtml(item.id)}">
            <div class="history-item-title">${escapeHtml(item.title)}</div>
            <div class="history-item-meta">
              <span>${escapeHtml(item.isDemo ? "範例" : item.createdAt)}</span>
              <span>${done}/${total} (${pct}%)</span>
            </div>
            <div class="history-mini-bar">
              <div style="width:${pct}%"></div>
            </div>
          </button>
        `;
            })
            .join("");
        return;
    }

    // 共享目標牆分頁
    if (!getCleanFirebaseBase()) {
        els.historyList.innerHTML = `
      <div class="sidebar-empty">
        尚未設定 Firebase Realtime Database 網址。<br />
        <button class="btn-ghost" type="button" data-open-settings="1">開啟設定</button>
      </div>
    `;
        return;
    }

    if (state.isLoadingShared) {
        els.historyList.innerHTML = `<div class="sidebar-empty">正在從 Firebase 讀取共享藍圖⋯⋯</div>`;
        return;
    }

    if (state.sharedError) {
        els.historyList.innerHTML = `<div class="sidebar-empty">${escapeHtml(state.sharedError)}</div>`;
        return;
    }

    if (state.sharedList.length === 0) {
        els.historyList.innerHTML = `<div class="sidebar-empty">目前共享牆還沒有藍圖，點擊「發佈到共享牆」成為第一個分享的人吧！</div>`;
        return;
    }

    els.historyList.innerHTML = state.sharedList
        .map((item) => {
            const isActive = state.viewingSharedId === item.id;
            return `
        <button class="history-item ${isActive ? "active" : ""}" type="button" data-select-shared="${escapeHtml(item.id)}">
          <div class="history-item-title">${escapeHtml(item.title)}</div>
          <div class="history-item-meta">
            <span>${escapeHtml(item.category)}</span>
            <span>${item.steps.length} 步驟</span>
          </div>
        </button>
      `;
        })
        .join("");
}

function renderLoading() {
    const stages = [
        "1. 理解目標範圍與你的起點⋯⋯",
        "2. 拆解執行階段與時間估算⋯⋯",
        "3. 整理避坑提醒與工具清單⋯⋯"
    ];
    els.mainPanel.innerHTML = `
    <div class="card loading-card">
      <div class="spinner-ring"></div>
      <h3 class="loading-title">AI 正在幫你規劃行動藍圖</h3>
      <div class="loading-steps">
        ${stages.map((label, i) => `<span class="${i === state.loadingStep ? "active" : ""}">${i < state.loadingStep ? "✓ " : i === state.loadingStep ? "→ " : "· "}${escapeHtml(label)}</span>`).join("")}
      </div>
    </div>
  `;
}

function renderDeepPanel(guide) {
    if (!guide) return "";
    const substeps = Array.isArray(guide.substeps) ? guide.substeps : [];
    return `
    <div class="deep-panel">
      <h4>✦ 深入教學｜照著這樣做</h4>
      ${substeps.length ? `<ul>${substeps.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ul>` : ""}
      ${guide.example ? `<div class="deep-example"><strong>參考範例：</strong>\n${escapeHtml(guide.example)}</div>` : ""}
      ${guide.check ? `<div class="deep-check">✓ 完成標準：${escapeHtml(guide.check)}</div>` : ""}
    </div>
  `;
}

function renderMainPanel() {
    if (state.isGenerating) {
        renderLoading();
        return;
    }

    const { item: roadmap, isSharedView } = getActiveView();
    if (!roadmap) {
        els.mainPanel.innerHTML = `
      <div class="card empty-state">
        <div class="empty-emoji">🧭</div>
        <h3>目前沒有開啟中的藍圖</h3>
        <p>在上方輸入一件你想完成的事，或點選範例晶片立刻開始。</p>
      </div>
    `;
        return;
    }

    const { done, total, pct } = getProgress(roadmap);

    let bannerHtml = "";
    if (isSharedView) {
        bannerHtml = `
      <div class="banner banner-info">
        <div><strong>共享目標牆預覽：</strong>複製到「我的紀錄」後，就能自由打勾追蹤進度與補充深入教學。</div>
        <button class="btn-ghost btn-accent-ghost" type="button" data-action="clone">+ 加入我的紀錄</button>
      </div>
    `;
    } else if (!hasLiveAI()) {
        bannerHtml = `
      <div class="banner banner-warn">
        <div><strong>目前為展示模式：</strong>還沒設定 Gemini AI 或後端代理，先帶你體驗完整互動；連線後即可拆解任何目標。</div>
        <button class="btn-ghost" type="button" data-open-settings="1">立即設定</button>
      </div>
    `;
    }

    const toolkitHtml =
        roadmap.toolkit && roadmap.toolkit.length
            ? `
        <div class="toolkit-section">
          <span class="toolkit-label">事前準備：</span>
          ${roadmap.toolkit.map((t) => `<span class="toolkit-pill">${escapeHtml(t)}</span>`).join("")}
        </div>
      `
            : "";

    const actionsHtml = isSharedView
        ? `
      <button class="btn-ghost btn-accent-ghost" type="button" data-action="clone">+ 加入我的紀錄</button>
      <button class="btn-ghost" type="button" data-action="copy">複製清單</button>
      <button class="btn-ghost" type="button" data-action="export">匯出 .md</button>
      <button class="btn-ghost" type="button" data-action="print">列印 / PDF</button>
    `
        : `
      <button class="btn-ghost btn-accent-ghost" type="button" data-action="share">↑ 發佈到共享牆</button>
      <button class="btn-ghost" type="button" data-action="copy">複製清單</button>
      <button class="btn-ghost" type="button" data-action="export">匯出 .md</button>
      <button class="btn-ghost" type="button" data-action="print">列印 / PDF</button>
      <button class="btn-ghost btn-danger-ghost" type="button" data-action="delete">刪除</button>
    `;

    const progressHtml = isSharedView
        ? ""
        : `
      <div class="progress-wrap">
        <div class="progress-top">
          <span class="progress-label">${pct === 100 ? "🎉 恭喜！所有步驟都已完成！" : "目前執行進度"}</span>
          <span class="progress-stats">${done} / ${total} 步驟（${pct}%）</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${pct}%"></div>
        </div>
      </div>
    `;

    const stepsHtml = roadmap.steps
        .map((step, idx) => {
            const numLabel = String(idx + 1).padStart(2, "0");
            const keywordsHtml = (step.keywords || [])
                .map(
                    (kw) =>
                        `<a class="keyword-link" href="https://www.google.com/search?q=${encodeURIComponent(kw)}" target="_blank" rel="noopener noreferrer">⌕ ${escapeHtml(kw)}</a>`
                )
                .join("");

            const isExpanded = Boolean(step._expanded && step.deepGuide);
            const deepBtnLabel = step._loadingDeep
                ? "產生教學中⋯"
                : isExpanded
                    ? "收起細節"
                    : step.deepGuide
                        ? "展開深入教學"
                        : "✦ 教我這步細節";

            return `
        <article class="step-card ${!isSharedView && step.done ? "done" : ""}" data-step-index="${idx}">
          <div class="step-rail">
            <button
              class="step-check"
              type="button"
              data-toggle-step="${idx}"
              title="${isSharedView ? "加入我的紀錄後即可打勾" : "標記完成／未完成"}"
              ${isSharedView ? "disabled" : ""}
            >
              ${!isSharedView && step.done ? "✓" : numLabel}
            </button>
          </div>

          <div class="step-body">
            <div class="step-top">
              <div>
                <div class="step-phase">${escapeHtml(step.phase)}</div>
                <h3 class="step-title">${escapeHtml(step.title)}</h3>
              </div>
              <span class="step-duration">⏱ ${escapeHtml(step.duration)}</span>
            </div>

            <p class="step-how">${escapeHtml(step.how)}</p>

            <div class="step-meta-grid">
              <div class="meta-box">
                <strong>為什麼要做這步</strong>
                ${escapeHtml(step.why)}
              </div>
              <div class="meta-box pitfall">
                <strong>新手避坑提醒</strong>
                ${escapeHtml(step.pitfall)}
              </div>
            </div>

            <div class="step-footer">
              <div class="keyword-list">${keywordsHtml}</div>
              ${isSharedView
                    ? step.deepGuide
                        ? `<button class="deep-btn" type="button" data-deep-step="${idx}">${isExpanded ? "收起細節" : "展開深入教學"}</button>`
                        : ""
                    : `<button class="deep-btn" type="button" data-deep-step="${idx}" ${step._loadingDeep ? "disabled" : ""}>${deepBtnLabel}</button>`
                }
            </div>

            ${isExpanded ? renderDeepPanel(step.deepGuide) : ""}
          </div>
        </article>
      `;
        })
        .join("");

    els.mainPanel.innerHTML = `
    ${bannerHtml}

    <div class="card">
      <div class="roadmap-head">
        <div>
          <div class="roadmap-badges">
            ${isSharedView ? `<span class="tag info">☁ 共享牆</span>` : ""}
            <span class="tag accent">${escapeHtml(roadmap.category)}</span>
            <span class="tag warm">${escapeHtml(roadmap.difficulty)}</span>
            <span class="tag">⏱ ${escapeHtml(roadmap.totalTime)}</span>
            ${roadmap.level ? `<span class="tag">${escapeHtml(roadmap.level)}</span>` : ""}
          </div>
          <h2 class="roadmap-title">${escapeHtml(roadmap.title)}</h2>
          <p class="roadmap-summary">${escapeHtml(roadmap.summary)}</p>
        </div>

        <div class="roadmap-actions">${actionsHtml}</div>
      </div>

      ${progressHtml}
      ${toolkitHtml}
    </div>

    <div class="steps-wrapper">${stepsHtml}</div>
  `;
}

function renderAll() {
    updateStatusPill();
    renderSidebar();
    renderMainPanel();
}

// =========================================
// 核心互動邏輯
// =========================================
let loadingInterval = null;
async function handleGenerate() {
    const goal = els.goalInput.value.trim();
    if (!goal) {
        els.goalInput.focus();
        showToast("先輸入一件你想完成的事情吧！");
        return;
    }

    if (!hasLiveAI()) {
        openSettingsModal();
        showToast("請先設定 Gemini API Key 或後端代理網址");
        return;
    }

    const meta = {
        goal,
        level: els.levelSelect.value,
        timeBudget: els.timeSelect.value,
        category: els.categorySelect.value
    };

    state.isGenerating = true;
    state.loadingStep = 0;
    els.generateBtn.disabled = true;
    renderMainPanel();

    loadingInterval = setInterval(() => {
        if (state.loadingStep < 2) {
            state.loadingStep += 1;
            renderLoading();
        }
    }, 1500);

    try {
        const prompt = buildRoadmapPrompt(meta.goal, meta.level, meta.timeBudget, meta.category);
        const parsed = await callAIForJSON(prompt);
        const newRoadmap = normalizeRoadmap(parsed, meta);

        state.history.unshift(newRoadmap);
        state.activeId = newRoadmap.id;
        state.viewingSharedId = null;
        state.sidebarTab = "history";
        saveHistory();
        els.goalInput.value = "";
        showToast("✨ 行動藍圖已產生！");
    } catch (err) {
        console.error(err);
        showToast(err.message || "產生失敗，請檢查 AI 設定");
    } finally {
        clearInterval(loadingInterval);
        state.isGenerating = false;
        els.generateBtn.disabled = false;
        renderAll();
        els.mainPanel.scrollIntoView({ behavior: "smooth", block: "start" });
    }
}

function handleToggleStep(idx) {
    const { item: roadmap, isSharedView } = getActiveView();
    if (isSharedView || !roadmap || !roadmap.steps[idx]) return;

    const beforePct = getProgress(roadmap).pct;
    roadmap.steps[idx].done = !roadmap.steps[idx].done;
    const afterPct = getProgress(roadmap).pct;

    saveHistory();
    renderAll();

    if (beforePct < 100 && afterPct === 100) {
        launchConfetti();
        showToast("🎉 太強了！這份目標已經 100% 完成！");
    }
}

async function handleDeepDive(idx) {
    const { item: roadmap, isSharedView } = getActiveView();
    if (!roadmap || !roadmap.steps[idx]) return;
    const step = roadmap.steps[idx];

    if (step.deepGuide) {
        step._expanded = !step._expanded;
        renderMainPanel();
        return;
    }

    if (isSharedView) return;

    if (!hasLiveAI()) {
        openSettingsModal();
        showToast("設定 AI 連線後，就能針對每一步無限追問細節！");
        return;
    }

    step._loadingDeep = true;
    renderMainPanel();

    try {
        const prompt = buildDeepDivePrompt(roadmap, step);
        const parsed = await callAIForJSON(prompt);
        step.deepGuide = {
            substeps: Array.isArray(parsed.substeps) ? parsed.substeps.map(String) : [],
            example: String(parsed.example || ""),
            check: String(parsed.check || "")
        };
        step._expanded = true;
        saveHistory();
        showToast("已補充這一步的深入教學！");
    } catch (err) {
        console.error(err);
        showToast(err.message || "深入教學產生失敗");
    } finally {
        step._loadingDeep = false;
        renderMainPanel();
    }
}

function buildMarkdown(roadmap) {
    const lines = [
        `# ${roadmap.title}`,
        ``,
        `> ${roadmap.summary}`,
        ``,
        `- 目標：${roadmap.goal}`,
        `- 領域：${roadmap.category} ｜ 難度：${roadmap.difficulty} ｜ 預估時間：${roadmap.totalTime}`,
        ``
    ];
    if (roadmap.toolkit?.length) {
        lines.push(`## 事前準備`, ...roadmap.toolkit.map((t) => `- ${t}`), ``);
    }
    lines.push(`## 執行步驟`);
    roadmap.steps.forEach((s, i) => {
        lines.push(
            ``,
            `### ${s.done ? "[x]" : "[ ]"} ${i + 1}. ${s.title}（${s.duration}）`,
            `**${s.phase}**`,
            ``,
            s.how,
            ``,
            `- **為什麼要做**：${s.why}`,
            `- **避坑提醒**：${s.pitfall}`
        );
        if (s.deepGuide) {
            lines.push(``, `#### 深入教學`);
            (s.deepGuide.substeps || []).forEach((sub) => lines.push(`- ${sub}`));
            if (s.deepGuide.example) lines.push(``, `範例：${s.deepGuide.example}`);
            if (s.deepGuide.check) lines.push(``, `完成標準：${s.deepGuide.check}`);
        }
    });
    return lines.join("\n");
}

function handleAction(action) {
    const { item: roadmap, isSharedView } = getActiveView();
    if (!roadmap) return;

    if (action === "clone") {
        const cloned = normalizeRoadmap(roadmap, {
            goal: roadmap.goal,
            category: roadmap.category,
            level: roadmap.level,
            createdAt: formatToday(),
            isDemo: false,
            keepDone: false
        });
        state.history.unshift(cloned);
        state.activeId = cloned.id;
        state.viewingSharedId = null;
        state.sidebarTab = "history";
        saveHistory();
        renderAll();
        showToast("已加入我的紀錄，開始打勾挑戰吧！");
    } else if (action === "share") {
        shareRoadmapToFirebase(roadmap);
    } else if (action === "copy") {
        const text = buildMarkdown(roadmap);
        navigator.clipboard?.writeText(text).then(
            () => showToast("已複製完整步驟清單（Markdown 格式）"),
            () => showToast("瀏覽器阻擋複製，請改用匯出 .md")
        );
    } else if (action === "export") {
        const md = "\uFEFF" + buildMarkdown(roadmap);
        const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${roadmap.title.replace(/[\\/:*?"<>|]/g, "_")}.md`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        showToast("已下載 Markdown 筆記檔");
    } else if (action === "print") {
        window.print();
    } else if (action === "delete" && !isSharedView) {
        state.pendingDeleteId = roadmap.id;
        els.confirmModal.classList.add("open");
    }
}

function openSettingsModal() {
    els.apiKeyInput.value = state.apiKey;
    els.modelInput.value = state.model;
    els.proxyUrlInput.value = state.proxyUrl;
    els.firebaseUrlInput.value = state.firebaseUrl;
    els.testResult.textContent = "";
    els.settingsModal.classList.add("open");
}

function closeSettingsModal() {
    els.settingsModal.classList.remove("open");
}

// =========================================
// 互動步驟 2：等待動作（綁定事件監聽）
// =========================================
els.homeLink.addEventListener("click", (e) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: "smooth" });
});

els.themeToggleBtn.addEventListener("click", () => {
    const curr = document.documentElement.getAttribute("data-theme");
    applyTheme(curr === "dark" ? "light" : "dark");
});

els.generateBtn.addEventListener("click", handleGenerate);
els.goalInput.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") handleGenerate();
});

els.tabHistoryBtn.addEventListener("click", () => {
    state.sidebarTab = "history";
    state.viewingSharedId = null;
    renderAll();
});

els.tabSharedBtn.addEventListener("click", () => {
    state.sidebarTab = "shared";
    renderSidebar();
    if (getCleanFirebaseBase() && state.sharedList.length === 0) {
        fetchSharedRoadmaps(false);
    }
});

els.refreshSharedBtn.addEventListener("click", () => fetchSharedRoadmaps(true));

document.querySelectorAll(".sample-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
        const sample = DEMO_ROADMAPS[Number(chip.dataset.sample)];
        if (!sample) return;

        els.goalInput.value = sample.goal;
        const existing = state.history.find((h) => h.id === sample.id);
        if (!existing) {
            state.history.unshift(JSON.parse(JSON.stringify(sample)));
            saveHistory();
        }
        state.activeId = sample.id;
        state.viewingSharedId = null;
        state.sidebarTab = "history";
        renderAll();
        els.mainPanel.scrollIntoView({ behavior: "smooth", block: "start" });
    });
});

els.historyList.addEventListener("click", (e) => {
    const openSettings = e.target.closest("[data-open-settings]");
    if (openSettings) {
        openSettingsModal();
        return;
    }

    const localBtn = e.target.closest("[data-select-id]");
    if (localBtn) {
        state.activeId = localBtn.dataset.selectId;
        state.viewingSharedId = null;
        renderAll();
        if (window.innerWidth <= 920) els.mainPanel.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
    }

    const sharedBtn = e.target.closest("[data-select-shared]");
    if (sharedBtn) {
        state.viewingSharedId = sharedBtn.dataset.selectShared;
        renderAll();
        if (window.innerWidth <= 920) els.mainPanel.scrollIntoView({ behavior: "smooth", block: "start" });
    }
});

els.mainPanel.addEventListener("click", (e) => {
    const openSettings = e.target.closest("[data-open-settings]");
    if (openSettings) {
        openSettingsModal();
        return;
    }

    const toggleBtn = e.target.closest("[data-toggle-step]");
    if (toggleBtn) {
        handleToggleStep(Number(toggleBtn.dataset.toggleStep));
        return;
    }

    const deepBtn = e.target.closest("[data-deep-step]");
    if (deepBtn) {
        handleDeepDive(Number(deepBtn.dataset.deepStep));
        return;
    }

    const actionBtn = e.target.closest("[data-action]");
    if (actionBtn) handleAction(actionBtn.dataset.action);
});

els.openSettingsBtn.addEventListener("click", openSettingsModal);
els.closeSettingsBtn.addEventListener("click", closeSettingsModal);
els.settingsModal.addEventListener("click", (e) => {
    if (e.target === els.settingsModal) closeSettingsModal();
});

els.saveSettingsBtn.addEventListener("click", () => {
    state.apiKey = els.apiKeyInput.value.trim();
    state.model = els.modelInput.value.trim() || DEFAULT_CONFIG.model;
    state.proxyUrl = els.proxyUrlInput.value.trim();
    state.firebaseUrl = els.firebaseUrlInput.value.trim();
    saveSettings();
    updateStatusPill();
    renderAll();
    closeSettingsModal();
    if (getCleanFirebaseBase()) fetchSharedRoadmaps(false);
    showToast("已儲存連線設定！");
});

els.clearKeyBtn.addEventListener("click", () => {
    state.apiKey = "";
    state.proxyUrl = "";
    state.firebaseUrl = "";
    state.sharedList = [];
    els.apiKeyInput.value = "";
    els.proxyUrlInput.value = "";
    els.firebaseUrlInput.value = "";
    els.testResult.textContent = "";
    saveSettings();
    updateStatusPill();
    renderAll();
    showToast("已清除本機儲存的連線設定");
});

els.testApiBtn.addEventListener("click", async () => {
    const backup = { apiKey: state.apiKey, model: state.model, proxyUrl: state.proxyUrl };
    state.apiKey = els.apiKeyInput.value.trim();
    state.model = els.modelInput.value.trim() || DEFAULT_CONFIG.model;
    state.proxyUrl = els.proxyUrlInput.value.trim();

    if (!hasLiveAI()) {
        els.testResult.style.color = "var(--warn)";
        els.testResult.textContent = "請先輸入 Gemini API Key 或後端代理網址。";
        Object.assign(state, backup);
        return;
    }

    els.testResult.style.color = "var(--ink-secondary)";
    els.testResult.textContent = "連線測試中⋯⋯";
    try {
        const res = await callAIForJSON('請只回傳合法 JSON：{"ok": true, "message": "連線成功"}');
        els.testResult.style.color = "var(--ok)";
        els.testResult.textContent = `✓ ${res?.message || "連線成功！"} 記得按右側「儲存設定」。`;
    } catch (err) {
        els.testResult.style.color = "var(--danger)";
        els.testResult.textContent = `✗ ${err.message}`;
    } finally {
        Object.assign(state, backup);
    }
});

els.cancelDeleteBtn.addEventListener("click", () => {
    state.pendingDeleteId = null;
    els.confirmModal.classList.remove("open");
});

els.confirmModal.addEventListener("click", (e) => {
    if (e.target === els.confirmModal) {
        state.pendingDeleteId = null;
        els.confirmModal.classList.remove("open");
    }
});

els.confirmDeleteBtn.addEventListener("click", () => {
    if (state.pendingDeleteId) {
        state.history = state.history.filter((item) => item.id !== state.pendingDeleteId);
        if (state.activeId === state.pendingDeleteId) {
            state.activeId = state.history[0]?.id || null;
        }
        saveHistory();
        renderAll();
        showToast("已刪除藍圖");
    }
    state.pendingDeleteId = null;
    els.confirmModal.classList.remove("open");
});

// 初始化啟動
loadPersistedState();
renderAll();
if (getCleanFirebaseBase()) fetchSharedRoadmaps(false);