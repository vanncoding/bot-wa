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
  options = {},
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
