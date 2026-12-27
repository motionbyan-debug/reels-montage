# Graphics

Add objects to `graphics` in `src/edit.json`:

```json
{"id": "g1", "start": 12.4, "end": 16.8, "layout": "split", "type": "count",
 "props": {"to": 90, "from": 5, "suffix": " ريال", "label": "سعر الكيلو", "at": 13.1}}
```

`start`, `end` and every `at` are seconds in the original recording. Set `at` to the moment the matching word is spoken: a graphic that lands on its word feels edited, one that lands early gives the point away.

**layout**
- `split`: graphic in the top half, speaker below. The default.
- `full`: graphic covers the screen. Keep it under about 4 seconds.
- `over`: drawn over the video near the top with no background. Only for something small; check it misses the face.

**type and props**

| type | props |
|---|---|
| `title` | `text`, `accent` (words to color), `at` |
| `count` | `to`, `from`, `prefix`, `suffix`, `label`, `at` |
| `bars` | `items: [{label, value, at}]`; the largest is highlighted |
| `list` | `heading`, `items: [{text, at}]`, up to 4 |
| `compare` | `right: {label, value, at}`, `left: {label, value, at}` |
| `image` | `file` (inside `public/`), `caption`, `fit`: `cover` or `contain` (logos), `at` |
| `sketch` | `viewBox`, `shapes: [{d, stroke, fill, width, at}]`, `label` |
| `custom` | `name`, plus anything; the component lives in `src/custom.tsx` |

`sketch` draws SVG paths one after another, then fills them. Use it for objects: a cup, a shop, a truck. Six to twelve simple shapes with a consistent stroke look better than many details. Colors may be theme names: `accent`, `text`, `quiet`, `raised`, `ground`.

Use `custom` when nothing above fits. Follow the example in `src/custom.tsx`: animate only from `useCurrentFrame()`, size from `w`, `h` and `u`, never `Math.random()`.

**Taste**
- One idea per graphic, and few words: the captions already carry the speech.
- Do not use the same type twice in a row.
- Leave at least half a second between two graphics, or make them touch exactly.
- End a graphic at the end of a sentence, not in the middle.
- Numbers shown must be the ones spoken. Never invent data to fill a chart.

**Captions**: `captions` holds `show`, `style` (`plain`, `box`, `outline`), `font` (`plex`, `cairo`, `tajawal`), `size`, `color`, `accent`, `y` (0 top, 1 bottom), `perPage`. For most apps keep `y` between 0.6 and 0.76.

**Sound**: `sfx.volume` from 0 to 1. Keep it at 0.3 or lower, under the voice.
