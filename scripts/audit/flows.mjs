import {chromium} from "playwright";
import {stand,isolate,ensureFonts} from "./stand.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
const out=".studio-out/flows";
fs.mkdirSync(out,{recursive:true});
await stand(async origin=>{
 const browser=await chromium.launch();
 try{
  await Promise.all([375,768,1440].map(async width=>{for(const mode of ["brand","fallback"]){
   const page=await browser.newPage({viewport:{width,height:900},serviceWorkers:"block"});
   const posts=await isolate(page,origin,mode==="fallback",false);
   const captured=[];
   page.on('request',req=>{
    if(new URL(req.url()).pathname==='/api/submit')captured.push(req.postDataBuffer()?.toString('utf8')??'');
   });
   await page.addInitScript(()=>{
     window.testGoals=[];
     window.ym=(_id,action,goal)=>{if(action==="reachGoal")window.testGoals.push(goal)};
   });
   page.setDefaultTimeout(20000);
   const visit=async path=>{
    await page.goto(origin+path,{waitUntil:"load"});
    await page.evaluate(ensureFonts,mode);
    await page.waitForTimeout(1600);
   };
   const leadCount=()=>posts.filter(p=>p==="/api/submit").length;
   const submit=async (scope,kind='form')=>{
    const button=scope.locator("button[type=submit]").first(),count=leadCount();
    await button.click();
    await page.waitForTimeout(300);
    assert.equal(leadCount(),count);
    await scope.locator('input[type=tel]').last().fill("+79000000000");
    await button.click();
    await button.waitFor({state:"hidden"});
    assert.equal(leadCount(),count+1);
    const goals=await page.evaluate(()=>window.testGoals);
    for(const goal of [kind+'_submit',kind+'_success']){
     assert.equal(goals.filter(g=>g===goal).length,1,goals.join(','));
    }
    console.log(width,mode,"intercepted POST /api/submit",goals);
   };
   const scenarios={
    async retry(){
      await visit("/ustanovka-signalizacii/starline");
      const form=page.locator("#alarm-form form").first();
      const phone=form.locator("input[type=tel]").last();
      const send=form.locator("button[type=submit]").first();
      await phone.fill("+79000000000");
      const before=leadCount();
      const reject=r=>r.fulfill({status:503,json:{success:false,error:"Ошибка отправки"}});
      await page.route("**/api/submit",reject,{times:1});
      try{
       await send.click();
       await form.locator('[role=alert]').filter({hasText:/ошиб|не отправ/i}).first().waitFor();
      }finally{await page.unroute("**/api/submit",reject)}
      assert.equal(leadCount(),before);
      assert.equal(await page.evaluate(()=>window.testGoals.includes("form_success")),false);
      assert.ok((await phone.inputValue()).includes("900"));
      if(!process.argv.includes("--no-shots"))await page.screenshot({path:out+"/"+width+"-"+mode+"-503.jpg"});
      await send.click();
      await send.waitFor({state:"hidden"});
      assert.equal(leadCount(),before+1);
      assert.equal(await page.evaluate(()=>window.testGoals.filter(g=>g==="form_success").length),1);
    },
    async callback(){
      await visit("/ustanovka-signalizacii/starline?utm_source=yandex&utm_medium=cpc");
      const pkg=page.locator('.ds-package').first();
      const name=await pkg.locator('.text-h4').innerText();
      await pkg.getByText('В расчёт').click();
      await page.locator('#alarm-form').getByText('Снять выбор').waitFor();
      const booking=page.locator("#alarm-form form").first();
      await booking.getByText(/Выбрать класс вручную/).click();
      const car=booking.locator('.ds-chip').nth(2);
      const label=await car.innerText();
      await car.click();
      await submit(page.locator("#alarm-form form").first());
      const payload=JSON.parse(captured.at(-1));
      assert.ok(payload.services.includes(name));
      assert.equal(payload.carClass,label);
      assert.equal(payload.source,'alarm:starline');
      assert.match(JSON.stringify(payload.utm),/yandex/);
      await page.locator("[data-lead-success=form]").first().waitFor();
    },
    async panel(){
      await visit("/ustanovka-signalizacii/pandora");
      await page.locator("#prices").evaluate(el=>el.scrollIntoView({block:"start",behavior:"instant"}));
      await page.waitForTimeout(900);
      const bar=page.locator("[data-sticky-cta]");
      // Skip rows where the panel would obscure a control or duplicate an inline CTA.
      for(let i=0;i<35;i++){
        const selector=width<1024 ? "div:not([inert]) > a[aria-label=WhatsApp]:visible" : ":scope > div:not([inert]) [aria-label='Другие мессенджеры']:visible";
        if(await bar.locator(selector).first().isVisible())break;
        await page.evaluate(()=>window.scrollBy({top:100,behavior:"instant"}));
        await page.waitForTimeout(170);
      }
      if(width<1024){
        for(const selector of ['a[aria-label=WhatsApp]','a[aria-label=Telegram]','a[href^="tel:"]']){
          const button=bar.locator("div:not([inert]) > "+selector+":visible").first();
          await button.waitFor();
          const rect=await button.boundingBox();
          assert.ok(rect.width>=44&&rect.height>=44);
          const href=await button.getAttribute("href");
          assert.match(href,selector.includes("WhatsApp")?/^https:\/\/(wa\.me|api\.whatsapp\.com)\//:selector.includes("Telegram")?/^https:\/\/t\.me\//:/^tel:\+7\d{10}$/);
          await button.click({trial:true});
        }
        await bar.locator('a[href="#alarm-form"]').click();
        await page.waitForURL("**/#alarm-form".replace("/#","#"));
      }else{
        await bar.getByLabel("Другие мессенджеры").click();
        await bar.getByLabel("Max").waitFor();
      }
    },
    async prices(){
      if(width<1024){
       for(const callback of [false,true]){
       await visit("/ppf?utm_source=yandex&utm_medium=cpc");
       const root=page.locator('[data-price-root]');
       const label=await root.locator('.ds-chip').nth(3).innerText();
       const name=await root.locator('tbody .text-h4').first().innerText();
       await root.locator('.ds-chip').nth(3).click();
       assert.equal(await root.getAttribute('data-active-class'),'3');
       await root.locator('td[data-cls="3"]').first().waitFor();
       await root.getByText("Показать все элементы").click();
       assert.equal(await root.getAttribute('data-elements'),'all');
       await root.locator('button').filter({hasText:'В расчёт'}).first().click();
       await page.locator('#quiz form:visible input[type=tel]').waitFor();
       if(callback)await page.locator('[data-callback] summary').click();
       await submit(page.locator(callback?'[data-callback] form':'#quiz form:visible'),callback?'form':'quiz');
       const payload=JSON.parse(captured.at(-1));
       assert.equal(payload.carClass,label);
       assert.ok(payload.services.includes(name),JSON.stringify(payload.services));
       assert.match(JSON.stringify(payload.utm),/yandex/);
       console.log(payload.source,label,name,'yandex');
       }
      }
    },
    async menu(){
      await visit("/");
      if(width<1024){
        await page.getByLabel("Открыть меню").click();
        await page.locator('nav[aria-label="Услуги"]').waitFor();
      }else{
        await page.getByRole("button",{name:"Услуги",exact:true}).first().click();
        await page.locator("header a[href='/ppf']:visible").first().waitFor();
      }
      await page.keyboard.press("Escape");
    },
    async photo(){
      await visit("/tonirovka");
      await page.getByText("Расчёт по фото",{exact:true}).first().click();
      const sheet=page.locator('[role=dialog]:visible').first();
      await sheet.waitFor();
      assert.match(await sheet.locator("select option:checked").innerText(),/Тонировка/);
      await sheet.locator("input[type=file]").first().setInputFiles({name:"qa.jpg",mimeType:"image/jpeg",buffer:await page.screenshot({type:"jpeg"})});
      await submit(sheet,'callback');
      assert.match(captured.at(-1),/name="photos"/);
      assert.match(captured.at(-1),/Тонировка/);
    },
    async quiz(){
      await visit("/");
      await page.locator("#quiz").scrollIntoViewIfNeeded();
      const q=page.locator("#quiz");
      await q.getByRole("group",{name:"Класс автомобиля"}).getByRole("button").first().click();
      await q.getByText("Далее — выбрать услугу").click();
      await q.locator("button[aria-pressed]").first().click();
      await q.getByText("Далее",{exact:true}).click();
      await q.getByText("Пока считаю").click();
      await q.getByText("Звонок",{exact:true}).first().click();
      await submit(q.locator("form"),'quiz');
    },
    async gallery(){
      await visit("/portfolio/rolls-royce-cullinan-ppf");
      await page.locator('button[aria-label*="открыть крупно"]').first().click();
      await page.getByLabel("Следующее фото").click();
      await page.getByLabel("Предыдущее фото").click();
      await page.getByLabel("Закрыть галерею").click();
      await page.getByLabel("Закрыть галерею").waitFor({state:"hidden"});
    }
   };
   for(const [name,test] of Object.entries(scenarios)){
    if(process.argv.includes("--alarm-desktop")&&(width!==1440||!["retry","callback"].includes(name)))continue;
    const id=[width,mode,name].join("-");
    try{await test();console.log(id,"ok",leadCount())}
    catch(e){process.exitCode=1;console.log(id,e.message.slice(0,350),await page.locator("#quiz button:visible").allTextContents(),
      await page.evaluate(()=>[window.testGoals,document.querySelector("#alarm-form [role=alert]")?.textContent,
        document.querySelector("#alarm-form input[type=tel]")?.value.length,document.querySelector("#alarm-form button[type=submit]")?.getBoundingClientRect().toJSON()]))}
    if(!process.argv.includes("--no-shots"))await page.screenshot({path:out+"/"+id+".jpg"});
   }
   await page.close();
  }}));
 }finally{await browser.close()}
},39746);
