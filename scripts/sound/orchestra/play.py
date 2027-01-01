# play.py [names]: plays the orchestra. Music goes to node_modules/.cache/sound/music (then `npm run sound -- music <beds>`), hits and signals to
# scripts/sound/made (then `npm run sound -- foley`). Needs python3 with numpy, scipy and soundfile, and ffmpeg.
import subprocess,sys
from players import *
import body,calm,chase,stings
def write(f,x,sr,*more): subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','2','-i','-','-ar',str(sr),'-map_metadata','-1',*more,f],input=x.astype('f4').tobytes(),check=True)
def said(n,x,*more): print(n.ljust(12),f'{len(x)/SR:5.1f} s  {lufs(x):6.1f} LUFS  2-6 kHz {bite(x):6.1f} dB',*more,flush=True)
def music(n,x): # a bar before and a bar after, so that the build can cut its loop out of the middle
    k=int(round(BAR*SR)); os.makedirs(os.path.join(RAW,'music'),exist_ok=True); write(os.path.join(RAW,'music',n+'.wav'),np.concatenate([x[-k:],x,x[:k]]),48000,'-c:a','pcm_f32le'); said(n,x)
if __name__=='__main__':
    want=sys.argv[1:] or ['chase',*calm.PLAY,*body.PLAY,*stings.SHEETS]
    if 'chase' in want:
        for n,x in chase.play(): music(n,x)
    for n,x in calm.play([n for n in want if n in calm.PLAY]): music(n,x)
    for n,x in body.play([n for n in want if n in body.PLAY]): music(n,x)
    for n,x,secs in stings.play([n for n in want if n in stings.SHEETS]): write(os.path.join(HERE,'..','made',n+'.mp3'),x,44100,'-b:a','160k'); said(n,x,secs)
