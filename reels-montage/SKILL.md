---
name: reels-montage
description: مونتاج ريلز. Edits a recording of someone talking to camera into a finished vertical reel (MP4) - removes pauses and bad takes, reframes on the face at every cut, burns word-by-word captions (Arabic first), adds motion graphics and images that build with the speech, sound effects, and opens a browser editor for manual changes. Use whenever someone has a talking video and wants it edited, cut, captioned or turned into a reel, Short or TikTok, or says "منتج لي هالمقطع", "سو لي ريلز من هالفيديو", "قص الوقفات", "حط كتابة على الفيديو". Not for videos made from an idea with no footage.
---

# Reels Montage

Take a talking recording and return a vertical reel. Speak the person's dialect, and keep technical details out of the chat unless they ask.

## 1. Set up and analyze

If they have not said, ask once: roughly how long the reel should be, whether they want graphics or only cuts and captions, and brand colors if any. Defaults: keep everything worth keeping, graphics on, template colors.

The first run downloads about 1 GB (packages plus the speech model). Say so and get a yes first. Needs Node 18.18+ and ffmpeg; if ffmpeg is missing, run `npm install ffmpeg-static` in the project folder.

```bash
node <skill>/scripts/new-project.mjs <folder> <video>
cd <folder> && node scripts/analyze.mjs
```

`analyze` never touches the original video. It writes `src/edit.json`, the whole edit in one file, and prints the transcript with times. Options: `--lang en`, `--pause 0.5` (keep more breathing room), `--no-speech`. Re-running it replaces the edit, so do that only before editing starts.

## 2. Edit by reading

Work through the transcript before drawing anything:

1. **Fix the words.** Speech recognition mishears names, dialect and numbers. Correct `text` in `words`, keep the times. If a word is truly unclear, ask rather than guess: wrong captions are put in the person's mouth.
2. **Cut.** Add `{"start", "end", "why"}` to `cuts` for repeated takes (keep the last good one), false starts and tangents. Never cut so that the meaning changes. Tell the person which sentences were removed.
3. **Open strong.** If the best line is late, suggest starting there, but do not reorder without asking.

All times everywhere in `edit.json` are seconds in the original recording, so cutting something never moves anything else.

## 3. Add graphics

Read `references/graphics.md`. Add a graphic only where seeing helps: a number, a list, a comparison, a place, a process. About one every 5 to 8 seconds, leaving the face alone in between, because people connect with the face.

Before downloading any image or logo, list everything you want and where it comes from, and ask once. Record sources in `CREDITS.md`.

## 4. Check and render

```bash
node scripts/stills.mjs 1 4.5 9       # seconds of the finished reel, writes out/still-*.png
node scripts/render.mjs               # writes out/reel.mp4
```

Look at a still inside every graphic and a few of the plain shots. Check that the face is in frame and not covered, captions are readable and spelled right, and nothing sits under the app buttons. Word times are estimated inside each phrase, so check a few quick words and nudge them if the highlight is off. Then render.

## 5. Hand over with the editor

Send `out/reel.mp4`, one line on what was cut, and offer the editor. If this is running on their own computer:

```bash
node scripts/editor.mjs               # http://127.0.0.1:4310
```

They can fix words, bring back a cut, drag graphics, restyle captions and export, all saved to `edit.json`. Read the file again before your next change, since they may have edited it. On a cloud machine the link will not open for them, so make the changes yourself.

If the face is badly framed, set `focus` to `[{"t":0,"x":0.5,"y":0.35}]` (0 to 1 across the original frame).
