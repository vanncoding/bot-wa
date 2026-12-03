export function calculate(input) {
  const src = String(input)
    .toLowerCase()
    .replace(/×|x/g, "*")
    .replace(/÷/g, "/")
    .replace(/\*\*/g, "^")
    .replace(/,/g, ".")
    .replace(/\s+/g, "");

  if (!src) throw new Error("Ekspresi kosong.");
  if (!/^[0-9+\-*/^%().]+$/.test(src)) {
    throw new Error("Hanya angka dan operator + - * / ^ % ( ) yang didukung.");
  }

  let i = 0;
  const peek = () => src[i];

  function number() {
    const hit = src.slice(i).match(/^(\d+\.?\d*|\.\d+)/);
    if (!hit) throw new Error("Ekspresi tidak valid.");
    i += hit[0].length;
    return parseFloat(hit[0]);
  }

  function primary() {
    if (peek() === "(") {
      i++;
      const v = expr();
      if (peek() !== ")") throw new Error("Kurung tidak seimbang.");
      i++;
      return v;
    }
    return number();
  }

  function postfix() {
    let v = primary();
    while (peek() === "%") {
      i++;
      v /= 100;
    }
    return v;
  }

  function power() {
    const base = postfix();
    if (peek() === "^") {
      i++;
      return Math.pow(base, unary());
    }
    return base;
  }

  function unary() {
    if (peek() === "-") {
      i++;
      return -unary();
    }
    if (peek() === "+") {
      i++;
      return unary();
    }
    return power();
  }

  function term() {
    let v = unary();
    while (peek() === "*" || peek() === "/") {
      const op = src[i++];
      const r = unary();
      if (op === "*") v *= r;
      else {
        if (r === 0) throw new Error("Tidak bisa dibagi nol.");
        v /= r;
      }
    }
    return v;
  }

  function expr() {
    let v = term();
    while (peek() === "+" || peek() === "-") {
      const op = src[i++];
      const r = term();
      v = op === "+" ? v + r : v - r;
    }
    return v;
  }

  const result = expr();
  if (i < src.length) throw new Error("Ekspresi tidak valid.");
  if (!Number.isFinite(result)) throw new Error("Hasil terlalu besar.");
  return result;
}

export const formatNumber = (n) => String(Number(n.toFixed(10)));
