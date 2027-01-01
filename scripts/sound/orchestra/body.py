# body.py: what you need, played by one player each, on top of any calm piece (src/survival/score.ts): hungry, thirsty, tired. Each one keeps to the
# notes that the street's chords and the hiding place's chords share, bar by bar, and plays from the middle: it is you, not the city.
from players import *
T=lambda b,s:b*BAR+s*S16
def bend(x,cents): # plays x with its pitch bent: `cents` over its length, as points (0..1, cents)
    n=len(x); t=np.arange(n)/n; r=2**(np.interp(t,[c[0] for c in cents],[c[1] for c in cents])/1200); i=np.cumsum(r)-r[0]; return np.interp(i,np.arange(n),x,right=0).astype('f4')
def hungry(): # a stomach, on the low cellos: it growls, and knocks on an empty box
    P={k:Track() for k in('growl','knock')}
    for b,s,p,d,g,way in((0,8,'D3',1.3,.8,((0,0),(.35,260),(1,-420))),(3,4,'A2',2.1,1,((0,0),(.25,-180),(.6,330),(1,-260))),(5,10,'C3',1.1,.7,((0,-120),(.5,200),(1,-300))),(7,0,'F3',2.3,1,((0,0),(.3,220),(.55,-120),(1,-700)))):
        x=tone('Cello Section - vibrato sustain',float(M(p)),.7,1)[:int(d*1.5*SR)]; x=bend(x,way)[:int(d*SR)]; n=len(x); t=np.arange(n)/SR
        f=8+5*np.sin(2*np.pi*t/d); x=x*(1-.55*(.5+.5*np.sin(2*np.pi*np.cumsum(f)/SR)))*np.clip(t/.12,0,1)*np.clip((d-t)/.35,0,1); P['growl'].put(x.astype('f4'),T(b,s),.5*g,0,.25)
    for b,s,p,v in((1,0,'D3',1),(1,3,'D3',.5),(2,8,'C3',.8),(4,0,'D3',1),(4,3,'D3',.5),(6,0,'Bb2',.9),(6,3,'Bb2',.45)): P['knock'].note('Cello Section - tight pizzicato',p,T(b,s),.3*v,.5,dur=.35,send=.2,rel=.15)
    return lp(sum(mix(v,1.,1.6,1800) for v in P.values()),2200,1)
def drop(f,sec=.16): # a drop of water: a note that hurries up as it goes
    n=int(sec*SR); t=np.arange(n)/SR; return (np.sin(2*np.pi*np.cumsum(f*(1+.55*np.clip(t/.07,0,1)**2))/SR)*np.exp(-t/.035)*np.minimum(1,t/.004)).astype('f4')
def thirsty(): # a tap that drips, on a marimba: the one thing in the music without any echo
    tr=Track()
    for b,s,p,v in((0,0,'A4',1),(0,7,'A4',.55),(1,4,'F4',.9),(1,14,'A4',.5),(2,6,'C5',.8),(3,2,'A4',1),(3,12,'E4',.6),(4,0,'A4',1),(4,3,'F4',.5),(5,8,'C5',.8),(6,4,'F4',.9),(6,13,'D4',.5),(7,0,'A4',1),(7,10,'F4',.6)):
        tr.note('Marimba',p,T(b,s),.5*v,.5,dur=.5,send=0,rel=.3,hum=.002); tr.put(drop(440*2**((M(p)-69)/12)),T(b,s)-.012,.28*v,0,0)
    return lp(tr.dry,3000,1)
def tired(): # somebody nodding off over an electric piano: every phrase falls and comes later, and its last note sinks
    tr=Track()
    for b,s,p,v,sag in((0,0,'A4',1,0),(0,6,'F4',.85,0),(0,13,'D4',.75,0),(1,6,'A3',.7,70),(2,4,'F4',.9,0),(2,12,'C4',.75,0),(3,8,'A3',.65,80),(4,0,'A4',1,0),(4,7,'F4',.85,0),(4,15,'D4',.7,0),(5,9,'C4',.65,0),(6,6,'Bb3',.6,130)):
        x=key(p,4.2 if sag else 2.8,.45); k=len(x)/SR; wow=[(q,-sag*q**1.5+9*np.sin(2*np.pi*.6*q*k)) for q in np.linspace(0,1,40)]; tr.put(bend(x,wow),T(b,s),.3*v,0,.9)
    return lp(mix(tr,1.1,4.6,1600),1800,1)
PLAY={'hungry':(hungry,-26),'thirsty':(thirsty,-23),'tired':(tired,-21)}
def play(names):
    for n in names: f,l=PLAY[n]; yield n,glue(f(),-3,l)
