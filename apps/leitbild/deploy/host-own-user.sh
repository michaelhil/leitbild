#!/bin/bash
# The Host gets a system user of its own, leitbild-host: its unit names that user, and its folder belongs to it. Once, on a server that was
# set up before the unit said so, as root, over the administrator's login from a clean checkout:
#
#   ssh <server> 'bash -s -- --check' < apps/leitbild/deploy/host-own-user.sh     reads, says what is so, changes nothing
#   ssh <server> 'bash -s -- --do'    < apps/leitbild/deploy/host-own-user.sh     does it; where a step or a look fails, it goes back by itself
#   ssh <server> 'bash -s -- --back'  < apps/leitbild/deploy/host-own-user.sh     the way back, at any later time
#
# Only the Host stops and starts: a few seconds in which the site does not answer. The other services and every session go on.
# The release that is live must carry this change already (leitbild-host.service says the new user): an older `deploy --install` would give
# the folder back to the old user and leave the Host unable to open it. It shows no key and no content of any file but the unit's.
set -euo pipefail
# A login that breaks off half-way must not leave it half-way: it goes on to its end, with nobody to read what it says.
trap '' PIPE HUP
# The new user may not stand in root's own folder.
cd /

SERVICE=leitbild-host.service
UNIT=/etc/systemd/system/$SERVICE
FOLDER=/var/lib/leitbild/host
CURRENT=/opt/leitbild/current
BUN=/opt/leitbild/runtime/bun
HOST=http://127.0.0.1:3100
PUBLIC=https://leitbild.ai/health
OLD=leitbild
NEW=leitbild-host
WAITS=30

say() { printf '%s\n' "$*" 2>/dev/null || true; }
die() { printf 'STOPPED, nothing was changed: %s\n' "$*" >&2; exit 1; }
unit_user() { sed -n 's/^User=//p' "$UNIT"; }
folder_user() { stat -c %U "$FOLDER"; }
pid() { systemctl show "$SERVICE" --property=MainPID --value; }
# The unit as it is, with another user: nothing else in it changes.
unit_with() { sed -e "s/^User=.*/User=$1/" -e "s/^Group=.*/Group=$1/" "$UNIT"; }

before_anything() {
  local settings
  test "$(id -u)" = 0 || die "this is for root"
  test -f "$UNIT" && ! test -L "$UNIT" || die "$UNIT is no regular file"
  test "$(grep -c '^User=' "$UNIT")" = 1 && test "$(grep -c '^Group=' "$UNIT")" = 1 || die "$UNIT does not say one user and one group"
  test -z "$(systemctl show "$SERVICE" --property=DropInPaths --value)" || die "something is added to the unit outside its file: systemctl cat $SERVICE"
  test -d "$FOLDER" && ! test -L "$FOLDER" || die "$FOLDER is no folder"
  test "$(systemctl is-active "$SERVICE")" = active || die "the Host does not run"
  # As --install lays them: the folder is its user's, the files of the environment are root's, which systemd reads.
  test "$(stat -c %a "$FOLDER")" = 700 || die "the rights of $FOLDER are not 700"
  for settings in $(sed -n 's/^EnvironmentFile=-\{0,1\}//p' "$UNIT"); do
    ! test -e "$settings" || test "$(stat -c '%U %a' "$settings")" = "root 600" || die "$settings is not root's with the rights 600"
  done
  exec 9>/run/lock/leitbild-deploy.lock
  flock -n 9 || die "a release is under way"
}

# As a visitor, the way a release looks: let in, and one message to the server of the sessions, where the Host has its key.
answers() {
  local visitor its began=$SECONDS
  until curl -fsS -m 3 -o /dev/null "$HOST/health" 2>/dev/null; do
    test $((SECONDS - began)) -lt $WAITS || { say "the Host does not answer"; return 1; }
    sleep 0.2
  done
  AWAY_ENDS=$(date +%s%3N)
  curl -fsS -m 10 -o /dev/null "$HOST/api/workspaces" || { say "the Host does not read its folder"; return 1; }
  its=$(stat -c %U "/proc/$(pid)") || return 1
  test "$its" = "$(unit_user)" || { say "the Host runs as $its"; return 1; }
  test -z "$(find "$FOLDER" ! -user "$its" -print -quit)" || { say "something in $FOLDER is not of $its"; return 1; }
  if test -e /etc/systemd/system/leitbild-sessions.service; then
    visitor=$(mktemp)
    if ! curl -fsS -m 10 -o /dev/null -c "$visitor" -X POST "$HOST/letting-in" \
      || ! curl -fsS -m 20 -b "$visitor" -H 'content-type: application/json' -d '{"do":"look"}' "$HOST/messages" | jq -e '.done == true' >/dev/null; then
      rm -f -- "$visitor"; say "the Host does not let a visitor in, or the server of the sessions does not answer one"; return 1
    fi
    rm -f -- "$visitor"
  fi
  curl -fsS -m 10 -o /dev/null "$PUBLIC" || { say "the site does not answer from outside"; return 1; }
}

# The Host as this user: unit and folder together. Between the stop and the start the site does not answer.
runs_as() {
  local next="$UNIT.next"
  unit_with "$1" > "$next" && chmod 0644 "$next" || return 1
  AWAY_BEGINS=$(date +%s%3N)
  systemctl stop "$SERVICE" || return 1
  # -h: a link in the folder, if there is one, is changed itself and never what it leads to.
  chown -hR "$1:$1" "$FOLDER" || return 1
  mv -f "$next" "$UNIT" || return 1
  systemctl daemon-reload || return 1
  systemctl reset-failed "$SERVICE" || true
  systemctl start "$SERVICE" || return 1
  answers || return 1
  say "The Host runs as $1. The site did not answer for $((AWAY_ENDS - AWAY_BEGINS)) ms."
}

# All that lies in the folder goes over with it, whatever its name: each database, and what SQLite lays beside it.
says_what_lies_there() {
  say "In $FOLDER, by user, rights, bytes and name:"
  find "$FOLDER" -mindepth 1 -printf '  %u %m %s %P\n' | sort -k4
}

says_what_is() {
  say "Unit: user $(unit_user). Folder: $(folder_user), $(stat -c %a "$FOLDER"). Process: user $(stat -c %U "/proc/$(pid)")."
}

# What a unit says: its comments and empty lines count for nothing.
says_of_unit() { grep -vE '^[[:space:]]*([#;]|$)'; }
live_carries_it() {
  local carried=$CURRENT/apps/leitbild/deploy/$SERVICE
  if ! diff -u <(says_of_unit < "$carried") <(unit_with "$NEW" | says_of_unit); then
    die "the live release's own unit is another one than this would make (above): release the change first, and see that nothing else in the unit differs"
  fi
}

do_check() {
  before_anything
  says_what_is
  says_what_lies_there
  live_carries_it
  say "Sessions, World, Agents and Planning are not touched. Nothing was changed."
}

do_it() {
  local unread
  before_anything
  if test "$(unit_user)" = "$NEW" && test "$(folder_user)" = "$NEW"; then says_what_is; say "It is done already. Nothing was changed."; return; fi
  test "$(unit_user)" = "$OLD" && test "$(folder_user)" = "$OLD" || die "unit and folder do not both belong to $OLD: look at them first"
  live_carries_it
  id -u "$NEW" >/dev/null 2>&1 || useradd --system --user-group --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin "$NEW"
  test "$(id -nG "$NEW")" = "$NEW" || die "$NEW stands in other groups too"
  # Whatever the new user could not read is found while the Host still runs as before.
  sudo -u "$NEW" test -x /var/lib/leitbild || die "$NEW cannot pass /var/lib/leitbild"
  sudo -u "$NEW" "$BUN" --version >/dev/null || die "$NEW cannot start $BUN"
  unread=$(sudo -u "$NEW" find "$(readlink -f "$CURRENT")" "$(readlink -f "$CURRENT/node_modules")" "$(readlink -f "$CURRENT/apps/leitbild/node_modules")" ! -type l ! -readable -print -quit 2>&1) || true
  test -z "$unread" || die "$NEW cannot read the release: $unread"
  says_what_is
  trap 'went_wrong' EXIT
  trap 'exit 130' INT TERM
  runs_as "$NEW"
  trap - EXIT INT TERM
  says_what_is
  say "DONE. The way back: the same command with --back."
}

went_wrong() {
  trap - EXIT INT TERM
  set +e
  say "IT DID NOT WORK: going back to user $OLD."
  rm -f -- "$UNIT.next"
  if runs_as "$OLD"; then says_what_is; say "BACK as before."; else say "THE WAY BACK FAILED TOO: the site is away. systemctl status $SERVICE; journalctl -u $SERVICE -n 50"; fi
  exit 1
}

do_back() {
  before_back
  if test "$(unit_user)" = "$OLD" && test "$(folder_user)" = "$OLD"; then answers; says_what_is; say "It is as before already. Nothing was changed."; return; fi
  runs_as "$OLD"
  says_what_is
  say "BACK as before. The user $NEW is left there; it owns nothing. The next release with --install is refused until --do has run."
}
# The way back is also for a Host that does not run: it asks for less.
before_back() {
  test "$(id -u)" = 0 || die "this is for root"
  test -f "$UNIT" && test -d "$FOLDER" || die "the unit or the folder is not there"
  exec 9>/run/lock/leitbild-deploy.lock
  flock -n 9 || die "a release is under way"
}

case "${1:-}" in
  --check) do_check ;;
  --do) do_it ;;
  --back) do_back ;;
  *) echo "Say --check, --do or --back" >&2; exit 2 ;;
esac </dev/null
