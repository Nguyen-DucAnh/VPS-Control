#!/usr/bin/env bash
# Installs, updates or removes VPS Control as a systemd service on the server that runs the Beszel hub.
#
#   curl -fsSL https://raw.githubusercontent.com/Nguyen-DucAnh/VPS-Control/main/deploy/install.sh -o install.sh
#   sudo bash install.sh            # install or update to the latest release
#   sudo bash install.sh -u         # uninstall
#
# Settings (environment variables): LISTEN (default 127.0.0.1:18092), HUB_URL (default
# http://127.0.0.1:18091), VERSION (a tag such as v0.1.0; default the latest release).
set -euo pipefail

REPO="Nguyen-DucAnh/VPS-Control"
LISTEN="${LISTEN:-127.0.0.1:18092}"
HUB_URL="${HUB_URL:-http://127.0.0.1:18091}"
VERSION="${VERSION:-latest}"
DIR="/opt/vps-control"
UNIT="/etc/systemd/system/vps-control.service"

fail() { echo "Lỗi: $*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || fail "hãy chạy bằng sudo"

if [ "${1:-}" = "-u" ]; then
  systemctl disable --now vps-control.service 2>/dev/null || true
  rm -f "$UNIT"
  systemctl daemon-reload
  rm -rf "$DIR"
  id -u vps-control >/dev/null 2>&1 && userdel vps-control || true
  echo "Đã gỡ VPS Control."
  exit 0
fi

case "$(uname -m)" in
  x86_64 | amd64) ARCH=amd64 ;;
  aarch64 | arm64) ARCH=arm64 ;;
  *) fail "chưa hỗ trợ kiến trúc $(uname -m)" ;;
esac

if [ "$VERSION" = "latest" ]; then
  BASE="https://github.com/$REPO/releases/latest/download"
else
  BASE="https://github.com/$REPO/releases/download/$VERSION"
fi
FILE="vps-control_linux_$ARCH.tar.gz"

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
echo "Đang tải $FILE ($VERSION)..."
curl -fsSL "$BASE/$FILE" -o "$TMP/$FILE" || fail "không tải được $BASE/$FILE"
curl -fsSL "$BASE/checksums.txt" -o "$TMP/checksums.txt" || fail "không tải được checksums.txt"
(cd "$TMP" && grep " $FILE\$" checksums.txt | sha256sum -c -) || fail "checksum không khớp"
tar -xzf "$TMP/$FILE" -C "$TMP"

id -u vps-control >/dev/null 2>&1 || useradd --system --home-dir /nonexistent --shell /usr/sbin/nologin vps-control
mkdir -p "$DIR"
install -m 0755 "$TMP/vps-control" "$DIR/vps-control"

cat >"$UNIT" <<EOF
[Unit]
Description=VPS Control (macOS-style dashboard for Beszel)
After=network.target

[Service]
User=vps-control
Environment=LISTEN=$LISTEN
Environment=HUB_URL=$HUB_URL
ExecStart=$DIR/vps-control
# the file browser's SSH key and per-server settings, in /var/lib/vps-control
StateDirectory=vps-control
StateDirectoryMode=0700
Restart=always
RestartSec=5
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable --quiet vps-control.service
systemctl restart vps-control.service
sleep 1
systemctl is-active --quiet vps-control.service || { systemctl status vps-control.service --no-pager; fail "dịch vụ không chạy"; }
echo "VPS Control $("$DIR/vps-control" -version) đang chạy ở $LISTEN, lấy số liệu từ $HUB_URL."
