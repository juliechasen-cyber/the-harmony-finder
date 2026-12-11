import math,random,sys,time,numpy as np,torch,torch.nn as nn
from data import *
torch.manual_seed(1);random.seed(1);np.random.seed(1)
lg=lambda v:np.clip(np.log(np.maximum(v,.03)/.3),-2.5,2.5)
def feats(M,R):
    a,b,m=M[:,0],M[:,1],M[:,2];N=len(m);X=np.zeros((N,22),'f4');X[np.arange(N),((m-R)%12).astype(int)]=1
    d=b-a;gap=np.maximum(0,a[1:]-b[:-1]);ioi=np.r_[a[1:]-a[:-1],d[-1:]];pi=np.r_[0,np.diff(m)];ni=np.r_[np.diff(m),0]
    X[:,12]=lg(d);X[:,13]=lg(ioi);X[:,14]=np.minimum(np.r_[2.,gap],2);X[:,15]=np.minimum(np.r_[gap,2.],2);X[:,16]=np.clip(pi/6,-2,2);X[:,17]=np.clip(ni/6,-2,2)
    X[:,18]=np.abs(X[:,16]);X[:,19]=np.abs(X[:,17]);X[:,20]=np.clip((m-np.median(m))/6,-3,3);X[:,21]=lg(d/np.median(d)*.3);return X
def augment(M,Y,W):
    # make clean sheet-music notes look like notes heard in a real recording
    M=M.copy();M[:,:2]*=math.exp(random.uniform(-.4,.4));keep=np.ones(len(M),bool)
    if random.random()<.6:
        for i in range(len(M)-1,0,-1):
            if M[i,2]==M[i-1,2] and M[i,0]-M[i-1,1]<.04 and random.random()<.7 and W[i-1]>0:
                if np.abs(Y[i]-Y[i-1]).sum()<.5: M[i-1,1]=M[i,1];keep[i]=False
    M,Y,W=M[keep],Y[keep],W[keep];d=M[:,1]-M[:,0]
    if random.random()<.7: M[:,1]-=d*np.random.uniform(0,.3,len(M))
    if random.random()<.5: M[:,:2]+=np.random.normal(0,.015,(len(M),1))
    if random.random()<.5: M[:,2]+=np.where(np.random.rand(len(M))<.025,np.random.choice([-2,-1,1,2],len(M)),0)
    M[:,1]=np.maximum(M[:,1],M[:,0]+.04);return M,Y,W
class Chord(nn.Module):
    def __init__(s,h):
        super().__init__();s.inp=nn.Linear(22,h);s.g1=nn.GRU(h,h,batch_first=True,bidirectional=True);s.g2=nn.GRU(2*h,h,batch_first=True,bidirectional=True);s.out=nn.Linear(2*h,11);s.dr=nn.Dropout(.3)
    def forward(s,x): z=torch.relu(s.inp(x));z,_=s.g1(s.dr(z));z,_=s.g2(s.dr(z));return s.out(s.dr(z))
def pad(v,L): return np.pad(v,((0,L-len(v)),)+((0,0),)*(v.ndim-1))
def test(net,te):
    net.eval();r=[]
    with torch.no_grad():
        for k in SETS:
            ok=tot=ce=0
            for M,R,Y,W,_ in te[k]:
                o=torch.log_softmax(net(torch.tensor(feats(M,R))[None]),-1)[0].numpy();g=o.argmax(1);ok+=(Y[np.arange(len(g)),g]*W).sum();tot+=W[Y.sum(1)>0].sum();ce+=-((Y*o).sum(1)*W).sum()
            r.append((ok/tot,ce/tot))
    return r
if __name__=='__main__':
    h,steps,out=int(sys.argv[1]),int(sys.argv[2]),sys.argv[3];torch.set_num_threads(4);tr,te=load();print({k:(len(tr[k]),len(te[k])) for k in SETS},flush=True)
    net=Chord(h);opt=torch.optim.AdamW(net.parameters(),2e-3,weight_decay=3e-2);sch=torch.optim.lr_scheduler.OneCycleLR(opt,4e-3,total_steps=steps);L=112;t0=time.time()
    for it in range(steps):
        net.train();xs,ys,ws=[],[],[]
        for k in random.choices(SETS,MIX,k=40):
            M,R,Y,W,_=random.choice(tr[k]);n=random.randint(16,L);s=random.randrange(max(1,len(M)-n+1));M,Y,W=augment(M[s:s+n],Y[s:s+n],W[s:s+n]);xs.append(pad(feats(M,R),L));ys.append(pad(Y,L));ws.append(pad(W,L))
        x,y,w=[torch.tensor(np.array(v),dtype=torch.float32) for v in(xs,ys,ws)]
        l=-(y*torch.log_softmax(net(x),-1)).sum(-1);l=(l*w).sum()/w.sum();opt.zero_grad();l.backward();nn.utils.clip_grad_norm_(net.parameters(),1);opt.step();sch.step()
        if (it+1)%500==0 or it+1==steps: print(it+1,f'{l.item():.3f}',' | '.join(f'{k} {a:.3f}/{c:.3f}' for k,(a,c) in zip(SETS,test(net,te))),f'{time.time()-t0:.0f}s',flush=True)
    torch.save(net.state_dict(),out);print(sum(p.numel() for p in net.parameters()))
