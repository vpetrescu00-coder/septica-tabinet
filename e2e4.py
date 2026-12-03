import subprocess, time, sys
from playwright.sync_api import sync_playwright
srv = subprocess.Popen([sys.executable,'-m','http.server','8768','--bind','127.0.0.1'],cwd='site',stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(.8); errs=[]
def step(pg):
    if pg.locator('#result').is_visible(): return
    c = pg.locator('#hand .card:not([disabled])')
    if not c.count(): return
    if not pg.locator('#hand .card.sel').count(): c.first.click()
    t = pg.locator('#btn-take')
    if t.is_visible() and t.is_enabled(): t.click()
    elif pg.locator('#btn-drop').is_visible(): pg.click('#btn-drop')
try:
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':390,'height':760},device_scale_factor=2)
    def page(pid, extra=''):
        pg=ctx.new_page(); pg.on('pageerror',lambda e: errs.append(str(e)))
        pg.goto(f'http://127.0.0.1:8768/index.html?demo=1&pid={pid}{extra}'); return pg
    s=page('q1'); s.fill('#name','Ana'); s.screenshot(path='shot_home.png')
    s.click('#pick-tabinet'); print('titlu:', s.inner_text('#mark'), '| reguli tabinet la vedere:', s.evaluate("!document.getElementById('rules-tabinet').hidden"))
    s.click('#btn-solo'); s.wait_for_selector('#lobby:not([hidden])')
    print(s.inner_text('#lobby-count'), '|', s.inner_text('#lobby-info'), '| opțiuni:', s.locator('#opt-target option').all_inner_texts())
    for _ in range(3): s.click('#btn-bot', force=True) if s.is_enabled('#btn-bot') else None; s.wait_for_timeout(120)
    print('după 3 apăsări pe „Adaugă un bot”:', s.inner_text('#lobby-count'))
    s.locator('#lobby-players .ghost').last.click(); s.locator('#lobby-players .ghost').last.click(); s.wait_for_timeout(200)
    s.select_option('#opt-target','51'); s.wait_for_timeout(150); s.click('#btn-start'); s.wait_for_selector('#game:not([hidden])')
    s.wait_for_timeout(400)
    # alegere manuală: selectez o carte, văd propunerea
    s.locator('#hand .card').first.click(); s.wait_for_timeout(200); print('mesaj după alegere:', s.inner_text('#status')); s.screenshot(path='shot_tab.png')
    t0=time.time(); rounds=0
    while time.time()-t0<500:
        if s.locator('#result').is_visible():
            rounds+=1; btn=s.inner_text('#btn-again')
            print(f'tura {rounds}:', s.inner_text('#res-title'), s.inner_text('#res-score'), '|', s.inner_text('#res-tally'), '| buton:', btn)
            if rounds==1: print('  ', ' / '.join(s.locator('#res-break tr').all_inner_texts()).replace('\t',' ').replace('\n',' ')); print('  ', s.inner_text('#res-note')); s.screenshot(path='shot_tabres.png')
            if btn=='Meci nou' or rounds>=6: break
            s.click('#btn-again'); s.wait_for_timeout(300); continue
        step(s); s.wait_for_timeout(120)
    s.close()
    # online în 4: 2 oameni + 2 boți, echipe
    a=page('w1'); a.wait_for_selector('#home:not([hidden])'); a.click('#pick-tabinet'); a.click('#btn-create'); a.wait_for_selector('#lobby:not([hidden])'); code=a.inner_text('#lobby-code')
    b2=page('w2','&masa='+code); b2.wait_for_selector('#lobby:not([hidden])'); print('invitatul vede:', b2.inner_text('#mark'), '|', b2.inner_text('#lobby-count'))
    a.wait_for_timeout(1200); a.click('#btn-bot'); a.wait_for_timeout(150); a.click('#btn-bot'); a.wait_for_timeout(200); a.click('#btn-start')
    for pg in (a,b2): pg.wait_for_selector('#game:not([hidden])')
    t0=time.time(); shot=False
    while not a.locator('#result').is_visible() and time.time()-t0<400:
        for pg in (a,b2): step(pg)
        if not shot and time.time()-t0>12: a.screenshot(path='shot_tab4.png'); shot=True
        a.wait_for_timeout(120)
    print('în 4:', a.inner_text('#res-title'), a.inner_text('#res-score'), '//', b2.inner_text('#res-title'), b2.inner_text('#res-score'))
    print('scroll x:', a.evaluate('document.documentElement.scrollWidth - innerWidth'))
    b.close()
finally: srv.terminate()
print('errors:', errs)
