/* The two engines, each in its own worker and only started when first needed.
   Maia plays like people of a given level. Lozza looks for the best move. */

var Maia = (function () {
  'use strict';
  var worker = null, count = 0, waiting = null;

  function start() {
    worker = new Worker('engine/maia.js');
    worker.onmessage = function (e) {
      var w = waiting;
      if (!w || e.data.id !== w.id) { return; }
      waiting = null;
      w.done(e.data.move || null);
    };
    worker.onerror = function () { var w = waiting; worker = null; waiting = null; if (w) { w.done(null); } };
  }

  /* done gets a move such as 'e2e4', or null if the engine could not run. */
  function ask(q, done) {
    if (!worker) { start(); }
    q.id = ++count;
    waiting = { id: q.id, done: done };
    worker.postMessage(q);
  }
  return {
    ask: ask,
    warm: function (net) { if (!worker) { start(); } worker.postMessage({ load: net }); },
    forget: function () { waiting = null; }
  };
})();

var Lozza = (function () {
  'use strict';
  var worker = null, busy = null, queue = [], ready = false;

  function send(s) { worker.postMessage(s); }

  function start() {
    worker = new Worker('engine/lozza.js');
    worker.onmessage = function (e) { String(e.data).split('\n').forEach(line); };
    worker.onerror = function () {
      var all = (busy ? [busy] : []).concat(queue);
      worker = null; busy = null; queue = []; ready = false;
      all.forEach(function (q) { if (!q.dropped) { q.done(null); } });
    };
    send('uci');
    send('ucinewgame');
  }

  function line(s) {
    var p = s.split(' '), at, q;
    if (!busy) { return; }
    if (p[0] === 'info' && p.indexOf('pv') > 0) {
      at = p.indexOf('score');
      if (at > 0 && p.indexOf('upperbound') < 0 && p.indexOf('lowerbound') < 0) {
        busy.found = { score: score(+p[at + 2]), line: p.slice(p.indexOf('pv') + 1).filter(Boolean), depth: +p[p.indexOf('depth') + 1] };
      }
    }
    if (p[0] === 'bestmove') {
      q = busy; busy = null;
      if (!q.dropped) { q.found = q.found || { score: 0, line: [], depth: 0 }; q.found.move = p[1]; q.done(q.found); }
      next();
    }
  }

  /* Lozza writes checkmate as 20000 less the half-moves until then. Here it becomes 30000 less the moves,
     far away from every other score. */
  function score(s) {
    var left = 20000 - Math.abs(s);
    return left > 1000 ? s : (s > 0 ? 1 : -1) * (30000 - Math.ceil(left / 2));
  }

  function next() {
    var q;
    if (busy || !queue.length) { return; }
    if (!worker) { start(); }
    q = busy = queue.shift();
    send('position ' + (q.start ? 'fen ' + q.start : 'startpos') + (q.moves.length ? ' moves ' + q.moves.join(' ') : ''));
    send(q.nodes ? 'go nodes ' + q.nodes : 'go movetime ' + q.ms);
  }

  /* q: { start, moves, ms or nodes, done }. done gets { move, score, line, depth } from the side to move, or null.
     urgent questions go first and push out the others that have not begun. */
  function ask(q, urgent) {
    if (urgent) { queue = [q]; } else { queue.push(q); }
    next();
  }
  /* A search that has begun cannot be stopped, but its answer is dropped. */
  function forget() { queue = []; if (busy) { busy.dropped = true; } }

  return { ask: ask, forget: forget, idle: function () { return !busy && !queue.length; } };
})();
