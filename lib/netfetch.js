const UA = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/124 Mobile Safari/537.36";

async function request(url, { timeout = 12_000, headers = {} } = {}) {
  let res;
  try {
    res = await fetch(url, {
      signal: AbortSignal.timeout(timeout),
      headers: { "user-agent": UA, ...headers },
    });
  } catch (err) {
    if (err.name === "TimeoutError" || err.name === "AbortError") {
      throw new Error("Layanan terlalu lama merespons, coba lagi nanti.");
    }
    throw new Error("Tidak bisa terhubung ke layanan, cek koneksi internet.");
  }
  if (!res.ok) throw new Error(`Layanan menjawab dengan kode ${res.status}.`);
  return res;
}

export async function getJSON(url, options) {
  const res = await request(url, options);
  try {
    return await res.json();
  } catch {
    throw new Error("Jawaban layanan tidak bisa dibaca.");
  }
}

export async function getText(url, options) {
  const res = await request(url, options);
  return res.text();
}

export async function getBuffer(url, options) {
  const res = await request(url, { timeout: 25_000, ...options });
  return { buffer: Buffer.from(await res.arrayBuffer()), type: res.headers.get("content-type") || "" };
}
