/* Saves PaperChess on the device so that it works without internet. Written by tools/make-sw.js.
   Each file is stored under its fingerprint: a download that was cut short goes on where it stopped,
   and an update fetches only the files that changed. */
var FILES = {
  'index.html': ['69febf5e0b38', 1663],
  'app.css': ['e1fc17f05bd7', 3700],
  'pieces/mpchess.js': ['f41582aa5591', 13065],
  'pieces/cburnett.js': ['cbbfd3d93b76', 8796],
  'pieces/merida.js': ['3e5c110af51f', 34840],
  'pieces/celtic.js': ['fc3ff5584397', 27879],
  'js/rules.js': ['bf3637f058ab', 8335],
  'js/store.js': ['be103843d2ee', 1036],
  'js/board.js': ['804fca3a646f', 4146],
  'js/engines.js': ['9ccd350f90d2', 3217],
  'js/game.js': ['970a5b378487', 2727],
  'js/screen.js': ['9901953e8e28', 4292],
  'js/hand.js': ['f50d2240639b', 1362],
  'js/bots.js': ['25d244ad335e', 2135],
  'js/elo.js': ['6c4e4ce8028f', 2600],
  'js/review.js': ['030d82a423ed', 7890],
  'js/coach.js': ['7db4a840f808', 2948],
  'js/musings.js': ['989b19a0bfca', 10443],
  'js/talk.js': ['aad8d8a41434', 11088],
  'js/puzzles.js': ['dcb628379b4a', 4809],
  'js/play.js': ['38fa6aab1a30', 7529],
  'js/app.js': ['67a4f15009c9', 6920],
  'js/openings.txt': ['a64bbe973ba0', 245631],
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
