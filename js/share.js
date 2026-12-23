/* A position as FEN and a game as PGN, each as text and as a QR code to scan with a phone. */
var Share = (function () {
  'use strict';
  var what = 'fen', how = 'text';

  function sans(g) {
    return g.data.moves.map(function (s, n) { var p = g.line[n]; return Rules.san(p, Rules.parse(s), Rules.moves(p)); });
  }

  function pgn(g) {
    var d = g.data, day = new Date(d.id || Date.now()), bot = d.kind === 'coach' ? 'Coach ' + d.level : 'Bot ' + d.level, white = 'White', black = 'Black';
    var result = !d.how ? '*' : d.result > 0 ? '1-0' : d.result < 0 ? '0-1' : '1/2-1/2', text = '', line = '';
    function two(n) { return (n < 10 ? '0' : '') + n; }
    function tag(name, value) { return '[' + name + ' "' + value + '"]\n'; }
    if (d.kind !== 'two') { white = d.side > 0 ? 'Player' : bot; black = d.side > 0 ? bot : 'Player'; }
    sans(g).map(function (s, n) { return (n % 2 ? '' : n / 2 + 1 + '. ') + s; }).concat(result).join(' ').split(' ').forEach(function (w) {
      if (line && line.length + w.length > 78) { text += line + '\n'; line = ''; }
      line += (line ? ' ' : '') + w;
    });
    return tag('Event', 'PaperChess') + tag('Site', '?') + tag('Date', [day.getFullYear(), two(day.getMonth() + 1), two(day.getDate())].join('.')) + tag('Round', '-') +
      tag('White', white) + tag('Black', black) + tag('Result', result) + '\n' + text + line;
  }

  function link(pos, g) {
    return 'https://lichess.org/analysis/' + (what === 'fen' ? 'standard/' + Rules.toFen(pos).replace(/ /g, '_') : 'pgn/' + sans(g).join('_').replace(/[+#]/g, ''));
  }

  /* Drawn on c in whole screen dots, so that the edges stay sharp, and at most room wide. */
  function draw(c, code, room) {
    var dots = window.devicePixelRatio || 1, wide = Math.min(document.documentElement.clientWidth - 56, room, 480);
    var all = code.size + 8, each = Math.max(1, Math.floor(wide * dots / all)), pen, r, col;
    c.width = c.height = all * each;
    c.style.width = c.style.height = all * each / dots + 'px';
    pen = c.getContext('2d');
    pen.fillStyle = '#fff';
    pen.fillRect(0, 0, c.width, c.height);
    pen.fillStyle = '#000';
    for (r = 0; r < code.size; r++) { for (col = 0; col < code.size; col++) { if (code.dark[r * code.size + col]) { pen.fillRect((col + 4) * each, (r + 4) * each, each, each); } } }
  }

  /* pos: the position on the board. g: the game, or null for a puzzle. back: where the person came from. */
  function open(pos, g, back) {
    var text, code, words = null, canvas = document.createElement('canvas');
    if (!g || !g.data.moves.length) { what = 'fen'; }
    text = what === 'fen' ? Rules.toFen(pos) : pgn(g);
    code = QR.make(how === 'text' ? text : link(pos, g));
    canvas.className = 'code';
    canvas.height = 0;
    /* A game is too long to print beside a code that can still be scanned, all on one screen. */
    if (what === 'fen') {
      words = document.createElement('p');
      words.className = 'long';
      words.textContent = text;
    }
    function choose(value, list, set) { return { value: value, choices: list, pick: function (v) { set(v); open(pos, g, back); } }; }
    Screen.page([
      { title: g ? 'FEN and PGN' : 'FEN' },
      g && g.data.moves.length ? choose(what, [{ name: 'Position (FEN)', value: 'fen' }, { name: 'Game (PGN)', value: 'pgn' }], function (v) { what = v; }) : null,
      choose(how, [{ name: 'Plain text', value: 'text' }, { name: 'Lichess link', value: 'link' }], function (v) { how = v; }),
      code ? { element: canvas } : { text: 'This game is too long for a QR code.' },
      words ? { element: words } : null,
      { row: 'Back', go: back }
    ]);
    if (code) { draw(canvas, code, Screen.left()); }
  }

  return { open: open, pgn: pgn };
})();
