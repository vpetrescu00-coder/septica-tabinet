import subprocess, time, sys
from playwright.sync_api import sync_playwright
srv = subprocess.Popen([sys.executable,'-m','http.server','8769','--bind','127.0.0.1'],cwd='site',stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(.8); errs=[]
def step(pg):
    if pg.locator('#result').is_visible(): return
    if pg.locator('#btn-pass').is_visible(): pg.click('#btn-pass'); return
    c = pg.locator('#hand .card:not([disabled])')
    if c.count(): c.first.click()
try:
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':390,'height':760},device_scale_factor=2)
    for bots in (1,5):
        s=ctx.new_page(); s.on('pageerror',lambda e: errs.append(str(e)))
        s.goto('http://127.0.0.1:8769/index.html?demo=1&pid=c%d'%bots); s.fill('#name','Ana'); s.click('#pick-septica'); s.click('#btn-solo'); s.wait_for_selector('#lobby:not([hidden])')
        for _ in range(bots-1): s.click('#btn-bot'); s.wait_for_timeout(120)
        s.select_option('#opt-mode','chaos'); s.wait_for_timeout(200); print(s.inner_text('#lobby-info'))
        s.click('#btn-start'); s.wait_for_selector('#game:not([hidden])'); s.wait_for_timeout(500)
        print('cărți în mână:', s.locator('#hand .card').count(), '| pachet:', s.inner_text('#stock-lbl'), '| scroll y:', s.evaluate('document.documentElement.scrollHeight - innerHeight'), 'x:', s.evaluate('document.documentElement.scrollWidth - innerWidth'))
        s.screenshot(path='shot_chaos%d.png'%bots)
        t0=time.time()
        while not s.locator('#result').is_visible() and time.time()-t0<300: step(s); s.wait_for_timeout(100)
        print('final:', s.inner_text('#res-title'), s.inner_text('#res-score'), '| istoric:', s.locator('#res-log li').count()); s.close()
    # tabinet nu arată modul
    s=ctx.new_page(); s.goto('http://127.0.0.1:8769/index.html?demo=1&pid=c9'); s.click('#pick-tabinet'); s.click('#btn-solo'); s.wait_for_selector('#lobby:not([hidden])'); print('mod ascuns la tabinet:', s.locator('#opt-mode-wrap').is_hidden())
    b.close()
finally: srv.terminate()
print('errors:', errs)
