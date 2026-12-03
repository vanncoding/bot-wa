import { CONFIG } from "../config.js";
import {
  state,
  senderIds,
  isOwner,
  hasAccess,
  extractTargets,
  addUsers,
  delUsers,
  addGroup,
  delGroup,
  setMode,
} from "./access.js";

export const OWNER_ONLY = new Set([
  "addakses",
  "delakses",
  "addgrup",
  "delgrup",
  "listakses",
  "mode",
]);

const say = (sock, jid, msg, text) =>
  sock.sendMessage(jid, { text }, { quoted: msg });

async function groupName(sock, jid) {
  try {
    return (await sock.groupMetadata(jid)).subject;
  } catch {
    return jid;
  }
}

function groupTarget(jid, args) {
  if (jid.endsWith("@g.us")) return jid;
  return args.find((a) => a.endsWith("@g.us")) || null;
}

export const accessCommands = {
  async addakses(sock, msg, jid, args) {
    const p = CONFIG.PREFIX;
    const targets = extractTargets(msg, args);
    if (!targets.length) {
      return say(
        sock,
        jid,
        msg,
        [
          "⚠️ *Tentukan orangnya*",
          `• \`${p}addakses 6281234567890\``,
          `• reply pesan orangnya lalu \`${p}addakses\``,
          `• tag orangnya: \`${p}addakses @nama\``,
          `• kirim kontaknya dengan caption \`${p}addakses\``,
        ].join("\n"),
      );
    }
    const added = addUsers(targets);
    if (!added.length) return say(sock, jid, msg, "Semua sudah punya akses.");
    await say(
      sock,
      jid,
      msg,
      `✅ *Akses diberikan:*\n${added.map((id) => `• ${id}`).join("\n")}`,
    );
  },

  async delakses(sock, msg, jid, args) {
    const targets = extractTargets(msg, args);
    if (!targets.length) {
      return say(
        sock,
        jid,
        msg,
        `⚠️ Contoh: \`${CONFIG.PREFIX}delakses 6281234567890\``,
      );
    }
    const removed = delUsers(targets);
    if (!removed.length)
      return say(sock, jid, msg, "Nomor itu tidak ada di daftar akses.");
    await say(
      sock,
      jid,
      msg,
      `🗑 *Akses dicabut:*\n${removed.map((id) => `• ${id}`).join("\n")}`,
    );
  },

  async addgrup(sock, msg, jid, args) {
    const target = groupTarget(jid, args);
    if (!target) {
      return say(
        sock,
        jid,
        msg,
        `⚠️ Jalankan \`${CONFIG.PREFIX}addgrup\` di dalam grupnya.`,
      );
    }
    const ok = addGroup(target);
    const name = await groupName(sock, target);
    await say(
      sock,
      jid,
      msg,
      ok
        ? `✅ Grup *${name}* sekarang punya akses.`
        : `Grup *${name}* sudah punya akses.`,
    );
  },

  async delgrup(sock, msg, jid, args) {
    const target = groupTarget(jid, args);
    if (!target) {
      return say(
        sock,
        jid,
        msg,
        `⚠️ Jalankan \`${CONFIG.PREFIX}delgrup\` di dalam grupnya.`,
      );
    }
    const ok = delGroup(target);
    const name = await groupName(sock, target);
    await say(
      sock,
      jid,
      msg,
      ok
        ? `🗑 Akses grup *${name}* dicabut.`
        : `Grup *${name}* memang belum punya akses.`,
    );
  },

  async listakses(sock, msg, jid) {
    const groups = [];
    for (const g of state.groups) groups.push(await groupName(sock, g));
    const text = [
      `*Mode:* ${state.mode}`,
      "",
      `*Orang (${state.users.length}):*`,
      ...(state.users.length ? state.users.map((id) => `• ${id}`) : ["-"]),
      "",
      `*Grup (${groups.length}):*`,
      ...(groups.length ? groups.map((n) => `• ${n}`) : ["-"]),
    ].join("\n");
    await say(sock, jid, msg, text);
  },

  async mode(sock, msg, jid, args) {
    const want = (args[0] || "").toLowerCase();
    if (!["public", "private"].includes(want)) {
      return say(
        sock,
        jid,
        msg,
        `Mode sekarang: *${state.mode}*\nGanti: \`${CONFIG.PREFIX}mode public\` atau \`${CONFIG.PREFIX}mode private\``,
      );
    }
    setMode(want);
    await say(
      sock,
      jid,
      msg,
      want === "public"
        ? "🌐 Mode *public*: semua orang bisa pakai bot."
        : "🔒 Mode *private*: hanya owner, orang, dan grup yang diberi akses.",
    );
  },

  async id(sock, msg, jid) {
    const ids = senderIds(msg);
    const text = [
      `*ID kamu:* ${ids.length ? ids.join(", ") : "-"}`,
      `*Chat:* ${jid}`,
      `*Owner:* ${isOwner(msg) ? "ya" : "bukan"}`,
      `*Akses:* ${hasAccess(msg) ? "ada" : "belum"}`,
    ].join("\n");
    await say(sock, jid, msg, text);
  },
};
