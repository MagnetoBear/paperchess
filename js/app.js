/* The home page, settings, starting a game, and saving the app for use without internet. */
var App = (function () {
  'use strict';
  var VERSION = '7, 22 December 2026', offline = '', update = null, S = Store.settings, side = 0, level = Store.get('level', 1100), free = false;

  function unfinished(kind) { var d = Store.get(kind, null); return d && !d.how && d.moves.length ? d : null; }
  function name(d) { return d.kind === 'two' ? 'Two players' : d.kind === 'coach' ? 'Coach' : 'Bot ' + d.level; }

  function home() {
    var last = unfinished(Store.get('last', 'bot'));
    Play.stop();
    Screen.page([
      { title: 'PaperChess' },
      last ? { row: 'Continue', note: name(last) + ', move ' + (Math.floor(last.moves.length / 2) + 1), go: function () { Play.open(last); } } : null,
      { row: 'Play a bot', go: function () { fresh('bot'); } },
      { row: 'Coach', go: function () { fresh('coach'); } },
      { row: 'Two players', go: function () { fresh('two'); } },
      { row: 'Puzzles', go: function () { Puzzles.open(); } },
      { row: 'Settings', go: function () { settings(home); } },
      Elo.known() ? { text: 'Your Elo: ' + Elo.text(), quiet: true } : null,
      { text: offline || ' ', quiet: true, id: 'offline' },
      update ? { row: 'Load the new version', go: function () { update.postMessage('go'); } } : null
    ].filter(Boolean));
  }

  function begin(d) { d.moves = []; d.start = ''; d.how = ''; d.result = null; d.id = Date.now(); Play.open(d); }

  function fresh(kind) {
    var old = unfinished(kind), items;
    Play.stop();
    if (kind === 'two' && !old) { begin({ kind: 'two' }); return; }
    items = [{ title: kind === 'two' ? 'Two players' : kind === 'coach' ? 'Coach' : 'Play a bot' }];
    if (old) { items.push({ row: 'Continue your game', note: name(old) + ', move ' + (Math.floor(old.moves.length / 2) + 1), go: function () { Play.open(old); } }); }
    if (kind === 'coach') {
      items.push({ text: 'The coach plays a little above your level and changes with you. Short notes follow the game, and after a big mistake you can take the move back.' }, { text: 'It now plays at about ' + Coach.level() + '. ' + Coach.about(), quiet: true });
    }
    if (kind === 'bot') {
      items.push({ label: 'Level, as an approximate Elo' }, { value: level, pick: function (v) { level = v; Store.set('level', v); }, choices: Bots.levels.map(function (l) { return { name: String(l), value: l }; }) });
    }
    if (kind !== 'two') {
      items.push({ label: 'You play' }, { value: side, pick: function (v) { side = v; }, choices: [{ name: 'Either', value: 0 }, { name: 'White', value: 1 }, { name: 'Black', value: -1 }] });
    }
    if (kind === 'bot') {
      free = false;
      items.push({ label: 'Undo and hints' }, {
        value: false, choices: [{ name: 'Off', value: false }, { name: 'On', value: true }],
        pick: function (v) { free = v; document.getElementById('note').textContent = v ? 'This game won\u2019t count towards your Elo.' : '\u00a0'; }
      }, { text: '\u00a0', quiet: true, id: 'note' });
    }
    items.push({
      row: 'Start', note: old ? 'This ends your unfinished game' : '', go: function () {
        if (kind === 'two') { begin({ kind: 'two' }); return; }
        begin({ kind: kind, level: kind === 'coach' ? Coach.level() : level, side: side || (Math.random() < 0.5 ? 1 : -1), free: kind === 'bot' && free });
      }
    }, { row: 'Home', go: home });
    Screen.page(items);
  }

  function onOff(key) { return { value: S[key], pick: function (v) { Store.choose(key, v); }, choices: [{ name: 'On', value: true }, { name: 'Off', value: false }] }; }

  function settings(back) {
    Screen.page([
      { title: 'Settings' },
      { label: 'Pieces' },
      {
        value: S.pieces, pick: function (v) { Store.choose('pieces', v); Board.usePieces(v); },
        choices: [['MP Chess', 'mpchess'], ['Cburnett', 'cburnett'], ['Merida', 'merida'], ['Celtic', 'celtic']].map(function (p) { return { name: p[0], value: p[1], piece: 'wN' }; })
      },
      { label: 'Letters and numbers on the board' }, onOff('letters'),
      { label: 'Show where a piece can go' }, onOff('dots'),
      { label: 'Review the game while you think' }, onOff('ahead'),
      { label: 'Coach stops you after a big mistake' }, onOff('stops'),
      { row: 'Back', go: back },
      { row: 'About', go: function () { about(back); } },
      { text: 'Version ' + VERSION, quiet: true }
    ]);
  }

  function about(back) {
    Screen.page([
      { title: 'About' },
      { text: 'PaperChess runs entirely on your device. Nothing you do is sent anywhere, and there is no account.' },
      { text: 'The bots are Maia, by the CSSLab at the University of Toronto, which learned from people\u2019s games, and Lozza, by Colin Jenkins. Levels are approximate.' },
      { text: 'Pieces: MP Chess by Maxime Chupin, Cburnett by Colin M.L. Burnett, Merida by Armando Hernandez Marroquin, Celtic by Maurizio Monge. Puzzles are from the Lichess database.' },
      { text: 'Free software under the GNU General Public License, version 3. The full licences and source are at github.com/MagnetoBear/paperchess.', quiet: true },
      { row: 'Back', go: function () { settings(back); } }
    ]);
  }

  /* Saving for offline use happens quietly. One line on the home page says how far it is. */
  function report(text) { var e = document.getElementById('offline'); offline = text; if (e) { e.textContent = text; } }

  function saveOffline() {
    if (!('serviceWorker' in navigator)) { report('This browser can\u2019t save PaperChess for offline use.'); return; }
    navigator.serviceWorker.addEventListener('message', function (e) {
      if (e.data.total) { report(e.data.done < e.data.total ? 'Saving for offline use: ' + Math.floor(100 * e.data.done / e.data.total) + '%' : 'Saved. Works without internet.'); }
    });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (r) {
      function ready(w) { if (w && r.active && w !== r.active) { update = w; if (document.getElementById('offline')) { home(); } } }
      if (r.active) { report('Saved. Works without internet.'); }
      ready(r.waiting);
      r.addEventListener('updatefound', function () {
        var w = r.installing, first = !r.active;
        w.addEventListener('statechange', function () {
          if (w.state === 'installed' && !first) { ready(w); }
          if (w.state === 'activated' && first) { report('Saved. Works without internet.'); }
          if (w.state === 'redundant' && first) { report('Not saved for offline use yet. Open PaperChess again to go on.'); }
        });
      });
    }, function () { report(navigator.onLine ? 'Could not save PaperChess for offline use.' : 'Saved. Works without internet.'); });
    if (navigator.serviceWorker.controller) {
      navigator.serviceWorker.addEventListener('controllerchange', function () { location.reload(); });
    }
  }

  return { home: home, fresh: fresh, settings: settings, start: function () { home(); saveOffline(); } };
})();
App.start();
