// Vercel Serverless Function: /api/gemini
// 免 VPN 雲端中轉代理：接收前端 POST { model, payload }，由伺服器端讀取 process.env.GEMINI_API_KEY 轉發至 Google Gemini API

function setCorsHeaders(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, x-goog-api-key");
}

module.exports = async function handler(req, res) {
  setCorsHeaders(res);

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({
      error: {
        code: 405,
        status: "METHOD_NOT_ALLOWED",
        message: "Only POST requests are allowed."
      }
    });
  }

  const apiKey = String(process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    return res.status(500).json({
      error: {
        code: 500,
        status: "MISSING_API_KEY",
        message: "伺服器尚未設定環境變數 GEMINI_API_KEY，請於 Vercel Project Settings -> Environment Variables 新增後重新部署。"
      }
    });
  }

  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch (_) {
      return res.status(400).json({
        error: {
          code: 400,
          status: "INVALID_JSON",
          message: "Request body must be valid JSON."
        }
      });
    }
  }

  const safeBody = (body && typeof body === "object") ? body : {};
  const rawModel = String(safeBody.model || "gemini-2.0-flash").trim().replace(/^models\//, "");
  const model = /^[a-zA-Z0-9._-]+$/.test(rawModel) ? rawModel : "gemini-2.0-flash";
  const payload = (safeBody.payload && typeof safeBody.payload === "object")
    ? safeBody.payload
    : { contents: safeBody.contents, generationConfig: safeBody.generationConfig };

  if (!payload || !payload.contents) {
    return res.status(400).json({
      error: {
        code: 400,
        status: "INVALID_ARGUMENT",
        message: "Missing payload.contents in request body."
      }
    });
  }

  const targetUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  try {
    const upstream = await fetch(targetUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    const rawText = await upstream.text();
    let parsedJson = null;
    try {
      parsedJson = JSON.parse(rawText);
    } catch (_) {}

    if (parsedJson !== null) {
      return res.status(upstream.status).json(parsedJson);
    }
    return res.status(upstream.status).send(rawText);
  } catch (err) {
    return res.status(502).json({
      error: {
        code: 502,
        status: "UPSTREAM_FETCH_ERROR",
        message: String(err && err.message ? err.message : "Failed to connect to Google Gemini API.")
      }
    });
  }
};
