import { isAiOn, setAiOn, getStatus, setStatus, resetConversation } from "../aiState.js";
import { extractTargets } from "../access.js";

// section: "AI" sengaja TIDAK ada di daftar USER_SECTIONS atau
// ADMIN_SECTIONS di lib/cmd/menu.js, dan hidden: true membuat menu.js
// menolak detailnya juga walau diketik manual (.menu aion dsb). Jadi
// perintah ini tidak pernah muncul di .menu/.menuadmin/.menugrup,
// sesuai permintaan: owner yang pegang kendali sendiri, bukan lewat menu.
export const aiCommands = [
  {
    name: "aion",
    section: "AI",
    role: "owner",
    hidden: true,
    desc: "Nyalakan AI auto-reply untuk semua chat pribadi",
    usage: "{p}aion status sibuk (opsional)",
    example: "{p}aion lagi kuliah sampai jam 3",
    async run({ args, reply }) {
      const text = args.join(" ").trim();
      if (text) setStatus(text);
      setAiOn(true);
      await reply(`🤖 AI auto-reply *aktif* untuk semua chat pribadi.${text ? `\nStatus: ${text}` : ""}`);
    },
  },
  {
    name: "aioff",
    section: "AI",
    role: "owner",
    hidden: true,
    desc: "Matikan AI auto-reply",
    usage: "{p}aioff",
    example: "{p}aioff",
    async run({ reply }) {
      setAiOn(false);
      await reply("🤖 AI auto-reply *dimatikan*.");
    },
  },
  {
    name: "aistatus",
    aliases: ["aicek"],
    section: "AI",
    role: "owner",
    hidden: true,
    desc: "Lihat atau ubah status sibuk tanpa mengubah on/off",
    usage: "{p}aistatus status baru",
    example: "{p}aistatus lagi rapat sampai sore",
    notes: ["Tanpa teks = cuma menampilkan status & on/off saat ini"],
    async run({ args, reply }) {
      const text = args.join(" ").trim();
      if (!text) {
        return reply(`🤖 AI: *${isAiOn() ? "aktif" : "mati"}*\nStatus saat ini: ${getStatus() || "(kosong)"}`);
      }
      setStatus(text);
      await reply(`✅ Status diperbarui: ${text}`);
    },
  },
  {
    name: "aireset",
    section: "AI",
    role: "owner",
    hidden: true,
    desc: "Hapus riwayat obrolan AI dengan satu kontak",
    usage: "{p}aireset nomor",
    example: "{p}aireset 08123456789",
    notes: ["Bisa juga reply pesan orangnya, atau tag"],
    async run({ msg, args, reply }) {
      const targets = extractTargets(msg, args);
      if (!targets.length) return reply("⚠️ Tentukan kontaknya (reply, tag, atau nomor).");
      let cleared = 0;
      for (const id of targets) {
        if (resetConversation(`${id}@s.whatsapp.net`)) cleared++;
        if (resetConversation(`${id}@lid`)) cleared++;
      }
      await reply(
        cleared
          ? `🗑 Riwayat obrolan direset untuk ${cleared} kontak.`
          : "Tidak ada riwayat yang cocok untuk direset (coba reply pesan orangnya langsung).",
      );
    },
  },
];
