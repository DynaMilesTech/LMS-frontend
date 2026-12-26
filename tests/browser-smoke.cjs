const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
// Run only against a fresh isolated local test installation, never production.
const api='http://localhost:8000', frontend='http://localhost:5173';
const otp=secret=>{
 const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
 let bits=0,value=0; const bytes=[];
 for(const char of secret.replace(/=+$/,"")){value=(value<<5)|alphabet.indexOf(char);bits+=5;if(bits>=8){bytes.push((value>>>(bits-8))&255);bits-=8;}}
 const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
 const digest=crypto.createHmac("sha1",Buffer.from(bytes)).update(counter).digest();
 const offset=digest[digest.length-1]&15;
 return String((digest.readUInt32BE(offset)&0x7fffffff)%1000000).padStart(6,"0");
};
(async()=>{
 const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox']});
 try {
 const errors=[];
 async function make(viewport){const ctx=await browser.newContext({viewport}); await ctx.route('**/config.js',route=>route.fulfill({contentType:'application/javascript',body:'window.ATLAS_API_BASE='+JSON.stringify(api)}));const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(frontend);return p;}
 const button=(p,name)=>p.getByRole('button',{name,exact:true});
 const field=(p,n)=>p.locator('[name="'+n+'"]');
 const login=async(p,email,password,code)=>{await field(p,'email').fill(email);await field(p,'password').fill(password);if(code)await field(p,'otp').fill(code);await button(p,'Sign in').click();};
 const action=async(p,b)=>p.evaluate(async({api,b})=>{let r=await fetch(api+'/action',{method:'POST',credentials:'include',headers:{'X-Atlas':'1','Content-Type':'application/json'},body:JSON.stringify(b)});if(!r.ok)throw Error(await r.text());return r.json();},{api,b});
 const owner=await make({width:1440,height:900});
 await login(owner,'owner@atlas.test','OwnerTesting!23');await button(owner,'Set up authenticator').click();
 await owner.getByAltText('Authenticator setup QR code').waitFor();
 let secret=await owner.locator('pre.secret').innerText(); await field(owner,'code').fill(otp(secret));await button(owner,'Verify and continue').click();
 await button(owner,'Administrators').waitFor();await button(owner,'Administrators').click();await button(owner,'Add administrator').click();
 await field(owner,'name').fill('Trainer');await field(owner,'email').fill('trainer@atlas.test');await field(owner,'password').fill('TrainerTesting!23');await owner.getByText('Students',{exact:true}).last().click();await owner.locator('dialog button.primary').click();
 await owner.getByText('Trainer',{exact:true}).waitFor();
 let state=await action(owner,{action:'course',title:'Introduction to Python',description:'Start learning Python with guided practice.',published:true,pass:70,limit:3,renew:0,sequence:true,modules:[{id:'m1',title:'Python foundations',lessons:[{id:'l1',title:'Welcome to Python',type:'Reading',text:'Start here.'},{id:'l2',title:'Final evaluation',type:'Quiz',questions:[{title:'Choose the correct value',options:['2','4'],answer:0}]}]}]});
 await owner.reload();await button(owner,'Courses').click();await button(owner,'Enroll students').click();await button(owner,'Create new student').click();await field(owner,'name').fill('Learner');await field(owner,'email').fill('learner@atlas.test');await field(owner,'password').fill('LearnerTemp!23');await button(owner,'Create and enroll').click();await owner.getByText('Student enrolled. SMTP is not configured.',{exact:true}).waitFor();
 const student=await make({width:390,height:844});
 await login(student,'learner@atlas.test','LearnerTemp!23');
 await field(student,'old').fill('LearnerTemp!23');await field(student,'password').fill('LearnerNewPassword!23');await field(student,'confirm').fill('LearnerNewPassword!23');await button(student,'Set new password').click();
 await button(student,'Start course').waitFor(); assert.equal(await student.getByRole('button',{name:'Learning paths',exact:true}).count(),0);
 await button(student,'Start course').click();await button(student,'Mark complete').click();await button(student,'Next lesson').click();
 await student.getByLabel('2',{exact:true}).check();await button(student,'Submit quiz').click();await button(student,'My certificates').click();
 await student.getByText('Completion in review',{exact:true}).waitFor();
 assert.equal(await student.getByRole('link',{name:'Download certificate'}).count(),0);
 await owner.locator('.notification-snack').filter({hasText:'Learner has completed Introduction to Python.'}).waitFor({timeout:12000});
 await button(owner,'Certificates').click();
 // Certificate status is refreshed by polling without a reload.
 await button(owner,'Approve').click();await owner.getByText('Approved',{exact:true}).waitFor();
 await student.getByRole('link',{name:'Download certificate'}).waitFor({timeout:15000});
 assert.ok(await student.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.deepEqual(errors,[]);
 console.log('PASS: QR setup, super-admin delegation, course enrollment, mandatory password update, mobile learner workflow, auto review, live snackbar, approval and download.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
