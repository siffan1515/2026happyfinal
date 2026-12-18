// Vercel Serverless Function：POST /api/roadmap
// 金鑰來自 Vercel 環境變數 GEMINI_API_KEY
export default async function handler(req, res) {
    if (req.method !== "POST") {
        return res.status(405).json({ error: "Method Not Allowed" });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
        return res.status(500).json({ error: "伺服器尚未設定 GEMINI_API_KEY 環境變數" });
    }

    try {
        const { prompt, model = "gemini-3.5-flash-lite" } = req.body || {};
        if (!prompt || typeof prompt !== "string") {
            return res.status(400).json({ error: "缺少 prompt 參數" });
        }

        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
        const apiRes = await fetch(endpoint, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "x-goog-api-key": apiKey
            },
            body: JSON.stringify({
                contents: [{ role: "user", parts: [{ text: prompt }] }],
                generationConfig: {
                    responseMimeType: "application/json"
                }
            })
        });

        const data = await apiRes.json();
        if (!apiRes.ok) {
            return res.status(apiRes.status).json({
                error: data?.error?.message || "Gemini API 呼叫失敗"
            });
        }

        const text =
            data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
        return res.status(200).json({ text });
    } catch (err) {
        return res.status(500).json({ error: err.message || "伺服器發生未知錯誤" });
    }
}