import sys
from net import *
class Key(nn.Module):
    def __init__(s,h):
        super().__init__();s.inp=nn.Linear(22,h);s.g1=nn.GRU(h,h,batch_first=True,bidirectional=True);s.out=nn.Linear(2*h,3);s.dr=nn.Dropout(.25)
    # out: 0 = evidence for this home, 1 = how much this note should count, 2 = minor rather than major
    def forward(s,x,mask):
        z=torch.relu(s.inp(x));z,_=s.g1(s.dr(z));o=s.out(s.dr(z));w=torch.nn.functional.softplus(o[...,1])*mask;n=w.sum(-1)+1e-6
        return (o[...,0]*w).sum(-1),(o[...,2]*w).sum(-1)/n
def rot(M): return np.stack([feats(M,r) for r in range(12)])
def ktest(net,te,crop=None):
    net.eval();r=[];rnd=random.Random(5)
    with torch.no_grad():
        for k in SETS:
            h=e=n=0
            for M,R,Y,W,mn in te[k]:
                if crop: s=rnd.randrange(max(1,len(M)-crop+1));M=M[s:s+crop]
                a,b=net(torch.tensor(rot(M)),torch.ones(12,len(M)));g=int(a.argmax());h+=g==R;e+=(g==R and int(b[g]>0)==mn);n+=1
            r.append(f'{k} {h/n:.3f}/{e/n:.3f}')
    return ' '.join(r)
if __name__=='__main__':
    h,steps,out=int(sys.argv[1]),int(sys.argv[2]),sys.argv[3];torch.set_num_threads(4);tr,te=load();net=Key(h);opt=torch.optim.AdamW(net.parameters(),3e-3,weight_decay=3e-2);sch=torch.optim.lr_scheduler.OneCycleLR(opt,6e-3,total_steps=steps);L=90;t0=time.time()
    for it in range(steps):
        net.train();xs,ms,rs,mn=[],[],[],[]
        for k in random.choices(SETS,[.28,.2,.26,.26],k=20):
            M,R,Y,W,q=random.choice(tr[k]);n=random.randint(10,L);s=random.choice([0,max(0,len(M)-n),random.randrange(max(1,len(M)-n+1))]);M,Y,W=augment(M[s:s+n],Y[s:s+n],W[s:s+n])
            xs.append(np.pad(rot(M),((0,0),(0,L-len(M)),(0,0))));ms.append(np.repeat(pad(np.ones(len(M),'f4'),L)[None],12,0));rs.append(R);mn.append(q)
        x=torch.tensor(np.concatenate(xs));m=torch.tensor(np.concatenate(ms));a,b=net(x,m);a=a.view(-1,12);b=b.view(-1,12);R=torch.tensor(rs)
        l=nn.functional.cross_entropy(a,R)+.4*nn.functional.binary_cross_entropy_with_logits(b[torch.arange(len(R)),R],torch.tensor(mn,dtype=torch.float32));opt.zero_grad();l.backward();nn.utils.clip_grad_norm_(net.parameters(),1);opt.step();sch.step()
        if (it+1)%300==0 or it+1==steps: print(it+1,f'{l.item():.3f}','whole',ktest(net,te),'| 20 notes',ktest(net,te,20),f'{time.time()-t0:.0f}s',flush=True)
    torch.save(net.state_dict(),out);print(sum(p.numel() for p in net.parameters()))
