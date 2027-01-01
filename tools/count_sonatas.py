#!/usr/bin/env python3
"""Counts how Mozart and Haydn dress a harmony, and writes app/src/lib/sonatas.ts.

  python3 tools/count_sonatas.py <DCMLab/mozart_piano_sonatas> <craigsapp/haydn-piano-sonatas> app/src/lib/sonatas.ts

Sources, both CC BY-NC-SA 4.0: J. Hentschel, M. Neuwirth, M. Rohrmeier, "The Annotated Mozart Sonatas"; C. S. Sapp, "A digital edition of
Haydn piano sonatas" (needs the package music21; its chords are not annotated and are guessed from the notes). Nothing of them is
copied: every cell of a movement becomes an abstract pattern (lengths, and steps from a chord tone), and only patterns
that occur in several movements are kept, with a weight. No note, no passage and no annotation goes into the app.
"""
import csv, glob, os, re, sys, collections as C
from fractions import Fraction as F
D = sys.argv[1].rstrip('/') + '/'
meta=[l.split('\t')[0] for l in open(D+'metadata.tsv') if re.match(r'K\d+-\d\t',l)]
R=lambda k,p:list(csv.DictReader(open(f'{D}{k}/{p}.{k}.tsv'),delimiter='\t'))
NT={'C':0,'D':2,'E':4,'F':-1,'G':1,'A':3,'B':5}
def tonic(s): return NT[s[0].upper()]+7*(s.count('#')-s[1:].count('b'))
MAJ=dict(I=0,II=2,III=4,IV=-1,V=1,VI=3,VII=5); MIN=dict(I=0,II=2,III=-3,IV=-1,V=1,VI=-4,VII=-2)
def local(gk,lk):
    t=tonic(gk);minor=gk[0].islower()
    for part in reversed(lk.split('/')):
        m=re.match(r'([b#]*)([ivIV]+)',part); t+=(MIN if minor else MAJ)[m[2].upper()]+7*(m[1].count('#')-m[1].count('b')); minor=m[2].islower()
    return t,minor
letter=lambda tpc:(tpc*4)%7            # C=0..B=6
def dia(tpc,midi):                      # diatonic place
    l=letter(tpc); nat=[0,2,4,5,7,9,11][l]; alt=(tpc+1)//7
    return l+7*((midi-alt-nat)//12)
TICKS = 12   # of a quarter: 3 = sixteenth, 4 = eighth of a triplet
# ticks of a cell: half a bar of four, a bar of three quarters, half a bar of 6/8
LEN={'4/4':(24,),'2/2':(24,),'2/4':(24,),'3/4':(36,),'6/8':(18,),'3/8':(18,)}
def scale(t,minor): return {letter(t+x):t+x for x in ((0,2,-3,-1,1,-4,5) if minor else (0,2,4,-1,1,3,5))}
def cells():
  for p in meta:
    notes=R('notes',p); harm=R('harmonies',p); meas={int(m['mc']):m for m in R('measures',p)}
    H=[]
    for h in harm:
        if not h['chord_tones'] or not h['quarterbeats_all_endings' if 'quarterbeats_all_endings' in h else 'quarterbeats']: continue
        H.append((int(h['mc']),F(h['mc_onset'])*48,h))
    H.sort(key=lambda x:x[:2])
    by=C.defaultdict(list)
    for n in notes:
        if n.get('gracenote'): continue
        by[int(n['mc'])].append(n)
    phr=0
    for mc in sorted(meas):
        m=meas[mc]; ts=m['timesig']
        if ts not in LEN: continue
        full=F(ts)*48
        if F(m['act_dur'])*48!=full: continue
        u=LEN[ts][0]
        for c in range(int(full/u)):
            a=c*u;b=a+u
            hs=[h for h in H if h[0]==mc and a<=h[1]<b]; prev=[h for h in H if (h[0],h[1])<=(mc,a)]
            if not prev: continue
            cur=prev[-1][2]; n_h=len([h for h in hs if h[1]>a])
            t0,minor=local(cur['globalkey'],cur['localkey'])
            yield dict(t0=t0,minor=minor,ct=[t0+int(x) for x in cur['chord_tones'].split(', ')],p=p,mc=mc,c=c,a=a,u=u,ts=ts,h=cur,changes=n_h,start=bool(hs and hs[0][1]==a and '{' in (hs[0][2]['phraseend'] or '')),end=any('}' in (h[2]['phraseend'] or '') for h in hs),cad=any(h[2]['cadence'] for h in hs),
              notes=[(F(x['mc_onset'])*48-a,F(x['duration'])*48,int(x['midi']),int(x['tpc']),x['staff'],x['tied'] in('0','-1')) for x in by[mc] if a<=F(x['mc_onset'])*48<b])
def line(ns,u,top=True):
    d={}
    for o,du,m,t,s,tied in ns:
        if o not in d or (m>d[o][1] if top else m<d[o][1]): d[o]=(du,m,t,tied)
    return sorted((o,)+v for o,v in d.items())
def right(c, staff='1'):
    """The motif of a cell as text: [sixteenths]:[tone], see classic.ts."""
    l=line([n for n in c['notes'] if n[4]==staff],c['u'],staff=='1'); u=c['u']
    if not l or l[0][4]: return None,None
    if any(o.denominator!=1 or (d.denominator!=1 and d>2) for o,d,*_ in l): return None,'fine'
    t0,minor,ct=c['t0'],c['minor'],c['ct']
    sc=scale(t0,minor)
    for x in ct: sc[letter(x)]=x
    ev=[]
    for i,(o,d,m,t,_) in enumerate(l):
        nx=l[i+1][0] if i+1<len(l) else F(u); gap=nx-o
        ev.append((int(o),int(gap) if d>=gap-3 or d>=gap*F(2,3) else None,int(gap),max(1,int(d)),m,t,dia(t,m)))
    cand=[e for e in ev if e[5] in ct]
    if not cand: return None,'nochord'
    w=C.Counter()
    for e in cand: w[e[6]]+=e[2]+(9 if e[0]==0 else 6 if e[0]%12==0 else 0)
    s=max(w,key=lambda k:(w[k],-k)) if staff=='1' else cand[0][6]; top=next(e for e in cand if e[6]==s)
    cl=sorted({letter(x) for x in ct})
    place=lambda by:_chord(cl,s,by)
    steps=all(abs(x[6]-y[6])==1 for x,y in zip(ev,ev[1:])) and len(ev)>3
    out=[]
    if ev[0][0]: out.append(f'{ev[0][0]}:r')
    for o,full,gap,d,m,t,l7 in ev:
        k=l7-s
        if k==0 and t in ct: tok='s'
        elif t in ct:
            j=0
            while place(j)!=l7 and abs(j)<9: j+=1 if k>0 else -1
            tok=f'c{j:+d}'
        else:
            tok=None
            for j in sorted(range(-5,6),key=abs):
                q=place(j)
                if l7==q-1 and t!=sc.get(t and letter(t)): tok=f'x{j:+d}' if j else 'x';break
            if not tok: tok=f's{k:+d}' if abs(k)==1 else f'd{k:+d}'
        if full is None: out+= [f'{d}:{tok}',f'{gap-d}:r']
        else: out.append(f'{gap}:{tok}')
    return ' '.join(out),dict(core=(s,top[4]),first=ev[0],last=ev[-1],t0=t0,ct=ct)
def segments(c):
    """A cell cut at the quarters on which the melody has a note: motifs of their own around a chord tone of their own, and how
    many chord tones each of these lies from the first one. None where a part does not fit the chord."""
    u = c['u']; top = line([n for n in c['notes'] if n[4] == '1'], u); on = {n[0] for n in top if not n[4]}
    cuts = [0] + [b for b in range(12, u, 12) if b in on] + [u]; out = []; cl = sorted({letter(x) for x in c['ct']})
    for a, b in zip(cuts, cuts[1:]):
        t, i = right(dict(c, u=b - a, notes=[(n[0] - a,) + n[1:] for n in c['notes'] if a <= n[0] < b]))
        if not t: return None
        core = i['core'][0]; first = out[0][2] if out else core; k = 0
        while _chord(cl, first, k) != core and abs(k) < 5: k += 1 if core > first else -1
        out.append((t, k, core))
    return [(t, k) for t, k, _ in out]
def _chord(cl,s,by):
    l=s
    while by:
        l+=1 if by>0 else -1
        if l%7 in cl: by-=1 if by>0 else -1
    return l
def left(c):
    ns=[n for n in c['notes'] if n[4]=='2' and not n[5]]
    if not ns: return None
    if any(n[0].denominator!=1 for n in ns): return 'fine'
    ps=sorted({n[2] for n in ns}); d=C.defaultdict(list)
    for n in ns: d[int(n[0])].append(n)
    os=sorted(d); out=[]
    if os[0]: out.append(f'{os[0]}:r')
    for i,o in enumerate(os):
        gap=(os[i+1] if i+1<len(os) else c['u'])-o; du=max(1,int(max(n[1] for n in d[o])))
        g=''.join(str(ps.index(m)) if ps.index(m)<10 else '+' for m in sorted({n[2] for n in d[o]}))
        if du<gap*F(2,3): out+=[f'{du}:{g}',f'{gap-du}:r']
        else: out.append(f'{gap}:{g}')
    return ' '.join(out)


MANY = {24: 3, 36: 2, 18: 2}   # in at least so many movements
TONE = re.compile(r'^(s|r|x|s[+-]1|c[+-][1-4]|d[+-][2-7])$')
def sane(s):
    """The tone of the skeleton is heard at once, or after its neighbour or a rest."""
    t = [x.split(':')[1] for x in s.split() if ':' in x]
    if not all(TONE.match(x) for x in t): return False
    while t and t[0] == 'r': t = t[1:]
    return bool(t) and (t[0] == 's' or (len(t) > 1 and t[0] in ('s+1', 's-1', 'x') and t[1] == 's'))
def rhythm(s): return ' '.join(x.split(':')[0] + ('r' if x.endswith(':r') else '') for x in s.split() if ':' in x)
def kind(q):
    d = {}
    return ''.join(d.setdefault(z, 'ABCD'[len(d)]) for z in q)
def busy(n): return 0 if n < 2 else 1 if n < 4 else 2 if n < 6 else 3

CHORDS = {'M': (0, 1, 4), 'm': (0, 1, -3), 'o': (0, -3, -6), 'M7': (0, 1, 4, -2), 'm7': (0, 1, -3, -2), 'o7': (0, -3, -6, -9)}
def guess(notes, key, u):
    """The chord that fits the notes of a cell best, or None if none does."""
    w = C.Counter()
    for o, d, m, t, s, tied in notes: w[t] += float(min(d, u)) + (4 if o == 0 else 1.5 if o % 12 == 0 else 0)
    low = min((n for n in notes if n[0] == 0), key=lambda n: n[2], default=None)
    if not w or not low: return None
    all_ = sum(w.values()); best = None
    for root in {t - x for t in w for x in (0, 1, 4, -3)}:
        for name, c in CHORDS.items():
            ct = [root + x for x in c]
            if low[3] not in ct: continue
            inside = sum(w[t] for t in ct) / all_
            score = inside - 0.12 * sum(t not in w for t in ct[:3]) - 0.1 * (len(ct) > 3) * (ct[3] not in w if len(ct) > 3 else 0) - 0.02 * len(ct) + 0.02 * (low[3] == root) - 0.01 * sum(not -1 <= t - key <= 5 for t in ct)
            if best is None or score > best[0]: best = (score, inside, ct)
    return best[2] if best and best[1] > 0.62 else None

def chord(notes, key, u):
    """The chord of a cell, or None if it seems to change inside it."""
    whole = guess(notes, key, u)
    if not whole: return None
    for cut in ((u // 2,) if u != 36 else (12, 24)):
        for half in ([n for n in notes if n[0] < cut], [(n[0] - cut,) + n[1:] for n in notes if n[0] >= cut]):
            own = guess(half, key, u - cut) if len({n[3] for n in half}) > 2 else None
            if own and len(set(own[:3]) & set(whole)) < 2: return None
    return whole

def haydn(folder):
    import music21
    for f in sorted(glob.glob(os.path.join(folder, 'kern', '*.krn'))):
        score = music21.converter.parse(f); p = 'haydn ' + os.path.basename(f)
        bars = C.defaultdict(list); info = {}
        for hand, part in enumerate(score.parts):
            ts, key, minor = None, 0, False
            for k, bar in enumerate(part.getElementsByClass('Measure')):
                for x in bar.recurse().getElementsByClass(('TimeSignature', 'KeySignature')):
                    if 'TimeSignature' in x.classes: ts = x.ratioString
                    else: key, minor = x.sharps + (3 if getattr(x, 'mode', '') == 'minor' else 0), getattr(x, 'mode', '') == 'minor'
                info[k] = (ts, key, minor)
                for n in bar.recurse().notes:
                    if n.duration.isGrace: continue
                    at = F(n.getOffsetInHierarchy(bar)).limit_denominator(48) * TICKS; d = F(n.duration.quarterLength).limit_denominator(48) * TICKS
                    for q in getattr(n, 'notes', [n]):
                        pit = q.pitch; tpc = NT[pit.step] + 7 * int(pit.alter); tied = q.tie is not None and q.tie.type in ('stop', 'continue')
                        bars[k].append((at, d, pit.midi, tpc, str(hand + 1), tied))
        for k in sorted(bars):
            ts, key, minor = info[k]
            if ts not in LEN: continue
            u = LEN[ts][0]; full = F(ts) * 48
            if max(n[0] + n[1] for n in bars[k]) < full: continue
            for c in range(int(full / u)):
                notes = [(n[0] - c * u,) + n[1:] for n in bars[k] if c * u <= n[0] < (c + 1) * u]
                ct = chord(notes, key, u)
                yield dict(p=p, u=u, ts=ts, t0=key, minor=minor, ct=ct or [key], changes=0 if ct else 1, start=False, end=False, notes=notes, mc=k, c=c)

def sources():
    yield from cells()
    yield from haydn(sys.argv[2])

def main(out):
    X = []
    for c in sources():
        r, i = right(c)
        ons = lambda s: sorted({n[0] for n in c['notes'] if n[4] == s and not n[5]})
        l = left(c)
        low = line([n for n in c['notes'] if n[4] == '2'], c['u'], False)
        ct = set(c['ct'])
        fits = l and l != 'fine' and not c['changes'] and all(n[3] in ct for n in c['notes'] if n[4] == '2')
        moves = sum(abs(a[2] - b[2]) in (1, 2) for a, b in zip(low, low[1:]))
        m, j = right(c, '2') if len(ons('2')) >= 3 and moves >= 2 and len(ons('1')) <= 2 else (None, None)
        X.append(dict(seg=segments(c) if r else None, p=c['p'], u=c['u'], r=r if r else None, ch=c['changes'], start=c['start'], end=c['end'], n=len(ons('1')), l=l if fits else None, m=m, i=i if r else None))
    data = {}; quarters = {}
    for u in (24, 36, 18):
        Y = [x for x in X if x['u'] == u]
        def table(f, ok):
            mv = C.defaultdict(set); n = C.Counter()
            for x in Y:
                if x[f] and not x['ch'] and ok(x[f]): mv[x[f]].add(x['p']); n[x[f]] += 1
            return {k: (len(v), n[k]) for k, v in mv.items() if len(v) >= (MANY[u] if f != 'm' else 2)}
        R = table('r', sane)
        # weight: movements, and a little how often, so that one movement with one figure does not count much
        weight = lambda v: round(v[0] * max(1, v[1] / v[0]) ** 0.5, 1)
        if u != 18:
            # most cells do not return exactly. Where the rhythm does, it is also filled with motifs for its quarters that are
            # common by themselves, on chord tones that often follow one another
            part, path, whole = C.defaultdict(set), C.defaultdict(set), C.defaultdict(set); times = C.Counter()
            for x in Y:
                if not x['seg'] or x['ch']: continue
                w = tuple(rhythm(t) for t, _ in x['seg']); whole[w].add(x['p']); times[w] += 1
                if len(x['seg']) < 2: continue
                for n, (t, _) in enumerate(x['seg']): part[(n > 0, t)].add(x['p'])
                path[(len(w), tuple(k for _, k in x['seg']))].add(x['p'])
            have = C.Counter()
            for k, v in R.items(): have[rhythm(k)] += weight(v)
            if u == 24: quarters = dict(part={k: set(v) for k, v in part.items()}, whole=dict(whole))
            else:
                # triplets run on for a whole bar of 3/4 in too few movements to be found there; pairs of such quarters are
                # common in the other metres, and together they come as often as triplets do in 3/4
                tri = lambda z: bool(re.search(r'\b[248]r?\b', z))
                for k, v in quarters['part'].items():
                    if tri(rhythm(k[1])): part[k] |= v
                two = {w: len(v) for w, v in quarters['whole'].items() if len(w) == 2 and len(v) > 2}
                more = {(a, b, c): min(n, m) for (a, b), n in two.items() for (b2, c), m in two.items() if b == b2 and any(map(tri, (a, b, c)))}
                share = sum(1 for x in Y if x['r'] and tri(rhythm(x['r']))) / sum(1 for x in Y if x['r'])
                total = sum(len(v) * (times[w] / len(v)) ** 0.5 for w, v in whole.items())
                for w, n in more.items():
                    if len(whole.get(w, ())) < MANY[u]: whole[w] = set(range(MANY[u])); times[w] = MANY[u] * (share * total * n / sum(more.values()) / MANY[u]) ** 2
            good = [[(len(v), t) for (later, t), v in part.items() if later == bool(n) and len(v) > 2 and all(TONE.match(e.split(':')[1]) for e in t.split())] for n in (0, 1)]
            for w, v in whole.items():
                if len(v) < MANY[u] or len(w) < 2: continue
                left_over = len(v) * (times[w] / len(v)) ** 0.5 - have[' '.join(w)]
                fill = [(1, [])]
                for n, z in enumerate(w): fill = [(a * b, q + [t]) for a, q in fill for b, t in sorted(good[min(n, 1)], reverse=True) if rhythm(t) == z and (n or sane(t))]
                ways = [(len(q), ks) for (n, ks), q in path.items() if n == len(w) and len(q) > 2]
                mix = sorted(((a * b, q, ks) for a, q in fill for b, ks in ways), key=lambda y: (-y[0], y[1], y[2]))[:10]
                for a, q, ks in mix:
                    if left_over > 0.1: R.setdefault(' '.join([q[0]] + [f'| {m:+d} {t}' for t, m in zip(q[1:], ks[1:])]), (left_over * a / sum(m[0] for m in mix), 0))
        L = table('l', lambda s: re.match(r'^(\d+:(r|[012]+) ?)+$', s) and '0' in s.split()[0].split(':')[1]
                  and (u != 18 or not re.search(r'\b[248]:', s)))  # the score writes no triplets in 6/8
        M = table('m', lambda s: s.split()[0].endswith(':s') and all(TONE.match(x.split(':')[1]) for x in s.split()) and ':r' not in s and len(s.split()) > 2)
        rh = {rhythm(k) for k in R}
        follow = C.defaultdict(C.Counter)
        busyl = C.defaultdict(lambda: [0, 0, 0, 0]); all4 = [0, 0, 0, 0]
        pats = C.Counter()
        for i, x in enumerate(X):
            if x['u'] != u: continue
            if x['l'] in L: busyl[x['l']][busy(x['n'])] += 1
            if x['l']: all4[busy(x['n'])] += 1
            for d in (1, 2):
                y = X[i + d] if i + d < len(X) else None
                if y and y['p'] == x['p'] and y['u'] == u and x['r'] and y['r'] and not any(z['end'] for z in X[i:i + d]):
                    a, b = rhythm(x['r']), rhythm(y['r'])
                    if a != b and a in rh and b in rh: follow[a][b] += 1
            q = X[i:i + 4]
            if len(q) == 4 and all(y['u'] == u and y['p'] == x['p'] and y['r'] for y in q) and (x['start'] or (i and X[i - 1]['end'])): pats[kind([rhythm(y['r']) for y in q])] += 1
        # the left hand with a busy right hand compared with its usual share, drawn towards 1 where there is little to count
        def fit(k):
            n = sum(busyl[k]); s = sum(all4)
            return [round((busyl[k][j] + 3 * all4[j] / s) / ((n + 3) * all4[j] / s), 2) if all4[j] else 1 for j in range(4)]
        # triplets vary more than they are found common: as a group they come as often as in the sonatas
        W = {k: weight(v) for k, v in R.items()}; three = lambda w: bool(re.search(r'\b[248]r?\b', w))
        own = [rhythm(x['r']) for x in Y if x['r']]; now = sum(v for k, v in W.items() if three(rhythm(k))); want = sum(map(three, own)) / len(own)
        if now: by = want / (1 - want) * (sum(W.values()) - now) / now; W = {k: round(v * by, 1) if three(rhythm(k)) else v for k, v in W.items()}
        W = {k: v for k, v in W.items() if v}
        data[u] = dict(
            right=[[k, v] for k, v in sorted(W.items(), key=lambda kv: -kv[1])],
            follow={a: {b: n for b, n in c.most_common(12)} for a, c in sorted(follow.items())},
            left=[[k, weight(v), fit(k)] for k, v in sorted(L.items(), key=lambda kv: -weight(kv[1]))],
            leads=[[k, weight(v)] for k, v in sorted(M.items(), key=lambda kv: -weight(kv[1]))],
            order={k: n for k, n in pats.most_common(12)})
    import json
    def ts(x): return json.dumps(x, ensure_ascii=False, separators=(', ', ': ')).replace('"', "'")
    with open(out, 'w') as f:
        f.write("""// Made by tools/count_sonatas.py, do not edit. How often abstract patterns occur in piano sonatas by Mozart and Haydn, counted in the
// Annotated Mozart Sonatas (Hentschel, Neuwirth, Rohrmeier) and in Sapp's digital edition of Haydn. Only patterns common to several
// movements, no music (bars of 3/4 are put together from such beats).

/** Lengths in twelfths of a quarter: 3 = sixteenth, 4 = eighth of a triplet. Cells of 24 (half a bar of four), 36 (a bar of 3/4) and 18 (half a bar of 6/8). */
export interface Counted {
  /** motifs of the melody as [lengths and tones, weight]; after | and a number the tones count from another chord tone, so many away */
  right: [string, number][];
  /** which rhythm comes one or two cells after another one, where it is not the same */
  follow: Record<string, Record<string, number>>;
  /** figures of the left hand: notes from low to high, weight, and how well each goes with a right hand of 0-1, 2-3, 4-5, 6 or more notes (1 = as usual) */
  left: [string, number, number[]][];
  /** melodies of the left hand below a quiet right one, from the bass note */
  leads: [string, number][];
  /** rhythms of four cells from the beginning of a phrase */
  order: Record<string, number>;
}
""")
        f.write('export const SONATAS: Record<18 | 24 | 36, Counted> = {\n')
        for u in (18, 24, 36):
            f.write(f'  {u}: {{\n')
            for k, v in data[u].items():
                f.write(f'    {k}: ' + ('[\n' + ''.join(f'      {ts(x)},\n' for x in v) + '    ]' if isinstance(v, list) else '{\n' + ''.join(f'      {ts(a)}: {ts(b)},\n' for a, b in v.items()) + '    }') + ',\n')
            f.write('  },\n')
        f.write('};\n')
    for u in data:
        own = [x for x in X if x['u'] == u and x['r']]; print(u, 'cells', len(own), 'with triplets %.3f' % (sum(bool(re.search(r'\b[248]r?\b', rhythm(x['r']))) for x in own) / len(own)))
    for u, d in data.items(): print(u, {k: len(v) for k, v in d.items()}, d['order'])

if __name__ == '__main__': main(sys.argv[3])
