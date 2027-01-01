---
title: How finely the driving page draws
tldr: The page of a driven machine draws a coarser picture by itself where the computer is slow, and a plainer ground where the browser draws without a graphics card. A line under the machine's name says so, and one press gives the full picture back. This page says when it acts, what it changes, what was measured, and where it lives.
status: living
updated: 2026-12-31
tags: [viewer, driving, performance, limits]
---

# How finely the driving page draws

## TL;DR

- **Why:** the owner drove the golf cart in a browser window that drew without the graphics card. A picture took about 180 ms there, so five or six came each second. On the card the same picture takes 2 to 3 ms.
- **Coarser by itself:** where fewer than 28 pictures a second come, the page draws fewer points and the browser stretches the picture. This holds for every machine that is driven.
- **Plainer without a card:** the ground is read less sharply, the shadow map has half the length and the far wood fewer branches. On the golf cart's course, grass and path also read their tiles fewer times, and the outermost tufts are left out.
- **Always said, always a choice:** a line under the machine's name says what is done, and its button gives the full picture. The browser remembers the choice for every machine.

## What a person sees

| Where | Line | Button |
|---|---|---|
| A graphics card, quick enough | nothing | |
| A graphics card, too slow | "Drawn coarser, so that it moves smoothly." | Full picture |
| No graphics card | "This browser draws without the graphics card, so the picture is plainer" (and coarser, if it is) | Full picture |
| Full picture chosen, and slow | "The full picture is slow here.", or that there is no graphics card | Make it quicker |

A drive goes on by at most a tenth of a second from one picture to the next, so with fewer than ten pictures a second it falls behind the clock. The line then adds: "The drive runs slower than life."

The same choice stands in the panel behind the machine's name: "Where the picture is slow", Coarser or In full.

## When it acts

- **It judges** by the middle one of at least 8 pictures over at least 1.2 seconds, or of 3 where those already took 3 seconds. The first pictures after a start, a pause or a change do not count, nor does a page that nobody looks at.
- **Coarser:** in one step, to 80, 64 or 50 % of the length and height, as far as it takes. The last is a quarter of the points.
- **Back again** if the coarser picture is hardly quicker: then something other than the points is slow.
- **Finer** after five judgements in a row with more than 50 pictures a second. A size that proved too slow is not tried again until the window changes its size.
- **Whether a card draws** is told by the name that the browser gives to what draws. There is no other sign. The name stays on the page and is sent nowhere.

One limit is older and holds in the full picture too: a picture has at most 2.4 million points, however fine the screen.

## What was measured

On 31 December 2026, on the house's Windows PC, 1280 by 800, W held, from the driver's seat. "Without a card" is Chrome told to draw by the processor, as the owner's window did.

| | Pictures a second | One picture | Drawn at |
|---|---|---|---|
| Golf cart without a card, before | 3.5 | 278 ms | 1280 × 800 |
| Golf cart without a card, now | 16 | 55 ms | 640 × 400 |
| Patrol car without a card, now | 31.5 | 33 ms | 819 × 512 |
| Golf cart with an RTX 4090, before and now | 200, all the browser asked for | 2 to 3 ms | 1280 × 800 |

The plainer yard alone, at the full size, takes 180 ms instead of 260 for the golf cart and 72 instead of 91 for the patrol car. Other sessions used the PC at the same time, so the numbers are rough.

Not measured: a telephone, a weak graphics chip, and other processors that draw. With another one (SwiftShader) the live page came to 1 picture a second before this change.

## Where it lives

| What | File |
|---|---|
| When it is drawn coarser or finer, what counts as no card, and the words of the line | `viewer/src/drive-pace.ts`, with its test beside it |
| The choice, kept by the browser, and its row in the panel, which is there before the 3D stage is | `viewer/src/drive-picture.ts` |
| The line, and the size of the picture | `viewer/src/drive-stage.ts`, `viewer/src/drive.css` |
| The plainer yard | `Ground.plainly` and `Around.plainly` in `viewer/src/drive-look.ts`, `READS` in `viewer/src/drive-course.ts` |
