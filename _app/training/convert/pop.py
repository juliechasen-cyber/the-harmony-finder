import mido,glob,json,os,re
P={'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11}
def pc(s): return (P[s[0]]+s.count('#')-s[1:].count('b'))%12
Q={'maj':[0,4,7],'min':[0,3,7],'dim':[0,3,6],'aug':[0,4,8],'maj7':[0,4,7,11],'min7':[0,3,7,10],'7':[0,4,7,10],'dim7':[0,3,6,9],'hdim7':[0,3,6,10],'sus4':[0,5,7],'sus2':[0,2,7],'sus4(b7)':[0,5,7,10],'sus4(b7,9)':[0,5,7,10,2],'maj6':[0,4,7,9],'min6':[0,3,7,9],'minmaj7':[0,3,7,11],'maj9':[0,4,7,11,2],'min9':[0,3,7,10,2],'9':[0,4,7,10,2],'maj(9)':[0,4,7,2],'min(9)':[0,3,7,2],'7(#9)':[0,4,7,10],'11':[0,5,7,10,2],'13':[0,4,7,10],'min11':[0,3,7,10],'5':[0,7],'1':[0]}
unk={}
out=[]
for d in sorted(glob.glob('data/pop909/POP909-Dataset-master/POP909/[0-9][0-9][0-9]')):
    n=os.path.basename(d); m=mido.MidiFile(f'{d}/{n}.mid'); mel=[]
    tempo=[(0,500000)]; 
    for tr in m.tracks:
        t=0
        for e in tr:
            t+=e.time
            if e.type=='set_tempo': tempo.append((t,e.tempo))
    tempo.sort()
    def sec(tick):
        s=0;pt=0;tp=500000
        for a,b in tempo:
            if a>=tick: break
            s+=mido.tick2second(a-pt,m.ticks_per_beat,tp); pt=a; tp=b
        return s+mido.tick2second(tick-pt,m.ticks_per_beat,tp)
    for tr in m.tracks:
        if tr.name!='MELODY': continue
        t=0;on={}
        for e in tr:
            t+=e.time
            if e.type=='note_on' and e.velocity>0: on[e.note]=t
            elif e.type in('note_off','note_on') and e.note in on: mel.append([round(sec(on.pop(e.note)),3),round(sec(t),3),e.note])
    mel.sort(); ch=[]
    for l in open(f'{d}/chord_midi.txt'):
        a,b,c=l.split()[:3]
        if c in('N','X'): continue
        r,q=c.split(':') if ':' in c else (c,'maj'); bass=None
        if '/' in q: q,bass=q.split('/')
        if q not in Q: unk[q]=unk.get(q,0)+1; q=re.split(r'[\(/]',q)[0]
        iv=Q.get(q,[0,4,7]); ch.append([float(a),float(b),pc(r),q,[(pc(r)+i)%12 for i in iv]])
    ks=[]
    for l in open(f'{d}/key_audio.txt'):
        a,b,k=l.split()[:3]; r,q=k.split(':'); ks.append([float(a),float(b),pc(r),'major' if q.startswith('maj') else 'minor'])
    beats=[[float(x) for x in l.split()[:3]] for l in open(f'{d}/beat_midi.txt')]
    out.append(dict(id=n,mel=mel,chords=ch,keys=ks,beats=beats))
json.dump(out,open('ev/pop.json','w')); print(len(out),sum(len(o['mel']) for o in out),'unknown qualities',unk,'multi key',sum(len(o['keys'])>1 for o in out))
