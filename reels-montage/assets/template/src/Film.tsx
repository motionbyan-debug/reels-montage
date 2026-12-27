import {Audio, Video} from '@remotion/media';
import type {FC} from 'react';
import {useMemo} from 'react';
import {AbsoluteFill, Sequence, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {CaptionTrack} from './Captions';
import {GraphicView} from './graphics';
import {FONTS, useFonts} from './fonts';
import {focusAt, pagesOf, spansOf, splitAt, toFrame, type Edit, type Span} from './timeline';

// One kept stretch of the recording, cropped around the face.
const Take: FC<{edit: Edit; span: Span; spans: Span[]; zoom: number}> = ({edit, span, spans, zoom}) => {
  const frame = useCurrentFrame();
  const {width: W, height: H, source: src, fps} = edit;
  const split = splitAt(edit, spans, frame + span.from);
  // Less than half the zoom-out the box allows, so the face stays large in the lower half.
  const box = {top: split * H * 0.5, height: H * (1 - split * 0.5)};
  const scale = Math.max(W / src.width, (H * (1 - split * 0.25)) / src.height) * zoom;
  const [w, h] = [src.width * scale, src.height * scale];
  const face = focusAt(edit.focus, span.start + frame / fps);
  const clamp = (v: number, min: number) => Math.min(0, Math.max(min, v));
  const left = clamp(W / 2 - face.x * w, W - w);
  const top = clamp(box.height * 0.42 - face.y * h, box.height - h);
  return (
    <div style={{position: 'absolute', left: 0, top: box.top, width: W, height: box.height, overflow: 'hidden'}}>
      <Video
        src={staticFile(src.file)}
        trimBefore={Math.round(span.start * fps)}
        volume={(f) => Math.min(1, (f + 1) / 2, (span.frames - f) / 2)}
        objectFit="fill"
        style={{position: 'absolute', left, top, width: w, height: h, maxWidth: 'none'}}
      />
    </div>
  );
};

export const Film: FC<{edit: Edit}> = ({edit}) => {
  useFonts();
  const {fps} = useVideoConfig();
  const spans = useMemo(() => spansOf(edit), [edit]);
  const pages = useMemo(() => pagesOf(edit, spans), [edit, spans]);
  return (
    <AbsoluteFill style={{backgroundColor: edit.theme.ground, fontFamily: FONTS.plex, color: edit.theme.text, direction: 'ltr'}}>
      {spans.map((span, i) => (
        <Sequence key={span.start} name={`take ${i + 1}`} from={span.from} durationInFrames={span.frames} layout="none">
          <Take edit={edit} span={span} spans={spans} zoom={i % 2 ? edit.punch : 1} />
        </Sequence>
      ))}
      {edit.graphics.map((g) => {
        const from = toFrame(spans, g.start, fps);
        const frames = toFrame(spans, g.end, fps) - from;
        if (frames < 2) return null;
        return (
          <Sequence key={g.id} name={`${g.type} ${g.id}`} from={from} durationInFrames={frames} layout="none">
            <GraphicView edit={edit} spans={spans} graphic={g} from={from} frames={frames} />
            {g.layout === 'over' ? null : <Audio src={staticFile('sfx/whoosh.wav')} volume={edit.sfx.volume} />}
          </Sequence>
        );
      })}
      {edit.captions.show ? <CaptionTrack edit={edit} spans={spans} pages={pages} /> : null}
    </AbsoluteFill>
  );
};
