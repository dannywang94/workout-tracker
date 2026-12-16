import sys, json, subprocess, time, os
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SHOTS = os.environ.get('SHOTS', '/tmp/layout-shots'); os.makedirs(SHOTS, exist_ok=True)
from playwright.sync_api import sync_playwright
srv = subprocess.Popen(['python3','-m','http.server','8123','-d',ROOT],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(1)
sizes=[(390,664),(390,750),(320,568)]
out={}
try:
  with sync_playwright() as p:
    try: b=p.chromium.launch()
    except Exception: b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for w,h in sizes:
      for scheme in ['light','dark']:
        ctx=b.new_context(viewport={'width':w,'height':h},color_scheme=scheme)
        pg=ctx.new_page(); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.add_init_script("""
          window.__spoken=[];
          window.SpeechSynthesisUtterance=function(t){this.text=t};
          window.speechSynthesis={speak:u=>window.__spoken.push(u.text),cancel(){},getVoices:()=>[]};
        """)
        pg.goto('http://localhost:8123/index.html'); pg.wait_for_timeout(400)
        def m(tag):
          r=pg.evaluate("""()=>{const m=document.getElementById('main');return {sx:document.documentElement.scrollWidth>innerWidth, mainOverflowY:m.scrollHeight>m.clientHeight+1, mainOverflowX:m.scrollWidth>m.clientWidth+1}}""")
          out[f'{w}x{h}-{scheme}-{tag}']=r
          if scheme=='light' or tag=='run': pg.screenshot(path=f'{SHOTS}/{w}x{h}-{scheme}-{tag}.png')
        m('today')
        pg.click('[data-v=hoops]'); m('hoops-idle')
        pg.click('[data-a=hp-start]'); pg.wait_for_timeout(600); m('run')
        pg.evaluate("window.hoopsTick") 
        pg.click('[data-a=hp-end]'); pg.click('[data-a=hp-end]'); m('results')
        out[f'{w}x{h}-{scheme}-errs']=errs
        ctx.close()
    b.close()
finally:
  srv.terminate()
bad=[k for k,v in out.items() if (k.endswith('errs') and v) or (isinstance(v,dict) and (v['sx'] or v['mainOverflowX'] or (k.endswith('-today') and k.startswith('390') and v['mainOverflowY'])))]
for k in bad: print('FAIL',k,out[k])
print('layout:',len(out),'checks,',len(bad),'failed; screenshots in',SHOTS)
sys.exit(1 if bad else 0)
