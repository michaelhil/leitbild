# Leitfaden

Plays films and tutorials at leitfaden.mightwork.ai, each under a link of its own: with chapters, labels that appear at the right moment, a
question, and links into anything that has an address. It stands alone; it knows Synergon and Leitbild only as addresses.

There is no program and no database behind it: one page and plain files. The plan and its reasons are in the wiki, section
`tutorials-and-demos`.

## For an agent: from a film to a link

1. Let the film kit finish the film. It writes `out/<film>/record.json` beside it: the chapters, the named moments, what is said, a still.
2. `bun tools/leitfaden.ts describe` lists every word a piece may use, how it goes, and an example. Write `piece.json` beside the film's own
   file. Name chapters and moments, never seconds: a film that is cut anew moves them.
3. `check piece.json --films <out>` says what is wrong or doubtful. Put right what is wrong; look at every doubt.
4. `put piece.json --films <out> --to <folder>` and `serve <folder>` show it on this computer. Play it to the end, wide and on a phone's width.
   Press every label; answer the question wrongly twice.
5. `put piece.json --films <out> --live` sends it and says its link. The first time it writes the piece's address into `piece.json`: keep that
   file, for whoever sends the piece again needs it. Every change is a new version under the same link; `<link>@1` still shows the first.

Whoever has a link can see the piece. No edit link, token, customer or brand belongs into it. What `told` holds, the brief and the history,
is not sent.

## The parts

| File | What it does |
| --- | --- |
| `src/form.ts` | The words of a piece in one table, and the reading of it. What Leitfaden does not play it refuses by name. |
| `src/film.ts` | A film's record: names to seconds. |
| `src/course.ts` | The course of a piece without any drawing: which step, what is shown, what a press does. A robot plays it in the tests. |
| `src/page.ts`, `page.css`, `index.html` | Draws it and hands back what was pressed. |
| `src/headers.ts` | What the site says with every answer, and how long a browser may keep what. |
| `tools/store.ts` | Holds the files to what they claim, gives versions, lays a piece out in a folder. |
| `tools/server.ts`, `deploy/` | The way to the server: a release of the page, or a piece. |

## On the server

`/srv/leitfaden/current/site` is the page, `/srv/leitfaden/data` the pieces and their files. Films, captions and pictures are named by their
content and never change; `pieces/<id>/now.json` is the newest version and is written last, in one move. To take a piece away, move its folder out of
`data/pieces`; its files stay until somebody has looked whether another piece shows them.

`bun run release` checks, builds and puts the page live, only from a commit on `main`. The first one sets the site up; a site file that Caddy
does not take is taken back. Pieces are no part of a release.

## Not yet

Ending a film step at a moment of its own (`until`), a voice for what is said on a card, a visitor's progress, previews of a link in a chat, sending by anybody but us, and everything that needs a
running product: tasks, readings, demonstrations, roles and events.
