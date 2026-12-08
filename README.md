# Flicktris

Experiments in touch controls for modern Tetris.

**Play it:** https://nirb8.github.io/flicktris/

## Current prototype: swipe pad and ghost cursor

**Left pad** (left thumb):

| Swipe | Result |
| --- | --- |
| Left | Rotate counterclockwise |
| Right | Rotate clockwise |
| Down | 180° |
| Up | Hold |

The real piece and its usual ghost (a colored outline) are always visible.

**Board** (right thumb):

- **Press and drag:** a floating piece follows your finger, and a white-outlined ghost shows where it will land. Release to hard drop.
- **Tap:** hard drops after a quarter second, the wait for a possible second tap.
- **Double tap and hold (unity mode):** the real piece moves toward the floating piece, one left, right or down step at a time, for tucks and spins. Rotate on the pad while holding to spin; the piece stays put until your finger moves again. Release to drop.
- **Cancel:** drag off the play area (onto the pad or the top bar) and release.

## Rules

SRS rotation and wall kicks (SRS+ kicks for 180°), 7-bag randomizer, hold, five previews, no gravity.

## Earlier prototypes

- [v1: flick keys](https://nirb8.github.io/flicktris/archive/v1-flick-keys/) ([source](archive/v1-flick-keys/))

## Hosting

GitHub Pages, deployed from `main` at the root. There is no build step; to run locally, open `index.html` in a browser.
