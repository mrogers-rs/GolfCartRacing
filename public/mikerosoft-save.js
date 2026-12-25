/* MikeroSoft save relay. Inside the MikeroSoft Games home-screen app, iPhones don't keep a framed
   game's storage between launches, so this mirrors the game's localStorage to the launcher and,
   when the launcher's copy is newer, restores it and reloads once.
   Load first in <head>: <script src="mikerosoft-save.js" data-game="<id>"></script> */
(function () {
  var me = document.currentScript, id = me && me.getAttribute('data-game');
  var LAUNCHER = 'https://mikerosoftgames.pages.dev', STAMP = 'mikerosoft:savedAt', RELOAD = 'mikerosoft:restored';
  if (!id || window.top === window) return;
  var ls; try { ls = window.localStorage; } catch (e) { return; }
  function dump() { var o = {}; for (var i = 0; i < ls.length; i++) { var k = ls.key(i); if (k !== RELOAD) o[k] = ls.getItem(k); } return JSON.stringify(o); }
  var timer = null, set = Storage.prototype.setItem, rem = Storage.prototype.removeItem;
  function send() { timer = null; try { window.parent.postMessage({ type: 'mikerosoft:save', game: id, data: dump() }, LAUNCHER); } catch (e) {} }
  function changed(k) { if (k === STAMP || k === RELOAD) return; set.call(ls, STAMP, String(Date.now())); if (!timer) timer = setTimeout(send, 250); }
  Storage.prototype.setItem = function (k, v) { set.call(this, k, v); if (this === ls) changed(k); };
  Storage.prototype.removeItem = function (k) { rem.call(this, k); if (this === ls) changed(k); };
  window.addEventListener('message', function (e) {
    var d = e.data;
    if (e.origin !== LAUNCHER || !d || d.type !== 'mikerosoft:data' || d.game !== id) return;
    if (!d.data) { if (ls.length) send(); return; }
    var theirs; try { theirs = JSON.parse(d.data); } catch (err) { return; }
    var mine = +ls.getItem(STAMP) || 0, them = +theirs[STAMP] || 0;
    if (them > mine && !sessionStorage.getItem(RELOAD)) {
      for (var k in theirs) set.call(ls, k, theirs[k]);
      try { sessionStorage.setItem(RELOAD, '1'); } catch (err) {}
      location.reload();
    } else if (mine > them) send();
  });
  try { window.parent.postMessage({ type: 'mikerosoft:load', game: id }, LAUNCHER); } catch (e) {}
})();
