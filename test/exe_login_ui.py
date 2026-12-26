"""VectorForge.exe page with Higgsfield sign-in, driven against the stand-in OAuth+MCP server.
python3 test/exe_login_ui.py APP_URL STUB_URL     (run from the project folder; see test/run_all.sh)"""
import asyncio, json, os, sys, urllib.request
from playwright.async_api import async_playwright

APP, STUB = sys.argv[1], sys.argv[2]
OUT = 'test/out'; os.makedirs(OUT, exist_ok=True)
REF1, REF2 = 'samples/03-shapes/shapes-source.png', 'samples/01-logo/JOYCG-anchors.png'
CAPTURE = """
window.__saved = [];
window.showSaveFilePicker = async (o) => ({ name: o.suggestedName, createWritable: async () => {
  let n = 0, head = ''; return { write: async (b) => { const t = await b.text(); if (!head) head = t.slice(0, 24); n += t.length; }, close: async () => { window.__saved.push([o.suggestedName, n, head]); } }; } });
"""
def stub(path): return json.load(urllib.request.urlopen(STUB + path))

async def text(pg, sel): return (await pg.inner_text(sel)).strip()

async def wait_msg(pg, words, secs=30):
    for _ in range(secs * 4):
        m = await text(pg, '#hf-msg')
        if any(w in m for w in words): return m
        await pg.wait_for_timeout(250)
    return 'TIMEOUT: ' + await text(pg, '#hf-msg')

async def sign_in(ctx, pg):
    await pg.click('#hf-login'); await pg.wait_for_timeout(500)
    url = await pg.input_value('#hf-authurl')
    br = await ctx.new_page()                      # stands in for the person's browser
    await br.goto(url); done = await br.inner_text('main')
    await br.close()
    for _ in range(40):
        if 'ultra' in await text(pg, '#hf-state'): break
        await pg.wait_for_timeout(250)
    return url, done

async def main():
    out = {}
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('VF_CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 1360, 'height': 900}, locale='ko-KR')
        pg = await ctx.new_page()
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.add_init_script(CAPTURE)
        await pg.goto(APP); await pg.wait_for_timeout(1200)
        await pg.click('#src-tab-hf'); await pg.wait_for_timeout(200)
        out['1_before'] = {'state': await text(pg, '#hf-state'), 'button': await text(pg, '#hf-login'), 'body_hidden': await pg.is_hidden('#hf-body'),
                           'key_fields': await pg.locator('#hf-kid').count(), 'note': await text(pg, '#hf-note')}
        await pg.screenshot(path=OUT + '/login_before.png')
        await pg.click('#hf-login'); await pg.wait_for_timeout(500)
        out['2_waiting'] = {'state': await text(pg, '#hf-state'), 'wait_shown': await pg.is_visible('#hf-wait'), 'url': (await pg.input_value('#hf-authurl'))[:60]}
        await pg.screenshot(path=OUT + '/login_wait.png')
        await pg.click('#hf-cancel'); await pg.wait_for_timeout(400)
        out['3_cancel'] = await text(pg, '#hf-state')
        url, done = await sign_in(ctx, pg)
        out['4_signed_in'] = {'browser_page': done.replace('\n', ' '), 'state': await text(pg, '#hf-state'), 'body': await pg.is_visible('#hf-body'),
                              'logout': await pg.is_visible('#hf-logout'), 'button': await text(pg, '#hf-login')}
        out['models'] = await pg.evaluate("[...document.querySelectorAll('#hf-model option')].map(o=>o.value)")
        await pg.select_option('#hf-model', 'nano_banana_2_1')
        out['nb_res'] = await pg.evaluate("[...document.querySelectorAll('#hf-res option')].map(o=>o.value)"); out['nb_quality_shown'] = await pg.is_visible('#hf-q-wrap')
        await pg.select_option('#hf-model', 'recraft_v4_1'); out['recraft_note'] = await text(pg, '#hf-filecount')
        await pg.select_option('#hf-model', 'gpt_image_2_6')
        await pg.set_input_files('#hf-reffile', [REF1, REF2])
        await pg.fill('#hf-prompt', '등대와 갈매기')
        await pg.click('#hf-cost'); out['5_cost'] = await wait_msg(pg, ['예상 0', '오류', '거절'], 10)
        await pg.screenshot(path=OUT + '/login_in.png', full_page=True)
        await pg.click('#hf-go'); out['6_generate'] = await wait_msg(pg, ['완료', '못', '거절', '실패'])
        await pg.wait_for_timeout(2500)
        out['6_stats'] = (await text(pg, '.stats')).replace('\n', ' ')
        st = stub('/_state'); out['6_uploads'] = [(v['filename'], v['ct'], v['bytes'], v['confirmed']) for v in st['uploads'].values()]
        await pg.click('#save-btn'); await pg.click('#save-menu [data-fmt=ai]'); await pg.wait_for_timeout(600)
        out['7_saved'] = await pg.evaluate('window.__saved')
        await pg.click('#hf-go'); out['8_again'] = await wait_msg(pg, ['완료', '못', '거절', '실패'])
        out['8_uploads_after_second_run'] = len(stub('/_state')['uploads'])
        stub('/_expire_tokens'); await pg.click('#hf-login'); await pg.wait_for_timeout(1500)
        out['9_after_expiry'] = await text(pg, '#hf-state')
        await pg.select_option('#hf-model', 'custom'); await pg.fill('#hf-model-id', 'broke')
        await pg.click('#hf-go'); out['10_no_credits'] = await wait_msg(pg, ['크레딧', '거절', '못'])
        await pg.select_option('#hf-model', 'gpt_image_2_6')
        stub('/_revoke'); await pg.click('#hf-go'); await pg.wait_for_timeout(2500)
        out['11_revoked'] = {'state': await text(pg, '#hf-state'), 'note': await text(pg, '#hf-note'), 'body_hidden': await pg.is_hidden('#hf-body'), 'msg': await text(pg, '#hf-msg')}
        await sign_in(ctx, pg); out['12_again'] = await text(pg, '#hf-state')
        await pg.click('#hf-logout'); await pg.wait_for_timeout(600)
        out['13_logout'] = {'state': await text(pg, '#hf-state'), 'body_hidden': await pg.is_hidden('#hf-body'), 'toast': await text(pg, '#toast')}
        # a fresh window after signing in shows the account straight away
        await sign_in(ctx, pg)
        pg2 = await ctx.new_page(); await pg2.goto(APP); await pg2.wait_for_timeout(1500); await pg2.click('#src-tab-hf'); await pg2.wait_for_timeout(1200)
        out['14_new_window'] = await text(pg2, '#hf-state')
        await pg2.emulate_media(color_scheme='dark'); await pg2.screenshot(path=OUT + '/login_dark.png', full_page=True); await pg2.close()
        out['errors'] = errs
        await pg.close(); await b.close()
    print(json.dumps(out, ensure_ascii=False, indent=1))

asyncio.run(main())
