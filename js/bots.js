/* The bots. Maia plays the levels up to 1700, Lozza those above. */
var Bots = (function () {
  'use strict';
  /* net: which Maia. spread: how freely it picks among likely moves. floor: the least likely move it considers.
     nodes: how many positions Lozza looks at. The settings come from matches between the levels. */
  var LEVELS = {
    500: { net: 1100, spread: 2.6, floor: 0.001 },
    700: { net: 1100, spread: 2.1, floor: 0.002 },
    900: { net: 1100, spread: 1.75, floor: 0.004 },
    1100: { net: 1100, spread: 1.4, floor: 0.007 },
    1300: { net: 1100, spread: 1.1, floor: 0.01 },
    1500: { net: 1500, spread: 0.95, floor: 0.02 },
    1700: { net: 1900, spread: 0.5, floor: 0.03 },
    1900: { nodes: 15 },
    2100: { nodes: 150 },
    2300: { nodes: 1700 }
  };
  /* Levels in between, for the coach, who moves up and down in smaller steps. */
  var BETWEEN = {
    600: { net: 1100, spread: 2.35, floor: 0.0015 },
    800: { net: 1100, spread: 1.9, floor: 0.003 },
    1000: { net: 1100, spread: 1.57, floor: 0.005 },
    1200: { net: 1100, spread: 1.25, floor: 0.008 },
    1400: { net: 1500, spread: 1.15, floor: 0.015 },
    1600: { net: 1900, spread: 0.75, floor: 0.025 }
  };
  function settings(level) { return LEVELS[level] || BETWEEN[level]; }

  /* Lozza always plays the same moves, so its first few come from Maia instead. */
  var OPENING = { net: 1900, spread: 0.7, floor: 0.05 }, OPENING_MOVES = 8;
  var turn = 0;

  /* Weaker bots answer sooner. An engine that needs longer than this simply takes longer. */
  function pause(level) { return 1500 + (level - 500) * 1.2; }

  /* done gets the bot's move, or null if its engine could not run. */
  function move(data, legal, done) {
    var mine = ++turn, from = Date.now(), L = settings(data.level);
    function answer(m) {
      if (mine !== turn) { return; }
      setTimeout(function () { if (mine === turn) { done(m); } }, m ? Math.max(0, pause(data.level) - (Date.now() - from)) : 0);
    }
    if (legal.length === 1) { answer(Rules.uci(legal[0])); return; }
    if (L.nodes && data.moves.length < OPENING_MOVES) { L = OPENING; }
    if (L.nodes) {
      Lozza.ask({ start: data.start, moves: data.moves, nodes: L.nodes, done: function (a) { answer(a && a.move); } }, true);
    } else {
      Maia.ask({ net: L.net, start: data.start, moves: data.moves, spread: L.spread, floor: L.floor }, answer);
    }
  }

  return {
    levels: Object.keys(LEVELS).map(Number), move: move,
    steps: Object.keys(LEVELS).concat(Object.keys(BETWEEN)).map(Number).sort(function (a, b) { return a - b; }),
    warm: function (level) { Maia.warm((settings(level).net ? settings(level) : OPENING).net); },
    forget: function () { turn++; Maia.forget(); }
  };
})();
