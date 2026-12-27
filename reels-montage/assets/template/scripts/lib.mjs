import {spawnSync} from 'node:child_process';
import {existsSync, readFileSync, renameSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

export const root = fileURLToPath(new URL('..', import.meta.url));
export const editPath = `${root}src/edit.json`;
export const readEdit = () => JSON.parse(readFileSync(editPath, 'utf8'));
// Write beside the file, then swap, so a crash never leaves half an edit.
export const writeEdit = (edit) => {
  const tmp = `${editPath}.tmp`;
  writeFileSync(tmp, JSON.stringify(edit, null, 1) + '\n');
  renameSync(tmp, editPath);
};
export const fail = (message) => { console.error(message); process.exit(1); };

let binary;
export const ffmpegPath = async () => {
  if (binary) return binary;
  if (spawnSync('ffmpeg', ['-version']).status === 0) return (binary = 'ffmpeg');
  const bundled = await import('ffmpeg-static').then((m) => m.default, () => null);
  if (bundled && existsSync(bundled)) return (binary = bundled);
  return fail('ffmpeg was not found. Install it, or run: npm install ffmpeg-static');
};
export const ffmpeg = async (args, {ok = false} = {}) => {
  const r = spawnSync(await ffmpegPath(), ['-hide_banner', '-nostdin', ...args], {maxBuffer: 2 ** 31});
  if (r.error) fail(r.error.message);
  if (r.status !== 0 && !ok) fail(`ffmpeg failed:\n${r.stderr.toString().split('\n').slice(-12).join('\n')}`);
  return {out: r.stdout, log: r.stderr.toString()};
};
