import sys, json
from playwright.sync_api import sync_playwright
out = '/workspace/god-sim-qa'
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1920, 'height': 1080})
    errs = []
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html?seed=21&villages=2&help=0')
    pg.wait_for_timeout(1200)
    # real mouse click on a villager (inspect tool)
    pos = pg.evaluate("(()=>{const g=window.__god; const p=g.sim.people.find(q=>!q.inside); const z=g.R.cam.z; return {x:(p.x*32-g.R.cam.x)*z, y:(p.y*32-g.R.cam.y)*z-10, id:p.id}})()")
    pg.mouse.click(pos['x'], pos['y'])
    pg.wait_for_timeout(400)
    sel = pg.evaluate("window.__god.R.sel && window.__god.R.sel.name")
    print('clicked villager ->', sel, '| card visible:', pg.is_visible('#person'))
    # use tools through the UI: bless then click on map
    pg.keyboard.press('4'); pg.mouse.click(900, 500); pg.keyboard.press('2'); pg.mouse.click(700, 400); pg.keyboard.press('Escape')
    pg.keyboard.press('Space'); paused = pg.evaluate("window.__god.speed"); pg.keyboard.press('Space')
    print('space toggles pause ->', paused, pg.evaluate("window.__god.speed"))
    pg.evaluate("window.__god.setSpeed(30)")
    for i in range(6):
        pg.wait_for_timeout(10000)
        s = pg.evaluate("(()=>{const g=window.__god.sim; return {y:g.year(), pop:g.people.length, v:g.villages.length, st:g.stats}})()")
        print(json.dumps(s))
    pg.screenshot(path=out + '/s5_late.png')
    pg.set_viewport_size({'width': 2560, 'height': 1440}); pg.wait_for_timeout(800)
    pg.screenshot(path=out + '/s6_1440.png')
    print('errors', errs, pg.evaluate("window.__errors"))
    b.close()
