import { CONFIG } from "../config.js";

const ENDPOINT = (model) =>
  `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

/*
 * Pakai Gemini API (Google AI Studio) karena ada tingkat gratisnya yang
 * cukup layak buat chat pribadi (bukan cuma trial berbatas waktu kayak
 * kebanyakan API AI lain). Google cukup sering ganti-ganti nama model
 * gratisnya, jadi nama modelnya sengaja bisa diatur lewat config.js
 * (GEMINI_MODEL), bukan ditulis mati di sini.
 *
 * Cara dapat API key gratis: aistudio.google.com -> login akun Google ->
 * "Get API key" -> jangan dihubungkan ke billing supaya tetap di tingkat
 * gratis. Perhatian: data percakapan di tingkat gratis boleh dipakai
 * Google buat perbaikan produk mereka, jadi jangan dipakai buat obrolan
 * yang sangat sensitif.
 *
 * Kalau muncul error 404 ("model ... is not found"), itu tandanya
 * Google sudah memensiunkan nama model yang dipakai. Cek daftar model
 * yang MASIH bisa dipakai key-mu dengan jalankan di Termux:
 *   curl "https://generativelanguage.googleapis.com/v1beta/models?key=ISI_API_KEY_DI_SINI"
 * lalu cari nama model yang di bagian "supportedGenerationMethods"-nya
 * ada "generateContent", dan ganti GEMINI_MODEL di config.js dengan itu.
 */

async function callOnce(model, body, timeoutMs) {
  const res = await fetch(ENDPOINT(model), {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": CONFIG.GEMINI_API_KEY },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!res.ok) {
    let detail = "";
    try {
      detail = (await res.json())?.error?.message || "";
    } catch {}
    const notFound = res.status === 404;
    const hint = notFound
      ? " Kemungkinan nama modelnya sudah tidak berlaku lagi -- cek lib/ai.js bagian atas buat cara lihat daftar model yang masih aktif."
      : "";
    throw new Error(`Gemini API menjawab error (${res.status})${detail ? `: ${detail}` : ""}.${hint}`);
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

export async function askGemini(systemPrompt, turns) {
  if (!CONFIG.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY belum diisi di config.js");
  }
  const model = CONFIG.GEMINI_MODEL || "gemini-3.5-flash-lite";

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

  // Koneksi dari HP (apalagi lewat proxy/VPN kayak Helium) kadang lemot
  // atau putus sesaat. Coba sekali lagi otomatis sebelum benar-benar
  // menyerah -- supaya satu kali lag jaringan tidak bikin orang yang
  // chat dapat balasan "ada gangguan" padahal sebenarnya cuma lambat.
  const attempts = [35_000, 45_000];
  let lastErr;
  for (let i = 0; i < attempts.length; i++) {
    try {
      return await callOnce(model, body, attempts[i]);
    } catch (err) {
      lastErr = err;
      const isTimeoutOrNetwork =
        err.name === "TimeoutError" ||
        err.name === "AbortError" ||
        /fetch failed|ECONNRESET|ETIMEDOUT|network/i.test(err.message || "");
      // Error dari Gemini sendiri (404, 400, dll) tidak ada gunanya
      // diulang -- itu pasti gagal lagi dengan alasan yang sama.
      if (!isTimeoutOrNetwork || i === attempts.length - 1) break;
    }
  }

  if (lastErr?.name === "TimeoutError" || lastErr?.name === "AbortError") {
    throw new Error("Gemini API terlalu lama merespons (sudah dicoba 2x), coba lagi nanti.");
  }
  if (/fetch failed|ECONNRESET|ETIMEDOUT|network/i.test(lastErr?.message || "")) {
    throw new Error("Tidak bisa terhubung ke Gemini API (sudah dicoba 2x), cek koneksi internet.");
  }
  throw lastErr;
}
