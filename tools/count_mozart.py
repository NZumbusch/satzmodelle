#!/usr/bin/env python3
"""Counts how Mozart dresses a harmony, and writes app/src/lib/mozart.ts.

  python3 tools/count_mozart.py <folder of DCMLab/mozart_piano_sonatas> app/src/lib/mozart.ts

Source: J. Hentschel, M. Neuwirth, M. Rohrmeier, "The Annotated Mozart Sonatas" (CC BY-NC-SA 4.0). Nothing of it is copied: every
cell of a movement becomes an abstract pattern (lengths, and steps from a chord tone), and only patterns that
occur in several movements are kept, with the number of movements. No note, no passage and no annotation goes into the app.
"""
import csv, re, sys, collections as C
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
# sixteenths of a cell: half a bar of four, a bar of three quarters, half a bar of 6/8
LEN={'4/4':(8,),'2/2':(8,),'2/4':(8,),'3/4':(12,),'6/8':(6,),'3/8':(6,)}
def scale(t,minor): return {letter(t+x):t+x for x in ((0,2,-3,-1,1,-4,5) if minor else (0,2,4,-1,1,3,5))}
def cells():
  for p in meta:
    notes=R('notes',p); harm=R('harmonies',p); meas={int(m['mc']):m for m in R('measures',p)}
    H=[]
    for h in harm:
        if not h['chord_tones'] or not h['quarterbeats_all_endings' if 'quarterbeats_all_endings' in h else 'quarterbeats']: continue
        H.append((int(h['mc']),F(h['mc_onset'])*16,h))
    H.sort(key=lambda x:x[:2])
    by=C.defaultdict(list)
    for n in notes:
        if n.get('gracenote'): continue
        by[int(n['mc'])].append(n)
    phr=0
    for mc in sorted(meas):
        m=meas[mc]; ts=m['timesig']
        if ts not in LEN: continue
        full=F(ts)*16
        if F(m['act_dur'])*16!=full: continue
        u=LEN[ts][0]
        for c in range(int(full/u)):
            a=c*u;b=a+u
            hs=[h for h in H if h[0]==mc and a<=h[1]<b]; prev=[h for h in H if (h[0],h[1])<=(mc,a)]
            if not prev: continue
            cur=prev[-1][2]; n_h=len([h for h in hs if h[1]>a])
            yield dict(p=p,mc=mc,c=c,a=a,u=u,ts=ts,h=cur,changes=n_h,start=bool(hs and hs[0][1]==a and '{' in (hs[0][2]['phraseend'] or '')),end=any('}' in (h[2]['phraseend'] or '') for h in hs),cad=any(h[2]['cadence'] for h in hs),
              notes=[(F(x['mc_onset'])*16-a,F(x['duration'])*16,int(x['midi']),int(x['tpc']),x['staff'],x['tied'] in('0','-1')) for x in by[mc] if a<=F(x['mc_onset'])*16<b])
def line(ns,u,top=True):
    d={}
    for o,du,m,t,s,tied in ns:
        if o not in d or (m>d[o][1] if top else m<d[o][1]): d[o]=(du,m,t,tied)
    return sorted((o,)+v for o,v in d.items())
def right(c, staff='1'):
    """The motif of a cell as text: [sixteenths]:[tone], see classic.ts."""
    l=line([n for n in c['notes'] if n[4]==staff],c['u'],staff=='1'); u=c['u']
    if not l or l[0][4]: return None,None
    if any(o.denominator!=1 or d.denominator!=1 and d>1 for o,d,*_ in l): return None,'fine'
    t0,minor=local(c['h']['globalkey'],c['h']['localkey'])
    ct=[t0+int(x) for x in c['h']['chord_tones'].split(', ')]
    sc=scale(t0,minor)
    for x in ct: sc[letter(x)]=x
    ev=[]
    for i,(o,d,m,t,_) in enumerate(l):
        nx=l[i+1][0] if i+1<len(l) else F(u); gap=nx-o
        ev.append((int(o),int(gap) if d>=gap-1 or d>=gap*F(2,3) else None,int(gap),max(1,int(d)),m,t,dia(t,m)))
    cand=[e for e in ev if e[5] in ct]
    if not cand: return None,'nochord'
    w=C.Counter()
    for e in cand: w[e[6]]+=e[2]+(3 if e[0]==0 else 2 if e[0]%4==0 else 0)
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


MANY = {8: 3, 12: 2, 6: 2}   # in at least so many movements
TONE = re.compile(r'^(s|r|x|s[+-]1|c[+-][1-4]|d[+-][2-7])$')
def sane(s):
    """The tone of the skeleton is heard at once, or after its neighbour or a rest."""
    t = [x.split(':')[1] for x in s.split()]
    if not all(TONE.match(x) for x in t): return False
    while t and t[0] == 'r': t = t[1:]
    return bool(t) and (t[0] == 's' or (len(t) > 1 and t[0] in ('s+1', 's-1', 'x') and t[1] == 's'))
def rhythm(s): return ' '.join(x.split(':')[0] + ('r' if x.endswith(':r') else '') for x in s.split())
def kind(q):
    d = {}
    return ''.join(d.setdefault(z, 'ABCD'[len(d)]) for z in q)
def busy(n): return 0 if n < 2 else 1 if n < 4 else 2 if n < 6 else 3

def main(out):
    X = []
    for c in cells():
        r, i = right(c)
        ons = lambda s: sorted({n[0] for n in c['notes'] if n[4] == s and not n[5]})
        l = left(c)
        low = line([n for n in c['notes'] if n[4] == '2'], c['u'], False)
        t0, _ = local(c['h']['globalkey'], c['h']['localkey'])
        ct = {t0 + int(x) for x in c['h']['chord_tones'].split(', ')}
        fits = l and l != 'fine' and not c['changes'] and all(n[3] in ct for n in c['notes'] if n[4] == '2')
        moves = sum(abs(a[2] - b[2]) in (1, 2) for a, b in zip(low, low[1:]))
        m, j = right(c, '2') if len(ons('2')) >= 3 and moves >= 2 and len(ons('1')) <= 2 else (None, None)
        X.append(dict(p=c['p'], u=c['u'], r=r if r else None, ch=c['changes'], start=c['start'], end=c['end'], n=len(ons('1')), l=l if fits else None, m=m, i=i if r else None))
    data = {}
    for u in (8, 12, 6):
        Y = [x for x in X if x['u'] == u]
        def table(f, ok):
            mv = C.defaultdict(set); n = C.Counter()
            for x in Y:
                if x[f] and not x['ch'] and ok(x[f]): mv[x[f]].add(x['p']); n[x[f]] += 1
            return {k: (len(v), n[k]) for k, v in mv.items() if len(v) >= (MANY[u] if f != 'm' else 2)}
        R = table('r', sane)
        if u == 12:
            # whole bars of three quarters seldom return exactly: two quarters and the third one are counted by themselves, and
            # put together in the rhythms that several movements have
            heads, tails, whole = C.defaultdict(set), C.defaultdict(set), C.defaultdict(set)
            for x in Y:
                if not x['r'] or x['ch']: continue
                h, t, at = [], [], 0
                for e in x['r'].split():
                    (h if at < 8 else t).append(e); at += int(e.split(':')[0])
                whole[rhythm(x['r'])].add(x['p'])
                if sum(int(e.split(':')[0]) for e in h) == 8:
                    heads[' '.join(h)].add(x['p']); tails[' '.join(t)].add(x['p'])
            H = {k: len(v) for k, v in heads.items() if len(v) > 2 and sane(k)}
            T = {k: len(v) for k, v in tails.items() if len(v) > 2 and all(TONE.match(e.split(':')[1]) for e in k.split())}
            for w, v in whole.items():
                own = sorted(((H[h] * T[t], h + ' ' + t) for h in H for t in T if rhythm(h + ' ' + t) == w), reverse=True)[:6]
                if len(v) > 2:
                    for n, k in own: R.setdefault(k, (len(v) * n / sum(m for m, _ in own), 0))
        # weight: movements, and a little how often, so that one movement with one figure does not count much
        weight = lambda v: round(v[0] * max(1, v[1] / v[0]) ** 0.5, 1)
        L = table('l', lambda s: re.match(r'^(\d+:(r|[012]+) ?)+$', s) and '0' in s.split()[0].split(':')[1])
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
        data[u] = dict(
            right=[[k, weight(v)] for k, v in sorted(R.items(), key=lambda kv: -weight(kv[1]))],
            follow={a: {b: n for b, n in c.most_common(12)} for a, c in sorted(follow.items())},
            left=[[k, weight(v), fit(k)] for k, v in sorted(L.items(), key=lambda kv: -weight(kv[1]))],
            leads=[[k, weight(v)] for k, v in sorted(M.items(), key=lambda kv: -weight(kv[1]))],
            order={k: n for k, n in pats.most_common(12)})
    import json
    def ts(x): return json.dumps(x, ensure_ascii=False, separators=(', ', ': ')).replace('"', "'")
    with open(out, 'w') as f:
        f.write("""// Made by tools/count_mozart.py, do not edit. How often abstract patterns occur in Mozart's piano sonatas, counted in the Annotated
// Mozart Sonatas (Hentschel, Neuwirth, Rohrmeier; DCML corpus). Only patterns common to several movements, no music
// (bars of 3/4 are put together from two such patterns).

/** For cells of 8 sixteenths (half a bar of four), 12 (a bar of 3/4) and 6 (half a bar of 6/8). */
export interface Counted {
  /** motifs of the melody as [lengths and tones, weight] */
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
        f.write('export const MOZART: Record<6 | 8 | 12, Counted> = {\n')
        for u in (6, 8, 12):
            f.write(f'  {u}: {{\n')
            for k, v in data[u].items():
                f.write(f'    {k}: ' + ('[\n' + ''.join(f'      {ts(x)},\n' for x in v) + '    ]' if isinstance(v, list) else '{\n' + ''.join(f'      {ts(a)}: {ts(b)},\n' for a, b in v.items()) + '    }') + ',\n')
            f.write('  },\n')
        f.write('};\n')
    for u, d in data.items(): print(u, {k: len(v) for k, v in d.items()}, d['order'])

if __name__ == '__main__': main(sys.argv[2])
