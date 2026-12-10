# Flicktris

Experiments in touch controls for modern Tetris.

**Play it:** https://nirb8.github.io/flicktris/

## Current prototype: swipe pad and ghost cursor

The real piece and its usual ghost (a colored outline) are always visible.

**First finger** on the board:

- **Press and drag:** a floating piece follows your finger, the real piece follows it sideways, and a white-outlined ghost shows where it will land. Release to hard drop. A tap drops right away.
- **Cancel:** drag up above the field and release.
- **Release guard:** a finger often slides a little as it lifts off. On release, the piece drops where your finger was 80 ms earlier, so that slide can't misdrop it. Releasing above the field still cancels.

**Second finger**, anywhere, while the first is down:

| Gesture | Result |
| --- | --- |
| Swipe left | Rotate counterclockwise |
| Swipe right | Rotate clockwise |
| Swipe down | 180° |
| Swipe up | Hold |
| Hold down | Soft drop |

**Undo:** the button under the counts takes back the last piece placed, including a hold made since, and restores the queue. It then needs 15 seconds to recharge. It also works after a game over.

**Soft drop:** while a second finger is held down without swiping, the real piece falls at the soft drop speed (9 blocks per second by default), with or without gravity. Lifting it, or turning it into a swipe, goes back to normal gravity. The first finger still moves the piece sideways, so drop it under an overhang and slide it in for a tuck. A third finger can swipe to rotate while the second keeps soft dropping. Release the first finger to hard drop from where the piece is. Once soft dropped, a piece waits twice as long (one second) before it locks.

## Menu

The ☰ button at the top right opens the menu. Settings are saved in the browser.

- **Restart**
- **Gravity** (on by default) and **Speed** (blocks per second, default 1): the piece falls and locks after resting half a second. The game pauses while the menu is open.
- **Release guard** (milliseconds, default 80, 0 to turn it off): how much finger movement just before a release is ignored.
- **Soft drop** speed (blocks per second, default 9). Without gravity, a soft-dropped piece doesn't lock until you release.
- **Haptics** are turned off for now by the `HAPTICS` feature flag at the top of `app.js`, so the menu does not show them. iOS Safari only gives a haptic when a real finger flips a switch, never from code. With the flag on, there is one checkbox each for a piece placed, a piece moved (light) and lines cleared (heavy). Android vibrates, and iOS gets a tick from a hidden switch, if that version allows it. The menu also shows a real switch and a "Test from code" button, to check which works.
- **Board bounce** and **Intensity** (0 to 100): the board dips and returns when a piece is placed, up to two blocks at 100.

## Clears

A line clear or a spin pops up its name across the top of the board, rising and fading: single, double, triple, quad, T-spin (and mini), a spin by another piece that rotated in and is stuck there, and perfect clear. A spin only counts if the piece rotated last and has not moved since, so a spin needs soft drop or gravity to bring the piece down first.

Clears also set off explosions from the cleared rows, in the colors of the blocks: 3, 6, 10 or 16 for one to four lines, doubled for a T-spin.

## Score

Score counts the attack sent, the lines a modern versus game would send to an opponent. It follows the guideline table, with TETR.IO's all-spin and back-to-back surge:

| Clear | Sent |
| --- | --- |
| Single / double / triple / quad | 0 / 1 / 2 / 4 |
| T-spin mini single / mini double, and any other piece's spin (all-spin) | 0 / 1 (a triple scores as a plain triple) |
| T-spin single / double / triple | 2 / 4 / 6 |
| Back-to-back (B2B) | +1 |
| Surge: a B2B chain of ×4 or more breaking | + the chain length |
| Combo 1, 2, 3, 4 ... | +0, 1, 1, 2, 2, 3, 3, 4, 4, 4, then 5 |
| Perfect clear | +10 |

A quad or a spin by any piece that clears lines is a difficult clear. Two difficult clears in a row, with no other line clears between them, are back-to-back. A placement that clears nothing keeps the chain going; any other line clear breaks it. If the chain had reached B2B ×4 or more, the clear that breaks it surges, adding the chain length (the ×n) to what it sends. A combo is each clear in a row after the first, and a placement that clears nothing ends it. Under the score, B2B ×n shows the current chain at all times, in gold once breaking it would surge. The clear text shows B2B (×n for a longer chain), the combo, any surge and the lines sent. Undo puts the score back too. There is no garbage multiplier, since the game is single player.

Below those, PPS is pieces placed per second of play. Its clock starts at the first touch of a game, or when gravity first moves a piece, and stops while the menu is open and once the game ends. Undo takes the piece back but not the time.

## Rules

SRS rotation and wall kicks (SRS+ kicks for 180°), 7-bag randomizer, hold, five previews, gravity (can be turned off in the menu).

## Credits

The explosion animations are the default "Particles" preset of [vscode-power-mode](https://github.com/hoovercj/vscode-power-mode) by Cody Hoover (MIT, see `assets/LICENSE-vscode-power-mode.txt`), whose GIFs are credited there to @darkvertex. `assets/explosions.png` is those ten GIFs, scaled down and packed into one image.

## Earlier prototypes

- [v1: flick keys](https://nirb8.github.io/flicktris/archive/v1-flick-keys/) ([source](archive/v1-flick-keys/))

## Hosting

GitHub Pages, deployed from `main` at the root. There is no build step; to run locally, open `index.html` in a browser.
