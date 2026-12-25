/* What the person sees: a page of words, or a board with a line above and a row of words below. */
var Screen = (function () {
  'use strict';
  var list = document.getElementById('list'), play = document.getElementById('play');
  var status = document.getElementById('status'), words = document.getElementById('words'), shownWords = '';
  var taken = document.getElementById('taken'), shownTaken = '', open = '', clearing = 0;

  function make(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) { e.className = cls; }
    if (text) { e.textContent = text; }
    return e;
  }

  /* items: { title } | { text, quiet } | { label } | { row, note, value, go } | { choices, value, pick, beside }
     | { element }. beside: words to the left of the choices, on the same line. */
  function page(items) {
    var key = items.map(function (it) { return it && (it.title || it.id) || ''; }).join('');
    if (key !== open) { open = key; refresh(); }
    list.innerHTML = '';
    items.forEach(function (it, n) {
      var e, next = items[n + 1];
      if (!it) { return; }
      if (it.title) { e = make('h1', '', it.title); }
      if (it.text) { e = make('p', it.quiet ? 'quiet' : '', it.text); }
      if (it.label) { e = make('p', 'label', it.label); }
      if (it.row) {
        e = make('button', 'row' + (it.value ? ' pair' : '') + (next && next.row ? '' : ' last'));
        e.appendChild(make('span', '', it.row));
        if (it.value) { e.appendChild(make('span', '', it.value)); }
        if (it.note) { e.appendChild(make('small', '', it.note)); }
        e.addEventListener('click', it.go);
      }
      if (it.choices) { e = choices(it); }
      if (it.element) { e = it.element; }
      if (it.id) { e.id = it.id; }
      list.appendChild(e);
    });
    play.hidden = true;
    list.hidden = false;
    window.scrollTo(0, 0);
    settle();
  }

  /* Pages should not scroll. One that is a little too tall gets tighter, and only one that still
     does not fit, on a small screen, can be scrolled. */
  function settle() {
    list.className = '';
    if (left() < 0) { list.className = 'tight'; }
    document.documentElement.style.overflow = !play.hidden || left() >= 0 ? 'hidden' : '';
  }

  function choices(it) {
    var e = make('div', 'choices'), line;
    it.choices.forEach(function (c) {
      var b = make('button');
      if (c.piece) { b.appendChild(make('i')).style.backgroundImage = Board.picture(c.value, c.piece); }
      b.appendChild(make('span', '', c.name));
      b.setAttribute('aria-pressed', String(c.value === it.value));
      b.addEventListener('click', function () {
        var i;
        for (i = 0; i < e.children.length; i++) { e.children[i].setAttribute('aria-pressed', String(e.children[i] === b)); }
        it.pick(c.value);
      });
      e.appendChild(b);
    });
    if (it.beside) { line = make('div', 'beside'); line.appendChild(make('span', '', it.beside)); line.appendChild(e); return line; }
    return e;
  }

  /* What is left of the screen's height below everything on the page. */
  function left() { return window.innerHeight - Math.ceil(list.getBoundingClientRect().bottom + window.pageYOffset); }

  function board() {
    if (open !== 'board') { open = 'board'; refresh(); }
    list.hidden = true;
    play.hidden = false;
    window.scrollTo(0, 0);
    Board.fit();
    settle();
  }

  function say(text) { if (status.textContent !== text) { status.textContent = text; } }

  /* choices: [word, what it does], or [{ piece: 'wQ' }, what it does] */
  function row(items) {
    var key = items.map(function (i) { return i[0].piece || i[0]; }).join('|');
    if (key !== shownWords) {
      shownWords = key;
      words.innerHTML = '';
      items.forEach(function (i) {
        var b = make('button', '', i[0].piece ? '' : i[0]);
        if (i[0].piece) { b.appendChild(make('i', i[0].piece)); b.setAttribute('aria-label', i[0].name); }
        words.appendChild(b);
      });
    }
    items.forEach(function (i, n) { words.children[n].onclick = i[1]; });
  }

  /* The pieces each side has taken, and how far ahead it is. mine and theirs: { colour, pieces, lead } */
  function count(mine, theirs) {
    var key = JSON.stringify([mine, theirs]);
    if (key === shownTaken) { return; }
    shownTaken = key;
    taken.innerHTML = '';
    [mine, theirs].forEach(function (t) {
      var e = make('span');
      if (t) {
        t.pieces.slice().sort().forEach(function (p, n, all) { e.appendChild(make('i', t.colour + ' PNBRQK'.charAt(p) + (n && all[n - 1] !== p ? ' next' : ''))); });
        if (t.lead > 0) { e.appendChild(make('b', '', '+' + t.lead)); }
      }
      taken.appendChild(e);
    });
  }

  /* Anything else in the place of the taken pieces, such as the review's graph. */
  function strip(element) { shownTaken = ''; taken.innerHTML = ''; taken.appendChild(element); }

  /* Clears what earlier pictures left behind on the screen: all black, then all white, then what is there now.
     Every new page does this. Each step counts from when it is on the screen. */
  function refresh() {
    var b = document.getElementById('blank'), mine = ++clearing;
    function after(f) {
      requestAnimationFrame(function () { requestAnimationFrame(function () { setTimeout(function () { if (mine === clearing) { f(); } }, 350); }); });
    }
    if (!b) { b = make('div'); b.id = 'blank'; document.body.appendChild(b); }
    b.className = '';
    after(function () { b.className = 'white'; after(function () { document.body.removeChild(b); }); });
  }

  window.addEventListener('resize', function () { if (!play.hidden) { Board.fit(); } settle(); });
  return { page: page, board: board, say: say, row: row, count: count, strip: strip, left: left, refresh: refresh, onBoard: function () { return !play.hidden; } };
})();
