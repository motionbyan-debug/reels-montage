#!/usr/bin/env node
import {renderMedia} from '@remotion/renderer';
import {renameSync, rmSync} from 'node:fs';
import {openFilm} from './film.mjs';
import {ffmpeg} from './lib.mjs';

const film = await openFilm();
let shown = -1;
await renderMedia({
  ...film, codec: 'h264', crf: 18, outputLocation: 'out/draft.mp4',
  onProgress: ({progress}) => {
    const step = Math.floor(progress * 20);
    if (step > shown) console.log(`${(shown = step) * 5}%`);
  },
});
// Even out the loudness to what the apps expect.
await ffmpeg(['-v', 'error', '-y', '-i', 'out/draft.mp4', '-c:v', 'copy', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', 'out/new.mp4']);
renameSync('out/new.mp4', 'out/reel.mp4');
rmSync('out/draft.mp4');
console.log('out/reel.mp4');
