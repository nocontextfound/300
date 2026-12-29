#!/bin/bash
# Puts the website online at 300.heyalex.dev and checks that people get the files that were sent.
# Needs node, and to be signed in to Cloudflare. With --check it only looks at what's online, and sends nothing.
set -euo pipefail
cd "$(dirname "$0")"
[ "${1:-}" = --check ] || npx --yes wrangler@4 deploy --config wrangler.jsonc
host=300.heyalex.dev ip=
# Asks Cloudflare itself where the site is. Right after the first release, other servers may still remember that it didn't exist.
for _ in $(seq 1 20); do ip=$(dig +short @meg.ns.cloudflare.com "$host" | grep -m1 '^[0-9.]*$' || true); [ -z "$ip" ] || break; sleep 3; done
[ -n "$ip" ] || { echo "$host has no address yet" >&2; exit 1; }
get() { curl -sS --resolve "$host:443:$ip" --retry 5 --retry-delay 3 --retry-all-errors "$@"; }
# It can take two minutes until every server of Cloudflare has the new files.
same() {
  local address=$1
  case $1 in index.html) address= ;; api.html) address=api ;; esac
  for _ in $(seq 24); do
    if get -f "https://$host/$address?$(date +%s)" 2>/dev/null | cmp -s - "site/$1"; then return; fi
    sleep 5
  done
  echo "$host/$1 isn't the one that was sent" >&2; return 1
}
waiting=()
for file in index.html api.html openapi.json site.css app.js ui.js rules.js translate.js img/icon.png img/share.png; do same "$file" & waiting+=($!); done
for job in "${waiting[@]}"; do wait "$job" || bad=1; done
[ -z "${bad:-}" ] || exit 1
[ "$(get -o /dev/null -w '%{http_code}' "https://$host/nope")" = 404 ]
# Cloudflare adds its own tags to a page, unless it's told not to.
if get "https://$host/nope" | grep -qE 'agent:endpoint|cloudflareinsights'; then echo "Cloudflare changed a page" >&2; exit 1; fi
# What isn't part of the page stays home.
for file in wrangler.jsonc publish.sh worker.js; do [ "$(get -o /dev/null -w '%{http_code}' "https://$host/$file")" = 404 ] || { echo "$file is online and shouldn't be" >&2; exit 1; }; done
get -I "https://$host/" | grep -qi "^content-security-policy: default-src 'none'"
# The API gives back what it got.
note="It works at $(date +%s) ♞"
[ "$(get "https://$host/api/write" --data-binary "$note" | get "https://$host/api/read" --data-binary @-)" = "$note" ] || { echo "the API doesn't give back what it got" >&2; exit 1; }
echo "https://$host is online, and every file is the one that was sent"
