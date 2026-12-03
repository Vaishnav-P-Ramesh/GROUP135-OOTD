import { defaultUrl, defaultKey } from '../../src/supabaseDefaults.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const fail = (status, error) => res.status(status).json({ success: false, error });
  if (req.method !== 'POST') return fail(405, 'Send a POST request.');
  const authorization = req.headers.authorization || '';
  if (!/^Bearer \S+$/.test(authorization)) return fail(401, 'Sign in to use the stylist.');
  try {
    const auth = await fetch(new URL('/auth/v1/user', process.env.VITE_SUPABASE_URL || defaultUrl), {
      headers: { authorization, apikey: process.env.VITE_SUPABASE_ANON_KEY || defaultKey },
      signal: AbortSignal.timeout(8000)
    });
    if (!auth.ok) return fail(auth.status >= 500 ? 503 : 401, auth.status >= 500 ? 'Sign-in service is unavailable.' : 'Please sign in again.');
    const { message, image } = req.body || {};
    const key = process.env.GEMINI_API_KEY;
    if (!key) return fail(503, 'The stylist is temporarily unavailable. Please try again later.');
    if (typeof message !== 'string' || !message.trim() || message.length > 12000) return fail(400, 'Enter a shorter styling question.');
    const parts = [{ text: message }];
    if (image) {
      const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(image);
      if (!match) return fail(400, 'Upload a JPEG, PNG or WebP photo.');
      parts.push({ inline_data: { mime_type: match[1], data: match[2] } });
    }
    for (const model of ['gemini-flash-lite-latest', 'gemini-flash-latest']) {
      const answer = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        signal: AbortSignal.timeout(18000),
        body: JSON.stringify({ contents: [{ role: 'user', parts }], systemInstruction: { parts: [{text: 'You are Aura, a friendly fashion stylist. Answer in one to three bullet points, under 40 words total. Use plain everyday words. Give one specific tip per bullet. Skip greetings, headings and summaries. For an outfit rating only, first write Rating: X/10 on its own line, then the bullets. Never invent details you cannot see.'}] } })
      });
      if (answer.status === 429) return fail(429, 'Stylist quota reached. Please try again later.');
      if (!answer.ok) continue;
      const data = await answer.json();
      const reply = data.candidates?.[0]?.content?.parts?.filter(part => !part.thought).map(part => part.text || '').join('').trim();
      if (reply) return res.status(200).json({ success: true, reply });
    }
    return fail(503, 'The stylist is temporarily unavailable. Please try again.');
  } catch {
    return fail(503, 'The stylist could not connect. Please try again.');
  }
}
