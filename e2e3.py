import subprocess, time, sys
from playwright.sync_api import sync_playwright
srv = subprocess.Popen([sys.executable,'-m','http.server','8767','--bind','127.0.0.1'],cwd='site',stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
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
    ctx=b.new_context(viewport={'width':390,'height':760},device_scale_factor=2)
    def page(pid, extra=''):
        pg=ctx.new_page(); pg.on('pageerror',lambda e: errs.append(str(e)))
        pg.goto(f'http://127.0.0.1:8767/index.html?demo=1&turn=3000&pid={pid}{extra}'); return pg
    # ---- solo: tragere automată, boți ușori, meci până la 2, istoric
    s=page('s1'); s.fill('#name','Ana'); s.click('#btn-settings'); s.check('#set-auto'); s.uncheck('#set-sound'); s.click('#btn-settings-close')
    s.click('#btn-solo'); s.wait_for_selector('#lobby:not([hidden])')
    s.select_option('#opt-target','2'); s.select_option('#opt-bots','easy'); s.wait_for_timeout(200)
    st=s.evaluate("0"); s.click('#btn-start'); s.wait_for_selector('#game:not([hidden])')
    print('ceas în solo ascuns:', s.locator('#clock').is_hidden(), '| buton mesaj ascuns:', s.locator('#say-wrap').is_hidden())
    games=0; t0=time.time(); drew=False
    while time.time()-t0<400:
        if s.locator('#result').is_visible():
            games+=1; title=s.inner_text('#res-title'); btn=s.inner_text('#btn-again')
            print(f'partida {games}:', title, s.inner_text('#res-score'), '|', s.inner_text('#res-tally'), '| buton:', btn, '| istoric:', s.locator('#res-log li').count())
            if games==1: s.click('#res-log-wrap summary'); s.wait_for_timeout(200); s.screenshot(path='shot_res.png'); print('  ex.:', s.locator('#res-log li').first.inner_text())
            if btn=='Meci nou': break
            s.click('#btn-again'); s.wait_for_timeout(300); continue
        assert not s.is_enabled('#stock'), 'cu tragere automată pachetul nu trebuie apăsat'
        step(s); s.wait_for_timeout(100)
    s.click('#btn-res-leave'); s.wait_for_selector('#home:not([hidden])'); print('ieșire din ecranul de final ok'); s.close()
    # ---- online: timp limită 3 s, mesaje, confirmare la ieșire
    a=page('t1'); a.wait_for_selector('#home:not([hidden])'); a.click('#btn-create'); a.wait_for_selector('#lobby:not([hidden])'); code=a.inner_text('#lobby-code')
    b2=page('t2','&masa='+code); b2.wait_for_selector('#lobby:not([hidden])'); a.wait_for_timeout(1200)
    print('opțiuni blocate pentru invitat:', b2.is_disabled('#opt-target'), b2.is_disabled('#opt-bots'))
    a.click('#btn-start'); b2.wait_for_selector('#game:not([hidden])'); a.wait_for_timeout(600)
    print('ceas:', a.inner_text('#clock-txt'), '/', b2.inner_text('#clock-txt'))
    a.screenshot(path='shot_clock.png')
    mv0=a.evaluate("JSON.parse(localStorage.getItem('septica-demo-%s')).game.mv"%code)
    a.wait_for_timeout(9000)
    mv1=a.evaluate("JSON.parse(localStorage.getItem('septica-demo-%s')).game.mv"%code)
    print('fără nicio apăsare, în 9 s mutările au trecut de la', mv0, 'la', mv1)
    b2.click('#btn-say'); b2.locator('#say-menu button').nth(2).click(); a.wait_for_selector('.bubble', timeout=3000)
    print('mesaj văzut de celălalt:', a.inner_text('.bubble').replace('\n',' / ')); a.screenshot(path='shot_say.png')
    a.click('#btn-leave'); print('ieși în joc:', a.inner_text('#btn-leave'), '| încă la masă:', a.locator('#game').is_visible())
    b.close()
finally: srv.terminate()
print('errors:', errs)
