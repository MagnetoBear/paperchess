/* Saves PaperChess on the device so that it works without internet. Written by tools/make-sw.js.
   Each file is stored under its fingerprint: a download that was cut short goes on where it stopped,
   and an update fetches only the files that changed. */
var FILES = {
  'FILES': 0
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
