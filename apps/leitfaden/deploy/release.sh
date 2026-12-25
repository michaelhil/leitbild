#!/bin/bash
# Runs on the server, as root: puts a new page live, and the first time sets the site up. `bun run release` sends it with the page.
#   $1 the folder everything was unpacked into   $2 the release's name
# It touches /srv/leitfaden and its own file in Caddy's managed-sites, and nothing else. A site file that Caddy does not take is taken back.
set -euo pipefail
umask 022
here=${1:?} name=${2:?} root=${LEITFADEN_ROOT:-/srv/leitfaden} etc=${CADDY_ETC:-/etc/caddy} lock=${CADDY_LOCK:-/run/lock/caddy-config.lock}
site=$etc/managed-sites/leitfaden.caddy next=$root/releases/$name
say() { printf '%s\n' "$*"; }
# One release, by its name: every removal here goes through this.
drop() { rm -rf -- "${root:?}/releases/${1:?}"; }

grep -Fxq 'import /etc/caddy/managed-sites/*.caddy' "$etc/Caddyfile" || { say "Caddy does not read managed-sites here; nothing was changed."; exit 1; }
mkdir -p "$root/releases" "$root/data/pieces" "$root/data/files"
exec 9>"$root/.lock"; flock -w 60 9 || { say "Another release or sending is running."; exit 1; }
mkdir "$next"; cp -R "$here/site" "$here/leitfaden.caddy" "$next/"; chmod -R u=rwX,go=rX "$next"

# The mark says which site file Caddy has taken: a release that broke off between writing and reloading is made good by the next.
mark=$root/.caddy-has
if ! cmp -s "$next/leitfaden.caddy" "$site" || ! cmp -s "$site" "$mark"; then
  exec 8>"$lock"; flock -w 60 8 || { say "Another change of Caddy is running."; drop "$name"; exit 1; }
  backup=$(mktemp) had=0 tried=0
  if test -f "$site"; then cp -a "$site" "$backup"; had=1; fi
  back() {
    trap - ERR INT TERM HUP
    if test "$had" = 1; then cp -a "$backup" "$site"; else rm -f -- "${site:?}"; fi
    # A file that was only refused has not reached the running Caddy: no reload, no other site is touched.
    test "$tried" = 0 || systemctl reload caddy.service || say "Caddy did not reload with the old file either: look at it now."
    drop "$name"; say "Caddy did not take the new site file; the old state is back."; exit 1
  }
  trap back ERR INT TERM HUP
  install -m 0644 "$next/leitfaden.caddy" "$site"
  caddy validate --config "$etc/Caddyfile" >"$backup.said" 2>&1 || { tail -n 5 "$backup.said"; back; }
  tried=1; systemctl reload caddy.service
  test "$(systemctl is-active caddy.service)" = active
  cp "$site" "$mark"
  trap - ERR INT TERM HUP
  exec 8>&-; rm -f -- "${backup:?}" "${backup:?}.said"
  say "The site file is new; Caddy has taken it."
fi

before=$(readlink "$root/current" || true)
ln -sfn "releases/$name" "$root/current.next"; mv -Tf "$root/current.next" "$root/current"
# The live release and the one before it stay.
for r in "$root"/releases/*; do n=${r##*/}; test "$n" = "$name" || test "releases/$n" = "$before" || drop "$n"; done
say "Release $name is live."
