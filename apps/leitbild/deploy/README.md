# Shared Caddy host

`Caddyfile` is the stable host entry point, installed at `/etc/caddy/Caddyfile`.
It imports `/etc/caddy/managed-sites/*.caddy`. Leitbild owns only
`sites/leitbild.caddy`, installed at `/etc/caddy/managed-sites/leitbild.caddy`.
Other products own their own site files.

Provision this layout explicitly before the first deployment, preserving the
existing host configuration and all active sites. Validate the complete root with
`caddy validate --config /etc/caddy/Caddyfile` before reloading Caddy. A routine
deploy, including `--install`, refuses a host without this layout rather than
replacing its root configuration.

Every product deployment must take `/run/lock/caddy-config.lock` while updating,
validating, reloading and checking its site. Leitbild validates the full shared
configuration and restores only its own snippet on validation, reload or public
health failure. The shared root and other products' snippets remain untouched.

# The server of the sessions

`leitbild-sessions.service` stands beside the other services and is added by hand once:

1. On the server, make the pair of keys with `src/letting-in/make-keys.ts`. Write the signing key into
   `/etc/leitbild/host.env`, and the checking key into `/etc/leitbild/sessions.env` and
   `/etc/leitbild/agents.env` (samples here, mode 0600).
2. Release with `--install`. It puts the unit in, starts it, and asks the Host for a message and for the
   AIs as a visitor would. Where one of these fails, the release is taken back and the unit is removed.

Without `sessions.env`, a release leaves the service out and is as it was. Once the unit is there, every
release restarts it. To switch it off: take the key out of `host.env` and `agents.env`, stop and disable the
service, remove its unit file and `sessions.env`, and restart `leitbild-host` and `leitbild-agents`. Its data
stays in `/var/lib/leitbild/sessions`.
