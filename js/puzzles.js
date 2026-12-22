/* Puzzles near the person's own puzzle rating, from the Lichess puzzle database. */
var Puzzles = (function () {
  'use strict';
  var all = null, me = Store.get('puzzles', { r: 1000, sd: 300, done: 0, recent: [] }), now = null;

  /* Each line: position, moves (the first is the opponent's), rating. Sorted by rating. */
  function load(then) {
    var x;
    if (all) { then(); return; }
    x = new XMLHttpRequest();
    x.open('GET', 'puzzles/puzzles.txt');
    x.onload = function () { all = x.responseText.trim().split('\n'); then(); };
    x.onerror = function () { Screen.page([{ title: 'Puzzles' }, { text: 'The puzzles could not be loaded. They need internet once, until PaperChess is saved on this device.' }, { row: 'Home', go: App.home }]); };
    x.send();
  }

  function rating(i) { return +all[i].split('|')[2]; }

  /* A random one among those close to the rating that has not been seen lately. */
  function pick() {
    var lo = 0, hi = all.length, mid, from, i, tries;
    while (lo < hi) { mid = (lo + hi) >> 1; if (rating(mid) < me.r) { lo = mid + 1; } else { hi = mid; } }
    from = Math.max(0, Math.min(all.length - 160, lo - 100));
    for (tries = 0; tries < 60; tries++) { i = from + Math.floor(Math.random() * 160); if (me.recent.indexOf(i) < 0) { break; } }
    return i;
  }

  function open() { load(function () { if (now && !now.over) { resume(); } else { fresh(); } }); }

  function fresh() {
    var i = pick(), p = all[i].split('|');
    now = { i: i, pos: Rules.fromFen(p[0]), moves: p[1].split(' '), rating: +p[2], at: 0, failed: false, over: false, last: null, text: '' };
    now.side = -now.pos.turn;
    me.recent.push(i);
    if (me.recent.length > 1500) { me.recent.shift(); }
    resume();
  }

  function next() { Screen.refresh(); fresh(); }

  function resume() { Screen.board(); Screen.count(null, null); draw(); if (!now.over && now.at % 2 === 0) { reply(); } }

  function draw(choice) {
    var marks = {}, mine = !now.over && !choice && now.at % 2 === 1;
    if (now.last) { marks[now.last.f] = marks[now.last.t] = 'last'; }
    if (now.hint) { marks[now.hint.f] = 'hint'; }
    Hand.show({ pos: now.pos, legal: mine ? Rules.moves(now.pos) : [], black: now.side < 0, marks: marks, move: move, promote: promote });
    Screen.say(choice ? 'Which piece should the pawn become?' : now.text || (now.side > 0 ? 'White' : 'Black') + ' to move. Find the best move.');
    Screen.row(choice || [['Menu', menu], now.over ? ['Next', next] : now.hint ? ['Show', show] : ['Hint', hint], ['Refresh', Screen.refresh]]);
  }

  function play(s) { now.last = Rules.parse(s); now.pos = Rules.make(now.pos, now.last); now.at++; now.hint = null; }

  function reply() {
    var mine = now;
    setTimeout(function () { if (mine !== now || !Screen.onBoard() || now.at % 2) { return; } play(now.moves[now.at]); draw(); }, 900);
  }

  function promote(found) {
    var c = now.pos.turn > 0 ? 'w' : 'b';
    draw(found.map(function (m) { return [{ piece: c + ' PNBRQK'.charAt(m.p), name: ['', '', 'knight', 'bishop', 'rook', 'queen'][m.p] }, function () { move(Rules.uci(m)); }]; }));
  }

  function mates(s) { var p = Rules.make(now.pos, Rules.parse(s)); return Rules.inCheck(p) && !Rules.moves(p).length; }

  function move(s) {
    if (s !== now.moves[now.at] && !mates(s)) { fail(); now.text = 'Not that one. Try again.'; draw(); return; }
    play(s);
    now.text = 'Yes. Go on.';
    if (now.at >= now.moves.length || (Rules.inCheck(now.pos) && !Rules.moves(now.pos).length)) { finish(); return; }
    draw();
    reply();
  }

  /* The first try decides. */
  function score(won) {
    var m = Elo.afterResult(me, now.rating, 60, won ? 1 : 0);
    me.r = m.r; me.sd = Math.max(70, m.sd); me.done++;
    Store.set('puzzles', me);
  }
  function fail() { if (!now.failed) { now.failed = true; score(false); } }

  function finish() {
    now.over = true;
    if (!now.failed) { score(true); }
    now.text = (now.failed ? 'That\u2019s it.' : 'Solved.') + ' Your puzzle rating: ' + Math.round(me.r) + '.';
    draw();
  }

  function hint() { if (now.at % 2 === 0) { return; } fail(); now.hint = Rules.parse(now.moves[now.at]); now.text = 'Move this piece.'; draw(); }
  function show() { move(now.moves[now.at]); }

  function menu() {
    Screen.page([
      { title: 'Puzzles' },
      { row: 'Back to the puzzle', go: resume },
      now.over ? null : { row: 'Skip to another puzzle', go: function () { fail(); fresh(); } },
      { row: 'Settings', go: function () { App.settings(menu); } },
      { row: 'Home', go: App.home },
      { text: 'Your puzzle rating: ' + Math.round(me.r) + '. Puzzles get harder as you solve them and easier when you don\u2019t. A hint counts as not solved.', quiet: true }
    ].filter(Boolean));
  }

  return { open: open };
})();
