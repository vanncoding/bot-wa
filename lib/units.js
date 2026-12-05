const GROUPS = {
  panjang: { mm: 0.001, cm: 0.01, m: 1, km: 1000, in: 0.0254, ft: 0.3048, yd: 0.9144, mi: 1609.344 },
  massa: { mg: 0.000001, g: 0.001, kg: 1, ton: 1000, oz: 0.028349523125, lb: 0.45359237 },
  volume: { ml: 0.001, l: 1, gal: 3.785411784, cup: 0.2365882365 },
  data: { b: 1, kb: 1024, mb: 1024 ** 2, gb: 1024 ** 3, tb: 1024 ** 4 },
  kecepatan: { ms: 1, kmh: 1 / 3.6, mph: 0.44704, knot: 0.514444 },
  waktu: { detik: 1, menit: 60, jam: 3600, hari: 86400, minggu: 604800 },
};

const ALIAS = {
  meter: "m", kilometer: "km", sentimeter: "cm", milimeter: "mm", inch: "in", kaki: "ft", mil: "mi",
  gram: "g", kilogram: "kg", pon: "lb", ons: "oz", liter: "l", mililiter: "ml", galon: "gal",
  byte: "b", kib: "kb", mib: "mb", gib: "gb", "km/h": "kmh", kph: "kmh", "m/s": "ms", knots: "knot",
  s: "detik", sec: "detik", second: "detik", min: "menit", h: "jam", hour: "jam", day: "hari", d: "hari",
  celsius: "c", fahrenheit: "f", kelvin: "k",
};

const TEMPS = ["c", "f", "k"];

const norm = (u) => {
  const key = String(u).toLowerCase();
  return ALIAS[key] || key;
};

export function convert(value, fromRaw, toRaw) {
  const from = norm(fromRaw);
  const to = norm(toRaw);

  if (TEMPS.includes(from) || TEMPS.includes(to)) {
    if (!TEMPS.includes(from) || !TEMPS.includes(to)) throw new Error("Satuan suhu hanya bisa ke satuan suhu (c, f, k).");
    const kelvin = from === "c" ? value + 273.15 : from === "f" ? ((value - 32) * 5) / 9 + 273.15 : value;
    return to === "c" ? kelvin - 273.15 : to === "f" ? ((kelvin - 273.15) * 9) / 5 + 32 : kelvin;
  }

  for (const table of Object.values(GROUPS)) {
    if (from in table && to in table) return (value * table[from]) / table[to];
  }
  throw new Error(`Satuan "${fromRaw}" dan "${toRaw}" tidak cocok atau tidak dikenal.`);
}

export const unitList = () =>
  Object.entries(GROUPS)
    .map(([name, table]) => `*${name}:* ${Object.keys(table).join(", ")}`)
    .concat("*suhu:* c, f, k");
