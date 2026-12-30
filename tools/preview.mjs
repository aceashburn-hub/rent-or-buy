// Builds the private preview into dist-preview/: the live files, with preview/ask.js and a notice bar.
import fs from 'node:fs';
fs.rmSync('dist-preview', { recursive: true, force: true });
fs.cpSync('site', 'dist-preview', { recursive: true });
fs.copyFileSync('preview/ask.js', 'dist-preview/ask.js');
for (const f of ['_headers', 'config.js']) fs.rmSync('dist-preview/' + f);
fs.appendFileSync('dist-preview/styles.css', '.preview{background:var(--ink);color:#fff;padding:10px 20px;text-align:center;font-size:15px;font-weight:600}\n');
