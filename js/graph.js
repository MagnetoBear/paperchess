/* Who was ahead, move by move: White's share of the winning chances in white, Black's in the board's grey. */
var Graph = (function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';

  function part(tag, set, into) {
    var e = document.createElementNS(NS, tag), k;
    for (k in set) { e.setAttribute(k, set[k]); }
    into.appendChild(e);
    return e;
  }

  /* chances: White's, from 0 to 100, one for each position. keys: numbers of the key moves, marked below the line.
     go(n) is called with the move that was tapped, or with a key move if one is close. */
  function draw(chances, keys, width, height, go) {
    var last = chances.length - 1, svg = document.createElementNS(NS, 'svg'), line, now;
    function x(n) { return last ? n / last * (width - 2) + 1 : 1; }
    function y(c) { return 2 + (100 - c) / 100 * (height - 4); }
    svg.setAttribute('width', width);
    svg.setAttribute('height', height);
    svg.setAttribute('class', 'graph');
    line = chances.map(function (c, n) { return x(n).toFixed(1) + ' ' + y(c).toFixed(1); }).join('L');
    part('path', { d: 'M1 1L' + line + 'L' + (width - 1) + ' 1Z', fill: '#bbb' }, svg);
    part('path', { d: 'M0 ' + height / 2 + 'H' + width, stroke: '#666', 'stroke-width': 1 }, svg);
    part('path', { d: 'M' + line, fill: 'none', stroke: '#000', 'stroke-width': height > 50 ? 2 : 1.5 }, svg);
    if (height > 50) { keys.forEach(function (n) { part('path', { d: 'M' + x(n).toFixed(1) + ' ' + (height - 8) + 'V' + height, stroke: '#000', 'stroke-width': 2 }, svg); }); }
    part('rect', { x: 0.5, y: 0.5, width: width - 1, height: height - 1, fill: 'none', stroke: '#000' }, svg);
    now = part('path', { d: '', stroke: '#000', 'stroke-width': 3 }, svg);
    svg.addEventListener('click', function (e) {
      var at = e.clientX - svg.getBoundingClientRect().left, n = Math.max(1, Math.min(last, Math.round((at - 1) / (width - 2) * last))), near = 12;
      keys.forEach(function (k) { if (Math.abs(x(k) - at) < near) { near = Math.abs(x(k) - at); n = k; } });
      go(n);
    });
    svg.show = function (n) { now.setAttribute('d', 'M' + x(n).toFixed(1) + ' 0V' + height); };
    return svg;
  }

  return { draw: draw };
})();
