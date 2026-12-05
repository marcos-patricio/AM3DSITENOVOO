#!/usr/bin/env bash
set -euo pipefail
set +x
umask 077
exec python3 "$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)/run.py" "$@"
