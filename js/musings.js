/* Short remarks to read on the person's turn against a bot. Each fits the game as it stands, and none comes twice in a game.
   They go by what anyone can see on the board, never by what an engine found, so they give nothing away.
   {you} and {bot} become White and Black. */
var Musings = (function () {
  'use strict';
  /* Something that has just happened */
  var EVENTS = {
    queens: ['The queens are off.', 'No more queens.', 'A queen trade.'],
    queen: ['The queen is gone.', 'A queen down.'],
    check: ['That comes first.', 'The king has to respond.', 'No choice but to answer.'],
    castle: ['{bot} has castled.', 'The king is tucked away.'],
    trade: ['A trade.', 'Taken back.', 'Pieces are coming off.', 'An exchange.'],
    take: ['A capture.', 'One piece fewer.', 'Was that free?', 'Can it be taken back?'],
    promote: ['The pawn made it.', 'A pawn got through.']
  };
  /* What kind of position it is */
  var SCENES = {
    first: ['A new game.', 'Nothing decided yet.', 'Early days.', 'Off we go.'],
    opening: ['Still the opening.', 'The pieces are coming out.', 'Early in the game.', 'Still plenty to develop.', 'The centre is up for grabs.', 'Kings are usually safer castled.', 'A normal start.'],
    leaving: ['Out of the opening now.', 'The middlegame begins.', 'Now it gets interesting.'],
    tension: ['A truly difficult position.', 'A lot can be taken here.', 'A messy position.', 'A sharp position.', 'Plenty of captures to check.', 'Easy to go wrong here.', 'This one needs care.', 'A critical moment.'],
    quiet: ['A quiet position.', 'Not much happening.', 'No rush here.', 'A slow position.', 'Time to improve a piece.', 'A good time for a plan.'],
    locked: ['A closed position.', 'The pawns are stuck.', 'Knights like closed positions.'],
    wide: ['An open position.', 'Open lines for the rooks.', 'Plenty of room to move.', 'Bishops like open positions.'],
    few: ['Not many moves here.', 'Few options.', 'Only a handful of moves.'],
    noqueens: ['Calmer without queens.', 'No queens on the board.', 'The kings are safer without queens.'],
    crowded: ['Still a full board.', 'A crowded position.', 'Hardly anything has been traded.'],
    botUp: ['{bot} is ahead.', '{you} is down material.', 'Still a game.', 'Not over yet.', '{you} needs some counterplay.'],
    youUp: ['{you} is ahead.', '{bot} is down material.', 'A good position for {you}, on paper.', 'Now to finish it.'],
    even: ['Even material.', 'Still level.', 'Nothing in it so far.'],
    ending: ['An endgame.', 'Few pieces left.', 'Time to use the king.', 'Every move counts now.', 'Endgames are tricky.'],
    pawns: ['Kings and pawns only.', 'A pawn ending.', 'Time to count moves.'],
    rooks: ['A rook ending.', 'Rook endings are often drawn.'],
    runner: ['That pawn is getting close.', 'A pawn is nearly there.', 'Watch that pawn.'],
    long: ['A long game.', 'Still going.'],
    drift: ['Nothing taken for a while.', 'Not much progress.', 'Going back and forth.'],
    seen: ['This position again.', 'Same position as before.']
  };
  var ANY = ['Hmm.', 'An interesting position.', 'A tricky one.', 'Hard to judge.', 'Not an easy choice.', 'Worth a second look.', 'Take your time.', 'Could go either way.', 'A tough decision.', 'What was that move for?', 'An unusual position.', 'Plenty to think about.', 'There may be more here.', 'An important move.', 'What now?', 'A real choice here.', 'Tempting.', 'Not so simple.', 'Worth thinking about.', 'Any threats?', 'A complicated position.', 'Which piece is doing the least?', 'Is there something better?', 'This could take a while.'];

  function count(b, test) { var i, n = 0; for (i = 0; i < 64; i++) { if (b[i] && test(b[i], i)) { n++; } } return n; }

  /* a: what the last move did, from Talk. Returns the names of the lists that fit. */
  function event(g, a) {
    var last = g.data.moves.length > 1 ? Rules.parse(g.data.moves[g.data.moves.length - 2]).t : -1;
    var queens = count(a.is.b, function (p) { return Math.abs(p) === 5; });
    if (a.m.p) { return 'promote'; }
    if (a.took === 5) { return queens ? 'queen' : 'queens'; }
    if (a.check) { return 'check'; }
    if (a.castled) { return 'castle'; }
    if (a.took) { return last === a.m.t ? 'trade' : 'take'; }
    return '';
  }

  function scenes(g, a) {
    var n = g.data.moves.length, b = a.is.b, lead = Talk.material(b, g.data.side), out = [], captures = 0, blocked, pieces, pawns, queens, rooks, all;
    g.legal.forEach(function (m) { if (b[m.t]) { captures++; } });
    pieces = count(b, function (p) { p = Math.abs(p); return p > 1 && p < 6; });
    pawns = count(b, function (p) { return Math.abs(p) === 1; });
    queens = count(b, function (p) { return Math.abs(p) === 5; });
    rooks = count(b, function (p) { return Math.abs(p) === 4; });
    blocked = count(b, function (p, s) { return p === 1 && b[s + 8] === -1; });
    all = pieces + pawns;
    if (n <= 3) { return ['first']; }
    if (n <= 16) { out.push('opening'); }
    if (n > 16 && n <= 22) { out.push('leaving'); }
    if (captures >= 5) { out.push('tension', 'tension'); }
    if (captures <= 1 && n > 16 && pieces > 6) { out.push('quiet'); }
    if (blocked >= 3) { out.push('locked'); }
    if (pawns <= 9 && pieces > 6) { out.push('wide'); }
    if (g.legal.length <= 6) { out.push('few'); }
    if (!queens && pieces > 4) { out.push('noqueens'); }
    if (n > 20 && all >= 28) { out.push('crowded'); }
    if (lead <= -3) { out.push('botUp', 'botUp'); }
    if (lead >= 3) { out.push('youUp', 'youUp'); }
    if (n > 24 && lead === 0) { out.push('even'); }
    if (!pieces) { out.push('pawns', 'pawns'); } else if (pieces <= 5) { out.push('ending', 'ending'); }
    if (pieces === rooks && rooks) { out.push('rooks'); }
    if (count(b, function (p, s) { return (p === 1 && s >= 40) || (p === -1 && s < 24); }) && pieces <= 8) { out.push('runner'); }
    if (n > 90) { out.push('long'); }
    if (a.is.half >= 16) { out.push('drift', 'drift'); }
    if (g.seen[Rules.key(a.is, g.legal)]) { out.push('seen', 'seen'); }
    return out;
  }

  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }

  /* One line for this moment. Kept with the game, so that it stays the same until the next move. */
  function line(g, a) {
    var d = g.data, n = d.moves.length, used = d.mused = d.mused || [], fits, e, text;
    if (d.muse && d.muse[0] === n) { return d.muse[1]; }
    function fresh(list) { return list.filter(function (t) { return used.indexOf(t) < 0; }); }
    e = event(g, a);
    fits = e ? fresh(EVENTS[e]) : [];
    if (!fits.length || Math.random() < 0.25) {
      e = scenes(g, a).filter(function (s) { return fresh(SCENES[s]).length; });
      fits = e.length && Math.random() < 0.8 ? fresh(SCENES[pick(e)]) : fresh(ANY);
    }
    if (!fits.length) { d.mused = used = used.filter(function (t) { return ANY.indexOf(t) < 0; }); fits = ANY; }
    text = pick(fits);
    used.push(text);
    text = text.replace('{you}', d.side > 0 ? 'White' : 'Black').replace('{bot}', d.side > 0 ? 'Black' : 'White');
    d.muse = [n, text];
    return text;
  }

  return { line: line };
})();
