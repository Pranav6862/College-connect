import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const base=process.env.BASE_URL || 'http://localhost:8080';
const stage=process.argv[2] || 'all';
const prefix=`fix-check-${Date.now()}`;
const password='FixCheckPassword!2026';
async function account(email,password,name){
  const response=await fetch(base+'/api/auth/'+(name?'register':'login'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,...(name?{name}:{})})});
  assert.ok(response.ok,await response.clone().text());const auth=await response.json();
  return {email,password,user:auth.user,async call(path,method='GET',body){
    const response=await fetch(base+'/api'+path,{method,headers:{'X-CC-Preview-Session':auth.preview_session,'X-CSRF-Token':auth.csrf,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});return response;
  }};
}
async function login(page,person,role='student'){
  await page.goto(base+'/account');await page.getByLabel('Email',{exact:true}).fill(person.email);await page.getByLabel('Password',{exact:true}).fill(person.password);await page.getByRole('button',{name:'Sign in',exact:true}).click();await page.getByText(`${role} · Connected to PostgreSQL`,{exact:true}).waitFor();
}
const browser=await chromium.launch();
try{
 if(stage==='all'||stage==='moderation'){
  const author=await account(prefix+'-author@example.test',password,'Fix Check Author');
  const viewer=await account('student@college.demo','CollegeDemo!2026');
  const post=await (await author.call('/posts','POST',{title:prefix,description:'Moderation regression evidence',category:'Project showcase',skills:['Python']})).json();
  const reason=prefix+' inappropriate content';
  const report=await (await viewer.call('/reports','POST',{entity_type:'post',entity_id:post.id,reason})).json();
  const page=await browser.newPage();await login(page,{email:'admin@college.demo',password:'CollegeDemo!2026'},'admin');await page.goto(base+'/admin/reports');
  const row=page.locator('.list-row').filter({has:page.getByText(reason,{exact:true})});
  await row.getByRole('button',{name:'Hide content',exact:true}).click();await row.getByText('Content: Hidden.',{exact:false}).waitFor();await row.getByText('Report: Open',{exact:true}).waitFor();
  assert.ok(!(await (await viewer.call('/posts')).json()).some(p=>p.id===post.id));
  await row.getByRole('button',{name:'Resolve report',exact:true}).click();await row.getByText('Report: Resolved',{exact:true}).waitFor();await row.getByText('Content: Hidden.',{exact:false}).waitFor();
  await row.getByRole('button',{name:'Restore content',exact:true}).click();await row.getByText('Content: Visible.',{exact:false}).waitFor();
  assert.ok((await (await viewer.call('/posts')).json()).some(p=>p.id===post.id));
  await row.getByText('Report: Resolved',{exact:true}).waitFor();
  await row.getByText('Moderation history',{exact:true}).click();await row.getByText(/Restored by /).waitFor();
  for(const width of [390,768,1440]) {
    await page.setViewportSize({width,height:1000});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`Moderation overflow at ${width}`);
  }
  await author.call('/posts/'+post.id,'DELETE');await page.close();
  console.log('PASS: real admin UI hide/resolve/restore, distinct viewer visibility, separate report state and moderation history');
 }
 if(stage==='all'||stage==='keys'){
  // Newly registered students have no optional role/availability yet.
  await account(prefix+'-empty@example.test',password,'Empty Profile');
  const page=await browser.newPage();const warnings=[];
  page.on('console',msg=>{if(/unique.*key|same key/i.test(msg.text()))warnings.push(msg.text())});
  await login(page,{email:'student@college.demo',password:'CollegeDemo!2026'});
  await page.goto(base+'/teammates');await page.getByRole('heading',{name:'Find Teammates',exact:true}).waitFor();
  for(const label of ['Preferred role','Availability']){
    const options=await page.getByLabel(label,{exact:true}).locator('option').allTextContents();
    assert.ok(options.every(Boolean));assert.equal(new Set(options).size,options.length);
  }
  assert.deepEqual(warnings,[]);await page.close();
  console.log('PASS: Teammates missing-profile fields generate no blank/duplicate options or React key warnings');
 }
 if(stage==='all'||stage==='performance'){
  const owner=await account(prefix+'-profile@example.test',password,'Before Profile Save');
  const project=await (await owner.call('/projects','POST',{
    title:prefix+' profile project',summary:'Profile consistency regression',category:'Research',skills:['Python'],capacity:3,
    roles:[{name:'Developer',required_skills:['Python'],desired_skills:['Rust'],vacancies:1}],
  })).json();
  const page=await browser.newPage();await login(page,owner);
  await page.goto(base+'/profile');await page.getByRole('button',{name:'Edit profile',exact:true}).click();
  await page.getByLabel('Full name',{exact:true}).fill('Canonical Updated Student');
  await page.getByLabel('Course',{exact:true}).fill('Computer Science');
  await page.getByLabel('Academic year',{exact:true}).fill('Year 2');
  await page.getByLabel('Skills (comma separated)',{exact:true}).fill('Python, python');
  const requests=[];page.on('request',r=>{if(r.url().includes('/api/'))requests.push(r.method()+' '+new URL(r.url()).pathname)});
  const start=performance.now();await page.getByRole('button',{name:'Save profile',exact:true}).click();await page.getByRole('button',{name:'Edit profile',exact:true}).waitFor();
  const duration=Math.round(performance.now()-start);
  assert.deepEqual(requests,['PUT /api/profile']);
  await page.getByRole('button',{name:'Edit profile',exact:true}).click();
  assert.equal(await page.getByLabel('Full name',{exact:true}).inputValue(),'Canonical Updated Student');
  assert.equal((await page.getByLabel('Skills (comma separated)',{exact:true}).inputValue()).split(',').length,1);
  // Client-side navigation (not a page reload) checks related cached displays.
  await page.locator('a[href="/teams"]').first().click();await page.getByText('Canonical Updated Student',{exact:false}).first().waitFor();
  await page.locator('a[href="/projects"]').first().click();
  await page.locator(`a[href="/projects/${project.id}"]`).first().click();await page.getByText('Canonical Updated Student',{exact:true}).first().waitFor();
  // API-owned rows and the rendered rows must agree, including desired skills.
  const response=page.waitForResponse(r=>r.url().includes('/my-skill-gaps?'));
  await page.getByRole('link',{name:'Your Skill Gaps',exact:true}).click();
  const canonical=await (await response).json();await page.getByRole('heading',{name:'Your Skill Gaps',exact:true}).waitFor();
  for(const gap of canonical.skills){const row=page.locator('.list-row').filter({has:page.getByText(gap.skill,{exact:true})});await row.getByText(gap.status,{exact:true}).waitFor();await row.getByText(gap.required?'Required':'Desirable',{exact:false}).waitFor();}
  assert.equal(canonical.skills.length,2);
  await page.reload();await page.getByRole('heading',{name:'Your Skill Gaps',exact:true}).waitFor();
  assert.equal((await (await owner.call('/profile')).json()).name,'Canonical Updated Student');
  await page.close();
  console.log(`PASS: profile save uses exactly 1 API request (${duration} ms), canonical deduplication, cached owner/team names, DB persistence and required/desirable UI/API gap consistency`);
 }
}finally{await browser.close()}
