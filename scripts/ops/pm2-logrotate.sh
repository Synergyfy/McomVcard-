#!/usr/bin/env bash
#
# Enable log rotation for the PM2 processes that run MCOM VCard.
#
# Run once on the deployment host (and after any PM2 reinstall):
#
#   bash scripts/ops/pm2-logrotate.sh
#
# It installs the official `pm2-logrotate` module, keeps 14 compressed daily
# files per process, and caps any single log file at 10 MB so a noisy API or
# web server cannot fill the disk. The settings are stored in PM2's own
# configuration, so they survive reboots once `pm2 save` has been run.

set -euo pipefail

if ! command -v pm2 >/dev/null 2>&1; then
  echo "pm2 is not installed on this host" >&2
  exit 1
fi

echo "Installing pm2-logrotate..."
pm2 install pm2-logrotate

echo "Configuring retention and size limits..."
pm2 set pm2-logrotate:max_size 10M
pm2 set pm2-logrotate:retain 14
pm2 set pm2-logrotate:compress true
pm2 set pm2-logrotate:dateFormat YYYY-MM-DD_HH-mm-ss
pm2 set pm2-logrotate:rotateInterval '0 0 * * *'
pm2 set pm2-logrotate:workerInterval 30

pm2 save

echo
echo "Current logrotate settings:"
pm2 conf pm2-logrotate
echo
pm2 status
