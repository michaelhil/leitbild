#!/usr/bin/env bash
# Before going back to a release that knows no rights of sessions, and after coming forward again. Such a release opens every closed session, and
# deletes for good what rested for more than seven days: also what lies in the bin, and what somebody was let in to for a later day.
#
#   away   lays every session that has a file of rights aside, with that file, and a copy of the definitions they may be made of. The older release
#          then has no such session: nobody comes in, and nothing of it is deleted. All others go on in it, and count their days anew from now.
#   home   puts them back, once the newer release is live: not sooner, or a release that fails and is taken back opens them after all.
#
# As root, with leitbild-sessions stopped, both times:  ssh <server> 'bash -s -- away' < apps/leitbild/deploy/sessions-aside.sh
# It tells numbers and no name. Run a second time it goes on from where it was stopped, and it writes over nothing.
# Whoever holds the lock of a release already says so with ASIDE_LOCKED=yes.
set -euo pipefail
umask 077
what=${1:?away or home} data=${2:-/var/lib/leitbild/sessions}; aside=$data-aside
[ -d "$data/definitions" ] && [ -d "$data/held" ] || { echo "there are no sessions in $data" >&2; exit 1; }
if [ $# -lt 2 ]; then
  if [ "${ASIDE_LOCKED-}" != yes ]; then exec 8>/run/lock/leitbild-deploy.lock; flock -n 8 || { echo "a release is under way" >&2; exit 1; }; fi
  # "activating" too: a server that starts in the middle of this drops the rights whose session is not there yet.
  case $(systemctl is-active leitbild-sessions || true) in inactive | failed) ;; *) echo "stop leitbild-sessions first: what runs would be written behind this" >&2; exit 1 ;; esac
  [ "$what" != home ] || [ -e /opt/leitbild/current/apps/world/src/session-server/rights-on-disk.ts ] || { echo "the release that is live knows no rights: it would open them" >&2; exit 1; }
fi

# Moves one session, its files and what it kept for itself, from one folder to the other.
files() { local from=$1 to=$2 name=$3 one
  mkdir -p "$to/definitions/session"
  for one in "$from/definitions/session/$name"#*.json "$from/definitions/session/$name"; do
    [ -e "$one" ] || continue
    [ ! -e "$to/definitions/session/${one##*/}" ] || { echo "one lies in both places, and is left in both" >&2; exit 1; }
    mv "$one" "$to/definitions/session/"
  done; }
# Copies the definitions of a folder that are in none of the others named after it: the first of these takes them.
missing() { local from=$1 to=$2 one place; shift
  [ -d "$from" ] || return 0
  while read -r one; do
    [ -n "$one" ] || continue
    for place in "$@"; do [ ! -e "$place/$one" ] || continue 2; done
    mkdir -p "$to/$(dirname "$one")"; cp -a "$from/$one" "$to/$one"
  done <<<"$(cd "$from" && find . -type f -name '*.json')"; }
each() { local file; for file in "$1"/rights/session/*.json; do [ -e "$file" ] || continue; file=${file##*/}; echo "${file%.json}"; done; }
many() { each "$1" | wc -l; }

case $what in
  away)
    mkdir -p "$aside/rights/session" "$aside/held"
    missing "$data/held" "$aside/held"
    # What people kept may be taken away while the sessions made of it are not there to hold it.
    [ ! -d "$data/definitions/agent" ] || { mkdir -p "$aside/held/agent"; missing "$data/definitions/agent" "$aside/held/agent"; }
    # The rights are copied first and removed last: wherever this is broken off, they lie beside the session or with what is aside.
    while read -r name; do
      [ -n "$name" ] || continue
      [ ! -e "$data/rights/session/$name.json" ] || cp -a "$data/rights/session/$name.json" "$aside/rights/session/"
      files "$data" "$aside" "$name"; rm -f "$data/rights/session/$name.json"
    done <<<"$({ each "$data"; each "$aside"; } | sort -u)"
    [ ! -d "$data/definitions/session" ] || find "$data/definitions/session" -maxdepth 1 -name '*.json' -mtime +4 -exec touch {} +
    echo "$(many "$aside") sessions lie aside in $aside; $(find "$data/definitions/session" -maxdepth 1 -name '*.json' 2>/dev/null | wc -l) files of others go on" ;;
  home)
    [ -d "$aside" ] || { echo "nothing lies aside in $aside" >&2; exit 1; }
    count=$(many "$aside")
    missing "$aside/held" "$data/held" "$data/definitions"
    mkdir -p "$data/rights/session"
    # The rights first: a session is never where a server could find it with none beside it.
    while read -r name; do
      [ -n "$name" ] || continue
      cp -a "$aside/rights/session/$name.json" "$data/rights/session/"; files "$aside" "$data" "$name"; rm "$aside/rights/session/$name.json"
    done <<<"$(each "$aside")"
    [ "$(find "$aside" -path "$aside/held" -prune -o -type f -print | wc -l)" = 0 ] || { echo "something is left in $aside: look before it is removed" >&2; exit 1; }
    # What was made anew here belongs to the server of the sessions, as all the rest.
    [ "$(id -u)" != 0 ] || chown -R --reference="$data/definitions" "$data/rights" "$data/held"
    rm -rf -- "$aside"
    echo "$count sessions are home" ;;
  *) echo "away or home" >&2; exit 1 ;;
esac
