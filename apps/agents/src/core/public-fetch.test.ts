import { afterEach, expect, spyOn, test } from 'bun:test'
import dns from 'node:dns/promises'
import { fetchPublic, isPublicAddress } from './public-fetch.ts'

const restores: Array<() => void> = []
afterEach(() => { for (const restore of restores.splice(0)) restore() })
const names = (table: Record<string, string[]>) => {
  const spy = spyOn(dns, 'lookup').mockImplementation((async (host: string) => (table[host] ?? []).map(address => ({ address, family: address.includes(':') ? 6 : 4 }))) as never)
  restores.push(() => spy.mockRestore())
}
const answers = (answer: (url: string) => Response) => {
  const asked: string[] = []
  const spy = spyOn(globalThis, 'fetch').mockImplementation((async (url: string) => { asked.push(url); return answer(url) }) as never)
  restores.push(() => spy.mockRestore())
  return asked
}

test('only addresses on the public Internet count as public', () => {
  for (const address of ['93.184.215.14', '1.1.1.1', '2606:4700:4700::1111']) expect([address, isPublicAddress(address)]).toEqual([address, true])
  for (const address of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '255.255.255.255',
    '::1', '::', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1', '::ffff:7f00:1', '64:ff9b::7f00:1', '2002:7f00:1::', '2001:db8::1', 'localhost', '']) expect([address, isPublicAddress(address)]).toEqual([address, false])
})

test('the server itself and its neighbours are never asked, however the address is written', async () => {
  names({ 'inside.example': ['10.0.0.5'], 'both.example': ['93.184.215.14', '127.0.0.1'], localhost: ['127.0.0.1'] })
  const asked = answers(() => new Response('secret'))
  for (const url of ['http://127.0.0.1:3100/api/workspaces', 'http://2130706433/', 'http://0x7f.1/', 'http://[::1]:3000/', 'http://[::ffff:127.0.0.1]/', 'http://localhost:3100/',
    'http://inside.example/', 'http://both.example/', 'http://unknown.example/', 'http://169.254.169.254/latest/meta-data', 'file:///etc/passwd']) {
    expect(fetchPublic(url, {}, 1000)).rejects.toThrow()
  }
  await Bun.sleep(0)
  expect(asked).toEqual([])
})

test('a redirect is followed on the public Internet and refused into the house', async () => {
  names({ 'a.example': ['93.184.215.14'], 'b.example': ['1.1.1.1'] })
  const asked = answers(url => url === 'http://a.example/' ? new Response(null, { status: 302, headers: { location: 'http://b.example/page' } })
    : url === 'http://b.example/page' ? new Response('hello') : url === 'http://b.example/in' ? new Response(null, { status: 307, headers: { location: 'http://127.0.0.1:3100/' } })
      : new Response(null, { status: 302, headers: { location: '/again' } }))
  expect(await (await fetchPublic('http://a.example/', {}, 1000)).text()).toBe('hello')
  expect(fetchPublic('http://b.example/in', {}, 1000)).rejects.toThrow('not on the public Internet')
  await Bun.sleep(0)
  await expect(fetchPublic('http://b.example/again', {}, 1000)).rejects.toThrow('redirects')
  expect(asked.some(url => url.includes('127.0.0.1'))).toBe(false)
})
