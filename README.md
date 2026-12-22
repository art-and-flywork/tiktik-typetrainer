# tiktik

Proof of concept for a typing trainer. The cursor stays fixed in the center of the screen
and the text is one long line of random words that scrolls from right to left underneath it
as you type.

## Run locally

```bash
npm install
npm run dev
```

Then open http://localhost:5173 and start typing. Backspace corrects the previous character,
Esc opens a summary of the run.

## Features

- Fixed cursor with one long line of words scrolling underneath, with eased motion
- Live WPM graph under the text with a range that follows your own speed, error and correction markers
- Rolling WPM (last 10 s) and accuracy (last 100 keys)
- Adaptive word choice: weak letters, letter pairs and fingers are practiced more, mixed with strong ones
- Profiles per keyboard: standard, split, Sofle or Corne, with QWERTY, AZERTY, QWERTZ, Colemak or Dvorak; progress saved in the browser
- Languages: English, Dutch, French, Spanish and German, for both the practice words and the interface
- Helpers: line-drawn hands or a keyboard map showing the finger to use next
- Run summary (Esc) with an overview chart and insights per hand, finger and rhythm

## Stack

- Vite + TypeScript, no framework
- Plain CSS with design tokens (`src/styles/tokens.css`)

## License

Copyright (C) 2026 Art and Flywork

tiktik is free software: you can redistribute it and/or modify it under the terms of the GNU Affero General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version. If you run a modified version on a server, you must offer its source code to its users. See [LICENSE](LICENSE).
