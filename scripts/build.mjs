import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const outDir = path.join(root, 'www');

const filesToCopy = [
  'index.html',
  'styles.css',
  'app.js',
  'i18n.js',
  'manifest.webmanifest',
  'sw.js',
];

const dirsToCopy = ['icons'];

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

for (const file of filesToCopy) {
  const src = path.join(root, file);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(outDir, file));
  }
}

for (const dir of dirsToCopy) {
  const srcDir = path.join(root, dir);
  const destDir = path.join(outDir, dir);
  if (fs.existsSync(srcDir)) {
    fs.cpSync(srcDir, destDir, { recursive: true });
  }
}

console.log('Built static web bundle into www/');
