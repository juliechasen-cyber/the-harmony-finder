import json,hashlib,collections,numpy as np
SETS=['pop','nott','ewld','hymn'];MIX=[.34,.18,.22,.26]
ST=[(0,'maj'),(2,'min'),(4,'min'),(5,'maj'),(7,'maj'),(9,'min'),(4,'maj'),(2,'maj'),(9,'maj'),(10,'maj'),(5,'min')]
rel=lambda k:k[2] if k[3]=='major' else (k[2]+3)%12
def state(c,R):
    d=(c[2]-R)%12;q=[(p-c[2])%12 for p in c[4]];t='maj' if 4 in q else 'min' if 3 in q else ('maj' if d in(0,5,7,10) else 'min')
    if (d,t) in ST: return ST.index((d,t))
    if d==11: return 4
    return -1
def prints(mel):
    iv=[b[2]-a[2] for a,b in zip(mel,mel[1:])];return {tuple(iv[i:i+10]) for i in (0,len(iv)//3) if len(iv)>=i+10}
def build(s):
    R=rel(s['keys'][0]);mel=np.array([n for n in s['mel'] if n[1]>n[0]+.005],float);N=len(mel);Y=np.zeros((N,11),'f4');W=np.zeros(N,'f4')
    for i,(a,b,m) in enumerate(mel):
        for c in s['chords']:
            if c[1]<=a: continue
            if c[0]>=b: break
            o=min(b,c[1])-max(a,c[0]);z=state(c,R)
            if z>=0 and o>0: Y[i,z]+=o
        t=Y[i].sum()
        if t>0: Y[i]/=t;W[i]=min(1.5,b-a)
    return mel,R,Y,W,int(s['keys'][0][3]=='minor')
def load():
    tr,te,ids={}, {}, {};seen=collections.defaultdict(set)
    for k in SETS:
        S=[s for s in json.load(open(f'ev/{k}.json')) if len(s['keys'])==1 and len(s['mel'])>=12];tr[k]=[];te[k]=[];ids[k]=[]
        test=set(range(4,len(S),5));fp=set().union(*[prints(S[i]['mel']) for i in test])
        for i,s in enumerate(S):
            if i in test: te[k].append(build(s));ids[k].append(s['id'])
            elif not (prints(s['mel'])&fp): tr[k].append(build(s))   # drop training copies of any test tune
    json.dump(ids,open('ev/testids.json','w'))
    return tr,te
