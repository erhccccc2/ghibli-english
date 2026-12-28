module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: { message: "Only POST allowed" } });

  const apiKey = String(process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) return res.status(500).json({ error: { message: "MISSING_API_KEY" } });

  let body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
  const payload = body.payload || { contents: body.contents, generationConfig: body.generationConfig };

  const targetUrl = `https://googleapis.com{encodeURIComponent(apiKey)}`;

  try {
    const upstream = await fetch(targetUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const text = await upstream.text();
    try {
      return res.status(upstream.status).json(JSON.parse(text));
    } catch (_) {
      return res.status(upstream.status).send(text);
    }
  } catch (err) {
    return res.status(502).json({ error: { message: err.message } });
  }
};
