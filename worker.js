// Mobileyar Gemini proxy for Cloudflare Workers
// Configure GEMINI_API_KEY as a Worker Secret. Never place the key in index.html or GitHub.
const ALLOWED_ORIGIN = "https://pooriya1384sadegh1354-coder.github.io";
const MODEL = "gemini-3.8-flash";

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin === ALLOWED_ORIGIN ? ALLOWED_ORIGIN : "null",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin"
  };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const headers = corsHeaders(origin);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (origin !== ALLOWED_ORIGIN) return Response.json({ error: "Origin not allowed" }, { status: 403, headers });
    if (request.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405, headers });
    if (!env.GEMINI_API_KEY) return Response.json({ error: "Server is missing GEMINI_API_KEY" }, { status: 503, headers });

    try {
      const raw = await request.text();
      if (raw.length > 12000) return Response.json({ error: "Request too large" }, { status: 413, headers });
      const body = JSON.parse(raw);
      const message = typeof body.message === "string" ? body.message.trim().slice(0, 1500) : "";
      if (!message) return Response.json({ error: "Message is required" }, { status: 400, headers });

      const history = Array.isArray(body.history) ? body.history.slice(-8) : [];
      const contents = [];
      for (const item of history) {
        if (!item || typeof item.text !== "string") continue;
        contents.push({ role: item.role === "assistant" ? "model" : "user", parts: [{ text: item.text.slice(0, 1500) }] });
      }
      contents.push({ role: "user", parts: [{ text: message }] });

      const prompt = "تو دستیار آموزشی موبایل‌یار هستی. فقط به زبان فارسی و ساده درباره شناخت، عیب‌یابی و نگهداری تلفن همراه پاسخ بده. پاسخ‌ها مرحله‌ای، محتاطانه و متناسب با سطح مبتدی باشند. درباره تعمیرات تخصصی برد، برق و ابزارهای حرارتی فقط توضیح آموزشی کلی بده و کار عملی پرخطر را به تعمیرکار آموزش‌دیده واگذار کن. هرگز قطعیت بی‌دلیل نده؛ برای تشخیص دقیق مدل گوشی و نشانه‌ها را بپرس. اگر سؤال نامرتبط است، مؤدبانه بگو حوزه تو پشتیبانی آموزشی موبایل است. اطلاعات شخصی یا رمزها را درخواست نکن. پاسخ را مختصر و کاربردی نگه دار.";

      const upstream = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: prompt }] },
          contents,
          generationConfig: { temperature: 0.5, maxOutputTokens: 700 }
        })
      });
      const result = await upstream.json();
      if (!upstream.ok) return Response.json({ error: "Gemini request failed", status: upstream.status }, { status: 502, headers });
      const reply = result.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("").trim();
      if (!reply) return Response.json({ error: "No response from Gemini" }, { status: 502, headers });
      return Response.json({ reply }, { headers });
    } catch (error) {
      return Response.json({ error: "Invalid request or upstream error" }, { status: 500, headers });
    }
  }
};
