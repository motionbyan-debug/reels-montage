import type {CSSProperties, FC} from 'react';
import {interpolate, Sequence, useCurrentFrame} from 'remotion';
import {FONTS} from './fonts';
import {splitAt, toFrame, type Edit, type Page, type Span} from './timeline';

const PageView: FC<{edit: Edit; spans: Span[]; page: Page}> = ({edit, spans, page}) => {
  const frame = useCurrentFrame() + page.from;
  const c = edit.captions;
  const split = splitAt(edit, spans, frame);
  const pop = interpolate(frame - page.from, [0, 4], [0.92, 1], {extrapolateRight: 'clamp'});
  // Full-screen graphics can be any color, so captions get a backing there.
  const covered = edit.graphics.some((g) => g.layout === 'full' && frame >= toFrame(spans, g.start, edit.fps) && frame < toFrame(spans, g.end, edit.fps));
  const look: CSSProperties =
    c.style === 'box' || covered ? {backgroundColor: 'rgba(0,0,0,0.78)', borderRadius: c.size * 0.22, padding: `${c.size * 0.02}px ${c.size * 0.3}px`}
    : c.style === 'outline' ? {WebkitTextStroke: `${c.size * 0.16}px #000`, paintOrder: 'stroke fill'}
    : {textShadow: `0 ${c.size * 0.03}px ${c.size * 0.16}px rgba(0,0,0,0.75), 0 0 ${c.size * 0.05}px rgba(0,0,0,0.6)`};
  // While the screen is split, captions sit on the seam between graphic and face.
  const y = c.y + (0.5 - c.y) * split;
  return (
    <div style={{position: 'absolute', left: 0, right: 0, top: `${y * 100}%`, translate: '0 -50%', scale: String(pop), display: 'flex', justifyContent: 'center', padding: '0 6%'}}>
      <div dir="auto" style={{fontFamily: FONTS[c.font], fontWeight: 700, fontSize: c.size, lineHeight: 1.45, textAlign: 'center', color: c.color, ...look}}>
        {page.words.map((w, i) => {
          const next = page.words[i + 1]?.from ?? Infinity;
          return (
            <span key={i} style={{color: frame >= w.from && frame < next ? c.accent : c.color}}>
              {i ? ' ' : ''}{w.text}
            </span>
          );
        })}
      </div>
    </div>
  );
};

export const CaptionTrack: FC<{edit: Edit; spans: Span[]; pages: Page[]}> = ({edit, spans, pages}) => {
  // A full-screen graphic already carries the words, unless it asks for captions.
  const hidden = edit.graphics
    .filter((g) => g.layout === 'full' && g.type === 'title')
    .map((g) => [toFrame(spans, g.start, edit.fps), toFrame(spans, g.end, edit.fps)]);
  return pages
    .filter((p) => p.to > p.from && !hidden.some(([a, b]) => p.from >= a && p.from < b))
    .map((p) => (
      <Sequence key={`${p.from}-${p.words[0].text}`} name={p.words.map((w) => w.text).join(' ')} from={p.from} durationInFrames={p.to - p.from} layout="none">
        <PageView edit={edit} spans={spans} page={p} />
      </Sequence>
    ));
};
