/* Keeps settings and games on the device. If the browser refuses, they last until the page is closed. */
var Store = (function () {
  'use strict';
  var memory = {};
  function get(name, otherwise) {
    var s = null;
    try { s = localStorage.getItem('paperchess.' + name); } catch (e) { /* not allowed */ }
    if (s === null && memory.hasOwnProperty(name)) { s = memory[name]; }
    if (s === null) { return otherwise; }
    try { return JSON.parse(s); } catch (e) { return otherwise; }
  }
  function set(name, value) {
    var s = JSON.stringify(value);
    memory[name] = s;
    try { localStorage.setItem('paperchess.' + name, s); } catch (e) { /* full or not allowed */ }
  }

  var settings = { pieces: 'mpchess', squares: 'dots', letters: false, dots: true, ahead: true, stops: true, two: 'still' }, saved = get('settings', {}), k;
  for (k in saved) { settings[k] = saved[k]; }
  function choose(name, value) { settings[name] = value; set('settings', settings); }
  return { get: get, set: set, settings: settings, choose: choose };
})();
