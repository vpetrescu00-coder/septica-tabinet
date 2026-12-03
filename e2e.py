import subprocess, time, sys
from playwright.sync_api import sync_playwright
srv = subprocess.Popen([sys.executable,'-m','http.server','8765','--bind','127.0.0.1'],cwd='site',stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(.8)
errs=[]
def step(pg):
    """face o mutare dacă e rândul acestei pagini; întoarce True dacă a făcut ceva"""
    if pg.locator('#result').is_visible(): return False
    if pg.is_enabled('#stock'): pg.click('#stock'); return True
    if pg.locator('#btn-pass').is_visible(): pg.click('#btn-pass'); return True
    c = pg.locator('#hand .card:not([disabled])')
    if c.count(): c.first.click(); return True
    return False
try:
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':390,'height':760},device_scale_factor=2)
    def page(pid, extra=''):
        pg=ctx.new_page(); pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' and 'font' not in m.text.lower() and 'ERR_' not in m.text else None)
        pg.goto(f'http://127.0.0.1:8765/index.html?demo=1&pid={pid}{extra}'); return pg
    # --- solo cu boți, 4 jucători
    s=page('solo'); s.fill('#name','Ana'); s.click('#btn-solo'); s.wait_for_selector('#lobby:not([hidden])')
    s.click('#btn-bot'); s.click('#btn-bot'); s.wait_for_timeout(100)
    print('lobby solo:', s.inner_text('#lobby-info')); s.click('#btn-start'); s.wait_for_selector('#game:not([hidden])')
    s.wait_for_timeout(2500); s.screenshot(path='shot4.png')
    s.close()
    # --- online (probă): 3 oameni + 3 boți = 6
    a=page('aa'); a.fill('#name','Gigel'); a.click('#btn-create'); a.wait_for_selector('#lobby:not([hidden])')
    code=a.inner_text('#lobby-code'); print('cod', code)
    c2=page('bb', '&masa='+code); c2.wait_for_selector('#lobby:not([hidden])')  # intră singur din link, numele e deja salvat
    c3=page('cc'); c3.fill('#name','Ion'); c3.fill('#code',code.lower()); c3.click('#btn-join'); c3.wait_for_selector('#lobby:not([hidden])')
    a.wait_for_timeout(300)
    for _ in range(2): a.click('#btn-bot'); a.wait_for_timeout(150)
    print('lobby 5:', a.inner_text('#lobby-info'), '| start disabled:', a.is_disabled('#btn-start'))
    a.click('#btn-bot'); a.wait_for_timeout(200)
    x=page('dd'); x.fill('#name','Extra'); x.fill('#code',code); x.click('#btn-join'); x.wait_for_timeout(300); print('al 7-lea:', x.inner_text('#home-err')); x.close()
    print('lobby 6:', a.inner_text('#lobby-info')); a.click('#btn-start')
    for pg in (a,c2,c3): pg.wait_for_selector('#game:not([hidden])')
    pages=[a,c2,c3]; t0=time.time(); shot=False
    while not a.locator('#result').is_visible() and time.time()-t0<300:
        if not shot and a.locator('#trick .card').count()>=2 and a.locator('#hand .card.cuts').count(): a.wait_for_timeout(450); a.screenshot(path='shot6.png'); shot=True
        for pg in pages: step(pg)
        if False and not shot and a.locator('#trick .card').count()>=2 and a.locator('#hand .card.cuts').count(): a.screenshot(path='shot6.png'); shot=True
        a.wait_for_timeout(120)
    for pg in pages: pg.wait_for_selector('#result:not([hidden])', timeout=5000)
    print('6:', [pg.inner_text('#res-title')+' '+pg.inner_text('#res-score') for pg in pages])
    print('scroll x:', a.evaluate('document.documentElement.scrollWidth - innerWidth'))
    a.click('#btn-again'); c2.wait_for_selector('#result', state='hidden'); print('partidă nouă ok')
    b.close()
finally:
    srv.terminate()
print('errors:', errs)
