"""The stand-alone page (dist/VectorForge.html) and the panel page in Chrome, without Higgsfield:
sample traced, Save menu formats (Save As picker stood in), copy, phone width without sideways
scrolling, both themes, and the panel preview (no Node there, so it must say so calmly).
python3 test/ui.py     (run from the project folder after node build.js)"""
import asyncio, json, os, pathlib
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'test/out'; OUT.mkdir(parents=True, exist_ok=True)
PAGE = (ROOT / 'dist/VectorForge.html').as_uri()
PANEL = (ROOT / 'plugin/com.vectorforge.panel/index.html').as_uri()
CAPTURE = """window.__saved=[];window.showSaveFilePicker=async o=>({createWritable:async()=>{let n=0,head='';return{write:async b=>{const t=await b.text();if(!head)head=t.slice(0,16);n+=t.length},close:async()=>{window.__saved.push([o.suggestedName,n,head])}}}});"""

async def main():
    out = {}
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('VF_CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        for name, vp, scheme in [('desk', {'width': 1360, 'height': 900}, 'light'), ('phone', {'width': 390, 'height': 844}, 'dark')]:
            pg = await b.new_page(viewport=vp, color_scheme=scheme, locale='ko-KR')
            errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.add_init_script(CAPTURE)
            await pg.goto(PAGE); await pg.wait_for_timeout(2500)
            r = {'errors': errs, 'stats': (await pg.inner_text('.stats')).replace('\n', ' '),
                 'overflow_px': await pg.evaluate('document.documentElement.scrollWidth - innerWidth'),
                 'export_panel_gone': await pg.locator('summary:has-text("내보내기")').count() == 0}
            await pg.click('#save-btn'); await pg.wait_for_timeout(200)
            r['menu'] = await pg.evaluate("(()=>{const m=document.getElementById('save-menu').getBoundingClientRect();return {open:!document.getElementById('save-menu').hidden,left:Math.round(m.left),right:Math.round(m.right),vw:innerWidth}})()")
            await pg.screenshot(path=str(OUT / f'{name}_menu.png'))
            await pg.click('#save-menu [data-fmt=ai]'); await pg.wait_for_timeout(500)
            await pg.click('#save-btn'); await pg.click('#save-menu [data-fmt=zip]'); await pg.wait_for_timeout(800)
            await pg.click('#save-btn'); await pg.click('#save-menu [data-fmt=svg]'); await pg.wait_for_timeout(400)
            r['saved'] = await pg.evaluate('window.__saved')
            r['toast'] = await pg.inner_text('#toast')
            await pg.screenshot(path=str(OUT / f'{name}.png'), full_page=(name == 'desk'))
            out[name] = r; await pg.close()
        # an Illustrator file: opened, anchors laid again, saved (test/vec_import.js writes the two files)
        pg = await b.new_page(viewport={'width': 1360, 'height': 900}, locale='ko-KR')
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.add_init_script(CAPTURE)
        await pg.goto(PAGE); await pg.wait_for_timeout(1500)
        r = {'errors': errs}
        for key, f in [('pdf', 'vec-messy-pdf.ai'), ('ps', 'vec-messy.ai')]:
            await pg.set_input_files('#file', str(OUT / f)); await pg.wait_for_timeout(2500)
            r[key] = {'stats': (await pg.inner_text('.stats')).replace('\n', ' '), 'msg': await pg.inner_text('#msg'),
                      'anchors': int((await pg.inner_text('#st-anchors')).replace(',', '')), 'layers': await pg.locator('#layers li').count(),
                      'colors_off': await pg.is_disabled('#colors')}
        await pg.screenshot(path=str(OUT / 'vec_ai.png'))
        await pg.click('[data-lang=en]'); await pg.wait_for_timeout(300)
        r['english'] = {'msg': await pg.inner_text('#msg'), 'korean_left': await pg.evaluate("(document.querySelector('.app') || document.body).innerText.split('\\n').filter(t => /[가-힣]/.test(t) && t.trim() !== '한국어')")}
        await pg.click('[data-lang=ko]'); await pg.wait_for_timeout(300)
        await pg.click('#tab-source'); await pg.wait_for_timeout(200)
        r['original_paths'] = await pg.locator('#stage svg path').count()
        await pg.click('#tab-outline'); await pg.wait_for_timeout(200); await pg.screenshot(path=str(OUT / 'vec_ai_outline.png'))
        # anchors shown on the preview, wheel zoom, drag, double-click back to the whole picture
        vb = "document.querySelector('#stage svg').getAttribute('viewBox')"
        await pg.click('#pts-btn'); await pg.wait_for_timeout(200)
        full = await pg.evaluate(vb); bb = await pg.locator('#stage svg').bounding_box()
        z = {'points': await pg.locator('#stage .pts circle').count(), 'anchors': int((await pg.inner_text('#st-anchors')).replace(',', ''))}
        await pg.mouse.move(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2)
        for _ in range(4): await pg.mouse.wheel(0, -100)
        await pg.wait_for_timeout(100); z['zoomed'] = await pg.evaluate(vb) != full; z['label'] = await pg.inner_text('#zoom-v'); at = await pg.evaluate(vb)
        z['point_px'] = round(await pg.evaluate("document.querySelector('#stage .pts circle').getBoundingClientRect().width"), 1)
        await pg.mouse.down(); await pg.mouse.move(bb['x'] + bb['width'] / 2 - 80, bb['y'] + bb['height'] / 2 - 40, steps=4); await pg.mouse.up()
        z['dragged'] = await pg.evaluate(vb) != at
        await pg.dblclick('#stage svg'); await pg.wait_for_timeout(100); z['fit_again'] = await pg.evaluate(vb) == full
        await pg.click('#pts-btn'); r['zoom'] = z
        await pg.click('#save-btn'); await pg.click('#save-menu [data-fmt=ai]'); await pg.wait_for_timeout(500)
        r['saved'] = await pg.evaluate('window.__saved')
        await pg.set_input_files('#file', str(ROOT / 'README.md')); await pg.wait_for_timeout(300)
        r['not_a_vector'] = await pg.inner_text('#msg')
        await pg.set_input_files('#file', str(ROOT / 'samples/03-shapes/shapes-source.png')); await pg.wait_for_timeout(2500)
        r['image_again'] = {'colors_off': await pg.is_disabled('#colors'), 'stats': (await pg.inner_text('.stats')).replace('\n', ' ')}
        out['ai'] = r; await pg.close()
        pg = await b.new_page(viewport={'width': 380, 'height': 900}, locale='ko-KR')
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(PANEL); await pg.wait_for_timeout(1200)
        out['panel'] = {'errors': errs, 'host': await pg.inner_text('#hostinfo'), 'account': await pg.inner_text('#acct-state'),
                        'credit': (await pg.inner_text('.credit')).replace('\n', ' | ')}
        await pg.screenshot(path=str(OUT / 'panel.png'), full_page=True)
        await b.close()
    print(json.dumps(out, ensure_ascii=False, indent=1))

asyncio.run(main())
