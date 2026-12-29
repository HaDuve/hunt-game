# calm.py: everything but the chase. There is no drum in it (owner, Dec 2026: "maybe remove drums from all music"): the pulse comes from bass, harp,
# marimba and plucked cellos. Some of it lies on what is held, not struck, of a piece ACE-Step made (made/bed-*.mp3).
import subprocess,sys
import players
from scipy.ndimage import median_filter
from scipy.signal import istft,stft
from players import *
T=lambda b,s:b*BAR+s*S16
def bed(f): # a loop as the game plays it: a quarter of a second after the click
    x=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',os.path.join(HERE,'..',f),'-ac','2','-ar',str(SR),'-f','f32le','-'],capture_output=True,check=True).stdout,'f4').reshape(-1,2); i=int(abs(x[:int(.4*SR),0]).argmax())+int(.25*SR); x=x[i:i+L]; return np.pad(x,((0,L-len(x)),(0,0)))
def still(x): # what is held stays, what is struck goes: long in time against wide in pitch
    y=np.concatenate([x[-SR*2:],x,x[:SR*2]]); o=[]
    for c in(0,1): _,_,S=stft(y[:,c],SR,nperseg=4096,noverlap=3072); A=abs(S); H=median_filter(A,(1,31)); P=median_filter(A,(31,1)); o.append(istft(S*(H**2/(H**2+(1.6*P)**2+1e-12)),SR,nperseg=4096,noverlap=3072)[1][SR*2:SR*2+L])
    return np.stack(o,1).astype('f4')
def tune(c): # play everything c semitones off, to sit with a recorded bed
    o=players.M; g=(lambda s:o(s)+c); 
    for k in(players,sys.modules[__name__]): k.M=g
    return lambda:[setattr(k,'M',o) for k in(players,sys.modules[__name__])]
def line(tr,inst,seq,g,vel=.5,pan=0,send=.5,att=.3,rel=.5):
    for b,s,p,d in seq: tr.note(inst,p,T(b,s),g,vel,dur=d*S16*.98,pan=pan,send=send,att=att,rel=rel,hum=.01)
def city(dark,two=False): # day (0), dusk (1) and night (2): the same street, the same chords, every time less light and fewer notes. `two`: the second round, where the cello sings
    of=lambda *v:v[dark]; back=tune(-.13); P={k:Track() for k in('pad','air','bass','harp','key','cello','mar','arp')}
    CH=[('Bb1',['F3','A3','D4']),('D2',['F3','A3','C4']),('Bb1',['F3','C4','D4']),('D2',['E3','A3','F4'])]*2
    for b,(r,t) in enumerate(CH):
        pad(P['pad'],[M(r)+12]+t,T(b,0),BAR,of(.14,.14,.17),of(900,380,300),1.0,1.5,of(.6,.6,.75)); pad(P['air'],[M(t[1])+12,M(t[2])+12],T(b,0),BAR,of(.05,.05,.045),of(1500,600,460),1.6,1.6,.8)
        deep=M(r) if M(r)>33.5 else M(r)+12; sub(P['bass'],deep,T(b,0),BAR*.98,of(.26,.26,.30)); 
        if dark<2: sub(P['bass'],deep+(12 if b%4==3 else 7 if b%2 else 0),T(b,10),S16*5,.07)
        for s,v in of(((0,1),(6,.5),(10,.6)),((0,1),(8,.45)),((0,.8),)): P['bass'].put(pluck(M(r)+12 if M(r)<34 else M(r),S16*(5-3*(s>0)),of(260,170,130),1),T(b,s),.42*v,0,.08)
        ar=[M(t[0])+12,M(t[2]),M(t[1])+12,M(t[2])+12]; every=of(1,2,2)
        for s in range(0,16,every):
            sw=.35+.65*np.sin(np.pi*((b%4)*16+s)/64)**2; P['arp'].put(pluck(ar[(s//every)%4]+(12 if s%8==6 and not dark else 0),S16*1.6,(500+900*sw)*of(1,.45,.33),5+s%4),T(b,s),of(.10,.10,.085)*sw,.6*(-1)**(s//2),of(.6,.6,.8))
        for i,s in enumerate(of((2,5,8,11,14),(4,10),(10,) if b%2 else ())): P['harp'].note('Harp',[M(t[0])+12,M(t[1])+12,M(t[2])+12,M(t[1])+12,M(t[2])][i%5]+(12 if (b+i)%4==3 and dark<2 else 0),T(b,s),of(.2,.2,.16),.45,dur=2.2,pan=-.4+.2*i,send=of(.6,.6,.8),rel=.8)
        if not dark:
            for s in(3,6,11,14): P['mar'].note('Marimba',[M(t[0]),M(t[1]),M(t[2]),M(t[1])][(s//3)%4]+12,T(b,s),.10,.4,dur=.7,pan=.45,send=.4,rel=.3)
    mel=[(0,4,'D5'),(0,10,'C5'),(0,12,'A4'),(1,4,'F4'),(1,8,'A4'),(2,4,'D5'),(2,8,'F5'),(2,12,'E5'),(3,2,'C5'),(3,8,'A4'),(4,4,'D5'),(4,10,'C5'),(4,12,'A4'),(5,4,'G4'),(5,8,'A4'),(6,4,'F5'),(6,10,'E5'),(6,12,'D5'),(7,4,'C5'),(7,10,'A4')]
    if dark==2: mel=[(0,4,'D5'),(0,12,'A4'),(1,8,'F4'),(2,4,'D5'),(2,12,'E5'),(3,8,'A4'),(4,4,'D5'),(4,12,'A4'),(5,8,'G4'),(6,4,'F5'),(6,12,'D5'),(7,8,'A4')] # the day's tune, half of it left
    if two: mel=[(b,s,p) for b,s,p in mel if b%2 and s!=4]
    for b,s,p in mel:
        if dark==1 and s==10: continue
        P['key'].put(key(M(p)-12*(dark==1),of(2.6,2.6,3.6),of(.8,.5,.45)),T(b,s),of(.105,.105,.10),.25,of(.7,.7,1.0))
    if two: line(P['cello'],'Cello Section - vibrato sustain',[(0,0,'D4',12),(0,12,'C4',4),(1,0,'A3',16),(2,0,'F4',10),(2,10,'E4',6),(3,0,'C4',16),(4,0,'D4',12),(4,12,'F4',4),(5,0,'G4',8),(5,8,'A4',8),(6,0,'F4',12),(6,12,'E4',4),(7,0,'D4',8),(7,8,'C4',8)] if not dark else [(0,0,'D3',16),(1,0,'A3',16),(2,0,'F3',16),(3,0,'C3',8),(3,8,'E3',8),(4,0,'D3',16),(5,0,'G3',8),(5,8,'A3',8),(6,0,'F3',16),(7,0,'E3',16)],.12,.55,-.15,.65,.25+.4*(dark>0),.6)
    line(P['cello'],'Cello Section - vibrato sustain',[(0,0,'F3',16),(1,0,'E3',8),(1,8,'D3',8),(2,0,'D3',16),(3,0,'C3',8),(3,8,'E3',8),(4,0,'F3',16),(5,0,'A3',16),(6,0,'Bb3',8),(6,8,'A3',8),(7,0,'E3',16)],of(.11,.19,.12),.5,.2,.6,of(.5,.5,.9),.7)
    back(); S={k:mix(v,1.,of(3.4,3.4,4.2),of(3000,2100,1700)) for k,v in P.items()}; h=still(bed('made/bed-day.mp3'))
    S['bed']=hp(h,45)*.9 if not dark else lp(hp(h,45),of(0,420,320),2)*.8
    G=dict(pad=1,air=1,bass=1,harp=.9,key=1,cello=1,mar=1,arp=1.6,bed=.55); S={k:v*G[k] for k,v in S.items()}
    x=shelf(sum(S.values()),2600,of(-4,-8,-11)); return shelf(x,700,-4) if dark==2 else x
def without(x,mid=.5): # a generated piece without its drums: what is held, and of what is struck only the middle, where the plucked notes are
    h=still(x); return h+lp(hp(x-h,220,4),1500,4)*mid
def low(x,f,db): return x+(10**(db/20)-1)*lp(x,f,1) # low shelf
def beat(tr,pat,p,b,g): # a plucked bass note where a drum would be
    for s,v in pat: tr.put(pluck(M(p),S16*2.6,170,s%3),T(b,s),g*v,0,.12)
CAREFUL='made/bed-tension.mp3'
def watch(): # suspicion: the pulsing bass you know, and plucked cellos where the ticking drums were
    P={k:Track() for k in('clock','pulse')}
    for b in range(8):
        for s in range(0,16,2): P['clock'].note('Cello Section - tight pizzicato','D4' if s%8 else 'A3',T(b,s),.10*(1 if s%4==0 else .5),.3,dur=.2,pan=-.35 if s%4 else .35,send=.4,rel=.1,hum=.003)
        beat(P['pulse'],((0,1),(6,.55),(8,.7),(14,.45)),'D2',b,.36)
    return shelf(sum(mix(v,1.,3.0,2600) for v in P.values())+without(bed(CAREFUL),.4)*1.2,2600,-4)
def high(): # the same with three stars: strings that will not sit still, low brass, and the bass runs
    P={k:Track() for k in('trem','clock','pulse','horn','pad','hi')}
    for b in range(8):
        for i,p in enumerate(('D3','A2')): P['trem'].note('Cello Section - tremolo',p,T(b,0),.2,.6,dur=BAR,pan=.3-.5*i,send=.5,att=.5,rel=.6)
        P['trem'].note('Cello Section - tremolo','Eb3' if b%4 in(1,2) else 'F3' if b%4==3 else 'D3',T(b,8),.2,.8,dur=BAR/2,pan=-.2,send=.5,att=1.0,rel=.5)
        for s in range(0,16,2): P['clock'].note('Cello Section - tight pizzicato','D4' if s%8 else 'A3',T(b,s),.13*(1 if s%4==0 else .55),.35,dur=.2,pan=-.35 if s%4 else .35,send=.35,rel=.1,hum=.003)
        beat(P['pulse'],((0,1),(3,.6),(6,.7),(8,.85),(11,.6),(14,.7)),'D2',b,.4)
    for b,p in((1,'D3'),(3,'Eb3'),(5,'D3'),(7,'C#3')): P['horn'].note('F Horn - sustain',p,T(b,0),.12,.8,dur=BAR,pan=-.3,send=.7,att=1.6,rel=.8); P['horn'].note('Tuba - sustain',M(p)-12,T(b,0),.15,.7,dur=BAR,pan=.1,send=.6,att=1.4,rel=.8)
    for b,p in((2,'A4'),(3,'Bb4'),(6,'A4'),(7,'G#4')): P['hi'].note('Violin Section - tremolo',p,T(b,0),.06,.5,dur=BAR,pan=-.5,send=.8,att=1.8,rel=.8)
    pad(P['pad'],['D2','A2','D3'],0,8*BAR-1,.1,380,1,2,.5)
    return shelf(sum(mix(v,1.,3.0,2600) for v in P.values())+without(bed(CAREFUL),.35)*1.15,2600,-5)
def win(): # out: the sun comes up. Four voices and a lot of air: warm chords, a deep bass, a harp that takes its time, one horn
    P={k:Track() for k in('pad','bass','harp','horn')}
    CH=[('D2',['F#3','A3','D4']),('D2',['F#3','A3','E4']),('G2',['G3','B3','D4']),('G2',['G3','B3','F#4']),('B1',['F#3','B3','D4']),('A1',['E3','A3','C#4']),('G2',['G3','B3','D4']),('D2',['F#3','A3','D4'])]
    for b,(r,t) in enumerate(CH):
        pad(P['pad'],[M(r)+12]+t,T(b,0),BAR,.17,700,.9,1.5,.6); sub(P['bass'],M(r) if M(r)>=33 else M(r)+12,T(b,0),BAR*.98,.2)
        for i,s in enumerate((0,4,8,12)): P['harp'].note('Harp',[M(t[0]),M(t[1]),M(t[2]),M(t[1])+12][i],T(b,s),.26,.45,dur=2.6,pan=-.3+.2*i,send=.6,rel=.9)
    line(P['horn'],'F Horn - sustain',[(0,0,'A3',12),(0,12,'D4',4),(1,0,'E4',16),(2,0,'D4',12),(2,12,'B3',4),(3,0,'F#4',16),(4,0,'D4',12),(4,12,'E4',4),(5,0,'C#4',16),(6,0,'B3',8),(6,8,'D4',8),(7,0,'A3',16)],.13,.5,-.2,.75,.25,.6)
    return shelf(sum(mix(v,1.,3.6,2800) for v in P.values()),2600,-4)
PLAY={'day':(lambda:city(0),-18),'dayTwo':(lambda:city(0,True),-18),'dusk':(lambda:city(1),-18),'night':(lambda:city(2),-18),'nightTwo':(lambda:city(2,True),-18),'tension':(watch,-18),'tensionHigh':(high,-17),
 'win':(win,-18),'menu':(lambda:low(without(bed('made/bed-menu.mp3'),.35),110,-9),-18),'hidden':(lambda:without(bed('made/bed-hidden.mp3'),.7),-20)}
def play(names):
    for n in names: f,l=PLAY[n]; yield n,glue(f(),-1.5,l)
