#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
target=softuser@157.180.29.248
expected='SHA256:KV4Fa/iy33925XRGsJhs+/fRzhWhYhZEOmWVXLA2kME'
domain=${1:-}
if [[ -n $domain && ! $domain =~ ^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$ ]]; then
    echo 'Укажи доменное имя без https:// и пути.' >&2
    exit 1
fi
tmp=$(mktemp -d)
opts=(-o "UserKnownHostsFile=$tmp/hosts" -o StrictHostKeyChecking=yes -o "ControlPath=$tmp/socket" -o ControlMaster=auto -o ControlPersist=120 -o NumberOfPasswordPrompts=1)
cleanup() {
    ssh "${opts[@]}" -O exit "$target" >/dev/null 2>&1 || true
    rm -rf -- "$tmp"
}
trap cleanup EXIT
ssh-keyscan -T 8 -t ed25519 157.180.29.248 > "$tmp/hosts" 2>/dev/null
ssh-keygen -lf "$tmp/hosts" | grep -Fq "$expected" || { echo 'Отпечаток сервера изменился.' >&2; exit 1; }
ssh "${opts[@]}" "$target" 'set -e; docker compose version; docker info >/dev/null; mkdir -p -m 700 ~/Ostrov_Zaboti; cd ~/Ostrov_Zaboti; test -f .ostrov-deploy || { test -z "$(ls -A)" && touch .ostrov-deploy; }'
npm --prefix frontend ci
npm --prefix frontend run build
tar --exclude='__pycache__' --exclude='*.pyc' -czf - accounts ai_assistant animals clinic market server story manage.py requirements.txt requirements-postgis.txt deploy |
  ssh "${opts[@]}" "$target" 'cd ~/Ostrov_Zaboti && test -f .ostrov-deploy && tar -xzf -'
ssh "${opts[@]}" "$target" "bash -s -- '$domain'" <<'REMOTE'
set -euo pipefail
cd ~/Ostrov_Zaboti
umask 077
if [[ ! -f .env ]]; then
    printf 'DJANGO_SECRET_KEY=%s\n' "$(openssl rand -hex 48)" > .env
fi
if [[ -n $1 ]]; then
    if grep -q '^SITE_DOMAIN=' .env && ! grep -qxF "SITE_DOMAIN=$1" .env; then
        echo 'На сервере уже настроен другой домен.' >&2
        exit 1
    fi
    grep -qxF "SITE_DOMAIN=$1" .env || printf '\nSITE_DOMAIN=%s\n' "$1" >> .env
fi
printf '.env\n.ostrov-deploy\n' > .dockerignore
config=(-f deploy/compose.yml)
if grep -q '^SITE_DOMAIN=.' .env; then config+=(-f deploy/public.yml); fi
docker compose "${config[@]}" build web
docker compose "${config[@]}" up -d
curl --retry 20 --retry-delay 2 --retry-all-errors -fsS -o /dev/null http://127.0.0.1:8173/profile
if [[ -n $1 ]]; then
    curl --retry 20 --retry-delay 3 --retry-all-errors -fsS -o /dev/null "https://$1/profile"
fi
REMOTE
install -m 600 "$tmp/hosts" "$HOME/.ssh/ostrov_zaboti_known_hosts"
echo 'Ostrov_Zaboti запущен на сервере.'
