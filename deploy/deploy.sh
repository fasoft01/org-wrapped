#!/usr/bin/env bash
# Deploys Org Wrapped to vm.informa.co.zw in one go. Run it in WSL Ubuntu:
#
#   cd /mnt/c/Users/farai/IdeaProjects/org-wrapped/deploy
#   ./deploy.sh                                   # GitHub values from Downloads/org-wrapped-server-settings.txt
#   ./deploy.sh /path/to/settings.txt --tags update
#
# The first time, it reads GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET from the settings file
# (KEY=value lines), stores them encrypted in ansible/group_vars/orgwrapped/vault.yml under a vault
# password you choose, and never writes them anywhere unencrypted. Later runs reuse the vault.
# Extra arguments go to ansible-playbook.
set -euo pipefail
cd "$(dirname "$0")/ansible"
export ANSIBLE_CONFIG=ansible.cfg   # WSL treats /mnt/c as world-writable; name the config explicitly

settings="/mnt/c/Users/farai/Downloads/org-wrapped-server-settings.txt"
if [[ $# -gt 0 && "$1" != -* ]]; then settings="$1"; shift; fi
vault=group_vars/orgwrapped/vault.yml

command -v ansible-playbook >/dev/null || { sudo apt update && sudo apt install -y ansible; }
ansible-galaxy collection install -r requirements.yml >/dev/null

# One prompt for the vault password, kept only in a private temp file for this run.
pass_file=$(mktemp); chmod 600 "$pass_file"
plain=$(mktemp); chmod 600 "$plain"
trap 'rm -f "$pass_file" "$plain"' EXIT
read -rsp "Vault password$([[ -f $vault ]] || echo ' (new, keep it safe)'): " vault_pass; echo
printf '%s' "$vault_pass" > "$pass_file"

if [[ ! -f $vault ]]; then
  [[ -f $settings ]] || { echo "Settings file not found: $settings" >&2; exit 1; }
  value() { grep -E "^$1=" "$settings" | head -1 | cut -d= -f2- | tr -d '\r' | sed 's/[[:space:]]*$//'; }
  id=$(value GITHUB_CLIENT_ID); secret=$(value GITHUB_CLIENT_SECRET)
  [[ -n $id && $id != \<* && -n $secret && $secret != \<* ]] \
    || { echo "GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET must be filled in in $settings" >&2; exit 1; }
  printf 'vault_github_client_id: "%s"\nvault_github_client_secret: "%s"\n' "$id" "$secret" > "$plain"
  ansible-vault encrypt "$plain" --vault-password-file "$pass_file" --output "$vault" >/dev/null
  echo "Saved the GitHub values, encrypted, in deploy/ansible/$vault"
fi

ansible orgwrapped -m ping >/dev/null && echo "Server reachable."
ansible-playbook site.yml --vault-password-file "$pass_file" "$@"
