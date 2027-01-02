<script lang="ts">
  import { writeAddress } from './address.ts'
  import type { Me } from './account.ts'

  /** What this site keeps of whoever comes, in plain words. It says what the programs do: whoever changes them changes it. */
  const { me }: { readonly me: Me | undefined } = $props()
  const services = $derived((me?.['sign in with'] ?? []).map(({ called }) => called).join(' or '))
</script>

<main>
  <h1>What this site keeps</h1>
  {#if me?.responsible !== undefined}<p>Responsible for this site is {me.responsible.called}. Write to <a href="mailto:{me.responsible.address}">{me.responsible.address}</a> with any question about what is kept here, or to have it deleted.</p>{/if}
  <h2>Of everybody</h2>
  <p>Your browser gets a name made of chance, in a cookie that no other site can read. By it the site knows that you are the same visitor when you come again. It is not used to follow you anywhere, and there is no advertising here.</p>
  <p>Under that name stand the sessions you start, the roles you take, what you request and say in them, and what you keep. Others in a session see what you do there, and the name you give yourself if you give one. What you no longer need you lay in the bin: <a href={writeAddress({ mine: true })}>All of yours</a>.</p>
  <p>If you are in a group, it is kept that you are in it and what you call yourself. Whoever is in charge of the group sees both, and so does whoever looks after this site. The others in it see only who is in charge and how many you are.</p>
  <p>Whoever looks after this site sees of everything on it the name, the size, when it was last used and who it is of, and can lay it in the bin. What is in a session or in something kept is not shown to them there. A session that is open to everybody with its address is open to them as well.</p>
  <p>What you say to the assistant, and what it looks at to answer you, goes to the company that runs its language model. The talk is kept here until you end it. Tell it nothing that has to stay secret.</p>
  <h2>If you sign in</h2>
  <p>{services === '' ? 'Where one can sign in with an account of another site, that site' : services} tells this site who you are. Of its answer one number is kept, by which you are known again. Your name, your address and your picture there are not read and not kept. That site learns that you signed in here, and not what you do here.</p>
  {#if me?.['with a passkey']}<p>If you sign in with a passkey, no other site learns of it. Kept here are the number of the passkey, its public key, which opens nothing, and when it was made. What opens it, your finger, face or PIN, stays on your device, and so does what your device calls it. It is not kept which device or browser it was.</p>{/if}
  <p>Kept besides are the name you give yourself, the day you first signed in, and until when each of your browsers is signed in. Copies of this are made each day and held for some days, as <a href={writeAddress({ limits: true })}>the limits</a> say.</p>
  <h2>If you want it gone</h2>
  <p>Without signing in: lay in the bin what is yours, then press “Forget me in this browser” under <a href={writeAddress({ mine: true })}>All of yours</a>, and nobody can be known by that name again. If you signed in: under <a href={writeAddress({ account: true })}>your account</a> you delete it, with all that is yours alone. In sessions of others what you did stays written, and what you called yourself may stay where somebody let you in by name. It is then still in the copies until the last of them is old.</p>
</main>

<style>main { display: grid; align-content: start; gap: 12px; width: 100%; max-width: 760px; margin: 0 auto; padding: 32px 16px 48px; } h2 { margin-top: 14px; }</style>
