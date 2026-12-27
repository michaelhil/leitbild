// From which address a request came. A name costs nothing here, since a visitor with no cookie is given a new one: so what one person may
// hold of this server is counted by address.
//
// The front of the site runs on the same machine, and says in `x-forwarded-for` who asked it. Only what comes from this machine is
// believed, and of that only the last address: the front wrote it, and what stands before it is the visitor's own word. Whoever reaches
// the Host with no front between is the address of the socket.

import { isIP } from 'node:net'

const isHere = (address: string): boolean => address === '::1' || /^(::ffff:)?127\./i.test(address)

/** What is counted as one. Of IPv6 the first half: the rest is free for whoever has it, and would be a new address each time. */
const counted = (address: string): string => {
  const plain = address.replace(/%.*$/, '').toLowerCase(), old = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(plain)?.[1]
  if (old !== undefined || isIP(plain) !== 6) return old ?? plain
  const [before = '', after] = plain.split('::'), left = before === '' ? [] : before.split(':'), right = after === undefined || after === '' ? [] : after.split(':')
  const all = [...left, ...Array.from({ length: after === undefined ? 0 : Math.max(0, 8 - left.length - right.length) }, () => '0'), ...right]
  return `${all.slice(0, 4).map(part => Number.parseInt(part, 16).toString(16)).join(':')}::/64`
}

/** `socket`: the address at the other end of the socket. */
export const addressOf = (request: Request, socket: string | undefined): string => {
  if (socket === undefined) return 'unknown'
  const told = isHere(socket) ? request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() : undefined
  return counted(told !== undefined && isIP(told) !== 0 ? told : socket)
}
