#!/usr/bin/env bash
# Sets up scheduled maintenance on the server that runs housedash (Debian or Ubuntu).
# Safe to run again, for example after changing the schedule.
#
# Usage: sudo bash scripts/maintenance/install.sh
#   MAINTENANCE_SCHEDULE="Sun 04:00" changes when the weekly run starts (server time).

set -euo pipefail

if [[ $EUID -ne 0 ]]; then
  echo "Run this with sudo." >&2
  exit 1
fi
if ! command -v apt-get >/dev/null || ! command -v systemctl >/dev/null; then
  echo "This needs Debian or Ubuntu with systemd." >&2
  exit 1
fi

SCRIPT="$(dirname "$(realpath "$0")")/app-maintenance.sh"
SCHEDULE="${MAINTENANCE_SCHEDULE:-Sun 04:00}"
CONFIG_FILE=/etc/housedash-maintenance.env

if ! systemd-analyze calendar "$SCHEDULE" >/dev/null; then
  echo "\"$SCHEDULE\" is not a schedule systemd understands. Try \"Sun 04:00\"." >&2
  exit 1
fi

echo "==> Turning on daily security updates..."
apt-get update -qq
DEBIAN_FRONTEND=noninteractive apt-get install -y -qq unattended-upgrades curl
# The distribution's default list covers its own security updates. Docker's packages come from
# another repository, so they are left for a person: a Docker engine update can stop every container
# in a Proxmox LXC (see docs/MAINTENANCE.md).
cat >/etc/apt/apt.conf.d/52housedash-maintenance <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT::Periodic::AutocleanInterval "7";
Unattended-Upgrade::Package-Blacklist { "docker"; "containerd"; "runc"; };
Unattended-Upgrade::Remove-Unused-Dependencies "true";
Unattended-Upgrade::Automatic-Reboot "false";
EOF

if [[ ! -f "$CONFIG_FILE" ]]; then
  (
    umask 077
    cat >"$CONFIG_FILE" <<'EOF'
# Settings for scripts/maintenance/app-maintenance.sh. Remove the # to change one.
#BACKUP_DIR=/var/backups/housedash
#BACKUP_KEEP=8
#MIN_FREE_GB=5
# Phone notifications: install the ntfy app, subscribe to a long random topic, and put its URL here.
#NOTIFY_URL=https://ntfy.sh/your-long-random-topic
EOF
  )
fi

echo "==> Scheduling the weekly run ($SCHEDULE)..."
cat >/etc/systemd/system/housedash-maintenance.service <<EOF
[Unit]
Description=housedash weekly maintenance
Wants=network-online.target
After=network-online.target docker.service

[Service]
Type=oneshot
ExecStart=/usr/bin/env bash "$SCRIPT"
TimeoutStartSec=2h
EOF
cat >/etc/systemd/system/housedash-maintenance.timer <<EOF
[Unit]
Description=Run housedash maintenance weekly

[Timer]
OnCalendar=$SCHEDULE
Persistent=true

[Install]
WantedBy=timers.target
EOF
systemctl daemon-reload
systemctl enable housedash-maintenance.timer
systemctl restart housedash-maintenance.timer

systemctl list-timers housedash-maintenance.timer --no-pager
echo
echo "Done. Settings: $CONFIG_FILE"
echo "Run it now:  sudo systemctl start housedash-maintenance.service"
echo "Read the log: sudo journalctl -u housedash-maintenance.service"
