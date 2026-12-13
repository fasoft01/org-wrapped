#!/bin/sh
# Pulls the newest image and restarts the app if it changed.
# Roll back by setting ORG_WRAPPED_VERSION=sha-xxxxxxx in .env and running this again.
set -eu
cd "$(dirname "$0")"
docker compose pull
docker compose up -d --wait
docker image prune -f
docker compose ps
