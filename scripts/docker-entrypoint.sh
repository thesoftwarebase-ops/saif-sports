#!/bin/sh
set -eu

# Coolify mounts the persistent uploads volume over /app/uploads at runtime.
# When the named volume was first created by a root-owned mountpoint (or by an
# older image without /app/uploads), the volume root is not writable by the
# non-root app user. Repair ownership as root, then drop privileges.
if [ "$(id -u)" = "0" ]; then
  uploads_dir="${UPLOADS_DIR:-/app/uploads}"
  mkdir -p "$uploads_dir"
  chown -R nextjs:nodejs "$uploads_dir"
  exec su-exec nextjs:nodejs "$@"
fi

exec "$@"
