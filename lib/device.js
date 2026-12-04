import fs from "node:fs";
import { Browsers } from "@whiskeysockets/baileys";
import { CONFIG } from "../config.js";

export const deviceProfile = () =>
  String(CONFIG.DEVICE_PROFILE || "ubuntu").toLowerCase();

export function pickBrowser() {
  if (deviceProfile() === "android") {
    if (typeof Browsers.androidPhone === "function")
      return Browsers.androidPhone("Chrome");
    if (typeof Browsers.android === "function")
      return Browsers.android("Chrome");
    return ["Android", "Android", "14"];
  }
  return Browsers.ubuntu("Chrome");
}

export function baileysVersion() {
  try {
    const file = "./node_modules/@whiskeysockets/baileys/package.json";
    return JSON.parse(fs.readFileSync(file, "utf8")).version;
  } catch {
    return "tidak diketahui";
  }
}
