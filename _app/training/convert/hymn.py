import mido,glob,json,os,collections
KS={'C':0,'G':7,'D':2,'A':9,'E':4,'B':11,'F#':6,'C#':1,'F':5,'Bb':10,'Eb':3,'Ab':8,'Db':1,'Gb':6,'Cb':11}
KM={'Am':0,'Em':7,'Bm':2,'F#m':9,'C#m':4,'G#m':11,'D#m':6,'Dm':5,'Gm':10,'Cm':3,'Fm':8,'Bbm':1,'Ebm':6}
TR=[((r+0)%12,q,{r,(r+(4 if q=='maj' else 3))%12,(r+7)%12}) for r in range(12) for q in('maj','min')]
out=[];bad=collections.Counter()
for f in sorted(glob.glob('data/hymn/**/*.mid',recursive=True)):
    m=mido.MidiFile(f);ks=[e.key for t in m.tracks for e in t if e.type=='key_signature']
    if len(set(ks))!=1: bad['keys']+=1;continue
    R=KS.get(ks[0],KM.get(ks[0]));minor=ks[0] in KM;V=[]
    for tr in m.tracks:
        t=0;on={};L=[]
        for e in tr:
            t+=e.time
            if e.type=='note_on' and e.velocity: on[e.note]=t
            elif e.type in('note_off','note_on') and e.note in on: L.append([on.pop(e.note),t,e.note])
        if len(L)>12: L.sort();V.append(L)
    if len(V)!=4: bad['voices %d'%len(V)]+=1;continue
    s=.5/m.ticks_per_beat;q=m.ticks_per_beat//2;start=max(v[0][0] for v in V[1:3]);end=max(v[-1][1] for v in V)
    lab=[]
    for t in range(start-start%q,end,q):
        w=collections.Counter()
        for i,v in enumerate(V):
            for a,b,p in v:
                o=min(b,t+q)-max(a,t)
                if o>0: w[p%12]+=o/q*(1.6 if i==3 else 1)
        if not w: lab.append(None);continue
        best=max(TR,key=lambda c:sum(v if p in c[2] else -.9*v for p,v in w.items())+(.4 if V and c[0]==max(w,key=w.get) else 0)+(.25 if lab and lab[-1]==(c[0],c[1]) else 0));lab.append((best[0],best[1]))
    ch=[]
    for i,l in enumerate(lab):
        a=(start-start%q+i*q)*s
        if l is None: continue
        if ch and ch[-1][2:4]==[l[0],l[1]] and abs(ch[-1][1]-a)<1e-6: ch[-1][1]=a+q*s
        else: ch.append([a,a+q*s,l[0],l[1],sorted({l[0],(l[0]+(4 if l[1]=='maj' else 3))%12,(l[0]+7)%12})])
    sec=lambda v:[[a*s,b*s,p] for a,b,p in v if a>=start-start%q]
    if len(ch)<6: bad['few']+=1;continue
    # the files repeat every verse: keep one pass of at most ~60 s
    cut=ch[0][0]+60;mel=[n for n in sec(V[0]) if n[0]<cut];ch=[c for c in ch if c[0]<cut]
    out.append(dict(id=os.path.basename(f)[:-4],mel=mel,chords=ch,keys=[[0,1e9,(R+9)%12 if minor else R,'minor' if minor else 'major']],alto=[n for n in sec(V[1]) if n[0]<cut],tenor=[n for n in sec(V[2]) if n[0]<cut]))
json.dump(out,open('ev/hymn.json','w'));print('hymns',len(out),bad)
a=[o for o in out if 'Amazing' in o['id']][0];N='C C# D D# E F F# G G# A A# B'.split();print(a['id'],a['keys'],[(round(c[0],1),N[c[2]]+('' if c[3]=='maj' else 'm')) for c in a['chords']][:24])
print([(round(n[0],1),N[n[2]%12]+str(n[2]//12-1)) for n in a['mel']][:18])
