# PaperChess

Plain chess for e-readers, made for the Kindle's own browser. After the first visit it works without internet.

- Play bots from about 500 to 2300 Elo, a coach that follows your level, or a friend on the same device
- Review a finished game, and see an Elo estimated from your results and your moves
- 4,539 puzzles that follow your level

Everything runs on the device: there is no account, no server and no tracking.

## How it works

Plain HTML, CSS and JavaScript, with no build step. Serve the folder with any web server.

- `js/` is the app. `rules.js` holds the rules of chess, `play.js` a game, `screen.js` what is shown.
- `engine/` holds [Maia](https://github.com/CSSLab/maia-chess), which plays like people do, and [Lozza](https://github.com/op12no2/lozza), which looks for the best move. Kindles offer neither WebAssembly nor compiled JavaScript, so both are prepared to do as little work as possible.
- `tools/` makes the engine, piece and puzzle files. After any change run `node tools/make-sw.js`, so that saved copies update.

GPL-3.0. See `licences/` for the engines, pieces and puzzles.
