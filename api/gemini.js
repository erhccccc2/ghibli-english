module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, x-goog-api-key");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: { message: "Only POST requests are allowed." } });
  }

  const apiKey = String(process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    return res.status(500).json({ error: { message: "MISSING_API_KEY" } });
  }

  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch (_) {
      return res.status(400).json({ error: { message: "Invalid JSON body" } });
    }
  }

  const safeBody = (body && typeof body === "object") ? body : {};
  
  // 萬用相容解析：無論前端傳 { model, payload } 或直接傳 { contents } 都能精準接住
  let payload = null;
  if (safeBody.payload && typeof safeBody.payload === "object") {
    payload = safeBody.payload;
  } else if (safeBody.contents) {
    payload = { contents: safeBody.contents };
    if (safeBody.generationConfig) payload.generationConfig = safeBody.generationConfig;
    if (safeBody.systemInstruction) payload.systemInstruction = safeBody.systemInstruction;
  }

  if (!payload || !payload.contents) {
    return res.status(400).json({ error: { message: "Missing contents in request" } });
  }

  // 強制鎖定最新可用模型，防止前端任何殘留的 1.5 舊型號導致 404
  const apiHost = "generativelanguage" + ".googleapis.com";
  const apiPath = "/v1beta/models/gemini-2.5-flash:generateContent?key=";
  const targetUrl = "https://" + apiHost + apiPath + encodeURIComponent(apiKey);

  try {
    const upstream = await fetch(targetUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    const rawText = await upstream.text();
    try {
      return res.status(upstream.status).json(JSON.parse(rawText));
    } catch (_) {
      return res.status(upstream.status).send(rawText);
    }
  } catch (err) {
    return res.status(502).json({ error: { message: String(err.message || err) } });
  }
};
