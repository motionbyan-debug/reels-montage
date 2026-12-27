#!/usr/bin/env node
// Usage: node new-project.mjs <folder> <video> [--no-install]
import {cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execSync} from 'node:child_process';

const [folder, video] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const fail = (m) => { console.error(m); process.exit(1); };
if (!folder || !video) fail('Usage: new-project.mjs <folder> <video>');
if (!existsSync(video) || !statSync(video).isFile()) fail(`Video not found: ${video}`);
const target = resolve(folder);
if (existsSync(target) && readdirSync(target).length) fail(`${target} is not empty.`);
if (/onedrive|dropbox|icloud|mobile documents|google ?drive|cloudstorage/i.test(target)) {
  console.warn('Warning: this folder looks cloud-synced. A local folder will be much faster.');
}
const skill = resolve(dirname(fileURLToPath(import.meta.url)), '..');
cpSync(join(skill, 'assets', 'template'), target, {recursive: true});
mkdirSync(join(target, 'public'), {recursive: true});
writeFileSync(join(target, '.gitignore'), 'node_modules\nout\npublic/source.mp4\n');
writeFileSync(join(target, 'input.json'), JSON.stringify({video: resolve(video)}, null, 2) + '\n');
const run = (c) => execSync(c, {cwd: target, stdio: 'inherit'});
run('node scripts/make-sfx.mjs');
if (!process.argv.includes('--no-install')) run('npm install --no-audit --no-fund');
console.log(`Ready: ${target}`);
