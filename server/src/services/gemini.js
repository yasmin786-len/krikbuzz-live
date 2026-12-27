const config = require('../config');

// Returns model text, or null when Gemini is not configured or fails (callers have a fallback).
async function generate(prompt, { json = false, timeout = 8000 } = {}) {
  if (!config.geminiKey || config.isTest) return null;
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${config.geminiModel}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': config.geminiKey },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.3, ...(json && { responseMimeType: 'application/json' }) },
      }),
      signal: AbortSignal.timeout(timeout),
    });
    if (!res.ok) { console.error('[gemini] HTTP', res.status); return null; }
    const data = await res.json();
    return data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim() || null;
  } catch (e) {
    console.error('[gemini]', e.message);
    return null;
  }
}
module.exports = { generate };
