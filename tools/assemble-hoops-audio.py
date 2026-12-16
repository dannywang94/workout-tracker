import subprocess, numpy as np, sys, json
SR = 32000
TOTAL = 1485
N = SR * (TOTAL + 2)
rng = np.random.default_rng(7)

def load(n):
    p = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'/home/claude/clips/{n:02d}.mp3', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True)
    x = np.frombuffer(p.stdout, dtype=np.float32).copy()
    # trim leading/trailing silence a little, normalise each clip's loudness
    a = np.abs(x)
    idx = np.where(a > 0.02)[0]
    if len(idx):
        x = x[max(0, idx[0] - int(0.03 * SR)): idx[-1] + int(0.08 * SR)]
    rms = np.sqrt(np.mean(x ** 2)) + 1e-9
    x = x * (0.11 / rms)
    return np.clip(x, -1, 1)

# block starts from hoopsPlan
B = {'Intro': 0, 'W1': 45, 'W2': 165, 'Ladder': 285, 'Layups': 585, 'Breather': 825, 'Pressure': 885, 'Game': 1185, 'Cool': 1365}
voice = np.zeros(N, dtype=np.float32)
fx = np.zeros(N, dtype=np.float32)
placed = []

def put(buf, x, t, g=1.0):
    i = int(t * SR)
    j = min(N, i + len(x))
    buf[i:j] += x[:j - i] * g

plan = [(1, 0), (2, 45), (3, 75), (4, 105), (5, 135), (6, 155),
        (7, 165), (8, 195), (9, 225), (10, 270),
        (11, 285), (12, 345), (13, 435), (14, 525), (15, 573),
        (16, 585), (17, 645), (18, 705), (19, 765), (20, 815),
        (21, 825), (22, 833), (23, 875),
        (24, 885), (25, 975), (26, 1065), (27, 1155), (28, 1173),
        (29, 1185)]
flav = [30, 32, 33, 34, 35, 36, 37, 38, 39, 40]
for k, c in enumerate(flav):
    o = 1185 + 38 + 14 * k
    plan.append((c, o))
    plan.append((31, o + 4 - 0.12))
plan += [(41, 1365), (42, 1375), (43, 1390), (44, 1405), (45, 1420), (46, 1450), (47, 1470)]
for n, t in plan:
    x = load(n)
    put(voice, x, t)
    placed.append((n, t, round(len(x) / SR, 2)))
# overlap check
placed.sort(key=lambda p: p[1])
for a, b in zip(placed, placed[1:]):
    if a[1] + a[2] > b[1] + 0.05:
        print('OVERLAP', a, b)
last = placed[-1]
print('last clip ends', last[1] + last[2])

# ---- effects: chimes at block starts, claps, buzzers
def chime():
    t = np.arange(int(0.5 * SR)) / SR
    a = np.sin(2 * np.pi * 660 * t) * np.exp(-t * 9)
    b = np.sin(2 * np.pi * 880 * t) * np.exp(-t * 7)
    out = np.zeros(int(0.5 * SR)); out += a * 0.5
    d = int(0.13 * SR); out[d:] += b[:len(out) - d] * 0.5
    return out.astype(np.float32)
def clap():
    n = int(0.09 * SR); x = rng.uniform(-1, 1, n) * (1 - np.arange(n) / n) ** 3
    x = np.diff(x, prepend=0) * 1.5
    return (x * 0.7).astype(np.float32)
def buzz():
    n = int(0.55 * SR); t = np.arange(n) / SR
    x = np.sign(np.sin(2 * np.pi * 196 * t)) * 0.5 + np.sign(np.sin(2 * np.pi * 203 * t)) * 0.3
    env = np.minimum(1, t / 0.01) * np.minimum(1, (0.55 - t) / 0.08)
    return (x * env * 0.28).astype(np.float32)
ch, cl, bz = chime(), clap(), buzz()
for t in B.values():
    put(fx, ch, t, 0.5)
for t in [141, 147, 153, 153.8]:
    put(fx, cl, t, 1.0)
for k in range(10):
    put(fx, bz, 1185 + 38 + 14 * k + 9, 1.0)
# end-of-session chime
put(fx, ch, 1482, 0.4)

# ---- music bed
BPM = 100
beat = 60 / BPM
bar = 4 * beat
prog = [(57, [57, 60, 64]), (53, [53, 57, 60]), (48, [48, 52, 55]), (55, [55, 59, 62])]  # Am F C G
mtof = lambda m: 440 * 2 ** ((m - 69) / 12)
music = np.zeros(N, dtype=np.float32)

def kick():
    n = int(0.28 * SR); t = np.arange(n) / SR
    f = 45 + 90 * np.exp(-t * 28)
    ph = 2 * np.pi * np.cumsum(f) / SR
    return (np.sin(ph) * np.exp(-t * 11) * 0.9).astype(np.float32)
def snare():
    n = int(0.2 * SR); t = np.arange(n) / SR
    x = rng.uniform(-1, 1, n) * np.exp(-t * 22) * 0.45 + np.sin(2 * np.pi * 190 * t) * np.exp(-t * 30) * 0.3
    return x.astype(np.float32)
def hat():
    n = int(0.05 * SR); t = np.arange(n) / SR
    x = np.diff(rng.uniform(-1, 1, n), prepend=0) * np.exp(-t * 90)
    return (x * 0.25).astype(np.float32)
def note(f, d, kind):
    n = int(d * SR); t = np.arange(n) / SR
    if kind == 'bass':
        x = np.sin(2 * np.pi * f * t) + 0.35 * np.sin(4 * np.pi * f * t)
        env = np.minimum(1, t / 0.01) * np.exp(-t * 3.2)
        return (x * env * 0.45).astype(np.float32)
    # pad: soft detuned saws via few harmonics
    x = np.zeros(n)
    for h in range(1, 6):
        x += np.sin(2 * np.pi * f * h * t) / h + np.sin(2 * np.pi * f * 1.004 * h * t) / h
    env = np.minimum(1, t / 0.25) * np.minimum(1, (d - t) / 0.3)
    return (x * env * 0.06).astype(np.float32)
K, S_, H_ = kick(), snare(), hat()

# intensity per block: 0 soft pad only, 1 pad+bass+hat, 2 +kick on 1&3 +snare, 3 full four-on-floor + 8th hats
inten = [(0, 0), (45, 1), (165, 1), (285, 2), (585, 3), (825, 0), (885, 2), (1185, 3), (1365, 0), (1485, 0)]
def level(t):
    lv = 0
    for s, v in inten:
        if t >= s: lv = v
    return lv
nbars = int(TOTAL / bar) + 2
for b in range(nbars):
    t0 = b * bar
    if t0 > TOTAL: break
    lv = level(t0)
    root, tri = prog[b % 4]
    for m in tri:
        put(music, note(mtof(m + 12), bar, 'pad'), t0, 1.0 if lv else 0.7)
    if lv >= 1:
        for e in range(8):
            if lv == 1 and e % 2: continue
            put(music, note(mtof(root - 12 + (12 if e in (3, 7) and lv >= 2 else 0)), beat * 0.9, 'bass'), t0 + e * beat / 2, 1.0)
        for e in range(8):
            if lv == 1 and e % 2 == 0: continue
            put(music, H_, t0 + e * beat / 2, 0.8 if lv < 3 else 1.0)
    if lv >= 2:
        for q in range(4):
            if lv == 3 or q in (0, 2):
                put(music, K, t0 + q * beat, 0.9)
            if q in (1, 3):
                put(music, S_, t0 + q * beat, 0.9)
    if lv == 3:
        for e in range(8):
            put(music, H_, t0 + e * beat / 2 + beat / 4, 0.5)

# fade music in/out
music[:SR * 3] *= np.linspace(0, 1, SR * 3)
music[int((TOTAL - 4) * SR):] *= np.linspace(1, 0, N - int((TOTAL - 4) * SR))

# ---- sidechain duck: music dips while the coach talks
env = np.abs(voice)
w = int(0.15 * SR)
c = np.cumsum(np.insert(env, 0, 0))
sm = (c[w:] - c[:-w]) / w
sm = np.concatenate([sm, np.zeros(N - len(sm))])
gate = (sm > 0.012).astype(np.float32)
# smooth gate with attack/release
k1 = int(0.12 * SR)
g = np.convolve(gate, np.ones(k1) / k1, mode='same')
g = np.maximum(g, np.roll(g, -int(0.15 * SR)))  # duck slightly before
g = np.convolve(g, np.ones(int(0.25 * SR)) / int(0.25 * SR), mode='same')
duck = 1 - 0.68 * np.clip(g, 0, 1)
musicd = music * duck

mix = voice * 1.0 + fx * 0.55 + musicd * 0.5
peak = np.max(np.abs(mix))
mix = mix * (0.89 / peak)
# soft limiter
mix = np.tanh(mix * 1.15) / np.tanh(1.15)
mix = mix[: SR * TOTAL]
pcm = (np.clip(mix, -1, 1) * 32767).astype('<i2').tobytes()
p = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', 'loudnorm=I=-16:TP=-2:LRA=8', '-ar', str(SR), '-c:a', 'libmp3lame', '-b:a', '64k', '/home/claude/hoops-opening-night.mp3'], input=pcm, capture_output=True)
print(p.stderr.decode()[:300])
json.dump(placed, open('/home/claude/placed.json', 'w'))
print('peak before', peak)
