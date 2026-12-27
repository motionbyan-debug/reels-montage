import {Composition} from 'remotion';
import raw from './edit.json';
import {Film} from './Film';
import {lengthOf, spansOf, type Edit} from './timeline';

export const Root = () => (
  <Composition
    id="Film"
    component={Film}
    width={1080}
    height={1920}
    fps={30}
    durationInFrames={1}
    defaultProps={{edit: raw as unknown as Edit}}
    calculateMetadata={({props: {edit}}) => ({
      width: edit.width, height: edit.height, fps: edit.fps, durationInFrames: lengthOf(spansOf(edit)),
    })}
  />
);
