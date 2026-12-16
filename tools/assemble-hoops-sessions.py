"""Build session audio tracks. usage: assemble2.py <session> <variant>
sessions: on (Opening Night), q10 (Quick 10), g7 (Game 7). variants: full, voice, light, beeps."""
import subprocess, numpy as np, sys, json
SR = 32000
rng = np.random.default_rng(7)
C1 = '/home/claude/clips/%02d.mp3'
C2 = '/home/claude/clips2/%s.mp3'

def cl(n): return C1 % n if isinstance(n, int) else C2 % n

def load(n):
    p = subprocess.run(['ffmpeg', '-v', 'error', '-i', cl(n), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True)
    x = np.frombuffer(p.stdout, dtype=np.float32).copy()
    idx = np.where(np.abs(x) > 0.02)[0]
    if len(idx): x = x[max(0, idx[0] - int(0.03 * SR)): idx[-1] + int(0.08 * SR)]
    x = x * (0.11 / (np.sqrt(np.mean(x ** 2)) + 1e-9))
    return np.clip(x, -1, 1)

W1 = [(2, 0), (3, 30), (4, 60), (5, 90), (6, 110)]; W1_CLAPS = [96, 102, 108, 108.8]
LAD = [(11, 0), (12, 60), (13, 150), (14, 240), (15, 288)]
PRE = [(24, 0), (25, 90), (26, 180), (27, 270), (28, 288)]
FLAV = [30, 32, 33, 34, 35, 36, 37, 38, 39, 40]
def gamewin(base, sh=0):
    items = [(29, base + sh * 0), ]
    buz = []
    for k, c in enumerate(FLAV):
        o = base + sh + 38 + 14 * k
        items += [(c, o), (31, o + 4 - 0.12)]
        buz.append(o + 9)
    return items, buz

def session(name):
    items, claps, buz, blocks, inten = [], [], [], [], []
    if name == 'on':
        items = [(1, 0), (2, 45), (3, 75), (4, 105), (5, 135), (6, 155), (7, 165), (8, 195), (9, 225), (10, 270),
                 (11, 285), (12, 345), (13, 435), (14, 525), (15, 573), (16, 585), (17, 645), (18, 705), (19, 765), (20, 815),
                 (21, 825), (22, 833), (23, 875), (24, 885), (25, 975), (26, 1065), (27, 1155), (28, 1173), (29, 1185)]
        g, buz = gamewin(1185); items += g[1:]
        items += [(41, 1365), (42, 1375), (43, 1390), (44, 1405), (45, 1420), (46, 1450), (47, 1470)]
        claps = [141, 147, 153, 153.8]
        blocks = [0, 45, 165, 285, 585, 825, 885, 1185, 1365]
        inten = [(0, 0), (45, 1), (165, 1), (285, 2), (585, 3), (825, 0), (885, 2), (1185, 3), (1365, 0), (1485, 0)]
        total = 1485
    elif name == 'q10':
        items = [('q_intro', 0)] + [(c, 20 + o) for c, o in W1] + [(c, 140 + o) for c, o in LAD]
        g, buz = gamewin(440); items += g
        items += [('q_outro', 620)]
        claps = [20 + o for o in W1_CLAPS]
        blocks = [0, 20, 140, 440, 620]
        inten = [(0, 0), (20, 1), (140, 2), (440, 3), (620, 0), (645, 0)]
        total = 645
    elif name == 'g7':
        items = [('g_intro', 0)] + [(c, 20 + o) for c, o in W1]
        items += [('g_n1', 140)] + [(c, 148 + o) for c, o in LAD] + [('g_ladder', 140 + 208)]
        items += [('g_n2', 448)] + [(c, 455 + o) for c, o in PRE] + [('g_press', 448 + 142)]
        items += [('g_n3', 755)]
        g, buz = gamewin(755, 8)
        items += [(29, 763)] + g[1:]
        items += [('g_outro', 945)]
        claps = [20 + o for o in W1_CLAPS]
        blocks = [0, 20, 140, 448, 755, 945]
        inten = [(0, 0), (20, 1), (140, 2), (448, 2), (755, 3), (945, 0), (970, 0)]
        total = 970
    return items, claps, buz, blocks, inten, total

def build(name, variant):
    items, claps, buz, blocks, inten, TOTAL = session(name)
    if variant == 'light':
        items = [(n, t) for n, t in items if n not in (1, 9, 11, 16, 22, 24, 29, 45)]
    if variant == 'beeps':
        items = [(n, t) for n, t in items if n == 31]
    N = SR * (TOTAL + 2)
    voice = np.zeros(N, dtype=np.float32); fx = np.zeros(N, dtype=np.float32)
    def put(buf, x, t, g=1.0):
        i = int(t * SR); j = min(N, i + len(x))
        if j > i: buf[i:j] += x[:j - i] * g
    placed = []
    for n, t in items:
        x = load(n); put(voice, x, t); placed.append((str(n), t, round(len(x) / SR, 2)))
    placed.sort(key=lambda p: p[1])
    for a, b in zip(placed, placed[1:]):
        if a[1] + a[2] > b[1] + 0.05: print('OVERLAP', a, b)
    if placed: print('last clip ends', placed[-1][1] + placed[-1][2], 'of', TOTAL)
    def chime():
        t = np.arange(int(0.5 * SR)) / SR
        out = np.sin(2 * np.pi * 660 * t) * np.exp(-t * 9) * 0.5
        d = int(0.13 * SR); out[d:] += (np.sin(2 * np.pi * 880 * t) * np.exp(-t * 7) * 0.5)[:len(out) - d]
        return out.astype(np.float32)
    def clap():
        n = int(0.09 * SR); x = rng.uniform(-1, 1, n) * (1 - np.arange(n) / n) ** 3
        return (np.diff(x, prepend=0) * 1.5 * 0.7).astype(np.float32)
    def buzz():
        n = int(0.55 * SR); t = np.arange(n) / SR
        x = np.sign(np.sin(2 * np.pi * 196 * t)) * 0.5 + np.sign(np.sin(2 * np.pi * 203 * t)) * 0.3
        return (x * np.minimum(1, t / 0.01) * np.minimum(1, (0.55 - t) / 0.08) * 0.28).astype(np.float32)
    ch, cp, bz = chime(), clap(), buzz()
    for t in blocks: put(fx, ch, t, 0.5)
    for t in claps: put(fx, cp, t, 1.0)
    for t in buz: put(fx, bz, t, 1.0)
    put(fx, ch, TOTAL - 3, 0.4)
    music = np.zeros(N, dtype=np.float32)
    if variant != 'voice':
        BPM = 100; beat = 60 / BPM; bar = 4 * beat
        prog = [(57, [57, 60, 64]), (53, [53, 57, 60]), (48, [48, 52, 55]), (55, [55, 59, 62])]
        mtof = lambda m: 440 * 2 ** ((m - 69) / 12)
        def kick():
            n = int(0.28 * SR); t = np.arange(n) / SR
            ph = 2 * np.pi * np.cumsum(45 + 90 * np.exp(-t * 28)) / SR
            return (np.sin(ph) * np.exp(-t * 11) * 0.9).astype(np.float32)
        def snare():
            n = int(0.2 * SR); t = np.arange(n) / SR
            return (rng.uniform(-1, 1, n) * np.exp(-t * 22) * 0.45 + np.sin(2 * np.pi * 190 * t) * np.exp(-t * 30) * 0.3).astype(np.float32)
        def hat():
            n = int(0.05 * SR); t = np.arange(n) / SR
            return (np.diff(rng.uniform(-1, 1, n), prepend=0) * np.exp(-t * 90) * 0.25).astype(np.float32)
        def note(f, d, kind):
            n = int(d * SR); t = np.arange(n) / SR
            if kind == 'bass':
                x = np.sin(2 * np.pi * f * t) + 0.35 * np.sin(4 * np.pi * f * t)
                return (x * np.minimum(1, t / 0.01) * np.exp(-t * 3.2) * 0.45).astype(np.float32)
            x = np.zeros(n)
            for h in range(1, 6): x += np.sin(2 * np.pi * f * h * t) / h + np.sin(2 * np.pi * f * 1.004 * h * t) / h
            return (x * np.minimum(1, t / 0.25) * np.minimum(1, (d - t) / 0.3) * 0.06).astype(np.float32)
        K, S_, H_ = kick(), snare(), hat()
        def level(t):
            lv = 0
            for s, v in inten:
                if t >= s: lv = v
            return lv
        for b in range(int(TOTAL / bar) + 2):
            t0 = b * bar
            if t0 > TOTAL: break
            lv = level(t0); root, tri = prog[b % 4]
            for m in tri: put(music, note(mtof(m + 12), bar, 'pad'), t0, 1.0 if lv else 0.7)
            if lv >= 1:
                for e in range(8):
                    if lv == 1 and e % 2: continue
                    put(music, note(mtof(root - 12 + (12 if e in (3, 7) and lv >= 2 else 0)), beat * 0.9, 'bass'), t0 + e * beat / 2)
                for e in range(8):
                    if lv == 1 and e % 2 == 0: continue
                    put(music, H_, t0 + e * beat / 2, 0.8 if lv < 3 else 1.0)
            if lv >= 2:
                for q in range(4):
                    if lv == 3 or q in (0, 2): put(music, K, t0 + q * beat, 0.9)
                    if q in (1, 3): put(music, S_, t0 + q * beat, 0.9)
            if lv == 3:
                for e in range(8): put(music, H_, t0 + e * beat / 2 + beat / 4, 0.5)
        music[:SR * 3] *= np.linspace(0, 1, SR * 3)
        music[int((TOTAL - 4) * SR):] *= np.linspace(1, 0, N - int((TOTAL - 4) * SR))
    env = np.abs(voice); w = int(0.15 * SR)
    c = np.cumsum(np.insert(env, 0, 0)); sm = (c[w:] - c[:-w]) / w
    sm = np.concatenate([sm, np.zeros(N - len(sm))])
    gate = (sm > 0.012).astype(np.float32); k1 = int(0.12 * SR)
    g = np.convolve(gate, np.ones(k1) / k1, mode='same')
    g = np.maximum(g, np.roll(g, -int(0.15 * SR)))
    g = np.convolve(g, np.ones(int(0.25 * SR)) / int(0.25 * SR), mode='same')
    mix = voice + fx * 0.55 + music * (1 - 0.68 * np.clip(g, 0, 1)) * 0.5
    peak = np.max(np.abs(mix)); mix = mix * (0.89 / peak)
    mix = np.tanh(mix * 1.15) / np.tanh(1.15)
    mix = mix[: SR * TOTAL]
    pcm = (np.clip(mix, -1, 1) * 32767).astype('<i2').tobytes()
    out = f'/home/claude/out2/hoops-{name}-{variant}.mp3'
    br = '64k' if variant in ('full', 'light') else '48k'
    p = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', 'loudnorm=I=-16:TP=-2:LRA=8', '-ar', str(SR), '-c:a', 'libmp3lame', '-b:a', br, out], input=pcm, capture_output=True)
    print(out, p.stderr.decode()[:200])
    json.dump(placed, open(out + '.json', 'w'))

if __name__ == '__main__':
    build(sys.argv[1], sys.argv[2])
