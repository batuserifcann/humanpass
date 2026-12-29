#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ -z "${HP_STAND_PASSPHRASE:-}" ]]; then
  IFS= read -rs -p 'Arşiv parolası (en az 16 karakter): ' HP_STAND_PASSPHRASE
  printf '\n'
  if [[ "${1:-serve}" == serve && ! -f "${HP_STAND_DIRECTORY:-$HOME/Library/Application Support/HumanPass Stand}/vault.json" ]]; then
    IFS= read -rs -p 'Yeni arşiv parolasını tekrar girin: ' password_confirmation
    printf '\n'
    if [[ "$password_confirmation" != "$HP_STAND_PASSPHRASE" ]]; then
      printf 'Parolalar eşleşmiyor.\n' >&2
      exit 1
    fi
    unset password_confirmation
  fi
fi
export HP_STAND_PASSPHRASE
exec node scripts/stand-record.mjs "$@"
