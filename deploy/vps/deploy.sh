#!/bin/sh
# Brings the VPS to the latest main and restarts what runs there. Run as root:
#   sh /opt/eldia/deploy/vps/deploy.sh
# It checks the API answers before saying it is done.
set -eu

cd /opt/eldia
sudo -u eldia git pull --ff-only
sudo -u eldia /usr/local/bin/bun install --frozen-lockfile

systemctl restart eldia-api
if systemctl is-enabled --quiet eldia-kyc 2>/dev/null; then
	systemctl restart eldia-kyc
fi

i=0
until curl -fsS http://127.0.0.1:3001/config >/dev/null 2>&1; do
	i=$((i + 1))
	if [ "$i" -ge 30 ]; then
		echo "The API did not answer within 30 seconds. Its log:" >&2
		journalctl -u eldia-api -n 40 --no-pager >&2
		exit 1
	fi
	sleep 1
done
echo "Deployed $(sudo -u eldia git rev-parse --short HEAD). The API answers on 127.0.0.1:3001."
