/* What the person sees: a page of words, or a board with a line above and a row of words below. */
var Screen = (function () {
  'use strict';
  var list = document.getElementById('list'), play = document.getElementById('play');
  var status = document.getElementById('status'), words = document.getElementById('words'), shownWords = '';

  function make(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) { e.className = cls; }
    if (text) { e.textContent = text; }
    return e;
  }

  /* items: { title } | { text, quiet } | { label } | { row, note, value, go } | { choices, value, pick } */
  function page(items) {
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
      if (it.id) { e.id = it.id; }
      list.appendChild(e);
    });
    play.hidden = true;
    list.hidden = false;
    window.scrollTo(0, 0);
  }

  function choices(it) {
    var e = make('div', 'choices');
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
    return e;
  }

  function board() {
    list.hidden = true;
    play.hidden = false;
    window.scrollTo(0, 0);
    Board.fit();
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

  /* Clears what earlier pictures left behind on the screen: all black, then drawn afresh. */
  function refresh() {
    var b = make('div');
    b.id = 'blank';
    document.body.appendChild(b);
    setTimeout(function () { b.style.background = '#fff'; }, 350);
    setTimeout(function () { document.body.removeChild(b); }, 700);
  }

  window.addEventListener('resize', function () { if (!play.hidden) { Board.fit(); } });
  return { page: page, board: board, say: say, row: row, refresh: refresh, onBoard: function () { return !play.hidden; } };
})();
