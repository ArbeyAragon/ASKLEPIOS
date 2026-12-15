"""Assemble the ASKLEPIOS demo video from the recorded clips and the narration.
usage: python3 assemble.py <rec dir> <heritage.mp4> <out.mp4>"""
import json, os, subprocess, sys

here = os.path.dirname(os.path.abspath(__file__))
rec, heritage, out = sys.argv[1:4]
marks = json.load(open(os.path.join(rec, 'marks.json')))
tmp = rec
V = "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,fps=30,format=yuv420p"


def run(*a):
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', *a], check=True)


def dur(f):
    o = subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).strip()
    if o and o != b'N/A':
        return float(o)
    # screencast webm has no duration header: take the last video packet time
    o = subprocess.check_output(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'packet=pts_time',
                                 '-of', 'csv=p=0', f]).split()
    return max(float(x) for x in o if x.replace(b'.', b'').isdigit())


def with_voice(video, voice, outp, lead=0.3):
    d = dur(video)
    run('-i', video, '-i', voice, '-filter_complex',
        f"[0:v]{V}[v];[1:a]adelay={int(lead*1000)}|{int(lead*1000)},apad,atrim=0:{d},aresample=48000[a]",
        '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-crf', '20', '-preset', 'medium', '-c:a', 'aac', '-b:a', '160k', '-t', str(d), outp)


A = lambda n: os.path.join(here, n + '.aiff')
parts = []
with_voice(os.path.join(rec, 'title.webm'), A('title'), os.path.join(tmp, 'p0.mp4')); parts.append('p0.mp4')
with_voice(heritage, A('heritage'), os.path.join(tmp, 'p1.mp4')); parts.append('p1.mp4')
# twin: every scene's narration at its recorded start time
scenes = [m for m in marks if m['id'] != 'end']
twin = os.path.join(rec, 'twin.webm')
d = dur(twin)
inputs, filt = ['-i', twin], []
for k, m in enumerate(scenes):
    inputs += ['-i', A(m['id'])]
    ms = int((m['t'] + 0.25) * 1000)
    filt.append(f"[{k+1}:a]adelay={ms}|{ms},aresample=48000[a{k}]")
filt.append(''.join(f'[a{k}]' for k in range(len(scenes))) + f"amix=inputs={len(scenes)}:normalize=0,apad,atrim=0:{d}[a]")
filt.append(f"[0:v]{V}[v]")
run(*inputs, '-filter_complex', ';'.join(filt), '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-crf', '20', '-preset', 'medium',
    '-c:a', 'aac', '-b:a', '160k', '-t', str(d), os.path.join(tmp, 'p2.mp4')); parts.append('p2.mp4')
with_voice(os.path.join(rec, 'outro.webm'), A('outro'), os.path.join(tmp, 'p3.mp4')); parts.append('p3.mp4')
with open(os.path.join(tmp, 'parts.txt'), 'w') as f:
    f.write(''.join(f"file '{os.path.join(tmp, p)}'\n" for p in parts))
run('-f', 'concat', '-safe', '0', '-i', os.path.join(tmp, 'parts.txt'), '-c', 'copy', '-movflags', '+faststart', out)
print(out, round(dur(out), 1), 's')
