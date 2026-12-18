/* ============================================================
   行動步驟處理器 — 核心邏輯（script.js）
   把一件簡單的事拆成「從當下第一個動作開始」的一步步白話微步驟
   ============================================================ */

const DEFAULT_CONFIG = {
    // 上架 Vercel 時填 "/api/roadmap"；若只在本機預覽測試，請先在右上角設定清空這格改貼 API Key
    proxyUrl: "/api/roadmap",
    model: "gemini-3.5-flash-lite"
};

const STORAGE_KEYS = {
    settings: "microstep_settings_v1",
    history: "microstep_history_v1",
    theme: "microstep_theme_v1"
};

// 內建 3 份範例（未接 API 時也能立刻體驗拆解效果）
const DEMO_ITEMS = [
    {
        id: "demo-eat",
        isDemo: true,
        goal: "我想吃東西",
        createdAt: "範例",
        steps: [
            {
                text: "先把手機螢幕按暗，反扣放在旁邊，讓眼睛稍微離開畫面。",
                done: false,
                substeps: [
                    { text: "按一下手機側邊的電源鍵把螢幕關掉。", done: false },
                    { text: "把手機放到伸手稍微摸不到的桌子邊緣。", done: false },
                    { text: "深吸一口氣再慢慢吐掉，把注意力拉回自己肚子上。", done: false }
                ]
            },
            { text: "雙手撐一下椅子或床沿，慢慢站起來伸個懶腰。", done: false, substeps: [] },
            { text: "確認手機、錢包和鑰匙有帶齊，順便穿上鞋或拖鞋。", done: false, substeps: [] },
            { text: "打開門走出去，沿著平時熟悉的路慢慢往最近的超商或小吃店走。", done: false, substeps: [] },
            { text: "走進店裡看一圈架上或菜單，不要想太久，挑一個你現在看了想吃的。", done: false, substeps: [] },
            { text: "拿著東西去櫃檯結帳，拿到餐點後跟店員點個頭說聲謝謝。", done: false, substeps: [] },
            { text: "找個舒服的位子坐下（或提回家放桌上），把包裝和餐具拆開擺好。", done: false, substeps: [] },
            { text: "先專心把這頓飯一口一口吃完，邊吃邊喝幾口水或飲料。", done: false, substeps: [] }
        ]
    },
    {
        id: "demo-shower",
        isDemo: true,
        goal: "我想去洗澡但一直躺著",
        createdAt: "範例",
        steps: [
            { text: "先把滑到一半的影片按暫停，手機放到床尾以外的地方。", done: false, substeps: [] },
            { text: "先不要想洗澡，只要把被子掀開坐起來，雙腳踩到地板就好。", done: false, substeps: [] },
            { text: "站起來走到衣櫃或晾衣架前，抓出等一下要換的內衣褲和衣服。", done: false, substeps: [] },
            { text: "把換洗衣物和乾淨毛巾抱到浴室門外的架子上放好。", done: false, substeps: [] },
            { text: "走進浴室把熱水打開，用手試試水溫調到舒服的熱度。", done: false, substeps: [] },
            { text: "把身上的衣服脫下來丟進洗衣籃，先讓熱水沖過肩膀十秒鐘。", done: false, substeps: [] },
            { text: "依平常順手的順序把身體和頭髮洗乾淨，沖掉泡沫後關水。", done: false, substeps: [] },
            { text: "拿起毛巾把身體擦乾、換上乾淨衣服，再慢慢走回房間吹頭髮。", done: false, substeps: [] }
        ]
    },
    {
        id: "demo-desk",
        isDemo: true,
        goal: "我想整理亂掉的書桌",
        createdAt: "範例",
        steps: [
            { text: "先拿一個空塑膠袋放在腳邊，準備用來裝所有垃圾。", done: false, substeps: [] },
            { text: "掃視桌面，只挑「一看就是垃圾」的東西（衛生紙、飲料杯、廢紙）丟進袋子。", done: false, substeps: [] },
            { text: "把不屬於書桌的東西（水壺、碗盤、衣服、充電器）先移到旁邊床鋪或餐桌。", done: false, substeps: [] },
            { text: "把留下的書本和筆記本疊齊，推到桌子的同一側靠牆放好。", done: false, substeps: [] },
            { text: "拿出一張濕紙巾或抹布，把空出來的桌面擦過一遍。", done: false, substeps: [] },
            { text: "把筆筒、滑鼠和常用小物照你順手的位置放回桌面。", done: false, substeps: [] },
            { text: "最後順手把腳邊那袋垃圾綁起來，丟到垃圾桶就完成了。", done: false, substeps: [] }
        ]
    }
];

const state = {
    apiKey: "",
    model: DEFAULT_CONFIG.model,
    proxyUrl: DEFAULT_CONFIG.proxyUrl,
    history: [],
    activeId: null,
    isGenerating: false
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
    toastTimer = setTimeout(() => els.toast.classList.remove("show"), 2600);
}

function hasLiveAI() {
    return Boolean(state.proxyUrl.trim() || state.apiKey.trim());
}

function getActiveItem() {
    return state.history.find((item) => item.id === state.activeId) || null;
}

function getProgress(item) {
    const list = Array.isArray(item?.steps) ? item.steps : [];
    const total = list.length;
    const done = list.filter((s) => s.done).length;
    const pct = total ? Math.round((done / total) * 100) : 0;
    return { done, total, pct };
}

function formatToday() {
    const d = new Date();
    return `${d.getMonth() + 1}/${d.getDate()}`;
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

    throw new Error("回傳格式無法解析，請再按一次 start。");
}

// =========================================
// localStorage 與主題
// =========================================
function loadPersistedState() {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.settings) || "{}");
        if (typeof saved.apiKey === "string") state.apiKey = saved.apiKey;
        if (typeof saved.model === "string" && saved.model.trim()) state.model = saved.model.trim();
        // 允許儲存空字串，避免本機清空 proxyUrl 後重新整理又跳回 /api/roadmap
        if (typeof saved.proxyUrl === "string") state.proxyUrl = saved.proxyUrl.trim();
    } catch (_) { }

    try {
        const savedHistory = JSON.parse(localStorage.getItem(STORAGE_KEYS.history) || "null");
        if (Array.isArray(savedHistory) && savedHistory.length > 0) {
            state.history = savedHistory;
        } else {
            state.history = JSON.parse(JSON.stringify(DEMO_ITEMS));
        }
    } catch (_) {
        state.history = JSON.parse(JSON.stringify(DEMO_ITEMS));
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
            ...item,
            steps: item.steps.map(({ _loadingSub, ...rest }) => rest)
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
// AI 呼叫層（支援後端代理 /api/roadmap 與直連 Gemini API）
// =========================================
const FALLBACK_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-3.6-flash"
];

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function isOverloadError(status, message) {
    return status === 503 || /high demand|overloaded|unavailable/i.test(String(message || ""));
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
    return extractJson(rawText);
}

async function callAIForJSON(prompt) {
    const preferred = state.model.trim() || DEFAULT_CONFIG.model;
    const modelsToTry = [...new Set([preferred, ...FALLBACK_MODELS])];
    let lastError = null;

    for (const model of modelsToTry) {
        // 每個模型遇到 503 先等一下重試一次，還是滿載就換下一個模型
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
                    break; // 換下一個備援模型
                }

                if (status === 429) {
                    throw new Error("呼叫太頻繁或超過暫時額度，請等十幾秒再試一次。");
                }
                throw err; // 400 / 401 / 404 等設定問題直接回報，不重複重送
            }
        }
    }

    throw new Error(
        isOverloadError(lastError?.status, lastError?.message)
            ? "目前 AI 伺服器流量較大，請過幾秒再按一次 start。"
            : lastError?.message || "呼叫失敗，請稍後再試。"
    );
}
// 微步驟專用 Prompt：不要做規劃，只拆出日常、具體、順暢的小動作
function buildStepsPrompt(goal) {
    return `你是一個溫柔、務實的「行動微步驟拆解器」。使用者會輸入一件他想做（但可能不知道怎麼踏出第一步、或覺得有點懶得動）的事。

請把這件事拆解成 **6 到 10 個非常具體、依照順序的日常小動作**，幫助使用者照著做就動起來。

規則：
1. **絕對不要寫成專案規劃**，不要分階段、不要寫原因、不要寫時間估算、不要寫工具清單或避坑提醒。
2. 要從**身體當下第一個最小動作**開始（例如：放下手機、站起來、走去拿東西）。
3. 每一步用**一句自然、好讀、稍微具體的繁體中文句子（台灣用語，約 15～35 字）**。不要簡短到只剩「走路」、「買」、「吃」兩三個字，但也不要囉唆成一段文章。
4. 例如使用者輸入「我想吃東西」，理想結果像：
   - 先把手機螢幕按暗，反扣放在旁邊，讓眼睛稍微離開畫面。
   - 雙手撐一下椅子或床沿，慢慢站起來伸個懶腰。
   - 確認手機、錢包和鑰匙有帶齊，順便穿上鞋或拖鞋。
   - 打開門走出去，沿著平時熟悉的路慢慢往最近的超商或小吃店走。
   - 走進店裡看一圈架上或菜單，不要想太久，挑一個你現在看了想吃的。
   - 拿著東西去櫃檯結帳，拿到餐點後跟店員說聲謝謝。
   - 找個舒服的位子坐下（或提回家放桌上），把包裝和餐具拆開擺好。
   - 先專心把這頓飯一口一口吃完，邊吃邊喝幾口水或飲料。

使用者想做的事：「${goal}」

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
目前卡在這一步：「${stepText}」。

請把「這一步」再拆細成 **3 到 4 個更容易做到、幾乎不用動腦的小動作**（繁體中文台灣用語，每句約 12～28 字，不要太簡短也不要寫原因或教學）。

請「只回傳合法 JSON」：
{
  "substeps": [
    "小動作1",
    "小動作2",
    "小動作3"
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
            const { done, total } = getProgress(item);
            const isActive = item.id === state.activeId;
            return `
        <div class="history-row ${isActive ? "active" : ""}" data-select-id="${escapeHtml(item.id)}">
          <div class="history-row-main">
            <div class="history-row-title">${escapeHtml(item.goal)}</div>
            <div class="history-row-meta">${escapeHtml(item.isDemo ? "範例" : item.createdAt)} · ${done}/${total}</div>
          </div>
          <button class="history-del" type="button" data-delete-id="${escapeHtml(item.id)}" title="刪除" aria-label="刪除紀錄">×</button>
        </div>
      `;
        })
        .join("");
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

    const item = getActiveItem();
    if (!item) {
        els.stepsPanel.innerHTML = `
      <div class="empty-state">
        <div style="font-size:2rem;">步驟</div>
        <div>在上方輸入一件你想做的事，按下 <strong>start</strong> 就開始。</div>
      </div>
    `;
        return;
    }

    const { done, total, pct } = getProgress(item);

    const bannerHtml = !hasLiveAI()
        ? `
      <div class="mode-banner">
        <span>目前為範例展示，點右上角「雲端未連線」設定後就能拆解任何你想做的事。</span>
        <button class="btn-ghost" type="button" data-open-settings="1">設定連線</button>
      </div>
    `
        : "";

    const listHtml = item.steps
        .map((step, idx) => {
            const substeps = Array.isArray(step.substeps) ? step.substeps : [];
            const subHtml = substeps.length
                ? `
          <ul class="substeps-list">
            ${substeps
                    .map(
                        (sub, sIdx) => `
                  <li class="substep-row ${sub.done ? "done" : ""}" data-toggle-sub="${idx}:${sIdx}">
                    <span class="substep-check">${sub.done ? "✓" : ""}</span>
                    <span class="substep-text">${escapeHtml(sub.text)}</span>
                  </li>
                `
                    )
                    .join("")}
          </ul>
        `
                : "";

            const splitLabel = step._loadingSub ? "拆解中⋯" : substeps.length ? "已拆細" : "拆細";

            return `
        <li class="step-item ${step.done ? "done" : ""}">
          <div class="step-main-row">
            <button
              class="step-check"
              type="button"
              data-toggle-step="${idx}"
              aria-label="標記第 ${idx + 1} 步"
            >${step.done ? "✓" : idx + 1}</button>

            <span class="step-text" data-toggle-step="${idx}">${escapeHtml(step.text)}</span>

            <button
              class="split-btn"
              type="button"
              data-split-step="${idx}"
              ${step._loadingSub || substeps.length > 0 ? "disabled" : ""}
            >${splitLabel}</button>
          </div>
          ${subHtml}
        </li>
      `;
        })
        .join("");

    const allDoneHtml =
        pct === 100 ? `<div class="all-done-note">做到了！所有步驟都完成囉。</div>` : "";

    els.stepsPanel.innerHTML = `
    ${bannerHtml}
    <div class="steps-header">
      <h2 class="steps-goal">${escapeHtml(item.goal)}</h2>
      <div class="steps-header-right">
        <span class="steps-progress-label">${done} / ${total}</span>
        ${done > 0 ? `<button class="btn-ghost" type="button" data-reset-done="1">全部重置</button>` : ""}
      </div>
    </div>

    <div class="progress-track">
      <div class="progress-fill" style="width:${pct}%"></div>
    </div>

    <ol class="steps-list">${listHtml}</ol>
    ${allDoneHtml}
    <div class="steps-hint">點文字或圈圈就能打勾；覺得哪一步太卡，可以按右邊「拆細」。</div>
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

    state.isGenerating = true;
    els.startBtn.disabled = true;
    renderStepsPanel();

    try {
        const parsed = await callAIForJSON(buildStepsPrompt(goal));
        const rawSteps = Array.isArray(parsed?.steps) ? parsed.steps : [];
        const steps = rawSteps
            .map((s) => (typeof s === "string" ? s.trim() : String(s?.text || "").trim()))
            .filter(Boolean)
            .slice(0, 12)
            .map((text) => ({ text, done: false, substeps: [] }));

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
        showToast("拆好了，從第 1 步開始吧！");
    } catch (err) {
        console.error(err);
        showToast(err.message || "拆解失敗，請檢查雲端連線設定");
    } finally {
        state.isGenerating = false;
        els.startBtn.disabled = false;
        renderAll();
    }
}

async function handleSplitStep(idx) {
    const item = getActiveItem();
    const step = item?.steps?.[idx];
    if (!step || (step.substeps && step.substeps.length > 0)) return;

    if (!hasLiveAI()) {
        openSettingsModal();
        showToast("接上雲端 AI 後，任何一步都能再拆更細！");
        return;
    }

    step._loadingSub = true;
    renderStepsPanel();

    try {
        const parsed = await callAIForJSON(buildSplitStepPrompt(item.goal, step.text));
        const list = Array.isArray(parsed?.substeps) ? parsed.substeps : [];
        step.substeps = list
            .map((s) => String(s || "").trim())
            .filter(Boolean)
            .slice(0, 5)
            .map((text) => ({ text, done: false }));

        if (step.substeps.length === 0) throw new Error("沒有產生子步驟，請再試一次。");
        saveHistory();
    } catch (err) {
        console.error(err);
        showToast(err.message || "拆細失敗");
    } finally {
        step._loadingSub = false;
        renderStepsPanel();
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
        els.goalInput.value = demo.goal;
        if (!state.history.some((h) => h.id === demo.id)) {
            state.history.unshift(JSON.parse(JSON.stringify(demo)));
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

    if (e.target.closest("[data-reset-done]")) {
        const item = getActiveItem();
        if (!item) return;
        item.steps.forEach((s) => {
            s.done = false;
            (s.substeps || []).forEach((sub) => (sub.done = false));
        });
        saveHistory();
        renderAll();
        return;
    }

    const splitBtn = e.target.closest("[data-split-step]");
    if (splitBtn) {
        handleSplitStep(Number(splitBtn.dataset.splitStep));
        return;
    }

    const subToggle = e.target.closest("[data-toggle-sub]");
    if (subToggle) {
        const [sIdx, subIdx] = subToggle.dataset.toggleSub.split(":").map(Number);
        const sub = getActiveItem()?.steps?.[sIdx]?.substeps?.[subIdx];
        if (sub) {
            sub.done = !sub.done;
            saveHistory();
            renderStepsPanel();
        }
        return;
    }

    const toggle = e.target.closest("[data-toggle-step]");
    if (toggle) {
        const item = getActiveItem();
        const step = item?.steps?.[Number(toggle.dataset.toggleStep)];
        if (!step) return;
        const before = getProgress(item).pct;
        step.done = !step.done;
        saveHistory();
        renderAll();
        if (before < 100 && getProgress(item).pct === 100) {
            showToast("做到了！這件事全部完成！");
        }
    }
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