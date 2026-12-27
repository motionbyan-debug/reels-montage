import {Audio} from '@remotion/media';
import {createContext, useContext, type FC, type ReactNode} from 'react';
import {Easing, Img, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {custom} from './custom';
import {toFrame, type Edit, type Graphic, type Span, type Theme} from './timeline';

export type GraphicProps = {w: number; h: number; u: number; theme: Theme; props: Record<string, any>};

const out = Easing.bezier(0.16, 1, 0.3, 1);
const Clock = createContext<(at: number) => number>(() => 0);
const Volume = createContext(0.25);

// `at` is a moment in the recording; without one, `fallback` seconds after the graphic starts.
export const useCue = (at: number | undefined, fallback: number) => {
  const clock = useContext(Clock);
  return at === undefined || at === null ? fallback : Math.max(0, clock(at));
};
export const useProgress = (start: number, dur = 0.55, easing = out) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  return interpolate(frame, [start * fps, (start + dur) * fps], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing});
};
export const Sound: FC<{name: 'pop' | 'tick' | 'chime' | 'rise'; at: number}> = ({name, at}) => {
  const {fps} = useVideoConfig();
  const volume = useContext(Volume);
  return <Sequence from={Math.round(at * fps)} layout="none"><Audio src={staticFile(`sfx/${name}.wav`)} volume={volume} /></Sequence>;
};
const color = (theme: Theme, c?: string) => (c && c in theme ? theme[c as keyof Theme] : c);

const Center: FC<{children: ReactNode; gap: number; pad: number}> = ({children, gap, pad}) => (
  <div style={{position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap, padding: pad, textAlign: 'center'}}>
    {children}
  </div>
);

const Up: FC<{at: number; dist?: number; children: ReactNode; style?: React.CSSProperties}> = ({at, dist = 40, children, style}) => {
  const p = useProgress(at);
  return <div style={{opacity: Math.min(1, p * 1.8), translate: `0 ${(1 - p) * dist}px`, ...style}}>{children}</div>;
};

const Title: FC<GraphicProps> = ({u, theme, props}) => {
  const at = useCue(props.at, 0.2);
  const accent: string[] = props.accent ?? [];
  return (
    <Center gap={0} pad={70 * u}>
      <div dir="auto" style={{fontSize: 112 * u, fontWeight: 700, lineHeight: 1.4, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', columnGap: 26 * u}}>
        {String(props.text ?? '').split(/\s+/).map((w, i) => (
          <Up key={i} at={at + i * 0.08} dist={60 * u} style={{color: accent.includes(w) ? theme.accent : theme.text}}>{w}</Up>
        ))}
      </div>
    </Center>
  );
};

const Count: FC<GraphicProps> = ({u, theme, props}) => {
  const at = useCue(props.at, 0.25);
  const p = useProgress(at, 1);
  const from = Number(props.from ?? 0);
  const to = Number(props.to);
  const digits = Math.max(0, ...[from, to].map((n) => (String(n).split('.')[1] ?? '').length));
  const value = (from + (to - from) * p).toLocaleString('en-US', {minimumFractionDigits: digits, maximumFractionDigits: digits});
  return (
    <Center gap={6 * u} pad={60 * u}>
      {props.label ? <Up at={0.15}><div dir="auto" style={{fontSize: 58 * u, color: theme.quiet}}>{props.label}</div></Up> : null}
      <Up at={0.15}>
        <div dir="auto" style={{fontSize: 210 * u, fontWeight: 700, lineHeight: 1.2, color: theme.accent, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums'}}>
          {props.prefix}<bdi>{value}</bdi><span style={{fontSize: 96 * u, color: theme.text}}>{props.suffix}</span>
        </div>
      </Up>
      <Sound name="tick" at={at} />
    </Center>
  );
};

type Item = {label?: string; text?: string; value?: number | string; at?: number};

const Bar: FC<GraphicProps & {item: Item; max: number; i: number; room: number}> = ({u, theme, item, max, i, room}) => {
  const at = useCue(item.at, 0.25 + i * 0.15);
  const p = useProgress(at, 0.8);
  const top = Number(item.value) === max;
  return (
    <div style={{flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', minWidth: 0}}>
      <div style={{fontSize: 50 * u, fontWeight: 700, opacity: p, color: top ? theme.accent : theme.text}}>{Number(item.value).toLocaleString('en-US')}</div>
      <div style={{width: '100%', height: Math.max(4, (Number(item.value) / max) * room) * p, backgroundColor: top ? theme.accent : theme.raised}} />
      <div dir="auto" style={{fontSize: 42 * u, lineHeight: 1.5, color: theme.quiet, whiteSpace: 'nowrap'}}>{item.label}</div>
      <Sound name="pop" at={at} />
    </div>
  );
};

const Bars: FC<GraphicProps> = (g) => {
  const items: Item[] = g.props.items ?? [];
  const max = Math.max(1e-9, ...items.map((i) => Number(i.value)));
  return (
    <div dir="rtl" style={{position: 'absolute', inset: `${g.h * 0.12}px ${90 * g.u}px`, display: 'flex', gap: 34 * g.u, alignItems: 'stretch'}}>
      {items.map((item, i) => <Bar key={i} {...g} item={item} max={max} i={i} room={g.h * 0.76 - 150 * g.u} />)}
    </div>
  );
};

const Row: FC<GraphicProps & {item: Item; i: number}> = ({u, theme, item, i}) => {
  const at = useCue(item.at, 0.4 + i * 0.4);
  return (
    <Up at={at} style={{display: 'flex', alignItems: 'center', gap: 28 * u}}>
      <div style={{width: 26 * u, height: 26 * u, flex: 'none', rotate: '45deg', backgroundColor: theme.accent}} />
      <div dir="auto" style={{fontSize: 68 * u, fontWeight: 700, lineHeight: 1.4}}>{item.text}</div>
      <Sound name="pop" at={at} />
    </Up>
  );
};

const List: FC<GraphicProps> = (g) => (
  <Center gap={30 * g.u} pad={70 * g.u}>
    {g.props.heading ? <Up at={0.15}><div dir="auto" style={{fontSize: 54 * g.u, color: g.theme.quiet}}>{g.props.heading}</div></Up> : null}
    <div dir="rtl" style={{display: 'flex', flexDirection: 'column', gap: 20 * g.u}}>
      {(g.props.items ?? []).map((item: Item, i: number) => <Row key={i} {...g} item={item} i={i} />)}
    </div>
  </Center>
);

const Side: FC<GraphicProps & {item: Item; strong: boolean; fallback: number}> = ({u, theme, item, strong, fallback}) => {
  const at = useCue(item.at, fallback);
  const p = useProgress(at);
  return (
    <div style={{flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: strong ? theme.accent : theme.raised, color: strong ? theme.ground : theme.text, clipPath: `inset(${(1 - p) * 100}% 0 0 0)`}}>
      <div dir="auto" style={{fontSize: 52 * u}}>{item.label}</div>
      <div dir="auto" style={{fontSize: 128 * u, fontWeight: 700, lineHeight: 1.3}}>{item.value}</div>
      <Sound name="pop" at={at} />
    </div>
  );
};

const Compare: FC<GraphicProps> = (g) => (
  <div style={{position: 'absolute', inset: 0, display: 'flex', flexDirection: 'row-reverse'}}>
    <Side {...g} item={g.props.right ?? {}} strong={false} fallback={0.2} />
    <Side {...g} item={g.props.left ?? {}} strong fallback={0.8} />
  </div>
);

const Picture: FC<GraphicProps> = ({w, h, u, theme, props}) => {
  const frame = useCurrentFrame();
  const p = useProgress(useCue(props.at, 0));
  const contain = props.fit === 'contain';
  return (
    <div style={{position: 'absolute', inset: 0, overflow: 'hidden', opacity: p}}>
      <Img src={staticFile(props.file)} style={{position: 'absolute', left: contain ? w * 0.15 : 0, top: contain ? h * 0.15 : 0, width: contain ? w * 0.7 : w, height: contain ? h * 0.7 : h, objectFit: contain ? 'contain' : 'cover', scale: contain ? undefined : String(1.03 + frame * 0.0006)}} />
      {props.caption ? <div dir="auto" style={{position: 'absolute', top: 40 * u, right: 40 * u, padding: `${4 * u}px ${24 * u}px`, fontSize: 40 * u, backgroundColor: theme.ground}}>{props.caption}</div> : null}
    </div>
  );
};

type Shape = {d: string; stroke?: string; fill?: string; width?: number; at?: number};
const Stroke: FC<{shape: Shape; i: number; theme: Theme}> = ({shape, i, theme}) => {
  const at = useCue(shape.at, 0.2 + i * 0.12);
  const p = useProgress(at, 0.6, Easing.inOut(Easing.cubic));
  const f = useProgress(at + 0.45, 0.35);
  if (p === 0) return null;
  return (
    <>
      {shape.fill ? <path d={shape.d} fill={color(theme, shape.fill)} opacity={f} /> : null}
      <path d={shape.d} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - p} fill="none" stroke={color(theme, shape.stroke) ?? theme.text} strokeWidth={shape.width ?? 6} strokeLinecap="round" strokeLinejoin="round" />
    </>
  );
};
const Sketch: FC<GraphicProps> = ({w, h, u, theme, props}) => (
  <Center gap={10 * u} pad={50 * u}>
    <svg viewBox={props.viewBox ?? '0 0 400 300'} style={{width: w * 0.8, height: h * (props.label ? 0.66 : 0.8)}}>
      {(props.shapes ?? []).map((s: Shape, i: number) => <Stroke key={i} shape={s} i={i} theme={theme} />)}
    </svg>
    {props.label ? <Up at={0.5}><div dir="auto" style={{fontSize: 60 * u, fontWeight: 700}}>{props.label}</div></Up> : null}
  </Center>
);

const types: Record<string, FC<GraphicProps>> = {title: Title, count: Count, bars: Bars, list: List, compare: Compare, image: Picture, sketch: Sketch};

export const GraphicView: FC<{edit: Edit; spans: Span[]; graphic: Graphic; from: number; frames: number}> = ({edit, spans, graphic: g, from, frames}) => {
  const frame = useCurrentFrame();
  const {fps, width: W, height: H, theme} = edit;
  const move = Math.min(fps * 0.4, frames / 2);
  const show = Math.min(1, frame / move, (frames - frame) / move);
  const p = Easing.inOut(Easing.cubic)(Math.max(0, show));
  const h = g.layout === 'full' ? H : g.layout === 'split' ? H / 2 : H * 0.3;
  const View = g.type === 'custom' ? custom[g.props.name] : types[g.type];
  if (!View) throw new Error(`Unknown graphic "${g.type === 'custom' ? g.props.name : g.type}" (${g.id})`);
  const over = g.layout === 'over';
  // On a full screen, content stays above the captions. Pictures and split colors run edge to edge.
  const area = g.layout === 'full' && ['count', 'bars', 'list', 'sketch'].includes(g.type) ? H * 0.64 : h;
  return (
    <Clock.Provider value={(at) => (toFrame(spans, at, fps) - from) / fps}>
      <Volume.Provider value={edit.sfx.volume}>
        <div style={{position: 'absolute', left: 0, top: over ? H * 0.1 : 0, width: W, height: h, overflow: 'hidden', opacity: over ? p : 1, translate: over ? undefined : `0 ${(p - 1) * 100}%`, backgroundColor: over ? undefined : theme.ground}}>
          <div style={{position: 'absolute', left: 0, top: 0, width: W, height: area}}><View w={W} h={area} u={Math.min(W, H) / 1080} theme={theme} props={g.props} /></div>
        </div>
      </Volume.Provider>
    </Clock.Provider>
  );
};
