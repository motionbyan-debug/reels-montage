import {bundle} from '@remotion/bundler';
import {selectComposition} from '@remotion/renderer';
import {mkdirSync} from 'node:fs';
import {browserExecutable} from './chrome.mjs';
import {readEdit, root} from './lib.mjs';

export const openFilm = async () => {
  process.chdir(root);
  mkdirSync('out', {recursive: true});
  const inputProps = {edit: readEdit()};
  const serveUrl = await bundle({entryPoint: 'src/index.ts'});
  const composition = await selectComposition({serveUrl, id: 'Film', inputProps, browserExecutable});
  return {serveUrl, composition, inputProps, browserExecutable};
};
