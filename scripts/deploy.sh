#!/usr/bin/env bash
# Lädt dist/ per SFTP oder FTPS auf den Webserver (lftp mirror, nur geänderte Dateien).
# Zugangsdaten in .env (siehe .env.example). Remote-Dateien, die es lokal nicht mehr gibt,
# werden nur mit DEPLOY_DELETE=1 gelöscht – vorher sicherstellen, dass DEPLOY_PATH nur die Website enthält.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .env ] && set -a && . ./.env && set +a
: "${DEPLOY_HOST:?DEPLOY_HOST fehlt in .env}" "${DEPLOY_USER:?DEPLOY_USER fehlt in .env}" "${DEPLOY_PATH:?DEPLOY_PATH fehlt in .env}"
command -v lftp >/dev/null || { echo "lftp fehlt: sudo apt install lftp"; exit 1; }
[ -d dist ] || { echo "dist/ fehlt – erst npm run build"; exit 1; }

DELETE=""; [ "${DEPLOY_DELETE:-0}" = "1" ] && DELETE="--delete"
# Passwort optional: ohne DEPLOY_PASSWORD nutzt lftp den SSH-Key bzw. fragt nach.
AUTH="$DEPLOY_USER,${DEPLOY_PASSWORD:-}"
# DEPLOY_PROTOCOL=ftps für FTP-Unterzugänge (z.B. all-inkl), sonst sftp
if [ "${DEPLOY_PROTOCOL:-sftp}" = "ftps" ]; then
  URL="ftp://$DEPLOY_HOST:${DEPLOY_PORT:-21}"; OPTS="set ftp:ssl-force true; set ftp:ssl-protect-data true; set ssl:verify-certificate true;"
else
  URL="sftp://$DEPLOY_HOST:${DEPLOY_PORT:-22}"; OPTS="set sftp:auto-confirm yes;"
fi
lftp -u "$AUTH" "$URL" -e "
  $OPTS
  set net:max-retries 2;
  mirror --reverse --only-newer --parallel=4 --verbose=1 $DELETE dist/ $DEPLOY_PATH;
  bye"
echo "deploy: fertig → https://hemislop.de"
