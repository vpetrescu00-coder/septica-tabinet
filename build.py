#!/usr/bin/env python3
"""Asamblează index.html din bucăți: stiluri, grafică, motor de joc și interfață."""
import pathlib
d = pathlib.Path(__file__).parent
css = (d / '_css.txt').read_text(encoding='utf8') + (d / 'extra.css').read_text(encoding='utf8')
html = (d / 'shell.html').read_text(encoding='utf8')
html = html.replace('/*CSS*/', css).replace('<!--SVG-->', (d / '_svg.txt').read_text(encoding='utf8'))
html = html.replace('/*ENGINE*/', (d / 'engine.js').read_text(encoding='utf8') + '\n' + (d / 'tabinet.js').read_text(encoding='utf8') + '\n' + (d / 'toci.js').read_text(encoding='utf8'))
html = html.replace('/*UI*/', (d / 'ui.js').read_text(encoding='utf8'))
out = d / 'site'
out.mkdir(exist_ok=True)
(out / 'index.html').write_text(html, encoding='utf8')
print('scris', out / 'index.html', len(html))
