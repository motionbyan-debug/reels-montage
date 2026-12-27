// Everything in edit.json is timed in seconds of the ORIGINAL recording.
// This file is the only place that converts to frames of the finished reel.
export type Cut = {start: number; end: number; why?: string; off?: boolean};
export type Word = {text: string; start: number; end: number};
export type Focus = {t: number; x: number; y: number};
export type Layout = 'split' | 'full' | 'over';
export type Graphic = {id: string; start: number; end: number; layout: Layout; type: string; props: Record<string, any>};
export type Captions = {
  show: boolean; style: 'plain' | 'box' | 'outline'; font: 'plex' | 'cairo' | 'tajawal';
  size: number; color: string; accent: string; y: number; perPage: number;
};
export type Theme = {ground: string; raised: string; text: string; quiet: string; accent: string};
export type Edit = {
  fps: number; width: number; height: number;
  source: {file: string; width: number; height: number; duration: number};
  cuts: Cut[]; words: Word[]; focus: Focus[]; graphics: Graphic[];
  punch: number; captions: Captions; theme: Theme; sfx: {volume: number};
};
export type Span = {start: number; end: number; from: number; frames: number};

const MIN_SPAN = 0.1;

// What survives the cuts, in order, with its place in the finished reel.
export const spansOf = (edit: Edit): Span[] => {
  const {fps, source} = edit;
  const cuts = edit.cuts.filter((c) => !c.off && c.end > c.start).sort((a, b) => a.start - b.start);
  const spans: Span[] = [];
  let at = 0;
  let from = 0;
  const keep = (start: number, end: number) => {
    if (end - start < MIN_SPAN) return;
    const frames = Math.max(1, Math.round((end - start) * fps));
    spans.push({start, end, from, frames});
    from += frames;
  };
  for (const c of cuts) {
    if (c.start > at) keep(at, Math.min(c.start, source.duration));
    at = Math.max(at, c.end);
  }
  if (at < source.duration) keep(at, source.duration);
  return spans;
};

export const lengthOf = (spans: Span[]) => {
  const last = spans.at(-1);
  return last ? last.from + last.frames : 1;
};

// A moment inside a cut maps to where the reel picks up again.
export const toFrame = (spans: Span[], t: number, fps: number) => {
  for (const s of spans) {
    if (t < s.start) return s.from;
    if (t <= s.end) return Math.min(s.from + s.frames, s.from + Math.round((t - s.start) * fps));
  }
  return lengthOf(spans);
};

export const toSource = (spans: Span[], frame: number, fps: number) => {
  const s = spans.find((x) => frame < x.from + x.frames) ?? spans.at(-1);
  return s ? s.start + (frame - s.from) / fps : 0;
};

export type Page = {words: {text: string; from: number; to: number}[]; from: number; to: number};

// Captions: a few words at a time, broken at sentence ends, pauses and cuts.
export const pagesOf = (edit: Edit, spans: Span[]): Page[] => {
  const {fps} = edit;
  const pages: Page[] = [];
  let open: Page | null = null;
  let lastEnd = 0;
  let lastSpan = -1;
  for (const w of [...edit.words].sort((a, b) => a.start - b.start)) {
    const mid = (w.start + w.end) / 2;
    const span = spans.findIndex((s) => mid >= s.start && mid <= s.end);
    if (span < 0 || !w.text.trim()) continue;
    const from = toFrame(spans, w.start, fps);
    const to = Math.max(from + 1, toFrame(spans, w.end, fps));
    if (!open || span !== lastSpan || w.start - lastEnd > 0.45 || open.words.length >= edit.captions.perPage) {
      open = {words: [], from, to};
      pages.push(open);
    }
    open.words.push({text: w.text.trim(), from, to});
    open.to = to;
    lastEnd = w.end;
    lastSpan = span;
    if (/[.!?؟،,؛]$/.test(w.text.trim())) open = null;
  }
  // Hold each page a moment, without running into the next one.
  pages.forEach((p, i) => {
    p.to = Math.min(p.to + Math.round(fps * 0.35), pages[i + 1]?.from ?? lengthOf(spans));
  });
  return pages;
};

const ramp = (p: number) => { const x = Math.min(1, Math.max(0, p)); return x * x * (3 - 2 * x); };

// 0 = speaker fills the screen, 1 = speaker in the lower half.
export const splitAt = (edit: Edit, spans: Span[], frame: number) => {
  const move = edit.fps * 0.4;
  const joined: [number, number][] = [];
  edit.graphics
    .filter((g) => g.layout === 'split')
    .map((g) => [toFrame(spans, g.start, edit.fps), toFrame(spans, g.end, edit.fps)] as [number, number])
    .filter(([a, b]) => b > a)
    .sort((a, b) => a[0] - b[0])
    .forEach(([a, b]) => {
      const last = joined.at(-1);
      if (last && a - last[1] < move) last[1] = Math.max(last[1], b); // stay split between neighbors
      else joined.push([a, b]);
    });
  return joined.reduce((m, [a, b]) => Math.max(m, Math.min(ramp((frame - a) / move), ramp((b - frame) / move))), 0);
};

export const focusAt = (focus: Focus[], t: number) => {
  if (!focus.length) return {x: 0.5, y: 0.38};
  const i = focus.findIndex((f) => f.t > t);
  if (i === 0) return focus[0];
  if (i < 0) return focus[focus.length - 1];
  const [a, b] = [focus[i - 1], focus[i]];
  const p = (t - a.t) / (b.t - a.t);
  return {x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p};
};
