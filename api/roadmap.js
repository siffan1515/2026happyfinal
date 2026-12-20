// ============================================================
// Vercel Serverless Function：POST /api/roadmap
// 金鑰來自 Vercel 環境變數 GEMINI_API_KEY
// 功能：來源檢查、頻率限制、輸入驗證、模型冷卻與後端自動 Fallback
// ============================================================

// 依序嘗試的可用模型清單（對齊 AI Studio Free tier 有額度的文字模型）
const FALLBACK_CHAIN = [
    "gemini-3.5-flash-lite",   // 15 RPM / 500 RPD
    "gemini-3.1-flash-lite",   // 15 RPM / 500 RPD
    "gemini-3.8-flash",        //  5 RPM /  20 RPD
    "gemini-3.6-flash",        //  5 RPM /  20 RPD
    "gemini-helium",           //  5 RPM /  20 RPD
    "gemini-2.5-flash-lite",   // 10 RPM /  20 RPD
    "gemini-3-flash-preview"   //  5 RPM /  20 RPD
    // 若想開啟最後防線（30 RPM / 14.4K RPD / 16K TPM），建議先實測 JSON 輸出穩定度再取消註解：
    // , "gemma-4-26b-a4b-it"
];

const SYSTEM_INSTRUCTION_MODERN =
    "你必須全程使用台灣正體中文（繁體中文、台灣習慣用語）回覆，嚴禁出現任何簡體字或中國大陸用語。" +
    "請特別留意易混字與用詞：使用「儘量／儘快／儘可能／儘管」而非簡體的「尽量／尽快／尽可能／尽管」、" +
    "使用「裡面／這裡／哪裡」而非「里面／这里／哪里」、" +
    "使用「頭髮／發現／放鬆／乾淨／準備／然後／之後／最後／躺著」而非對應簡體字、" +
    "使用「螢幕／滑鼠／軟體／網路／影片／資料夾／列印／預設／訊息」。" +
    "請只輸出使用者指定的合法 JSON 格式，不要多餘文字。";

const SYSTEM_INSTRUCTION_CLASSICAL =
    "你必須全程使用台灣正體字書寫純粹之「古文（文言文）」文風回覆，嚴禁出現任何簡體字、中國大陸用語或現代白話口語。" +
    "文風宜雅潔暢達，如簡明筆記散文，善用「先、次、乃、遂、徐、緩、毋、勿、可、之、其、於、而、後、矣、也」等文言字詞，" +
    "勿混入「你、的、了、吧、哦、呢、一下、稍微、然後、接著、這個、那個、非常、超級、沒關係、加油」等白話語氣。" +
    "請嚴格使用台灣正體字（如「儘量、裡面、頭髮、乾淨、準備、之後、最後、放鬆、發現、於、為、與」），勿用對應簡體字。" +
    "JSON 鍵名（如 mode、category、steps、substeps、label、options）必須維持英文原樣，僅內容文字採古文，且只輸出合法 JSON 格式，不要多餘文字。";

const ALLOWED_MODELS = new Set(FALLBACK_CHAIN);

// 若有預覽網址或額外網域，請於 Vercel 環境變數新增 ALLOWED_ORIGINS（以半形逗號分隔）
const DEFAULT_ALLOWED_ORIGINS = [
    "https://2026happyfinal-5l6h.vercel.app"
];

const MAX_PROMPT_LENGTH = 4000;
const WINDOW_MS = 60 * 1000;
const MAX_REQ_PER_IP = 8;                // 單一 IP 每分鐘最多 8 次（防連點／單人濫刷）
const MAX_REQ_GLOBAL = 50;               // 單實例每分鐘最多 50 次（低於 60 RPM 總和，不擋死 Fallback）
const UPSTREAM_TIMEOUT_MS = 12 * 1000;   // 單一模型請求逾時 12 秒，避免卡死整個迴圈

const RPM_COOLDOWN_MS = 65 * 1000;            // 觸發 RPM 429：冷卻 65 秒
const RPD_COOLDOWN_MS = 15 * 60 * 1000;       // 疑似觸發 RPD 429：冷卻 15 分鐘
const NOT_FOUND_COOLDOWN_MS = 30 * 60 * 1000; // 模型不存在（404）：冷卻 30 分鐘

// 簡易記憶體狀態（適合作品展示；Serverless 冷啟動或多實例會各自計算）
const ipHits = new Map();
let globalHits = [];
const modelCooldownUntil = new Map();

function getAllowedOrigins() {
    const envList = (process.env.ALLOWED_ORIGINS || "")
        .split(",")
        .map((s) => s.trim().replace(/\/+$/, ""))
        .filter(Boolean);
    return new Set([...DEFAULT_ALLOWED_ORIGINS, ...envList]);
}

function extractOrigin(req) {
    const origin = String(req.headers.origin || "").trim().replace(/\/+$/, "");
    if (origin) return origin;

    const referer = String(req.headers.referer || "").trim();
    if (!referer) return "";
    try {
        return new URL(referer).origin;
    } catch {
        return "";
    }
}

function getClientIp(req) {
    const forwarded = req.headers["x-forwarded-for"];
    if (typeof forwarded === "string" && forwarded.trim()) {
        return forwarded.split(",")[0].trim();
    }
    return String(req.headers["x-real-ip"] || req.socket?.remoteAddress || "unknown").trim();
}

function prune(list, now) {
    return list.filter((ts) => now - ts < WINDOW_MS);
}

function checkRateLimit(ip) {
    const now = Date.now();

    if (ipHits.size > 500) {
        for (const [key, list] of ipHits.entries()) {
            const valid = prune(list, now);
            if (valid.length === 0) ipHits.delete(key);
            else ipHits.set(key, valid);
        }
    }

    globalHits = prune(globalHits, now);
    if (globalHits.length >= MAX_REQ_GLOBAL) {
        return { allowed: false, scope: "global" };
    }

    const userHits = prune(ipHits.get(ip) || [], now);
    if (userHits.length >= MAX_REQ_PER_IP) {
        ipHits.set(ip, userHits);
        return { allowed: false, scope: "ip" };
    }

    globalHits.push(now);
    userHits.push(now);
    ipHits.set(ip, userHits);
    return { allowed: true };
}

function getCandidateModels(requestedModel) {
    const ordered = ALLOWED_MODELS.has(requestedModel)
        ? [requestedModel, ...FALLBACK_CHAIN.filter((id) => id !== requestedModel)]
        : [...FALLBACK_CHAIN];

    const now = Date.now();
    const ready = ordered.filter((id) => (modelCooldownUntil.get(id) || 0) <= now);
    // 若全部都在冷卻，仍放前兩個試一次，避免單一實例卡死
    return ready.length > 0 ? ready : ordered.slice(0, 2);
}

function isDailyQuotaError(message) {
    return /per.?day|daily|rpd/i.test(String(message || ""));
}

function safeJsonParse(raw) {
    try {
        return JSON.parse(raw);
    } catch {
        return {};
    }
}

export default async function handler(req, res) {
    // 1. 只接受 POST
    if (req.method !== "POST") {
        res.setHeader("Allow", "POST");
        return res.status(405).json({ error: "Method Not Allowed" });
    }

    // 2. 來源檢查（Origin / Referer）
    const allowedOrigins = getAllowedOrigins();
    const reqOrigin = extractOrigin(req);
    if (!reqOrigin || !allowedOrigins.has(reqOrigin)) {
        return res.status(403).json({ error: "不允許的請求來源" });
    }

    // 3. 檢查 API Key 環境變數
    const apiKey = (process.env.GEMINI_API_KEY || "").trim();
    if (!apiKey) {
        return res.status(500).json({ error: "伺服器尚未設定 GEMINI_API_KEY 環境變數" });
    }

    // 4. 單人與全站頻率限制
    const limit = checkRateLimit(getClientIp(req));
    if (!limit.allowed) {
        res.setHeader("Retry-After", "60");
        return res.status(429).json({
            error:
                limit.scope === "ip"
                    ? "操作太快囉，請等幾十秒到一分鐘後再試。"
                    : "目前同時使用人數較多，請稍等一分鐘後再試。",
            code: "PROXY_RATE_LIMIT"
        });
    }

    // 5. 輸入驗證、模型白名單與文風切換
    const body = typeof req.body === "string" ? safeJsonParse(req.body) : req.body || {};
    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    const requestedModel =
        typeof body.model === "string" ? body.model.trim() : FALLBACK_CHAIN[0];
    const style = body?.style === "classical" ? "classical" : "modern";
    const activeSystemInstruction =
        style === "classical" ? SYSTEM_INSTRUCTION_CLASSICAL : SYSTEM_INSTRUCTION_MODERN;

    if (!prompt) {
        return res.status(400).json({ error: "缺少 prompt 參數" });
    }
    if (prompt.length > MAX_PROMPT_LENGTH) {
        return res.status(400).json({ error: "輸入內容過長，請精簡後再試。" });
    }

    // 6. 依序呼叫可用模型（保留 promptFeedback 與 finishReason 供前端導正接手）
    const candidates = getCandidateModels(requestedModel);
    let sawRateLimit = false;
    let lastStatus = 500;
    let lastErrorMessage = "所有備援模型目前都暫時無法使用，請稍後再試。";

    for (const model of candidates) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

        try {
            const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
            const apiRes = await fetch(endpoint, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "x-goog-api-key": apiKey
                },
                body: JSON.stringify({
                    systemInstruction: {
                        parts: [{ text: activeSystemInstruction }]
                    },
                    contents: [{ role: "user", parts: [{ text: prompt }] }],
                    generationConfig: {
                        responseMimeType: "application/json"
                    }
                }),
                signal: controller.signal
            });

            const data = await apiRes.json().catch(() => ({}));
            if (!apiRes.ok) {
                const msg = data?.error?.message || `Gemini API 呼叫失敗（HTTP ${apiRes.status}）`;
                lastStatus = apiRes.status;
                lastErrorMessage = msg;

                if (apiRes.status === 429) {
                    sawRateLimit = true;
                    const cooldown = isDailyQuotaError(msg) ? RPD_COOLDOWN_MS : RPM_COOLDOWN_MS;
                    modelCooldownUntil.set(model, Date.now() + cooldown);
                    continue;
                }
                if (apiRes.status === 404) {
                    modelCooldownUntil.set(model, Date.now() + NOT_FOUND_COOLDOWN_MS);
                    continue;
                }
                if (apiRes.status === 503 || apiRes.status === 500) {
                    modelCooldownUntil.set(model, Date.now() + 30 * 1000);
                    continue;
                }
                // 其他 400/401/403 多屬金鑰或請求格式錯誤，直接回傳不浪費備援
                return res.status(apiRes.status).json({ error: msg });
            }

            const text =
                data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
            const finishReason = data?.candidates?.[0]?.finishReason || null;

            return res.status(200).json({
                text,
                modelUsed: model,
                promptFeedback: data?.promptFeedback || null,
                finishReason,
                candidates: finishReason ? [{ finishReason }] : []
            });
        } catch (err) {
            lastStatus = err?.name === "AbortError" ? 504 : 502;
            lastErrorMessage =
                err?.name === "AbortError"
                    ? "上游模型回應逾時"
                    : err?.message || "伺服器連線失敗";
        } finally {
            clearTimeout(timer);
        }
    }

    if (sawRateLimit) {
        res.setHeader("Retry-After", "60");
        return res.status(429).json({
            error: "目前所有可用模型的免費額度都暫時用滿，請等一分鐘或每日重置後再試。",
            code: "PROXY_RATE_LIMIT"
        });
    }

    return res.status(lastStatus).json({ error: lastErrorMessage });
}