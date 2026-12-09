# Flicktris

Experiments in touch controls for modern Tetris.

**Play it:** https://nirb8.github.io/flicktris/

## Current prototype: swipe pad and ghost cursor

The real piece and its usual ghost (a colored outline) are always visible.

**First finger** on the board:

- **Press and drag:** a floating piece follows your finger, the real piece follows it sideways, and a white-outlined ghost shows where it will land. Release to hard drop. A tap drops right away.
- **Cancel:** drag up above the field and release.

**Second finger**, anywhere, while the first is down:

| Gesture | Result |
| --- | --- |
| Swipe left | Rotate counterclockwise |
| Swipe right | Rotate clockwise |
| Swipe down | 180° |
| Swipe up | Hold |
| Tap | Unity mode on or off |

**Undo:** the button under the counts takes back the last piece placed, including a hold made since, and restores the queue. It then needs 15 seconds to recharge. It also works after a game over.

**Unity mode:** the real piece moves toward the floating piece in both directions, one left, right or down step at a time, for tucks and spins. After a spin the piece stays put until your first finger moves again. Release to drop.

## Menu

The ☰ button at the top right opens the menu. Settings are saved in the browser.

- **Restart**
- **Gravity** and **Speed** (blocks per second, default 0.5): the piece falls and locks after resting half a second. The game pauses while the menu is open.
- **Haptics**, one checkbox each for a piece placed, a piece moved (light) and lines cleared (heavy). They play through [bzzz](https://github.com/pavlito/bzzz): vibration on Android, and on iOS 18+ Safari's switch-toggle tick (one tick per pulse, so a bigger clear is more ticks). Ticking a box plays a sample.
- **Board bounce** and **Intensity** (0 to 100): the board dips and returns when a piece is placed, up to two blocks at 100.

## Clears

A line clear or a spin pops up its name across the top of the board, rising and fading: single, double, triple, quad, T-spin (and mini), a spin by another piece that rotated in and is stuck there, and perfect clear. A spin only counts if the piece rotated last and has not moved since, so a spin needs unity mode.

Clears also set off explosions from the cleared rows, in the colors of the blocks: 3, 6, 10 or 16 for one to four lines, doubled for a T-spin.

## Rules

SRS rotation and wall kicks (SRS+ kicks for 180°), 7-bag randomizer, hold, five previews, no gravity.

## Credits

The explosion animations are the default "Particles" preset of [vscode-power-mode](https://github.com/hoovercj/vscode-power-mode) by Cody Hoover (MIT, see `assets/LICENSE-vscode-power-mode.txt`), whose GIFs are credited there to @darkvertex. `assets/explosions.png` is those ten GIFs, scaled down and packed into one image.

Haptics use [bzzz](https://github.com/pavlito/bzzz) by Pavle Lucic (MIT, see `vendor/LICENSE-bzzz.txt`), vendored unmodified as `vendor/bzzz.js`.

## Earlier prototypes

- [v1: flick keys](https://nirb8.github.io/flicktris/archive/v1-flick-keys/) ([source](archive/v1-flick-keys/))

## Hosting

GitHub Pages, deployed from `main` at the root. There is no build step; to run locally, open `index.html` in a browser.
