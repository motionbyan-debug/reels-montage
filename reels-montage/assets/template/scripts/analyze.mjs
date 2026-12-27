#!/usr/bin/env node
// Usage: node scripts/analyze.mjs [--lang ar] [--pause 0.35] [--no-speech]
import {existsSync, mkdirSync, readFileSync} from 'node:fs';
import {findFocus} from './faces.mjs';
import {fail, ffmpeg, readEdit, root, writeEdit} from './lib.mjs';
import {listen, pausesOf, RATE, transcribe} from './speech.mjs';

const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? fallback : process.argv[i + 1]; };
const pause = Number(arg('pause', 0.35));
if (!(pause > 0)) fail('--pause must be a number of seconds.');
const {video} = JSON.parse(readFileSync(`${root}input.json`, 'utf8'));
if (!existsSync(video)) fail(`Video not found: ${video}`);

const edit = readEdit();
const file = `${root}public/source.mp4`;
mkdirSync(`${root}public`, {recursive: true});

const {log: info} = await ffmpeg(['-i', video], {ok: true});
if (!/Stream.*Video:/.test(info)) fail('This file has no video in it.');
if (!/Stream.*Audio:/.test(info)) fail('This video has no sound, so there is no speech to edit by.');
if (/arib-std-b67|smpte2084/.test(info)) console.warn('Note: this is an HDR recording. Colors may look pale; compare a still with the original.');

console.log('Preparing a working copy...');
// Steady frame rate and frequent keyframes keep sound, cuts and scrubbing exact.
await ffmpeg(['-v', 'error', '-y', '-i', video, '-map', '0:v:0', '-map', '0:a:0',
  '-vf', `fps=${edit.fps},scale=w='trunc(iw*min(1,1440/min(iw,ih))/2)*2':h='trunc(ih*min(1,1440/min(iw,ih))/2)*2',setsar=1,format=yuv420p`,
  '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-g', '15', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-af', 'aresample=async=1:first_pts=0',
  '-movflags', '+faststart', file]);
const {log} = await ffmpeg(['-i', file], {ok: true});
const [, width, height] = log.match(/Video:.*?(\d{2,5})x(\d{2,5})/) ?? fail('Could not read the prepared video.');
const {out} = await ffmpeg(['-v', 'error', '-i', file, '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-']);
const pcm = new Float32Array(out.buffer.slice(out.byteOffset, out.byteOffset + out.length - (out.length % 4)));
const [, hh, mm, ss] = log.match(/Duration: (\d+):(\d+):([\d.]+)/);
edit.source = {file: 'source.mp4', width: Number(width), height: Number(height), duration: Math.min(+hh * 3600 + +mm * 60 + +ss, pcm.length / RATE)};

const voiced = listen(pcm);
edit.cuts = pausesOf(voiced, edit.source.duration, pause);
edit.graphics = [];
console.log('Looking for the face...');
const focus = await findFocus(file, edit.source);
edit.focus = focus.length ? focus : [{t: 0, x: 0.5, y: 0.38}];
if (!focus.length) console.warn('No face was found; the frame stays centered.');
edit.words = process.argv.includes('--no-speech') ? [] : await transcribe(pcm, voiced, arg('lang', 'ar'));
writeEdit(edit);

const cut = edit.cuts.reduce((s, c) => s + c.end - c.start, 0);
console.log(`\n${edit.source.duration.toFixed(1)}s recorded, ${edit.cuts.length} pauses removed, ${(edit.source.duration - cut).toFixed(1)}s left.\n`);
let line = [];
edit.words.forEach((w, i) => {
  line.push(w);
  const next = edit.words[i + 1];
  if (!next || next.start - w.end > 0.35 || line.length >= 12) {
    console.log(`${line[0].start.toFixed(2).padStart(7)} - ${w.end.toFixed(2).padEnd(7)} ${line.map((x) => x.text).join(' ')}`);
    line = [];
  }
});
