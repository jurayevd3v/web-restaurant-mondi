import sys,struct,zipfile,hashlib
def info(p):
    b=open(p,'rb').read(); x=zipfile.ZipFile(p).read('AndroidManifest.xml'); o=8; S=[]; ids=[]; r={}
    while o<len(x):
        t,hs,sz=struct.unpack_from('<HHI',x,o)
        if t==1:
            n,_,fl,st=struct.unpack_from('<IIII',x,o+8)
            for i in range(n):
                q=o+st+struct.unpack_from('<I',x,o+hs+4*i)[0]
                if fl&256:
                    q+=2 if x[q]&128 else 1; l=x[q]; q+=1
                    if l&128: l=(l&127)<<8|x[q]; q+=1
                    S.append(x[q:q+l].decode('utf8','replace'))
                else: l=struct.unpack_from('<H',x,q)[0]; S.append(x[q+2:q+2+2*l].decode('utf-16le','replace'))
        elif t==0x180: ids=list(struct.unpack_from('<%dI'%((sz-8)//4),x,o+8))
        elif t==0x102:
            name=S[struct.unpack_from('<I',x,o+20)[0]]; ast,asz,ac=struct.unpack_from('<HHH',x,o+24)
            for i in range(ac):
                _,nm,raw,_,_,ty,v=struct.unpack_from('<IIIHBBI',x,o+16+ast+i*asz); k=ids[nm] if nm<len(ids) else 0
                if k==0x0101021b: r['code']=v
                elif k==0x0101021c: r['name']=S[raw] if raw<len(S) else v
                elif name=='manifest' and S[nm]=='package': r['pkg']=S[raw]
                elif k in(0x0101020c,0x01010270): r['min' if k==0x0101020c else 'target']=v
                elif name=='uses-permission' and k==0x01010003: r.setdefault('perm',[]).append(S[raw].split('.')[-1])
        o+=sz
    e=b.rfind(b'PK\5\6'); cd=struct.unpack_from('<I',b,e+16)[0]
    if b[cd-16:cd]==b'APK Sig Block 42':
        z=struct.unpack_from('<Q',b,cd-24)[0]; q=cd-z
        while q<cd-24:
            l,i=struct.unpack_from('<QI',b,q)
            if i in(0x7109871a,0xf05368c0):
                v=b[q+12:q+8+l]; rd=lambda a,k:(a[k+4:k+4+struct.unpack_from('<I',a,k)[0]],k+4+struct.unpack_from('<I',a,k)[0])
                s,_=rd(v,0); s,_=rd(s,0); sd,_=rd(s,0); _,k=rd(sd,0); c,_=rd(sd,k); c,_=rd(c,0); r['cert']=hashlib.sha256(c).hexdigest()
            q+=8+l
    return r
for p in sys.argv[1:]: print(p.split('/')[-1],info(p))
