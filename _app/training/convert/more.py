import zipfile,glob,json,re,collections,os,mido,xml.etree.ElementTree as ET
P={'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11}
QM={'major':[0,4,7],'minor':[0,3,7],'dominant':[0,4,7,10],'major-seventh':[0,4,7,11],'minor-seventh':[0,3,7,10],'diminished':[0,3,6],'augmented':[0,4,8],'diminished-seventh':[0,3,6,9],'half-diminished':[0,3,6,10],'major-sixth':[0,4,7,9],'minor-sixth':[0,3,7,9],'dominant-ninth':[0,4,7,10,2],'suspended-fourth':[0,5,7],'suspended-second':[0,2,7],'major-minor':[0,3,7,11],'none':None,'power':[0,7]}
out=[];bad=collections.Counter()
for f in sorted(glob.glob('data/ewld/OpenEWLD-master/dataset/**/*.mxl',recursive=True)):
    try:
        z=zipfile.ZipFile(f);n=[x for x in z.namelist() if x.endswith('.xml') and 'META' not in x][0];r=ET.fromstring(z.read(n))
    except Exception as e: bad['zip']+=1;continue
    part=r.find('part');t=0.;div=1;sec=.5;mel=[];ch=[];home=None;homes=set();tie=None;mode=None
    for me in part.findall('measure'):
        ms=t;mx=t
        for e in me:
            if e.tag=='attributes':
                if e.find('divisions') is not None: div=float(e.find('divisions').text)
                k=e.find('key')
                if k is not None and k.find('fifths') is not None: home=int(k.find('fifths').text)*7%12;homes.add(home);mode=k.findtext('mode') or mode
            elif e.tag=='harmony':
                rt=e.find('root')
                if rt is None: continue
                pc=(P[rt.findtext('root-step')]+int(float(rt.findtext('root-alter') or 0)))%12;iv=QM.get(e.findtext('kind'),[0,4,7])
                if iv is None: continue
                off=float(e.findtext('offset') or 0)/div*sec
                q='maj' if 4 in iv else 'min';ch.append([t+off,None,pc,q,[(pc+i)%12 for i in iv]])
            elif e.tag=='note':
                if e.find('grace') is not None: continue
                d=float(e.findtext('duration') or 0)/div*sec
                if e.find('chord') is not None: continue
                if e.findtext('voice') not in(None,'1'): continue
                p=e.find('pitch')
                if p is not None:
                    m=P[p.findtext('step')]+int(float(p.findtext('alter') or 0))+12*(int(p.findtext('octave'))+1)
                    if any(x.get('type')=='stop' for x in e.findall('tie')) and mel and mel[-1][2]==m: mel[-1][1]=t+d
                    else: mel.append([t,t+d,m])
                t+=d;mx=max(mx,t)
            elif e.tag=='backup': t-=float(e.findtext('duration'))/div*sec
            elif e.tag=='forward': t+=float(e.findtext('duration'))/div*sec
        t=mx
    ch.sort(key=lambda c:c[0])
    for i,c in enumerate(ch): c[1]=ch[i+1][0] if i+1<len(ch) else t
    ch=[c for c in ch if c[1]>c[0]]
    if len(homes)!=1 or len(ch)<6 or len(mel)<16: bad['multi' if len(homes)>1 else 'short']+=1;continue
    R=homes.pop();out.append(dict(id=os.path.basename(f)[:-4],mel=mel,chords=ch,keys=[[0,1e9,(R+9)%12 if mode=='minor' else R,'minor' if mode=='minor' else 'major']]))
json.dump(out,open('ev/ewld.json','w'));print('standards',len(out),bad)
