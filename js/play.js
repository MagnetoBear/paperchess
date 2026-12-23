/* Playing a game: against a bot, against the coach, or two people on one device. */
var Play = (function () {
  'use strict';
  var g = null, hint = null, asking = null, thinking = false, looking = false, clue = '', timers = [], NAMES = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];

  function mine() { var d = g.data; return !d.how && (d.kind === 'two' || Game.now(g).turn === d.side); }
  function who() { return g.data.kind === 'coach' ? 'The coach' : 'Bot ' + g.data.level; }
  function save() { Store.set(g.data.kind, g.data); Store.set('last', g.data.kind); }

  function open(data) {
    stop();
    g = Game.open(data);
    save();
    Screen.board();
    if (data.kind !== 'two') { Talk.loadOpenings(); Bots.warm(data.level); }
    go();
  }

  function stop() { Bots.forget(); Lozza.forget(); hint = null; asking = null; thinking = looking = false; quiet(); }
  function quiet() { clue = ''; timers.forEach(clearTimeout); timers = []; }

  /* Draw the position, then let whoever is to move get on with it. */
  function go() {
    var d = g.data;
    draw();
    if (d.how) { Review.ended(g, draw); return; }
    if (mine()) { if (d.kind === 'coach') { clues(); } if (d.kind !== 'two') { Review.ahead(g); } return; }
    thinking = true;
    draw();
    Bots.move(d, g.legal, function (m) {
      thinking = false;
      if (!m) { ask(who() + ' could not start.', [['Try again', go], ['Menu', menu]]); return; }
      Game.play(g, m);
      save();
      go();
    });
  }

  /* When the person has thought for a while, the coach gives a clue, and later a plainer one. */
  function clues() {
    var n = g.data.moves.length;
    quiet();
    if (n < 2) { return; }
    function give(second) {
      Review.note(g, n, function (answer) {
        if (!answer || !answer[1] || g.data.moves.length !== n || !timers.length || hint || asking || !Screen.onBoard()) { return; }
        clue = Talk.clue(g, answer, second);
        Screen.say(line());
      });
    }
    timers = [setTimeout(function () { give(false); }, Coach.focus() && Talk.risky(g) ? 4000 : 6000), setTimeout(function () { give(true); }, 25000)];
  }

  function draw() {
    var d = g.data, p = Game.now(g), marks = {}, last = d.moves[d.moves.length - 1], m, two = Store.settings.two;
    if (last) { m = Rules.parse(last); marks[m.f] = marks[m.t] = 'last'; }
    Hand.show({
      pos: p, legal: mine() && !asking ? g.legal : [], marks: marks, arrow: hint && [hint.f, hint.t],
      black: d.kind === 'two' ? two === 'flip' && p.turn < 0 : d.side < 0,
      turned: d.kind === 'two' && two === 'turn',
      move: move, promote: promote
    });
    count(d.kind === 'two' ? 1 : d.side);
    Screen.say(asking ? asking.text : line());
    Screen.row(asking ? asking.words : words());
  }

  function count(side) {
    var lead = Talk.material(Game.now(g).b, side);
    Screen.count({ colour: side > 0 ? 'b' : 'w', pieces: g.taken[side], lead: lead }, { colour: side > 0 ? 'w' : 'b', pieces: g.taken[-side], lead: -lead });
  }

  function line() {
    var d = g.data, p = Game.now(g), check = Rules.inCheck(p) ? 'Check. ' : '';
    if (d.how) { return Game.verdict(g) + (d.kind === 'two' ? '' : ' ' + Elo.line(d)); }
    if (looking) { return Talk.deed(g); }
    if (thinking) { return Talk.waiting(g); }
    if (hint) { return 'Hint: ' + NAMES[Math.abs(p.b[hint.f])] + ' to ' + Rules.name(hint.t); }
    if (d.kind === 'two') { return check + (p.turn > 0 ? 'White' : 'Black') + ' to move'; }
    return clue ? Talk.deed(g) + ' ' + clue : Talk.yours(g);
  }

  function words() {
    var d = g.data;
    if (d.how) {
      return [['Menu', menu], d.kind === 'two' ? ['Undo', undo] : ['Review', function () { Review.open(g); }], ['New game', function () { App.fresh(d.kind); }], ['Refresh', Screen.refresh]];
    }
    return [['Menu', menu], ['Undo', undo], ['Hint', getHint], ['Refresh', Screen.refresh]];
  }

  function ask(text, items) {
    asking = {
      text: text,
      words: items.map(function (i) { return [i[0], function () { asking = null; draw(); if (i[1]) { i[1](); } }]; })
    };
    draw();
  }

  function promote(found) {
    var c = Game.now(g).turn > 0 ? 'w' : 'b';
    ask('Promote to:', found.map(function (m) {
      return [{ piece: c + ' PNBRQK'.charAt(m.p), name: NAMES[m.p] }, function () { move(Rules.uci(m)); }];
    }));
  }

  function move(m) {
    hint = null;
    quiet();
    Lozza.forget();
    Game.play(g, m);
    save();
    if (g.data.kind === 'coach' && !g.data.how && Store.settings.stops) { check(); } else { go(); }
  }

  /* The coach looks at the move before answering it. */
  function check() {
    looking = true;
    draw();
    Coach.check(g, function (found) {
      looking = false;
      if (!found) { go(); return; }
      var back = ['Take it back', function () { takeBack(1, how); }], on = ['Play on', go], how = 'warned';
      ask(found.ask, [back, ['Show why', function () { how = 'told'; ask(found.why, [back, on]); }], on]);
    });
  }

  /* Against the coach a take-back counts, and tries.js keeps what was played first. */
  function takeBack(count, how) {
    stop();
    Coach.undone(g, g.data.moves.length - count + 1);
    if (g.data.kind === 'coach') { Tries.remember(g.data, count, how); }
    Game.undo(g, count);
    save();
    go();
  }

  /* Hints are fine, and so is undo against a bot, but then the game does not count. Say so once. */
  function allowed(then) {
    if (g.data.free || g.data.kind === 'two') { then(); return; }
    ask((g.data.kind === 'coach' ? 'Use hints?' : 'Use undo and hints?') + ' This game won\u2019t count towards your Elo.', [['Yes', function () { g.data.free = true; save(); then(); }], ['No', null]]);
  }

  function undo() {
    var d = g.data, back = d.kind === 'two' || Game.now(g).turn !== d.side ? 1 : 2;
    if (d.moves.length < back) { return; }
    if (d.kind === 'coach') { takeBack(back, back === 1 ? 'self' : 'seen'); } else { allowed(function () { takeBack(back); }); }
  }

  function getHint() {
    if (!mine()) { return; }
    allowed(function () {
      var at = g, n = g.data.moves.length;
      Screen.say('Looking for a hint');
      Review.best(g, function (m) {
        if (g !== at || g.data.moves.length !== n || !Screen.onBoard()) { return; }
        hint = m ? Rules.parse(m) : null;
        draw();
        if (!m) { Screen.say('No hint found'); } else if (g.data.kind !== 'two') { Review.ahead(g); }
      });
    });
  }

  function resign() {
    ask('Resign this game?', [['Yes', function () {
      var side = g.data.kind === 'two' ? Game.now(g).turn : g.data.side;
      stop();
      Game.finish(g, 'resigned', -side);
      save();
      go();
    }], ['No', go]]);
  }

  function back() { Screen.board(); go(); }

  function menu() {
    var d = g.data;
    stop();
    Screen.page([
      { title: d.kind === 'two' ? 'Two players' : d.kind === 'coach' ? 'Coach' : 'Bot ' + d.level },
      { row: 'Back to the game', go: back },
      d.how ? null : { row: 'Resign', go: function () { Screen.board(); resign(); } },
      { row: 'New game', go: function () { App.fresh(d.kind); } },
      { row: 'FEN and PGN', go: function () { Share.open(Game.now(g), g, menu); } },
      { row: 'Settings', go: function () { App.settings(menu); } },
      { row: 'Home', go: App.home },
      d.kind === 'two' ? { label: 'The board' } : null,
      d.kind === 'two' ? {
        value: Store.settings.two, pick: function (v) { Store.choose('two', v); },
        choices: [{ name: 'Stays still', value: 'still' }, { name: 'Flips each move', value: 'flip' }, { name: 'Black\u2019s pieces turned', value: 'turn' }]
      } : null,
      d.kind !== 'two' && !d.how ? { text: d.free ? 'This game doesn\u2019t count towards your Elo.' : 'This game counts towards your Elo.', quiet: true } : null
    ].filter(Boolean));
  }

  return { open: open, stop: stop };
})();
