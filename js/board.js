/* Draws a board. Only squares that changed are touched, so an e-ink screen redraws nothing else. */
var Board = (function () {
  'use strict';
  var squares = [], shown = [], arrow = null, shownArrow = '', under = [], size = 0, tap = null, FRAME = 2, LETTER = ' PNBRQK';
  var box = document.getElementById('board');

  function picture(set, piece) { return 'url("data:image/svg+xml,' + encodeURIComponent(PIECES[set][piece]) + '")'; }

  /* Each piece is one style rule, so a square changes by changing its class. */
  function usePieces(set) {
    var css = '', p, el = document.getElementById('pieces');
    for (p in PIECES[set]) { css += '.' + p + ' i,i.' + p + '{background-image:' + picture(set, p) + '}\n'; }
    if (!el) { el = document.createElement('style'); el.id = 'pieces'; document.head.appendChild(el); }
    el.textContent = css;
  }

  function build() {
    var i, d;
    box.innerHTML = '';
    for (i = 0; i < 64; i++) {
      d = document.createElement('div');
      d.innerHTML = '<i></i><b></b><u></u><s></s>';
      box.appendChild(d);
      squares.push(d);
      shown.push('');
    }
    arrow = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    arrow.setAttribute('viewBox', '0 0 80 80');
    box.appendChild(arrow);
    box.addEventListener('click', function (e) {
      var r = box.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / size), y = Math.floor((e.clientY - r.top) / size);
      if (tap && x >= 0 && x < 8 && y >= 0 && y < 8) { tap(y * 8 + x); }
    });
  }

  /* As wide as the page allows, with a little white around it. */
  function fit() {
    var w = document.documentElement.clientWidth, h = window.innerHeight, i, s;
    size = Math.max(30, Math.floor((Math.min(w - 24, h - 128) - FRAME) / 8));
    document.getElementById('play').style.width = size * 8 + FRAME + 'px';
    document.getElementById('play').style.paddingTop = Math.max(0, Math.floor((h - size * 8 - FRAME - 128) / 3)) + 'px';
    box.style.height = size * 8 + 'px';
    for (i = 0; i < 64; i++) {
      s = squares[i].style;
      s.width = s.height = size + 'px';
      s.left = (i & 7) * size + 'px';
      s.top = (i >> 3) * size + 'px';
    }
  }

  /* view: { b: 64 pieces, black: seen from Black's side, turned: Black's pieces upside down,
             letters: show a-h and 1-8, arrow: [from, to], marks: { square: 'sel' | 'last' | 'to' | 'take' | 'hint' } } */
  function draw(view) {
    var i, s, v, cls, key, row, col, u, l, gone = [];
    for (i = 0; i < 64; i++) {
      s = view.black ? i ^ 7 : i ^ 56;
      v = view.b[s];
      row = i >> 3; col = i & 7;
      cls = 'sq' + ((row + col) & 1 ? ' dark' : '') + (v ? ' ' + (v > 0 ? 'w' : 'b') + LETTER.charAt(Math.abs(v)) : '') +
        (v < 0 && view.turned ? ' turned' : '') + (view.marks[s] ? ' ' + view.marks[s] : '');
      u = view.letters && col === 0 ? String((s >> 3) + 1) : '';
      l = view.letters && row === 7 ? 'abcdefgh'.charAt(s & 7) : '';
      key = cls + u + l;
      if (shown[i] !== key) {
        if (/ (to|take)\b/.test(shown[i]) && !/ (to|take)\b/.test(key)) { gone.push(i); }
        shown[i] = key;
        squares[i].className = cls;
        squares[i].children[2].textContent = u;
        squares[i].children[3].textContent = l;
      }
    }
    if (gone.length) { clean(gone); }
    key = view.arrow ? point(view.arrow[0], view.arrow[1], view.black, view.b[view.arrow[1]]) : '';
    if (shownArrow !== key) {
      if (shownArrow) { clean(under); }
      shownArrow = key;
      under = view.arrow ? crossed(view.arrow[0], view.arrow[1], view.black) : [];
      arrow.innerHTML = key && '<path d="' + key + '"/>';
    }
  }

  /* The squares an arrow touches, as places on the screen. */
  function crossed(from, to, black) {
    var a = black ? from ^ 7 : from ^ 56, b = black ? to ^ 7 : to ^ 56, x = a & 7, y = a >> 3, dx = (b & 7) - x, dy = (b >> 3) - y;
    var n = Math.max(Math.abs(dx), Math.abs(dy)), list = [], i;
    if (Math.abs(dx * dy) === 2) {
      return Math.abs(dx) === 2 ? [a, a + dx / 2, a + dx, b] : [a, a + dy * 4, a + dy * 8, b];
    }
    for (i = 0; i <= n; i++) { list.push((y + dy / n * i) * 8 + x + dx / n * i); }
    return list;
  }

  /* Arrows and dots would leave a trace on e-ink when they go, so the squares they touched turn white for a moment. */
  function clean(list) {
    list.forEach(function (i) { squares[i].classList.add('clean'); });
    setTimeout(function () { list.forEach(function (i) { squares[i].classList.remove('clean'); }); }, 200);
  }

  /* The outline of an arrow, on a board 80 wide: a plain shaft from beside the piece to the middle of
     its new square, or just short of it if a piece stands there. A knight's arrow turns the corner as
     the knight does. It is see-through, so the pieces beneath it stay clear. */
  function point(from, to, black, taken) {
    var a = black ? from ^ 7 : from ^ 56, b = black ? to ^ 7 : to ^ 56;
    var x = (a & 7) * 10 + 5, y = (a >> 3) * 10 + 5, dx = (b & 7) * 10 + 5 - x, dy = (b >> 3) * 10 + 5 - y;
    var n = Math.sqrt(dx * dx + dy * dy), ux = dx / n, uy = dy / n, vx = -uy, vy = ux, SHAFT = 0.8, HEAD = 2.6, LONG = 4.4, GAP = 3.6, END = taken ? 1.5 : 0, neck;
    function outline(list) {
      return 'M' + list.map(function (p) { return (x + ux * p[0] + vx * p[1]).toFixed(1) + ' ' + (y + uy * p[0] + vy * p[1]).toFixed(1); }).join('L') + 'Z';
    }
    if (Math.abs(dx * dy) === 200) {
      ux = Math.abs(dx) > 10 ? dx / 20 : 0; uy = Math.abs(dy) > 10 ? dy / 20 : 0;
      vx = ux ? 0 : dx / 10; vy = uy ? 0 : dy / 10;
      neck = 10 - END - LONG;
      return outline([[GAP, -SHAFT], [20 + SHAFT, -SHAFT], [20 + SHAFT, neck], [20 + HEAD, neck], [20, 10 - END], [20 - HEAD, neck], [20 - SHAFT, neck], [20 - SHAFT, SHAFT], [GAP, SHAFT]]);
    }
    neck = n - END - LONG;
    GAP = Math.min(GAP, neck);
    return outline([[GAP, -SHAFT], [neck, -SHAFT], [neck, -HEAD], [n - END, 0], [neck, HEAD], [neck, SHAFT], [GAP, SHAFT]]);
  }

  build();
  usePieces(Store.settings.pieces);
  return {
    draw: draw, fit: fit, usePieces: usePieces, picture: picture,
    onTap: function (f) { tap = function (i) { f(i); }; }
  };
})();
