// The part of a release that runs on the server, as root: the scripts, made here as text. deploy.ts sends them over the administrator's login;
// release-login-server.ts, which lies on the server, runs the same ones for the login that can only release. So this file imports nothing.

export const APP_ID = 'leitbild-platform'
export const DEPLOY_ROOT = '/opt/leitbild'
export const CURRENT_LINK = `${DEPLOY_ROOT}/current`
export const RELEASES_DIR = `${DEPLOY_ROOT}/releases`
const DEPS_DIR = `${DEPLOY_ROOT}/deps`
export const STATE_ROOT = '/var/lib/leitbild'
const SERVICES = ['leitbild-world.service', 'leitbild-agents.service', 'leitbild-planning.service', 'leitbild-host.service'] as const
/** It stands beside those. `--install` adds it once its key lies on the server, and from then on every release restarts it; before that a
 *  release leaves it out. `$services`, in the scripts below, holds the names of all that this release is for. */
const SESSIONS = 'leitbild-sessions.service'
const SESSIONS_KEY = '/etc/leitbild/sessions.env'
const SERVICE_USER = 'leitbild'
/** The Host's own (deploy/host-own-user.sh). */
const HOST_USER = 'leitbild-host'
const BUN_BIN = `${DEPLOY_ROOT}/runtime/bun`
export const PUBLIC_HEALTH_URL = 'https://leitbild.ai/health'
export const REQUIRED_BUN_VERSION = '1.4.0'

const shellQuote = (value: string): string => `'${value.replaceAll("'", `'"'"'`)}'`

/** What is live, in one line of JSON: the same words for both logins. */
export const activeReleaseScript = `set -eu
if test -L ${CURRENT_LINK}; then
  jq -ce '{releaseId,baseCommit,knowledgeRevision,dirty}' ${CURRENT_LINK}/DEPLOYMENT.json
elif test -e ${CURRENT_LINK}; then
  echo 'current must be a release symlink' >&2; exit 1
else
  echo null
fi`

export const moduleRoutingPreflight = (): string => `for module in world agents; do
  env_file="/etc/leitbild/$module.env"
  if test -f "$env_file" && grep -Eq '^[[:space:]]*WORKSPACE_HOST_URL[[:space:]]*=' "$env_file"; then
    echo "Remove WORKSPACE_HOST_URL from $env_file: production Module routing is owned by its service definition, not provider settings." >&2
    exit 1
  fi
done`

export const caddySnippetPreflight = (): string => `if ! grep -Fxq 'import /etc/caddy/managed-sites/*.caddy' /etc/caddy/Caddyfile || ! test -f /etc/caddy/managed-sites/leitbild.caddy; then
  echo "Provision the shared Caddy entry point and Leitbild site snippet before deploying. Existing host configuration will not be overwritten." >&2
  exit 1
fi`

/** Called inside the activation transaction; the shared lock stays held through rollback. */
const caddySnippetDeployment = (install: boolean): string => `exec 8>/run/lock/caddy-config.lock
flock -w 60 8 || { echo "Another Caddy configuration update is active" >&2; exit 1; }
${caddySnippetPreflight()}
caddy_site=/etc/caddy/managed-sites/leitbild.caddy
candidate_site="$release_dir/apps/leitbild/deploy/sites/leitbild.caddy"
if test ${install ? '1' : '0'} -eq 0 && ! test -L "$caddy_site" && cmp -s "$candidate_site" "$caddy_site"; then
  echo "Leitbild Caddy snippet unchanged; skipping reload"
else
  cp -a "$caddy_site" "$activation_backup/leitbild.caddy"
  install -o root -g root -m 0644 "$candidate_site" "/etc/caddy/leitbild.next-$release_id"
  caddy_changed=1
  mv -f "/etc/caddy/leitbild.next-$release_id" "$caddy_site"
  caddy validate --config /etc/caddy/Caddyfile
  systemctl reload caddy.service
fi`

/** The server of the sessions does not start with a wrong `limits.json`. So the new release reads it first, as the user that server runs as, while
 *  all still runs as before. */
const limitsHold = (): string => `if test "$with_sessions" -eq 1 && ! ( cd "$release_dir/apps/world" && sudo -u ${SERVICE_USER} ${BUN_BIN} run src/session-server/check-limits.ts ${STATE_ROOT}/sessions < /dev/null ); then
  echo "The limits set in ${STATE_ROOT}/sessions/limits.json do not hold in this release, as said above. Nothing was changed" >&2
  exit 1
fi`

/** As a visitor: let in by the Host, one message to the server of the sessions, which needs one pair of keys; and, only where
 *  the Host is told that AIs may be asked in, which AIs there are. */
const sessionsAnswer = (): string => `if test "$with_sessions" -eq 1; then
  # The release comes as a visitor and leaves nothing behind: it starts no session, a visitor's name is written down nowhere on the
  # server, and its proof lies in this one file, which goes with the backup.
  visitor="$activation_backup/visitor"
  if ! curl -fsS -o /dev/null http://127.0.0.1:3100/scenarios/ || ! curl -fsS -o /dev/null -c "$visitor" -X POST http://127.0.0.1:3100/letting-in; then
    echo "The Host lets no visitor in: check that host.env holds the signing key of the pair whose other key is in sessions.env" >&2
    exit 1
  fi
  if ! curl -fsS -b "$visitor" -H 'content-type: application/json' -d '{"do":"look"}' http://127.0.0.1:3100/messages | jq -e '.done == true' > /dev/null; then
    echo "The Host and the server of the sessions do not answer a visitor: check that host.env and sessions.env hold one pair of keys" >&2
    exit 1
  fi
  if grep -Eqs '^ASK_AIS_IN="?yes"?[[:space:]]*$' /etc/leitbild/host.env && ! curl -fsS -b "$visitor" http://127.0.0.1:3100/ais | jq -e '.done == true' > /dev/null; then
    echo "The program of the AIs does not answer a visitor: check the checking key and ASK_AIS_IN in agents.env" >&2
    exit 1
  fi
fi`

/** One success boundary for release selection, services, install configuration and site routing.
 * The caller owns preparation and defines cleanup(); persistent application data is never restored.
 */
export const releaseActivation = (install: boolean, knowledgeRevision: string): string => `
services=${shellQuote(SERVICES.join(' '))}
with_sessions=0
if test -e /etc/systemd/system/${SESSIONS} || { test ${install ? '1' : '0'} -eq 1 && test -f ${SESSIONS_KEY}; }; then
  services="$services ${SESSIONS}"
  with_sessions=1
fi
activation_backup=""
activation_started=0
activation_committed=0
caddy_changed=0
install_changed=0
services_started=0
rollback_failed=0
rollback_step() {
  if "$@"; then return 0; fi
  echo "ROLLBACK FAILED: $*" >&2
  rollback_failed=1
}
restore_file() {
  if test -e "$activation_backup/$1" || test -L "$activation_backup/$1"; then
    rm -f -- "$2" && cp -a "$activation_backup/$1" "$2"
  else
    rm -f -- "$2"
  fi
}
finish_activation() {
  result=$?
  trap - EXIT INT TERM HUP
  set +e
  if test "$activation_started" -eq 1 && test "$activation_committed" -eq 0; then
    test "$result" -ne 0 || result=1
    echo "Release activation failed (exit $result); restoring previous activation" >&2
    if test "$caddy_changed" -eq 1; then
      rollback_step restore_file leitbild.caddy /etc/caddy/managed-sites/leitbild.caddy
      rollback_step caddy validate --config /etc/caddy/Caddyfile
      rollback_step systemctl reload caddy.service
    fi
    # Stop newly started services while their installed unit definitions still exist.
    if test "$services_started" -eq 1; then
      for service in $services; do
        if ! test -f "$activation_backup/$service.active"; then rollback_step systemctl stop "$service"; fi
      done
    fi
    if test "$install_changed" -eq 1; then
      for service in $services; do
        if test -f "$activation_backup/$service.enable-changed"; then rollback_step systemctl disable "$service"; fi
        rollback_step restore_file "$service" "/etc/systemd/system/$service"
      done
      rollback_step restore_file platform.env /etc/leitbild/platform.env
      rollback_step systemctl daemon-reload
    fi
    if test -n "$previous"; then
      rollback_step ln -sfn "$previous" "$next_link"
      rollback_step mv -Tf "$next_link" ${shellQuote(CURRENT_LINK)}
    else
      rollback_step rm -f -- ${shellQuote(CURRENT_LINK)}
    fi
    for service in $services; do
      if test -f "$activation_backup/$service.active"; then
        rollback_step systemctl restart "$service"
      fi
    done
    if test "$rollback_failed" -eq 0; then
      echo "Previous activation restored (selection/configuration restored; prior services restarted/stopped)" >&2
    else
      echo "Rollback incomplete; recovery files retained at $activation_backup" >&2
    fi
  fi
  rm -f -- "$next_link" "/etc/caddy/leitbild.next-$release_id" || echo "Activation temporary-file cleanup failed" >&2
  if test -n "$activation_backup" && test "$rollback_failed" -eq 0; then
    rm -rf -- "$activation_backup" || echo "Activation backup cleanup failed" >&2
  fi
  cleanup || echo "Deployment upload cleanup failed" >&2
  exit "$result"
}
next_link="${DEPLOY_ROOT}/.next-$release_id"
trap finish_activation EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP
activation_backup="$(mktemp -d ${DEPLOY_ROOT}/.activation-XXXXXX)"
for service in $services; do
  state_status=0
  service_state="$(systemctl is-active "$service")" || state_status=$?
  case "$service_state:$state_status" in
    active:0) touch "$activation_backup/$service.active" ;;
    inactive:3|failed:3) ;;
    inactive:4|unknown:4)
      if test ${install ? '1' : '0'} -eq 1 && load_state="$(systemctl show "$service" --property=LoadState --value)" && test "$load_state" = not-found; then
        : # A first installation has no service to restart on rollback.
      else
        echo "Cannot confirm an absent service for --install: $service" >&2; exit 1
      fi ;;
    *) echo "Cannot snapshot running state for $service: $service_state (exit $state_status)" >&2; exit 1 ;;
  esac
done
if test ${install ? '1' : '0'} -eq 1; then
  # Replacing a linked file could mutate configuration outside this transaction.
  for config in /etc/leitbild/platform.env $(printf '/etc/systemd/system/%s ' $services); do
    if test -L "$config" || { test -e "$config" && ! test -f "$config"; }; then
      echo "--install requires regular configuration files or absent paths: $config" >&2; exit 1
    fi
  done
  if test -e /etc/leitbild/platform.env; then cp -a /etc/leitbild/platform.env "$activation_backup/platform.env"; fi
  for service in $services; do
    if test -e "/etc/systemd/system/$service" || test -L "/etc/systemd/system/$service"; then cp -a "/etc/systemd/system/$service" "$activation_backup/$service"; fi
    enabled="$(systemctl is-enabled "$service" 2>/dev/null)" || true
    case "$enabled" in
      enabled) ;;
      disabled|not-found|static) touch "$activation_backup/$service.enable-needed" ;;
      *) echo "Cannot safely restore --install enablement state for $service: $enabled" >&2; exit 1 ;;
    esac
  done
fi
${limitsHold()}
activation_started=1
if test ${install ? '1' : '0'} -eq 1; then
  install_changed=1
  cat > /etc/leitbild/platform.env <<'EOF'
WORKSPACE_MODULES=[{"moduleId":"world","internalBaseUrl":"http://127.0.0.1:4177","manifestPath":"/.well-known/workspace-module"},{"moduleId":"agents","internalBaseUrl":"http://127.0.0.1:3000","manifestPath":"/.well-known/workspace-module"},{"moduleId":"planning","internalBaseUrl":"http://127.0.0.1:3102","manifestPath":"/.well-known/workspace-module"}]
EOF
  chmod 0600 /etc/leitbild/platform.env
  for service in $services; do cp "$release_dir/apps/leitbild/deploy/$service" "/etc/systemd/system/$service"; done
  systemctl daemon-reload
  for service in $services; do
    if test -f "$activation_backup/$service.enable-needed"; then
      touch "$activation_backup/$service.enable-changed"
      systemctl enable "$service"
    fi
  done
fi
ln -s "$release_dir" "$next_link"
mv -Tf "$next_link" ${shellQuote(CURRENT_LINK)}
systemctl reset-failed $services || true
services_started=1
systemctl restart $services
ports="3000 4177 3102 3100"
if test "$with_sessions" -eq 1; then ports="$ports 4583"; fi
for port in $ports; do for attempt in $(seq 1 60); do curl -fsS -o /dev/null "http://127.0.0.1:$port/health" && break; sleep 1; done; curl -fsS -o /dev/null "http://127.0.0.1:$port/health"; done
# Verify effective process routing, Workspace access and release-owned knowledge.
for module in world agents planning; do
  module_pid="$(systemctl show "leitbild-$module" --property=MainPID --value)"
  if ! tr '\\0' '\\n' < "/proc/$module_pid/environ" | grep -Fx 'WORKSPACE_HOST_URL=http://127.0.0.1:3100' > /dev/null; then
    echo "leitbild-$module is not routed to the internal Workspace Host" >&2
    exit 1
  fi
done
curl -fsS -o /dev/null http://127.0.0.1:3100/api/workspaces
${sessionsAnswer()}
if ! curl -fsS http://127.0.0.1:3100/api/knowledge/index | jq -e --arg revision ${shellQuote(knowledgeRevision)} '.revision == $revision and (.documents | length > 0)' > /dev/null; then
  echo "Knowledge publication does not match the release" >&2
  exit 1
fi
${caddySnippetDeployment(install)}
public_ready=0
for attempt in $(seq 1 60); do
  if curl -fsS -o /dev/null ${shellQuote(PUBLIC_HEALTH_URL)}; then public_ready=1; break; fi
  sleep 1
done
test "$public_ready" -eq 1
activation_committed=1
printf 'activated_release=%s previous=%s\n' "$release_id" "\${previous:-none}"
`

const remotePreflight = (install: boolean): string => `set -euo pipefail
${moduleRoutingPreflight()}
${caddySnippetPreflight()}
test "$(/opt/leitbild/runtime/bun --version)" = ${shellQuote(REQUIRED_BUN_VERSION)}
test "$(systemctl is-active caddy.service)" = active
test "$(systemctl is-active docker.service)" = active
test "$(df --output=avail /opt | tail -n 1 | tr -d ' ')" -gt 2097152
if test ${install ? '0' : '1'} -eq 1; then
  ${SERVICES.map(service => `test "$(systemctl is-active ${service})" = active`).join('\n  ')}
fi
`

/** What the script on the server is told of a release. Everything else it reads from the archive. */
export interface OnServer {
  readonly releaseId: string
  readonly knowledgeRevision: string
  readonly dependencyPackagesDigest: string
  readonly lockChecksum: string
  readonly archiveChecksum: string
  readonly expectedActiveRelease: string | null
  /** The folders that go into the production install with all they hold, and those of which only the manifest goes. */
  readonly packages: ReadonlyArray<string>
  readonly manifestsOnly: ReadonlyArray<string>
}

/** `releaseLogin`: over the login that can only release. It installs nothing beside the release itself: a changed site file of Caddy is refused. */
export const releaseScript = (release: OnServer, remoteArchive: string, install: boolean, releaseLogin = false): string => {
  const id = release.releaseId
  return `set -euo pipefail
exec 9>/run/lock/leitbild-deploy.lock
flock -n 9 || { echo "Another stack deployment is active" >&2; exit 1; }
${remotePreflight(install)}
release_id=${shellQuote(id)}
release_dir=${shellQuote(`${RELEASES_DIR}/${id}`)}
archive=${shellQuote(remoteArchive)}
incoming=${shellQuote(`${RELEASES_DIR}/.incoming-${id}`)}
dep_dir=${shellQuote(`${DEPS_DIR}/${release.lockChecksum}-${release.dependencyPackagesDigest}`)}
previous=""
test ! -e "$release_dir"
if test -e ${shellQuote(CURRENT_LINK)} && ! test -L ${shellQuote(CURRENT_LINK)}; then echo "current must be a release symlink" >&2; exit 1; fi
if test -L ${shellQuote(CURRENT_LINK)}; then previous="$(readlink -f ${shellQuote(CURRENT_LINK)})"; fi
cleanup() { rm -rf -- "$incoming"; rm -f -- "$archive"; }
trap cleanup EXIT
active_release=""
if test -n "$previous"; then active_release="$(jq -er '.releaseId | strings' "$previous/DEPLOYMENT.json")"; fi
if test "$active_release" != ${shellQuote(release.expectedActiveRelease ?? '')}; then
  echo "Active release changed during validation. Recheck and prepare again." >&2
  exit 1
fi
if test ${install ? '1' : '0'} -eq 1; then
  # Provisioning is retained on activation failure; never remove application data.
  # The Host's folder changes hands only with the Host stopped, by a step of its own: made here, the Host could not open what lies in it.
  if test -d ${shellQuote(`${STATE_ROOT}/host`)} && test "$(stat -c %U ${shellQuote(`${STATE_ROOT}/host`)})" != ${HOST_USER}; then
    echo "The Host's folder does not belong to ${HOST_USER} yet: run apps/leitbild/deploy/host-own-user.sh first" >&2; exit 1
  fi
  id -u ${SERVICE_USER} >/dev/null 2>&1 || useradd --system --home-dir /nonexistent --shell /usr/sbin/nologin ${SERVICE_USER}
  id -u ${HOST_USER} >/dev/null 2>&1 || useradd --system --user-group --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin ${HOST_USER}
  install -d -o ${HOST_USER} -g ${HOST_USER} -m 0700 ${shellQuote(`${STATE_ROOT}/host`)}
  install -d -o ${SERVICE_USER} -g ${SERVICE_USER} -m 0700 ${shellQuote(`${STATE_ROOT}/world`)} ${shellQuote(`${STATE_ROOT}/agents`)} ${shellQuote(`${STATE_ROOT}/planning`)} ${shellQuote(`${STATE_ROOT}/sessions`)}
  install -d -o root -g root -m 0755 ${shellQuote(DEPLOY_ROOT)}
  install -d -o root -g root -m 0755 /etc/leitbild
fi
mkdir -p ${shellQuote(RELEASES_DIR)} ${shellQuote(DEPS_DIR)}
# The archive follows this script on the same login.
cat > "$archive"
printf '%s  %s\n' ${shellQuote(release.archiveChecksum)} "$archive" | sha256sum --check --status || { echo "The archive did not arrive whole: $(wc -c < "$archive") bytes came" >&2; exit 1; }
mkdir "$incoming"
tar -xzf "$archive" --no-same-owner -C "$incoming"
# A release is plain files and folders.
if test -n "$(command find "$incoming" '(' ! -type f ! -type d -o -type f '(' -perm -4000 -o -perm -2000 ')' ')' -print -quit)"; then
  echo "The archive holds something that is neither a plain file nor a folder" >&2; exit 1
fi${releaseLogin ? `
if test -L /etc/caddy/managed-sites/leitbild.caddy || ! cmp -s "$incoming/apps/leitbild/deploy/sites/leitbild.caddy" /etc/caddy/managed-sites/leitbild.caddy; then
  echo "This release changes the site's file of Caddy, which this login may not: release it over the administrator's login" >&2; exit 1
fi` : ''}
test "$(jq -r .app "$incoming/DEPLOYMENT.json")" = ${shellQuote(APP_ID)}
test "$(jq -r .releaseId "$incoming/DEPLOYMENT.json")" = "$release_id"
if test ! -d "$dep_dir/node_modules"; then
  dep_tmp="${DEPS_DIR}/.incoming-${release.lockChecksum}-$$"
  rm -rf -- "$dep_tmp"
  mkdir -p "$dep_tmp/apps/leitbild" "$dep_tmp/apps/world" "$dep_tmp/apps/agents" "$dep_tmp/apps/planning" "$dep_tmp/packages"
  cp "$incoming/package.json" "$incoming/bun.lock" "$dep_tmp/"
  cp "$incoming/apps/leitbild/package.json" "$dep_tmp/apps/leitbild/"
  cp "$incoming/apps/world/package.json" "$dep_tmp/apps/world/"
  cp "$incoming/apps/agents/package.json" "$dep_tmp/apps/agents/"
  cp "$incoming/apps/planning/package.json" "$dep_tmp/apps/planning/"
  ${release.packages.map(path => `cp -a "$incoming/${path}" "$dep_tmp/packages/"`).join('\n  ')}
  ${release.manifestsOnly.map(path => `mkdir -p "$dep_tmp/${path}"; cp "$incoming/${path}/package.json" "$dep_tmp/${path}/"`).join('\n  ')}
  chown -R ${SERVICE_USER}:${SERVICE_USER} "$dep_tmp"
  sudo -u ${SERVICE_USER} sh -c 'cd "$1" && exec "$2" install --frozen-lockfile --production' sh "$dep_tmp" ${shellQuote(BUN_BIN)}
  mv "$dep_tmp" "$dep_dir"
fi
ln -s "$dep_dir/node_modules" "$incoming/node_modules"
ln -s "$dep_dir/apps/leitbild/node_modules" "$incoming/apps/leitbild/node_modules"
ln -s "$dep_dir/apps/world/node_modules" "$incoming/apps/world/node_modules"
ln -s "$dep_dir/apps/agents/node_modules" "$incoming/apps/agents/node_modules"
ln -s "$dep_dir/apps/planning/node_modules" "$incoming/apps/planning/node_modules"
mv "$incoming" "$release_dir"
${releaseActivation(install, release.knowledgeRevision)}
# Retention is maintenance after the activation commit, never a rollback trigger.
previous_dep=""
if test -n "$previous"; then
  previous_modules="$(readlink -f "$previous/node_modules" || true)"
  if ! test -d "$previous_modules" || [[ "$previous_modules" != ${shellQuote(DEPS_DIR)}/*/node_modules ]]; then
    echo "Prior release dependencies could not be identified. Skipping retention cleanup." >&2
    exit 0
  fi
  previous_dep="\${previous_modules%/node_modules}"
fi
find ${shellQuote(RELEASES_DIR)} -mindepth 1 -maxdepth 1 -type d ! -path "$release_dir" ! -path "$previous" -exec rm -rf -- {} + || echo "Release retention cleanup failed" >&2
find ${shellQuote(DEPS_DIR)} -mindepth 1 -maxdepth 1 -type d ! -path "$dep_dir" ! -path "$previous_dep" -exec rm -rf -- {} + || echo "Dependency retention cleanup failed" >&2
`
}
