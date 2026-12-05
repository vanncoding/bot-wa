import { randomInt } from "node:crypto";
import { extractTargets, digits } from "../access.js";
import {
  settings,
  saveSettings,
  addWarn,
  clearWarn,
  invalidateMeta,
  adminIdSet,
  participantIds,
  findParticipant,
  botIds,
  WARN_LIMIT,
} from "../groups.js";
import { quotedText } from "../util.js";

const ONLY_GROUP = { groupOnly: true };
const GROUP_ADMIN = { groupOnly: true, role: "groupadmin" };
const GROUP_ADMIN_BOT = { groupOnly: true, role: "groupadmin", needBotAdmin: true };

const mentionText = (ids) => ids.map((id) => `@${digits(id)}`).join(" ");

const say = (sock, jid, msg, text, mentions = []) =>
  sock.sendMessage(jid, { text, mentions }, { quoted: msg });

async function changeMembers(ctx, action, label) {
  const { sock, msg, jid, meta, args, prefix, cmd } = ctx;
  const targets = extractTargets(msg, args);
  if (!targets.length) {
    return say(sock, jid, msg, `⚠️ Tentukan orangnya (reply, tag, atau nomor).\nContoh: \`${prefix}${cmd} @nama\``);
  }
  const admins = adminIdSet(meta);
  const mine = botIds(sock);
  const jids = [];
  const skipped = [];

  for (const id of targets) {
    const p = findParticipant(meta, id);
    if (!p) skipped.push(`${id} (bukan anggota grup)`);
    else if (participantIds(p).some((x) => mine.includes(x))) skipped.push("bot sendiri");
    else if (action === "remove" && participantIds(p).some((x) => admins.has(x))) skipped.push(`${id} (admin grup)`);
    else if (action === "promote" && p.admin) skipped.push(`${id} (sudah admin)`);
    else if (action === "demote" && !p.admin) skipped.push(`${id} (bukan admin)`);
    else jids.push(p.id);
  }

  if (!jids.length) {
    return say(sock, jid, msg, `⚠️ Tidak ada yang bisa diproses:\n${skipped.map((s) => `• ${s}`).join("\n")}`);
  }
  await sock.groupParticipantsUpdate(jid, jids, action);
  invalidateMeta(jid);
  const extra = skipped.length ? `\n\nDilewati:\n${skipped.map((s) => `• ${s}`).join("\n")}` : "";
  await say(sock, jid, msg, `${label}: ${mentionText(jids)}${extra}`, jids);
}

export const groupCommands = [
  {
    name: "tagall",
    aliases: ["everyone"],
    section: "Grup",
    ...GROUP_ADMIN,
    desc: "Tag semua anggota grup",
    usage: "{p}tagall pesan opsional",
    example: "{p}tagall Rapat jam 8 ya",
    async run({ sock, jid, meta, args }) {
      const ids = meta.participants.map((p) => p.id);
      const note = args.join(" ").trim() || "Perhatian semuanya!";
      await sock.sendMessage(jid, {
        text: `📢 *${note}*\n\n${ids.map((id) => `• @${digits(id)}`).join("\n")}`,
        mentions: ids,
      });
    },
  },
  {
    name: "hidetag",
    aliases: ["ht"],
    section: "Grup",
    ...GROUP_ADMIN,
    desc: "Tag semua anggota tanpa menampilkan daftarnya",
    usage: "{p}hidetag teks",
    example: "{p}hidetag Jangan lupa iuran bulan ini",
    notes: ["Bisa juga reply pesan lalu ketik {p}hidetag"],
    async run({ sock, msg, jid, meta, args, prefix, reply }) {
      const text = args.join(" ").trim() || quotedText(msg);
      if (!text) return reply(`⚠️ Tulis pesannya.\nContoh: \`${prefix}hidetag Jangan lupa iuran\``);
      await sock.sendMessage(jid, { text, mentions: meta.participants.map((p) => p.id) });
    },
  },
  {
    name: "kick",
    section: "Grup",
    ...GROUP_ADMIN_BOT,
    desc: "Keluarkan anggota dari grup",
    usage: "{p}kick @nama",
    example: "Reply pesan orangnya lalu ketik {p}kick",
    notes: ["Cara menentukan orang: tag, reply, atau ketik nomornya", "Bot harus jadi admin grup"],
    run: (ctx) => changeMembers(ctx, "remove", "🚪 Dikeluarkan"),
  },
  {
    name: "promote",
    section: "Grup",
    ...GROUP_ADMIN_BOT,
    desc: "Jadikan anggota admin grup",
    usage: "{p}promote @nama",
    example: "{p}promote @nama",
    run: (ctx) => changeMembers(ctx, "promote", "👑 Jadi admin"),
  },
  {
    name: "demote",
    section: "Grup",
    ...GROUP_ADMIN_BOT,
    desc: "Turunkan admin grup jadi anggota biasa",
    usage: "{p}demote @nama",
    example: "{p}demote @nama",
    run: (ctx) => changeMembers(ctx, "demote", "⬇️ Bukan admin lagi"),
  },
  {
    name: "grup",
    section: "Grup",
    ...GROUP_ADMIN_BOT,
    desc: "Buka atau tutup grup (hanya admin yang boleh kirim pesan)",
    usage: "{p}grup buka / tutup",
    example: "{p}grup tutup",
    async run({ sock, jid, args, prefix, reply }) {
      const v = (args[0] || "").toLowerCase();
      if (!["buka", "tutup"].includes(v)) return reply(`⚠️ Contoh: \`${prefix}grup tutup\` atau \`${prefix}grup buka\``);
      await sock.groupSettingUpdate(jid, v === "tutup" ? "announcement" : "not_announcement");
      invalidateMeta(jid);
      await reply(v === "tutup" ? "🔒 Grup ditutup. Hanya admin yang bisa mengirim pesan." : "🔓 Grup dibuka. Semua anggota bisa mengirim pesan.");
    },
  },
  {
    name: "linkgrup",
    section: "Grup",
    ...GROUP_ADMIN_BOT,
    desc: "Ambil link undangan grup",
    usage: "{p}linkgrup",
    example: "{p}linkgrup",
    async run({ sock, jid, reply }) {
      await reply(`🔗 https://chat.whatsapp.com/${await sock.groupInviteCode(jid)}`);
    },
  },
  {
    name: "infogrup",
    aliases: ["gcinfo"],
    section: "Grup",
    ...ONLY_GROUP,
    desc: "Info grup ini",
    usage: "{p}infogrup",
    example: "{p}infogrup",
    async run({ jid, meta, reply }) {
      const cfg = settings(jid);
      const admins = meta.participants.filter((p) => p.admin).length;
      const created = meta.creation
        ? new Date(meta.creation * 1000).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })
        : "-";
      await reply(
        [
          `👥 *${meta.subject}*`,
          `• Anggota: ${meta.participants.length}`,
          `• Admin: ${admins}`,
          `• Dibuat: ${created}`,
          `• Anti-link: ${cfg.antilink ? (cfg.antilinkMode === "all" ? "aktif (semua link)" : "aktif (link grup WA)") : "mati"}`,
          `• Sambutan anggota baru: ${cfg.welcome ? "aktif" : "mati"}`,
          meta.desc ? `\n📝 ${String(meta.desc).slice(0, 400)}` : "",
        ].filter(Boolean).join("\n"),
      );
    },
  },
  {
    name: "adminlist",
    aliases: ["listadmingrup"],
    section: "Grup",
    ...ONLY_GROUP,
    desc: "Daftar admin grup ini",
    usage: "{p}adminlist",
    example: "{p}adminlist",
    async run({ sock, jid, msg, meta }) {
      const ids = meta.participants.filter((p) => p.admin).map((p) => p.id);
      await say(sock, jid, msg, `👑 *Admin grup (${ids.length})*\n${ids.map((id) => `• @${digits(id)}`).join("\n")}`, ids);
    },
  },
  {
    name: "aturan",
    aliases: ["rules"],
    section: "Grup",
    ...ONLY_GROUP,
    desc: "Lihat aturan grup",
    usage: "{p}aturan",
    example: "{p}aturan",
    async run({ jid, reply, prefix }) {
      const rules = settings(jid).rules;
      await reply(rules ? `📜 *Aturan grup*\n\n${rules}` : `Grup ini belum punya aturan. Admin bisa mengaturnya dengan \`${prefix}setaturan\`.`);
    },
  },
  {
    name: "setaturan",
    section: "Grup",
    ...GROUP_ADMIN,
    desc: "Atur aturan grup",
    usage: "{p}setaturan teks aturan",
    example: "{p}setaturan 1. Sopan 2. Dilarang spam",
    notes: ["{p}setaturan hapus → menghapus aturan"],
    async run({ jid, args, reply, prefix }) {
      const text = args.join(" ").trim();
      if (!text) return reply(`⚠️ Tulis aturannya.\nContoh: \`${prefix}setaturan 1. Sopan 2. Dilarang spam\``);
      const cfg = settings(jid);
      cfg.rules = text.toLowerCase() === "hapus" ? "" : text.slice(0, 1500);
      saveSettings();
      await reply(cfg.rules ? "✅ Aturan grup disimpan." : "🗑 Aturan grup dihapus.");
    },
  },
  {
    name: "antilink",
    section: "Grup",
    ...GROUP_ADMIN,
    desc: "Hapus otomatis pesan berisi link",
    usage: "{p}antilink on / off / semua",
    example: "{p}antilink on",
    notes: [
      "on = hapus link grup WhatsApp, semua = hapus semua link",
      "Pelanggar mendapat peringatan, dan dikeluarkan di peringatan ke-3",
      "Bot harus jadi admin grup. Admin grup tidak kena",
    ],
    async run({ jid, args, reply, prefix }) {
      const cfg = settings(jid);
      const v = (args[0] || "").toLowerCase();
      if (v === "on") Object.assign(cfg, { antilink: true, antilinkMode: "wa" });
      else if (v === "semua") Object.assign(cfg, { antilink: true, antilinkMode: "all" });
      else if (v === "off") cfg.antilink = false;
      else {
        return reply(
          `Anti-link: *${cfg.antilink ? (cfg.antilinkMode === "all" ? "aktif (semua link)" : "aktif (link grup WA)") : "mati"}*\nGanti: \`${prefix}antilink on\`, \`${prefix}antilink semua\`, atau \`${prefix}antilink off\``,
        );
      }
      saveSettings();
      await reply(cfg.antilink ? `🛡 Anti-link *aktif* (${cfg.antilinkMode === "all" ? "semua link" : "link grup WhatsApp"}).` : "Anti-link *dimatikan*.");
    },
  },
  {
    name: "welcome",
    section: "Grup",
    ...GROUP_ADMIN,
    desc: "Sambut anggota baru dan lepas anggota yang keluar",
    usage: "{p}welcome on / off",
    example: "{p}welcome on",
    notes: ["Ubah isi sambutan dengan {p}setwelcome"],
    async run({ jid, args, reply, prefix }) {
      const cfg = settings(jid);
      const v = (args[0] || "").toLowerCase();
      if (!["on", "off"].includes(v)) {
        return reply(`Sambutan: *${cfg.welcome ? "aktif" : "mati"}*\nGanti: \`${prefix}welcome on\` atau \`${prefix}welcome off\``);
      }
      cfg.welcome = v === "on";
      saveSettings();
      await reply(cfg.welcome ? "👋 Sambutan anggota baru *aktif*." : "Sambutan *dimatikan*.");
    },
  },
  {
    name: "setwelcome",
    section: "Grup",
    ...GROUP_ADMIN,
    desc: "Atur isi pesan sambutan",
    usage: "{p}setwelcome teks sambutan",
    example: "{p}setwelcome Halo {user}, selamat datang di {grup}!",
    notes: ["{user} = nama anggota baru, {grup} = nama grup", "{p}setwelcome reset → kembali ke bawaan"],
    async run({ jid, args, reply, prefix }) {
      const text = args.join(" ").trim();
      if (!text) return reply(`⚠️ Tulis isinya.\nContoh: \`${prefix}setwelcome Halo {user}, selamat datang di {grup}!\``);
      const cfg = settings(jid);
      cfg.welcomeText = text.toLowerCase() === "reset" ? "" : text.slice(0, 800);
      saveSettings();
      await reply(cfg.welcomeText ? "✅ Pesan sambutan disimpan." : "✅ Pesan sambutan dikembalikan ke bawaan.");
    },
  },
  {
    name: "warn",
    section: "Grup",
    ...GROUP_ADMIN,
    desc: "Beri peringatan ke anggota",
    usage: "{p}warn @nama alasan",
    example: "Reply pesan orangnya lalu ketik {p}warn spam",
    notes: [`Peringatan ke-${WARN_LIMIT} otomatis mengeluarkan anggota (bot harus admin grup)`],
    async run({ sock, msg, jid, meta, args, reply, prefix }) {
      const targets = extractTargets(msg, args.filter((a) => /^\+?[\d-]{8,}$/.test(a)));
      if (!targets.length) return reply(`⚠️ Tentukan orangnya.\nContoh: \`${prefix}warn @nama spam\``);
      const admins = adminIdSet(meta);
      const reason = args.filter((a) => !a.startsWith("@") && !/^\+?[\d-]{8,}$/.test(a)).join(" ").trim();
      const lines = [];
      const kicked = [];
      for (const id of targets) {
        const p = findParticipant(meta, id);
        if (!p) {
          lines.push(`• ${id}: bukan anggota grup`);
          continue;
        }
        if (participantIds(p).some((x) => admins.has(x))) {
          lines.push(`• @${digits(p.id)}: admin tidak bisa diberi peringatan`);
          continue;
        }
        const count = addWarn(jid, id);
        lines.push(`• @${digits(p.id)}: peringatan ${count}/${WARN_LIMIT}${count >= WARN_LIMIT ? " (batas tercapai)" : ""}`);
        if (count >= WARN_LIMIT) kicked.push(p);
      }
      await say(sock, jid, msg, `⚠️ *Peringatan*${reason ? `\nAlasan: ${reason}` : ""}\n${lines.join("\n")}`, targets.map((id) => findParticipant(meta, id)?.id).filter(Boolean));
      for (const p of kicked) {
        try {
          await sock.groupParticipantsUpdate(jid, [p.id], "remove");
          clearWarn(jid, participantIds(p)[0]);
          invalidateMeta(jid);
        } catch {
          await reply(`Tidak bisa mengeluarkan @${digits(p.id)}. Pastikan bot adalah admin grup.`);
        }
      }
    },
  },
  {
    name: "unwarn",
    section: "Grup",
    ...GROUP_ADMIN,
    desc: "Hapus peringatan anggota",
    usage: "{p}unwarn @nama",
    example: "{p}unwarn @nama",
    async run({ msg, jid, args, reply, prefix }) {
      const targets = extractTargets(msg, args);
      if (!targets.length) return reply(`⚠️ Contoh: \`${prefix}unwarn @nama\``);
      const cleared = targets.filter((id) => clearWarn(jid, id) > 0);
      await reply(cleared.length ? `✅ Peringatan direset untuk ${cleared.length} orang.` : "Orang itu tidak punya peringatan.");
    },
  },
  {
    name: "cekwarn",
    section: "Grup",
    ...GROUP_ADMIN,
    desc: "Lihat daftar anggota yang punya peringatan",
    usage: "{p}cekwarn",
    example: "{p}cekwarn",
    async run({ sock, msg, jid }) {
      const entries = Object.entries(settings(jid).warns).filter(([, n]) => n > 0);
      if (!entries.length) return say(sock, jid, msg, "Belum ada anggota yang diberi peringatan.");
      await say(sock, jid, msg, `⚠️ *Daftar peringatan*\n${entries.map(([id, n]) => `• @${id}: ${n}/${WARN_LIMIT}`).join("\n")}`, entries.map(([id]) => `${id}@s.whatsapp.net`));
    },
  },
  {
    name: "polling",
    aliases: ["poll"],
    section: "Grup",
    desc: "Bikin polling",
    usage: "{p}polling pertanyaan|pilihan 1|pilihan 2",
    example: "{p}polling Makan di mana?|Warteg|Bakso|Nasi goreng",
    notes: ["Minimal 2 pilihan, maksimal 12"],
    async run({ sock, jid, msg, args, reply, prefix }) {
      const parts = args.join(" ").split("|").map((s) => s.trim()).filter(Boolean);
      const [name, ...values] = parts;
      if (!name || values.length < 2 || values.length > 12) {
        return reply(`⚠️ Format: \`${prefix}polling pertanyaan|pilihan 1|pilihan 2\` (2 sampai 12 pilihan).`);
      }
      await sock.sendMessage(jid, { poll: { name: name.slice(0, 200), values: values.map((v) => v.slice(0, 100)), selectableCount: 1 } }, { quoted: msg });
    },
  },
  {
    name: "undian",
    aliases: ["acakmember"],
    section: "Grup",
    ...GROUP_ADMIN,
    desc: "Pilih anggota secara acak (undian)",
    usage: "{p}undian jumlah",
    example: "{p}undian 3",
    async run({ sock, msg, jid, meta, args }) {
      const mine = botIds(sock);
      const pool = meta.participants.filter((p) => !participantIds(p).some((x) => mine.includes(x))).map((p) => p.id);
      const n = Math.min(Math.max(parseInt(args[0], 10) || 1, 1), 10, pool.length);
      const winners = [];
      while (winners.length < n) winners.push(...pool.splice(randomInt(pool.length), 1));
      await say(sock, jid, msg, `🎉 *Pemenang undian*\n${winners.map((id, i) => `${i + 1}. @${digits(id)}`).join("\n")}`, winners);
    },
  },
];
