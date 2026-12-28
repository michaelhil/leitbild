// Makes the pair of keys, once for a site, and writes both as text: `bun apps/leitbild/src/letting-in/make-keys.ts`.
// They are given to the two programs in their environment at start, and are never written into the repository.

export const makeKeys = async (): Promise<{ readonly signing: string; readonly checking: string }> => {
  const pair = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']) as CryptoKeyPair
  const { d, x } = await crypto.subtle.exportKey('jwk', pair.privateKey)
  return { signing: `${d}.${x}`, checking: x! }
}

if (import.meta.main) {
  const { signing, checking } = await makeKeys()
  // Each remark on a line of its own: behind a key it would be read as part of it.
  console.log(`# The Host alone:\nLETTING_IN_SIGNING_KEY=${signing}\n# The server of the sessions:\nLETTING_IN_CHECKING_KEY=${checking}`)
}
