#!/usr/bin/env node
// Usage: node scripts/stills.mjs 0.5 3 6.5   (times in seconds)
import {renderStill} from '@remotion/renderer';
import {openFilm} from './film.mjs';

const times = process.argv.slice(2).map(Number);
if (!times.length || times.some((t) => !(t >= 0))) {
  console.error('Give one or more times in seconds.');
  process.exit(1);
}
const film = await openFilm();
for (const t of times) {
  const frame = Math.min(film.composition.durationInFrames - 1, Math.round(t * film.composition.fps));
  const output = `out/still-${t}s.png`;
  await renderStill({...film, frame, output});
  console.log(output);
}
