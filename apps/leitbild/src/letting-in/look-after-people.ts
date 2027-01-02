// For whoever looks after the site: who signed in here, and what to do where something is wrong. On the server, as the user of the Host:
//
//   sudo -u leitbild /opt/leitbild/runtime/bun look-after-people.ts /var/lib/leitbild/host list
//   … stop <name>          the person comes no more, from no browser, nor do their AIs, within seconds. What is theirs stays
//   … let-in <name>        they may sign in again
//   … administers <name> [until 2027-02-01T16:00:00Z]   from their next message on they see everything on the site and clear it away, without what is in it. With no
//                          time they end for good too, and set its limits
//   … administers-no-more <name>
//   … bring-back <copy>    puts a copy (copies/people-<day>.sqlite) in the place of a file that is damaged or gone. Everybody signs in anew. Then restart the
//                          Host. A file that can be read is not replaced: lay it aside first. Whoever signed in for the first time after that day gets a new
//                          name, and whoever deleted their account after it is there again. A way of signing in that somebody took off after it is there
//                          again too, and lets in whoever has it: a lost phone, a stolen computer. They have to be told

import { COPYFILE_EXCL } from 'node:constants'
import { copyFileSync, existsSync, renameSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { openPeople } from './people.ts'

const HOW = 'say <folder of the Host> and: list, stop <name>, let-in <name>, administers <name> [until <time>], administers-no-more <name>, or bring-back <copy>'
const isWhole = (file: string): boolean => { try { openPeople(file).close(); return true } catch { return false } }
const bringsBack = (file: string, copy: string, now: number): readonly string[] => {
  if (!existsSync(copy) || !isWhole(copy)) throw new Error(`${copy} is not there or is no such copy`)
  if (existsSync(file) && isWhole(file)) throw new Error(`${file} can be read, so it is not replaced: lay it aside first`)
  // What stands beside it belongs to it, and would be read into the copy.
  const aside = ['', '-wal', '-shm'].filter(end => existsSync(file + end)).map(end => { const to = `${file}.damaged-${now}${end}`; renameSync(file + end, to); return `laid aside: ${to}` })
  copyFileSync(copy, file, COPYFILE_EXCL)
  const people = openPeople(file)
  try { people.endsEverySignIn() } finally { people.close() }
  return [...aside, `brought back: ${copy}`,
    'Tell everybody: a way of signing in that somebody took off since that copy is there again, and so is an account that was deleted since. Ask people to look at their ways of signing in, under "Your account", and to take off again what is not theirs any more.', 'Everybody signs in anew. Restart the Host now.']
}

export const looksAfter = ([home, does, ...rest]: readonly string[], now = Date.now()): readonly string[] => {
  // A name has a blank in it.
  const what = rest.length === 0 ? undefined : rest.join(' ')
  if (home === undefined || does === undefined || (does !== 'list' && what === undefined)) throw new Error(HOW)
  const file = join(resolve(home), 'people.sqlite')
  if (does === 'bring-back') return bringsBack(file, resolve(what!), now)
  const [, whom = '', time] = /^(.*?)(?: until (\S+))?$/.exec(what ?? '') ?? [], until = time === undefined ? null : Date.parse(time)
  if (!['list', 'stop', 'let-in', 'administers', 'administers-no-more'].includes(does)) throw new Error(HOW)
  if (does === 'administers' && until !== null && !(until > now)) throw new Error(`${time} is no time to come, as 2027-02-01T16:00:00Z`)
  if (!existsSync(file)) throw new Error(`nobody has signed in here yet: there is no ${file}`)
  const people = openPeople(file)
  try {
    if (does === 'list') return [...people.all().map(({ name, called, made, stopped, signed, administers, until }) =>
      [name, called === '' ? '(says no name)' : called, `since ${new Date(made).toISOString().slice(0, 10)}`, `signed in in ${signed} browsers`, ...(stopped === null ? [] : ['STOPPED']), ...(administers === 0 ? [] : [until === null ? 'LOOKS AFTER THE SITE' : `LOOKS AFTER THE SITE until ${new Date(until).toISOString()}`])].join(' · ')), `${people.all().length} in all${people.withPasskeysAlone() === 0 ? '' : `, ${people.withPasskeysAlone()} of them with a passkey alone`}`]
    if (does.startsWith('administers')) {
      if (!people.putsInCharge(does === 'administers' ? whom : what!, does === 'administers' ? until : undefined)) throw new Error(`nobody is named ${does === 'administers' ? whom : what}`)
      return [does === 'administers' ? `${whom} looks after the site${until === null ? '' : ` until ${new Date(until).toISOString()}`}` : `${what} does not look after the site`]
    }
    if (!people.stops(what!, does === 'stop')) throw new Error(`nobody is named ${what}`)
    return [does === 'stop' ? `${what} is stopped` : `${what} may sign in again`]
  } finally { people.close() }
}

if (import.meta.main) try { console.log(looksAfter(process.argv.slice(2)).join('\n')) } catch (failure) { console.error((failure as Error).message); process.exit(1) }
