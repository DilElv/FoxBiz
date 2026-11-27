#!/bin/sh
# Periodic FoxBiz production health check + alerting.
# Logs to journal + /var/log/foxbiz/healthcheck.log; optional webhook via
# FOXBIZ_ALERT_WEBHOOK. Does NOT restart anything; systemd handles restarts.
# Exit status: 0 healthy, 1 unhealthy (so systemd marks the run failed).
LOG_DIR="${FOXBIZ_HEALTH_LOG_DIR:-/var/log/foxbiz}"
LOG_FILE="$LOG_DIR/healthcheck.log"
API_URL="${FOXBIZ_API_HEALTH_URL:-http://127.0.0.1:4500/api/v1/health}"
WEB_URL="${FOXBIZ_WEB_URL:-http://127.0.0.1:3500/login}"
WEBHOOK="${FOXBIZ_ALERT_WEBHOOK:-}"
mkdir -p "$LOG_DIR"

problems=""

if ! systemctl is-active --quiet foxbiz-api; then problems="$problems foxbiz-api-inactive"; fi
if ! systemctl is-active --quiet foxbiz-web; then problems="$problems foxbiz-web-inactive"; fi

if ! curl -fsS --max-time 10 "$API_URL" >/dev/null 2>&1; then problems="$problems api-health-failed"; fi
if ! curl -fsS --max-time 10 -o /dev/null "$WEB_URL" 2>/dev/null; then problems="$problems web-failed"; fi

# Warn (not fail) on supporting units.
if ! systemctl is-active --quiet foxbiz-attendance-purge.timer; then problems="$problems attendance-timer-inactive"; fi
if ! systemctl is-active --quiet foxbiz-backup.timer; then problems="$problems backup-timer-inactive"; fi

ts=$(date -u +%Y-%m-%dT%H:%M:%SZ)

if [ -n "$problems" ]; then
  msg="FOXBIZ UNHEALTHY $ts$problems"
  echo "$msg" | tee -a "$LOG_FILE"
  if command -v logger >/dev/null 2>&1; then logger -t foxbiz-healthcheck -p user.err "$msg"; fi
  if [ -n "$WEBHOOK" ]; then
    curl -fsS --max-time 10 -H 'Content-Type: application/json' \
      -d "{\"text\":\"$msg\"}" "$WEBHOOK" >/dev/null 2>&1 || true
  fi
  exit 1
fi

msg="FOXBIZ OK $ts"
echo "$msg" >> "$LOG_FILE"
if command -v logger >/dev/null 2>&1; then logger -t foxbiz-healthcheck "$msg"; fi
exit 0
