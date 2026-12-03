#!/usr/bin/env bash
# Build and deploy programs/clearwake. The keypair stays outside the repo.
set -euo pipefail
cd "$(dirname "$0")/.."

export PATH="${HOME}/.local/share/solana/install/active_release/bin:${HOME}/.local/bin:${PATH}"
SECRETS="${CLEARWAKE_SECRETS_DIR:-/cursor/stores/bot/clearwake/secrets}"
KEY="${SECRETS}/clearwake-deployer.json"
PROG="${SECRETS}/clearwake-program.json"
URL="${SOLANA_RPC_URL:-https://api.devnet.solana.com}"

if ! command -v solana >/dev/null || ! command -v anchor >/dev/null; then
  echo "solana CLI와 anchor CLI가 없습니다."
  exit 1
fi

cargo build-sbf --manifest-path programs/clearwake/Cargo.toml --features "no-entrypoint bpf-entry"
SO="programs/clearwake/target/deploy/clearwake.so"
BYTES="$(wc -c < "$SO" | tr -d ' ')"
MAX_LEN="$((BYTES + 8192))"
echo "binary ${BYTES} bytes, max-len ${MAX_LEN}"
echo "before $(solana balance --url "$URL" --keypair "$KEY")"
solana program deploy "$SO" \
  --program-id "$PROG" \
  --max-len "$MAX_LEN" \
  --url "$URL" \
  --keypair "$KEY" \
  --use-rpc
solana program close --buffers --url "$URL" --keypair "$KEY" || true
echo "after $(solana balance --url "$URL" --keypair "$KEY")"
