export const recentMessages = new Map();

export function remember(msg) {
  const id = msg.key?.id;
  if (!id) return;
  recentMessages.set(id, msg);
  if (recentMessages.size > 800) {
    recentMessages.delete(recentMessages.keys().next().value);
  }
}
