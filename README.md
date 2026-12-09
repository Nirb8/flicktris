# Flicktris

Experiments in touch controls for modern Tetris.

**Play it:** https://nirb8.github.io/flicktris/

## Current prototype: swipe pad and ghost cursor

**Right pad** (right thumb):

| Swipe | Result |
| --- | --- |
| Left | Rotate counterclockwise |
| Right | Rotate clockwise |
| Down | 180° |

The real piece and its usual ghost (a colored outline) are always visible.

**Board** (left thumb):

- **Press and drag:** a floating piece follows your finger, the real piece follows it sideways, and a white-outlined ghost shows where it will land. Release to hard drop. A tap drops right away.
- **Hold:** flick up on the board, a quick upward swipe.
- **Unity mode:** while holding the board, tap the pad. The real piece now moves toward the floating piece in both directions, one left, right or down step at a time, for tucks and spins. Swipe the pad to spin; the piece stays put until your finger moves again. Tap the pad again to leave unity mode, or release to drop.
- **Cancel:** drag off the play area (onto the pad or the top bar) and release.

## Rules

SRS rotation and wall kicks (SRS+ kicks for 180°), 7-bag randomizer, hold, five previews, no gravity.

## Earlier prototypes

- [v1: flick keys](https://nirb8.github.io/flicktris/archive/v1-flick-keys/) ([source](archive/v1-flick-keys/))

## Hosting

GitHub Pages, deployed from `main` at the root. There is no build step; to run locally, open `index.html` in a browser.
