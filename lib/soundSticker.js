import {
  prepareWAMessageMedia,
  generateWAMessageFromContent,
  proto,
} from "@whiskeysockets/baileys";
import { mediaToSticker, videoToOpus } from "./media.js";

export async function sendSoundSticker(
  sock,
  jid,
  videoBuffer,
  quotedMsg,
  options = {},import crypto from "node:crypto";
import * as Baileys from "@whiskeysockets/baileys";
import { CONFIG } from "../config.js";
import { mediaToSticker, videoToStickerOpus, videoToOpus } from "./media.js";

const { prepareWAMessageMedia, proto } = Baileys;


const AUDIO_FIELD_IN_STICKER = 26;
const AUDIO_STICKER_WRAPPER = 134; 
const FUTURE_PROOF_INNER = 1;
const SIDECAR_FIELD = 18; 

const tag = (field) => (field << 3) | 2; 

function varint(n) {
  const out = [];
  while (n > 127) {
    out.push((n & 127) | 128);
    n >>>= 7;
  }
  out.push(n);
  return Buffer.from(out);
}

const lenDelimited = (field, buf) =>
  Buffer.concat([varint(tag(field)), varint(buf.length), buf]);

let hooksInstalled = false;

function installHooks() {
  if (hooksInstalled) return;

  const origStickerEncode = Sticker.encode;
  Sticker.encode = function (message, writer) {
    const w = origStickerEncode.call(this, message, writer);
    if (message && message.__audioBytes) {
      w.uint32(tag(AUDIO_FIELD_IN_STICKER)).bytes(message.__audioBytes);
    }
    return w;
  };

  const MessageProto = proto.Message;
  const origMessageEncode = MessageProto.encode;
  MessageProto.encode = function (message, writer) {
    if (message && message.__soundWrap && message.stickerMessage) {
      const w = writer || origMessageEncode.call(this, {});
      w.uint32(tag(AUDIO_STICKER_WRAPPER)).fork();
      w.uint32(tag(FUTURE_PROOF_INNER)).fork();
      origMessageEncode.call(this, { stickerMessage: message.stickerMessage }, w);
      w.ldelim();
      w.ldelim();
      return w;
    }
    return origMessageEncode.call(this, message, writer);
  };

  hooksInstalled = true;
}

function makeSidecar(audioBuffer, mediaKey, fileEncSha256, mode) {
  const key = Buffer.from(mediaKey);
  const keys = Buffer.from(
    crypto.hkdfSync(
      "sha256",
      key,
      Buffer.alloc(32),
      Buffer.from("WhatsApp Audio Keys"),
      112,
    ),
  );
  const iv = keys.subarray(0, 16);
  const cipherKey = keys.subarray(16, 48);
  const macKey = keys.subarray(48, 80);

  const cipher = crypto.createCipheriv("aes-256-cbc", cipherKey, iv);
  const enc = Buffer.concat([cipher.update(audioBuffer), cipher.final()]);

  if (fileEncSha256) {
    const mac = crypto
      .createHmac("sha256", macKey)
      .update(iv)
      .update(enc)
      .digest()
      .subarray(0, 10);
    const check = crypto.createHash("sha256").update(enc).update(mac).digest();
    if (!check.equals(Buffer.from(fileEncSha256))) {
      console.warn("[soundSticker] verifikasi enkripsi audio tidak cocok, sidecar dilewati");
      return null;
    }
  }

  const BLOCK = 65536;
  const parts = [];
  for (let n = 0; n < enc.length; n += BLOCK) {
    const chunk =
      mode === "next"
        ? enc.subarray(n, n + BLOCK + 16)
        : Buffer.concat([
            n === 0 ? iv : enc.subarray(n - 16, n),
            enc.subarray(n, n + BLOCK),
          ]);
    parts.push(
      crypto.createHmac("sha256", macKey).update(chunk).digest().subarray(0, 10),
    );
  }
  return Buffer.concat(parts);
}

async function sendNative(sock, jid, { stickerBuffer, audio, wrap, sidecarMode }) {
  installHooks();
  const upload = sock.waUploadToServer;

  const [stickerMedia, audioMedia] = await Promise.all([
    prepareWAMessageMedia(
      {
        sticker: stickerBuffer,
        mimetype: "image/webp",
        isAnimated: true,
        width: 512,
        height: 512,
      },
      { upload },
    ),
    prepareWAMessageMedia(
      {
        audio: audio.buffer,
        mimetype: "audio/ogg; codecs=opus",
        seconds: audio.seconds,
        ptt: false,
      },
      { upload },
    ),
  ]);

  const stMsg = stickerMedia.stickerMessage;
  const auMsg = audioMedia.audioMessage;

  let audioBytes = Buffer.from(proto.Message.AudioMessage.encode(auMsg).finish());
  let sidecarInfo = "off";
  if (sidecarMode !== "off") {
    const sidecar = makeSidecar(
      audio.buffer,
      auMsg.mediaKey,
      auMsg.fileEncSha256,
      sidecarMode,
    );
    if (sidecar) {
      audioBytes = Buffer.concat([audioBytes, lenDelimited(SIDECAR_FIELD, sidecar)]);
      sidecarInfo = `${sidecarMode}:${sidecar.length}B`;
    } else {
      sidecarInfo = "dilewati";
    }
  }

  stMsg.__audioBytes = audioBytes;

  const message =
    wrap === "wrapped"
      ? { stickerMessage: stMsg, __soundWrap: true }
      : { stickerMessage: stMsg };

  const messageId = (Baileys.generateMessageIDV2 || Baileys.generateMessageID)(
    sock.user?.id,
  );

  console.log(
    `[soundSticker] native wrap=${wrap} sidecar=${sidecarInfo} ` +
      `webp=${Math.round(stickerBuffer.length / 1024)}KB ` +
      `opus=${Math.round(audio.buffer.length / 1024)}KB (${audio.seconds}s)`,
  );

  await sock.relayMessage(jid, message, { messageId });
}

async function sendFallback(sock, jid, stickerBuffer, videoBuffer, quotedMsg, duration) {
  await sock.sendMessage(jid, { sticker: stickerBuffer }, { quoted: quotedMsg });
  const vn = await videoToOpus(videoBuffer, duration).catch(() => null);
  if (vn) {
    await sock.sendMessage(
      jid,
      { audio: vn, mimetype: "audio/ogg; codecs=opus", ptt: true },
      { quoted: quotedMsg },
    );
  }
}

export async function sendSoundSticker(
  sock,
  jid,
  videoBuffer,
  quotedMsg,
  options = {},
) {
  const {
    duration = CONFIG.MAX_VIDEO_SECONDS,
    contain = false,
    wrap = CONFIG.SOUND_WRAP,
    sidecar = CONFIG.SOUND_SIDECAR,
    forceSeparate = false,
  } = options;

  const [stickerBuffer, audio] = await Promise.all([
    mediaToSticker(videoBuffer, { isVideo: true, duration, contain }),
    videoToStickerOpus(videoBuffer, Math.min(duration, CONFIG.MAX_AUDIO_SECONDS)).catch(
      () => null,
    ),
  ]);

  if (!audio) {
    await sock.sendMessage(jid, { sticker: stickerBuffer }, { quoted: quotedMsg });
    return { mode: "silent" };
  }

  let reason;
  if (!forceSeparate) {
    try {
      await sendNative(sock, jid, {
        stickerBuffer,
        audio,
        wrap,
        sidecarMode: sidecar,
      });
      return { mode: "native" };
    } catch (err) {
      console.error("[soundSticker] native gagal:", err);
      reason = err.message;
    }
  }

  await sendFallback(sock, jid, stickerBuffer, videoBuffer, quotedMsg, duration);
  return { mode: "fallback", reason };
}
) {
  const { duration = 10, contain = false } = options;

  const [stickerBuffer, audioBuffer] = await Promise.all([
    mediaToSticker(videoBuffer, { isVideo: true, duration, contain }),
    videoToOpus(videoBuffer, duration).catch(() => null),
  ]);

  if (!audioBuffer) {
    await sock.sendMessage(
      jid,
      { sticker: stickerBuffer },
      { quoted: quotedMsg },
    );
    return { mode: "silent" };
  }

  const stickerFields = Object.keys(
    proto?.Message?.StickerMessage?.prototype || {},
  );
  const hasNativeSoundSupport = stickerFields.some((f) =>
    /audio|sound/i.test(f),
  );

  if (hasNativeSoundSupport) {
    const [stickerMedia, audioMedia] = await Promise.all([
      prepareWAMessageMedia(
        { sticker: stickerBuffer },
        { upload: sock.waUploadToServer },
      ),
      prepareWAMessageMedia(
        { audio: audioBuffer, mimetype: "audio/ogg; codecs=opus", ptt: true },
        { upload: sock.waUploadToServer },
      ),
    ]);

    const stickerMessage = {
      ...stickerMedia.stickerMessage,
      isAnimated: true,
      ...(stickerFields.includes("audioMessage")
        ? { audioMessage: audioMedia.audioMessage }
        : {}),
    };

    const waMsg = generateWAMessageFromContent(
      jid,
      { stickerMessage },
      { userJid: sock.user.id, quoted: quotedMsg },
    );

    await sock.relayMessage(jid, waMsg.message, { messageId: waMsg.key.id });
    return { mode: "native" };
  }

  await sock.sendMessage(
    jid,
    { sticker: stickerBuffer },
    { quoted: quotedMsg },
  );
  await sock.sendMessage(
    jid,
    { audio: audioBuffer, mimetype: "audio/ogg; codecs=opus", ptt: true },
    { quoted: quotedMsg },
  );
  return { mode: "fallback" };
}
