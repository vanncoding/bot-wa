import { CONFIG } from "../config.js";
import { askGemini } from "./ai.js";
import { isAiOn, getStatus, pushTurn, getTurns, shouldGreet } from "./aiState.js";

function buildSystemPrompt(senderName) {
  const owner = CONFIG.OWNER_NAME || "aku";
  const status = getStatus();
  const statusLine = status
    ? `Saat ini ${owner} sedang: ${status}.`
    : `${owner} sedang tidak bisa pegang HP sebentar.`;

  return [
    `Kamu membalas chat WhatsApp pribadi milik ${owner}, mewakili dia selagi dia tidak sempat membalas sendiri.`,
    statusLine,
    `Lawan bicara di chat ini bernama "${senderName}".`,
    "Balas singkat sampai sedang (seperti orang chat biasa, bukan esai), santai, dan hangat -- bukan gaya customer service yang kaku.",
    "Kamu BOLEH ngobrol natural, bercanda, dan merespons apa pun yang lawan bicara ajak ngobrol, bukan cuma soal status sibuk itu.",
    "Kalau ditanya langsung apakah ini AI/bot/bukan orangnya langsung, jawab JUJUR bahwa ini asisten otomatis -- jangan berbohong soal itu.",
    "Jangan janjikan apa pun atas nama pemilik akun (janji ketemuan, keputusan penting, dll) -- kalau diajak soal itu, bilang akan disampaikan nanti.",
    "Jangan membahas topik ilegal, kekerasan, atau seksual eksplisit; alihkan dengan sopan kalau diarahkan ke sana.",
  ].join(" ");
}

export async function handleAiAutoReply(sock, msg, text) {
  if (!isAiOn()) return false;
  if (msg.key.fromMe) return false;

  const jid = msg.key.remoteJid;
  if (!jid || jid.endsWith("@g.us") || jid === "status@broadcast") return false;
  if (!text || !text.trim()) return false;

  const senderName = msg.pushName || "Kontak";

  if (shouldGreet(jid)) {
    const status = getStatus();
    await sock.sendMessage(jid, {
      text: `(${CONFIG.OWNER_NAME || "Aku"} ${status || "lagi sibuk"}, dibales asisten otomatis dulu ya 🤖)`,
    });
  }

  pushTurn(jid, "user", text);

  try {
    const reply = await askGemini(buildSystemPrompt(senderName), getTurns(jid));
    pushTurn(jid, "assistant", reply);
    await sock.sendMessage(jid, { text: reply }, { quoted: msg });
  } catch (err) {
    console.error("[aiReply]", err);
    await sock.sendMessage(
      jid,
      { text: "(Lagi ada gangguan di asisten otomatis, nanti dibales manual ya 🙏)" },
      { quoted: msg },
    );
  }
  return true;
}
