/* Draws a board. Only squares that changed are touched, so an e-ink screen redraws nothing else. */
var Board = (function () {
  'use strict';
  var squares = [], shown = [], arrow = null, shownArrow = '', size = 0, tap = null, FRAME = 2, LETTER = ' PNBRQK';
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
             letters: show a-h and 1-8, arrow: [from, to], marks: { square: 'sel' | 'last' | 'to' | 'hint' } } */
  function draw(view) {
    var i, s, v, cls, key, row, col, u, l;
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
        shown[i] = key;
        squares[i].className = cls;
        squares[i].children[2].textContent = u;
        squares[i].children[3].textContent = l;
      }
    }
    key = view.arrow ? point(view.arrow[0], view.arrow[1], view.black) : '';
    if (shownArrow !== key) { shownArrow = key; arrow.innerHTML = key && '<path d="' + key + '"/>'; }
  }

  /* The outline of an arrow, on a board 80 wide. */
  function point(from, to, black) {
    var a = black ? from ^ 7 : from ^ 56, b = black ? to ^ 7 : to ^ 56;
    var x = (a & 7) * 10 + 5, y = (a >> 3) * 10 + 5, dx = (b & 7) * 10 + 5 - x, dy = (b >> 3) * 10 + 5 - y;
    var n = Math.sqrt(dx * dx + dy * dy), ux = dx / n, uy = dy / n;
    function at(along, aside) { return (x + ux * along - uy * aside).toFixed(1) + ' ' + (y + uy * along + ux * aside).toFixed(1); }
    return 'M' + [at(2, -0.8), at(n - 4, -0.8), at(n - 4, -2.4), at(n, 0), at(n - 4, 2.4), at(n - 4, 0.8), at(2, 0.8)].join('L') + 'Z';
  }

  build();
  usePieces(Store.settings.pieces);
  return {
    draw: draw, fit: fit, usePieces: usePieces, picture: picture,
    onTap: function (f) { tap = function (i) { f(i); }; }
  };
})();
