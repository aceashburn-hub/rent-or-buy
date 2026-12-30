// Page tests in a real browser, against the test server. Started by all.mjs. Screenshots go to /tmp.
import {chromium} from 'playwright-core';
const U='http://localhost:8799/rent-or-buy/';
const b=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--no-sandbox','--no-proxy-server']});
const ok=(n,c,x='')=>console.log(c?'ok':'FAIL',n,x);
await Promise.all([['d',1280,900],['m',375,800],['s',320,700]].map(async([n,w,h])=>{const pg=await b.newPage({viewport:{width:w,height:h}});const er=[];pg.on('console',m=>['error','warning'].includes(m.type())&&er.push(m.text()));pg.on('pageerror',e=>er.push(e.message));
const key=n==='s'?'':'k';const calls=[];pg.on('request',r=>calls.push(r.url()));
await pg.route('**/config.js',r=>r.fulfill({contentType:'text/javascript',body:`export const TURNSTILE_SITE_KEY='${key}';`}));
await pg.route('https://challenges.cloudflare.com/**',r=>r.fulfill({contentType:'text/javascript',body:"window.turnstile={render(e,o){e.textContent='check';if(window.botAsks){o['before-interactive-callback']();window.tick=()=>o.callback('good');return 'w2'}setTimeout(()=>window.botFails?o['error-callback']():o.callback('good'),50);return 'w1'},remove(){window.cleared=(window.cleared||0)+1}}"}));
await pg.goto(U);await pg.waitForFunction(()=>/wins|even/.test(document.getElementById('headline').textContent)&&document.getElementById('price').value==='800,400');
const H=()=>pg.textContent('#headline');ok(n+' start',(await H())==='Renting wins by $50,000',await H());
ok(n+' sq ft chart shows without a click',await pg.isVisible('#ftchart'));await pg.click('#more summary');await pg.screenshot({path:`/tmp/${n}.png`,fullPage:true});
ok(n+' no sideways scroll',await pg.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),await pg.evaluate(()=>document.documentElement.scrollWidth));
{const c=await pg.$$eval('#ftchart span',e=>e.map(x=>x.textContent)),t=k=>pg.$$eval(`#table tbody tr:nth-child(${k}) td`,e=>e.map(x=>x.textContent));const [B,R]=[await t(8),await t(9)];ok(n+' sq ft bars match the table',c.join()===R.flatMap((r,i)=>[r,B[i]]).join(),c.join(' '))}
if(n==='s'){const P=(z,v)=>pg.waitForFunction(([z,v])=>document.getElementById('zip').value===z&&document.getElementById('price').value===v,[z,v],{timeout:3000}).then(()=>true,()=>false);
await pg.click('#zip');await pg.keyboard.type('10001',{delay:20});ok(n+' tap and type a new zip replaces price and rent',await P('10001','650,100')&&(await pg.inputValue('#rent'))==='5,640');
await pg.click('h1');await pg.fill('#price','700000');await pg.click('#zip');await pg.keyboard.type('30309',{delay:20});ok(n+' new zip replaces a typed price',await P('30309','463,200'));
await pg.fill('#zip','30309-1234');ok(n+' nine-digit zip',await P('30309','463,200'));
await pg.fill('#zip','94120');ok(n+' zip without figures uses the area',await P('94120','1,414,400')&&(await pg.inputValue('#rent'))==='4,565'&&/starting 941/.test(await pg.textContent('#place')));
await pg.fill('#zip','20147');await P('20147','800,400')}
const col=(id,k)=>pg.$$eval(`#${id} tbody tr td:nth-child(${k})`,e=>e.map(x=>x.textContent)),num=t=>+t.replace(/[$,]/g,'');
for(const id of ['cash','monthly'])for(const k of [2,3]){const c=(await col(id,k)).map(num),t=c.pop();ok(n+` ${id} column ${k} adds up`,Math.abs(c.reduce((a,b)=>a+b,0)-t)<=3,t)}
ok(n+' break-even',/^Year \d+$/.test(await pg.textContent('#evenyear')),await pg.textContent('#even'));
await pg.waitForSelector('#ziptable tbody tr');const A=await col('ziptable',2),B2=await col('ziptable',3);ok(n+' zip column equals main result',A[6]==='Renting ahead by $50,000'&&A[5]===await pg.textContent('#evenyear'),A.join(' | ')+' // '+B2.join(' | '));
const T=()=>pg.$eval('#story',e=>e.textContent),story=await T();
await pg.focus('#app-slider');for(let i=0;i<4;i++)await pg.keyboard.press('ArrowRight');ok(n+' slider moves box and result',(await pg.inputValue('#app'))==='4'&&/Buying/.test(await H()),await H()+' '+await T());
await pg.fill('#app','3');ok(n+' box moves slider and result returns',(await pg.inputValue('#app-slider'))==='3'&&(await H())==='Renting wins by $50,000'&&(await T())===story);
await pg.fill('#app','12');ok(n+' box can go past the slider',(await pg.inputValue('#app-slider'))==='10'&&/Buying/.test(await H()));await pg.fill('#app','3');
ok(n+' past growth',/5.6% a year over 10 years, 2% over 20/.test(await pg.textContent('#past')),await pg.textContent('#past'));
await pg.fill('#price','700000');ok(n+' says when price was changed',/You changed/.test(await pg.textContent('#zipnote')));await pg.fill('#price','800400');
await pg.fill('#zip2','10001');await pg.waitForFunction(()=>/10001 is in/.test(document.getElementById('zipnote').textContent));ok(n+' typed second zip',true,await pg.textContent('#zipnote'));
await pg.fill('#zip2','00000');await pg.waitForFunction(()=>/no figures/.test(document.getElementById('place2').textContent));ok(n+' unknown second zip clears table',!(await pg.$('#ziptable tr')));
await pg.click('#nearby button:nth-child(2)');await pg.waitForSelector('#ziptable tbody tr');ok(n+' second suggestion',(await pg.textContent('#ziptable thead')).endsWith('20165'));
{const want=await col('ziptable',3);await pg.fill('#zip','20165');await pg.waitForFunction(()=>/ in 20165/.test(document.getElementById('place').textContent)&&document.querySelector('#ziptable th')?.textContent==='20165');ok(n+' second zip as main zip gives the same',(await col('ziptable',2)).join()===want.join()&&(await H()).replace('Renting wins','Renting ahead').replace('Buying wins','Buying ahead')===want[6],want.join(' | '))}
if(n!=='s'){await pg.click('#settings summary');await pg.selectOption('#term','15');ok(n+' 15-year loan raises the payment',num((await col('monthly',2))[0])>4351,(await col('monthly',2))[0]);await pg.selectOption('#term','30');const sv=async()=>num((await pg.textContent('#monthnote')).match(/\$[\d,]+/)[0]),s22=await sv();await pg.selectOption('#mrg','0.24');ok(n+' tax bracket',Math.abs(await sv()-s22*24/22)<=1.1,s22+' '+await sv());await pg.selectOption('#mrg','0.22');
await pg.$eval('#sc',e=>e.scrollIntoView({block:'center'}));await pg.waitForTimeout(200);ok(n+' result bar shows by the settings',await pg.isVisible('#live'),await pg.textContent('#live'));await pg.screenshot({path:`/tmp/${n}live.png`});
await pg.$eval('#headline',e=>e.scrollIntoView({block:'center'}));await pg.waitForTimeout(200);ok(n+' bar hides at the main answer',await pg.isHidden('#live'));
ok(n+' settings no sideways scroll',await pg.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
await pg.fill('#zip','02139');await pg.waitForFunction(()=>document.getElementById('price').value==='1,215,900');await pg.fill('#hoa','100');
const row=await pg.$$eval('#table tbody tr:nth-child(3) td',t=>t.map(x=>x.textContent));ok(n+' matches the Sheet',row.join()==='-$113,000,-$111,000,-$104,000,-$84,000,$66,000',row.join(' '));
await pg.click('#years button:nth-child(5)');ok(n+' 20 years',(await H())==='Buying wins by $66,000',await H());
await pg.fill('#rent','');ok(n+' empty rent',(await H())==='Check your numbers'&&!(await pg.$('#ziptable tr,#cash tr,#monthly tr'))&&await pg.isHidden('#even')&&await pg.isDisabled('#ask'));await pg.fill('#rent','$5,000');ok(n+' typed with symbols',/wins/.test(await H()),await H());
await pg.evaluate(()=>{window.botFails=true});await pg.click('#ask');await pg.waitForSelector('#answer p');ok(n+' summary when Claude is missing',(await pg.$$('#answer p')).length===3,await pg.textContent('#askstate'));
await pg.fill('#rate','6');ok(n+' answer clears on change',(await pg.$$('#answer p')).length===0);
await pg.fill('#app','0');await pg.fill('#rent','2000');ok(n+' never breaks even',(await pg.textContent('#evenyear'))==='Not in 20 years',await pg.textContent('#eventext'));await pg.fill('#app','3');
await pg.fill('#zip','00000');await pg.waitForFunction(()=>/no figures/.test(document.getElementById('place').textContent)&&document.getElementById('price').value==='450,000');ok(n+' unknown zip',true,await pg.textContent('#place'));
await pg.fill('#zip','30309');await pg.waitForFunction(()=>/Atlanta/.test(document.getElementById('place').textContent));ok(n+' next zip',true,await pg.inputValue('#price'));await pg.screenshot({path:`/tmp/${n}2.png`,fullPage:true});await pg.click('#reset');await pg.waitForTimeout(300);ok(n+' reset',(await pg.inputValue('#hoa'))==='0'&&(await pg.inputValue('#rate'))==='7.21'&&(await pg.inputValue('#app-slider'))==='3')}
ok(n+' no page errors',!er.filter(e=>!/404/.test(e)).length,er.join(' | '));if(n==='s')ok(n+' Claude section is hidden while off, and nothing is sent',await pg.isHidden('#claude')&&!calls.some(u=>/challenges|api/.test(u)));
else{calls.length=0;await pg.goto(U);await pg.waitForFunction(()=>/wins/.test(document.getElementById('headline').textContent));ok(n+' bot check waits for the button',!calls.some(u=>/challenges/.test(u)));
await pg.click('#ask');await pg.waitForSelector('#answer p');ok(n+' answer from the server',/Written by Claude/.test(await pg.textContent('#askstate')),await pg.textContent('#askstate'));ok(n+' bot check is cleared away',(await pg.textContent('#botcheck'))===''&&await pg.evaluate(()=>window.cleared===1));
await pg.evaluate(()=>{window.botAsks=true});await pg.click('#ask');await pg.waitForFunction(()=>/tick the box/.test(document.getElementById('askstate').textContent));await pg.evaluate(()=>{window.tick();window.botAsks=false});await pg.waitForSelector('#answer p');ok(n+' says when the box needs a tick',/Written by Claude/.test(await pg.textContent('#askstate')));
await pg.evaluate(()=>{window.botFails=true});await pg.click('#ask');await pg.waitForFunction(()=>/own summary/.test(document.getElementById('askstate').textContent));ok(n+' failed bot check shows the summary',(await pg.$$('#answer p')).length===3);
await pg.click('footer a');await pg.waitForSelector('.doc h1');ok(n+' about page',/About/.test(await pg.textContent('h1')),pg.url());await pg.click('nav a');await pg.waitForSelector('#headline');ok(n+' back to the calculator',pg.url()===U,pg.url())}
await pg.close()}));
await b.close();process.exit()
