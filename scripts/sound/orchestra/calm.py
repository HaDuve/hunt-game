# calm.py: day, dusk, the way out and suspicion at three stars. No drum kit: the pulse comes from bass, harp, marimba and keys. Under them lies
# what is held, not struck, of a piece ACE-Step made (made/bed-*.mp3).
import subprocess,sys
import players
from scipy.ndimage import median_filter
from scipy.signal import istft,stft
from players import *
MUSIC='../../mobile/assets/sound/music/'; T=lambda b,s:b*BAR+s*S16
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
def city(dark,two=False): # day (dark 0) and dusk (dark 1): the same street, the same chords, less light. `two`: the day's second round, where the cello sings
    back=tune(-.13); P={k:Track() for k in('pad','air','bass','harp','key','cello','mar','arp')}
    CH=[('Bb1',['F3','A3','D4']),('D2',['F3','A3','C4']),('Bb1',['F3','C4','D4']),('D2',['E3','A3','F4'])]*2
    for b,(r,t) in enumerate(CH):
        pad(P['pad'],[M(r)+12]+t,T(b,0),BAR,.14,900-520*dark,1.0,1.5,.6); pad(P['air'],[M(t[1])+12,M(t[2])+12],T(b,0),BAR,.05,1500-900*dark,1.6,1.6,.8)
        deep=M(r) if M(r)>33.5 else M(r)+12; sub(P['bass'],deep,T(b,0),BAR*.98,.26); sub(P['bass'],deep+(12 if b%4==3 else 7 if b%2 else 0),T(b,10),S16*5,.07)
        for s,v in((0,1),(6,.5),(10,.6)) if not dark else ((0,1),(8,.45)): P['bass'].put(pluck(M(r)+12 if M(r)<34 else M(r),S16*(5-3*(s>0)),260-90*dark,1),T(b,s),.42*v,0,.08)
        ar=[M(t[0])+12,M(t[2]),M(t[1])+12,M(t[2])+12]
        for s in range(0,16,2 if dark else 1):
            sw=.35+.65*np.sin(np.pi*((b%4)*16+s)/64)**2; P['arp'].put(pluck(ar[(s//(2 if dark else 1))%4]+(12 if s%8==6 and not dark else 0),S16*1.6,(500+900*sw)*(1-.55*dark),5+s%4),T(b,s),.10*sw,.6*(-1)**(s//2),.6)
        for i,s in enumerate((2,5,8,11,14) if not dark else (4,10)): P['harp'].note('Harp',[M(t[0])+12,M(t[1])+12,M(t[2])+12,M(t[1])+12,M(t[2])][i%5]+(12 if (b+i)%4==3 else 0),T(b,s),.2,.45,dur=2.2,pan=-.4+.2*i,send=.6,rel=.8)
        if not dark:
            for s in(3,6,11,14): P['mar'].note('Marimba',[M(t[0]),M(t[1]),M(t[2]),M(t[1])][(s//3)%4]+12,T(b,s),.10,.4,dur=.7,pan=.45,send=.4,rel=.3)
    mel=[(0,4,'D5'),(0,10,'C5'),(0,12,'A4'),(1,4,'F4'),(1,8,'A4'),(2,4,'D5'),(2,8,'F5'),(2,12,'E5'),(3,2,'C5'),(3,8,'A4'),(4,4,'D5'),(4,10,'C5'),(4,12,'A4'),(5,4,'G4'),(5,8,'A4'),(6,4,'F5'),(6,10,'E5'),(6,12,'D5'),(7,4,'C5'),(7,10,'A4')]
    if two: mel=[(b,s,p) for b,s,p in mel if b%2 and s!=4]
    for b,s,p in mel:
        if dark and s in(10,): continue
        P['key'].put(key(M(p)-12*dark,2.6,.8-.3*dark),T(b,s),.105,.25,.7)
    if two: line(P['cello'],'Cello Section - vibrato sustain',[(0,0,'D4',12),(0,12,'C4',4),(1,0,'A3',16),(2,0,'F4',10),(2,10,'E4',6),(3,0,'C4',16),(4,0,'D4',12),(4,12,'F4',4),(5,0,'G4',8),(5,8,'A4',8),(6,0,'F4',12),(6,12,'E4',4),(7,0,'D4',8),(7,8,'C4',8)],.12,.55,-.15,.65,.25,.6)
    line(P['cello'],'Cello Section - vibrato sustain',[(0,0,'F3',16),(1,0,'E3',8),(1,8,'D3',8),(2,0,'D3',16),(3,0,'C3',8),(3,8,'E3',8),(4,0,'F3',16),(5,0,'A3',16),(6,0,'Bb3',8),(6,8,'A3',8),(7,0,'E3',16)],.11+.08*dark,.5,.2,.6,.5,.7)
    back(); S={k:mix(v,1.,3.4,3000-900*dark) for k,v in P.items()}; h=still(bed('made/bed-day.mp3'))
    S['bed']=lp(hp(h,45),420,2)*.8 if dark else hp(h,45)*.9
    G=dict(pad=1,air=1,bass=1,harp=.9,key=1,cello=1,mar=1,arp=1.6,bed=.55); S={k:v*G[k] for k,v in S.items()}
    return shelf(sum(S.values()),2600,-4-4*dark)
def high(): # suspicion with three stars: the piece you know, with strings that will not sit still, a clock and a slow heart
    P={k:Track() for k in('trem','clock','heart','horn','pad','hi')}
    for b in range(8):
        for i,p in enumerate(('D3','A2')): P['trem'].note('Cello Section - tremolo',p,T(b,0),.2,.6,dur=BAR,pan=.3-.5*i,send=.5,att=.5,rel=.6)
        P['trem'].note('Cello Section - tremolo','Eb3' if b%4 in(1,2) else 'F3' if b%4==3 else 'D3',T(b,8),.2,.8,dur=BAR/2,pan=-.2,send=.5,att=1.0,rel=.5)
        for s in range(0,16,2): P['clock'].note('Cello Section - tight pizzicato','D4' if s%8 else 'A3',T(b,s),.13*(1 if s%4==0 else .55),.35,dur=.2,pan=-.35 if s%4 else .35,send=.35,rel=.1,hum=.003)
        for s,v in((0,1),(3,.6),(8,.8),(11,.45)): P['heart'].put(kick(),T(b,s),.4*v,0,.15)
        P['heart'].note('Timpani','D2',T(b,0),.26,.4,dur=1.4,pan=.1,send=.5,rel=.8)
    for b,p in((1,'D3'),(3,'Eb3'),(5,'D3'),(7,'C#3')): P['horn'].note('F Horn - sustain',p,T(b,0),.10,.8,dur=BAR,pan=-.3,send=.7,att=1.6,rel=.8); P['horn'].note('Tuba - sustain',M(p)-12,T(b,0),.13,.7,dur=BAR,pan=.1,send=.6,att=1.4,rel=.8)
    for b,p in((2,'A4'),(3,'Bb4'),(6,'A4'),(7,'G#4')): P['hi'].note('Violin Section - tremolo',p,T(b,0),.06,.5,dur=BAR,pan=-.5,send=.8,att=1.8,rel=.8)
    pad(P['pad'],['D2','A2','D3'],0,8*BAR-1,.1,380,1,2,.5)
    S={k:mix(v,1.,3.0,2600) for k,v in P.items()}; b=bed(MUSIC+'tension.mp3'); h=still(b); S['bed']=h*1.25+(b-h)*.4
    return shelf(sum(S.values()),2600,-5)
def win(): # out: the piece without its snare, with warm brass and harp over it
    b=bed('made/bed-win.mp3'); h=still(b); return h+(b-h)*.16
def hush(): # the night's second round: the same piece, its drums a long way off
    b=bed(MUSIC+'night.mp3'); h=still(b); return h*1.15+(b-h)*.3
PLAY={'day':(lambda:city(0),-18),'dayTwo':(lambda:city(0,True),-18),'dusk':(lambda:city(1),-18),'tensionHigh':(high,-17),'win':(win,-17),'nightTwo':(hush,-18)}
def play(names):
    for n in names: f,l=PLAY[n]; yield n,glue(f(),-1.5,l)
