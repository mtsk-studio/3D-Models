const fs = require('fs'),
  esbuild = require('esbuild')
const code = esbuild.buildSync({
  entryPoints: ['app.js'],
  loader: { '.png': 'dataurl' },
  format: 'iife',
  bundle: true,
  write: false,
  minify: true,
  legalComments: 'none',
  target: 'es2020',
}).outputFiles[0].text.replace(/[ \t]+$/gm, '')
fs.writeFileSync(
  process.env.OUT || '../public/interactive/grip.html',
  fs
    .readFileSync('index.html', 'utf8')
    .replace('/*MAIN*/', () => code.replaceAll('</script', '<\\/script'))
    .replace(
      '</body>',
      '<!--' +
        fs.readFileSync('Three-MIT.txt', 'utf8') +
        '\n' +
        fs.readFileSync('CREDITS.md', 'utf8') +
        '--></body>',
    ),
)
