#!/data/data/com.termux/files/usr/bin/bash
cd "$(dirname "$0")"
export BOT_LOOP=1
termux-wake-lock 2>/dev/null
while true; do
  node index.js
  code=$?
  if [ "$code" -eq 130 ] || [ "$code" -eq 143 ]; then
    echo "Bot dihentikan."
    break
  fi
  echo "Bot berhenti (kode $code), mulai ulang dalam 3 detik..."
  sleep 3
done
