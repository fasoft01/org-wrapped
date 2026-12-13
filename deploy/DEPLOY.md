# Deploying Org Wrapped to vm.informa.co.zw

Org Wrapped runs as one Docker container on the same server as SmartServe, built by GitHub, never on the server.

| Container | Image                          | Listens on (server only) | Public address                |
| --------- | ------------------------------ | ------------------------ | ----------------------------- |
| App       | `ghcr.io/fasoft01/org-wrapped` | `127.0.0.1:6002`         | https://wrapped.informa.co.zw |

There is no database: wraps are cached in memory for 15 minutes. **Caddy**, already running on the server for SmartServe, serves `wrapped.informa.co.zw` over HTTPS and forwards it to port 6002. The playbook adds that one site to Caddy itself, in a marked block, and leaves SmartServe's sites alone.

## How releases work

1. A commit lands on `main`.
2. GitHub Actions (_App image_) runs the tests, builds the image and pushes it to GitHub Container Registry as `latest` and `sha-<commit>`. A `v1.0.0` git tag also produces a `v1.0.0` image.
3. On the server, the update pulls the new image and restarts the container.

## Deploy in one go

Done once, outside the server:

1. **DNS**: an `A` record for `wrapped.informa.co.zw` pointing at `88.198.118.28` (the address `vm.informa.co.zw` resolves to), or a `CNAME` to `vm.informa.co.zw`.
2. **GitHub OAuth app** for this site (https://github.com/settings/applications/new): Homepage URL `https://wrapped.informa.co.zw`, redirect URI `https://wrapped.informa.co.zw/api/auth/callback`. Put its Client ID and a new client secret in `Downloads/org-wrapped-server-settings.txt` (`GITHUB_CLIENT_ID=...`, `GITHUB_CLIENT_SECRET=...`).

The SSH key and server access are the same as for SmartServe (`smartserve-backend/deploy/DEPLOY.md`, steps 1 to 3). Then, in WSL Ubuntu:

```bash
cd /mnt/c/Users/farai/IdeaProjects/org-wrapped/deploy
./deploy.sh
```

It asks for a vault password once (choose one the first time and keep it safe). Then it:

- stores the two GitHub values encrypted in `ansible/group_vars/orgwrapped/vault.yml` (git-ignored; later runs reuse it, and you can delete the settings file);
- checks that the DNS record points at the server;
- writes `/opt/org-wrapped` (compose file, update script, `.env` with mode 600) and generates the session secret once, kept in `/opt/org-wrapped/.session_secret`;
- pulls the public image, starts the container and waits until it is healthy;
- adds the `wrapped.informa.co.zw` site to `/etc/caddy/Caddyfile` in a block marked `org-wrapped (managed by Ansible)`, validated before it is saved, with a backup, then reloads Caddy;
- checks https://wrapped.informa.co.zw/demo end to end.

Running it again only changes what differs. If the DNS record isn't in place yet, everything else is still set up and HTTPS starts working once the record resolves; run `./deploy.sh` again to confirm. If Caddy already has a hand-written block for the name, or doesn't run as the `caddy` system service, the playbook leaves Caddy alone and says so; set `manage_caddy: false` in `vars.yml` to never touch it.

## Updating to a new release

```bash
./deploy.sh --tags update
```

Or on the server: `sudo /opt/org-wrapped/update.sh`.

**Roll back**: set `org_wrapped_version: sha-1a2b3c4` (an earlier image) in `group_vars/orgwrapped/vars.yml` and run the update again.

## Day to day on the server

```bash
cd /opt/org-wrapped
sudo docker compose ps             # what is running
sudo docker compose logs -f app    # app log
```
