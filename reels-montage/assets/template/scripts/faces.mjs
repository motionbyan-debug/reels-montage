// Finds the speaker's face once a second and returns a calm path for the crop.
import {createRequire} from 'node:module';
import {dirname, join} from 'node:path';
import {ffmpeg} from './lib.mjs';

const FPS = 1;

export const findFocus = async (video, source) => {
  const require = createRequire(import.meta.url);
  const tf = require('@tensorflow/tfjs');
  const wasm = require('@tensorflow/tfjs-backend-wasm');
  wasm.setWasmPaths(join(dirname(require.resolve('@tensorflow/tfjs-backend-wasm/package.json')), 'dist') + '/');
  await tf.setBackend('wasm');
  await tf.ready();
  const faceapi = require('@vladmandic/face-api/dist/face-api.node-wasm.js');
  await faceapi.nets.ssdMobilenetv1.loadFromDisk(join(dirname(require.resolve('@vladmandic/face-api/package.json')), 'model'));

  const k = 480 / Math.max(source.width, source.height);
  const [w, h] = [source.width, source.height].map((v) => Math.max(2, Math.round((v * k) / 2) * 2));
  const {out} = await ffmpeg(['-v', 'error', '-i', video, '-vf', `fps=${FPS},scale=${w}:${h}`, '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-']);
  const size = w * h * 3;
  const found = [];
  let last;
  for (let i = 0; (i + 1) * size <= out.length; i++) {
    const image = tf.tensor3d(new Uint8Array(out.subarray(i * size, (i + 1) * size)), [h, w, 3], 'int32');
    const faces = await faceapi.detectAllFaces(image, new faceapi.SsdMobilenetv1Options({minConfidence: 0.6}));
    image.dispose();
    const options = faces.map(({box, score}) => ({x: (box.x + box.width / 2) / w, y: (box.y + box.height / 2) / h, size: box.width / w, score}));
    // Prefer the big face near where the last one was, so a passer-by does not steal the shot.
    const rank = (f) => f.size * f.score - (last ? Math.hypot(f.x - last.x, f.y - last.y) * 0.3 : 0);
    const best = options.sort((a, b) => rank(b) - rank(a))[0];
    if (best) { last = best; found.push({t: i / FPS, x: best.x, y: best.y}); }
  }
  if (!found.length) return [];
  const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
  const path = [];
  for (const f of found) {
    const near = found.filter((g) => Math.abs(g.t - f.t) <= 1.5);
    const p = {t: f.t, x: +median(near.map((g) => g.x)).toFixed(3), y: +median(near.map((g) => g.y)).toFixed(3)};
    const prev = path.at(-1);
    // Ignore small sways; the frame should only move when the person really does.
    if (!prev) path.push(p);
    else if (Math.hypot(p.x - prev.x, p.y - prev.y) > 0.04) {
      if (p.t - prev.t > 0.8) path.push({...prev, t: p.t - 0.8});
      path.push(p);
    }
  }
  return path;
};
