// The installed proxy serves index.html at / and /components/. The page at / with ?scene= opens the room editor
// (scene-address.ts); / alone is the homepage, which loads its own small script.
// The page loads this file as /release-entry.js?v=<release>; the same tag goes on every script and
// stylesheet it loads, so a browser never runs a mix of an old and a new release.
const v = new URL(import.meta.url).search;

// Is this page of the live release? The page names its release (a meta tag, tools/room-dist.ts) and the server its own
// (/api/health, never cached). A browser asks for the page anew on an ordinary visit, but may show a kept copy when it
// restores a tab or goes back. Such a page loads itself again before the app starts, once per release: while a deploy
// switches, page and server may differ for a moment, and that must not loop. No answer within 2 s: the app starts.
const here = document.querySelector('meta[name="synergon-release"]')?.content, KEY = 'synergon.release.reloaded';
async function outdated(health) {
  if (!here) return false;
  const answer = health.then(r => r.ok ? r.clone().json() : null).catch(() => null);
  const live = (await Promise.race([answer, new Promise(go => setTimeout(go, 2000, null))]))?.revision;
  if (!live || live === here) return false;
  try {
    if (sessionStorage.getItem(KEY) === live) return false;
    sessionStorage.setItem(KEY, live);
    return sessionStorage.getItem(KEY) === live;
  } catch { return false; }      // without storage nothing would stop a loop
}
const ask = () => fetch('/api/health', { cache: 'no-store' });
// a page the browser kept whole and shows again (back, forward)
addEventListener('pageshow', async e => { if (e.persisted && await outdated(ask())) location.reload(); });

if (here && await outdated(window.__synergonEarly?.get('/api/health') ?? ask())) {
  location.reload();
  await new Promise(() => {});   // the old app does not start
}
const scene = location.pathname === '/' && new URLSearchParams(location.search).has('scene');
if (scene) {
  for (const href of ['/room.css', '/room-view.css']) {
    const link = document.createElement('link');
    link.rel = 'stylesheet'; link.href = href + v; document.head.append(link);
  }
  const { startRoomApp } = await import('/room-entry.js' + v);
  await startRoomApp();
}
if (location.pathname === '/components/') {
  for (const href of ['/room.css', '/component.css']) {
    const link = document.createElement('link');
    link.rel = 'stylesheet'; link.href = href + v; document.head.append(link);
  }
  await (await import('/component-app.js' + v)).startComponentApp();
}
if (location.pathname === '/' && !scene) await import('/home.js' + v);
