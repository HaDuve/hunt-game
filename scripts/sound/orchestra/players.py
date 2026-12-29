# players.py: a small orchestra. Every note of it was recorded (notes.json: Versilian Studios' instruments, uploaded by Samulis, CC0), the
# synths are sums of sines. What it plays is written into eight bars that loop without a seam: every tail rings into the first bar.
import functools,json,os,urllib.request
import numpy as np,soundfile as sf
from scipy.ndimage import maximum_filter1d,uniform_filter1d
from scipy.signal import butter,fftconvolve,sosfilt
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.join(HERE,'..','..','..'); RAW=os.path.join(ROOT,'node_modules/.cache/sound'); USED=set()
SR=44100; BPM=85.; BEAT=60/BPM; BAR=4*BEAT; S16=BEAT/4; L=int(round(8*BAR*SR)); rng=np.random.default_rng(7)
NOTES=json.load(open(os.path.join(HERE,'notes.json')))
@functools.lru_cache(None)
def source(i,part):
    """A recording out of FSD50K, fetched the first time (scripts/sound/build.ts keeps its own in the same place)."""
    f=os.path.join(RAW,f'{i}.wav'); USED.add(str(i))
    if not os.path.exists(f): urllib.request.urlretrieve(f'https://huggingface.co/datasets/Fhrozen/FSD50k/resolve/main/clips/{part}/{i}.wav',f)
    x,sr=sf.read(f,dtype='float32'); return x if x.ndim==1 else x.mean(1),sr
@functools.lru_cache(None)
def raw(i):
    n=next(n for n in NOTES if n['id']==i); x,sr=source(i,n['set']); pk=abs(x).max(); on=int(np.argmax(abs(x)>pk*(.06 if n['len']<4 else .02))); x=x[max(0,on-int(.004*sr)):]; k=int(.003*sr); x=x.copy(); x[:k]*=np.linspace(0,1,k)
    return x/pk
NM={'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11}
def M(s):
    if not isinstance(s,str): return s
    p=NM[s[0]]; k=1
    while s[k] in '#b': p+=1 if s[k]=='#' else -1; k+=1
    return 12*(int(s[k:])+1)+p
@functools.lru_cache(4096)
def tone(inst,midi,vel,rr):
    c=[n for n in NOTES if n['inst']==inst and 'midi' in n]; d=min(abs(n['midi']-midi) for n in c); near=[n for n in c if abs(n['midi']-midi)<d+.6]; near.sort(key=lambda n:n['peak'])
    k=min(len(near)-1,int(vel*len(near))); same=[n for n in near if abs(n['peak']-near[k]['peak'])<5]; n=same[rr%len(same)]; r=2**((midi-n['midi'])/12); x=raw(n['id']); m=int(len(x)/r)
    return np.interp(np.arange(m)*r,np.arange(len(x)),x).astype('f4')
class Track:
    def __init__(s): s.dry=np.zeros((L,2),'f4'); s.wet=np.zeros((L,2),'f4'); s.n=0
    def put(s,x,t,g=1.,pan=0.,send=.25):  # t in seconds; wraps round the loop
        i=int(round(t*SR))%L; a=(pan+1)*np.pi/4; y=np.stack([x*np.cos(a),x*np.sin(a)],1)*g*1.414 if x.ndim==1 else x*g; k=0
        while k<len(y): m=min(len(y)-k,L-i); s.dry[i:i+m]+=y[k:k+m]; s.wet[i:i+m]+=y[k:k+m]*send; k+=m; i=0
    def note(s,inst,p,t,g=1.,vel=.6,dur=None,pan=0.,send=.25,att=0.,rel=.12,hum=.006):
        s.n+=1; x=tone(inst,float(M(p)),vel,s.n); x=x.copy()
        if dur: m=int((dur+rel)*SR); x=x[:m]; r=min(len(x),int(rel*SR)); x[-r:]*=np.linspace(1,0,r)**1.5
        if att: m=min(len(x),int(att*SR)); x[:m]*=np.linspace(0,1,m)**1.4
        s.put(x,t+rng.normal(0,hum),g*(1+rng.normal(0,.06)),pan,send)
@functools.lru_cache(None)
def hall(sec=2.6,low=3200,pre=.018):
    n=int(sec*1.4*SR); t=np.arange(n)/SR; r=np.random.default_rng(3).normal(size=(n,2))*np.exp(-6.9*t/sec)[:,None]; r=sosfilt(butter(1,low,fs=SR,output='sos'),r,axis=0); r=sosfilt(butter(2,130,'high',fs=SR,output='sos'),r,axis=0); r[:int(.03*SR)]*=np.linspace(0,1,int(.03*SR))[:,None]
    r=np.concatenate([np.zeros((int(pre*SR),2)),r]); return (r/np.sqrt((r**2).sum(0))).astype('f4')
def ring(x,h): # circular convolution: the tail of the last bar rings into the first
    n=len(x); o=np.zeros_like(x)
    for c in(0,1):
        y=fftconvolve(x[:,c],h[:,c]); 
        for k in range(0,len(y),n): s=y[k:k+n]; o[:len(s),c]+=s
    return o
def mix(tr,rev=1.,sec=2.6,low=3200): return tr.dry+rev*ring(tr.wet,hall(sec,low))
def around(f,x): # a filter that has already heard the end of the loop
    y=np.concatenate([x[-SR*2:],x]); return sosfilt(f,y,axis=0)[SR*2:]
def lp(x,f,o=2): return around(butter(o,f,fs=SR,output='sos'),x)
def hp(x,f,o=2): return around(butter(o,f,'high',fs=SR,output='sos'),x)
def shelf(x,f,db): # high shelf
    return x+(10**(db/20)-1)*hp(x,f,1)
# --- synths (no distortion anywhere) ---
def saw(f,n,ph=0.): # band-limited by summing partials
    t=np.arange(n)/SR; o=np.zeros(n,'f4'); k=1
    while f*k<5200 and k<60: o+=np.sin(2*np.pi*(f*k*t+ph*k))/k; k+=1
    return o*.6
@functools.lru_cache(2048)
def pluck(midi,dur,bright,seed=0): # an analog bass note: the filter closes while it rings
    n=int((dur+.09)*SR); t=np.arange(n)/SR; f=440*2**((midi-69)/12); o=np.zeros(n,'f4'); r=np.random.default_rng(seed); k=1
    while f*k<4000 and k<48:
        cut=bright*(1+2.2*np.exp(-t/.07)); a=1/(1+(f*k/cut)**4)**.5; o+=(np.sin(2*np.pi*f*k*t+r.random()*6.28)+.6*np.sin(2*np.pi*f*k*1.004*t+r.random()*6.28))*a/k; k+=1
    e=np.minimum(1,t/.004)*np.exp(-t/(dur*1.3)); e[-int(.05*SR):]*=np.linspace(1,0,int(.05*SR)); return o*e*.5
def pad(tr,ps,t,dur,g,cut=700,att=1.2,rel=1.6,send=.5,air=.25): # detuned saws, slow and dark, wide
    n=int((dur+rel)*SR); tt=np.arange(n)/SR; e=np.clip(tt/att,0,1)**1.3*np.clip((dur+rel-tt)/rel,0,1)**1.3
    for i,p in enumerate(ps):
        f=440*2**((M(p)-69)/12); y=np.zeros((n,2),'f4')
        for d in(-.0045,-.0012,.0021,.005):
            ph=rng.random(); a=(np.clip(d*140+rng.uniform(-.25,.25),-.9,.9)+1)*np.pi/4; k=1; w=np.zeros(n,'f4')
            while f*k<cut*5 and k<40:
                lf=1+air*np.sin(2*np.pi*(.11+.03*i)*tt+ph*6+k*.3); w+=np.sin(2*np.pi*(f*k*(1+d)*tt+ph*k))/k/(1+(f*k/cut)**4)**.5*lf; k+=1
            y[:,0]+=w*np.cos(a); y[:,1]+=w*np.sin(a)
        tr.put(y*e[:,None]*.3,t,g,0,send)
@functools.lru_cache(None)
def kick(lo=44.,hi=95.,sec=.42): n=int(sec*SR); t=np.arange(n)/SR; f=lo+(hi-lo)*np.exp(-t/.035); y=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t/(sec*.33))*np.minimum(1,t/.0025); y[-900:]*=np.linspace(1,0,900); return y.astype('f4')
def sub(tr,p,t,dur,g): n=int(dur*SR); tt=np.arange(n)/SR; f=440*2**((M(p)-69)/12); y=(np.sin(2*np.pi*f*tt)+.35*np.sin(4*np.pi*f*tt))*np.clip(tt/.05,0,1)*np.clip((dur-tt)/.12,0,1); tr.put(y.astype('f4'),t,g,0,0)
def key(p,dur=2.4,soft=1.): # a soft electric piano: FM with little bite
    n=int(dur*SR); t=np.arange(n)/SR; f=440*2**((M(p)-69)/12); i=1.1*soft*np.exp(-t/.35)*min(1,330/f); y=np.sin(2*np.pi*f*t+i*np.sin(2*np.pi*f*t))+.12*np.sin(2*np.pi*f*4*t)*np.exp(-t/.06); return (y*np.exp(-t/(dur*.32))*np.minimum(1,t/.006)*np.clip((dur-t)/.2,0,1)).astype('f4')
def duck(x,times,depth=.35,rec=.22): # makes room for the drum
    e=np.ones(L,'f4'); n=int(rec*2*SR); s=1-depth*np.exp(-np.arange(n)/SR/(rec*.5))
    for t in times: i=int(t*SR)%L; m=min(n,L-i); e[i:i+m]=np.minimum(e[i:i+m],s[:m]); 
    return x*e[:,None]
def lufs(x):
    b=sosfilt(butter(2,60,'high',fs=SR,output='sos'),x,axis=0); y=b+.58*sosfilt(butter(1,1700,'high',fs=SR,output='sos'),x,axis=0); return -.7+10*np.log10((y**2).sum(1).mean()+1e-12)
def bite(x): b=sosfilt(butter(4,[2000,6000],'band',fs=SR,output='sos'),x,axis=0); n=4410; return 20*np.log10(max(np.sqrt((b[i:i+n]**2).sum(1).mean()) for i in range(0,len(b)-n,n))+1e-9)
def glue(x,peak=-1.5,want=None): # level, then a gentle limiter that rounds the loudest hits (looks ahead, no distortion)
    if want is not None: x=x*10**((want-lufs(x))/20)
    c=10**(peak/20); w=int(.006*SR); p=abs(x).max(1); from_=np.maximum(1,p/c); 
    if from_.max()>1:
        g=1/maximum_filter1d(from_,w*2,mode='wrap'); o=_rel(np.concatenate([g,g]),np.exp(-1/(.09*SR))); g=uniform_filter1d(o[len(g):],w,mode='wrap'); x=x*g[:,None]
    return x
def _rel(g,a):
    o=np.empty_like(g); v=1.
    B=32; m=g[:len(g)//B*B].reshape(-1,B).min(1); q=np.empty_like(m); aa=a**B
    for i,z in enumerate(m.tolist()): v=min(z,1-(1-v)*aa); q[i]=v
    o[:len(q)*B]=np.minimum(np.repeat(q,B),g[:len(q)*B]); o[len(q)*B:]=v; return o
