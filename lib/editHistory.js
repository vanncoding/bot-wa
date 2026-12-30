import { unwrap } from "./util.js";

// Simpan di memori saja (bukan file) karena ini cuma buat jaga-jaga kalau
// ada yang mau cek "tadi pesannya apa sebelum diedit", bukan arsip permanen.
// Otomatis hilang kalau bot di-restart -- itu memang disengaja.
const MAX_TRACKED_MESSAGES = 500;
const MAX_VERSIONS_PER_MESSAGE = 20;

const history = new Map(); // id pesan -> [{ text, at }, ...]

function textOf(message) {
  const m = unwrap(message);
  return (
    m.conversation ??
    m.extendedTextMessage?.text ??
    m.imageMessage?.caption ??
    m.videoMessage?.caption ??
    null
  );
}

// Dipanggil sekali waktu pesan PERTAMA kali masuk (sebelum sempat diedit).
export function recordOriginal(msg) {
  const id = msg.key?.id;
  if (!id || history.has(id)) return;
  const text = textOf(msg.message);
  if (text == null) return; // bukan teks/caption, tidak ada yang perlu dilacak
  history.set(id, [{ text, at: Date.now() }]);
  if (history.size > MAX_TRACKED_MESSAGES) {
    history.delete(history.keys().next().value);
  }
}

// Dipanggil tiap kali WhatsApp mengabarkan isi pesan berubah (diedit).
export function recordEdit(id, newMessage, atMs = Date.now()) {
  if (!id) return;
  const text = textOf(newMessage);
  if (text == null) return;

  const list = history.get(id);
  if (!list) {
    // Pesan aslinya belum sempat tercatat (mis. terkirim sebelum bot
    // menyala) -- tetap catat versi ini sebagai titik awal yang kita tahu.
    history.set(id, [{ text, at: atMs }]);
    return;
  }
  if (list[list.length - 1].text === text) return; // isinya sama saja, lewati
  list.push({ text, at: atMs });
  if (list.length > MAX_VERSIONS_PER_MESSAGE) list.shift();
}

export const getHistory = (id) => (id ? history.get(id) || null : null);

// Ini jalur UTAMA buat nangkep edit: WhatsApp mengirim notifikasi edit
// sebagai pesan protokol (sama seperti notifikasi "pesan dihapus" di
// antidelete.js, cuma type-nya 14/MESSAGE_EDIT, bukan 0/REVOKE), lewat
// messages.upsert -- bukan lewat event messages.update. Dites langsung
// dan terbukti ini yang beneran kepanggil.
export function handleEditNotification(msg) {
  const proto = msg.message?.protocolMessage;
  if (!proto || proto.type !== 14 || !proto.key?.id || !proto.editedMessage) return false;
  recordEdit(proto.key.id, proto.editedMessage, Date.now());
  return true;
}
