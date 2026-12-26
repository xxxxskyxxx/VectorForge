"""English mode of the VectorForge.exe page: no Korean may be left anywhere the person can see or a
screen reader can read, through every state; switching back restores Korean. Also the Save menu.
python3 test/i18n_ui.py APP_URL STUB_URL     (run from the project folder; see test/run_all.sh)"""
import asyncio, json, os, sys, urllib.request
from playwright.async_api import async_playwright

APP, STUB = sys.argv[1], sys.argv[2]
OUT = 'test/out'; os.makedirs(OUT, exist_ok=True)
CAPTURE = """window.__saved=[];window.showSaveFilePicker=async o=>{window.__picker=o.types[0].description;return{createWritable:async()=>({write:async()=>{},close:async()=>{window.__saved.push(o.suggestedName)}})}};"""
SCAN = """() => {
  const H = /[\\u3131-\\u318E\\uAC00-\\uD7A3]/, out = [];
  const skip = el => el.closest('[data-noi18n]') || el.closest('textarea') || el.closest('script') || el.closest('style');
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n; while ((n = w.nextNode())) { if (H.test(n.nodeValue) && !skip(n.parentElement)) out.push('text: ' + n.nodeValue.trim().slice(0, 90)); }
  document.querySelectorAll('[placeholder],[aria-label],[title],[alt]').forEach(el => {
    if (skip(el)) return;
    for (const a of ['placeholder', 'aria-label', 'title', 'alt']) { const v = el.getAttribute(a); if (v && H.test(v)) out.push(a + ': ' + v.slice(0, 90)); }
  });
  return [...new Set(out)];
}"""
def stub(path): return json.load(urllib.request.urlopen(STUB + path))

async def msg(pg, sel, words, secs=30):
    for _ in range(secs * 4):
        m = (await pg.inner_text(sel)).strip()
        if any(w in m for w in words): return m
        await pg.wait_for_timeout(250)
    return 'TIMEOUT: ' + (await pg.inner_text(sel)).strip()

async def main():
    out, left = {}, {}
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('VF_CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 1360, 'height': 900}, locale='ko-KR')
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.add_init_script(CAPTURE)
        await pg.goto(APP); await pg.wait_for_timeout(1500)
        out['default_lang'] = await pg.evaluate('document.documentElement.lang')
        await pg.click('[data-lang=en]'); await pg.wait_for_timeout(300)
        left['start'] = await pg.evaluate(SCAN)
        out['en_texts'] = {'save': await pg.inner_text('#save-btn'), 'tab': await pg.inner_text('#src-tab-hf'), 'subtitle': await pg.inner_text('.appbar p'), 'colors': await pg.inner_text('#o-colors'), 'layer_row': (await pg.inner_text('#layers li')).replace('\n', ' ')}
        await pg.click('#save-btn'); await pg.wait_for_timeout(200)
        left['save_menu'] = await pg.evaluate(SCAN)
        out['menu'] = {'open': await pg.is_visible('#save-menu'), 'head': await pg.inner_text('#save-menu .pophead')}
        await pg.screenshot(path=OUT + '/en_menu.png')
        await pg.click('#copy'); await pg.wait_for_timeout(300); out['copy_msg'] = await pg.inner_text('#msg')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(150); out['esc_closes'] = await pg.is_hidden('#save-menu')
        await pg.keyboard.press('Control+s'); await pg.wait_for_timeout(150); out['ctrl_s_opens'] = await pg.is_visible('#save-menu')
        await pg.click('h1'); await pg.wait_for_timeout(150); out['outside_click_closes'] = await pg.is_hidden('#save-menu')
        await pg.click('#src-tab-hf'); await pg.wait_for_timeout(300)
        left['hf_signed_out'] = await pg.evaluate(SCAN)
        await pg.click('#hf-login'); await pg.wait_for_timeout(500)
        left['hf_waiting'] = await pg.evaluate(SCAN)
        url = await pg.input_value('#hf-authurl')
        br = await ctx.new_page(); await br.goto(url); out['browser_page'] = (await br.inner_text('main')).replace('\n', ' '); out['browser_lang'] = await br.evaluate('document.documentElement.lang'); await br.close()
        out['state'] = await msg(pg, '#hf-state', ['credits'])
        left['hf_signed_in'] = await pg.evaluate(SCAN)
        await pg.set_input_files('#hf-reffile', ['samples/03-shapes/shapes-source.png'])
        await pg.fill('#hf-prompt', 'lighthouse and seagulls')
        await pg.click('#hf-cost'); out['cost'] = await msg(pg, '#hf-msg', ['About', 'fail', 'refused'])
        await pg.click('#hf-go'); out['generate'] = await msg(pg, '#hf-msg', ['Done', 'fail', 'refused', "Couldn't"])
        await pg.wait_for_timeout(2500)
        left['after_generate'] = await pg.evaluate(SCAN)
        out['stats'] = (await pg.inner_text('.stats')).replace('\n', ' ')
        await pg.click('#save-btn'); await pg.click('#save-menu [data-fmt=ai]'); await pg.wait_for_timeout(500)
        out['saved'] = await pg.evaluate('[window.__saved, window.__picker]'); out['save_toast'] = await pg.inner_text('#toast')
        await pg.select_option('#hf-model', 'recraft_v4_1'); await pg.click('#hf-go'); out['refs_refused'] = await msg(pg, '#hf-msg', ['reference'])
        await pg.select_option('#hf-model', 'custom'); await pg.fill('#hf-model-id', 'broke')
        await pg.click('#hf-go'); out['no_credits'] = await msg(pg, '#hf-msg', ['credits', 'refused'])
        left['errors_shown'] = await pg.evaluate(SCAN)
        stub('/_revoke'); await pg.select_option('#hf-model', 'gpt_image_2_6'); await pg.click('#hf-go'); await pg.wait_for_timeout(2500)
        out['revoked_note'] = await pg.inner_text('#hf-note')
        left['revoked'] = await pg.evaluate(SCAN)
        await pg.click('#plugin-install'); await pg.wait_for_timeout(600); out['plugin_toast'] = await pg.inner_text('#toast')
        left['plugin_error'] = await pg.evaluate(SCAN)
        await pg.screenshot(path=OUT + '/en_full.png', full_page=True)
        # back to Korean
        await pg.click('[data-lang=ko]'); await pg.wait_for_timeout(300)
        out['back_to_ko'] = {'save': await pg.inner_text('#save-btn'), 'note': (await pg.inner_text('#hf-note'))[:40], 'lang': await pg.evaluate('document.documentElement.lang'), 'stored': await pg.evaluate("localStorage.getItem('vf.lang')")}
        # the choice is remembered on the next start
        await pg.click('[data-lang=en]'); pg2 = await ctx.new_page(); await pg2.goto(APP); await pg2.wait_for_timeout(1200)
        out['remembered'] = await pg2.inner_text('#save-btn'); await pg2.close()
        out['errors'] = errs
        await b.close()
    out['korean_left_in_english'] = {k: v for k, v in left.items() if v}
    print(json.dumps(out, ensure_ascii=False, indent=1))

asyncio.run(main())
