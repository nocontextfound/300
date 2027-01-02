<img src="site/img/icon.png" width="96" alt="A purple road sign that says 300">

# 300 Multiple Choices

Turn any text into a real, legal chess game, and back. Try it: **[300.heyalex.dev](https://300.heyalex.dev)**

![A text box, and next to it a chess board that shows all possible moves and the one the text picked](site/img/share.png)

Type, and the board follows. Send someone the game or the link, and they get your text back. The page runs in your browser: no account, no trackers, and nothing you write there is sent anywhere.

## How a move says something

In a chess position there are, say, 31 moves you could make. Choosing one of them says a number from 0 to 30. The text becomes a big number, and every move takes the next piece of it. Whoever reads the game sees the same positions, so they get the same number, and the text.

- **Size.** One or two characters for each move of White and Black. Longer texts are squeezed first. After 100 moves the players agree to a draw, and the text goes on in a new game. 50,000 characters is the most.
- **Files.** Games are saved as PGN, which chess programs use. One file holds as many notes as you like.
- **Mistakes.** A checksum notices changed, missing or ordinary games. It says so instead of giving you the wrong text.
- **It hides a text, it doesn't lock it.** This is not encryption. Anyone with this page can read a game.

## API

```sh
curl https://300.heyalex.dev/api/write -d "Meet me at noon." > note.pgn
curl https://300.heyalex.dev/api/read --data-binary @note.pgn
```

It takes JSON too, needs no key, and is described at [300.heyalex.dev/api](https://300.heyalex.dev/api).

## The code

No framework and no build. The site is the folder `site`.

| File | What it does |
|---|---|
| `site/translate.js` | Text to games and back, PGN files, links |
| `site/rules.js` | The rules of chess |
| `site/ui.js` | The pixel pieces and the board |
| `site/app.js` | The page: writing, playing, saving |
| `api/worker.js` | The API, a Cloudflare Worker |

```sh
npm install      # only for the click-through
npm test         # the rules, the translator and the API
npm run check    # clicks through the site in Chrome, on a Mac
```

The rules are checked against published move counts. `frozen.pgn` is a game that must stay readable: the order of the moves, when a game ends, and the bytes in `translate.js` can never change, or people lose their notes.

Made by [No Context](https://github.com/nocontextfound), which names its apps after error messages.

## License

[MIT](LICENSE). Use it for whatever you like.
