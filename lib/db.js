import fs from "node:fs";
import path from "node:path";

const stores = [];

export function jsonStore(name, fallback) {
  const file = path.join("data", `${name}.json`);
  let loaded = {};
  try {
    loaded = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {}
  const data = { ...structuredClone(fallback), ...loaded };
  let timer = null;

  const write = () => {
    fs.mkdirSync("data", { recursive: true });
    fs.writeFileSync(file, JSON.stringify(data));
  };

  const store = {
    data,
    file,
    save() {
      clearTimeout(timer);
      timer = setTimeout(write, 300);
      timer.unref?.();
    },
    flush() {
      clearTimeout(timer);
      write();
    },
  };
  stores.push(store);
  return store;
}

export const flushAll = () => stores.forEach((s) => s.flush());

process.on("exit", flushAll);
