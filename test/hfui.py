"""The Claude-artifact way in: the page talks to Higgsfield through the viewer's Claude connector
(window.claude.use('mcp')). A stand-in connector answers like Higgsfield does; the sandbox call
that fetches the result image returns the picture itself, as the real one does.
python3 test/hfui.py     (run from the project folder after node build.js)"""
import asyncio, base64, json, os, pathlib
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = (ROOT / 'dist/VectorForge.html').as_uri()
IMG = base64.b64encode((ROOT / 'samples/03-shapes/shapes-source.png').read_bytes()).decode()
MOCK = """
window.__calls = [];
window.__saved = [];
window.showSaveFilePicker = undefined;
const T = (t) => ({ content: [{ type: 'text', text: t }] });
const JOB = '11111111-2222-4333-8444-555555555555';
let polls = 0;
const mcp = { callTool: async (server, tool, input) => {
  window.__calls.push(tool);
  if (tool === 'balance') return T('Credits: 1385.75 | Plan: ultra');
  if (tool === 'estimate_image_cost') return T('Cost preflight for ' + input.params.model + ': 0.25 credits (0.25 exact). No job submitted.');
  if (tool === 'generate_image') { if (input.params.get_cost) throw { code: 'tool_error', message: 'get_cost is not accepted here' };
    return T('Submitted 1 job.\\njobs[1]{index,job_id,status}:\\n  0,' + JOB + ',queued'); }
  if (tool === 'jobs_wait') { polls++; return T('jobs[1]{index,job_id,status,type,model,result_url}:\\n  0,' + JOB + ',' + (polls < 2 ? 'in_progress,image,gpt_image_2_6,' : 'completed,image,gpt_image_2_6,"https://cdn.example.com/out.png"')); }
  if (tool === 'sandbox_exec') return { content: [{ type: 'text', text: 'size 640 480' }, { type: 'image', mimeType: 'image/png', data: '__IMG__' }] };
  throw { code: 'tool_error', message: 'unexpected tool ' + tool };
} };
const downloads = { save: async (o) => { window.__saved.push(o.filename); return true; } };
window.claude = { use: async (name) => name === 'mcp' ? mcp : name === 'downloads' ? downloads : null };
""".replace('__IMG__', IMG)

async def main():
    out = {}
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('VF_CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 390, 'height': 844}, color_scheme='dark', locale='ko-KR')
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.add_init_script(MOCK)
        await pg.goto(PAGE); await pg.wait_for_timeout(1500)
        out['tab_shown'] = await pg.is_visible('#src-tab-hf')
        await pg.click('#src-tab-hf'); await pg.click('#hf-login'); await pg.wait_for_timeout(500)
        out['state'] = await pg.inner_text('#hf-state')
        await pg.fill('#hf-prompt', '등대와 갈매기')
        await pg.click('#hf-cost'); await pg.wait_for_timeout(400); out['cost'] = await pg.inner_text('#hf-msg')
        await pg.click('#hf-go')
        for _ in range(40):
            await pg.wait_for_timeout(250)
            m = await pg.inner_text('#hf-msg')
            if '완료' in m or '못' in m or '거절' in m: break
        out['generate'] = await pg.inner_text('#hf-msg')
        await pg.wait_for_timeout(1500)
        out['stats'] = (await pg.inner_text('.stats')).replace('\n', ' ')
        await pg.click('#save-btn'); await pg.click('#save-menu [data-fmt=ai]'); await pg.wait_for_timeout(400)
        out['saved'] = await pg.evaluate('window.__saved'); out['toast'] = await pg.inner_text('#toast')
        out['tools_called'] = await pg.evaluate('window.__calls')
        out['overflow_px'] = await pg.evaluate('document.documentElement.scrollWidth - innerWidth')
        out['errors'] = errs
        await b.close()
    print(json.dumps(out, ensure_ascii=False, indent=1))

asyncio.run(main())
