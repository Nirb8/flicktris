# Flicktris

A demo of flick-style Tetris controls, modeled on Japanese flick kana input. One gesture places one piece.

**Play it:** https://nirb8.github.io/flicktris/

## Controls

The nine keys choose the column of the piece's leftmost cell. A key past the last legal column uses the last legal column. Hold to preview the landing spot, release to commit.

| Gesture | Result |
| --- | --- |
| Tap | Hard drop, no rotation |
| Flick right | Clockwise, then hard drop |
| Flick left | Counterclockwise, then hard drop |
| Flick down | 180°, then hard drop |
| Flick up | Cancel |

- **Vertical I, 10th column:** hold key 9 until the ghost moves right.
- **Soft button:** for tucks and spins. Pieces drop without locking. Flicks then rotate in place using wall kicks, tapping another column slides toward it, and tapping where the piece already is locks it.

## Rules

SRS rotation and wall kicks (SRS+ kicks for 180°), 7-bag randomizer, five previews, no gravity, no hold.

## Hosting on GitHub Pages

In the repository, open **Settings → Pages**, choose **Deploy from a branch**, then `main` and `/ (root)`. There is no build step.

To run locally, open `index.html` in a browser.
