import torch,numpy as np,base64,json
out={}
for name,f in(('chord','eng/c32.pt'),('key','eng/k24.pt')):
    sd=torch.load(f);meta=[];blob=b''
    for k,v in sd.items():
        v=v.numpy();s=float(np.abs(v).max()/127) or 1.;q=np.round(v/s).astype('i1');meta.append([k,list(v.shape),float('%.6g'%s)]);blob+=q.tobytes()
    out[name]={'m':meta,'b':base64.b64encode(blob).decode()}
open('eng/model.js','w').write('// Learned tables (made by the training step, see CONTEXT.md). Do not edit by hand.\nconst MODEL = '+json.dumps(out,separators=(',',':'))+';\n')
