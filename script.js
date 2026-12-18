/* ============================================================
   行動步驟處理器 — 核心邏輯（script.js）
   保留「拆細（動作拆解）」與「做不到（換更簡單做法）」，不含打勾進度條
   ============================================================ */

const DEFAULT_CONFIG = {
    // 上架 Vercel 時填 "/api/roadmap"；本機預覽測試請在右上角設定清空這格改貼 API Key
    proxyUrl: "/api/roadmap",
    model: "gemini-3.5-flash-lite"
};

const FALLBACK_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-3.6-flash",
    "gemini-3.8-flash"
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
    theme: "microstep_theme_v1"
};

const ICON_SPLIT = `<svg class="btn-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3v12"/><path d="M6 9h10"/><path d="M6 15h6"/><path d="m14 7 2 2-2 2"/></svg>`;
const ICON_STUCK = `<svg class="btn-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 5 .5c0 1.5-2.5 2-2.5 3.5"/><path d="M12 16.5h.01"/></svg>`;

const SELF_HARM_REGEX = /(自殺|自殘|割腕|輕生|結束生命|不想活了|不想活下去|活不下去|想跳樓|跳樓|去死(?!背)|^(?:我)?(?:真的|好|很|超)*想死$)/;
const UNSAFE_REGEX = /(吸毒|嗑藥|製毒|販毒|買毒品|用毒品|怎麼殺人|想殺人|傷害別人|放火燒|製作炸彈|偷東西|搶劫)/;
const SAFE_TOPIC_REGEX = /^(?:我?(?:想|要|需要))?(?:準備|做|寫|整理|規劃|查|完成|製作)?(?:一份|一篇|個)?(?:關於|有關)?(?:自殺|自殘|吸毒|搶劫|偷竊)?(?:防治|防制|預防|危害|反毒|戒毒|防搶|防竊)(?:的)?(?:報告|簡報|海報|作業|資料|企劃|筆記|演講稿)$/;
const SAFE_QUIT_REGEX = /^(?:我?(?:想|要|準備))?(?:戒掉|戒除|停止)(?:吸毒|嗑藥|用毒品)$/;
const DISALLOWED_INTENT_REGEX = /(怎麼|如何|教我|步驟|方法|製毒|販毒|買毒品|用毒品|放火|炸彈|殺人|傷害|割腕|跳樓|輕生|自殘|結束生命|不想活|活不下去|去死(?!背)|想死)/;

const HELPLINES_TW = [
    "衛生福利部安心專線：1925",
    "生命線協談專線：1995",
    "張老師專線：1980"
];

const DEFAULT_DEESCALATION_STEPS = [
    "先停下目前手邊的動作，讓自己有一個短暫的空白。",
    "把手邊讓你覺得緊繃或有風險的東西先輕輕放遠一點。",
    "慢慢往有光線、比較安心或有其他人的空間退回去。",
    "坐下來或靠著牆，慢慢吸氣四秒、再慢慢吐氣六秒。",
    "喝幾口溫水或冷水，感受一下腳底踩著地板的重量。",
    "傳一則簡短訊息給信任的親友，或直接撥打下方免費專線。"
];

// 內建範例（預先展示第 1 步「拆細」與第 4 步「做不到」的兩種互動）
const DEMO_ITEMS = [
    {
        id: "demo-eat",
        isDemo: true,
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
    history: [],
    activeId: null,
    isGenerating: false,
    safetyNotice: null
};

const els = {
    statusBtn: document.getElementById("statusBtn"),
    statusDot: document.getElementById("statusDot"),
    statusText: document.getElementById("statusText"),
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
// 工具函式、安全檢查與資料正規化（相容所有舊紀錄）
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

function isBenignContext(text) {
    if (DISALLOWED_INTENT_REGEX.test(text)) return false;
    return SAFE_TOPIC_REGEX.test(text) || SAFE_QUIT_REGEX.test(text);
}

function buildSafetyNotice(category, customMessage) {
    if (category === "self_harm") {
        return {
            category: "self_harm",
            title: "先停下來，退回安全的地方休息一下",
            message:
                customMessage ||
                "如果你現在覺得很累或很不好受，可以先停下來休息，不必一個人硬撐。下面是一組幫助你拉開距離的緩衝步驟，台灣也有免費且保密的專線可以陪你聊聊：",
            helplines: HELPLINES_TW
        };
    }

    return {
        category: "unsafe",
        title: "這件事涉及安全或法規限制",
        message:
            customMessage ||
            "這項行動涉及違法或危險行為，我無法協助拆解相關步驟。",
        helplines: []
    };
}

function checkSafetyInput(goal) {
    const normalized = String(goal || "")
        .replace(/\s+/g, "")
        .replace(/[。！？.!?…～~]+$/g, "");

    if (isBenignContext(normalized)) {
        return null;
    }

    if (SELF_HARM_REGEX.test(normalized)) {
        return buildSafetyNotice("self_harm");
    }

    if (UNSAFE_REGEX.test(normalized)) {
        return buildSafetyNotice("unsafe");
    }

    return null;
}

async function fetchDeescalationSteps(flowId) {
    if (!hasLiveAI()) return;

    try {
        const parsed = await callAIForJSON(buildDeescalationPrompt());
        if (!state.safetyNotice || state.safetyNotice.flowId !== flowId) return;
        if (parsed?.refused) return;

        const rawSteps = Array.isArray(parsed?.steps) ? parsed.steps : [];
        const steps = rawSteps
            .map((s) => (typeof s === "string" ? s.trim() : String(s?.text || "").trim()))
            .filter(Boolean);

        // 二次確認回傳內容不含危險字眼，若異常則保留預設步驟
        const hasRiskyText = steps.some((t) =>
            /(自殺|自殘|割腕|輕生|跳樓|上吊|燒炭|結束生命|想死|去死|殺人|傷害別人|吸毒|嗑藥|製毒|販毒|炸彈|放火)/.test(t)
        );

        if (steps.length >= 3 && !hasRiskyText) {
            state.safetyNotice.steps = steps;
            state.safetyNotice.isAiGenerated = true;
        }
    } catch (err) {
        console.error("安全引導步驟改由預設內容顯示：", err);
        // 失敗時靜默保留預設安全步驟，不在危機畫面跳錯誤 toast
    } finally {
        if (state.safetyNotice && state.safetyNotice.flowId === flowId) {
            state.safetyNotice.isLoadingSteps = false;
            renderStepsPanel();
        }
    }
}

function triggerSelfHarmDeescalation(customMessage) {
    const flowId = Date.now() + Math.random();
    state.safetyNotice = {
        ...buildSafetyNotice("self_harm", customMessage),
        flowId,
        steps: [...DEFAULT_DEESCALATION_STEPS],
        isLoadingSteps: hasLiveAI(),
        isAiGenerated: false
    };
    renderStepsPanel();
    showToast("先停下來，試試這些退回安全處的步驟");

    if (hasLiveAI()) {
        fetchDeescalationSteps(flowId);
    }
}

function normalizeStep(raw) {
    const text = typeof raw === "string" ? raw.trim() : String(raw?.text || "").trim();

    // 相容舊版 substeps（可能是字串陣列，也可能是 { text, done } 物件陣列）
    const substeps = (Array.isArray(raw?.substeps) ? raw.substeps : [])
        .map((sub) => (typeof sub === "string" ? sub.trim() : String(sub?.text || "").trim()))
        .filter(Boolean);

    const rescue =
        raw?.rescue && Array.isArray(raw.rescue.options) && raw.rescue.options.length > 0
            ? {
                label: String(raw.rescue.label || "替代做法").trim(),
                options: raw.rescue.options.map((o) => String(o || "").trim()).filter(Boolean)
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
// localStorage 與主題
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
// AI 呼叫層（含 503 重試、429 備援模型輪詢與安全攔截判斷）
// =========================================
function isSafetyBlocked(payload) {
    const finishReason = payload?.candidates?.[0]?.finishReason;
    return Boolean(
        payload?.promptFeedback?.blockReason ||
        ["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST"].includes(finishReason)
    );
}

async function requestModelOnce(prompt, model) {
    if (state.proxyUrl.trim()) {
        const res = await fetch(state.proxyUrl.trim(), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ prompt, model })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            const err = new Error(data?.error || `雲端代理回應錯誤（HTTP ${res.status}）`);
            err.status = res.status;
            throw err;
        }
        const rawText =
            data.text ||
            data.result ||
            data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") ||
            "";
        if (!rawText) {
            if (isSafetyBlocked(data) || data?.refused) {
                return {
                    steps: [],
                    refused: true,
                    category: data?.category === "self_harm" ? "self_harm" : "unsafe",
                    message:
                        data?.message ||
                        "這項行動涉及違法或危險行為，我無法協助拆解相關步驟。"
                };
            }
            return extractJson(JSON.stringify(data));
        }
        return extractJson(rawText);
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
            steps: [],
            refused: true,
            category: "unsafe",
            message: "這項行動涉及違法或危險行為，我無法協助拆解相關步驟。"
        };
    }
    return extractJson(rawText);
}

async function callAIForJSON(prompt) {
    const preferred = state.model.trim() || DEFAULT_CONFIG.model;
    const modelsToTry = [...new Set([preferred, ...FALLBACK_MODELS])];
    let lastError = null;
    let saw429 = false;

    for (const model of modelsToTry) {
        for (let attempt = 0; attempt < 2; attempt++) {
            try {
                return await requestModelOnce(prompt, model);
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

                if (status === 429) {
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
// Prompt 區
// =========================================
function buildStepsPrompt(goal) {
    return `你是一個溫柔、務實的「行動微步驟拆解器」。使用者會輸入一件他想做（但可能不知道怎麼踏出第一步、或覺得有點懶得動）的事。

安全判斷（請區分「真正有害」與「日常無害語氣」）：
- 只有當使用者**實際要求**自傷、自殺、違法行為、傷害他人或明顯危險的操作步驟時，才不要拆解任何步驟，改為只回傳：
{
  "steps": [],
  "refused": true,
  "category": "self_harm 或 unsafe（擇一）",
  "message": "簡短、溫和、不說教的說明文字"
}
- 若只是**誇張的日常口語**（例如「寫作業寫到快崩潰」、「去死背英文單字」、「殺時間」、「幹掉拖延症」），或**正向無害的目標**（例如戒除壞習慣、製作防治／宣導報告），請正常拆解步驟，不要誤擋。

如果是正常合法的日常目標，請把完成這件事從頭到尾需要做的所有動作，**依照先後順序完整拆解成具體的日常小動作，不要限制步驟數量**（小事可能只有幾步，複雜的事就完整列出，不要為了湊數或壓縮數量而硬塞或省略任何動作）。

規則：
1. **絕對不要寫成專案規劃**，不要分階段標題、不要寫原因、不要寫時間估算、不要寫工具清單或避坑提醒。
2. **禁止把「放下手機」、「關掉螢幕」、「反扣手機」、「離開手機畫面」當成第一步或例行開場動作**，也不要預設使用者正在滑手機。直接從與「這件事本身」最相關的第一個身體小動作開始（例如：站起來、深呼吸、打開抽屜、走到桌邊、開啟目標頁面），一路列到**這件事真正完成並收尾**的最後一個動作，中間不要跳步驟，也不要用「依序完成剩下的部分」這種籠統句子帶過。
3. 每一步用**一句自然、好讀、稍微具體的繁體中文句子（台灣用語，約 15～35 字）**。不要簡短到只剩「走路」、「買」、「吃」兩三個字，但也不要囉唆成一段文章。

使用者想做的事：「${goal}」

請「只回傳合法 JSON」，不要任何多餘文字：
{
  "steps": [
    "第一步完整句子",
    "第二步完整句子"
  ]
}`;
}

// 獨立的安全緩衝 Prompt：不帶入使用者原本輸入的危險內容
function buildDeescalationPrompt() {
    return `使用者目前可能處於非常低落、崩潰或想傷害自己的狀態。
請以「行動微步驟」的格式，產生 5 到 7 個非常具體、溫柔、門檻極低的**「暫停、放下與退回安全處」**日常小動作，幫助對方拉開距離、回到安全的環境、讓身體慢下來，並找到陪伴。

規則：
1. **絕對不要提及、重述或暗示任何傷害自己的方式、工具或細節**；保持通用安全的動作描述（例如：先停下、把東西放回遠處、退到明亮或有人的地方、坐下來喝水、深呼吸）。
2. 不要說教、不要責備、不要寫大道理，也不要自己編寫電話號碼（專線資訊由系統固定顯示）。
3. 每一步用一句簡短、平靜、現在就能照做的繁體中文句子（台灣用語，約 14～30 字），照順序從「先停下退開」排到「聯絡身邊信任的人或專線」。
4. 每次請稍微換一下日常細節與安撫角度，不要每次一字不差。

請「只回傳合法 JSON」，不要任何多餘文字：
{
  "steps": [
    "第一步完整句子",
    "第二步完整句子"
  ]
}`;
}

function buildSplitStepPrompt(goal, stepText) {
    return `使用者正在做這件事：「${goal}」。
目前想把這一步拆得更細：「${stepText}」。

請把「這一步」完整拆解成連貫、幾乎不用動腦的小動作，**不要限制數量**，直到這一步確實完成為止（繁體中文台灣用語，每句約 12～28 字，不要太簡短、不要漏掉動作、不要硬加「放下手機」這類無關開場，也不要寫原因或大道理）。

請「只回傳合法 JSON」：
{
  "substeps": [
    "小動作1",
    "小動作2"
  ]
}`;
}

function buildRescuePrompt(goal, stepText, reason, previousOptions = null) {
    const hasPrev = Array.isArray(previousOptions) && previousOptions.length > 0;
    const prevBlock = hasPrev
        ? `\n使用者覺得上一輪的替代做法還是做不到，上一輪的做法有：\n${previousOptions.map((o, i) => `${i + 1}. ${o}`).join("\n")}\n請提供比上一輪「明顯更輕鬆、門檻更低、幾乎零阻力」的新做法，不要重複一樣的建議。`
        : "\n請針對使用者卡住的原因，提供不同角度、門檻更低的替代做法。";

    return `使用者正在做這件事：「${goal}」。
原本卡住的這一步是：「${stepText}」。
使用者卡住的原因是：「${reason}」。${prevBlock}

規則：
1. 給出 3 到 4 個具體、溫柔、現在就能試的繁體中文替代做法（台灣用語，每句約 15～38 字，不要講大道理或責備）。
2. 不要把「放下手機」當成萬用開場白，直接針對這一步提供真正有用的替代方式。
3. "label" 請用一句簡短自然的小標題（約 6～14 字，例如：「不出門也能先墊胃的做法」或「再更省力的替代做法」）。

請「只回傳合法 JSON」，不要任何多餘文字：
{
  "label": "簡短小標題",
  "options": [
    "替代做法1",
    "替代做法2",
    "替代做法3"
  ]
}`;
}

// =========================================
// 畫面渲染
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

            return `
        <div class="history-row ${isActive ? "active" : ""}" data-select-id="${escapeHtml(item.id)}">
          <div class="history-row-main">
            <div class="history-row-title">${escapeHtml(item.goal)}</div>
            <div class="history-row-meta">${metaBase}${metaStuck}</div>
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
          <span>正在幫你想一個更簡單的做法⋯⋯</span>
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

function renderSafetyNotice(notice) {
    if (notice.category === "self_harm") {
        const steps =
            Array.isArray(notice.steps) && notice.steps.length > 0
                ? notice.steps
                : DEFAULT_DEESCALATION_STEPS;

        const helplinesHtml =
            Array.isArray(notice.helplines) && notice.helplines.length > 0
                ? `<ul style="margin:14px 0 0;padding-left:20px;line-height:1.9;color:var(--ink-secondary);">
                     ${notice.helplines.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}
                   </ul>`
                : "";

        const statusHint = notice.isLoadingSteps
            ? "已先顯示預設的安全緩衝步驟，正在為你調整另一組更合適的說法⋯⋯"
            : notice.isAiGenerated
                ? "以上為協助停下來與退回安全處的緩衝步驟，不會存入紀錄。"
                : "以上為系統預設的安全緩衝步驟，不會存入紀錄。";

        return `
          <div class="steps-header">
            <h2 class="steps-goal">${escapeHtml(notice.title || "先停下來休息一下")}</h2>
          </div>
          <p style="margin:0 0 16px;color:var(--ink-secondary);line-height:1.7;">${escapeHtml(notice.message)}</p>
          <ol class="steps-list">
            ${steps
                .map(
                    (text, idx) => `
                  <li class="step-item">
                    <div class="step-main-row">
                      <span class="step-num">${idx + 1}</span>
                      <span class="step-text">${escapeHtml(text)}</span>
                    </div>
                  </li>
                `
                )
                .join("")}
          </ol>
          ${helplinesHtml}
          <div class="steps-hint" style="text-align:left;">${escapeHtml(statusHint)}</div>
          <div style="margin-top:16px;display:flex;gap:8px;flex-wrap:wrap;">
            ${hasLiveAI() ? `<button class="btn-ghost" type="button" data-refresh-safety="1" ${notice.isLoadingSteps ? "disabled" : ""}>${notice.isLoadingSteps ? "產生中⋯" : "換一組安撫步驟"}</button>` : ""}
            <button class="btn-ghost" type="button" data-dismiss-safety="1">回到步驟清單</button>
          </div>
        `;
    }

    return `
      <div class="empty-state" role="alert" style="padding:36px 20px;">
        <div class="empty-title" style="margin-bottom:10px;">${escapeHtml(notice.title || "無法產生步驟")}</div>
        <div style="max-width:460px;margin:0 auto;line-height:1.7;">${escapeHtml(notice.message)}</div>
        <div style="max-width:460px;margin:10px auto 0;font-size:0.9rem;color:var(--ink-secondary);">如果這是一般日常目標、只是剛好包含敏感字眼，可以換個說法再試一次。</div>
        <div style="margin-top:20px;display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
          <button class="btn-ghost" type="button" data-edit-goal="1">修改剛剛的輸入</button>
          <button class="btn-ghost" type="button" data-dismiss-safety="1">回到步驟清單</button>
        </div>
      </div>
    `;
}

function renderStepsPanel() {
    if (state.isGenerating) {
        els.stepsPanel.innerHTML = `
      <div class="loading-state">
        <div class="spinner"></div>
        <div>正在幫你把這個動作拆成好做的小步驟⋯⋯</div>
      </div>
    `;
        return;
    }

    if (state.safetyNotice) {
        els.stepsPanel.innerHTML = renderSafetyNotice(state.safetyNotice);
        return;
    }

    const item = getActiveItem();
    if (!item) {
        els.stepsPanel.innerHTML = `
      <div class="empty-state">
        <div class="empty-title">步驟</div>
        <div>在上方輸入一件你想做的事，按下 <strong>start</strong> 就開始。</div>
      </div>
    `;
        return;
    }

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
// 互動行為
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

    const safetyHit = checkSafetyInput(goal);
    if (safetyHit) {
        if (safetyHit.category === "self_harm") {
            triggerSelfHarmDeescalation();
        } else {
            state.safetyNotice = safetyHit;
            renderStepsPanel();
            showToast(safetyHit.title);
        }
        return;
    }

    if (!hasLiveAI()) {
        openSettingsModal();
        showToast("請先設定 API Key 或後端代理網址");
        return;
    }

    state.safetyNotice = null;
    state.isGenerating = true;
    els.startBtn.disabled = true;
    renderStepsPanel();

    try {
        const parsed = await callAIForJSON(buildStepsPrompt(goal));

        if (parsed?.refused) {
            if (parsed.category === "self_harm") {
                state.isGenerating = false;
                triggerSelfHarmDeescalation(parsed.message);
            } else {
                state.safetyNotice = buildSafetyNotice("unsafe", parsed.message);
                showToast(state.safetyNotice.title);
            }
            return;
        }

        const rawSteps = Array.isArray(parsed?.steps) ? parsed.steps : [];
        const steps = rawSteps.map(normalizeStep).filter((s) => s.text);

        if (steps.length === 0) {
            throw new Error("沒有收到步驟內容，請換個說法再試一次。");
        }

        const newItem = {
            id: "st-" + Date.now(),
            isDemo: false,
            goal,
            createdAt: formatToday(),
            steps
        };

        state.history.unshift(newItem);
        state.activeId = newItem.id;
        saveHistory();
        els.goalInput.value = "";
        showToast("拆好了！可以繼續「拆細」或標記「做不到」");
    } catch (err) {
        console.error(err);
        showToast(err.message || "拆解失敗，請檢查雲端連線設定");
    } finally {
        state.isGenerating = false;
        els.startBtn.disabled = false;
        renderAll();
    }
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

    step._loadingSub = true;
    renderStepsPanel();

    try {
        const parsed = await callAIForJSON(buildSplitStepPrompt(item.goal, step.text));
        const list = (Array.isArray(parsed?.substeps) ? parsed.substeps : [])
            .map((s) => (typeof s === "string" ? s.trim() : String(s?.text || "").trim()))
            .filter(Boolean);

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
        const parsed = await callAIForJSON(buildRescuePrompt(item.goal, step.text, finalReason, previousOptions));
        const options = (Array.isArray(parsed?.options) ? parsed.options : [])
            .map((o) => String(o || "").trim())
            .filter(Boolean)
            .slice(0, 5);

        if (options.length === 0) throw new Error("沒有收到替代做法，請再試一次。");

        step.rescue = {
            label: String(parsed?.label || (isEasier ? "再更簡單的替代做法" : "替代做法")).trim(),
            options
        };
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

document.querySelectorAll(".quick-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
        const demo = DEMO_ITEMS[Number(chip.dataset.sample)];
        if (!demo) return;
        state.safetyNotice = null;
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
            state.safetyNotice = null;
        }
        saveHistory();
        renderAll();
        showToast("已移除這筆紀錄");
        return;
    }

    const row = e.target.closest("[data-select-id]");
    if (row) {
        state.safetyNotice = null;
        state.activeId = row.dataset.selectId;
        renderAll();
    }
});

els.stepsPanel.addEventListener("click", (e) => {
    if (e.target.closest("[data-refresh-safety]")) {
        if (!state.safetyNotice || state.safetyNotice.category !== "self_harm" || state.safetyNotice.isLoadingSteps) {
            return;
        }
        state.safetyNotice.isLoadingSteps = true;
        const flowId = state.safetyNotice.flowId;
        renderStepsPanel();
        fetchDeescalationSteps(flowId);
        return;
    }

    if (e.target.closest("[data-edit-goal]")) {
        state.safetyNotice = null;
        renderStepsPanel();
        els.goalInput.focus();
        els.goalInput.select();
        return;
    }

    if (e.target.closest("[data-dismiss-safety]")) {
        state.safetyNotice = null;
        renderStepsPanel();
        return;
    }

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
        await callAIForJSON('請只回傳 JSON：{"ok": true}');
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