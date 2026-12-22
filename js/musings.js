/* Passing thoughts to read on the person's turn against a bot. Each fits the game as it stands, and none comes twice in a game.
   They go by what anyone can see on the board, never by what an engine found, so they give nothing away.
   {you} and {bot} become White and Black. */
var Musings = (function () {
  'use strict';
  /* Something that has just happened */
  var EVENTS = {
    queens: ['The queens leave the board. It feels larger without them.', 'No more queens. The kings can breathe.', 'With the queens gone, patience counts for more.', 'The loudest voices have gone quiet.'],
    queen: ['A queen falls. Few games survive that unchanged.', 'The queen is gone. The rest must manage without her.'],
    check: ['The king is called upon.', 'Even a king must answer.', 'Everything else can wait.', 'A knock at the king\u2019s door.', 'The king looks for shelter.', 'For a moment, only one piece matters.'],
    castle: ['The king steps behind his pawns.', 'A king tucked away, for now.', 'The castle gate closes.', 'Safety first. The storm may come later.'],
    trade: ['A fair trade, or perhaps not quite.', 'One leaves, and another follows.', 'The board grows a little emptier.', 'What was given has been taken back.', 'Trades simplify. They also reveal.', 'Pieces leave quietly. Their squares remain.'],
    take: ['Something is missing from the board.', 'One piece fewer. Was it a gift or a mistake?', 'Taken. The question is what comes back.', 'A square changes hands.', 'Nothing on this board is free, or almost nothing.', 'A small silence where a piece once stood.'],
    promote: ['A pawn has crossed the whole board. Remarkable.', 'Eight ranks later, the smallest piece is the greatest.']
  };
  /* What kind of position it is */
  var SCENES = {
    first: ['Thirty-two pieces, and a whole game ahead.', 'Every game begins with the same silence.', 'The first moves are old. The game will be new.', 'So it begins.', 'Nothing has gone wrong yet.', 'An open board, an open question.'],
    opening: ['The pieces are still finding their places.', 'Both sides are quietly unpacking.', 'Thousands of games have passed through here.', 'The plans are not visible yet.', 'Knights and bishops first, the old books say.', 'The middle of the board is where it will be decided.', 'It all looks peaceful. It rarely lasts.', 'The rooks wait in their corners.'],
    leaving: ['The known paths end somewhere around here.', 'From here on, the books grow silent.', 'The opening is over. Now the thinking starts.'],
    tension: ['A truly difficult position.', 'Everything is attacking everything.', 'Someone will have to give way.', 'One exchange could open the whole board.', 'So many captures, so few good ones.', 'The tension holds, for now.', 'A tangle. It will not untangle itself.', 'This needs a careful count.', 'It would be easy to go wrong here.'],
    quiet: ['A quiet position. Quiet is not the same as safe.', 'Nothing is happening, and that takes some skill.', 'The pieces circle one another.', 'A move that only waits is still a move.', 'Small improvements, one after another.', 'Slow chess, the best kind.', 'Somewhere a plan is forming.'],
    locked: ['The pawns have locked arms.', 'A closed board. Knights enjoy these.', 'The way through is around.', 'Nothing gets past those pawns in a hurry.'],
    wide: ['Long open lines. The rooks approve.', 'Few pawns, and much air between the pieces.', 'An open board. Everything can reach everything.', 'Distances are short on an open board.'],
    few: ['Hardly any choice here.', 'Not many roads lead out of this.', 'The options are running thin.'],
    noqueens: ['A calmer board, without queens.', 'No queens. Small things grow large.', 'The kings walk a little more freely now.'],
    crowded: ['Hardly anyone has left the board.', 'It is crowded in here.', 'So many pieces, and only one may move.'],
    botUp: ['{bot} has a little more to work with.', 'It is harder with fewer pieces, but not over.', '{you} has less, and must do more with it.', 'Many lost positions were never lost.', 'Fewer pieces, more imagination.'],
    youUp: ['{you} has the heavier side of the scales.', 'Being ahead is one thing. Finishing is another.', '{bot} is short of pieces, and looking for complications.', 'The hardest game to win is a won one, they say.', '{bot} needs an idea.'],
    even: ['The scales are level.', 'Piece for piece, nothing between them.', 'Balanced, like a pencil on its point.', 'Neither side has anything to boast about.'],
    ending: ['An ending. Every single move weighs something.', 'Few pieces left, and nowhere to hide.', 'The kings come out at last.', 'Endings look simple. They are not.', 'One tempo can be the whole game.', 'The end is near. Whose, is less clear.'],
    pawns: ['Only kings and pawns now. It comes down to counting.', 'The smallest pieces have the last word.', 'Kings and pawns, as plain as chess gets.'],
    rooks: ['A rook ending. Half of them are drawn, people say.', 'Rooks, long lines, and patience.'],
    runner: ['That pawn is getting ideas.', 'A pawn far from home, and close to a crown.', 'Someone should keep an eye on that pawn.'],
    long: ['This has become a long game. No one is counting.', 'The board remembers more than the players do.', 'A long road, and still no answer.', 'Still here. Still thinking.'],
    drift: ['Nothing has been taken for a while.', 'Back and forth, like the tide.', 'Is anyone making progress?'],
    seen: ['This place looks familiar.', 'We have been here before.']
  };
  var ANY = ['Hmm.', 'An interesting moment.', 'There is more here than it seems.', 'Three moves look good. One of them is.', 'The obvious move, or the other one?', 'Let it take the time it takes.', 'A choice that closes other choices.',
    'What looks natural is not always right.', 'Each move leaves something behind.', 'Pawns never go back. It makes them serious.', 'A knight on the rim sees half as much.', 'Every piece wants to be somewhere else.', 'Tea would go well with this.', 'The threat is often stronger than the deed.',
    'Somewhere there is a best move.', 'Sixty-four squares, and never enough of them.', 'The board gives no hints.', 'An honest position.', 'Not an easy one to judge.', 'A page turns.',
    'Which piece has the least to do?', 'The other side has a plan too.', 'A good move and a better one often look alike.', 'Some moves only make sense later.', 'It is quieter on paper.', 'The clock is somewhere else today.', 'Half of chess is noticing.',
    'The square left behind matters as well.', 'A rook likes an empty road.', 'Bishops see far, but only one colour.', 'A second look costs nothing.', 'The first idea is rarely alone.', 'Old game, new position.', 'It could go either way.', 'Not every threat needs an answer.',
    'What was the last move really for?', 'A small move can carry a large idea.', 'The corners are a long way away.', 'There is time.'];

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
