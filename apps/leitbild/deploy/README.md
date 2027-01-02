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

# The Host's own user

The Host runs as the system user `leitbild-host`, and its folder `/var/lib/leitbild/host` belongs to it. A server that was set up before
this needs one step, `host-own-user.sh`, when a release that carries the new unit is live. `--install` refuses until then. Run from a
clean checkout, over the administrator's login:

    ssh <server> 'bash -s -- --check' < apps/leitbild/deploy/host-own-user.sh
    ssh <server> 'bash -s -- --do'    < apps/leitbild/deploy/host-own-user.sh
    ssh <server> 'bash -s -- --back'  < apps/leitbild/deploy/host-own-user.sh

Only the Host stops and starts. The sessions run on, and an open page opens its look again by itself. Where something fails, the step goes back
by itself.

The step hands over the whole folder, whatever lies in it; `--check` lists it. What the Host is told in its environment stands in the files
that its unit names as `EnvironmentFile`, under `/etc/leitbild`, root's and 0600.

# What a release tries before it is sent

Once the files are packed, `deploy.ts` installs their dependencies beside them as the server does, and begins a session of everything that can
be started from that folder, each for five seconds. Where a session does not start, an engine stands or the time does not run, nothing is sent
and the release names it. A dry run does the same. Every other check runs in a whole checkout, and does not notice a file that the release
leaves out.

# The login that can only release

`bun run deploy -- --release-login` releases over the user `leitbild-release`. Each of its keys starts one program of root's, whatever the
client typed: `release-login-server.ts`, which lies on the server with `release-on-server.ts`, the same steps the administrator's login
sends. It answers what is live, or takes an archive and releases it. It gives no shell and reads no file out, it installs no unit, and
it refuses a release that changes the site's file of Caddy. Such a release, `--install`, and a change of the steps themselves go over the
administrator's login.

It has a key pair of its own, ed25519, in `~/.ssh/leitbild_release` on the machine that releases. To replace it: `--remove`, a new pair,
`--put`. Once, and again each time a release says that its steps have changed, from a clean checkout:

    tar -cf - -C apps/leitbild deploy/release-login.sh scripts/release-login-server.ts scripts/release-on-server.ts -C ~/.ssh leitbild_release.pub \
      | ssh <server> 'd=$(mktemp -d) && tar -xf - --no-same-owner -C "$d" && bash "$d/deploy/release-login.sh" --check; s=$?; rm -rf -- "$d"; exit $s'

and the same with `--put`; `--remove` takes it away. In `~/.ssh/config` of that machine: `Host leitbild-release`, `User leitbild-release`,
`HostName` as for the server, `IdentityFile ~/.ssh/leitbild_release`, `IdentitiesOnly yes`.

# The server of the sessions

`leitbild-sessions.service` stands beside the other services and is added by hand once:

1. An ordinary release first. It brings the files; nothing new starts, and the new addresses are not there.
2. On the server, as root: `/opt/leitbild/runtime/bun /opt/leitbild/current/apps/leitbild/src/letting-in/make-keys.ts`.
   It writes the pair of keys itself, mode 0600: the signing key into `/etc/leitbild/host.env`, read by `leitbild-host`
   alone, and the checking key into `/etc/leitbild/sessions.env`, read by `leitbild-sessions`. It shows no key, only the
   two paths, and changes nothing where one of the files is there already.
3. Release with `--install`. It writes `platform.env` and the units of all services anew from the release, puts the new unit in,
   starts it, and sends the Host a message as a visitor would. Where one of these fails, the release is taken back
   and the unit is removed. That visitor leaves nothing on the server: no session is started, and a name is not written down.

Without `sessions.env`, a release leaves the service out and is as it was. Once the unit is there, every release restarts it:
each running session is written down and rests, for which it has at most 90 seconds (`TimeoutStopSec`), and goes on when a page
looks at it again. The Host waits for none of this.

Going back to a release that knows no rights of sessions (`rights/` in its data) by turning the link alone opens every closed session to whoever
has its address, brings back what a person laid in the bin, and deletes for good what has rested for more than seven days: what lies in the bin for
that reason, and a session that opens on a later day. So a person does it in this order, on the owner's word:

1. Stop `leitbild-sessions`, then `ssh <server> 'bash -s -- away' < apps/leitbild/deploy/sessions-aside.sh`. It lays every session that is closed, has a
   link of its own or lies in the bin aside. Until they are home they are not there, for anybody. All others go on, and count seven days from now.
2. Turn the link to the older release and restart the services.
3. Once a release that knows the rights is live again: stop `leitbild-sessions`, the same with `home`, start it. Not sooner: a release that fails and
   is taken back would open them after all. What lay in the bin goes when its days are over, and they run on meanwhile.

Limits set in `limits.json` do not hold in the older release either: a session that was to rest for longer than seven days is deleted there after seven.

Release 26 (`0439c11bc`) and those before it do not start the server of the sessions while `limits.json` holds one of these names, which came later:
`components`, `far in`, `lines`, `speed`, `text`, `request`, `answer`, `carried`, `requests`, `requests in`, `memory`, `engineHasToBegin`, `engineHas`,
`answerTakes`, `waitsForRoom`, `enginesRequest`, `listed`. Before going back to one of them, keep a copy of the file and take these names out of it.

Release 27 (`a6d6fdee9`) knows all of these, but not `heldFor`: before going back to it, take that name out in the same way. It does not open a
session begun in a later release either, nor one that was given new units or calls there: their definitions hold words it does not know. It leaves
their files as they are, and they open again once the later release is live again.

A release reads `limits.json` with its own program before anything stops, and ends there, with nothing changed, where the file does not hold in it.
To read it yourself after a change, on the server and before the restart that makes it hold:
`cd /opt/leitbild/current/apps/world && sudo -u leitbild /opt/leitbild/runtime/bun run src/session-server/check-limits.ts /var/lib/leitbild/sessions`.
`memory` is compared with the `MemoryMax` of the unit that is installed at that moment: where both are to go up, the unit goes first.

To switch it off: take the key out of `host.env` and `agents.env`, stop and disable the service, remove its unit file and
`sessions.env`, and restart `leitbild-host` and `leitbild-agents`. Its data stays in `/var/lib/leitbild/sessions`.

Asking an AI into a session costs the use of a model, for any visitor who does it. It is off until the owner says otherwise.
To switch it on: `ASK_AIS_IN=yes` in both `host.env` and `agents.env`, the checking key in `agents.env` too (as root:
`{ echo; grep ^LETTING_IN_CHECKING_KEY= /etc/leitbild/sessions.env; } >> /etc/leitbild/agents.env`), and restart `leitbild-host`
and `leitbild-agents`. A release then looks at it as well. Talking with the assistant outside a session is off in the same way,
by `ASK_THE_ASSISTANT=yes` in the same two files; no release looks at that yet.

An AI in a program of its own, which comes for a person with the proof they gave it, finds the four messages as tools at `/mcp`
once `AIS_COME_WITH_TOOLS=yes` stands in `host.env` and `leitbild-host` is restarted. It is off until the owner says otherwise: a new
way in from outside, though what it may do is what `/messages` lets it do already. It costs the use of no model of ours.

**Before `ASK_AIS_IN` is turned on again: a trial with a real model, with the owner's yes for what it costs.** Since 31 December
2026 an AI in a role takes its turns with the code of the assistant's conversations and no longer with that of the Rooms. It is
given its role without the Room's words around it, and only written models have played it since.

The front page leads to the earlier demos until the owner says otherwise. `NEW_FRONT_PAGE=yes` in `host.env`, and a restart of
`leitbild-host`, lead it and the old links to the new pages of the same names (`src/letting-in/front.ts`). The earlier demos stay at
`/?earlier`, and a session that began on the old page opens there. To go back: take the line out and restart. No data changes either way.

Who is responsible for the site is named under "What this site keeps", out of the line `RESPONSIBLE="Kari Nordmann <kari@example.org>"` in
`host.env`, and a restart of `leitbild-host`. The line stands there before signing in is switched on.

Signing in is off until the owner says otherwise. To switch it on: the two lines `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in
`host.env`, which stays 0600, and a restart of `leitbild-host`. At Google the address to come back to is
`https://<the site>/letting-in/back/google`, exactly so. Then press "Sign in" at the top of the list: where something is wrong with it, that page
and the log of the Host say so, and visitors come as before. To switch it off: take the lines out and restart. Whoever signed in stays so
until they sign out. The people lie in `/var/lib/leitbild/host/people.sqlite`, a copy of each day in `copies/` beside it, on the same
disk. `src/letting-in/look-after-people.ts` lists them, stops one, and brings a copy back. It also says who looks after the
site, for good or until a time (`administers <name> [until <time>]`, `administers-no-more <name>`): they see everything on the server on the page `?everything`,
without what is in it, lay it in the bin, and without a time set the limits too, which are then written into `limits.json`. Nobody does until it is said here.

Passkeys are a second way to sign in, beside Google or without it: a device keeps the secret, and the server a public key. To switch
them on: the line `SITE_ADDRESS=https://leitbild.ai` in `host.env`, and a restart of `leitbild-host`. Nothing is registered
anywhere. Then `?account` offers "With this device"; where the line is wrong the log of the Host says so, and Google goes on alone.
To switch them off: take the line out and restart. Whoever has only a passkey stays signed in, and cannot sign in anew until it is
back.

- **The address is for good.** Every passkey belongs to the name in that line. At another name none of them opens anything, and
  whoever has nothing else has lost their account. So the address `leitbild.ai` must be kept. Before a move to another one, read
  "related origins" in the standard (Web Authentication, 5.11): the old address then has to go on serving a file that names the new
  one, and nothing for that is built.
- **Nobody can give an account back** whose ways of signing in are all lost: the server does not know who anybody is. The page says
  so before the first sign-in, and asks for a second way.
- **How many accounts only a passkey opens** is told to whoever looks after the site under "All limits", and by
  `look-after-people.ts list`. `PASSKEY_ACCOUNTS=<number>` stops new ones past that number. It is off: a program that makes accounts
  can fill any number, and then keeps people out.
- **After `bring-back`** a passkey or a Google account that somebody took off since that copy lets in again, as a lost phone or a
  stolen computer would. The script says so: ask people to look at their ways of signing in, under "Your account".
- **An older release, from before passkeys, can be put back.** It opens the file, and everybody with Google signs in as before.
  Whoever has only a passkey stays signed in, and cannot sign in anew until the newer release is back. In the older release deleting
  an account asks for no new sign-in.

Once somebody has signed in, no release from before signing in is to be put back: it knows nothing of the file, so every cookie
from before an account was made counts again, also that of an account that was stopped or deleted.
