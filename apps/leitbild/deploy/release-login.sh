#!/bin/bash
# A login that can look at what is live and release an ordinary release of Leitbild, and nothing else: user leitbild-release, whose keys all
# start one program of root's, whatever the client typed. No shell, no file is read or written for whoever logs in, no other command.
# On the server, as root, over the administrator's login; README.md here has the command that sends this folder's files with it.
#
#   --check    reads, says what is so, changes nothing
#   --put      puts the program and the login there, or the program anew when the steps of a release have changed
#   --remove   takes all of it away again, the keys first
#
# No service stops for any of it. The keys it takes are public ones, one line each, in leitbild_release.pub beside this folder.
set -euo pipefail
trap '' HUP
HERE=$(cd "$(dirname "$0")/.." && pwd)
cd /

ACCOUNT=leitbild-release
HOME_OF=/var/lib/leitbild-release
PROGRAM=/usr/local/lib/leitbild-release
GATE=/usr/local/sbin/leitbild-release
MAY=/etc/sudoers.d/leitbild-release
BUN=/opt/leitbild/runtime/bun
FILES="release-login-server.ts release-on-server.ts"
KEY='^ssh-ed25519 [A-Za-z0-9+/]+=* ?[A-Za-z0-9@._-]*$'

die() { printf 'STOPPED: %s\n' "$*" >&2; exit 1; }

gate() { cat <<'GATE'
#!/bin/bash
# sshd starts this for every key of leitbild-release, through sudo. Nothing the client typed comes here.
cd / && umask 022
exec /usr/bin/env -i PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin HOME=/root /opt/leitbild/runtime/bun --no-env-file run /usr/local/lib/leitbild-release/release-login-server.ts
GATE
}
# The archive comes through sudo as bytes: no terminal in between, and no copy of it in sudo's logs.
may() { printf 'Defaults:%s !use_pty, !log_input, !log_output\n%s ALL=(root:root) NOPASSWD: %s ""\n' "$ACCOUNT" "$ACCOUNT" "$GATE"; }
keys() { while IFS= read -r key || test -n "$key"; do test -z "$key" || printf 'restrict,command="/usr/bin/sudo -n %s" %s\n' "$GATE" "$key"; done < "$HERE/leitbild_release.pub"; }

# Root runs these: nobody else may be able to change them, or a folder above them.
of_root_alone() {
  local path=$1
  while :; do
    test "$(stat -c %u "$path")" = 0 && test -z "$(find "$path" -maxdepth 0 -perm /022)" || die "$path can be changed by others than root"
    test "$path" != / || return 0
    path=$(dirname "$path")
  done
}
# As the login itself would: one line in, through the same sudo.
asks() { printf '%s\n' "$1" | sudo -u "$ACCOUNT" /usr/bin/sudo -n "$GATE"; }
sum() { (cd "$PROGRAM" && "$BUN" --no-env-file -e "console.log(await (await import('$PROGRAM/release-login-server.ts')).programDigest('$PROGRAM'))"); }

looks() {
  local refused
  asks "{\"do\":\"look\",\"program\":\"$(sum)\"}" | jq -e '.releaseId | strings' >/dev/null || die "the login cannot look at what is live"
  for refused in '{"do":"shell"}' 'id' "{\"do\":\"look\",\"program\":\"$(sum)\",\"then\":\"id\"}"; do
    if asks "$refused" >/dev/null 2>&1; then die "the login was not refused: $refused"; fi
  done
  if sudo -u "$ACCOUNT" /usr/bin/sudo -n /bin/true 2>/dev/null; then die "the login may do more as root than release"; fi
  if sudo -u "$ACCOUNT" /usr/bin/sudo -n "$GATE" --anything </dev/null >/dev/null 2>&1; then die "the program takes words behind its name"; fi
  if sudo -u "$ACCOUNT" ls /var/lib/leitbild/sessions >/dev/null 2>&1 || sudo -u "$ACCOUNT" head -c 1 /etc/leitbild/host.env >/dev/null 2>&1; then die "the login opens files that are not its own"; fi
  echo "The login looks at what is live, and is refused all else that was tried."
}

do_check() {
  local file
  of_root_alone "$(readlink -f "$BUN")"; of_root_alone /usr/local/lib; of_root_alone /usr/local/sbin
  if id -u "$ACCOUNT" >/dev/null 2>&1; then echo "User: $(id "$ACCOUNT")"; else echo "User: not there"; fi
  for file in $FILES; do
    if cmp -s "$HERE/scripts/$file" "$PROGRAM/$file"; then echo "$file: the same"; elif test -e "$PROGRAM/$file"; then echo "$file: ANOTHER one"; else echo "$file: not there"; fi
  done
  if test -f "$HOME_OF/.ssh/authorized_keys"; then echo "Keys: $(wc -l < "$HOME_OF/.ssh/authorized_keys"), of them not bound to the program: $(grep -vc '^restrict,command="/usr/bin/sudo -n '"$GATE"'" ' "$HOME_OF/.ssh/authorized_keys" || true)"; else echo "Keys: none"; fi
  /usr/sbin/sshd -T -C user=$ACCOUNT,host=localhost,addr=127.0.0.1 | grep -iE '^(allowusers|allowgroups|denyusers|denygroups|authorizedkeysfile|forcecommand) ' || true
  echo "Nothing was changed."
}

do_put() {
  local file allowed
  of_root_alone "$(readlink -f "$BUN")"; of_root_alone /usr/local/lib; of_root_alone /usr/local/sbin
  for file in $FILES; do test -f "$HERE/scripts/$file" || die "$file did not come along"; done
  test -s "$HERE/leitbild_release.pub" || die "no public key came along"
  if grep -Evq "$KEY" "$HERE/leitbild_release.pub"; then die "leitbild_release.pub holds a line that is no public key of the sort ed25519"; fi
  allowed=$(/usr/sbin/sshd -T -C user=$ACCOUNT,host=localhost,addr=127.0.0.1)
  if grep -iqE '^allow(users|groups) ' <<< "$allowed" && ! grep -iqE "^allow(users|groups) (.* )?$ACCOUNT( |\$)" <<< "$allowed"; then die "sshd lets only named users in: add $ACCOUNT there first, by hand"; fi
  grep -iqE '^authorizedkeysfile( .*)? (%h/)?\.ssh/authorized_keys( |$)' <<< "$allowed" || die "sshd reads its keys from another place"

  # The keys are the last: until then nobody can come in to something half-made. A key that is there already waits outside meanwhile.
  rm -f -- "$HOME_OF/.ssh/authorized_keys"
  # sshd starts the program through the user's shell, so there must be one; a password there is not.
  id -u "$ACCOUNT" >/dev/null 2>&1 || useradd --system --user-group --no-create-home --home-dir "$HOME_OF" --shell /bin/bash "$ACCOUNT"
  usermod -p '*' "$ACCOUNT"
  install -d -o root -g root -m 0755 "$HOME_OF" "$HOME_OF/.ssh" "$PROGRAM"
  for file in $FILES; do install -o root -g root -m 0644 "$HERE/scripts/$file" "$PROGRAM/$file"; done
  gate > "$GATE.next"; chmod 0755 "$GATE.next"; mv -f "$GATE.next" "$GATE"
  may > /run/leitbild-release.may; chmod 0440 /run/leitbild-release.may
  visudo -cqf /run/leitbild-release.may || { rm -f -- /run/leitbild-release.may; die "sudo does not understand its line"; }
  install -o root -g root -m 0440 /run/leitbild-release.may "$MAY"; rm -f -- /run/leitbild-release.may
  of_root_alone "$GATE"
  for file in $FILES; do of_root_alone "$PROGRAM/$file"; done
  looks
  keys > "$HOME_OF/.ssh/next"; chmod 0644 "$HOME_OF/.ssh/next"; mv -f "$HOME_OF/.ssh/next" "$HOME_OF/.ssh/authorized_keys"
  echo "DONE: $(wc -l < "$HOME_OF/.ssh/authorized_keys") key(s), sum of the program $(sum)"
}

do_remove() {
  rm -f -- "$HOME_OF/.ssh/authorized_keys" "$MAY" "$GATE"
  # What is logged in now ends too. A release that has begun is root's and goes on to its end.
  pkill -KILL -u "$ACCOUNT" 2>/dev/null || true
  rm -rf -- "${PROGRAM:?}" "${HOME_OF:?}"
  if id -u "$ACCOUNT" >/dev/null 2>&1; then userdel "$ACCOUNT"; fi
  echo "REMOVED: the login, its keys and its program."
}

test "$(id -u)" = 0 || die "this is for root"
case "${1:-}" in
  --check) do_check ;;
  --put) do_put ;;
  --remove) do_remove ;;
  *) echo "Say --check, --put or --remove" >&2; exit 2 ;;
esac
