import subprocess, time, sys
from playwright.sync_api import sync_playwright
srv = subprocess.Popen([sys.executable,'-m','http.server','8766','--bind','127.0.0.1'],cwd='site',stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(.8); errs=[]
def step(pg):
    if pg.locator('#result').is_visible() or pg.locator('#closed').is_visible(): return
    if pg.is_enabled('#stock'): pg.click('#stock'); return
    if pg.locator('#btn-pass').is_visible(): pg.click('#btn-pass'); return
    c = pg.locator('#hand .card:not([disabled])')
    if c.count(): c.first.click()
try:
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':390,'height':760})
    def page(pid, extra=''):
        pg=ctx.new_page(); pg.on('pageerror',lambda e: errs.append(str(e)))
        pg.goto(f'http://127.0.0.1:8766/index.html?demo=1&grace=4000&pid={pid}{extra}'); return pg
    # ---- masă de 3: unul pleacă -> bot; apoi revine -> își ia locul înapoi
    a=page('h1'); a.fill('#name','Gazda'); a.click('#btn-create'); a.wait_for_selector('#lobby:not([hidden])'); code=a.inner_text('#lobby-code')
    b2=page('h2','&masa='+code); b2.wait_for_selector('#lobby:not([hidden])')
    c3=page('h3','&masa='+code); c3.wait_for_selector('#lobby:not([hidden])')
    a.wait_for_timeout(1200); a.click('#btn-start')
    for pg in (a,b2,c3): pg.wait_for_selector('#game:not([hidden])')
    for _ in range(6):
        for pg in (a,b2,c3): step(pg)
        a.wait_for_timeout(150)
    a.close()   # pleacă gazda
    b2.wait_for_selector('#away:not([hidden])', timeout=6000); print('banner:', b2.inner_text('#away'))
    b2.wait_for_selector('#away', state='hidden', timeout=9000)
    st=b2.evaluate("JSON.parse(localStorage.getItem('septica-demo-%s'))"%code)
    print('după 4 s:', [(q['name'],bool(q.get('bot'))) for q in st['players']], 'gazdă nouă:', st['host'], 'status', st['status'])
    t0=time.time()
    for _ in range(25):
        for pg in (b2,c3): step(pg)
        b2.wait_for_timeout(150)
    mv1=b2.evaluate("JSON.parse(localStorage.getItem('septica-demo-%s')).game.mv"%code); print('jocul merge mai departe, mv =', mv1)
    a=page('h1'); a.wait_for_selector('#game:not([hidden])', timeout=5000); a.wait_for_timeout(1500)   # revine singur, din masa salvată
    st=b2.evaluate("JSON.parse(localStorage.getItem('septica-demo-%s'))"%code)
    print('după revenire:', [(q['name'],bool(q.get('bot'))) for q in st['players']])
    for pg in (a,b2,c3): pg.close()
    # ---- masă de 2: unul pleacă -> jocul se închide
    a=page('k1'); a.wait_for_selector('#home:not([hidden])'); a.click('#btn-create'); a.wait_for_selector('#lobby:not([hidden])'); code=a.inner_text('#lobby-code')
    b2=page('k2','&masa='+code); b2.wait_for_selector('#lobby:not([hidden])'); a.wait_for_timeout(1200); a.click('#btn-start')
    b2.wait_for_selector('#game:not([hidden])'); b2.close()
    a.wait_for_selector('#closed:not([hidden])', timeout=9000); print('în 2:', a.inner_text('#closed-title'), '|', a.inner_text('#closed-note'))
    a.click('#btn-closed'); a.wait_for_selector('#home:not([hidden])'); print('înapoi la început ok')
    b.close()
finally: srv.terminate()
print('errors:', errs)
