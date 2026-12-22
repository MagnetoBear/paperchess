/* Saves PaperChess on the device so that it works without internet. Written by tools/make-sw.js.
   Each file is stored under its fingerprint: a download that was cut short goes on where it stopped,
   and an update fetches only the files that changed. */
var FILES = {
  'index.html': ['dff6e8da15b9', 1712],
  'app.css': ['d411f0929ff6', 4002],
  'pieces/mpchess.js': ['7b5e79dda833', 13047],
  'pieces/cburnett.js': ['cbbfd3d93b76', 8796],
  'pieces/merida.js': ['3a882c56abdb', 34840],
  'pieces/celtic.js': ['91ab862d3548', 27861],
  'js/rules.js': ['c81824a51da2', 8620],
  'js/store.js': ['be103843d2ee', 1036],
  'js/board.js': ['78dcbfaba1c2', 6016],
  'js/engines.js': ['347fbc1326b7', 3335],
  'js/game.js': ['ddfae6e6fe53', 2771],
  'js/screen.js': ['ff2f50adfcd6', 4549],
  'js/hand.js': ['f50d2240639b', 1362],
  'js/bots.js': ['6ef3d1b08a43', 2746],
  'js/elo.js': ['8024603958d9', 2579],
  'js/graph.js': ['e2b50dc4d8a1', 2012],
  'js/review.js': ['67b88f0630da', 11394],
  'js/coach.js': ['4002ef6cf3ef', 5786],
  'js/musings.js': ['8bdecb84d2a9', 7155],
  'js/talk.js': ['74b6ba9a36d4', 11986],
  'js/puzzles.js': ['41a138cf072d', 4683],
  'js/play.js': ['03ac4063da63', 7578],
  'js/app.js': ['1d05045c05f7', 7110],
  'js/openings.txt': ['a64bbe973ba0', 245631],
  'js/book.txt': ['b4b4edfe4b0b', 61867],
  'engine/maia.js': ['19a3c458d5df', 11965],
  'engine/maia-1100.bin': ['79209cd2e2ac', 2303136],
  'engine/lozza.js': ['868a149b5ec9', 120609],
  'engine/lozza.bin': ['7a2bc225b3b6', 394816],
  'puzzles/puzzles.txt': ['4475be999576', 381564],
  'engine/maia-1500.bin': ['b684e40e6fe4', 2303136],
  'engine/maia-1900.bin': ['a26f916ef445', 2303136]
};
var STORE = 'paperchess', HERE = self.registration.scope;

function key(f) { return HERE + f + '?' + FILES[f][0]; }

self.addEventListener('install', function (e) {
  var names = Object.keys(FILES), total = 0, done = 0;
  names.forEach(function (f) { total += FILES[f][1]; });
  function tell() {
    return self.clients.matchAll({ includeUncontrolled: true }).then(function (all) { all.forEach(function (c) { c.postMessage({ done: done, total: total }); }); });
  }
  function save(cache, f) {
    return cache.match(key(f)).then(function (had) {
      return had || fetch(key(f), { cache: 'no-cache' }).then(function (r) {
        if (!r.ok) { throw new Error(f + ' ' + r.status); }
        return cache.put(key(f), r);
      });
    }).then(function () { done += FILES[f][1]; return tell(); });
  }
  e.waitUntil(caches.open(STORE).then(function (cache) {
    return names.reduce(function (before, f) { return before.then(function () { return save(cache, f); }); }, Promise.resolve());
  }));
});

self.addEventListener('activate', function (e) {
  var keep = Object.keys(FILES).map(key);
  e.waitUntil(caches.open(STORE).then(function (cache) {
    return cache.keys().then(function (all) { return Promise.all(all.map(function (r) { return keep.indexOf(r.url) < 0 && cache.delete(r); })); });
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('message', function (e) { if (e.data === 'go') { self.skipWaiting(); } });

self.addEventListener('fetch', function (e) {
  var f = e.request.url.split(/[?#]/)[0];
  if (e.request.method !== 'GET' || f.indexOf(HERE) !== 0) { return; }
  f = f.slice(HERE.length) || 'index.html';
  if (!FILES.hasOwnProperty(f)) { return; }
  e.respondWith(caches.open(STORE).then(function (cache) { return cache.match(key(f)); }).then(function (r) { return r || fetch(e.request); }));
});
