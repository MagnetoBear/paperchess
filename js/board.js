/* Draws a board. Only squares that changed are touched, so an e-ink screen redraws nothing else. */
var Board = (function () {
  'use strict';
  var squares = [], shown = [], arrow = null, shownArrow = '', size = 0, tap = null, FRAME = 2, BRIEF = 600, LETTER = ' PNBRQK';
  var box = document.getElementById('board');
  /* E-ink keeps a little of a shade it had before, and shows it best on grey. It also takes a grey by way of black, so a
     whole square that changes its grey blinks. So squares never change shade: moves, dots, rings and frames are drawn in
     white on the dark squares, and white goes back to grey without a mark. Only black pieces and lines and arrows leave one, so
     on a dark square their place turns white first, and grey a moment later.
     busy[i]: the drawing that has square i between its steps, 0 if none. busy[64]: the same for the arrow.
     next: a view that came while a square it changes was busy, drawn once that square is done. */
  var busy = [], next = null, drawing = 0, hidden = true;

  function picture(set, piece) { return 'url("data:image/svg+xml,' + encodeURIComponent(PIECES[set][piece]) + '")'; }

  /* Each piece is one style rule, so a square changes by changing its class. */
  function usePieces(set) {
    var css = '', p, el = document.getElementById('pieces');
    for (p in PIECES[set]) { css += '.' + p + ' i,i.' + p + ',em.' + p + '{background-image:' + picture(set, p) + '}\n'; }
    if (!el) { el = document.createElement('style'); el.id = 'pieces'; document.head.appendChild(el); }
    el.textContent = css;
  }

  function build() {
    var i, d;
    box.innerHTML = '';
    for (i = 0; i < 64; i++) {
      d = document.createElement('div');
      d.innerHTML = '<em></em><i></i><b></b><u></u><s></s>';
      box.appendChild(d);
      squares.push(d);
      shown.push('');
      busy.push(0);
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
    hidden = true;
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
    var i, s, v, cls, key, row, col, u, l, n, plain = hidden, left = [], empty = '';
    hidden = false;
    next = null;
    drawing++;
    for (i = 0; i < 64; i++) {
      s = view.black ? i ^ 7 : i ^ 56;
      v = view.b[s];
      row = i >> 3; col = i & 7;
      cls = 'sq' + ((row + col) & 1 ? ' dark' : '') + (v ? ' ' + (v > 0 ? 'w' : 'b') + LETTER.charAt(Math.abs(v)) : '') +
        (v < 0 && view.turned ? ' turned' : '') + (view.marks[s] ? ' ' + view.marks[s] : '');
      u = view.letters && col === 0 ? String((s >> 3) + 1) : '';
      l = view.letters && row === 7 ? 'abcdefgh'.charAt(s & 7) : '';
      key = cls + u + l;
      if (busy[i] && !plain && shown[i] !== key) { next = view; continue; }
      if (busy[i] && plain || shown[i] !== key) {
        shown[i] = key;
        busy[i] = 0;
        if (first(i, cls, plain)) { left.push(i); }
        squares[i].children[3].textContent = u;
        squares[i].children[4].textContent = l;
      }
      if (!v && / dark/.test(cls)) { empty += 'M' + col * 10 + ' ' + row * 10 + 'h10v10h-10z'; }
    }
    key = view.arrow ? point(view.arrow[0], view.arrow[1], view.black, view.b[view.arrow[1]]) : '';
    if (shownArrow !== key) {
      arrow.innerHTML = (shownArrow && !plain ? fading(shownArrow, empty) : '') + (key && '<path d="' + key + '"/>');
      if (shownArrow && !plain) { left.push(64); }
      shownArrow = key;
    }
    if (left.length) {
      left.forEach(function (n) { busy[n] = drawing; });
      n = drawing;
      /* Counted from when the first step is on the screen, or a slow moment would swallow it. */
      requestAnimationFrame(function () { requestAnimationFrame(function () { setTimeout(second, BRIEF, left, n); }); });
    }
  }

  /* The first step of a square's change to cls. Says whether it needs a second. */
  function first(i, cls, plain) {
    var e = squares[i].children, was = squares[i].className, piece = /[wb][PNBRQK]/, p = piece.exec(was), now = piece.exec(cls);
    p = !plain && / dark/.test(cls) && p && (!now || now[0] !== p[0]) ? p[0] : '';
    e[0].className = p && p + (/ turned/.test(was) ? ' turned' : '');
    squares[i].className = cls;
    return p;
  }

  /* The way out for an arrow: white where it crossed empty dark squares. */
  function fading(path, empty) { return '<clipPath id="on"><path d="' + empty + '"/></clipPath><path class="white" clip-path="url(#on)" d="' + path + '"/>'; }

  function second(list, when) {
    list.forEach(function (n) {
      if (busy[n] !== when) { return; }
      busy[n] = 0;
      if (n === 64) { arrow.innerHTML = shownArrow && '<path d="' + shownArrow + '"/>'; return; }
      squares[n].children[0].className = '';
    });
    if (next) { draw(next); }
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
