# Deploying Org Wrapped to vm.informa.co.zw

Org Wrapped runs as one Docker container on the same server as SmartServe, built by GitHub, never on the server.

| Container | Image                          | Listens on (server only) | Public address                |
| --------- | ------------------------------ | ------------------------ | ----------------------------- |
| App       | `ghcr.io/fasoft01/org-wrapped` | `127.0.0.1:6002`         | https://wrapped.informa.co.zw |

There is no database: wraps are cached in memory for 15 minutes. **Caddy**, already running on the server for SmartServe, holds the HTTPS certificate and forwards `wrapped.informa.co.zw` to port 6002. The playbook leaves Caddy alone, as SmartServe's does.

## How releases work

1. A commit lands on `main`.
2. GitHub Actions (_App image_) runs the tests, builds the image and pushes it to GitHub Container Registry as `latest` and `sha-<commit>`. A `v1.0.0` git tag also produces a `v1.0.0` image.
3. On the server, the update pulls the new image and restarts the container.

## One-time preparation

Ansible, the SSH key and the server connection are the same as for SmartServe (see `smartserve-backend/deploy/DEPLOY.md`, steps 1 to 3). Then:

1. **DNS**: add an `A` record for `wrapped.informa.co.zw` pointing at the server, `88.198.118.28`, the same address `vm.informa.co.zw` and `smartserve.informa.co.zw` resolve to. (A `CNAME` to `vm.informa.co.zw` works too, and follows the server if its address changes.)

2. **Caddy**: add this block to the server's Caddyfile (`/etc/caddy/Caddyfile`) and reload Caddy. Caddy fetches the certificate itself once the DNS record resolves.

   ```caddy
   wrapped.informa.co.zw {
   	reverse_proxy 127.0.0.1:6002
   }
   ```

   ```bash
   sudo caddy validate --config /etc/caddy/Caddyfile && sudo systemctl reload caddy
   ```

   Until the container runs, Caddy answers _502 Bad Gateway_; that is expected.

3. **GitHub OAuth app** (github.com → Settings → Developer settings → OAuth Apps → Org Wrapped): add the redirect URI `https://wrapped.informa.co.zw/api/auth/callback`. An app can hold several, so the Vercel one can stay.

4. **Image access**: nothing to do. The package is public, like the repository, so the server pulls it without signing in. (If you ever make it private, set `vault_ghcr_token`, see `vault.yml.example`.)

5. **Secrets** (encrypted with a vault password you choose and keep safe):

   ```bash
   cd /mnt/c/Users/farai/IdeaProjects/org-wrapped/deploy/ansible
   openssl rand -base64 32   # the session secret
   ansible-vault create group_vars/orgwrapped/vault.yml
   ```

   Paste the keys from `group_vars/orgwrapped/vault.yml.example` with real values and save. `vault.yml` is git-ignored; keep a copy of it and the vault password somewhere safe.

6. **Image exists**: the first image appears after the first push to `main` with this workflow. You can also start a build by hand: GitHub → repository → Actions → _App image_ → _Run workflow_.

## Install or re-apply everything

```bash
cd /mnt/c/Users/farai/IdeaProjects/org-wrapped/deploy/ansible
ansible-galaxy collection install -r requirements.yml
ANSIBLE_CONFIG=ansible.cfg ansible orgwrapped -m ping
ANSIBLE_CONFIG=ansible.cfg ansible-playbook site.yml --ask-vault-pass
```

The playbook writes `/opt/org-wrapped/docker-compose.yml` and `.env` (mode 600), pulls the image, starts the container and waits until it is healthy, then checks https://wrapped.informa.co.zw end to end through Caddy. Running it again only changes what differs. SmartServe's containers, ports and files are not touched.

## Updating to a new release

```bash
ANSIBLE_CONFIG=ansible.cfg ansible-playbook site.yml --ask-vault-pass --tags update
```

Or on the server: `sudo /opt/org-wrapped/update.sh`.

**Roll back**: set `org_wrapped_version: sha-1a2b3c4` (an earlier image) in `group_vars/orgwrapped/vars.yml` and run the update again.

## Day to day on the server

```bash
cd /opt/org-wrapped
sudo docker compose ps             # what is running
sudo docker compose logs -f app    # app log
```
