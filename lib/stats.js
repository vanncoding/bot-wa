import { jsonStore } from "./db.js";

const db = jsonStore("stats", { total: 0, commands: {}, since: new Date().toISOString() });

export function countCommand(name) {
  db.data.total += 1;
  db.data.commands[name] = (db.data.commands[name] || 0) + 1;
  db.save();
}

export function statsSummary(top = 10) {
  const ranked = Object.entries(db.data.commands)
    .sort((a, b) => b[1] - a[1])
    .slice(0, top);
  return { total: db.data.total, since: db.data.since, ranked };
}
