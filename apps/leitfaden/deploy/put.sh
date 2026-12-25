#!/bin/bash
# Runs on the server: takes a piece in. `leitfaden put ... --live` sends it with the piece's files.
#   $1 the folder everything was unpacked into   $2 the piece's address   $3 its new version
# Films, captions and pictures are named by their content: what is there already is the same. now.json comes last, in one move.
set -euo pipefail
umask 022
here=${1:?} id=${2:?} version=${3:?} data=${LEITFADEN_ROOT:-/srv/leitfaden}/data
say() { printf '%s\n' "$*"; }

test -d "$data/pieces" || { say "Leitfaden is not set up here yet; release it first."; exit 1; }
exec 9>"$data/../.lock"; flock -w 60 9 || { say "Another release or sending is running."; exit 1; }
test "$(df --output=avail -B1 "$data" | tail -n 1)" -gt 5000000000 || { say "Less than 5 GB is free here; nothing was taken in."; exit 1; }
test ! -e "$data/pieces/$id/$version.json" || { say "Version $version is there already: somebody sent it a moment ago. Send yours again."; exit 1; }
chmod -R u=rwX,go=rX "$here"
# A folder of its own in the data: from here every step into place is one move.
stage=$(mktemp -d "$data/.new-XXXXXXXX"); trap 'rm -rf -- "${stage:?}"' EXIT
for from in "$here"/files/*; do
  n=${from##*/}; test -e "$from" || continue; test ! -e "$data/files/$n" || continue
  cp "$from" "$stage/$n"; mv -T "$stage/$n" "$data/files/$n"
done
mkdir -p "$data/pieces/$id"
for f in "$version.json" now.json; do cp "$here/pieces/$id/$f" "$stage/$f"; mv -Tf "$stage/$f" "$data/pieces/$id/$f"; done
say "Version $version of $id is live."
