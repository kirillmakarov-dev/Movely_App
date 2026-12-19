#!/usr/bin/env bash
set -euo pipefail
# Local CI stack only. Caddy creates its own CA for localhost.
base=https://localhost
get() { curl -4ksSf --max-time 12 "$base$1"; }
curl -4kfsS --retry-all-errors --retry 25 --retry-delay 2 --max-time 5 "$base/ready"
get /health | grep -q '"healthy"'
get /api/v1/auth/capabilities > /tmp/movely-capabilities.json
node -e 'const c=require("/tmp/movely-capabilities.json"); if(c.policyAcceptanceAvailable!==false || c.facebookSignInAvailable!==false || c.phoneVerificationAvailable!==false) process.exit(1)'
get /api/v1/localities > /tmp/movely-localities.json
node -e 'if(require("/tmp/movely-localities.json").length < 1000) process.exit(1)'
for lang in he ru en; do
  prefix="/$lang"
  direction=ltr
  if [[ "$lang" = he ]]; then prefix=""; direction=rtl; fi
  get "/og-$lang.png" > /dev/null
  for page in "" /for-movers /auth /request/new/small-move /request/new/apartment /help; do
    get "${prefix}${page}" > /tmp/movely-page.html
    grep -q "lang=\"$lang\"" /tmp/movely-page.html
    grep -q "dir=\"$direction\"" /tmp/movely-page.html
    grep -q 'id="main-content"' /tmp/movely-page.html
  done
done
get /images/movely-van.svg > /dev/null
get /sitemap.xml > /tmp/movely-sitemap.xml
grep -q 'https://localhost/ru/for-movers' /tmp/movely-sitemap.xml
test "$(grep -c '<loc>' /tmp/movely-sitemap.xml)" = 12
if grep -Eq '/(terms|privacy|account|admin|auth)<' /tmp/movely-sitemap.xml; then exit 1; fi
get /robots.txt > /dev/null
# Confirm that the standalone server can persist referral counts in its own volume.
status=$(curl -4ksS -o /dev/null -w '%{http_code}' -H "Origin: $base" -H 'Content-Type: application/json' \
  --data '{"event":"link","id":"a71dbf51-78fb-4610-918e-014bbb4a7cff","campaign":"fb-p01","referrer":"facebook"}' "$base/api/acquisition")
test "$status" = 204
echo 'Movely HTTPS smoke test passed'
