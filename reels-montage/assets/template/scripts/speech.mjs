// Pauses and words. Runs entirely on this computer; the recording is never uploaded.
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createReadStream, existsSync, mkdirSync, renameSync, rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {cpus, homedir} from 'node:os';
import {join} from 'node:path';
import {fail} from './lib.mjs';

export const RATE = 16000;
const HOP = 160; // 10ms

const URL_ = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-whisper-turbo.tar.bz2';
const SHA = 'b11acbbcd660b44a8e0df33724feb5aaa709cf65668f2823d59f656312544f22';

const hash = (file) => new Promise((done, reject) => {
  const h = createHash('sha256');
  createReadStream(file).on('data', (d) => h.update(d)).on('end', () => done(h.digest('hex'))).on('error', reject);
});

const model = async () => {
  const cache = process.env.REELS_CACHE || join(homedir(), '.cache', 'reels-montage');
  const dir = join(cache, 'sherpa-onnx-whisper-turbo');
  if (existsSync(join(dir, 'ready'))) return dir;
  mkdirSync(cache, {recursive: true});
  const file = join(cache, 'model.tar.bz2');
  console.log('Downloading the speech model (about 560 MB, first time only)...');
  const get = spawnSync('curl', ['-fL', '--retry', '3', '-o', file, URL_], {stdio: ['ignore', 'ignore', 'inherit']});
  if (get.status !== 0) fail('The speech model could not be downloaded. Check the connection, or use --no-speech.');
  if ((await hash(file)) !== SHA) { rmSync(file); fail('The downloaded speech model is damaged. Run this again.'); }
  rmSync(dir, {recursive: true, force: true});
  // A relative name: Windows tar would read "C:" as a remote host.
  const un = spawnSync('tar', ['-xjf', 'model.tar.bz2'], {cwd: cache, stdio: 'inherit'});
  if (un.status !== 0) fail('The speech model could not be unpacked (tar with bzip2 is needed).');
  renameSync(file, join(dir, 'ready')); // kept as a marker only
  const {truncateSync} = await import('node:fs');
  truncateSync(join(dir, 'ready'), 0);
  return dir;
};

// Loudness per 10ms, and which of them hold speech.
export const listen = (pcm) => {
  const level = [];
  for (let i = 0; i + HOP <= pcm.length; i += HOP) {
    let sum = 0;
    for (let j = i; j < i + HOP; j++) sum += pcm[j] ** 2;
    level.push(10 * Math.log10(sum / HOP + 1e-10));
  }
  const sorted = [...level].sort((a, b) => a - b);
  const loud = sorted[Math.floor(sorted.length * 0.92)] ?? -100;
  const quiet = sorted[Math.floor(sorted.length * 0.05)] ?? -100;
  const gate = Math.max(-60, quiet + (loud - quiet) * 0.35);
  return level.map((db) => loud > -55 && db > gate);
};

export const regionsOf = (voiced, gap) => {
  const list = [];
  voiced.forEach((v, i) => {
    if (!v) return;
    const last = list.at(-1);
    if (last && i - last.b <= gap * 100) last.b = i + 1;
    else list.push({a: i, b: i + 1});
  });
  return list.filter((r) => r.b - r.a >= 12).map((r) => ({start: r.a / 100, end: r.b / 100}));
};

export const pausesOf = (voiced, duration, keep) => {
  const speech = regionsOf(voiced, keep);
  const cuts = [];
  let at = 0;
  // Leave a little air: consonants start and end quieter than the gate.
  for (const s of [...speech, {start: duration + 0.1, end: duration}]) {
    const start = at === 0 ? 0 : at + 0.14;
    const end = Math.min(duration, s.start - 0.1);
    if (end - start > 0.12) cuts.push({start: +start.toFixed(2), end: +end.toFixed(2), why: 'pause'});
    at = s.end;
  }
  return speech.length ? cuts : [];
};

// Phrases of up to 7s, so estimated word times cannot drift far.
const phrasesOf = (voiced) => {
  const list = [];
  for (const r of regionsOf(voiced, 0.18)) {
    const last = list.at(-1);
    if (last && r.start - last.end < 0.35 && r.end - last.start < 7) last.end = r.end;
    else list.push({...r});
  }
  return list.flatMap((r) => {
    const parts = Math.ceil((r.end - r.start) / 14);
    return Array.from({length: parts}, (_, i) => ({
      start: r.start + ((r.end - r.start) * i) / parts, end: r.start + ((r.end - r.start) * (i + 1)) / parts,
    }));
  });
};

// Spreads words over the voiced part of a phrase, by their length.
const place = (text, phrase, voiced) => {
  const words = text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
  const slots = [];
  for (let i = Math.round(phrase.start * 100); i < Math.round(phrase.end * 100); i++) if (voiced[i]) slots.push(i / 100);
  if (!slots.length) return [];
  const size = (w) => w.replace(/[^\p{L}\p{N}]/gu, '').length + 1.2;
  const total = words.reduce((s, w) => s + size(w), 0);
  let sum = 0;
  return words.map((w) => {
    const start = slots[Math.min(slots.length - 1, Math.floor((sum / total) * slots.length))];
    sum += size(w);
    const end = slots[Math.min(slots.length - 1, Math.ceil((sum / total) * slots.length) - 1)] + 0.01;
    return {text: w, start: +start.toFixed(2), end: +Math.max(end, start + 0.05).toFixed(2)};
  });
};

export const transcribe = async (pcm, voiced, language) => {
  const dir = await model();
  const sherpa = createRequire(import.meta.url)('sherpa-onnx-node');
  const recognizer = new sherpa.OfflineRecognizer({
    featConfig: {sampleRate: RATE, featureDim: 80},
    modelConfig: {
      whisper: {encoder: join(dir, 'turbo-encoder.int8.onnx'), decoder: join(dir, 'turbo-decoder.int8.onnx'), language, task: 'transcribe'},
      tokens: join(dir, 'turbo-tokens.txt'),
      numThreads: Math.min(8, Math.max(1, cpus().length)),
    },
  });
  const phrases = phrasesOf(voiced);
  const words = [];
  phrases.forEach((p, i) => {
    const samples = pcm.slice(Math.max(0, Math.round((p.start - 0.15) * RATE)), Math.round((p.end + 0.2) * RATE));
    const stream = recognizer.createStream();
    stream.acceptWaveform({sampleRate: RATE, samples});
    recognizer.decode(stream);
    words.push(...place(recognizer.getResult(stream).text, p, voiced));
    if (i % 5 === 4 || i === phrases.length - 1) console.log(`Transcribed ${i + 1} of ${phrases.length} phrases`);
  });
  return words;
};
