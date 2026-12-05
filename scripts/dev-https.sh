#!/usr/bin/env bash
# Local HTTPS Next.js server so phones on the LAN can use mic/GPS.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if ! command -v mkcert >/dev/null 2>&1; then
  echo "mkcert is required. Install it (e.g. pacman -S mkcert / brew install mkcert), then re-run."
  exit 1
fi

mkdir -p certificates

LAN_IP="$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{for (i=1;i<=NF;i++) if ($i=="src") {print $(i+1); exit}}' || true)"
if [[ -z "${LAN_IP}" ]]; then
  LAN_IP="$(ip -4 -o addr show scope global 2>/dev/null | awk '{print $4}' | cut -d/ -f1 | head -n1 || true)"
fi

NAMES=(localhost 127.0.0.1 ::1)
if [[ -n "${LAN_IP}" ]]; then
  NAMES+=("${LAN_IP}")
fi

echo "Issuing certificate for: ${NAMES[*]}"
mkcert -key-file certificates/dev-key.pem -cert-file certificates/dev.pem "${NAMES[@]}"

# Trust on this machine (no-op if already installed).
mkcert -install >/dev/null 2>&1 || true

PORT="${PORT:-3000}"
CA_ROOT="$(mkcert -CAROOT)"

echo
echo "HTTPS ready."
echo "  Stop any other \`pnpm dev\` first (Next allows only one per project)."
echo "  This machine:  https://localhost:${PORT}/?demo=1"
if [[ -n "${LAN_IP}" ]]; then
  echo "  Phone (same Wi‑Fi): https://${LAN_IP}:${PORT}/?demo=1"
fi
echo
echo "First time on a phone: install the local CA so Chrome trusts the cert."
echo "  CA file: ${CA_ROOT}/rootCA.pem"
echo "  Android: copy that file to the phone → Settings → Security → Install a certificate → CA certificate"
echo "  iOS: AirDrop/email the .pem → Settings → Profile Downloaded → Install, then enable Full Trust for it"
echo

exec pnpm exec next dev \
  --experimental-https \
  --experimental-https-key ./certificates/dev-key.pem \
  --experimental-https-cert ./certificates/dev.pem \
  -H 0.0.0.0 \
  -p "${PORT}"
