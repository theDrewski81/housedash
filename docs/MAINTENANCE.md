# Maintenance

housedash runs in Docker, inside a Linux container (LXC), on a Proxmox host, which can be one node of a cluster. Each layer gets its own updates, and only the ones that can be undone automatically run without a person.

| Layer | What happens | When | Who |
|---|---|---|---|
| App dependencies | Dependabot opens a pull request; CI builds and starts the containers to test it | Weekly (Friday) | You merge, then deploy |
| Containers (Node, Debian, Postgres 16) | Database backup, rebuild on patched images, health check, automatic rollback | Weekly (Sunday 04:00) | Automatic |
| LXC security updates | `unattended-upgrades` | Daily | Automatic |
| Docker engine and other LXC packages | Listed in the weekly report | Monthly | By hand |
| Proxmox backup of every guest | Scheduled backup job | Weekly (Sunday 02:00) | Automatic |
| Every Proxmox host | One node at a time: update, then restart if there is a new kernel | Monthly | By hand |

The Docker engine and the Proxmox host stay manual on purpose. A runc security update in late 2025 [stopped Docker containers from starting inside Proxmox LXCs](https://forum.proxmox.com/threads/cve-2025-52881-breaks-docker-lxc-containers.175827/), and a host problem takes every guest on it down.

**Not covered:** updates inside your other LXCs and VMs. The scripts here only maintain the LXC that runs housedash. The Proxmox steps cover every node, and back up every guest.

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

The time is the server's own, which is often UTC (check with `timedatectl`). To use your time zone or another time, add it when you run the installer:

```bash
sudo MAINTENANCE_SCHEDULE="Sun 04:00 America/Los_Angeles" bash scripts/maintenance/install.sh
```

**Phone notifications (optional).** Install the [ntfy](https://ntfy.sh) app, subscribe to a long random topic name, and set `NOTIFY_URL` in `/etc/housedash-maintenance.env`. Anyone who knows the topic name can read the reports, so treat it like a password.

### What the weekly run does

1. Saves a database backup to `/var/backups/housedash`, checks that it is readable, and keeps the newest 8.
2. Stops there if a migration hasn't been applied, or if there is less than 5 GB free.
3. Rebuilds the app on the newest patched base image and pulls the newest Postgres 16, while the old version keeps running.
4. Restarts the containers. If the app can't reach its database within 3 minutes, it puts the previous images back and reports a failure.

It builds whatever code is checked out on the server. It never pulls code or applies migrations; `scripts/deploy-with-migrate.sh` does that.

## Set up Proxmox (once)

Steps 1 and 2 apply to the whole cluster, so do them once from any node. Check step 3 on every node.

1. **Weekly backup.** In the web interface, go to Datacenter → Backup → Add. Leave Node on "All", set Selection mode to "All" so that new guests are included, choose Sunday 02:00, and set a retention such as "keep last 4". The storage must be reachable from every node; if it isn't, make one job per node. Use a different disk from the ones the guests run on. If the job is still running at 04:00, move the housedash run later.
2. **Update notices.** Without a subscription, Proxmox may not announce updates. Run this in any node's shell:
   ```bash
   pvesh set /cluster/options --notify package-updates=always
   ```
   They go to the targets under Datacenter → Notifications. Use the Test button there to check that one arrives.
3. **Package source.** Without a subscription, each node needs the `pve-no-subscription` repository, or it gets no Proxmox updates. Check under each node → Updates → Repositories.

## Monthly routine (by hand)

Do the LXC first, then the Proxmox nodes.

**1. LXC.** Take a snapshot or run the backup job, then:

```bash
sudo apt update && sudo apt full-upgrade
docker compose ps        # from the repo root: both containers should be "healthy"
```

If containers don't start after a Docker update, roll back the snapshot and try again after the next Proxmox update.

**2. Proxmox nodes.** Check that the last backup succeeded. Then update every node in the same session, **one at a time**, and leave the one that runs housedash until last, so that a bad update shows up elsewhere first. On each node:

1. Check that the cluster is healthy. It should say `Quorate: Yes` and list every node:
   ```bash
   pvecm status
   ```
2. If the node's guests can't be down for a few minutes, migrate them to another node. VMs can move while running; LXCs restart when they move. Otherwise leave them, and they'll stop and start with the node.
3. Update:
   ```bash
   apt update && apt dist-upgrade
   ```
   Always use `dist-upgrade` on Proxmox, never plain `apt upgrade`.
4. If a new kernel was installed, restart the node. All its LXCs share its kernel, so this is also how they get kernel fixes.
5. Wait until `pvecm status` lists every node again and the guests are back before you start the next node.

A cluster needs more than half of its nodes online. With four nodes that means three, so having two down at once makes it read-only: running guests carry on, but you can't start or change any. If you use high availability (HA) or Ceph, follow their own maintenance steps too.

Set the guests you rely on to "Start at boot".

**Major Proxmox versions** are a separate job. Proxmox VE 8 stopped getting security updates in August 2026, so any node still on 8 should move to 9, one node at a time, with the [official guide](https://pve.proxmox.com/wiki/Upgrade_from_8_to_9).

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
