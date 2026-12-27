# Maintenance

housedash runs in Docker, inside a Linux container (LXC), on a Proxmox host. Each layer gets its own updates, and only the ones that can be undone automatically run without a person.

| Layer | What happens | When | Who |
|---|---|---|---|
| App dependencies | Dependabot opens a pull request; CI builds and starts the containers to test it | Weekly (Friday) | You merge, then deploy |
| Containers (Node, Debian, Postgres 16) | Database backup, rebuild on patched images, health check, automatic rollback | Weekly (Sunday 04:00) | Automatic |
| LXC security updates | `unattended-upgrades` | Daily | Automatic |
| Docker engine and other LXC packages | Listed in the weekly report | Monthly | By hand |
| Proxmox backup of the LXC | Scheduled backup job | Weekly (Sunday 02:00) | Automatic |
| Proxmox host | Update, then restart if there is a new kernel | Monthly | By hand |

The Docker engine and the Proxmox host stay manual on purpose. A runc security update in late 2025 [stopped Docker containers from starting inside Proxmox LXCs](https://forum.proxmox.com/threads/cve-2025-52881-breaks-docker-lxc-containers.175827/), and a host problem takes every guest down with it.

## Set up the LXC (once)

Needs Debian or Ubuntu. From the repo root on the server:

```bash
sudo bash scripts/maintenance/install.sh
```

Then do a first run and read the result:

```bash
sudo systemctl start housedash-maintenance.service
sudo journalctl -u housedash-maintenance.service -n 40 --no-pager
```

To choose another time, run the installer again, for example `sudo MAINTENANCE_SCHEDULE="Sat 03:30" bash scripts/maintenance/install.sh`. The time is the server's own; check it with `timedatectl`.

**Phone notifications (optional).** Install the [ntfy](https://ntfy.sh) app, subscribe to a long random topic name, and set `NOTIFY_URL` in `/etc/housedash-maintenance.env`. Anyone who knows the topic name can read the reports, so treat it like a password.

### What the weekly run does

1. Saves a database backup to `/var/backups/housedash`, checks that it is readable, and keeps the newest 8.
2. Stops there if a migration hasn't been applied, or if there is less than 5 GB free.
3. Rebuilds the app on the newest patched base image and pulls the newest Postgres 16, while the old version keeps running.
4. Restarts the containers. If the app can't reach its database within 3 minutes, it puts the previous images back and reports a failure.

It builds whatever code is checked out on the server. It never pulls code or applies migrations; `scripts/deploy-with-migrate.sh` does that.

## Set up the Proxmox host (once)

1. **Weekly backup.** In the web interface, go to Datacenter → Backup → Add. Choose the housedash LXC, Sunday 02:00, and a retention such as "keep last 4". Store it on a different disk from the one the LXC runs on.
2. **Update notices.** Without a subscription, Proxmox may not announce updates. Run this in the host's shell to turn the notices on:
   ```bash
   pvesh set /cluster/options --notify package-updates=always
   ```
   They go to the targets under Datacenter → Notifications. Use the Test button there to check that one arrives.
3. **Package source.** Without a subscription, the host needs the `pve-no-subscription` repository, or it gets no Proxmox updates. Check under your node → Updates → Repositories.

## Monthly routine (by hand)

Do the LXC first, then the host.

**1. LXC.** Take a snapshot or run the backup job, then:

```bash
sudo apt update && sudo apt full-upgrade
docker compose ps        # from the repo root: both containers should be "healthy"
```

If containers don't start after a Docker update, roll back the snapshot and try again after the next Proxmox update.

**2. Proxmox host.** Check that last night's backup succeeded, then in the host's shell:

```bash
apt update && apt dist-upgrade
```

Always use `dist-upgrade` on Proxmox, never plain `apt upgrade`. If a new kernel was installed, restart the host when a few minutes of downtime is fine. Set the LXC to "Start at boot" so that the dashboard comes back by itself.

**Major Proxmox versions** are a separate job. Proxmox VE 8 stopped getting security updates in August 2026, so a host on 8 should move to 9 with the [official guide](https://pve.proxmox.com/wiki/Upgrade_from_8_to_9).

## Restore a database backup

This replaces everything in the current database. Run it from the repo root:

```bash
sudo bash scripts/maintenance/app-maintenance.sh --backup-only   # keep a copy of the current state
docker compose stop app
sudo cat /var/backups/housedash/FILE.dump | docker compose exec -T postgres \
  sh -c 'pg_restore --clean --if-exists --no-owner --exit-on-error -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
docker compose up -d
```

These backups sit inside the LXC, so they don't survive losing it. The Proxmox backup covers that.

## Versions to plan for

| Component | In use | Security updates end |
|---|---|---|
| Next.js | 15 | [January 2027](https://endoflife.date/nextjs) |
| Node.js | 24 | [April 2028](https://endoflife.date/node) |

ESLint 9 still shows a deprecation notice during `npm ci`. It is only used for development and isn't in the image that runs.
