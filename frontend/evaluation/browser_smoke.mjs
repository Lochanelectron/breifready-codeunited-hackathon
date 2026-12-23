import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({headless:true})
const page=await browser.newPage()
const origin='http://127.0.0.1:4173'
const api='https://briefready-api-eta.vercel.app'
const supabase='https://uzyagtiblwigcgkjcsdp.supabase.co'
const token='synthetic-browser-test-token'
const user={id:'00000000-0000-4000-8000-000000000001',email:'synthetic@example.invalid',email_confirmed_at:'2026-01-01T00:00:00Z',is_anonymous:false}
const source='Build a bakery website.'
const result={original_request:source,brief:'Build a bakery website. Deadline: To be confirmed.',requirements:[{description:'Bakery website',status:'confirmed',quote:'bakery website',source:'request'},{description:'Deadline',status:'missing',quote:'',source:'none'}],checklist:['Build website'],questions:[{question:'What is the deadline?',priority:'high',field_type:'text',choices:[]}],word_count:9,exceeds_word_limit:false,mascot_message:null}
let calls=0,rows=[],errors=[]
page.on('pageerror',e=>{if(e.message!=='Sign-in required')errors.push(e.message)})
page.on('dialog',d=>d.accept())
await page.route('**/*',async route=>{
 const req=route.request(),url=req.url(),method=req.method()
 if(url.startsWith(origin+'/'))return route.continue()
 const headers={'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PUT,DELETE,OPTIONS'}
 const reply=(data,status=200)=>route.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(data)})
 if(method==='OPTIONS')return reply({})
 if(url.startsWith(supabase+'/auth/v1/token?grant_type=password'))return reply({access_token:token,refresh_token:'fake-refresh',expires_in:3600})
 if(url.startsWith(supabase+'/auth/v1/user')){assert.equal(req.headers().authorization,'Bearer '+token);return reply(user)}
 if(url.startsWith(supabase+'/auth/v1/logout'))return reply({})
 if(url.startsWith(api+'/api/v1/guest/analyze')){assert.equal(req.headers().authorization,undefined);assert.equal(req.postDataJSON().request,source);return reply(result)}
 if(url.startsWith(api+'/api/v1/briefs/analyze')){assert.equal(req.headers().authorization,'Bearer '+token);assert.equal(req.postDataJSON().request,source);calls++;return reply(result)}
 if(url.startsWith(supabase+'/rest/v1/briefs')){
   assert.equal(req.headers().authorization,'Bearer '+token)
   if(method==='POST'){rows=[{...req.postDataJSON(),id:'fake-id',created_at:'2026-01-01'}];return reply(rows,201)}
   if(method==='DELETE'){rows=[];return reply([])}
   return reply(rows)
 }
 return route.abort()
})
try{
 await page.goto(origin+'/workspace.html')
 await page.waitForURL('**/auth.html')
 console.log('Signed-out workspace gate passed')
 await page.locator('#email').fill(user.email)
 await page.locator('#password').fill('synthetic-password')
 await page.locator('#submit').click()
 await page.waitForURL('**/workspace.html')
 await page.locator('#account-label').waitFor({state:'visible'})
 assert.match(await page.locator('#account-label').innerText(),/synthetic@example.invalid/)
 console.log('Mock email sign-in and workspace passed')
 await page.locator('#request-input').fill(source)
 await page.locator('#btn-generate').click()
 await page.locator('#deliverables').getByText('Build website').waitFor()
 assert.equal(calls,1)
 assert.match(await page.locator('#requirements-list').innerText(),/bakery website/)
 const dialog=page.getByRole('dialog',{name:'Missing information'})
 if(await dialog.isVisible())await dialog.getByRole('button',{name:'Close',exact:true}).click()
 console.log('Authenticated request, brief, evidence and checklist passed')
 await page.locator('#friendly-mode-toggle').click()
 assert.match(await page.locator('#friendly-comment').innerText(),/1 confirmed/)
 await page.locator('#friendly-mode-toggle').click()
 assert.match(await page.locator('#review-summary').innerText(),/1 confirmed/)
 console.log('Contextual mascot and review sidebar passed')
 await page.setViewportSize({width:1366,height:768})
 assert.equal(await page.locator('#request-panel').evaluate(el=>getComputedStyle(el).position),'sticky')
 await page.locator('#clarification-panel').scrollIntoViewIfNeeded()
 const inputBox=await page.locator('#request-input').boundingBox()
 assert.ok(inputBox && inputBox.y>=0 && inputBox.y<768,'Original request stays in view')
 await page.setViewportSize({width:390,height:844})
 assert.notEqual(await page.locator('#request-panel').evaluate(el=>getComputedStyle(el).position),'sticky')
 await page.setViewportSize({width:1366,height:768})
 await page.setViewportSize({width:1920,height:1080})
 const grid=await page.locator('#workspace-grid').boundingBox()
 assert.ok(grid && grid.width>=1880,'Workspace should use the full desktop width')
 const wide=await page.locator('#editable-brief').boundingBox()
 const panel=await page.locator('#brief-panel').boundingBox()
 assert.ok(wide && panel && wide.width/panel.width>0.85,'Brief editor should use the result panel width')
 await page.setViewportSize({width:390,height:844})
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'Mobile layout must not overflow horizontally')
 await page.setViewportSize({width:1366,height:768})
 console.log('Responsive non-stretched request panel passed')
 await page.locator('#btn-save').click()
 await page.waitForFunction(()=>!document.querySelector('#btn-generate').disabled)
 await page.locator('#btn-history').click()
 await page.locator('#history-items').getByText(source).waitFor()
 await page.locator('#history-items').getByRole('button',{name:'Delete'}).click()
 await page.locator('#history-items').getByText('No saved briefs yet.').waitFor()
 await page.locator('#btn-close-history').click()
 console.log('Mock private history save/list/delete passed')
 await page.locator('#btn-signout').click()
 await page.waitForURL('**/auth.html')
 assert.equal(await page.evaluate(()=>sessionStorage.getItem('briefready.session.v1')),null)
 assert.deepEqual(errors,[])
 console.log('Logout and session cleanup passed')
 await page.goto(origin+'/verified.html#access_token='+token+'&refresh_token=fake-refresh&type=signup')
 await page.getByRole('heading',{name:'Email verified successfully'}).waitFor()
 assert.equal(await page.evaluate(()=>location.hash),'')
 assert.equal(await page.evaluate(()=>sessionStorage.getItem('briefready.session.v1')),null)
 console.log('Verified email confirmation screen passed')
 await page.goto(origin+'/workspace.html?guest=1')
 await page.getByText('Guest trial · 5 AI requests/day per network · Text only').waitFor()
 assert.equal(await page.locator('#btn-save').isDisabled(),true)
 assert.equal(await page.locator('#btn-history').isDisabled(),true)
 assert.equal(await page.locator('#btn-attach').isDisabled(),true)
 await page.locator('#request-input').fill(source)
 await page.locator('#btn-generate').click()
 await page.locator('#deliverables').getByText('Build website').waitFor()
 assert.equal(await page.evaluate(()=>sessionStorage.getItem('briefready.session.v1')),null)
 console.log('Guest text trial and account feature isolation passed')
}finally{await browser.close()}
