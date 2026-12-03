export function wrapLines(text, maxChars) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = "";
  for (let word of words) {
    while (word.length > maxChars) {
      if (cur) {
        lines.push(cur);
        cur = "";
      }
      lines.push(word.slice(0, maxChars));
      word = word.slice(maxChars);
    }
    if (!cur) cur = word;
    else if ((cur + " " + word).length <= maxChars) cur += " " + word;
    else {
      lines.push(cur);
      cur = word;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export function fitText(text, { boxW, boxH, sizes, charW, lineH }) {
  for (const size of sizes) {
    const maxChars = Math.floor(boxW / (size * charW));
    if (maxChars < 1) continue;
    const lines = wrapLines(text, maxChars);
    if (lines.length * size * lineH <= boxH) return { lines, size };
  }
  const size = sizes[sizes.length - 1];
  const maxChars = Math.max(1, Math.floor(boxW / (size * charW)));
  const maxLines = Math.max(1, Math.floor(boxH / (size * lineH)));
  return { lines: wrapLines(text, maxChars).slice(0, maxLines), size };
}
