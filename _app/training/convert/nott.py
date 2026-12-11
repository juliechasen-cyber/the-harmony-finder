import mido,re,json,collections,os,glob
B='data/nott/nottingham-dataset-master/'
P={'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11}
keys={}
for f in glob.glob(B+'ABC_cleaned/*.abc'):
    n=os.path.basename(f)[:-4]; x=None
    for l in open(f,errors='ignore'):
        m=re.match(r'X:\s*(\d+)',l); 
        if m: x=int(m[1]); title=None
        if l.startswith('T:') and x and title is None: title=l[2:].strip()
        m=re.match(r'K:\s*([A-G])([#b]?)\s*(\w*)',l)
        if m and x and (n,x) not in keys:
            t=(P[m[1]]+(m[2]=='#')-(m[2]=='b'))%12; q=m[3].lower()
            mode='minor' if q in('m','min','minor') or q.startswith('aeo') else 'major' if q in('','maj','major') else q
            keys[(n,x)]=(t,mode,title)
def notes(fn):
    m=mido.MidiFile(fn); out=[]
    for tr in m.tracks:
        t=0;on={}
        for e in tr:
            t+=e.time
            if e.type=='note_on' and e.velocity: on.setdefault(e.note,t)
            elif e.type in('note_off','note_on') and e.note in on: out.append((on.pop(e.note),t,e.note))
    return out,m.ticks_per_beat
out=[];odd=collections.Counter()
for f in sorted(glob.glob(B+'MIDI/melody/*.mid')):
    n=os.path.basename(f)[:-4]; g=re.match(r'(.+?)(\d+)$',n); k=keys.get((g[1],int(g[2])))
    if not k: odd['nokey']+=1; continue
    if k[1] not in('major','minor'): odd[k[1]]+=1; continue
    c=f.replace('/melody/','/chords/')
    if not os.path.exists(c): continue
    ml,tpb=notes(f); cl,tp2=notes(c); s=.5/tpb; s2=.5/tp2   # 120 bpm
    by=collections.defaultdict(list)
    for a,b,p in cl: by[(a,b)].append(p)
    ch=[]
    for (a,b),ps in sorted(by.items()):
        S=set(p%12 for p in ps); best=None
        for r in S:
            for q,iv in (('maj',[0,4,7]),('min',[0,3,7]),('dim',[0,3,6])):
                h=len(S&{(r+i)%12 for i in iv})
                if best is None or h>best[0]: best=(h,r,q)
        ch.append([a*s2,b*s2,best[1],best[2],sorted(S)])
    if len(ch)<3 or len(ml)<8: odd['short']+=1; continue
    out.append(dict(id=n,title=k[2],mel=sorted([a*s,b*s,p] for a,b,p in ml),chords=ch,keys=[[0,1e9,k[0],k[1]]]))
json.dump(out,open('ev/nott.json','w')); print(len(out),odd,[ (o['id'],o['title']) for o in out if o['id'].startswith('xmas')])
