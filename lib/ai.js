import { CONFIG } from "../config.js";

const ENDPOINT = (model) =>
  `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

/*
 * Pakai Gemini API (Google AI Studio) karena ada tingkat gratisnya yang
 * cukup layak buat chat pribadi (bukan cuma trial berbatas waktu kayak
 * kebanyakan API AI lain). Dokumentasinya berubah-ubah nama modelnya
 * belakangan ini, jadi nama model sengaja dibuat bisa diatur lewat
 * config.js (GEMINI_MODEL), bukan ditulis mati di sini. Kalau nanti
 * Google ganti nama model gratisnya lagi, cukup ubah satu baris itu.
 *
 * Cara dapat API key gratis: aistudio.google.com -> login akun Google ->
 * "Get API key" -> jangan dihubungkan ke billing supaya tetap di tingkat
 * gratis. Perhatian: data percakapan di tingkat gratis boleh dipakai
 * Google buat perbaikan produk mereka, jadi jangan dipakai buat obrolan
 * yang sangat sensitif.
 */

export async function askGemini(systemPrompt, turns) {
  if (!CONFIG.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY belum diisi di config.js");
  }
  const model = CONFIG.GEMINI_MODEL || "gemini-1.5-flash";

  const body = {
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents: turns.map((t) => ({
      role: t.role === "assistant" ? "model" : "user",
      parts: [{ text: t.text }],
    })),
    generationConfig: {
      temperature: 0.9,
      maxOutputTokens: 400,
    },
    safetySettings: [
      { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_ONLY_HIGH" },
      { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_ONLY_HIGH" },
      { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_ONLY_HIGH" },
      { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_ONLY_HIGH" },
    ],
  };

  let res;
  try {
    res = await fetch(ENDPOINT(model), {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": CONFIG.GEMINI_API_KEY },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(25_000),
    });
  } catch (err) {
    if (err.name === "TimeoutError" || err.name === "AbortError") {
      throw new Error("Gemini API terlalu lama merespons, coba lagi nanti.");
    }
    throw new Error("Tidak bisa terhubung ke Gemini API, cek koneksi internet.");
  }

  if (!res.ok) {
    let detail = "";
    try {
      detail = (await res.json())?.error?.message || "";
    } catch {}
    throw new Error(`Gemini API menjawab error (${res.status})${detail ? `: ${detail}` : ""}`);
  }

  const data = await res.json();
  const candidate = data?.candidates?.[0];
  const text = candidate?.content?.parts
    ?.map((p) => p.text || "")
    .join("")
    .trim();

  if (!text) {
    const reason = candidate?.finishReason || "tidak diketahui";
    throw new Error(`Gemini tidak memberi balasan teks (alasan: ${reason}).`);
  }
  return text;
}
