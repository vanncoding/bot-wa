import { jsonStore } from "./db.js";

const db = jsonStore("ai", {
  enabled: false,
  status: "",
  conversations: {}, // jid -> [{ role: "user"|"assistant", text, at }]
  greetedAt: {}, // jid -> kapan terakhir dikasih tahu "ini asisten otomatis"
});

const MAX_TURNS = 14;
const GREET_COOLDOWN_MS = 6 * 60 * 60 * 1000; // 6 jam

export const isAiOn = () => Boolean(db.data.enabled);

export function setAiOn(on) {
  db.data.enabled = Boolean(on);
  db.save();
}

export const getStatus = () => db.data.status || "";

export function setStatus(text) {
  db.data.status = text || "";
  db.save();
}

export function pushTurn(jid, role, text) {
  const list = (db.data.conversations[jid] ||= []);
  list.push({ role, text, at: Date.now() });
  if (list.length > MAX_TURNS) list.splice(0, list.length - MAX_TURNS);
  db.save();
}

export const getTurns = (jid) => db.data.conversations[jid] || [];

export function resetConversation(jid) {
  const had = Boolean(db.data.conversations[jid]);
  delete db.data.conversations[jid];
  delete db.data.greetedAt[jid];
  db.save();
  return had;
}

// Dipanggil sekali per kontak tiap kali mau menyapa ulang (ngasih tahu
// kalau yang balas ini asisten otomatis, bukan orangnya langsung).
// Otomatis "mencatat sudah disapa" begitu dipanggil -- jadi panggil ini
// PERSIS SEKALI per pesan masuk yang mau diproses, jangan dipanggil buat
// sekadar cek doang.
export function shouldGreet(jid) {
  const last = db.data.greetedAt[jid] || 0;
  if (Date.now() - last < GREET_COOLDOWN_MS) return false;
  db.data.greetedAt[jid] = Date.now();
  db.save();
  return true;
}
