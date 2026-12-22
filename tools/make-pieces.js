// Packs a folder of piece drawings per style into pieces/<style>.js.
// node tools/make-pieces.js path/to/lila/public/piece
const fs = require('fs');

// Every colour becomes the grey that is equally light, so shading stays and tints go.
function grey(svg) {
  return svg.replace(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi, (all, hex) => {
    const c = (hex.length === 3 ? hex.replace(/./g, '$&$&') : hex).match(/../g).map(x => parseInt(x, 16) / 255);
    const light = [0.2126, 0.7152, 0.0722].reduce((sum, w, i) => sum + w * (c[i] <= 0.04045 ? c[i] / 12.92 : Math.pow((c[i] + 0.055) / 1.055, 2.4)), 0);
    const v = Math.round(255 * (light <= 0.0031308 ? 12.92 * light : 1.055 * Math.pow(light, 1 / 2.4) - 0.055)).toString(16).padStart(2, '0');
    return v[0] === v[1] ? '#' + v[0] + v[0] + v[0] : '#' + v + v + v;
  });
}

['mpchess', 'cburnett', 'merida', 'celtic'].forEach(set => {
  const out = {};
  for (const c of 'wb') {
    for (const p of 'PNBRQK') {
      out[c + p] = grey(fs.readFileSync(process.argv[2] + '/' + set + '/' + c + p + '.svg', 'utf8')).replace(/\s+/g, ' ').trim();
    }
  }
  fs.writeFileSync(__dirname + '/../pieces/' + set + '.js', 'PIECES.' + set + ' = ' + JSON.stringify(out, null, 1) + ';\n');
});
