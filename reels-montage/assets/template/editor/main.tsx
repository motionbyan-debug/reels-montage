import {Player, type PlayerRef} from '@remotion/player';
import {useCallback, useEffect, useMemo, useRef, useState, type FC, type PointerEvent, type ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import {Film} from '../src/Film';
import {lengthOf, spansOf, toFrame, toSource, type Captions, type Edit, type Graphic, type Layout} from '../src/timeline';

const api = async (path: string, method = 'GET', body?: unknown) => {
  const r = await fetch(path, {method, headers: {'content-type': 'application/json'}, body: body === undefined ? undefined : JSON.stringify(body)});
  const data = await r.json();
  if (!r.ok) throw Object.assign(new Error(data.error), {status: r.status});
  return data;
};

const Field: FC<{label: string; children: ReactNode}> = ({label, children}) => <label className="field"><span>{label}</span>{children}</label>;
const names: Record<string, string> = {title: 'عنوان', count: 'رقم', bars: 'أعمدة', list: 'قائمة', compare: 'مقارنة', image: 'صورة', sketch: 'رسمة', custom: 'خاص'};
const round = (n: number) => Math.round(n * 100) / 100;

const App: FC<{first: Edit; version: string}> = ({first, version: v0}) => {
  const [edit, setEdit] = useState(first);
  const [past, setPast] = useState<Edit[]>([]);
  const [state, setState] = useState('كل شي محفوظ');
  const [bad, setBad] = useState(false);
  const [frame, setFrame] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [job, setJob] = useState<{state: string; text?: string}>({state: 'idle'});
  const version = useRef(v0);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const saved = useRef(first);
  const player = useRef<PlayerRef>(null);
  const track = useRef<HTMLDivElement>(null);
  const spans = useMemo(() => spansOf(edit), [edit]);
  const total = edit.source.duration;

  const change = useCallback((next: Edit, remember = true) => {
    if (remember) setPast((p) => [...p.slice(-49), edit]);
    setEdit(next);
  }, [edit]);

  // Saves run one at a time; if the file changed underneath, stop rather than overwrite it.
  const save = useCallback((value: Edit) => {
    queue.current = queue.current.then(async () => {
      if (value === saved.current) return;
      try {
        version.current = (await api('/api/edit', 'PUT', {version: version.current, edit: value})).version;
        saved.current = value;
        setState('كل شي محفوظ');
        setBad(false);
      } catch (e: any) {
        setBad(true);
        setState(e.status === 409 ? 'الملف تغيّر من مكان ثاني. حدّث الصفحة عشان تشوف آخر نسخة.' : 'ما انحفظ التعديل. تأكد إن المحرر شغال.');
        throw e;
      }
    });
    const result = queue.current;
    queue.current = result.catch(() => {});
    return result;
  }, []);

  useEffect(() => {
    if (edit === saved.current) return;
    setState('جاري الحفظ...');
    const t = setTimeout(() => { save(edit).catch(() => {}); }, 500);
    return () => clearTimeout(t);
  }, [edit, save]);

  useEffect(() => {
    const p = player.current;
    if (!p) return;
    const on = (e: {detail: {frame: number}}) => setFrame(e.detail.frame);
    p.addEventListener('frameupdate', on);
    return () => p.removeEventListener('frameupdate', on);
  }, []);

  useEffect(() => {
    if (job.state !== 'running') return;
    const t = setInterval(() => api('/api/render').then(setJob).catch(() => setJob({state: 'failed', text: 'انقطع الاتصال بالمحرر'})), 1000);
    return () => clearInterval(t);
  }, [job.state]);

  const seek = (t: number) => player.current?.seekTo(Math.min(lengthOf(spans) - 1, toFrame(spans, t, edit.fps)));
  const now = toSource(spans, frame, edit.fps);
  const at = (e: {clientX: number}) => {
    const r = track.current!.getBoundingClientRect();
    return Math.min(total, Math.max(0, ((e.clientX - r.left) / r.width) * total));
  };
  const setGraphic = (id: string, patch: Partial<Graphic>, remember = true) =>
    change({...edit, graphics: edit.graphics.map((g) => (g.id === id ? {...g, ...patch} : g))}, remember);

  const drag = (g: Graphic, part: 'all' | 'start' | 'end') => (e: PointerEvent<HTMLElement>) => {
    e.stopPropagation();
    e.preventDefault();
    setPicked(g.id);
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const origin = at(e);
    const base = edit;
    let moved = false;
    const move = (m: globalThis.PointerEvent) => {
      const by = at(m) - origin;
      if (!moved && Math.abs(by) < total * 0.002) return;
      if (!moved) { moved = true; setPast((p) => [...p.slice(-49), base]); }
      const shift = Math.min(total - g.end, Math.max(-g.start, by));
      let {start, end, props} = g;
      if (part === 'all') {
        start += shift;
        end += shift;
        // Cues inside the graphic travel with it.
        props = JSON.parse(JSON.stringify(props), (k, v) => (k === 'at' && typeof v === 'number' ? round(v + shift) : v));
      } else if (part === 'start') start = Math.min(g.end - 0.4, Math.max(0, g.start + by));
      else end = Math.max(g.start + 0.4, Math.min(total, g.end + by));
      setEdit({...base, graphics: base.graphics.map((x) => (x.id === g.id ? {...g, start: round(start), end: round(end), props} : x))});
    };
    const stop = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', stop); el.removeEventListener('pointercancel', stop); };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', stop);
    el.addEventListener('pointercancel', stop);
  };

  const c = edit.captions;
  const caption = (patch: Partial<Captions>) => change({...edit, captions: {...c, ...patch}});
  const isCut = (t: number) => edit.cuts.some((x) => !x.off && t >= x.start && t <= x.end);
  const g = edit.graphics.find((x) => x.id === picked);
  const undo = () => { const last = past.at(-1); if (last) { setPast(past.slice(0, -1)); setEdit(last); } };
  const exportReel = async () => {
    setJob({state: 'running', text: '0%'});
    try { await save(edit); setJob(await api('/api/render', 'POST', {})); } catch (e: any) { setJob({state: 'failed', text: e.message}); }
  };
  const pct = (t: number) => `${(t / total) * 100}%`;

  return (
    <>
      <header>
        <h1>محرر الريلز</h1>
        <span className={bad ? 'state error' : 'state'} role="status">{state}</span>
        <button onClick={undo} disabled={!past.length}>تراجع</button>
        {job.state === 'done' ? <a href="/out/reel.mp4" download>نزّل المقطع</a> : null}
        {job.state === 'failed' ? <span className="error">ما كمل التصدير: {job.text}</span> : null}
        <button className="main" onClick={exportReel} disabled={job.state === 'running'}>{job.state === 'running' ? `جاري التصدير ${job.text ?? ''}` : 'صدّر المقطع'}</button>
      </header>
      <div className="stage" dir="ltr">
        <Player ref={player} component={Film} inputProps={{edit}} durationInFrames={lengthOf(spans)} fps={edit.fps}
          compositionWidth={edit.width} compositionHeight={edit.height} controls acknowledgeRemotionLicense
          style={{height: '100%', maxWidth: '100%', aspectRatio: `${edit.width} / ${edit.height}`}} />
      </div>
      <div className="panel">
        {g ? (
          <section>
            <h2>{names[g.type] ?? g.type}</h2>
            <Field label="الشكل">
              <select value={g.layout} onChange={(e) => setGraphic(g.id, {layout: e.target.value as Layout})}>
                <option value="split">شاشة مقسومة</option><option value="full">شاشة كاملة</option><option value="over">فوق الفيديو</option>
              </select>
            </Field>
            <button onClick={() => { change({...edit, graphics: edit.graphics.filter((x) => x.id !== g.id)}); setPicked(null); }}>احذف الرسمة</button>
          </section>
        ) : null}
        <section>
          <h2>الكلام</h2>
          <p className="hint">عدّل الكلمة مباشرة. ولو مسحتها تختفي من الشاشة ويبقى صوتها.</p>
          <div className="words" dir={/[\u0590-\u08ff]/.test(edit.words.map((w) => w.text).join('')) ? 'rtl' : 'ltr'}>
            {edit.words.map((w, i) => (
              <input key={`${i}-${w.start}`} aria-label={`كلمة ${i + 1}`} value={w.text} size={Math.max(2, w.text.length)}
                className={`${isCut((w.start + w.end) / 2) ? 'cut' : ''} ${now >= w.start && now < (edit.words[i + 1]?.start ?? w.end) ? 'now' : ''}`}
                onFocus={() => seek(w.start)}
                onChange={(e) => change({...edit, words: edit.words.map((x, j) => (j === i ? {...x, text: e.target.value} : x))})} />
            ))}
          </div>
        </section>
        <section>
          <h2>شكل الكتابة</h2>
          <Field label="تظهر"><input type="checkbox" checked={c.show} onChange={(e) => caption({show: e.target.checked})} /></Field>
          <Field label="الستايل">
            <select value={c.style} onChange={(e) => caption({style: e.target.value as Captions['style']})}>
              <option value="plain">ظل خفيف</option><option value="box">خلفية</option><option value="outline">حد أسود</option>
            </select>
          </Field>
          <Field label="الخط">
            <select value={c.font} onChange={(e) => caption({font: e.target.value as Captions['font']})}>
              <option value="plex">بلكس</option><option value="cairo">القاهرة</option><option value="tajawal">تجوال</option>
            </select>
          </Field>
          <Field label="لون الكلام"><input type="color" value={c.color} onChange={(e) => caption({color: e.target.value})} /></Field>
          <Field label="لون الكلمة الحالية"><input type="color" value={c.accent} onChange={(e) => caption({accent: e.target.value})} /></Field>
          <Field label="الحجم"><input type="range" min={48} max={130} value={c.size} onChange={(e) => caption({size: +e.target.value})} /></Field>
          <Field label="المكان"><input type="range" min={0.15} max={0.85} step={0.01} value={c.y} onChange={(e) => caption({y: +e.target.value})} /></Field>
          <Field label="كلمات بالمرة"><input type="range" min={1} max={6} value={c.perPage} onChange={(e) => caption({perPage: +e.target.value})} /></Field>
        </section>
        <section>
          <h2>الصوت والكادر</h2>
          <Field label="المؤثرات"><input type="range" min={0} max={1} step={0.05} value={edit.sfx.volume} onChange={(e) => change({...edit, sfx: {volume: +e.target.value}})} /></Field>
          <Field label="تقريب القصّات"><input type="range" min={1} max={1.4} step={0.01} value={edit.punch} onChange={(e) => change({...edit, punch: +e.target.value})} /></Field>
        </section>
      </div>
      <div className="time">
        <div className="track" ref={track} style={{width: `${Math.max(100, total * 1.5)}%`, maxWidth: 24000}} onPointerDown={(e) => seek(at(e))}>
          <div className="base" />
          {edit.cuts.map((x, i) => (
            <button key={i} className={x.off ? 'cutbar off' : 'cutbar'} style={{left: pct(x.start), width: pct(x.end - x.start)}}
              title={x.off ? 'رجعت. اضغط عشان تقصّها' : 'مقصوصة. اضغط عشان ترجّعها'} aria-label={`قصّة ${i + 1}، ${x.off ? 'رجعت' : 'مقصوصة'}`}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => change({...edit, cuts: edit.cuts.map((y, j) => (j === i ? {...y, off: !y.off} : y))})} />
          ))}
          {edit.graphics.map((x) => (
            <div key={x.id} className={x.id === picked ? 'g on' : 'g'} tabIndex={0} role="button" aria-label={names[x.type] ?? x.type}
              style={{left: pct(x.start), width: pct(x.end - x.start)}} onPointerDown={drag(x, 'all')} onKeyDown={(e) => { if (e.key === 'Enter') setPicked(x.id); }}>
              <i onPointerDown={drag(x, 'start')} />{names[x.type] ?? x.type}<i onPointerDown={drag(x, 'end')} />
            </div>
          ))}
          <div className="head" style={{left: pct(now)}} />
        </div>
      </div>
    </>
  );
};

const root = createRoot(document.getElementById('app')!);
api('/api/edit')
  .then(({edit, version}) => root.render(<App first={edit} version={version} />))
  .catch((e) => root.render(<p className="error" style={{padding: 20}}>ما قدرت أفتح المشروع: {e.message}</p>));
