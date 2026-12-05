#!/usr/bin/env python3
"""Cut each recorded scene to its narration length and join them into one 720p video.

  python3 compose.py <takeDir> <out.mp4> [audioDir]

With audioDir (s1.mp3 … s8.mp3) the narration is mixed in; without it the video is silent.
Targets < 10 MB for a ~3 minute video (two-pass, ~320 kbps video, 64 kbps mono audio).
"""
import json, subprocess, sys, os

SCENES = ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8']
# Narration lengths in seconds (ElevenLabs takes), plus a short breath between scenes.
AUDIO = {'s1': 25.44, 's2': 31.52, 's3': 21.68, 's4': 22.56, 's5': 19.68, 's6': 13.52, 's7': 17.04, 's8': 26.56}
GAP = 0.45
VIDEO_KBPS = 320

take, out = sys.argv[1], sys.argv[2]
audio_dir = sys.argv[3] if len(sys.argv) > 3 else None
offsets = {}
for f in sorted(os.listdir(take)):
    if f.startswith('offsets') and f.endswith('.json'):
        offsets.update(json.load(open(os.path.join(take, f))))

parts, durs = [], []
for i, s in enumerate(SCENES):
    d = AUDIO[s] + (1.2 if s == SCENES[-1] else GAP)
    seg = os.path.join(take, f'{s}.cut.mp4')
    fade = f'fade=t=in:st=0:d=0.25,fade=t=out:st={d - 0.25:.2f}:d=0.25'
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-ss', f'{offsets[s]:.3f}', '-i', os.path.join(take, f'{s}.webm'), '-t', f'{d:.3f}',
                    '-vf', f'fps=30,scale=1280:720,tpad=stop_mode=clone:stop_duration=2,{fade}', '-t', f'{d:.3f}', '-an', '-c:v', 'libx264', '-crf', '14', '-preset', 'veryfast', seg], check=True)
    parts.append(seg); durs.append(d)

lst = os.path.join(take, 'list.txt')
open(lst, 'w').write(''.join(f"file '{p}'\n" for p in parts))
joined = os.path.join(take, 'joined.mp4')
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', joined], check=True)

inputs, amap = ['-i', joined], []
if audio_dir:
    # Each narration clip starts where its scene starts.
    t, filt = 0.0, []
    for i, s in enumerate(SCENES):
        inputs += ['-i', os.path.join(audio_dir, f'{s}.mp3')]
        filt.append(f'[{i + 1}:a]adelay={int(t * 1000)}:all=1[a{i}]')
        t += durs[i]
    filt.append(''.join(f'[a{i}]' for i in range(len(SCENES))) + f'amix=inputs={len(SCENES)}:normalize=0,loudnorm=I=-16:TP=-1.5[a]')
    amap = ['-filter_complex', ';'.join(filt), '-map', '0:v', '-map', '[a]', '-c:a', 'aac', '-b:a', '64k', '-ac', '1']
enc = ['-c:v', 'libx264', '-b:v', f'{VIDEO_KBPS}k', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-tune', 'stillimage']
log = os.path.join(take, 'x264')
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', joined, *enc, '-pass', '1', '-passlogfile', log, '-an', '-f', 'mp4', '/dev/null'], check=True)
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', *inputs, *(amap or ['-an']), *enc, '-pass', '2', '-passlogfile', log, '-movflags', '+faststart', out], check=True)
print(out, round(os.path.getsize(out) / 1e6, 2), 'MB', round(sum(durs), 1), 's')
