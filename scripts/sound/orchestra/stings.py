# stings.py: what the game itself says: spotted, a star more, level up, a ping. Deep, clean and short, played by the orchestra with a few real
# things in it (a keyboard, a ratchet, an air gun). Nothing is distorted and little lies between 2 and 6 kHz: that hurt (decision 326).
from players import *
CLIPS={c['id']:c for c in json.load(open(os.path.join(HERE,'clips.json')))}
def clip(i,a,d,peak=1.,low=None,high=None,rate=1.,tail=.03):
    x,sr=source(i,CLIPS[str(i)]['set']); x=x[int(a*sr):int((a+d)*sr)]; 
    if sr!=SR or rate!=1: r=sr*rate/SR; x=np.interp(np.arange(int(len(x)/r))*r,np.arange(len(x)),x)
    if low: x=sosfilt(butter(2,low,'high',fs=SR,output='sos'),x)
    if high: x=sosfilt(butter(2,high,fs=SR,output='sos'),x)
    n=int(tail*SR); x=x.copy(); x[-n:]*=np.linspace(1,0,n); k=int(.002*SR); x[:k]*=np.linspace(0,1,k); return (x/abs(x).max()*peak).astype('f4')
def out(trs,secs,peak=-3,tail=.5,hi=None,shelfdb=0,rev=1.,sec=1.8,lows=30):
    x=sum(mix(t,rev,sec,2800) for t in(trs if isinstance(trs,list) else [trs]))[:int(secs*SR)]
    x=sosfilt(butter(2,lows,'high',fs=SR,output='sos'),x,axis=0)
    if hi: x=sosfilt(butter(2,hi,fs=SR,output='sos'),x,axis=0)
    if shelfdb: x=x+(10**(shelfdb/20)-1)*sosfilt(butter(1,2500,'high',fs=SR,output='sos'),x,axis=0)
    n=int(tail*SR); x[-n:]*=(np.cos(np.linspace(0,np.pi,n))*.5+.5)[:,None]; return x*10**(peak/20)/abs(x).max()
def thump(t,at,g,lo=44,hi=110,sec=.5): t.put(kick(lo,hi,sec),at,g,0,.1)
def spotted(): # one blow: drum, low brass on an open D, and strings that shiver away
    t=Track(); thump(t,0,.9,40,130,.7)
    for p,g in(('D2',.8),('A2',.45)): t.note('Timpani',p,.0,g,.95,dur=1.8,send=.5,rel=.8,hum=0)
    for inst,p,g,pan in(('Tuba - staccato','D2',.6,0),('Tenor Trombone - staccato','D3',.45,.3),('Tenor Trombone - staccato','A2',.45,-.2),('F Horn - staccato','Eb3',.28,-.4)): t.note(inst,p,.005,g,.9,dur=.6,pan=pan,send=.7,rel=.25,hum=0)
    for i,(p,pan) in enumerate((('D3',-.5),('Eb3',.5),('A2',0))): t.note('Cello Section - tremolo',p,.05,.26,.8,dur=1.5,pan=pan,send=.7,att=.08,rel=.9,hum=0)
    return out(t,2.6,-2.5,1.2,2600)
def star(n): # as many blows as you have stars, each a step higher, and the ratchet of handcuffs
    t=Track(); gap=.17
    for i in range(n):
        last=i==n-1; at=i*gap; thump(t,at,.8 if last else .5,46,120,.45); t.note('Timpani',['D2','F2','A2'][i],at,.75 if last else .5,.85,dur=1.3 if last else .3,send=.4,rel=.5,hum=0)
        t.note('Cello Section - spiccato',['D2','F2','A2'][i],at,.5,.9,dur=.3,send=.4,rel=.2,hum=0); t.note('Tuba - staccato',['D2','F2','A2'][i],at,.35,.8,dur=.35,send=.4,rel=.2,hum=0)
    c=clip(193058,.0,.42,.12,250,3800); t.put(c,(n-1)*gap+.16,1,.15,.25); return out(t,(n-1)*gap+1.6,-3,.9,4200)
def level(notes,big,secs): # notes that run up the stairs, and a warm chord to stand on
    t=Track(); p=Track(); st=.075
    for i,n in enumerate(notes): at=i*st; t.note('Harp',n,at,.42,.7,dur=1.6,pan=-.4+.8*i/len(notes),send=.45,rel=.6,hum=0); t.put(key(n,1.4,.7),at,.22,.4-.8*i/len(notes),.4); t.put(pluck(M(n),.16,1500,i),at,.14,0,.3)
    hit=len(notes)*st; thump(t,hit,.55,48,110,.5); t.note('Timpani','D2',hit,.4,.6,dur=1.2,send=.4,rel=.6,hum=0)
    ch=['D3','A3','D4','F#4','A4']; pad(p,ch[:4]+(['D5'] if big else []),hit-.05,secs-hit-1.1,.17,1500,.05,1.1,.5)
    for q,inst,pan in(('D3','Tenor Trombone - sustain',.3),('A3','F Horn - sustain',-.3),('D2','Tuba - sustain',0)): t.note(inst,q,hit,.2,.6,dur=secs-hit-1.1,pan=pan,send=.6,att=.04,rel=1,hum=0)
    for i,q in enumerate(['A5','D6']+(['F#6','A6'] if big else [])): t.note('Glockenspiel',q,hit+.12+i*.11,.13,.5,dur=1.4,pan=(-1)**i*.4,send=.7,rel=.6,hum=0); t.put(key(M(q)-12,1.5,.5),hit+.12+i*.11,.12,(-1)**i*-.4,.6)
    return out([t,p],secs,-3,1.0,None,-3)
def escape(): # you are out: a harp runs up slowly into one warm chord of horns. No hit, no drum
    t=Track(); p=Track()
    for i,n in enumerate(['D4','A4','D5','F#5']): t.note('Harp',n,i*.15,.34,.55,dur=2.2,pan=-.3+.2*i,send=.55,rel=.8,hum=0)
    pad(p,['D3','A3','D4','F#4'],.15,2.2,.2,1100,.5,1.3,.6); sub(t,'D2',.3,2.4,.2)
    for q,inst,pan in(('D3','Tenor Trombone - sustain',.3),('A3','F Horn - sustain',-.3),('D2','Tuba - sustain',0)): t.note(inst,q,.3,.17,.5,dur=2.0,pan=pan,send=.6,att=.35,rel=1.2,hum=0)
    return out([t,p],3.9,-4,1.4,None,-4)
def hack(): # fast fingers on a keyboard, return, and the system says yes
    t=Track(); t.put(clip(388485,.35,1.0,.55,140,6500,1.08,.05),0,1,.1,.08); t.put(clip(330900,4.55,.16,.5,120,4500,.9),1.06,1,-.1,.1); thump(t,1.07,.28,70,120,.16)
    for i,(n,at) in enumerate((('A4',1.22),('D5',1.36))): t.put(key(n,1.1,.8),at,.34,(-.3,.3)[i],.35); t.put(pluck(M(n)-12,.2,900,i),at,.2,0,.2)
    return out(t,2.3,-4,.5,None,-2)
def flick(j): # a hologram that jumps: soft blips over a short hum
    a,b=(('D5','A4'),('F5','D5'),('A4','D4'))[j]; t=Track()
    for i,(n,at) in enumerate(((a,0),(a,.055),(b,.12))): t.put(pluck(M(n),.045,1300,i),at,.5,(-.5,.5,0)[i],.25); t.put(key(M(n)-12,.3,.8),at,.25,(.5,-.5,0)[i],.25)
    thump(t,.12,.3,60,120,.2); return out(t,.6,-6,.25,3500)
def beep(f,secs): # a tracker's: round, even, no bell in it
    n=int(secs*SR); t=np.arange(n)/SR; return ((np.sin(2*np.pi*f*t)+.18*np.sin(6*np.pi*f*t)+.3*np.sin(np.pi*f*t))*np.clip(t/.004,0,1)*np.clip((secs-t)/.02,0,1)).astype('f4')
def ping(): # they have got you: the tracker's beeps come faster and louder, and the lock is the loudest: two long beeps over a deep, uneasy hit
    t=Track(); at=0
    for i,gap in enumerate((.27,.2,.14,.1,.1)): t.put(beep(698,.055),at,.30+.03*i,0,.04); at+=gap
    n=int(.55*SR); fall=np.linspace(1,0,n)**.7
    for f,g in((698,.55),(349,.35)): t.put(beep(f,.15),at,g,0,.08); t.put(beep(f,.55)*fall,at+.21,g*1.1,0,.16)
    for d,g in((0,1),(.21,.7)):
        thump(t,at+d,1.1*g,48,120,.55); t.note('Timpani','D2',at+d,.55*g,.8,dur=1.0,send=.3,rel=.5,hum=0)
        for inst,p,q in(('Tuba - staccato','D2',.5),('Tenor Trombone - staccato','D3',.32),('F Horn - staccato','Eb3',.24)): t.note(inst,p,at+d,q*g,.9,dur=.5,send=.35,rel=.25,hum=0)
    return out(t,2.4,-4,.8,3800,0,.8,1.2)
def warn(): # somebody reaches for the phone: strings draw breath, two low notes ask
    t=Track(); [t.note('Cello Section - tremolo',p,0,.35,.8,dur=.75,pan=q,send=.5,att=.6,rel=.25,hum=0) for p,q in(('D3',-.3),('Eb3',.3))]
    for i,(p,at) in enumerate((('D3',.62),('Eb3',.80))): t.note('Cello Section - spiccato',p,at,.7,.9,dur=.35,send=.5,rel=.2,hum=0); t.note('F Horn - staccato',p,at,.35,.8,dur=.4,send=.6,rel=.2,hum=0); t.note('Timpani',M(p)-12,at,.4,.7,dur=.8,send=.4,rel=.4,hum=0); t.put(key(M(p)+24,.4,.5),at,.12,0,.4)
    return out(t,1.9,-3,.8,3500)
def boom(): # a door the size of a house closes far below
    t=Track(); thump(t,0,1,36,120,1.0); t.note('Timpani','D2',0,.6,.8,dur=2,send=.6,rel=1,hum=0); t.note('Timpani','A2',0,.25,.6,dur=1.6,send=.6,rel=1,hum=0); sub(t,'D1',.02,1.4,.25); return out(t,2.6,-2.5,1.5,1500,0,1.2,2.4)
def heart(): # two soft beats, clean, with enough body for a phone
    t=Track(); 
    for at,g in((0,1),(.23,.7)): x=kick(50,86,.24); y=kick(104,170,.16); t.put(x,at,g,0,.03); t.put(y,at,.35*g,0,.05)
    return out(t,.62,-3,.12,900,0,.4,.6)
def implant(): # it clicks in, breathes out, and the chip wakes up under your skin
    t=Track(); t.put(clip(328768,.18,.14,.22,300,3500),0,1,.1,.05); t.put(clip(212139,.02,.5,.4,400,3200,1.0,.35),.09,1,-.1,.12); p=Track()
    for at,g in((.42,.8),(.65,.55)): t.put(kick(50,90,.26),at,g,0,.05); t.put(kick(104,170,.16),at,g*.3,0,.05)
    pad(p,['D3','A3','E4'],.45,.9,.2,1000,.5,.9,.5); [t.put(key(n,1.2,.7),at,.2,q,.5) for n,at,q in(('A4',.95,-.3),('E5',1.08,.3))]; return out([t,p],2.5,-4,.7,None,-3)
def siren(): # the sirens on the roofs wind up and down, one near, one far, and a police car starts below
    f=clip(262278,0,20,.5,150,3000,1.,1.); n=int(6.6*SR); s=np.arange(n)/SR; pos=np.cumsum(.62+.38*np.sin(np.pi*np.clip(s/2.1,0,None)-np.pi/2)); w=(np.interp(pos,np.arange(len(f)),f)*np.minimum(1,s/.8)).astype('f4')
    c=clip(159750,.15,6,.5,200,3400,1.,2.2); t=Track(); t.put(w,0,.62,-.35,.5); t.put(w[:int(5.6*SR)]*.5,.45,.7,.6,.8); t.put(c,.9,.55,.25,.35); return out(t,6.8,-3,2.4,3400,0,1.,2.8,130)
def quad(seed=3,secs=3.2): # a remote-controlled helicopter over a square, and four small propellers that are never quite together; it comes by and goes
    r=np.random.default_rng(seed); n=int(secs*SR); t=np.arange(n)/SR; y=np.zeros((n,2)); bank=1+.05*np.sin(2*np.pi*.6*t)+.03*np.sin(2*np.pi*1.7*t+1)
    air=sosfilt(butter(2,[700,3200],'band',fs=SR,output='sos'),r.normal(size=n))
    for i,f0 in enumerate((196,204,213,224)):
        g=np.arange(0,secs+.1,.05); wob=np.interp(t,g,r.normal(0,.004,len(g))); f=f0*(bank+wob); ph=2*np.pi*np.cumsum(f)/SR; w=sum(np.sin(k*ph+r.random()*6)/k**.6/(1+(f0*k/2600)**4)**.5 for k in range(1,20)); a=(1+.5*np.sin(ph))/1.5; s=w*.2+air*a*.11; q=(i/3*1.2-.6+1)*np.pi/4; y+=np.stack([s*np.cos(q),s*np.sin(q)],1)
    y=sosfilt(butter(2,150,'high',fs=SR,output='sos'),y,axis=0); r=clip(416418,7,secs*1.4,1.,170,3600,1.4,.3)[:n]; r=np.pad(r,(0,n-len(r)))
    x=(y/abs(y).max()*.55+r[:,None]*.5)*(.25+.75*np.exp(-((t-1.35)/.75)**2))[:,None]*np.minimum(1,t/.4)[:,None]; return x/abs(x).max()*.5
SHEETS={ # several takes on one sheet stand half a second apart
 'spotted':[spotted],'stars':[lambda:star(1),lambda:star(2),lambda:star(3)],'levelup':[lambda:level(['D4','F#4','A4','D5','F#5','A5'],False,2.9)],'epic':[lambda:level(['D4','F#4','A4','D5','F#5','A5','D6','F#6'],True,3.8)],
 'escape':[escape],'hack':[hack],'flick':[lambda:flick(0),lambda:flick(1),lambda:flick(2)],'ping':[ping],'warn':[warn],'boom':[boom],'heart':[heart],'implant':[implant],'siren':[siren],'quad':[quad]}
def play(names):
    for n in names:
        gap=np.zeros((SR//2,2),'f4'); parts=[f().astype('f4') for f in SHEETS[n]]; yield n,np.concatenate([p for q in parts for p in(q,gap)]),[len(p)/SR for p in parts]
