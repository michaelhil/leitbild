// A page an assistant asks for is fetched from this server, which can also
// reach itself and its neighbours. Only addresses on the public Internet are
// fetched, and every redirect is checked again.
import dns from 'node:dns/promises'
import { BlockList, isIP } from 'node:net'
import { fetchWithTimeout } from './fetch-utils.ts'

const MAX_REDIRECTS = 5

const closed4 = new BlockList()
for (const [net, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) closed4.addSubnet(net, bits, 'ipv4')

// IPv6: only global unicast (2000::/3), without the ranges that carry an IPv4 address or are for documentation.
const global6 = new BlockList(); global6.addSubnet('2000::', 3, 'ipv6')
const closed6 = new BlockList()
for (const [net, bits] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]] as const) closed6.addSubnet(net, bits, 'ipv6')

export const isPublicAddress = (address: string): boolean => {
  const version = isIP(address)
  if (version === 4) return !closed4.check(address, 'ipv4')
  if (version === 6) return global6.check(address, 'ipv6') && !closed6.check(address, 'ipv6')
  return false
}

const requirePublic = async (url: URL): Promise<void> => {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('Only http and https addresses are fetched')
  const host = url.hostname.replace(/^\[|\]$/g, '')
  const addresses = isIP(host) ? [host] : (await dns.lookup(host, { all: true })).map(entry => entry.address)
  if (addresses.length === 0 || !addresses.every(isPublicAddress)) throw new Error('This address is not on the public Internet')
}

export const fetchPublic = async (href: string, init: RequestInit, timeoutMs: number): Promise<Response> => {
  let url = new URL(href)
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    await requirePublic(url)
    const response = await fetchWithTimeout(url.href, { ...init, redirect: 'manual' }, timeoutMs)
    const location = [301, 302, 303, 307, 308].includes(response.status) ? response.headers.get('location') : null
    if (location === null) return response
    await response.body?.cancel()
    url = new URL(location, url)
  }
  throw new Error(`More than ${MAX_REDIRECTS} redirects`)
}
