/* Draws a board. Only squares that changed are touched, so an e-ink screen redraws nothing else. */
var Board = (function () {
  'use strict';
  var squares = [], shown = [], arrow = null, shownArrow = '', size = 0, tap = null, FRAME = 2, LETTER = ' PNBRQK';
  var box = document.getElementById('board');

  /* sharp: without the greys that smooth the edges */
  function picture(set, piece, sharp) {
    return 'url("data:image/svg+xml,' + encodeURIComponent(sharp ? PIECES[set][piece].replace('<svg ', '<svg shape-rendering="crispEdges" ') : PIECES[set][piece]) + '")';
  }

  /* E-ink takes a grey by way of black, which blinks, and keeps a trace of what was there before. Black and white do neither.
     So the board can draw its greys as patterns of black and white, a black point of the screen here and there:
     which points are black, on a tile of 8 by 8, for a dark square, the last move on a light and on a dark one, and arrows.
     Each darker pattern has all the points of the lighter one, so that few of them change. */
  var PATTERNS = {
    dots: {
      dark: function (x, y) { return !(x % 2 || y % 2); },
      last: function (x, y) { return !((x + y) % 4 || x % 2); },
      darklast: function (x, y) { return !((x + y) % 2); },
      arrow: function (x, y) { return (x + y) % 2; }
    },
    lines: {
      dark: function (x, y) { return !((x + y) % 4); },
      last: function (x, y) { return !((x + y) % 8); },
      darklast: function (x, y) { return (x + y) % 4 < 2; },
      arrow: function (x, y) { return (x + y) % 4 > 1; }
    }
  };

  function tile(black) {
    var c = document.createElement('canvas'), pen = c.getContext('2d'), x, y;
    c.width = c.height = 8;
    for (y = 0; y < 8; y++) { for (x = 0; x < 8; x++) { if (black(x, y)) { pen.fillRect(x, y, 1, 1); } } }
    return 'background-image:url(' + c.toDataURL() + ')';
  }

  /* squares: 'dots', 'lines' or 'grey' */
  function useSquares(name) {
    var t = PATTERNS[name], el = document.getElementById('squares');
    if (!el) { el = document.createElement('style'); el.id = 'squares'; document.head.appendChild(el); }
    box.className = name;
    el.textContent = !t ? '' : '.sq.sq.sq{background-color:#fff}.sq.to b,.arrow{background-color:transparent}\n.sq,.sq.to b,.arrow{background-size:' + 8 / (window.devicePixelRatio || 1) + 'px;image-rendering:pixelated}\n' +
      '.sq.dark{' + tile(t.dark) + '}\n.sq.last{' + tile(t.last) + '}\n.sq.dark.last,.sq.to b{' + tile(t.darklast) + '}\n.arrow{' + tile(t.arrow) + '}\n';
  }

  /* Each piece is one style rule, so a square changes by changing its class. */
  function usePieces(set) {
    var css = '', p, el = document.getElementById('pieces');
    for (p in PIECES[set]) { css += 'i.' + p + '{background-image:' + picture(set, p) + '}\n.' + p + ' i{background-image:' + picture(set, p, true) + '}\n'; }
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
    arrow = document.createElement('div');
    arrow.className = 'arrow';
    arrow.hidden = true;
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
             letters: show a-h and 1-8, arrow: [from, to], marks: { square: 'last', 'sel', 'to', 'take', 'hint', or 'last' and one of the others } } */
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
    key = view.arrow ? point(view.arrow[0], view.arrow[1], view.black, view.b[view.arrow[1]]) : '';
    if (shownArrow !== key) {
      shownArrow = key;
      arrow.hidden = !key;
      arrow.style.clipPath = key && 'polygon(' + key + ')';
    }
  }

  /* The outline of an arrow, on a board 80 wide: a plain shaft from beside the piece to the middle of
     its new square, or just short of it if a piece stands there. A knight's arrow turns the corner as
     the knight does. It is see-through, so the pieces beneath it stay clear. */
  function point(from, to, black, taken) {
    var a = black ? from ^ 7 : from ^ 56, b = black ? to ^ 7 : to ^ 56;
    var x = (a & 7) * 10 + 5, y = (a >> 3) * 10 + 5, dx = (b & 7) * 10 + 5 - x, dy = (b >> 3) * 10 + 5 - y;
    var n = Math.sqrt(dx * dx + dy * dy), ux = dx / n, uy = dy / n, vx = -uy, vy = ux, SHAFT = 0.8, HEAD = 2.6, LONG = 4.4, GAP = 3.6, END = taken ? 1.5 : 0, neck;
    function outline(list) {
      return list.map(function (p) { return ((x + ux * p[0] + vx * p[1]) / 0.8).toFixed(2) + '% ' + ((y + uy * p[0] + vy * p[1]) / 0.8).toFixed(2) + '%'; }).join(',');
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
  useSquares(Store.settings.squares);
  return {
    draw: draw, fit: fit, usePieces: usePieces, useSquares: useSquares, picture: picture,
    onTap: function (f) { tap = function (i) { f(i); }; }
  };
})();
