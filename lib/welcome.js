import { digits } from "./access.js";
import { settings, getMeta, botIds, invalidateMeta } from "./groups.js";

const DEFAULT_WELCOME =
  "👋 Selamat datang {user} di *{grup}*!\n\nSemoga betah ya. Ketik *.aturan* untuk melihat aturan grup.";

export async function handleParticipants(sock, update) {
  const { id: jid, action } = update;
  if (!jid?.endsWith("@g.us") || !["add", "remove"].includes(action)) return;
  invalidateMeta(jid);

  const cfg = settings(jid);
  if (!cfg.welcome) return;

  const mine = botIds(sock);
  const ids = (update.participants || [])
    .map((p) => (typeof p === "string" ? p : p?.id))
    .filter((id) => id && !mine.includes(digits(id)));
  if (!ids.length) return;

  let subject = "grup ini";
  try {
    subject = (await getMeta(sock, jid, true)).subject;
  } catch {}

  const users = ids.map((id) => `@${digits(id)}`).join(" ");
  const text =
    action === "add"
      ? (cfg.welcomeText || DEFAULT_WELCOME).replaceAll("{user}", users).replaceAll("{grup}", subject)
      : `👋 ${users} telah keluar dari *${subject}*. Sampai jumpa!`;
  await sock.sendMessage(jid, { text, mentions: ids });
}
