# chase.py: one chase in D minor for zero to three stars. The four pieces share every chord and every beat, so the game can slide from one to
# the next in the middle of a bar; each star adds players. 0: a ticking bass, plucked cellos. 1: the cellos dig in, an analog arpeggio, a drum
# on the beat. 2: violas, low brass, timpani. 3: everybody, with the horns calling.
from players import *
CH=['D','D','Bb','G','D','Eb','G','A']; ROOT={'D':'D','Bb':'Bb','G':'G','Eb':'Eb','A':'A'}
TRI={'D':['D3','A3','D4','F4'],'Bb':['D3','Bb3','D4','F4'],'G':['D3','Bb3','D4','G4'],'Eb':['Eb3','Bb3','Eb4','G4'],'A':['E3','A3','C#4','E4']}
LOW={'D':'D2','Bb':'Bb1','G':'G1','Eb':'Eb2','A':'A1'}
# sixteen notes a bar, the accents 3+3+3+3+4; numbers are steps above the root, '.' = the root again
OST={'D':[0,0,0,7,0,0,8,0,0,7,0,0,3,0,2,0],'Bb':[0,0,0,7,0,0,4,0,0,7,0,0,4,0,2,0],'G':[0,0,0,7,0,0,8,0,0,7,0,0,3,0,2,0],'Eb':[0,0,0,7,0,0,4,0,0,7,0,0,4,0,2,0],'A':[0,0,0,7,0,0,8,0,0,7,0,0,4,0,1,0]}
ACC=[1,.42,.5,.95,.42,.5,.95,.42,.5,.9,.42,.5,.9,.45,.85,.5]
T=lambda b,s:b*BAR+s*S16
def ost(inst,octave,g,vel,pan,lo,only=None,send=.22):
    tr=Track()
    for b,c in enumerate(CH):
        r=M(LOW[c])+octave
        while r<lo: r+=12
        for s in range(16):
            if only and s%16 not in only: continue
            tr.note(inst,r+OST[c][s],T(b,s),g*ACC[s],vel*(.55+.45*ACC[s]),dur=.19,pan=pan,send=send,rel=.1,hum=.004)
    return tr
def bass(bright,g):
    tr=Track()
    for b,c in enumerate(CH):
        r=M(LOW[c]); r=r if r>=31 else r+12
        for s in range(16): tr.put(pluck(r+(12 if s in(3,9,14) else 0),S16*.9,bright*(.75+.25*ACC[s]),s%3),T(b,s),g*(.6+.4*ACC[s]),0,.06)
    return tr
def drums(pat,g,k): # pat: list of (sixteenth, strength)
    tr=Track(); at=[]
    for b in range(8):
        for s,v in pat(b): tr.put(k,T(b,s),g*v,0,.12); at.append(T(b,s))
    return tr,at
def timp(pat,g,vel=.6,pan=.1,send=.4,low=0):
    tr=Track()
    for b,c in enumerate(CH):
        r=M(LOW[c]); r=r+12 if r<38 else r
        for s,v in pat(b): tr.note('Timpani',r-low,T(b,s),g*v,vel*v,dur=1.1,pan=pan,send=send,rel=.7,hum=.003)
    return tr
def held(inst,octs,g,vel,pan,swell=.5,bars=1,send=.4,tri=False):
    tr=Track()
    for b in range(0,8,bars):
        c=CH[b]
        for o in octs:
            ps=[M(p)+o for p in TRI[c]] if tri else [M(LOW[c])+o]
            for i,p in enumerate(ps): tr.note(inst,p,T(b,0),g,vel,dur=BAR*bars*.97,pan=pan+(i-1.5)*.18*tri,send=send,att=swell,rel=.35,hum=.012)
    return tr
GONG=next(n['id'] for n in NOTES if 'gong_hit_mf_3' in n['title']); P={}
def arp(bright,g,up=0): # the city's own voice: an analog arpeggio, left and right in turn
    tr=Track()
    for b,c in enumerate(CH):
        n=[M(p)+12+up for p in TRI[c]]; seq=[n[0],n[2],n[1],n[3],n[2],n[1],n[3],n[2],n[0],n[3],n[1],n[2],n[3],n[1],n[2],n[3]]
        for s in range(16): x=pluck(seq[s],S16*1.1,bright*(.7+.3*ACC[s]),9+s%4); tr.put(x,T(b,s),g*(.55+.45*ACC[s]),.55*(-1)**s,.35); tr.put(x*.35,T(b,s)+3*S16,g*(.55+.45*ACC[s]),-.6*(-1)**s,.4)
    return tr
def make():
    P['pad']=Track(); [pad(P['pad'],[LOW[c]]+TRI[c][:3],T(b,0),BAR,.15,420,.5,1.0,.5) for b,c in enumerate(CH)]
    P['sub']=Track(); [sub(P['sub'],M(LOW[c]) if M(LOW[c])>=33 else M(LOW[c])+12,T(b,0),BAR*.99,.10) for b,c in enumerate(CH)]
    P['bass0'],P['bass1'],P['bass2'],P['bass3']=bass(150,.42),bass(210,.42),bass(290,.42),bass(400,.42)
    P['arp1'],P['arp2'],P['arp3']=arp(520,.2),arp(800,.2),arp(1250,.2)
    P['tick']=ost('Cello Section - tight pizzicato',12,.16,.3,-.25,50,send=.15)
    P['celloSoft']=ost('Cello Section - spiccato',0,.24,.45,.25,36)
    P['cello']=ost('Cello Section - spiccato',0,.34,.8,.3,36); P['viola']=ost('Viola Section - spiccato',12,.22,.75,-.3,50)
    P['violin']=ost('Violin Section - spiccato',24,.2,.8,-.45,57); P['violinHi']=ost('Violin Section - spiccato',36,.13,.85,-.5,69,only=(0,3,6,9,12,14))
    heart=lambda b:[(0,1),(3,.55),(8,.85),(11,.45)]
    four=lambda b:[(0,1),(4,.8),(8,.95),(12,.8)]+([(14,.6)] if b%2 else [])
    war=lambda b:[(0,1),(3,.75),(6,.8),(8,.6),(10,.75),(12,.95),(14,.6)]+([(13,.55),(15,.7)] if b%4==3 else [])
    k=kick(); kk=kick(40,120,.6)
    P['k0'],_=drums(heart,.42,k); P['k1'],_=drums(four,.5,k); P['k2'],_=drums(four,.55,k); P['k3'],_=drums(war,.6,kk)
    P['t1']=timp(lambda b:[(0,1)],.38,.5); P['t2']=timp(lambda b:[(0,1),(6,.6),(12,.75)]+([(14,.7)] if b%2 else []),.42,.65)
    P['t3']=timp(lambda b:[(0,1),(3,.7),(6,.8),(10,.7),(12,.9),(14,.8)]+([(15,.7)] if b%2 else []),.44,.9)
    P['roll']=Track(); [P['roll'].note('Timpani - rolls','A2',T(b,0),.34,.8,dur=BAR,pan=.1,send=.5,att=BAR*.95,rel=.15,hum=0) for b in(7,)]; P['roll'].note('Timpani - rolls','G2',T(3,8),.2,.6,dur=BAR/2,pan=.1,send=.5,att=BAR*.45,rel=.15,hum=0)
    P['trem']=held('Cello Section - tremolo',(12,),.16,.6,.2,.8); P['tremHi']=held('Violin Section - tremolo',(36,),.09,.8,-.3,.8)
    P['tuba']=held('Tuba - sustain',(0,),.24,.6,.05,.25); P['bone']=held('Tenor Trombone - sustain',(12,),.24,.8,.35,.9)
    P['stab']=Track()
    for b,c in enumerate(CH):
        for s,v in [(0,1),(6,.6)]+([(12,.75),(14,.85)] if b%2 else []):
            for i,p in enumerate([M(LOW[c]),M(LOW[c])+12,M(TRI[c][1])]): P['stab'].note(['Tuba - staccato','Tenor Trombone - staccato','F Horn - staccato'][i],p,T(b,s),[.3,.26,.24][i]*v,.8*v,dur=.42,pan=[0,.35,-.35][i],send=.45,rel=.2)
    P['horn']=Track() # the hunters' call: long, low horns
    for b,s,p,d in [(0,0,'D3',6),(0,6,'F3',2),(0,8,'E3',4),(0,12,'D3',4),(1,0,'A3',16),(2,0,'Bb3',6),(2,6,'A3',2),(2,8,'G3',4),(2,12,'F3',4),(3,0,'G3',16),(4,0,'D3',6),(4,6,'F3',2),(4,8,'A3',4),(4,12,'D4',4),(5,0,'Eb4',12),(5,12,'D4',4),(6,0,'Bb3',6),(6,6,'A3',2),(6,8,'G3',8),(7,0,'A3',16)]:
        for q,pn,g in((0,-.4,.13),(-12,.3,.10)): P['horn'].note('F Horn - sustain' if d>3 else 'F Horn - staccato',M(p)+q,T(b,s),g,.9,dur=d*S16*.96,pan=pn,send=.55,att=.05,rel=.18)
    P['gong']=Track(); P['gong'].put(raw(GONG)[:int(6*SR)]*np.linspace(1,0,int(6*SR)),0,.16,0,.4)
LV=[ # part, gain per level
 ('pad',(1,.95,.85,.7)),('sub',(1,1,1,.9)),('bass0',(0,0,0,0)),('bass1',(1,1,0,0)),('bass2',(0,0,1,0)),('bass3',(0,0,0,1.1)),
 ('arp1',(.45,1,0,0)),('arp2',(0,0,1,0)),('arp3',(0,0,0,1)),
 ('tick',(1,.7,0,0)),('celloSoft',(.6,1,0,0)),('cello',(0,0,1,1)),('viola',(0,0,.8,1)),('violin',(0,0,.0,1)),('violinHi',(0,0,0,.8)),
 ('k0',(1,0,0,0)),('k1',(0,.85,0,0)),('k2',(0,0,1,0)),('k3',(0,0,0,1)),('t1',(0,1,0,0)),('t2',(0,0,1,0)),('t3',(0,0,0,1)),('roll',(0,0,.7,1)),
 ('trem',(.5,.8,1,1)),('tremHi',(0,0,.0,1)),('tuba',(0,0,.9,1)),('bone',(0,0,1,1)),('stab',(0,0,0,1)),('horn',(0,0,0,1)),('gong',(0,0,.4,1))]
LOUD=[-19,-18,-17,-16]
def play():
    make(); S={k:mix(v,.9) for k,v in P.items()}
    for k in S: S[k]=S[k] if k[0]=='k' or k=='sub' or k[:4] in('bass','t1','t2','t3','roll') else hp(S[k],70)
    for l in range(4): yield 'chase'+(str(l) if l else ''),glue(shelf(sum(S[k]*g[l] for k,g in LV if g[l]),2600,-7 if l==3 else -6),-1.5,LOUD[l])
