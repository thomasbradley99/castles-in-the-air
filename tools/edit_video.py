"""Edit a screen recording of the game into social clips.

  python tools/edit_video.py recording.mp4 [--start S] [--end E] [--cut a-b,c-d]
                             [--gap 1.2] [--no-tighten] [--out DIR]

Makes, in DIR (default: next to the recording):
  *-16x9.mp4   1920x1080, captions burned in      (Reddit, X, LinkedIn)
  *-9x16.mp4   1080x1920, blurred backdrop        (TikTok, Reels, Shorts)
  *.srt        plain captions, for platforms that take a caption file
  *-transcript.txt  words with times, to choose --start/--end/--cut

Steps: trim to [start, end]; drop any --cut ranges; shorten silences longer
than --gap seconds (Euclid thinking) to 0.35 s; caption every word, the one
being said in gold; an end card; loudness levelled.

Needs ffmpeg and faster-whisper (local; nothing is uploaded).
"""

import argparse
import json
import os
import subprocess
import sys
import tempfile

KEEP_GAP = 0.35
END_CARD = 3.0
SITE = "castles-in-the-air.vercel.app"


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        sys.exit(f"command failed: {' '.join(cmd[:6])}...\n{r.stderr[-2000:]}")
    return r.stdout


def probe(path):
    out = json.loads(run(["ffprobe", "-v", "error", "-print_format", "json", "-show_format", "-show_streams", path]))
    v = next(s for s in out["streams"] if s["codec_type"] == "video")
    return float(out["format"]["duration"]), int(v["width"]), int(v["height"])


def transcribe(path, tmp):
    from faster_whisper import WhisperModel
    wav = os.path.join(tmp, "a.wav")
    run(["ffmpeg", "-y", "-v", "error", "-i", path, "-ac", "1", "-ar", "16000", wav])
    model = WhisperModel("small.en", compute_type="int8")
    segs, _ = model.transcribe(wav, word_timestamps=True, vad_filter=False)
    return [(w.start, w.end, w.word.strip()) for s in segs for w in s.words if w.word.strip()]


def fix_words(words, rules):
    """Replace misheard words: 'a b=c d' swaps the run of words a b for c d,
    spreading the new words over the old ones' time."""
    norm = lambda t: "".join(ch for ch in t.lower() if ch.isalnum() or ch == "'")
    for rule in [r for r in rules.split(";") if "=" in r]:
        old, new = rule.split("=", 1)
        old_w, new_w = [norm(x) for x in old.split()], new.split()
        i = 0
        while i <= len(words) - len(old_w):
            if [norm(w[2]) for w in words[i:i + len(old_w)]] == old_w:
                s0, e0 = words[i][0], words[i + len(old_w) - 1][1]
                tail = words[i + len(old_w) - 1][2][-1:] if words[i + len(old_w) - 1][2][-1:] in ".,?!" else ""
                step = (e0 - s0) / len(new_w)
                rep = [(s0 + k * step, s0 + (k + 1) * step, t) for k, t in enumerate(new_w)]
                if tail and not rep[-1][2].endswith(tail):
                    rep[-1] = (rep[-1][0], rep[-1][1], rep[-1][2] + tail)
                words[i:i + len(old_w)] = rep
                i += len(new_w)
            else:
                i += 1
    return words


def keep_ranges(words, start, end, cuts, gap, tighten):
    """The spans of the original to keep, in order."""
    spans = [(start, end)]
    for a, b in cuts:
        nxt = []
        for s, e in spans:
            if b <= s or a >= e:
                nxt.append((s, e))
                continue
            if a > s:
                nxt.append((s, a))
            if b < e:
                nxt.append((b, e))
        spans = nxt
    if tighten:
        ws = [w for w in words if start <= w[0] <= end]
        sil = []
        if ws and ws[0][0] - start > gap:
            sil.append((start, ws[0][0] - KEEP_GAP))  # dead air before the first word
        for w0, w1 in zip(ws, ws[1:]):  # Euclid thinking
            if w1[0] - w0[1] > gap:
                sil.append((w0[1] + KEEP_GAP / 2, w1[0] - KEEP_GAP / 2))
        if ws and end - ws[-1][1] > 1.5 + gap:
            sil.append((ws[-1][1] + 1.5, end))  # leave a beat after the last word
        for a, b in sil:
            nxt = []
            for s, e in spans:
                if b <= s or a >= e:
                    nxt.append((s, e))
                    continue
                if a > s:
                    nxt.append((s, a))
                if b < e:
                    nxt.append((b, e))
            spans = nxt
    return [(s, e) for s, e in spans if e - s > 0.05]


def remap(t, spans):
    """Original time -> edited time, or None if cut."""
    acc = 0.0
    for s, e in spans:
        if s <= t <= e:
            return acc + (t - s)
        acc += e - s
    return None


def ass_time(t):
    t = max(0, t)
    h, m = int(t // 3600), int(t % 3600 // 60)
    return f"{h}:{m:02d}:{t % 60:05.2f}"


def srt_time(t):
    t = max(0, t)
    ms = int(round(t * 1000))
    return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"


def phrases(words, max_words=4, max_chars=22, max_gap=0.45):
    out, cur = [], []
    for w in words:
        if cur and (len(cur) >= max_words or sum(len(x[2]) + 1 for x in cur) + len(w[2]) > max_chars or w[0] - cur[-1][1] > max_gap
                    or cur[-1][2][-1:] in ".?!"):
            out.append(cur)
            cur = []
        cur.append(w)
    if cur:
        out.append(cur)
    return out


def esc(s):
    return s.replace("\\", "").replace("{", "(").replace("}", ")")


def write_ass(path, groups, total, w, h, margin_v, size):
    head = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {w}
PlayResY: {h}
WrapStyle: 2

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,Arial Black,{size},&H00FFFFFF,&H00FFFFFF,&H00101010,&H80000000,0,0,0,0,100,100,0,0,1,{max(4, size // 12)},2,2,60,60,{margin_v},1
Style: Card,Arial Black,{int(size * 0.9)},&H00F0E8D6,&H00FFFFFF,&H00101010,&HA0000000,0,0,0,0,100,100,1,0,1,{max(3, size // 14)},0,5,80,80,0,1
Style: Site,Arial,{int(size * 0.75)},&H0080D0F0,&H00FFFFFF,&H00101010,&H00000000,1,0,0,0,100,100,1,0,1,3,0,5,80,80,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    lines = []
    for gi, g in enumerate(groups):
        g_end = g[-1][1]
        limit = groups[gi + 1][0][0] if gi + 1 < len(groups) else total
        for i, (s, e, _) in enumerate(g):
            nxt = g[i + 1][0] if i + 1 < len(g) else min(g_end + 0.25, limit)
            text = " ".join(("{\\c&H4FC8F0&}" + esc(x[2]) + "{\\c&HFFFFFF&}") if j == i else esc(x[2]) for j, x in enumerate(g))
            lines.append(f"Dialogue: 0,{ass_time(s)},{ass_time(nxt)},Cap,,0,0,0,,{text.upper()}")
    a, b = total, total + END_CARD
    lines.append(f"Dialogue: 1,{ass_time(a)},{ass_time(b)},Card,,0,0,0,,{{\\pos({w // 2},{int(h * 0.44)})\\fad(300,0)}}FREE TO PLAY IN YOUR BROWSER")
    lines.append(f"Dialogue: 1,{ass_time(a)},{ass_time(b)},Site,,0,0,0,,{{\\pos({w // 2},{int(h * 0.53)})\\fad(300,0)}}{SITE}")
    with open(path, "w") as f:
        f.write(head + "\n".join(lines) + "\n")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("src")
    ap.add_argument("--start", type=float, default=0)
    ap.add_argument("--end", type=float, default=None)
    ap.add_argument("--cut", default="", help="ranges to drop, e.g. 12.5-18,40-44")
    ap.add_argument("--gap", type=float, default=1.2, help="silences longer than this are shortened")
    ap.add_argument("--no-tighten", action="store_true")
    ap.add_argument("--out", default=None)
    ap.add_argument("--fix", default="", help="caption corrections: 'write it=Reddit;UED=Q.E.D.'")
    a = ap.parse_args()

    dur, w, h = probe(a.src)
    end = min(a.end or dur, dur)
    out_dir = a.out or os.path.dirname(os.path.abspath(a.src))
    base = os.path.join(out_dir, os.path.splitext(os.path.basename(a.src))[0] + "-edit")
    cuts = [tuple(float(x) for x in r.split("-")) for r in a.cut.split(",") if r.strip()]

    with tempfile.TemporaryDirectory() as tmp:
        print("transcribing…")
        words = transcribe(a.src, tmp)
        with open(base + "-transcript.txt", "w") as f:
            f.write("\n".join(f"{s:7.2f} {e:7.2f}  {t}" for s, e, t in words))

        words = fix_words(words, a.fix)
        spans = keep_ranges(words, a.start, end, cuts, a.gap, not a.no_tighten)
        total = sum(e - s for s, e in spans)
        kept = []
        for s, e, t in words:
            ns, ne = remap(s, spans), remap(e, spans)
            if ns is not None and ne is not None:
                kept.append((ns, ne, t))
        groups = phrases(kept)

        # captions file
        with open(base + ".srt", "w") as f:
            for i, g in enumerate(groups, 1):
                f.write(f"{i}\n{srt_time(g[0][0])} --> {srt_time(g[-1][1])}\n{' '.join(x[2] for x in g)}\n\n")

        # the edit: keep the spans, then hold the last frame for the end card
        parts = "".join(
            f"[0:v]trim={s}:{e},setpts=PTS-STARTPTS[v{i}];[0:a]atrim={s}:{e},asetpts=PTS-STARTPTS[a{i}];"
            for i, (s, e) in enumerate(spans))
        cat = "".join(f"[v{i}][a{i}]" for i in range(len(spans))) + f"concat=n={len(spans)}:v=1:a=1[cv][ca];"
        hold = f"[cv]tpad=stop_mode=clone:stop_duration={END_CARD}[hv];[ca]apad=pad_dur={END_CARD},loudnorm=I=-14:TP=-1.5:LRA=11[aout];"

        ass_h = os.path.join(tmp, "h.ass")
        write_ass(ass_h, groups, total, 1920, 1080, 70, 70)
        land = (hold + "[hv]scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=0x10183a,"
                f"fade=t=out:st={total + 0.1}:d=0.6:color=0x10183a,ass={ass_h}[vout]")
        print("rendering 16:9…")
        run(["ffmpeg", "-y", "-v", "error", "-i", a.src, "-filter_complex", parts + cat + land,
             "-map", "[vout]", "-map", "[aout]", "-c:v", "libx264", "-preset", "medium", "-crf", "20",
             "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", base + "-16x9.mp4"])

        ass_v = os.path.join(tmp, "v.ass")
        write_ass(ass_v, groups, total, 1080, 1920, 470, 92)
        vert = (hold + "[hv]split[bgsrc][fg];"
                "[bgsrc]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=30:3,eq=brightness=-0.18[bg];"
                "[fg]scale=1080:-2[fgs];[bg][fgs]overlay=0:(H-h)/2-140,"
                f"fade=t=out:st={total + 0.1}:d=0.6:color=0x10183a,ass={ass_v}[vout]")
        print("rendering 9:16…")
        run(["ffmpeg", "-y", "-v", "error", "-i", a.src, "-filter_complex", parts + cat + vert,
             "-map", "[vout]", "-map", "[aout]", "-c:v", "libx264", "-preset", "medium", "-crf", "21",
             "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", base + "-9x16.mp4"])

    print(f"done: {total + END_CARD:.1f}s (from {end - a.start:.1f}s), {len(spans)} pieces")
    for suf in ("-16x9.mp4", "-9x16.mp4", ".srt", "-transcript.txt"):
        print("  " + base + suf)


if __name__ == "__main__":
    main()
