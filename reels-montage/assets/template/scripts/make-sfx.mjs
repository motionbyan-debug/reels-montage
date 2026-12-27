#!/usr/bin/env node
// Synthesizes every sound effect, so nothing needs a license or a download.
import {mkdirSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const RATE = 48000;
const TAU = Math.PI * 2;
const dir = fileURLToPath(new URL('../public/sfx/', import.meta.url));
mkdirSync(dir, {recursive: true});

const save = (name, seconds, fn) => {
  const n = Math.round(seconds * RATE);
  const x = Float64Array.from({length: n}, (_, i) => fn(i / RATE, i / n));
  const peak = x.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-9);
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  x.forEach((v, i) => {
    const fade = Math.min(1, (n - 1 - i) / 240); // no click at the end
    b.writeInt16LE(Math.round((v / peak) * 0.8 * fade * 32767), 44 + i * 2);
  });
  writeFileSync(`${dir}${name}.wav`, b);
};

let seed = 7;
const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;

// Swept band-pass (state variable filter) over noise.
let low = 0, band = 0;
save('whoosh', 0.7, (t, p) => {
  const f = 2 * Math.sin((Math.PI * (300 + 1900 * Math.sin(p * Math.PI))) / RATE);
  low += f * band;
  band += f * (noise() - low - 0.6 * band);
  return band * Math.sin(p * Math.PI) ** 2;
});

let phase = 0;
save('pop', 0.16, (t) => {
  phase += (TAU * (240 + 520 * Math.exp(-t * 45))) / RATE;
  return Math.sin(phase) * Math.exp(-t * 28) * Math.min(1, t * 800);
});

save('tick', 0.06, (t) => (Math.sin(TAU * 2100 * t) + 0.3 * noise()) * Math.exp(-t * 110));

let climb = 0;
save('rise', 0.8, (t, p) => {
  climb += (TAU * (220 + 440 * p * p)) / RATE;
  return (Math.sin(climb) + 0.3 * Math.sin(2 * climb)) * p * (1 - p) ** 0.6;
});

save('chime', 1.6, (t) =>
  [[784, 0], [1175, 0.09], [1568, 0.18]].reduce((sum, [f, at]) =>
    t < at ? sum : sum + Math.sin(TAU * f * (t - at)) * Math.exp(-(t - at) * 4) * Math.min(1, (t - at) * 300), 0));

console.log('Sound effects written to public/sfx');
