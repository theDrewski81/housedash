#!/usr/bin/env bash
# Weekly maintenance for the housedash containers. Installed as a systemd timer by install.sh.
#
#   1. Backs up the database and checks that the backup is readable.
#   2. Rebuilds the app image on the newest Node/Debian patches and pulls the newest Postgres 16.
#   3. Restarts the containers. If the app isn't healthy, puts the previous images back.
#   4. Reports the result, and any system updates that are waiting for a person.
#
# It never pulls new code, runs migrations or upgrades Docker: those stay with
# scripts/deploy-with-migrate.sh and docs/MAINTENANCE.md.
#
# Usage: sudo bash scripts/maintenance/app-maintenance.sh [--backup-only]
# Settings (all optional) come from /etc/housedash-maintenance.env:
#   BACKUP_DIR   where backups go              (default /var/backups/housedash)
#   BACKUP_KEEP  how many backups to keep      (default 8)
#   MIN_FREE_GB  free disk needed to rebuild   (default 5)
#   NOTIFY_URL   ntfy-style URL that gets the report as a plain-text POST

# Commands for the database container are single-quoted so that its own POSTGRES_* values are used.
# shellcheck disable=SC2016

set -Eeuo pipefail

REPO_DIR="$(dirname "$(dirname "$(dirname "$(realpath "$0")")")")"
CONFIG_FILE="${HOUSEDASH_MAINTENANCE_ENV:-/etc/housedash-maintenance.env}"
if [[ -f "$CONFIG_FILE" ]]; then
  # shellcheck disable=SC1090
  . "$CONFIG_FILE"
fi
BACKUP_DIR="${BACKUP_DIR:-/var/backups/housedash}"
BACKUP_KEEP="${BACKUP_KEEP:-8}"
MIN_FREE_GB="${MIN_FREE_GB:-5}"
NOTIFY_URL="${NOTIFY_URL:-}"

APP_IMAGE="housedash-app:latest"
DB_IMAGE="postgres:16-alpine"
HEALTH_TIMEOUT=180
# Build records carry timestamps, which would make an unchanged image look new every week
export BUILDX_NO_DEFAULT_ATTESTATIONS=1

REPORT=()
RESULT="failed"
STEP="starting"
PARTIAL=""

log() { echo "==> $*"; }
note() { REPORT+=("$*"); log "$*"; }

finish() {
  local code=$?
  trap - EXIT
  [[ -n "$PARTIAL" ]] && rm -f -- "$PARTIAL"
  if [[ "$RESULT" == "failed" ]]; then
    REPORT=("Stopped while: $STEP" "${REPORT[@]}")
    [[ $code -eq 0 ]] && code=1
  fi
  local title="housedash maintenance: $RESULT"
  local body
  body="$(printf '%s\n' "${REPORT[@]}")"
  printf '\n%s\n%s\n' "$title" "$body"
  if [[ -n "$NOTIFY_URL" ]]; then
    local priority="default"
    [[ "$RESULT" == "ok" ]] || priority="high"
    curl -fsS -m 20 --retry 3 -H "Title: $title" -H "Priority: $priority" \
      --data-binary "$body" "$NOTIFY_URL" >/dev/null || echo "Could not send the notification." >&2
  fi
  exit "$code"
}

db_exec() { docker compose exec -T postgres sh -c "$1"; }

backup_database() {
  STEP="backing up the database"
  log "Backing up the database..."
  install -d -m 700 "$BACKUP_DIR"
  local file
  file="$BACKUP_DIR/housedash-$(date +%Y%m%d-%H%M%S).dump"
  PARTIAL="$file.partial"
  (umask 077; db_exec 'pg_dump -Fc -U "$POSTGRES_USER" "$POSTGRES_DB"' >"$PARTIAL")
  # Reading the table of contents fails on a truncated or corrupt dump
  docker compose exec -T postgres pg_restore -l <"$PARTIAL" >/dev/null
  mv -- "$PARTIAL" "$file"
  PARTIAL=""
  note "Database backup: $file ($(du -h "$file" | cut -f1))"

  local old
  # Names sort by date, so everything after the newest BACKUP_KEEP can go
  find "$BACKUP_DIR" -maxdepth 1 -name 'housedash-*.dump' | sort -r | tail -n "+$((BACKUP_KEEP + 1))" |
    while IFS= read -r old; do rm -f -- "$old"; done
}

# Rebuilding uses the code in REPO_DIR. If someone pulled code whose migrations haven't been
# applied yet, starting it would break the app, so stop and leave the running version alone.
check_migrations() {
  STEP="checking that all migrations are applied"
  local applied dir name missing=()
  applied="$(db_exec 'psql -At -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL"')"
  for dir in prisma/migrations/*/; do
    name="$(basename "$dir")"
    grep -qxF -- "$name" <<<"$applied" || missing+=("$name")
  done
  if ((${#missing[@]})); then
    note "Migrations not applied yet: ${missing[*]}"
    note "Run: sudo bash scripts/deploy-with-migrate.sh"
    return 1
  fi
}

check_disk() {
  STEP="checking free disk space"
  local root free
  root="$(docker info -f '{{.DockerRootDir}}')"
  free="$(df -BG --output=avail "$root" | tail -n 1 | tr -dc '0-9')"
  if ((free < MIN_FREE_GB)); then
    note "Only ${free} GB free on $root; a rebuild needs ${MIN_FREE_GB} GB."
    return 1
  fi
}

# Asks the app directly, because Docker's own health status can be up to 90 seconds old and would
# still say "healthy" if only the database was replaced. /api/health queries the database.
app_answers() {
  docker compose exec -T app node -e \
    'fetch("http://127.0.0.1:3000/api/health", { signal: AbortSignal.timeout(5000) }).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))' \
    >/dev/null 2>&1
}

wait_healthy() {
  local deadline=$((SECONDS + HEALTH_TIMEOUT))
  while ((SECONDS < deadline)); do
    app_answers && return 0
    sleep 3
  done
  return 1
}

update_containers() {
  STEP="reading the running containers"
  local old_app old_db new_app new_db
  old_app="$(docker inspect -f '{{.Image}}' housedash-app)"
  old_db="$(docker inspect -f '{{.Image}}' housedash-db)"
  docker tag "$old_app" housedash-app:previous
  docker tag "$old_db" housedash-db:previous

  STEP="downloading and building the new images (the app kept running)"
  docker compose pull -q postgres
  docker compose build --pull app
  new_app="$(docker image inspect -f '{{.Id}}' "$APP_IMAGE")"
  new_db="$(docker image inspect -f '{{.Id}}' "$DB_IMAGE")"

  if [[ "$new_app" == "$old_app" && "$new_db" == "$old_db" ]]; then
    note "Containers: already up to date"
    return 0
  fi

  STEP="restarting the containers"
  log "Restarting on the new images..."
  if docker compose up -d --no-build postgres app && wait_healthy; then
    note "Containers: updated and healthy"
    return 0
  fi

  log "The new version is not healthy. Its last log lines:"
  docker compose logs --tail 40 app postgres || true
  STEP="putting the previous version back"
  docker tag housedash-app:previous "$APP_IMAGE"
  docker tag housedash-db:previous "$DB_IMAGE"
  docker compose up -d --no-build --force-recreate postgres app
  if wait_healthy; then
    STEP="updating the containers"
    note "The new version was not healthy, so the previous one was put back and is running."
  else
    note "The new version was not healthy, and neither is the previous one. The dashboard is down."
  fi
  return 1
}

clean_up() {
  STEP="removing old images and build cache"
  docker image prune -f >/dev/null
  # Capped by size, not age: a week of frequent deploys can leave tens of GB of recent cache
  docker builder prune -f --max-used-space 10GB >/dev/null
}

report_system() {
  STEP="checking for system updates"
  command -v apt-get >/dev/null || return 0
  local pending count docker_pending
  apt-get update -qq || note "System: could not refresh the package lists"
  pending="$(apt-get -s dist-upgrade | awk '/^Inst /{print $2}')"
  count="$(grep -c . <<<"$pending" || true)"
  docker_pending="$(grep -E '^(docker|containerd|runc)' <<<"$pending" | paste -sd' ' || true)"
  note "System packages waiting: $count"
  [[ -z "$docker_pending" ]] || note "Docker updates to install by hand: $docker_pending"
  [[ ! -f /var/run/reboot-required ]] || note "The system asks for a restart"
}

main() {
  trap finish EXIT
  STEP="starting"
  if [[ $EUID -ne 0 ]]; then
    note "Run this with sudo."
    return 1
  fi
  exec 9>/run/housedash-maintenance.lock
  if ! flock -n 9; then
    note "Another maintenance run is still going."
    return 1
  fi
  cd "$REPO_DIR"

  backup_database
  if [[ "${1:-}" != "--backup-only" ]]; then
    check_migrations
    check_disk
    update_containers
    clean_up
    report_system
  fi
  RESULT="ok"
}

main "$@"
