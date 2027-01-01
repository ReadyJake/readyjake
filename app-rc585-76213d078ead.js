function formatIdentity(name,rank,radio){return [rank&&!name.toLowerCase().startsWith(rank.toLowerCase()+' ')&&name.toLowerCase()!==rank.toLowerCase()?rank+' '+name:name,radio].filter(Boolean).join(' · ')}
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2';
const $=id=>document.getElementById(id), notice=s=>{$('notice').textContent=s||''}, cfg=window.READYJAKE_CONFIG;
// Reject mixed HTML/JS releases before initializing any dashboard or authentication handlers.
const READYJAKE_UI_RELEASE='585';
if(document.querySelector('meta[name="readyjake-ui-release"]')?.content !== READYJAKE_UI_RELEASE){
 const message=document.getElementById('notice')||document.body.prepend(document.createElement('p'))||document.body.firstElementChild;
 message.textContent='ReadyJake release mismatch: HTML '+(document.querySelector('meta[name="readyjake-ui-release"]')?.content||'missing')+' / JavaScript '+READYJAKE_UI_RELEASE+'. Reload the current release.';
 const retry=document.createElement('button');retry.type='button';retry.textContent='Reload current ReadyJake';
 retry.onclick=()=>{const url=new URL(location.href);url.searchParams.set('rj_reload',Date.now().toString());location.replace(url.href);};
 message.append(document.createElement('br'),retry);
 throw new Error('ReadyJake HTML/JavaScript release mismatch');
}
const rj505Labels={chains:'TIRE CHAINS INSTALLED',water:'REDUCED WATER CAPACITY',equipment:'EQUIPMENT TEMPORARILY REMOVED',restricted:'RESTRICTED OPERATIONS',out_of_service:'OUT OF SERVICE'};
const labels={attendance:'Attendance records',personnel:'Personnel',training_calendar:'Department calendar',training_records:'Training records',district_calendar:'District calendar',inventory:'Equipment inventory',expiration_tracking:'Expiration tracking',apparatus:'Apparatus',inspections:'Inspections',preplans:'Preplans',documents:'Documents & SOGs',communications:'Communications',maintenance:'Maintenance',reports:'Reporting',calls:'View incidents & attendance',treasurer:'Treasurer reports',minutes:'Meeting minutes'};
let founder=false, page="home", officerPermissions=[];
const permissionLabels={training:'Training management',events:'Other calendar events',attendance:'Meeting, work & call attendance',qualifications:'Qualification review',equipment:'Equipment inventory & issued PPE',treasurer:'Treasurer reports',secretary:'Meeting minutes',station:'Station operations',network:'Officer network',electronics:'Communications & Electronics'};
function can(d,k){return members.some(m=>m.department_id===d&&m.status==='active'&&(m.role==='admin'||officerPermissions.some(p=>p.department_id===d&&p.permission===k)))}
async function officerRoster(d,k){return (await query(db.rpc('rj_officer_roster',{d,k}))).map(x=>({...x,profiles:{display_name:x.display_name}}));}

let recoveryPending=false;let db,user,depts=[],members=[],current=null,profile=null;
// RC571 — scoped UI navigation only; all writes continue through existing RPCs.
let rj571AppState=null,rj571Return=null,rj571CheckState=null,rj571MaintenanceState=null,rj571FocusAsset=null,rj571FocusTraining=null,rj571MemberTarget=null;
const rj571Scope=d=>String(user?.id)+'|'+String(d);
const rj571Matches=(state,d)=>state?.scope===rj571Scope(d);
async function rj571Modules(d){const rows=await query(db.from('modules').select('module,enabled').eq('department_id',d));return new Set(rows.filter(x=>x.enabled).map(x=>x.module));}
function rj571AppOpen(d,unit=null,target='apparatus',filter='all'){
 if(current!==d||!user||rj520Leaving)return;
 rj571AppState={scope:rj571Scope(d),unit,page:target,filter,search:''};page=target;view();window.scrollTo(0,0);return loadApparatus();
}
function rj571OpenInventory(d,mode='checks',unit=null,origin=null,asset=null,cabinet=undefined){
 if(current!==d||!user||rj520Leaving)return;
 inventoryDepartment=rj571Scope(d);inventorySection='all';rj567Mode=mode;rj567Unit=unit;
 rj571CheckState=null;rj571FocusAsset=asset&&mode!=='checks'?{scope:rj571Scope(d),id:asset}:null;
 if(mode==='checks'&&(asset||cabinet!==undefined))rj571CheckState={scope:rj571Scope(d),unit,filter:'all',search:'',openId:asset,cabinet};
 rj571Return=origin?{scope:rj571Scope(d),origin,from:'inventory'}:null;page='inventory';view();window.scrollTo(0,0);return loadInventory();
}
function rj571OpenMaintenance(d,unit=null,origin=null,order=null,asset=null,section='orders'){
 if(current!==d||!user||rj520Leaving)return;
 rj571MaintenanceState={scope:rj571Scope(d),unit,order,asset,section};
 rj571Return=origin?{scope:rj571Scope(d),origin,from:'maintenance'}:null;
 page='maintenance';view();window.scrollTo(0,0);return loadMaintenance();
}
function rj571BackLink(d,parent,from){
 const back=rj571Return;if(!rj571Matches(back,d)||back.from!==from)return;
 const label=back.origin.type==='command'?'‹ Readiness & action center':'‹ '+(back.origin.label||'Apparatus workspace');
 button(label,parent,async()=>{if(current!==d||!rj571Matches(back,d))return;rj571Return=null;
  if(back.origin.type==='command')return rj513Open(d);
  if(back.origin.type==='team'){await rj571AppOpen(d,back.origin.unit,back.origin.page||'apparatus');if(current===d)rj585Open(d,back.origin.apparatus,back.origin.section);return;}
  return rj571AppOpen(d,back.origin.unit,back.origin.page||'apparatus');
 }).className='rj-section-back';
}
function rj571CurrentCheck(x){return !!x.latest&&(x.latest.apparatus_id||null)===(x.apparatus_id||null);}
function rj571CheckedToday(x,today=dayKey(new Date())){return rj571CurrentCheck(x)&&dayKey(new Date(x.latest.checked_at))===today;}
function rj571Issue(x){return rj571CurrentCheck(x)&&(!x.latest.present||['Needs repair','Out of service'].includes(x.latest.condition)||x.latest.review_needed===true)||['Needs repair','Out of service'].includes(x.condition);}
function rj571NextUnchecked(rows,id){const index=rows.findIndex(x=>x.id===id),ordered=index<0?rows:[...rows.slice(index+1),...rows.slice(0,index+1)];return ordered.find(x=>!rj571CheckedToday(x))||null;}
function rj571RepairForm(d,x,host,condition,note,valid){
 host.querySelector('.rj571-repair-form')?.remove();
 const f=el('section','',host);f.className='rj571-repair-form';el('h3','Report deficiency / request repair',f);
 el('p','Equipment: '+x.item+(x.asset_number?' · '+x.asset_number:''),f);
 const title=personnelField(f,'Issue title',x.item+' — '+condition);
 const notes=maintenanceNotes(f,'Describe the issue',note||'');
 const priority=maintenanceSelect(f,'Priority',['Normal','High','Urgent'].map(v=>[v,v]),'Normal');
 el('small','A repair request does not change an apparatus service status. Report critical defects immediately using department procedures.',f);
 const feedback=el('p','',f);feedback.setAttribute('role','status');
 // Existing work orders may already describe this defect; never auto-create one.
 const existing=el('div','',f);existing.hidden=true;
 void (async()=>{try{
  const orders=await query(db.from('rj_maintenance_orders').select('id,title,status').eq('department_id',d).eq('asset_id',x.id));
  if(!valid()||!f.isConnected)return;
  const open=orders.filter(o=>!['Resolved','Cancelled'].includes(o.status));
  if(open.length){existing.hidden=false;el('strong','Existing open work orders for this equipment:',existing);for(const o of open)el('p',o.title+' · '+o.status,existing);}
 }catch{if(valid()&&f.isConnected){existing.hidden=false;el('small','Existing orders could not be checked; confirm that this is not a duplicate before submitting.',existing);}}})();
 const save=button('Submit maintenance request',f,async()=>{if(!valid()||!f.isConnected||save.disabled)return;if(!title.value.trim()||!notes.value.trim()){feedback.textContent='Enter a title and description.';return;}
  if(!confirm('Submit a new maintenance request for '+x.item+'?'))return;save.disabled=true;feedback.textContent='Submitting…';
  try{await query(db.rpc('rj_report_maintenance',{d,a:null,e:x.id,t:title.value.trim(),n:notes.value.trim(),p:priority.value}));if(valid()&&f.isConnected){feedback.textContent='Maintenance request recorded.';notice('Maintenance request recorded.');save.textContent='Request submitted';close.textContent='Close';}}
  catch(e){if(f.isConnected){feedback.textContent=e.message||String(e);save.disabled=false;}}
 });const close=button('Close',f,()=>f.remove());f.scrollIntoView?.({block:'start'});
}
function rj571DashboardQuick(root,d,enabled,valid){
 const section=el('div','',root);section.className='tile-group';section.dataset.rj572Group='checks';
 el('h3','Equipment checks & deficiencies',section);
 const actions=el('div','',section);actions.className='tile-grid';
 const add=(label,action,group)=>{const b=button(label,actions,()=>{if(valid()&&page==='home')return action();});b.dataset.group=group;b.className='group-'+group;};
 if(enabled('inventory'))add('Inventory check',()=>rj571OpenInventory(d),'equipment');
 if(enabled('inspections'))add('Apparatus inspection',()=>rj571AppOpen(d,null,'inspections'),'operations');
 else if(enabled('apparatus'))add('Apparatus workspace',()=>rj571AppOpen(d),'operations');
 if(enabled('maintenance'))add('Report deficiency',async()=>{await rj571OpenMaintenance(d);if(current===d&&page==='maintenance'){const report=$('maintenanceBody').querySelector('.rj571-report');if(report){rjRevealSection(report);report.open=true;report.scrollIntoView?.({block:'start'});}}},'operations');
 if(!actions.childElementCount)section.remove();
}
function rj571Header(){
 const header=document.querySelector('.sticky-nav');if(!header)return;
 let compact=false,scheduled=false;
 const mobile=()=>window.matchMedia('(max-width:600px)').matches;
 function update(){scheduled=false;const allowed=mobile()&&!document.body.classList.contains('station-mode')&&!$('app').hidden;const y=window.scrollY;
  compact=allowed&&(compact?y>35:y>130);document.body.classList.toggle('rj571-compact-nav',compact);
  if(allowed)document.documentElement.style.setProperty('--rj571-header-height',Math.ceil(header.getBoundingClientRect().height+12)+'px');
  else document.documentElement.style.removeProperty('--rj571-header-height');
 }
 const schedule=()=>{if(!scheduled){scheduled=true;requestAnimationFrame(update);}};
 window.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule,{passive:true});
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(schedule).observe(header);
 schedule();
}

// RC520 session and department boundary. Keep only a department preference,
// never department records, in per-tab session storage.
let rj520Leaving=false,rj520Refresh=0,rj520CheckBusy=false,rj520LastCheck=0;
const rj520Busy=new WeakSet();
function rj520Key(uid){return 'readyjake.active-department.'+uid;}
function rj520Preference(uid){try{return sessionStorage.getItem(rj520Key(uid));}catch{return null;}}
function rj520Remember(uid,d){if(!uid)return false;try{sessionStorage.setItem(rj520Key(uid),d||'none');return true;}catch{return false;}}
function rj520Active(m,ds){return m.status==='active'&&ds.some(d=>d.id===m.department_id&&d.verified===true&&!d.archived_at);}
function rj520Lock(){
 rj520Leaving=true;rj520Refresh++;$('app').hidden=true;$('rj522Footer').hidden=true;
 rj519Reset();rjCloseClinicalWindow();rj574Reset();
 for(const dialog of document.querySelectorAll('dialog[open]')){try{dialog.close();}catch{}}
 document.querySelector('#rj515PrintCopy')?.remove();document.body.classList.remove('rj515-print');
 document.querySelector('#rj528rPrintCopy')?.remove();document.body.classList.remove('rj528r-print');
}
function rj520Reload(d,remember=false){
 if(rj520Leaving)return;
 if(remember)rj520Remember(user?.id,d);
 rj520Lock();notice('Refreshing ReadyJake…');location.reload();
}
function rj520Switch(d){
 if(!user||rj520Leaving)return;
 if(d&&!members.some(m=>m.department_id===d&&rj520Active(m,depts)))throw Error('Department access is unavailable. Reload ReadyJake.');
 if((d||null)===(current||null))return;
 if(!rj520Remember(user.id,d))throw Error('This browser could not remember the selected department. Enable session storage and try again.');
 rj520Reload();
}
function rj520Status(message){
 const n=$('rj520Connection');if(!n)return;n.textContent=message||'';n.hidden=!message;
}
async function rj520AccessCheck(force=false){
 if(!user||rj520Leaving||$('app').hidden||document.hidden||rj520CheckBusy)return;
 if(!force&&Date.now()-rj520LastCheck<120000)return;
 rj520CheckBusy=true;rj520LastCheck=Date.now();const uid=user.id,d=current;
 try{
  const [ms,ps]=await Promise.all([
   query(db.from('memberships').select('*').eq('user_id',uid)),
   query(db.from('rj_officer_permissions').select('*').eq('user_id',uid))
  ]);
  const ids=[...new Set(ms.filter(m=>m.status==='active').map(m=>m.department_id))];
  const ds=ids.length?await query(db.from('departments').select('id,verified,archived_at').in('id',ids)):[];
  if(rj520Leaving||uid!==user?.id||d!==current)return;
  const membershipKey=(rows,departments)=>rows.filter(m=>rj520Active(m,departments)).map(m=>[m.department_id,m.role,m.rank_id]).sort((a,b)=>String(a[0]).localeCompare(String(b[0]))).map(x=>JSON.stringify(x)).join('|');
  const permKey=rows=>rows.map(p=>p.department_id+':'+p.permission).sort().join('|');
  if(membershipKey(ms,ds)!==membershipKey(members,depts)||permKey(ps)!==permKey(officerPermissions)){
   rj520Reload();return;
  }
  rj520Status('');if(d&&page==='home')void rj519Load(d);
 }catch{if(!rj520Leaving&&uid===user?.id)rj520Status('Connection or access check unavailable. Displayed records may be out of date.');}
 finally{rj520CheckBusy=false;}
}
async function rj520Timed(makeRequest,ms=15000){
 const controller=new AbortController();let timer;
 try{return await Promise.race([
  Promise.resolve().then(()=>makeRequest(controller.signal)),
  new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('Connection timed out'));},ms);})
 ]);}finally{clearTimeout(timer);}
}
function rj520Signal(request,signal){return typeof request.abortSignal==='function'?request.abortSignal(signal):request;}
function rj520FounderHealth(parent){
 const panel=el('details','',parent);el('summary','Beta system health',panel);const body=el('div','',panel);
 async function load(){
  body.replaceChildren();el('p','Checking backend…',body);
  try{
   const data=await query(db.rpc('rj520_health'));
   if(!body.isConnected)return;body.replaceChildren();
   el('p','App release RC5.3.1 · Database check '+new Date(data.checked_at).toLocaleString(),body);
   for(const check of data.components||[]){const r=el('div','',body);r.className='rj520-health-row';el('strong',check.name,r);el('span',check.available?'Installed':'Not detected',r).className=check.available?'rj520-good':'rj520-warn';}
   el('h4','Scheduled jobs',body);
   if(data.cron===null)el('p','Scheduler status unavailable. Check Supabase Cron directly.',body);
   else for(const j of data.cron||[]){const r=el('div','',body);r.className='rj520-health-row';const l=el('div','',r);el('strong',j.name,l);el('p',j.exists?(j.active?'Enabled':'Disabled'):'Not found',l);el('span',j.last_run?j.status+' · '+new Date(j.last_run).toLocaleString():'No recorded run',r);}
   el('h4','Phone notification queue (last 24 hours)',body);
   const q=data.push;
   if(q)el('p',q.total+' queued · '+q.finalized+' finalized · '+q.pending+' pending (not expired) · '+q.expired+' expired and unfinalized',body);
   else el('p','Queue status unavailable.',body);
   el('p','Finalized does not mean delivered to a phone. Use a test notification on a real device to confirm delivery.',body).className='muted';
  }catch{if(body.isConnected){body.replaceChildren();el('p','System health unavailable. Apply RC520 SQL or check founder access.',body);}}
 }
 button('Refresh system health',panel,load);panel.addEventListener('toggle',()=>{if(panel.open)void load();});
}

function el(tag,text,parent){let n=document.createElement(tag);n.textContent=text;if(tag==='summary'){const t=String(text||'').toLowerCase();n.dataset.menu=/usage|cost|forecast|reorder/.test(t)?'finance':/founder|department lifecycle|district coordination|admin(istration)?$/.test(t)&&!/event|equipment|stock|apparatus|maintenance|training/.test(t)?'admin':/recipient|message|cancellation notices/.test(t)?'comms':/rsvp|attendance|qr arrival|event admin/.test(t)?'calendar':/training|member|historical csv/.test(t)?'personnel':/apparatus|inspection|maintenance|work order|service history|checklist|deficiency/.test(t)?'operations':/equipment|stock|asset/.test(t)?'equipment':'admin';}parent?.append(n);return n}function button(text,parent,fn){let n=el('button',text,parent);n.type='button';n.onclick=wrap(fn);return n}function wrap(fn){return async(event)=>{const target=event?.currentTarget;if(rj520Leaving)return;if(target&&rj520Busy.has(target))return;if(target){rj520Busy.add(target);target.setAttribute('aria-busy','true');}try{notice('');await fn()}catch(e){if(rj520Leaving)return;const msg=e.message||String(e);notice(msg);const dialog=target?.closest('dialog')||document.querySelector('dialog.rj-incident-window[open]');if(dialog){const status=dialog.querySelector('.rj-window-status');if(status)status.textContent=msg;}else if(target?.closest('#callsBody')){alert(msg);}}finally{if(target){rj520Busy.delete(target);target.removeAttribute('aria-busy');}}}}
async function query(p){let {data,error}=await p;if(error)throw error;return data}function clear(id){$(id).replaceChildren();return $(id)}
async function refresh(){
 if(!user||rj520Leaving)return;
 const actor=user.id,seq=++rj520Refresh,valid=()=>!rj520Leaving&&user?.id===actor&&seq===rj520Refresh;
 const [pr,ds,ms,ps]=await Promise.all([
  query(db.from('profiles').select('*').eq('id',actor).maybeSingle()),
  query(db.from('departments').select('*').order('name')),
  query(db.from('memberships').select('*').eq('user_id',actor)),
  query(db.from('rj_officer_permissions').select('*').eq('user_id',actor))
 ]);
 if(!valid())return;
 let nextProfile=pr;
 if(!nextProfile){const name=String(user.user_metadata?.display_name||'').trim().slice(0,100);if(name){await query(db.from('profiles').upsert({id:actor,display_name:name},{onConflict:'id',ignoreDuplicates:true}));nextProfile=await query(db.from('profiles').select('*').eq('id',actor).maybeSingle());}}
 if(!valid())return;
 profile=nextProfile;depts=ds;members=ms;officerPermissions=ps;$('name').value=profile?.display_name||'';
 const allowed=members.filter(m=>rj520Active(m,depts)),prior=current;
 if(current&&!allowed.some(m=>m.department_id===current))current=null;
 const pref=rj520Preference(actor);
 if(!current&&pref!=='none')current=allowed.find(m=>m.department_id===pref)?.department_id||allowed[0]?.department_id||null;if(current)rj520Remember(actor,current);
 if(prior&&prior!==current){rj520Reload(current,true);return;}
 let list=clear('departments'),select=clear('active');el('option','Choose department',select).value='';
 for(const d of depts){const m=members.find(x=>x.department_id===d.id),row=el('div',d.name+' — '+d.state+' · '+(m?.status||'Not joined'),list);row.className='line';
  if((!m||m.status==='revoked')&&profile&&d.verified&&!d.archived_at)button(m?'Request to rejoin':'Request membership',row,async()=>{if(!rj551ContactComplete){rj551OpenContact();throw Error('Complete your required contact profile first.');}await query(db.rpc('request_membership',{d:d.id}));await refresh()});
  if(['active','pending'].includes(m?.status))button(m.status==='pending'?'Withdraw request':'Leave department',row,async()=>{if(!confirm('Leave '+d.name+'? Your historical records will be retained.'))return;await query(db.rpc('rj_leave_department',{d:d.id}));page='profile';await refresh()});
  if(allowed.some(x=>x.department_id===d.id))el('option',d.name,select).value=d.id;
 }
 select.value=current||'';let top=clear('activeTop');for(let o of select.options)top.append(o.cloneNode(true));top.value=current||'';
 try{founder=await query(db.rpc('rj_is_founder'));}catch{founder=false;}
 if(!valid())return;
 $('goFounder').hidden=!founder;
 if(!profile||!current)page='profile';
 const hint=rj523InvitationId();if(hint&&new URLSearchParams(location.search).has('join_department')&&depts.some(d=>d.id===hint&&d.verified&&!d.archived_at)&&!members.some(m=>m.department_id===hint&&m.status==='active')&&page==='home')page='profile';
 try{await loadApplications(page==='founder'&&founder);}catch(e){if(valid())notice('Department application list unavailable. Other modules may still be used.');}
 if(!valid())return;await dashboard();rj520LastCheck=Date.now();
 if(valid()&&page==='home'&&rj552Allowed(current)&&new URLSearchParams(location.search).get('rj_availability')==='1'){
  const url=new URL(location.href);url.searchParams.delete('rj_availability');history.replaceState(null,'',url.href);rj552Open();
 }
 if(valid()&&page==='home'&&rj574Allowed()&&new URLSearchParams(location.search).get('rj_weather')==='1'){const url=new URL(location.href);url.searchParams.delete('rj_weather');history.replaceState(null,'',url.href);rj574Open('alerts');}
}
// RC519: optional, department-scoped co-branding. Never changes app icons or alerts.
var rj519Owner='',rj519Request=0;
function rj519Paint(root,b){
 if(!root)return;
 root.replaceChildren();root.hidden=true;root.style.removeProperty('--rj519-accent');
 if(!b?.entitled||!b.published)return;
 if(/^#[0-9a-f]{6}$/i.test(b.accent||''))root.style.setProperty('--rj519-accent',b.accent);
 if(b.logo_png&&/^[A-Za-z0-9+/]+={0,2}$/.test(b.logo_png)&&b.logo_png.length<=220000){
  const img=el('img','',root);img.alt='Department logo';img.src='data:image/png;base64,'+b.logo_png;
  img.onerror=()=>img.remove();
 }
 if(b.motto)el('span',b.motto,root);
 root.hidden=false;
}
function rj519Reset(){rj519Owner='';rj519Request=(rj519Request||0)+1;rj519Paint($('rj519DepartmentBrand'),null);}
function rj519Scope(){
 const key=user?.id&&current&&members.some(m=>m.department_id===current&&m.status==='active')?user.id+':'+current:'';
 if(key!==rj519Owner){rj519Reset();rj519Owner=key;}
}
async function rj519Load(id){
 rj519Scope();const key=rj519Owner,ticket=++rj519Request;
 if(!key)return;
 try{const b=await query(db.rpc('rj519_get_branding',{d:id}));if(ticket===rj519Request&&key===rj519Owner&&current===id)rj519Paint($('rj519DepartmentBrand'),b);}
 catch{if(ticket===rj519Request&&key===rj519Owner)rj519Paint($('rj519DepartmentBrand'),null);}
}
function rj519FounderPanel(parent){
 const actor=user?.id,panel=el('details','',parent);el('summary','Department branding add-on',panel);const body=el('div','',panel);let seq=0;
 const valid=()=>founder&&user?.id===actor&&page==='founder'&&!rj520Leaving&&panel.isConnected;
 async function load(){const n=++seq;body.replaceChildren();el('p','Loading branding entitlements…',body);
  const rows=await query(db.rpc('rj519_founder_list'));if(!valid()||n!==seq)return;body.replaceChildren();
  el('p','Optional paid add-on only. Core app access is independent of branding. Entitlement changes are manual, not billing.',body);
  el('p',`${rows.filter(x=>x.entitled).length} enabled · ${rows.filter(x=>x.published).length} published · ${rows.filter(x=>!x.entitled).length} not enabled`,body);
  const search=personnelField(body,'Search departments'),filter=el('select','',el('label','Branding status',body));for(const [k,v] of [['all','All'],['published','Published'],['draft','Enabled / unpublished'],['disabled','Not enabled']])el('option',v,filter).value=k;
  const list=el('div','',body);
  function render(){list.replaceChildren();const q=search.value.trim().toLowerCase();const matches=rows.filter(x=>[x.name,x.state].join(' ').toLowerCase().includes(q)&&(filter.value==='all'||filter.value==='published'&&x.published||filter.value==='draft'&&x.entitled&&!x.published||filter.value==='disabled'&&!x.entitled));
   for(const d of matches){const row=el('div','',list);row.className='rj519-row';const info=el('div','',row);el('strong',d.name+(d.state?' · '+d.state:''),info);el('p',d.entitled?(d.published?'Enabled · Published':'Enabled · Draft'):'Not enabled',info).className='muted';
    button(d.entitled?'Disable branding':'Enable branding',row,async()=>{if(!valid()||!confirm((d.entitled?'Disable and unpublish':'Enable')+' the branding add-on for '+d.name+'?'))return;await query(db.rpc('rj519_set_entitlement',{d:d.id,enabled:!d.entitled}));if(valid())await load();if(current===d.id)void rj519Load(d.id);});}
   if(!matches.length)el('p','No matching verified active departments.',list);
  }search.oninput=filter.onchange=render;render();button('Refresh branding',body,load);
 }
 panel.addEventListener('toggle',()=>{if(panel.open&&valid())void load().catch(e=>{if(valid()){body.replaceChildren();el('p','Branding settings unavailable: '+e.message,body);}});else seq++;});
}
async function rj519PNG(file){
 if(!file||!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>8*1024*1024)
  throw Error('Choose a PNG, JPEG or WebP image under 8 MB.');
 const url=URL.createObjectURL(file);
 try{
  const image=new Image();image.src=url;await image.decode();
  if(!image.naturalWidth||!image.naturalHeight)throw Error('Invalid image.');
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  if(!ctx)throw Error('Image processing is unavailable on this device.');
  for(const limit of [512,384,256,192,128]){
   const ratio=Math.min(1,limit/Math.max(image.naturalWidth,image.naturalHeight));
   canvas.width=Math.max(1,Math.round(image.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(image.naturalHeight*ratio));
   ctx.drawImage(image,0,0,canvas.width,canvas.height);
   const result=canvas.toDataURL('image/png').split(',')[1];
   if(result&&result.length<=220000)return result;
  }
  throw Error('The image could not be resized. Choose a simpler logo.');
 }finally{URL.revokeObjectURL(url);}
}
// RC521: exports are generated only from founder-independent department-admin RPCs.
// CSV data is deliberately spreadsheet-safe, not a raw database restore format.
function rj521Cell(value){
 if(value===null||value===undefined)return '""';
 let s=String(value);
 if(typeof value==='string'&&(/^[\s\uFEFF]*[=+\-@]/.test(s)||/^[\t\r\n]/.test(s)))s="'"+s;
 return '"'+s.replace(/"/g,'""')+'"';
}
function rj521CSV(data){
 const cols=data.columns;
 if(!Array.isArray(cols)||!cols.length||cols.some(c=>typeof c!=='string'||!/^[a-z][a-z0-9_]*$/.test(c))||!Array.isArray(data.rows)||data.rows.length!==data.count||data.rows.length>5000)throw Error('Invalid or incomplete export response.');
 return '\uFEFF'+cols.map(rj521Cell).join(',')+'\r\n'+data.rows.map(r=>cols.map(c=>rj521Cell(r[c])).join(',')).join('\r\n')+(data.rows.length?'\r\n':'');
}
// ZIP32, STORE (uncompressed), UTF-8 file names, CRC-32; no CDN/library dependency.
function rj521ZIP(files){
 const enc=new TextEncoder(),local=[],central=[];let offset=0,centralSize=0;
 const table=new Uint32Array(256);
 for(let n=0;n<256;n++){let c=n;for(let j=0;j<8;j++)c=(c&1)?0xedb88320^(c>>>1):c>>>1;table[n]=c>>>0;}
 const crc=bytes=>{let c=0xffffffff;for(const b of bytes)c=table[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;};
 const create=n=>{const a=new Uint8Array(n),v=new DataView(a.buffer);return {a,w:(i,x)=>v.setUint16(i,x,true),d:(i,x)=>v.setUint32(i,x,true)}};
 if(files.length>65535)throw Error('Too many packet files.');
 for(const f of files){
  const name=enc.encode(f.name),bytes=f.bytes instanceof Uint8Array?f.bytes:enc.encode(f.text);
  if(!/^[A-Za-z0-9_.-]+$/.test(f.name)||offset+bytes.length>25000000)throw Error('Export packet too large. Choose a shorter date range or individual CSV files.');
  const sum=crc(bytes),a=create(30+name.length),b=create(46+name.length);
  a.d(0,0x04034b50);a.w(4,20);a.w(6,0x800);a.w(8,0);a.w(12,33);a.d(14,sum);a.d(18,bytes.length);a.d(22,bytes.length);a.w(26,name.length);a.a.set(name,30);
  b.d(0,0x02014b50);b.w(4,20);b.w(6,20);b.w(8,0x800);b.w(10,0);b.w(14,33);b.d(16,sum);b.d(20,bytes.length);b.d(24,bytes.length);b.w(28,name.length);b.d(42,offset);b.a.set(name,46);
  local.push(a.a,bytes);central.push(b.a);offset+=a.a.length+bytes.length;centralSize+=b.a.length;
 }
 const end=create(22);end.d(0,0x06054b50);end.w(8,files.length);end.w(10,files.length);end.d(12,centralSize);end.d(16,offset);
 return new Blob([...local,...central,end.a],{type:'application/zip'});
}
async function rj521Open(d){
 if(current!==d||!rj518IsAdmin(d)||rj520Leaving)return;
 if($('rj521Dialog'))return;
 const uid=user.id,dept=depts.find(x=>x.id===d),dlg=document.createElement('dialog');dlg.id='rj521Dialog';document.body.append(dlg);
 const urls=new Set();let closed=false,busy=false;
 const valid=()=>!closed&&!rj520Leaving&&dlg.open&&current===d&&user?.id===uid&&rj518IsAdmin(d);
 const clearLinks=()=>{for(const url of urls)URL.revokeObjectURL(url);urls.clear();};
 const close=()=>{if(closed)return;closed=true;clearLinks();window.removeEventListener('pagehide',close);if(dlg.open)dlg.close();dlg.remove();};
 dlg.addEventListener('cancel',e=>{e.preventDefault();close();});dlg.addEventListener('close',close);window.addEventListener('pagehide',close,{once:true});
 el('h2','Department data exports',dlg);el('p',dept?.name||'Active department',dlg);
 el('p','Download spreadsheet-ready CSV files or a combined ZIP for your department records. Store downloads securely. These are record exports—not a complete database backup or restore package.',dlg);
 const body=el('div','',dlg),status=el('p','Checking available exports…',dlg);status.setAttribute('role','status');
 button('Close exports',dlg,close);rj528kModalSupport(dlg,'reporting');dlg.showModal();
 let catalog;
 try{catalog=await query(db.rpc('rj521_catalog',{d}));}catch(e){status.textContent='Exports unavailable: '+e.message;return;}
 if(!valid())return;
 if(!Array.isArray(catalog)||!catalog.length){status.textContent='No exports available.';return;}
 const today=new Date().toISOString().slice(0,10);
 const range=el('div','',body);range.className='rj521-range';
 const from=personnelField(range,'History from (UTC)',today.slice(0,4)+'-01-01','date'),through=personnelField(range,'Through (UTC)',today,'date');from.max=today;through.max=today;from.min=through.min='1900-01-01';
 el('p','Date range applies to attendance, incident, training and maintenance history. Rosters, qualifications and inventory are current snapshots with historical membership/status where recorded.',body).className='muted';
 const chooser=el('select','',el('label','Record type',body));
 for(const x of catalog)el('option',x.title,chooser).value=x.key;
 const actions=el('div','',body);actions.className='rj518-actions';
 const result=el('div','',body);result.className='rj521-result';
 const scope='Excludes patient-care records, clinical information, credential numbers, supporting documents, messages, contact information, unrestricted notes, and records administered by other departments. Review labels and titles for sensitive information before sharing.';
 el('p',scope,body).className='muted';
 const slug=String(dept?.code||dept?.name||'department').replace(/[^a-zA-Z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,48)||'department';
 const output=(blob,name,summary)=>{
  if(!valid())return;clearLinks();result.replaceChildren();const url=URL.createObjectURL(blob);urls.add(url);const a=el('a','Download '+name,result);a.href=url;a.download=name;a.className='rj521-download';el('p',summary,result);status.textContent='Export ready. Tap the download link above.';
 };
 async function generate(all){
  if(!valid()||busy)return;
  const a=from.value,b=through.value,selection=all?catalog:catalog.filter(x=>x.key===chooser.value);
  if(!selection.length)return;
  if(selection.some(x=>x.dated)&&(!a||!b||a>b||b>today||a<'1900-01-01')){status.textContent='Select a valid history date range.';return;}
  if(!confirm(all?'Create a private export packet for '+(dept?.name||'this department')+'?':'Export '+selection[0].title+'?'))return;
  busy=true;csvButton.disabled=zipButton.disabled=true;clearLinks();result.replaceChildren();
  const files=[],manifest={department:dept?.name||'Department',department_id:d,created_at:new Date().toISOString(),timezone:'UTC',from:a,through:b,scope,notes:'Independent dataset snapshots; not a transactional database backup or restoration format. Historical training includes manual records and verified department-hosted training for department members. Spreadsheet formula-like text is escaped.',datasets:[]};
  let bytes=0;
  try{
   for(const item of selection){
    if(!valid())return;
    status.textContent='Preparing '+item.title+' ('+(files.length+1)+' of '+selection.length+')…';
    const data=await query(db.rpc('rj521_export',{d,k:item.key,a:item.dated?a:null,b:item.dated?b:null}));
    if(!valid())return;if(data.dataset!==item.key)throw Error('Export response mismatch.');
    const csv=rj521CSV(data),size=new TextEncoder().encode(csv).length;bytes+=size;
    if(bytes>24000000)throw Error('Export packet too large. Choose a shorter date range or individual CSV files.');
    files.push({name:item.key+'.csv',text:csv});
    manifest.datasets.push({file:item.key+'.csv',rows:data.count,from:data.from,through:data.through,as_of:data.as_of});
   }
   if(all){files.push({name:'manifest.json',text:JSON.stringify(manifest,null,2)});output(rj521ZIP(files),slug+'-records-'+today+'.zip',manifest.datasets.length+' CSV files · '+manifest.datasets.reduce((n,x)=>n+x.rows,0)+' rows. Manifest explains scope and dates.');}
   else output(new Blob([files[0].text],{type:'text/csv;charset=utf-8'}),slug+'-'+files[0].name.replace('.csv','-'+today+'.csv'),manifest.datasets[0].rows+' records · '+(selection[0].dated?a+' through '+b:'Snapshot')+'.');
  }catch(e){if(valid())status.textContent='Export not completed: '+(e.message||e)+'. No partial packet was made available.';}
  finally{busy=false;csvButton.disabled=zipButton.disabled=false;}
 }
 const csvButton=button('Prepare CSV',actions,()=>generate(false)),zipButton=button('Prepare export ZIP',actions,()=>generate(true));
 status.textContent='Choose a record type or prepare all enabled exports.';
}

// RC522: authenticated beta feedback. No screenshots, clinical data, logs,
// device identifiers, push jobs, or automatic background telemetry.
const rj522Labels={
 kind:{bug:'Bug / problem',feature:'Feature request',question:'Question / feedback'},
 severity:{blocking:'Blocking use',major:'Major problem',minor:'Minor problem',not_applicable:'Not applicable'},
 area:{account:'Account / onboarding',calendar:'Calendar / attendance',training:'Training / qualifications',personnel:'Personnel / roster',inventory:'Inventory / electronics',apparatus:'Apparatus / maintenance',incidents:'Incidents / burn permits',communications:'Messages / notifications',reporting:'Reporting / exports',station:'Station display',branding:'Branding',other:'Other'},
 device:{unspecified:'Prefer not to specify',iphone:'iPhone',ipad:'iPad',android:'Android',windows:'Windows',mac:'Mac',other:'Other'},
 status:{new:'New',reviewing:'Reviewing',planned:'Planned',resolved:'Resolved',closed:'Closed'}
};
function rj522Text(group,value){return rj522Labels[group]?.[value]||String(value||'Unknown');}
function rj522Select(parent,label,group,value){
 const node=el('select','',el('label',label,parent));
 for(const [k,v] of Object.entries(rj522Labels[group]))el('option',v,node).value=k;
 node.value=value;return node;
}
function rj522Area(p){
 const map={profile:'account',admin:'account',founder:'account',training:'calendar',attendance:'calendar',records:'training',qualificationReview:'training',personnel:'personnel',memberProfile:'personnel',inventory:'inventory',electronics:'inventory',apparatus:'apparatus',inspections:'apparatus',maintenance:'apparatus',calls:'incidents',analytics:'reporting',burnPermits:'incidents',communications:'communications',network:'communications',reports:'reporting',treasurer:'reporting',documents:'reporting',minutes:'reporting',imports:'account',stationMessage:'station',readiness:'apparatus',command:'apparatus'};
 return map[p]||'other';
}
function rj522Id(){return crypto.randomUUID();}
function rj522Status(parent,v){
 const n=el('span',rj522Text('status',v),parent);n.className='rj522-status';n.dataset.status=v;return n;
}
function rj522Summary(parent,r){
 const row=el('div','',parent);row.className='rj522-meta';
 rj522Status(row,r.status);
 el('span',rj522Text('kind',r.kind)+(r.kind==='bug'?' · '+rj522Text('severity',r.severity):''),row);
 el('p',rj522Text('area',r.area)+' · '+rj522Text('device',r.device)+' · '+r.release,parent).className='muted';
 el('p',(r.department_label||'No department selected')+' · '+new Date(r.created_at).toLocaleString(),parent).className='muted';
}
// Single authenticated support surface; nested dialogs preserve the originating workflow.
function rj528kModalSupport(dialog,area,beforeOpen=null,container=null){
 if(!user||rj520Leaving||$('app').hidden||dialog.id==='rj522Dialog'||dialog.id==='recoveryDialog'||dialog.dataset.clinical==='true'||dialog.querySelector('[data-rj528k-support]'))return;
 const actor=user.id,dept=current;
 const row=container||el('div','',dialog);if(!container){row.className='rj528k-modal-support';dialog.prepend(row);}
 const b=button(container?'Support':'Support / bug report',row,async()=>{
  if(!dialog.open||dialog.dataset.clinical==='true'||user?.id!==actor||current!==dept||rj520Leaving)return;
  beforeOpen?.();await rj522Open(area);
 });
 b.dataset.rj528kSupport='true';b.className='rj528k-modal-support-button';b.setAttribute('aria-label','Support / report a bug');b.title='Support / report a bug';
}
async function rj522Open(areaOverride=null){
 if(!user||rj520Leaving||$('app').hidden||$('rj522Dialog'))return;
 const actor=user.id,active=current&&members.some(m=>m.department_id===current&&rj520Active(m,depts))?current:null,area=Object.prototype.hasOwnProperty.call(rj522Labels.area,areaOverride)?areaOverride:rj522Area(page);
 const dlg=document.createElement('dialog');dlg.id='rj522Dialog';document.body.append(dlg);
 let closed=false,sending=false,requestId=null,historySeq=0;
 const valid=()=>!closed&&!rj520Leaving&&dlg.open&&user?.id===actor&&current===activeAtOpen;
 const activeAtOpen=current;
 const close=()=>{if(closed)return;closed=true;historySeq++;window.removeEventListener('pagehide',close);if(dlg.open)dlg.close();dlg.remove();};
 dlg.addEventListener('cancel',e=>{e.preventDefault();close()});dlg.addEventListener('close',close);window.addEventListener('pagehide',close,{once:true});
 el('h2','ReadyJake support & bug reports',dlg);
 el('p','Report a problem, ask a question or recommend an improvement directly to the ReadyJake founder.',dlg);const guide=el('a','Open the How-to guide',dlg);guide.href='./how-to.html#help';guide.target='_blank';guide.rel='noopener noreferrer';guide.className='rj528k-support-guide';
 el('p','Not for emergency dispatch. Do not include patient information, passwords, addresses, private member records, or confidential incident details.',dlg).className='rj522-warning';
 const tabs=el('div','',dlg);tabs.className='rj522-tabs';
 const compose=el('div','',dlg),history=el('div','',dlg);history.hidden=true;
 const composeTab=button('New feedback',tabs,()=>show(false)),historyTab=button('My reports',tabs,async()=>{show(true);await loadHistory()});
 function show(past){compose.hidden=past;history.hidden=!past;composeTab.setAttribute('aria-pressed',String(!past));historyTab.setAttribute('aria-pressed',String(past));}
 show(false);
 const kind=rj522Select(compose,'Feedback type','kind','bug');
 const sev=rj522Select(compose,'Impact','severity','minor');
 const fieldArea=rj522Select(compose,'App area','area',area);
 const device=rj522Select(compose,'Device (optional)','device','unspecified');
 const deptLabel=el('label','',compose),deptChoice=el('select','',deptLabel);deptLabel.prepend(document.createTextNode('Department context'));
 el('option','No department / account issue',deptChoice).value='';
 if(active){el('option',depts.find(x=>x.id===active)?.name||'Active department',deptChoice).value=active;deptChoice.value=active;}
 const title=personnelField(compose,'Short title');title.maxLength=120;title.placeholder='What is the issue?';
 const details=el('textarea','',el('label','Description / steps to reproduce',compose));details.maxLength=2000;details.rows=6;details.placeholder='What happened, what did you expect, and how can we reproduce it?';
 el('p','Release: RC5.3.1. Your account name and chosen department will be visible to the founder. No screenshot or automatic device data is attached.',compose).className='muted';
 const result=el('p','',compose);result.setAttribute('role','status');
 const invalidate=()=>{if(!sending)requestId=null;};
 function adjustKind(){sev.parentElement.hidden=kind.value!=='bug';sev.value=kind.value==='bug'?'minor':'not_applicable';sev.querySelector('option[value="not_applicable"]').disabled=kind.value==='bug';invalidate();}
 kind.addEventListener('change',adjustKind);adjustKind();
 for(const field of [sev,fieldArea,device,deptChoice,title,details])field.addEventListener('input',invalidate);
 const fields=[kind,sev,fieldArea,device,deptChoice,title,details];
 const send=button('Submit feedback',compose,async()=>{
  if(!valid()||sending)return;
  const t=title.value.trim(),body=details.value.trim();
  if(t.length<3||body.length<10){result.textContent='Enter a short title and at least 10 characters of detail.';return;}
  if(!confirm('Send this report to the ReadyJake founder? Confirm it does not contain confidential information.'))return;
  sending=true;send.disabled=true;for(const f of fields)f.disabled=true;
  result.textContent='Sending feedback…';
  try{
   requestId=requestId||rj522Id();
   const id=await query(db.rpc('rj522_submit',{d:deptChoice.value||null,req:requestId,k:kind.value,sev:kind.value==='bug'?sev.value:'not_applicable',ar:fieldArea.value,dev:device.value,rel:'RC5.3.1',t,body}));
   if(!valid())return;
   requestId=null;title.value='';details.value='';
   result.textContent='Report received. Reference '+String(id).slice(0,8).toUpperCase()+'. Open My reports to check its status.';
   notice('Beta feedback submitted.');
  }catch(e){if(valid())result.textContent='Unable to submit: '+(e.message||e)+'. Retry without editing to avoid creating a duplicate.';}
  finally{sending=false;send.disabled=false;for(const f of fields)f.disabled=false;}
 });
 const historyList=el('div','',history);
 async function loadHistory(){
  const seq=++historySeq;historyList.replaceChildren();el('p','Loading your reports…',historyList);
  try{
   const rows=await query(db.rpc('rj522_my_feedback'));
   if(!valid()||seq!==historySeq)return;historyList.replaceChildren();
   if(!rows?.length){el('p','You have not submitted feedback yet.',historyList);return;}
   el('p','Most recent 50 reports. Founder replies appear here; refresh to check for updates.',historyList).className='muted';
   for(const r of rows){
    const card=el('details','',historyList);card.className='rj522-card';el('summary',r.title+' · '+rj522Text('status',r.status),card);rj522Summary(card,r);
    el('p','Reference '+String(r.id).slice(0,8).toUpperCase(),card).className='muted';
    el('p',r.details,card).className='rj522-description';
    el('h4','Founder response',card);el('p',r.response||'No response yet.',card).className='rj522-description';
   }
  }catch(e){if(valid()&&seq===historySeq){historyList.replaceChildren();el('p','Feedback history unavailable: '+e.message,historyList);}}
 }
 button('Refresh my reports',history,loadHistory);
 button('Close feedback',dlg,close);dlg.showModal();
}
function rj522FounderPanel(parent){
 const actor=user?.id,panel=el('details','',parent);panel.className='rj522-founder';
 const summary=el('summary','Beta feedback & bug reports',panel),body=el('div','',panel);
 const valid=()=>!rj520Leaving&&founder&&actor===user?.id&&page==='founder'&&panel.isConnected;
 const setCounts=c=>{if(!valid())return;summary.textContent='Beta feedback & bug reports · '+(Number(c?.new)||0)+' new';};
 void query(db.rpc('rj522_counts')).then(setCounts).catch(()=>{});
 el('p','Review reports from members across participating departments. Responses are visible to the reporter only. Do not include private operational or patient information.',body).className='muted';
 const filter=el('select','',el('label','Status filter',body));
 for(const [k,t] of [['open','Open (new, reviewing, planned)'],['all','All reports'],...Object.entries(rj522Labels.status)])el('option',t,filter).value=k;
 filter.value='open';
 const counts=el('p','',body);counts.className='muted';
 const status=el('p','',body);status.setAttribute('role','status');
 const list=el('div','',body);let seq=0,last=null,more=false,busy=false;
 const refreshButton=button('Refresh queue',body,()=>load(false)),next=button('Load older reports',body,()=>load(true));next.hidden=true;
 filter.addEventListener('change',()=>{void load(false);});
 async function load(append){
  if(!valid()||append&&(!more||busy))return;
  const currentSeq=++seq,chosen=filter.value,cursor=append?last:null;busy=true;next.disabled=true;refreshButton.disabled=true;
  if(!append){list.replaceChildren();last=null;more=false;}
  status.textContent='Loading feedback…';
  try{
   const data=await query(db.rpc('rj522_queue',{s:chosen,before_at:cursor?.created_at||null,before_id:cursor?.id||null}));
   if(!valid()||seq!==currentSeq||filter.value!==chosen)return;
   setCounts(data.counts);counts.textContent=Object.entries(rj522Labels.status).map(([k,v])=>v+': '+(Number(data.counts?.[k])||0)).join(' · ');
   for(const r of data.items||[])render(r);
   if(!append&&!data.items?.length)el('p','No reports match this filter.',list);
   const rows=data.items||[];if(rows.length)last=rows[rows.length-1];more=!!data.has_more;next.hidden=!more;status.textContent='';
  }catch(e){if(valid()&&seq===currentSeq){status.textContent='Feedback queue unavailable: '+(e.message||e);}}
  finally{if(seq===currentSeq){busy=false;next.disabled=false;refreshButton.disabled=false;}}
 }
 function render(r){
  const card=el('details','',list);card.className='rj522-card';
  el('summary',r.title+' · '+rj522Text('status',r.status),card);
  rj522Summary(card,r);
  el('p','Submitted by '+r.reporter+' · Reference '+String(r.id).slice(0,8).toUpperCase(),card).className='muted';
  el('p',r.details,card).className='rj522-description';
  const state=rj522Select(card,'Review status','status',r.status);
  const reply=el('textarea','',el('label','Reply visible to reporter (optional)',card));reply.maxLength=1500;reply.rows=4;reply.value=r.response||'';
  const feedback=el('p','',card);feedback.setAttribute('role','status');
  const save=button('Save review',card,async()=>{
   if(!valid()||!card.isConnected)return;
   save.disabled=true;state.disabled=true;reply.disabled=true;feedback.textContent='Saving…';
   try{const revision=await query(db.rpc('rj522_review',{x:r.id,expected:r.revision,next_status:state.value,reply:reply.value.trim()}));if(!valid()||!card.isConnected)return;r.revision=revision;feedback.textContent='Saved.';await load(false);}
   catch(e){if(valid()&&card.isConnected)feedback.textContent=e.message||String(e);}
   finally{save.disabled=false;state.disabled=false;reply.disabled=false;}
  });
 }
 panel.addEventListener('toggle',()=>{if(panel.open)void load(false);});
}

// RC524–528: use established network, calendar, quick-look, reminder and branding permissions.
let rj524Target=null;
async function rj524Directory(d,parent){
 const panel=el('details','',parent);el('summary','District directory & mutual aid coordination',panel);const host=el('div','',panel);
 const actor=user?.id;let seq=0;
 const valid=()=>current===d&&user?.id===actor&&!rj520Leaving&&panel.isConnected&&can(d,'network');
 async function load(){
  const n=++seq;host.replaceChildren();el('p','Loading district departments…',host);
  try{const data=await query(db.rpc('rj524_directory',{d}));if(!valid()||seq!==n)return;host.replaceChildren();
   el('p','District: '+(data.district||'Not assigned'),host);
   el('p','For officer-to-officer planning and mutual aid coordination only. Use dispatch and established radio procedures for incident assignments. Directory listing is not an availability or response commitment.',host).className='muted';
   const search=personnelField(host,'Find district department');const list=el('div','',host);
   const render=()=>{list.replaceChildren();const q=search.value.trim().toLowerCase();const rows=(data.departments||[]).filter(x=>[x.name,x.code,x.state].join(' ').toLowerCase().includes(q));
    if(!rows.length)el('p',data.district?'No matching verified district departments.':'Ask ReadyJake administration to configure the district.',list);
    for(const x of rows){const row=el('div','',list);row.className='line';el('strong',x.name+(x.code?' · '+x.code:''),row);el('p',x.state+' · '+(x.district_calendar?'District calendar enabled':'District calendar off'),row).className='muted';
     button('Find authorized officers',row,async()=>{if(!valid())return;rj524Target={actor,d,id:x.id,name:x.name};await openNetwork();});}
   };search.oninput=render;render();button('Refresh directory',host,load);
  }catch(e){if(valid()&&seq===n){host.replaceChildren();el('p','District directory unavailable: '+(e.message||e),host);button('Retry',host,load);}}
 }
 panel.addEventListener('toggle',()=>{if(panel.open&&valid())void load();else seq++;});
}
function rj525Audience(host,e){
 const own=depts.find(x=>x.id===e.department_id),key=own?.district_key;
 const label=el('label','',host),shared=el('input','',label);shared.type='checkbox';shared.checked=!!e.shared_district&&!!key;shared.disabled=!key;label.append(document.createTextNode(' All departments in verified district'));
 if(!key)el('small','No district assigned; individual verified departments may be invited.',host);
 const targets=depts.filter(d=>d.id!==e.department_id&&d.verified&&!d.archived_at),selected=new Set((e.invited_departments||[]).filter(id=>targets.some(x=>x.id===id)));
 const search=personnelField(host,'Search verified departments');const scope=el('select','',el('label','Department list',host));el('option','All verified departments',scope).value='all';el('option','My district',scope).value='district';el('option','Selected departments',scope).value='selected';scope.value=key?'district':'all';
 const counter=el('p','',host),list=el('div','',host);list.className='rj528-choice-list';
 function render(){list.replaceChildren();counter.textContent=selected.size+' individually invited';const q=search.value.toLowerCase().trim();const rows=targets.filter(x=>(scope.value==='all'||scope.value==='district'&&key&&x.district_key===key||scope.value==='selected'&&selected.has(x.id))&&[x.name,x.code,x.state].join(' ').toLowerCase().includes(q));
  if(!rows.length)el('p','No matching departments',list);for(const x of rows){const l=el('label','',list);l.className='rj523-check';const c=el('input','',l);c.type='checkbox';c.checked=selected.has(x.id);el('span',x.name+(x.code?' · '+x.code:'')+' · '+x.state,l);c.onchange=()=>{if(c.checked)selected.add(x.id);else selected.delete(x.id);counter.textContent=selected.size+' individually invited';if(scope.value==='selected')render();};}}
 search.oninput=scope.onchange=render;render();
 button('Select all matching district departments',host,()=>{if(!key)return;for(const x of targets.filter(x=>x.district_key===key&&[x.name,x.code,x.state].join(' ').toLowerCase().includes(search.value.toLowerCase().trim())))selected.add(x.id);render();}).disabled=!key;
 button('Clear individual selections',host,()=>{selected.clear();render();});
 return ()=>({shared:shared.checked,invitees:[...selected]});
}
function rj525Invitations(d,parent){
 const panel=el('details','',parent);el('summary','Upcoming training invitations',panel);const host=el('div','',panel);let seq=0;
 const actor=user?.id,valid=()=>current===d&&user?.id===actor&&page==='training'&&panel.isConnected&&!rj520Leaving;
 async function load(){const n=++seq;host.replaceChildren();el('p','Loading upcoming training…',host);
  try{const rows=await query(db.from('rj_training_events').select('id,department_id,title,starts_at,location,shared_district,invited_departments').neq('department_id',d).eq('cancelled',false).gte('starts_at',new Date().toISOString()).lt('starts_at',new Date(Date.now()+90*86400000).toISOString()).order('starts_at').limit(300));if(!valid()||n!==seq)return;host.replaceChildren();const key=depts.find(x=>x.id===d)?.district_key;
   const list=rows.filter(e=>(e.invited_departments||[]).includes(d)||e.shared_district&&key&&depts.find(x=>x.id===e.department_id)?.district_key===key);
   el('p','Next 90 days · visible invitations and district-shared training. Calendar access and RSVP are controlled by existing permissions.',host).className='muted';
   for(const e of list){const row=el('div','',host);row.className='line';el('strong',e.title,row);el('p',(depts.find(x=>x.id===e.department_id)?.name||'Department')+' · '+new Date(e.starts_at).toLocaleString(),row);if(e.location)el('p',e.location,row);button('Open calendar day',row,async()=>{if(!valid())return;const start=new Date(e.starts_at);calendarMonth=new Date(start.getFullYear(),start.getMonth(),1);calendarDay=dayKey(start);calendarFilter='all';await loadTraining();});}if(!list.length)el('p','No visible invitations in this period.',host);button('Refresh invitations',host,load);
  }catch(e){if(valid()&&n===seq){host.replaceChildren();el('p','Unable to load invitations: '+(e.message||e),host);}}
 }panel.addEventListener('toggle',()=>{if(panel.open&&valid())void load();else seq++;});
}
function rj526ActivityRows(data){const rows=[];const add=(metric,value,possible='')=>rows.push({metric,value,possible});
 if(data.calls){add('Incident attendance',data.calls.attended,data.calls.total);add('Fire attendance',data.calls.fire_attended,data.calls.fire_total);add('EMS attendance',data.calls.ems_attended,data.calls.ems_total);}
 if(data.training){add('Hosted training attendance',data.training.attended,data.training.total);add('Verified department training minutes',data.training.minutes);}
 if(data.sessions){add('Meeting attendance',data.sessions.meeting_attended,data.sessions.meeting_total);add('Work session attendance',data.sessions.work_attended,data.sessions.work_total);if(data.sessions.work_minutes!=null)add('Work session participation minutes',data.sessions.work_minutes);if(data.sessions.meeting_minutes!=null)add('Meeting participation minutes',data.sessions.meeting_minutes);}
 return rows;
}
function rj526Export(d,u,host,data,start,end,memberName){const actor=user?.id,rows=rj526ActivityRows(data);if(!rows.length)return;
 const panel=el('details','',host);el('summary','Activity report / download',panel);el('p','Recorded and verified department activity for the selected period. Disabled or unauthorized metrics are omitted. This is not a compliance certification; attendance percentages are not eligibility-adjusted.',panel).className='muted';
 const valid=()=>!rj520Leaving&&current===d&&user?.id===actor&&panel.isConnected;
 const name=depts.find(x=>x.id===d)?.name||'Department';const formatted=rows.map(x=>({...x,department:name,member:memberName||u,member_id:u,from:start,through:end}));
 button('Download activity CSV',panel,()=>{if(valid())downloadReport('Member-activity',start.slice(0,4),['department','member','member_id','from','through','metric','value','possible'],formatted);});
 if(data.training?.history?.length)button('Download verified training details CSV',panel,()=>{if(valid())downloadReport('Verified-training',start.slice(0,4),['department','member','member_id','title','completed','minutes','source'],data.training.history.map(x=>({...x,department:name,member:memberName||u,member_id:u})));});
}
function rj527DuePanel(d,parent){
 const panel=el('details','',parent);el('summary','Certification & equipment reminders',panel);const host=el('div','',panel);let seq=0;const actor=user?.id;
 const valid=()=>current===d&&user?.id===actor&&!rj520Leaving&&panel.isConnected;
 async function load(){const n=++seq;host.replaceChildren();el('p','Loading current reminders…',host);try{const data=await query(db.rpc('rj512_list',{d}));if(!valid()||n!==seq)return;host.replaceChildren();const rows=(data.items||[]).filter(x=>['qualification','equipment','equipment_inspection','apparatus'].includes(x.kind));
  el('p','Current scheduled milestones visible to your account. Read reminders remain visible until the recorded due date or milestone changes. Check the underlying record for full status.',host).className='muted';
  if(rj518IsAdmin(d)){try{const x=await query(db.rpc('rj527_reminder_status',{d}));if(!valid()||n!==seq)return;el('p',(x.enabled?'Department reminders enabled':'Department reminders disabled')+' · In-app scheduler '+(x.in_app_scheduler_active?'active':'not active')+' · Phone push scheduler '+(x.push_scheduler_active?'active':'not active'),host);el('small','Active scheduler does not prove delivery. Existing phone categories, registration and push worker must be working.',host);}catch(e){if(!valid()||n!==seq)return;el('p','Scheduler status unavailable.',host);}}
  for(const x of rows){const row=el('div','',host);row.className='line';el('strong',x.title,row);el('p',x.body,row);if(!x.read_at)button('Mark as read',row,async()=>{if(!valid())return;await query(db.rpc('rj512_read',{d,k:x.notice_key}));await load();void refreshMessageBell();});}
  if(!rows.length)el('p','No current visible expiration or inspection reminders.',host);button('Refresh reminders',host,load);
 }catch(e){if(valid()&&n===seq){host.replaceChildren();el('p','Reminders unavailable: '+(e.message||e),host);}}}
 panel.addEventListener('toggle',()=>{if(panel.open&&valid())void load();else seq++;});
}

// RC523: onboarding and pilot readiness. These statuses do not grant or restrict access.
const rj523Checks={
 access:'Tested admin and ordinary member access; checked department isolation and delegated permissions.',
 workflows:'Tested the department’s enabled workflows (calendar, attendance, inventory or other selected modules).',
 station:'Tested station display, QR and phone notifications if used; otherwise confirmed they are not part of this pilot.',
 support:'Tested feedback and a department export; identified who will receive and resolve pilot issues.',
 procedures:'Members understand this is beta software; existing emergency/dispatch procedures remain in place and no real patient-care data will be entered.'
};
const rj523Statuses={setup:'Setting up',ready:'Awaiting founder review',pilot:'Pilot in progress',paused:'Pilot paused'};
function rj523UUID(x){return typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x)?x.toLowerCase():null;}
function rj523InvitationId(){
 const param=rj523UUID(new URLSearchParams(location.search).get('join_department'));
 return param||rj523UUID(user?.user_metadata?.rj523_invited_department);
}
function rj523SignupData(name){
 const hint=rj523UUID(new URLSearchParams(location.search).get('join_department'));
 return hint?{display_name:name,rj523_invited_department:hint}:{display_name:name};
}
function rj523InviteLink(d){
 // Invitations always lead to the official app, even from the legacy worker.
 const url=new URL('https://app.readyjake.com/');
 url.searchParams.set('register','1');
 if(rj523UUID(d))url.searchParams.set('join_department',d);
 return url.href;
}
function rj523InviteMessage(d){
 if(d)return 'Join '+d.name+' on ReadyJake for Beta II testing: '+rj523InviteLink(d.id)+' — Create an account (or sign in), confirm your email, and request membership. Your department administrator must approve the request. Existing emergency procedures remain in use.';
 return 'ReadyJake Beta II invitation for fire and EMS departments: '+rj523InviteLink(null)+' — An authorized chief or administrator can create an account, confirm email, and use My ReadyJake > Register a department. ReadyJake will verify the department before access. Once approved, open Dept. Admin > Department setup assistant > Beta II pilot checklist. ReadyJake is beta software, not an emergency dispatch system.';
}
function rj523CopyInvite(host,d){
 const msg=rj523InviteMessage(d),field=el('textarea','',host);field.value=msg;field.readOnly=true;field.rows=3;
 button(d?'Copy member invitation':'Copy department administrator invitation',host,async()=>{try{await navigator.clipboard.writeText(msg);notice('Invitation copied. Send it to your intended recipient.');}catch{field.focus();field.select();notice('Select and copy the invitation text.');}});
}
function rj523Readiness(snapshot,host){
 const basics=el('div','',host);basics.className='rj523-metrics';
 for(const [title,ok,detail] of [
  ['Registered administrator',snapshot.admins>0,snapshot.admins+' active'],
  ['Ordinary registered member',snapshot.registered_members>0,snapshot.registered_members+' active'],
  ['Operational modules',snapshot.modules>0,snapshot.modules+' enabled']
 ]){
  const row=el('div','',basics);row.className='rj523-metric';el('strong',title,row);const v=el('span',(ok?'Ready · ':'Needed · ')+detail,row);v.className=ok?'rj523-ok':'rj523-warn';
 }
 el('p','Managed members: '+snapshot.managed_members+' · Pending requests: '+snapshot.pending_members+' · Active ranks: '+snapshot.ranks,host).className='muted';
 el('p','Department code: '+(snapshot.code||'Not set (recommended)')+' · District: '+(snapshot.district||'Not configured'),host).className='muted';
}
function rj523Status(host,s){
 const row=el('div','',host);row.className='rj523-status-row';
 const n=el('strong',rj523Statuses[s.status]||s.status,row);n.className='rj523-status';n.dataset.status=s.status;
 if(s.requested_at)el('small','Review requested '+new Date(s.requested_at).toLocaleDateString(),row);
 if(s.started_at)el('small','First pilot start '+new Date(s.started_at).toLocaleDateString(),row);
 if(s.status==='pilot'&&!s.ready_to_request)el('p','Readiness checks changed since pilot start. Contact the founder to review.',host).className='rj523-warn';
 if(s.founder_note){el('h4','Founder note',host);el('p',s.founder_note,host).className='rj523-note';}
}
async function rj523Open(d){
 if(current!==d||!rj518IsAdmin(d)||rj520Leaving||$('rj523Dialog'))return;
 const actor=user?.id,dlg=document.createElement('dialog');dlg.id='rj523Dialog';document.body.append(dlg);
 let closed=false,seq=0;
 const valid=()=>!closed&&!rj520Leaving&&dlg.open&&current===d&&user?.id===actor&&rj518IsAdmin(d);
 const close=()=>{if(closed)return;closed=true;seq++;window.removeEventListener('pagehide',close);if(dlg.open)dlg.close();dlg.remove();};
 dlg.addEventListener('cancel',e=>{e.preventDefault();close()});dlg.addEventListener('close',close);window.addEventListener('pagehide',close,{once:true});
 el('h2','Beta II pilot checklist',dlg);
 el('p',depts.find(x=>x.id===d)?.name||'Department',dlg);
 el('p','Complete these checks with a registered administrator and at least one ordinary registered member. This tracks your testing progress; it is not operational certification and does not change app access.',dlg);
 const host=el('div','',dlg);button('Close checklist',dlg,close);rj528kModalSupport(dlg,'account');dlg.showModal();
 await load();
 async function load(){
  const request=++seq;host.replaceChildren();el('p','Checking department readiness…',host);
  try{const s=await query(db.rpc('rj523_get',{d}));if(valid()&&seq===request)render(s);}
  catch(e){if(valid()&&seq===request){host.replaceChildren();el('p','Pilot checklist unavailable: '+(e.message||e),host);button('Retry',host,load);}}
 }
 function render(s){
  host.replaceChildren();rj523Status(host,s);el('h3','Required setup',host);rj523Readiness(s,host);
  el('h3','Administrator test checklist',host);
  const inputs={};
  for(const [k,text] of Object.entries(rj523Checks)){
   const label=el('label','',host);label.className='rj523-check';
   const input=el('input','',label);input.type='checkbox';input.checked=s.checks?.[k]===true;inputs[k]=input;el('span',text,label);
  }
  const status=el('p','',host);status.setAttribute('role','status');
  const bar=el('div','',host);bar.className='rj518-actions';let busy=false;
  async function save(requestReview){
   if(!valid()||busy)return;
   const checks=Object.fromEntries(Object.entries(inputs).map(([k,x])=>[k,x.checked]));
   if(requestReview&&(!s.basics_ok||!Object.values(checks).every(Boolean))){status.textContent='Complete required setup and all test checks first.';return;}
   const question=requestReview?'Confirm these tests were completed and request founder review?':s.status==='ready'?'Save the checklist and withdraw the pending review request?':null;
   if(question&&!confirm(question))return;
   busy=true;saveBtn.disabled=requestBtn.disabled=refreshBtn.disabled=true;for(const v of Object.values(inputs))v.disabled=true;
   status.textContent=requestReview?'Submitting for review…':'Saving checklist…';
   try{
    const updated=await query(db.rpc('rj523_save',{d,expected:s.revision,c:checks,request_review:requestReview}));
    if(!valid())return;render(updated);notice(requestReview?'Pilot readiness submitted to founder.':'Pilot checklist saved.');
   }catch(e){if(valid())status.textContent=e.message||String(e);}
   finally{busy=false;saveBtn.disabled=requestBtn.disabled=refreshBtn.disabled=false;for(const v of Object.values(inputs))v.disabled=false;}
  }
  const saveBtn=button('Save checklist',bar,()=>save(false)),requestBtn=button(s.status==='ready'?'Update review request':'Request founder review',bar,()=>save(true)),refreshBtn=button('Refresh readiness',bar,load);
  requestBtn.hidden=s.status==='pilot';
  el('h3','Invite your members',host);rj523CopyInvite(host,depts.find(x=>x.id===d)||{id:d,name:s.name});
 }
}
function rj523FounderPanel(parent){
 const actor=user?.id,panel=el('details','',parent),summary=el('summary','Beta II department rollout',panel),body=el('div','',panel);
 const valid=()=>founder&&actor===user?.id&&page==='founder'&&!rj520Leaving&&panel.isConnected;
 el('p','Invite authorized department administrators, review completed tests, and track pilots. Verification and membership approval continue through the existing department application workflow.',body);
 const invite=el('details','',body);el('summary','Invitation for a new department chief',invite);rj523CopyInvite(invite,null);
 const filter=el('select','',el('label','Rollout status',body));
 for(const [k,v] of [['all','All verified departments'],...Object.entries(rj523Statuses)])el('option',v,filter).value=k;
 filter.value='all';
 const counts=el('p','',body);counts.className='muted';
 const status=el('p','',body);status.setAttribute('role','status');const list=el('div','',body);
 let seq=0,last=null,hasMore=false,busy=false;
 const refreshBtn=button('Refresh rollout',body,()=>load(false)),older=button('More departments',body,()=>load(true));older.hidden=true;
 filter.addEventListener('change',()=>{void load(false);});
 async function load(append){
  if(!valid()||append&&(!hasMore||busy))return;
  const request=++seq,s=filter.value,cursor=append?last:null;
  busy=true;refreshBtn.disabled=older.disabled=true;
  if(!append){list.replaceChildren();last=null;hasMore=false;}
  status.textContent='Loading department rollout…';
  try{
   const data=await query(db.rpc('rj523_founder_list',{s,after_name:cursor?.name||null,after_id:cursor?.id||null}));
   if(!valid()||seq!==request||filter.value!==s)return;
   summary.textContent='Beta II department rollout · '+(Number(data.counts?.ready)||0)+' awaiting review';
   counts.textContent=Object.entries(rj523Statuses).map(([k,v])=>v+': '+(Number(data.counts?.[k])||0)).join(' · ');
   for(const x of data.items||[])render(x);
   if(!append&&!data.items?.length)el('p','No departments match this filter.',list);
   const rows=data.items||[];if(rows.length)last=rows[rows.length-1];hasMore=!!data.has_more;older.hidden=!hasMore;status.textContent='';
  }catch(e){if(valid()&&seq===request)status.textContent='Rollout queue unavailable: '+(e.message||e);}
  finally{if(seq===request){busy=false;refreshBtn.disabled=older.disabled=false;}}
 }
 function render(s){
  const card=el('details','',list);card.className='rj523-card';el('summary',s.name+' · '+s.state+' · '+(rj523Statuses[s.status]||s.status),card);
  rj523Status(card,s);rj523Readiness(s,card);
  el('h4','Administrator-confirmed tests',card);
  for(const [k,v] of Object.entries(rj523Checks)){const x=el('p',(s.checks?.[k]?'✓ ':'○ ')+v,card);x.className=s.checks?.[k]?'rj523-ok':'muted';}
  if(s.status==='setup'){el('p','Waiting for the department administrator to request review.',card).className='muted';return;}
  const note=el('textarea','',el('label','Note visible to department administrators',card));note.maxLength=500;note.rows=3;note.value=s.founder_note||'';
  const feedback=el('p','',card);feedback.setAttribute('role','status');
  const actions=el('div','',card);actions.className='rj518-actions';let saving=false;
  async function review(action){
   if(!valid()||saving||!card.isConnected)return;
   if(action==='start'&&!s.ready_to_request){feedback.textContent='Department setup or checklist has changed. Ask the administrator to review it.';return;}
   if(action!=='start'&&note.value.trim().length<3){feedback.textContent='Enter a short reason for the department administrator.';return;}
   if(!confirm((action==='start'?'Mark as piloting':action==='pause'?'Pause pilot tracking for':'Return checklist to')+' '+s.name+'? This does not change app access.'))return;
   saving=true;feedback.textContent='Saving review…';
   try{await query(db.rpc('rj523_review',{d:s.id,expected:s.revision,action,note:note.value.trim()}));if(valid())await load(false);}
   catch(e){if(valid()&&card.isConnected)feedback.textContent=e.message||String(e);}
   finally{saving=false;}
  }
  if(s.status==='ready'){button('Start pilot',actions,()=>review('start'));button('Return for setup',actions,()=>review('return'));button('Pause review',actions,()=>review('pause'));}
  if(s.status==='pilot')button('Pause pilot tracking',actions,()=>review('pause'));
  if(s.status==='paused')button('Return for setup',actions,()=>review('return'));
 }
 panel.addEventListener('toggle',()=>{if(panel.open)void load(false);});
}

function rj519AdminPanel(parent,id){
 const panel=el('details','',parent);el('summary','Department branding',panel);
 const body=el('div','',panel);let generation=0;
 async function render(){
  const ticket=++generation;body.replaceChildren();el('p','Loading branding…',body);
  const b=await query(db.rpc('rj519_get_branding',{d:id}));
  if(ticket!==generation||!body.isConnected||current!==id||!rj518IsAdmin(id))return;
  body.replaceChildren();
  if(!b?.entitled){el('p','Optional add-on. Contact ReadyJake to enable department branding. All operational features remain available separately.',body);return;}
  el('p','Your department artwork appears beside ReadyJake on the dashboard and station display. The phone icon and operational alert colors remain unchanged.',body);
  let logo=b.logo_png||null,uploading=false,saving=false;
  const mottoLabel=el('label','Department motto (optional)',body),motto=el('input','',mottoLabel);motto.type='text';motto.maxLength=100;motto.value=b.motto||'';
  const colorLabel=el('label','Department accent',body),accent=el('input','',colorLabel);accent.type='color';accent.value=b.accent||'#bc5758';
  const uploadLabel=el('label','Department patch or logo',body),file=el('input','',uploadLabel);file.type='file';file.accept='image/png,image/jpeg,image/webp';
  el('h4','Dashboard preview',body);const preview=el('div','',body);preview.className='rj519-preview';
 el('h4','Station display preview',body);const stationPreview=el('div','',body);stationPreview.className='rj519-preview rj528-station-preview';
  const draw=()=>{const b={entitled:true,published:true,logo_png:logo,motto:motto.value,accent:accent.value};rj519Paint(preview,b);rj519Paint(stationPreview,b);};
  motto.oninput=accent.oninput=draw;draw();
  const info=el('p',b.published?'Currently published.':'Currently unpublished.',body);info.setAttribute('role','status');
  file.onchange=async()=>{if(!file.files?.[0])return;uploading=true;try{logo=await rj519PNG(file.files[0]);draw();info.textContent='Logo ready; save to apply.';}catch(e){info.textContent=e.message;}finally{uploading=false;file.value='';}};
  button('Remove logo',body,()=>{if(uploading||saving)return;logo=null;draw();});
  const actions=el('div','',body);actions.className='rj518-actions';
  async function save(p){
   if(uploading||saving||current!==id||!rj518IsAdmin(id))return;
   saving=true;
   try{
    await query(db.rpc('rj519_save_branding',{d:id,p,motto:motto.value.trim(),accent:accent.value,logo}));
    if(body.isConnected&&current===id){info.textContent=p?'Branding published.':'Unpublished draft saved.';void rj519Load(id);}
    notice(p?'Department branding published.':'Department branding unpublished.');
   }finally{saving=false;}
  }
  button('Save and publish',actions,()=>{if(confirm('Publish the current branding to department dashboards and station displays?'))return save(true);});
  button('Save unpublished draft',actions,()=>save(false));
 }
 panel.addEventListener('toggle',()=>{if(panel.open)void render().catch(e=>{body.replaceChildren();el('p','Branding settings unavailable: '+e.message,body);});else generation++;});
}

function view(){rj519Scope();rj528tScope();const imports=$('importsPage');const importAllowed=page==='imports'&&rj518IsAdmin(current);imports.hidden=!importAllowed;if(!importAllowed||imports.dataset.department!==current||imports.dataset.actor!==user?.id){$('importsBody').replaceChildren();if(page==='imports'&&(imports.dataset.department&&imports.dataset.department!==current||!importAllowed)){page='home';imports.hidden=true;}}const reports=$('reportsPage');if(page!=='reports'||reports.dataset.department!==current||reports.dataset.actor!==user?.id)$('reportsBody').replaceChildren();reports.dataset.department=current||'';reports.dataset.actor=user?.id||'';const readiness=$('readinessPage');readiness.hidden=page!=='readiness'||!rj514Allowed(current);if(readiness.hidden||readiness.dataset.department!==current||readiness.dataset.actor!==user?.id)$('readinessBody').replaceChildren();const command=$('commandPage');command.hidden=page!=='command'||!rj513Officer(current);if(command.hidden||command.dataset.department!==current||command.dataset.actor!==user?.id)$('commandBody').replaceChildren();rjCloseClinicalWindow();$('burnPermitsPage').hidden=page!=='burnPermits';$('qualificationReviewPage').hidden=page!=='qualificationReview'||!current||!can(current,'qualifications');$('goQualificationReview').hidden=!current||!can(current,'qualifications');if(typeof activeChat!=='undefined'&&activeChat&&!chatValid(activeChat))closeChat(false);$('networkPage').hidden=page!=='network';renderMemberSetup();$('stationMessagePage').hidden=page!=='stationMessage';$('callsPage').hidden=page!=='calls';$('analyticsPage').hidden=page!=='analytics'||!current||!can(current,'attendance');for(const [id,p] of [['goHome','home'],['goProfile','profile'],['goAdmin','admin'],['goMessages','communications'],['goCalendar','training'],['goResponseAvailability','availability']]){if(page===p)$(id).setAttribute('aria-current','page');else $(id).removeAttribute('aria-current')}for(const k of ['communications','documents','reports','treasurer','minutes'])$(k+'Page').hidden=page!==k;$('maintenancePage').hidden=page!=='maintenance';$('apparatusPage').hidden=!['apparatus','inspections'].includes(page);$('inventory').hidden=page!=='inventory';$('electronicsPage').hidden=page!=='electronics';let admin=members.some(m=>m.department_id===current&&m.status==='active'&&m.role==='admin');$('personnel').hidden=page!=='personnel';$('attendance').hidden=page!=='attendance';$('training').hidden=!['training','records'].includes(page);$('goAdmin').hidden=!admin;$('personal').hidden=page!=='profile';$('memberProfilePage').hidden=page!=='memberProfile';$('accountName').hidden=true;$('founder').hidden=page!=='founder'||!founder;$('dashboard').hidden=!current||!['home','admin'].includes(page);$('dashboard').dataset.rj561Home=String(page==='home');$('deptTitle').hidden=page==='home';$('admin').hidden=page!=='admin'||!admin;$('moduleList').hidden=page!=='admin'||!admin;$('tiles').hidden=page!=='home';if(rjSectionStates)for(const st of rjSectionStates.values())rjRenderSections(st);rj552View();$('rj553Page').hidden=page!=='intelligence'||!rj553Allowed(current);if($('rj553Page').hidden)$('rj553Body').replaceChildren();rj574View();}
async function loadApplications(full=page==='founder'&&founder){const actor=user?.id;if(!actor)return;let req=db.from('department_applications').select('*').order('created_at',{ascending:false});if(!full)req=req.eq('applicant',actor);let rows=await query(req);if(rj520Leaving||user?.id!==actor)return;let mine=clear('myApplications'),all=clear('applications');if(full&&founder){rj523FounderPanel(all);rj522FounderPanel(all);rj520FounderHealth(all);renderCostPanel(all);rj519FounderPanel(all);await rjListenerPanel(all);try{await renderFounderDirectory(all)}catch(e){el('p','Member management unavailable: '+e.message,all)}let lifecycle=el('details','',all);el('summary','Department lifecycle',lifecycle);for(const d of await query(db.rpc('rj_founder_departments'))){let row=el('div',d.name+' · '+d.state+(d.archived_at?' · Archived':' · Active'),lifecycle);button(d.archived_at?'Restore department':'Archive department',row,async()=>{if(!confirm((d.archived_at?'Restore ':'Archive ')+d.name+'? Historical records remain stored.'))return;await query(db.rpc('rj_archive_department',{d:d.id,a:!d.archived_at}));await refresh()});button('Permanently delete empty test department',row,async()=>{const name=prompt('This permanently removes the department setup, not personal accounts. Only empty founder-created test departments qualify. Type the exact department name:');if(name!==d.name)return;await query(db.rpc('rj_delete_test_department',{d:d.id,confirmation:name}));await refresh();notice('Test department deleted.');}).classList.add('secondary')}let districtBox=el('details','',all);el('summary','District coordination',districtBox);el('p','Assign matching district identifiers only after verifying department affiliation. Use a state-prefixed code, for example VT-DISTRICT-1.',districtBox);for(const d of depts){let row=el('div',d.name+' · '+(d.district_key||'No district'),districtBox);button('Set district',row,async()=>{let k=prompt('Verified district identifier (blank removes)',d.district_key||'');if(k===null)return;await query(db.rpc('rj_set_district',{d:d.id,k:k.trim()||null}));await refresh()})}}for(let a of rows){let label=a.name+' · '+a.state+' · '+a.agency_type+' · '+a.status;if(a.applicant===actor)el('p',label,mine);if(full&&founder){let r=el('div',label,all);r.className='line';el('p','Applicant ID: '+a.applicant,r);if(a.status==='pending')for(let approve of [true,false])button(approve?'Approve verified agency':'Deny',r,async()=>{if(!confirm(approve?'Confirm independent verification of agency and applicant authority?':'Deny this application?'))return;await query(db.rpc('rj_review_application',{a:a.id,approve}));await refresh()})}}}
async function dashboard(){if(rj520Leaving)return;const actor=user?.id,request=(dashboard.request||0)+1;dashboard.request=request;if(page==='qualificationReview')page='home';void refreshApprovalCounts();let id=current, m=members.find(x=>x.department_id===id&&rj520Active(x,depts));const valid=()=>!rj520Leaving&&dashboard.request===request&&user?.id===actor&&current===id;view();$('goMessages').hidden=true;$('goCalendar').hidden=true;$('messageCount').hidden=true;if($('newMessageCount'))$('newMessageCount').hidden=true;if($('replyCount'))$('replyCount').hidden=true;$('setupAssistant').hidden=true;$('stationControls').hidden=true;clear('stationControls');clear('tiles');clear('moduleList');clear('deptCode');clear('ranks');clear('types');clear('roster');$('deptTitle').textContent='';if(!m)return;let d=depts.find(x=>x.id===id);$('deptTitle').textContent=d.name;void rj519Load(id);let admin=m.role==='admin';view();let mods=await query(db.from('modules').select('*').eq('department_id',id));if(!valid())return;$('goMessages').hidden=false;$('goCalendar').hidden=!mods.some(x=>['training_calendar','district_calendar','attendance'].includes(x.module)&&x.enabled);void refreshMessageBell();let list=clear('moduleList'),tiles=clear('tiles');const groups=[['comms','Communications',['communications']],['calendar','Attendance',['attendance']],['personnel','Personnel & training',['personnel','training_records']],['equipment','Equipment & inventory',['inventory','expiration_tracking']],['field','Field Operations',['calls']],['operations','Apparatus & operations',['apparatus','inspections','maintenance','preplans']],['admin','Documents, reporting & analytics',['documents','reports','treasurer','minutes']]];const implemented=new Set(['training_calendar','training_records','attendance','personnel','district_calendar','inventory','apparatus','inspections','maintenance','communications','documents','reports','calls','treasurer','minutes']);const enabled=k=>mods.some(x=>x.module===k&&x.enabled);const target={};const showAnalytics=enabled('calls')&&can(id,'attendance');let analyticsGrid=null;for(const [g,title,keys] of groups){const visible=keys.filter(k=>implemented.has(k)&&enabled(k)&&(k!=='district_calendar'||!enabled('training_calendar')));if(g==='field'||g==='personnel'||visible.length||(g==='admin'&&showAnalytics)||(g==='comms'&&(can(id,'network')||(can(id,'station')&&enabled('calls'))))){const section=el('div','',tiles);section.className='tile-group';section.dataset.rj572Group=g;el('h3',title,section);const grid=el('div','',section);grid.className='tile-grid';if(g==='admin')analyticsGrid=grid;if(g==='field'){const permit=button('Burn Permits',grid,()=>openBurnPermits());permit.className='group-field';permit.dataset.group='field';permit.dataset.icon='permit';if(enabled('calls')&&can(id,'attendance')){const reportsTile=button('Fire Service Reports',grid,()=>rj528tOpen(id));reportsTile.className='group-field';reportsTile.dataset.group='field';reportsTile.dataset.icon='customerReports';}}if(g==='equipment'&&enabled('inventory')){const b=button('Communications & Electronics',grid,openElectronics);b.className='group-comms';b.dataset.group='comms';b.dataset.icon='communications';}if(g==='personnel'){const b=button('Member profile',grid,async()=>{page='memberProfile';view();window.scrollTo(0,0);await loadMemberProfile()});b.className='group-personnel';b.dataset.group='personnel';b.dataset.icon='profile';if(enabled('training_records')){const dev=button('Member development',grid,()=>rj576Open(id));dev.className='group-personnel';dev.dataset.group='personnel';dev.dataset.icon='development';}}if(g==='comms'&&can(id,'network')){const b=button('Officer Network',grid,openNetwork);b.className='group-comms';b.dataset.group='comms';b.dataset.icon='communications'}if(g==='comms'&&can(id,'station')&&enabled('calls')){const b=button('Station messaging',grid,()=>openStationMessaging());b.className='group-comms';b.dataset.group='comms';b.dataset.icon='communications'}for(const k of visible)target[k]=[grid,g]}}for(let [key,label] of Object.entries(labels)){let on=mods.some(x=>x.module===key&&x.enabled);if(target[key]){const tile=button((['training_calendar','district_calendar'].includes(key)?'Calendar':label),target[key][0],async()=>{if(key==='calls'){page=key;view();await loadCalls()}else if(['communications','documents','reports','treasurer','minutes'].includes(key)){page=key;view();await loadOfficeModule(key)}else if(key==='maintenance'){rj571Return=null;rj571MaintenanceState=null;page=key;view();await loadMaintenance()}else if(key==='apparatus'||key==='inspections'){rj571AppState=null;page=key;view();await loadApparatus()}else if(key==='inventory'){rj571Return=null;rj571CheckState=null;page='inventory';view();rj567Mode='departments';rj567Unit=null;inventorySection='all';await loadInventory()}else if(key==='attendance'){rj573AttendanceState.selected=null;page='attendance';view();await loadAttendance()}else if(key==='district_calendar'){page='training';view();await loadTraining()}else if(key==='training_calendar'||key==='training_records'){page=key==='training_calendar'?'training':'records';view();await loadTraining()}else if(key==='personnel'){page='personnel';view();await loadPersonnel()}else notice('Operational module is planned for a future release.')});tile.className='group-'+target[key][1];tile.dataset.group=target[key][1];tile.dataset.icon=key;}if(admin){let row=el('label','',list),c=document.createElement('input');c.type='checkbox';c.checked=on;row.append(c,document.createTextNode(label+(implemented.has(key)?'':' (planned)')));c.onchange=wrap(async()=>{try{await query(db.from('modules').upsert({department_id:id,module:key,enabled:c.checked}));await dashboard();}catch(e){c.checked=!c.checked;throw e}})}else if(on)el('div',label,list)}if(showAnalytics&&analyticsGrid){const analyticsTile=button('Incident Analytics',analyticsGrid,async()=>{if(current!==id||!can(id,'attendance'))return;page='analytics';view();window.scrollTo(0,0);await loadIncidentAnalytics();});analyticsTile.className='group-admin';analyticsTile.dataset.group='admin';analyticsTile.dataset.icon='analytics';}rj571DashboardQuick(tiles,id,enabled,valid);rj503CompactDashboard(tiles,id,enabled,valid);void eventAutoReminder(id,tiles);if(rj513Officer(id)){const command=button('Department Readiness & Action Center ›',tiles,()=>rj513Open(id));command.className='rj513-launch group-admin';tiles.prepend(command);}void rj505DashboardAlerts(id,tiles);if(!admin||page!=='admin')return;const reminderAdmin=el('div','',list);button('Automatic reminders',reminderAdmin,()=>rj512Settings(id,reminderAdmin));button('Training certificate branding',reminderAdmin,()=>rj575BrandDialog(id));const station= $('stationControls');station.hidden=false;el('h3','Station Dashboard',station);if(enabled('calls')){const b=button('Manage station displays',station,()=>stationAdmin(id,station));b.className='station-admin-button';el('p','Register shared screens, copy private links and publish station announcements.',station).className='muted';}else el('p','Enable Emergency Call Attendance to use station displays.',station);let codeBox=clear('deptCode');let codeInput=el('input','',codeBox);codeInput.value=d.code||'';codeInput.placeholder='Department code (e.g. WVFR)';codeInput.maxLength=12;button('Save department code',codeBox,async()=>{let c=codeInput.value.trim().toUpperCase();if(!/^[A-Z0-9-]{2,12}$/.test(c))throw Error('Use 2–12 letters, numbers or hyphens');await query(db.rpc('rj_set_department_code',{d:id,c}));await refresh()});button('Archive this department',codeBox,async()=>{if(prompt('This suspends access for everyone. Type ARCHIVE to confirm.')!=='ARCHIVE')return;await query(db.rpc('rj_archive_department',{d:id,a:true}));page='profile';await refresh()});let ranks=await query(db.from('ranks').select('*').eq('department_id',id).order('sort_order')),types=await query(db.from('cert_types').select('*').eq('department_id',id).order('name'));if(!valid())return;for(let [target,rows,table] of [['ranks',ranks,'ranks'],['types',types,'cert_types']]){let p=clear(target);for(let x of rows){let row=el('div',x.name+(x.archived?' (archived)':''),p);row.className='line';button('Rename',row,async()=>{let n=prompt('New name',x.name)?.trim();if(n){await query(db.from(table).update({name:n}).eq('id',x.id).eq('department_id',id));await dashboard()}});if(table==='ranks')button('Set order',row,async()=>{let n=prompt('Rank order (integer)',String(x.sort_order));if(n!==null&&n.trim()&&Number.isInteger(Number(n))){await query(db.from(table).update({sort_order:Number(n)}).eq('id',x.id).eq('department_id',id));await dashboard()}});button(x.archived?'Restore':'Archive',row,async()=>{await query(db.from(table).update({archived:!x.archived}).eq('id',x.id).eq('department_id',id));await dashboard()})}}let roster=await query(db.from('memberships').select('*,profiles(display_name)').eq('department_id',id));const managed=await rj511ManagedMap(id);if(!valid())return;let p=clear('roster');rj511AddControl(p,id,ranks);const directory=el('div','',p);rjMemberDirectory(directory,roster.map(x=>({...x,managed:managed.get(x.user_id),display_name:x.profiles?.display_name||x.user_id,rank_name:ranks.find(r=>r.id===x.rank_id)?.name||''})),`admin:${id}`,async(x,row)=>{
 const sections=[];
 if(x.managed)sections.push(['Contact & managed member details',host=>rj511EditControl(host,id,x,()=>dashboard())]);
 else if(x.status==='active')sections.push(['Prior managed member record',host=>rj539RegisteredContact(host,id,x)]);
 if(x.status==='active')sections.push(['Additional ranks / positions',host=>extraRankEditor(id,x,ranks,host)]);
 if(x.status==='active'||x.radio_id||x.radio_aliases?.length){const radio=personnelField(row,'Primary radio callsign',x.radio_id||'');radio.maxLength=24;const aliases=personnelField(row,'Additional radio callsigns (comma separated)',(x.radio_aliases||[]).join(', '));aliases.maxLength=500;aliases.placeholder='F1, P6';el('small','All assigned callsigns identify this same member in dispatch logs. Example: K5 primary and F1 additional.',row);button('Save radio callsigns',row,async()=>{if(current!==id||!row.isConnected)throw Error('Department changed');const values=aliases.value.split(',').map(v=>v.trim()).filter(Boolean);await query(db.rpc('rj541_set_radios',{d:id,u:x.user_id,p:radio.value.trim(),a:values}));await refresh();notice('Radio callsigns saved. Reopen an incident dispatch report to check matches.');});}
 if(x.user_id!==user.id){
  if(x.status==='active'&&x.role!=='admin'&&!x.managed)sections.push(['Delegated Permissions',host=>permissionEditor(id,x,host)]);
  sections.push(['Membership & primary rank',host=>{let role=el('select','',el('label','Account role',host));for(let r of ['member','admin'])el('option',r,role).value=r;role.value=x.role;if(x.managed){role.value='member';role.disabled=true;}let rank=el('select','',el('label','Primary rank',host));el('option','No rank',rank).value='';for(let r of ranks.filter(r=>!r.archived||r.id===x.rank_id))el('option',r.name,rank).value=r.id;rank.value=x.rank_id||'';for(let [label,status] of [[x.status==='pending'?'Approve and activate':'Save membership','active'],['Deny','denied'],['Remove member','revoked']])button(status==='active'&&x.status==='revoked'?'Restore membership':label,host,async()=>{if(status==='revoked'&&!confirm('Remove this member? Historical records will remain.'))return;if(status==='active'&&x.status==='pending'&&!x.managed){const matched=await query(db.rpc('rj539_managed_matches',{d:id,v:x.user_id}));if(matched.length)throw Error('This email matches an existing department-managed profile: '+matched.map(m=>m.display_name).join(', ')+'. Open that managed profile and select Convert to registered member instead.');}await query(db.rpc('set_membership',{d:id,u:x.user_id,s:status,r:role.value,rank:rank.value||null}));await dashboard()});}]);
  if(x.status==='active'&&enabled('personnel'))sections.push(...rj564MemberSections(id,x,false,true));
 }
 if(sections.length)rj564Menu(row,sections);
},true);await renderDepartmentSetup(id,d,mods,ranks,types,roster)}
async function session(){
 if(recoveryPending||rj520Leaving)return;
 const result=await query(db.auth.getSession());if(rj520Leaving||recoveryPending)return;
 const next=result.session?.user;if(user&&next?.id!==user.id){rj520Reload();return;}
 user=next;$('app').hidden=true;$('rj522Footer').hidden=true;$('login').hidden=!!user;
 if(!user)return;
 try{await refresh();}catch(e){if(!rj520Leaving){$('login').hidden=false;$('app').hidden=true;notice('Unable to load account data. Sign in again or reload ReadyJake.');}return;}
 if(rj520Leaving||recoveryPending||user?.id!==next.id)return;$('app').hidden=false;$('rj522Footer').hidden=false;void refreshMessageBell();void refreshApprovalCounts();void updatePushUI();void rj551CheckContact();
 try{if(!await rj572OfferApparatus()){await offerCheckin();await offerCallQR();}}catch{notice('Attendance QR unavailable. Refresh or ask an officer to record attendance.');}
}

// RC574 | Public operational weather, isolated from emergency dispatch and department records.
const rj574VT='https://anrmaps.vermont.gov/websites/firedanger/VermontFireDanger.jpg';
const rj574NWS='https://api.weather.gov';
const rj574Cache=new Map();
const rj574Pending=new Map();
const rj574State={scope:'',config:null,configAt:0,configBusy:false,weather:null,weatherAt:0,weatherBusy:false,seq:0};
function rj574Point(c){
 const a=Number(c?.latitude),b=Number(c?.longitude);
 if(c?.latitude==null||c?.longitude==null||!Number.isFinite(a)||!Number.isFinite(b)||Math.abs(a)>90||Math.abs(b)>180)return null;
 return a.toFixed(4)+','+b.toFixed(4);
}
function rj574GovImage(raw){try{const u=new URL(raw);return u.protocol==='https:'&&u.hostname.endsWith('.gov')&&!u.username&&!u.password?u.href:null;}catch{return null;}}
function rj574NwsURL(raw){const u=new URL(raw,rj574NWS);if(u.origin!==rj574NWS||u.username||u.password)throw Error('Invalid NWS endpoint');return u.href;}
async function rj574Fetch(raw,ttl=120000){
 const url=rj574NwsURL(raw),cached=rj574Cache.get(url);
 if(cached&&Date.now()-cached.at<ttl)return cached.value;
 if(rj574Pending.has(url))return rj574Pending.get(url);
 const task=(async()=>{const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),12000);
 try{
  const r=await fetch(url,{signal:ac.signal,headers:{Accept:'application/geo+json'},credentials:'omit',referrerPolicy:'no-referrer',cache:'no-cache'});
  if(!r.ok)throw Error('NWS HTTP '+r.status);
  const value=await r.json();if(!value||typeof value!=='object')throw Error('Invalid NWS response');
  rj574Cache.set(url,{at:Date.now(),value});if(rj574Cache.size>120)rj574Cache.delete(rj574Cache.keys().next().value);return value;
 }finally{clearTimeout(timer);}
 })();rj574Pending.set(url,task);try{return await task;}finally{rj574Pending.delete(url);}
}
function rj574Alerts(data,now=Date.now()){
 if(!Array.isArray(data?.features))throw Error('Alert feed unavailable');
 return data.features.map(f=>({id:String(f.id||f.properties?.id||''),...f.properties})).filter(a=>a.id&&a.status==='Actual'&&a.messageType!=='Cancel'&&Number.isFinite(Date.parse(a.expires))&&Date.parse(a.expires)>now&&(!a.ends||Date.parse(a.ends)>now))
 .sort((a,b)=>rj574Severity(b)-rj574Severity(a)||Date.parse(b.sent)-Date.parse(a.sent));
}
function rj574Severity(a){return a.severity==='Extreme'?4:a.severity==='Severe'?3:a.severity==='Moderate'?2:1;}
function rj574Temp(q){if(q?.value==null||!Number.isFinite(q.value))return '—';return Math.round(q.unitCode?.endsWith('degC')?q.value*1.8+32:q.value)+'°F';}
function rj574Wind(q){if(q?.value==null||!Number.isFinite(q.value))return '—';const u=q.unitCode||'';const mph=u.endsWith('km_h-1')?q.value/1.609344:u.endsWith('m_s-1')?q.value*2.23694:u.endsWith('kn')?q.value*1.15078:null;return mph===null?'—':Math.round(mph)+' mph';}
function rj574Dir(q){return q?.value==null||!Number.isFinite(q.value)?'—': ['N','NE','E','SE','S','SW','W','NW'][Math.round(((q.value%360+360)%360)/45)%8];}
function rj574Percent(q){return q?.value==null||!Number.isFinite(q.value)?'—':Math.round(q.value)+'%';}
function rj574Time(t){return Number.isFinite(Date.parse(t))?new Date(t).toLocaleString():'Unknown';}
function rj574Season(now=new Date()){const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',month:'numeric',day:'numeric'}).formatToParts(now);const m=+parts.find(x=>x.type==='month').value,d=+parts.find(x=>x.type==='day').value;return m>3&&m<=11||m===3&&d>=20;}
async function rj574Observation(points){
 const stations=await rj574Fetch(points.observationStations,3600000);
 if(!Array.isArray(stations.features))throw Error('No station list');
 for(const f of stations.features.slice(0,3)){
  try{const station=f.properties?.stationIdentifier;if(!/^[A-Z0-9]{3,12}$/.test(station||''))continue;
   const o=(await rj574Fetch('/stations/'+station+'/observations/latest',300000)).properties;
   if(o&&Number.isFinite(Date.parse(o.timestamp))&&Date.now()-Date.parse(o.timestamp)<7200000&&Date.parse(o.timestamp)<=Date.now()+300000)return {...o,station,name:f.properties?.name||station};
  }catch{}
 }throw Error('No recent station observations');
}
async function rj574Weather(c){
 const point=rj574Point(c);if(!point)throw Error('Weather location is not configured.');
 const alerts=rj574Fetch('/alerts/active?point='+point,120000).then(x=>rj574Alerts(x));
 const p=rj574Fetch('/points/'+point,3600000).then(x=>{if(!x.properties)throw Error('NWS location unavailable');return x.properties;});
 const [a,o,f,h]=await Promise.allSettled([alerts,p.then(rj574Observation),p.then(x=>rj574Fetch(x.forecast,900000)).then(x=>x.properties),p.then(x=>rj574Fetch(x.forecastHourly,900000)).then(x=>x.properties)]);
 const val=x=>x.status==='fulfilled'?x.value:null;
 return {alerts:val(a),observation:val(o),forecast:val(f),hourly:val(h),at:Date.now()};
}
function rj574Link(host,label,url){const a=el('a',label,host);a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.className='rj574-link';return a;}
function rj574Metric(grid,label,value){const box=el('div','',grid);el('small',label,box);el('strong',value,box);}
function rj574AlertText(a){return a.event||a.headline||'NWS alert';}
function rj574Active(w){return w&&Date.now()-w.at<360000&&navigator.onLine!==false?w:null;}
function rj574RenderAlerts(host,w,compact=false){
 host.replaceChildren();const a=rj574Active(w)?.alerts;
 if(!Array.isArray(a)){el('p','NWS alert status unavailable — check official sources.',host).className='rj574-muted';return;}
 const active=a.filter(x=>Date.parse(x.expires)>Date.now()&&(!x.ends||Date.parse(x.ends)>Date.now()));
 if(!active.length){el('p','No active NWS alerts reported for this point.',host).className='rj574-muted';return;}
 for(const x of compact?active.slice(0,3):active){
  const row=el(compact?'div':'details','',host);row.className='rj574-warning';row.dataset.severity=x.severity||'Unknown';
  el(compact?'strong':'summary',rj574AlertText(x),row);
  if(!compact){el('p',x.headline||'',row);el('small','Severity: '+(x.severity||'Unknown')+' · Expires '+rj574Time(x.expires),row);el('p',x.areaDesc||'',row);if(x.description)el('p',x.description,row).className='rj574-advisory';if(x.instruction)el('p',x.instruction,row).className='rj574-advisory';}
 }if(compact&&active.length>3)el('small','+'+(active.length-3)+' more alerts',host);
}
function rj574ObservationView(host,w){
 const o=rj574Active(w)?.observation;
 if(!o||Date.now()-Date.parse(o.timestamp)>=7200000){el('p','Recent station observations unavailable.',host);return;}
 const grid=el('div','',host);grid.className='rj574-metrics';
 rj574Metric(grid,'Temperature',rj574Temp(o.temperature));rj574Metric(grid,'Wind',rj574Dir(o.windDirection)+' '+rj574Wind(o.windSpeed));rj574Metric(grid,'Gusts',rj574Wind(o.windGust));rj574Metric(grid,'Humidity',rj574Percent(o.relativeHumidity));rj574Metric(grid,'Dew point',rj574Temp(o.dewpoint));
 el('small','NWS · '+o.name+' ('+o.station+') · Observed '+rj574Time(o.timestamp),host);
}
function rj574Map(host,c){
 const url=rj574GovImage(c.fire_map_url);if(!url)return;
 const box=el('section','',host);box.className='rj574-card';
 el('h3',url===rj574VT?'Vermont fire danger':'Regional fire danger',box);
 if(url===rj574VT){el('p',rj574Season()?'Normally updated at 8 AM Eastern during fire season. Verify the date printed on the map.':'Outside the usual Vermont fire forecasting season (Mar 20–Nov 30). Map may be historical; verify publication date.',box).className='rj574-muted';rj574Link(box,'Official Vermont fire danger status','https://fpr.vermont.gov/forest/wildland-fire/monitoring-fire-danger');}
 const status=el('small','Loading official map…',box);const img=el('img','',box);img.alt='Official regional fire danger map; verify publication date';img.referrerPolicy='no-referrer';img.loading='lazy';img.className='rj574-map';
 img.onload=()=>{status.textContent='Image retrieved '+new Date().toLocaleString()+' · not a publication date.';};img.onerror=()=>{status.textContent='Map unavailable; use the official link.';img.hidden=true;};
 img.dataset.base=url;rj574MapRefresh(img);
 rj574Link(box,'Open original fire danger map',url);
}
function rj574MapRefresh(img){const slot=String(Math.floor(Date.now()/900000));if(img.dataset.slot===slot)return;img.dataset.slot=slot;img.hidden=false;const u=new URL(img.dataset.base);u.searchParams.set('rj_refresh',slot);img.src=u.href;}
function rj574Forecast(host,w,kind){
 for(const [key,name,source,max] of [['hourly','Hourly forecast',w?.hourly,12],['weekly','Seven-day forecast',w?.forecast,14]]){
  if(key!==kind)continue;
  const box=el('section','',host);box.className='rj574-card';el('h3',name,box);
  const periods=rj574Active(w)&&Array.isArray(source?.periods)?source.periods.filter(p=>Date.parse(p.endTime)>Date.now()).slice(0,max):[];
  if(!periods.length){el('p','Forecast unavailable.',box);continue;}
  el('small','NWS forecast · '+rj574Time(source.updated||source.generatedAt),box);
  for(const p of periods){const line=el('div','',box);line.className='rj574-period';el('strong',(name.startsWith('Hourly')?new Date(p.startTime).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}):p.name)+' · '+p.temperature+'°'+p.temperatureUnit,line);el('p',(p.shortForecast||'')+' · Wind '+(p.windDirection||'')+' '+(p.windSpeed||'—')+(p.probabilityOfPrecipitation?.value!=null?' · Precip '+p.probabilityOfPrecipitation.value+'%':''),line);if(!name.startsWith('Hourly')&&p.detailedForecast)el('small',p.detailedForecast,line);}
 }
}
function rj574Allowed(){return !!(user&&current&&!rj520Leaving&&members.some(m=>m.department_id===current&&rj520Active(m,depts)));}
function rj574Scope(){return rj574Allowed()?user.id+'|'+current:'';}
function rj574Reset(){const s=rj574State;Object.assign(s,{scope:'',config:null,configAt:0,configBusy:false,weather:null,weatherAt:0,weatherBusy:false,seq:s.seq+1});for(const id of ['rj574Alert','rj574Page','goWeather']){const x=$(id);if(x){x.hidden=true;if(id!=='goWeather')x.replaceChildren();if(id==='rj574Page'){delete x.rj583Menu;if(x.rj583Entry?.scope!==rj574Scope())delete x.rj583Entry;}}}}
function rj574Open(section=null){
 if(!rj574Allowed())return;
 const full=$('rj574Page');full.rj583Entry={scope:rj574Scope(),section};
 page='weather';view();window.scrollTo(0,0);
}
function rj574Admin(){return members.some(m=>m.department_id===current&&rj520Active(m,depts)&&m.role==='admin');}
function rj574Settings(host,c){
 const d=current,scope=rj574Scope(),box=el('section','',host);box.className='rj574-card';el('h3','Department weather settings',box);
 const check=(label,value)=>{const l=el('label',label,box),x=el('input','',l);x.type='checkbox';x.checked=value;return x;};
 const enabled=check('Enable weather module',!!c?.enabled),station=check('Show weather on station displays',c?.station_display!==false);
 const dep=depts.find(x=>x.id===d),vt=/^(VT|Vermont)$/i.test(dep?.state||'');
 const lat=personnelField(box,'Station / service area latitude',c?.latitude??'','number'),lon=personnelField(box,'Station / service area longitude',c?.longitude??'','number');lat.step=lon.step='0.0001';lat.min=-90;lat.max=90;lon.min=-180;lon.max=180;
 const map=personnelField(box,'Official .gov fire danger map image URL (optional)',c?.fire_map_url??(vt?rj574VT:''));map.maxLength=500;
 const p1=personnelField(box,'Weather Underground station ID 1 (link only)',c?.pws_station_1||''),p2=personnelField(box,'Weather Underground station ID 2 (link only)',c?.pws_station_2||'');p1.maxLength=p2.maxLength=24;
 el('small','Use public station or town coordinates, not a member’s location. NWS coverage is US-only. Personal weather station IDs are links, not live feeds.',box);
 const feedback=el('p','',box);feedback.setAttribute('role','status');
 button('Save weather settings',box,async()=>{
  if(rj574Scope()!==scope||!rj574Admin())return;
  if(lat.value.trim()===''||lon.value.trim()===''||!rj574Point({latitude:lat.value,longitude:lon.value}))throw Error('Enter valid latitude and longitude.');
  const ids=[p1,p2].map(x=>x.value.trim().toUpperCase());if(ids.some(x=>x&&!/^[A-Z0-9]{3,24}$/.test(x)))throw Error('Invalid Weather Underground station ID.');
  const raw=map.value.trim(),url=raw?rj574GovImage(raw):null;if(raw&&!url)throw Error('Enter a secure .gov map image URL.');
  const row={department_id:d,enabled:enabled.checked,latitude:Number(lat.value),longitude:Number(lon.value),station_display:station.checked,fire_map_url:url,pws_station_1:ids[0]||null,pws_station_2:ids[1]||null};
  feedback.textContent='Saving…';await query(db.from('rj574_weather_settings').upsert(row));if(rj574Scope()!==scope)return;
  rj574Reset();rj574View();notice('Weather settings saved.');
 });
}
function rj574NotifyKey(){return 'rj574.weather.phone.'+rj574Scope();}
function rj574ReadLocal(k){try{return localStorage.getItem(k);}catch{return null;}}
function rj574WriteLocal(k,v){try{localStorage.setItem(k,v);return true;}catch{return false;}}
async function rj574Phone(w){
 const scope=rj574Scope(),active=rj574Active(w);if(!scope||!rj574State.config?.enabled||!active?.alerts||rj574ReadLocal(rj574NotifyKey())!=='yes'||typeof Notification==='undefined'||Notification.permission!=='granted'||!navigator.serviceWorker)return;
 const unseenKey='rj574.weather.seen.'+scope;let seen={};try{seen=JSON.parse(rj574ReadLocal(unseenKey)||'{}')||{};}catch{}for(const k of Object.keys(seen))if(seen[k]<Date.now())delete seen[k];
 const alerts=active.alerts.filter(a=>Date.parse(a.expires)>Date.now()&&!seen[a.id]);if(!alerts.length)return;const registration=await navigator.serviceWorker.getRegistration();if(!registration||scope!==rj574Scope())return;
 for(const a of alerts){if(scope!==rj574Scope())return;await registration.showNotification('ReadyJake — NWS weather alert',{body:rj574AlertText(a)+' · Open ReadyJake for details',tag:'rj574-weather-'+a.id,data:{category:'weather'},icon:'icon-192.png'});seen[a.id]=Date.parse(a.expires);rj574WriteLocal(unseenKey,JSON.stringify(seen));}
}
function rj574PhoneControl(host){
 const box=el('section','',host);box.className='rj574-card';el('h3','Weather notifications',box);
 el('small','In-app warnings are automatic. Device notifications here work only while ReadyJake is running and polling; they are not background push or a replacement for official emergency alerts.',box);
 const b=button(rj574ReadLocal(rj574NotifyKey())==='yes'?'Turn off device weather alerts':'Enable device weather alerts',box,async()=>{
  if(rj574ReadLocal(rj574NotifyKey())==='yes'){rj574WriteLocal(rj574NotifyKey(),'no');b.textContent='Enable device weather alerts';return;}
  if(typeof Notification==='undefined'||!navigator.serviceWorker)throw Error('Device notifications unavailable on this browser. On iPhone use the installed Home Screen app.');
  if(await Notification.requestPermission()!=='granted')throw Error('Weather notification permission was not granted.');
  if(!rj574WriteLocal(rj574NotifyKey(),'yes'))throw Error('This browser could not save the notification preference.');
  b.textContent='Turn off device weather alerts';void rj574Phone(rj574State.weather).catch(()=>{});
 });
}
function rj574Paint(){
 const s=rj574State;if(s.scope!==rj574Scope()||!s.scope)return;const c=s.config,w=rj574Active(s.weather),enabled=!!c?.enabled;
 const strip=$('rj574Alert'),nav=$('goWeather'),full=$('rj574Page');
 nav.toggleAttribute('aria-current',page==='weather');
 nav.hidden=!enabled&&!rj574Admin();nav.textContent='Weather';strip.hidden=!enabled;full.hidden=page!=='weather';
 if(enabled){
  const alerts=w?.alerts?.filter(x=>Date.parse(x.expires)>Date.now()&&(!x.ends||Date.parse(x.ends)>Date.now()));
  const label=Array.isArray(alerts)?alerts.length?alerts.length+' NWS alert'+(alerts.length===1?'':'s')+' · '+rj574AlertText(alerts[0]):'No active NWS alerts reported':'Weather alert status unavailable';
  if(strip.textContent!==label){strip.replaceChildren();button(label,strip,()=>rj574Open('alerts')).className='rj574-alert-button';}
  strip.dataset.tone=alerts?.length?(rj574Severity(alerts[0])>=3?'danger':'warning'):'neutral';
 }
 if(full.hidden)return;
 // The menu and static settings keep their DOM during polling; only live
 // weather sections are repainted. Department changes discard old panels.
 let menu=full.rj583Menu;
 const admin=rj574Admin(),signature=JSON.stringify([c,!!s.configAt,admin]);
 if(!menu||menu.shell.parentNode!==full||full.dataset.scope!==s.scope||full.dataset.config!==signature){
  const old=menu?.shell.parentNode===full&&full.dataset.scope===s.scope?menu.active:null;
  full.replaceChildren();full.dataset.scope=s.scope;full.dataset.config=signature;el('h2','Weather & fire danger',full);
  if(!c)el('p',s.configAt?'No weather settings available. Configure department weather settings below if authorized.':'Checking department settings…',full);
  const ids=[c?.pws_station_1,c?.pws_station_2].filter(id=>/^[A-Z0-9]{3,24}$/.test(id||''));
  const sections=[];
  if(enabled){
   sections.push(['observations','Current observations'],['alerts','NWS weather alerts'],['hourly','Hourly forecast'],['weekly','Seven-day forecast'],['radar','Radar & official links']);
   if(rj574GovImage(c.fire_map_url))sections.push(['fire','Fire danger map']);
   if(ids.length)sections.push(['stations','Local weather stations']);
   sections.push(['notifications','Weather notifications']);
  }
  if(admin)sections.push(['settings','Department weather settings']);
  if(enabled)sections.push(['refresh','Refresh weather',()=>rj574Refresh(true)]);
  menu=rj581SectionMenu(full,sections,'‹ Weather menu');full.rj583Menu=menu;
  menu.shell.querySelector('.rj-section-menu').setAttribute('aria-label','Weather sections');
  const p=menu.panels;
  if(enabled){
   menu.buttons.refresh.textContent='Refresh weather';
   const radar=el('section','',p.radar);radar.className='rj574-card';el('h3','Radar & official links',radar);el('small','Operational information only. NWS warnings and official local guidance take precedence.',radar);rj574Link(radar,'NWS radar','https://radar.weather.gov/');rj574Link(radar,'NWS alerts','https://www.weather.gov/alerts');
   if(p.fire)rj574Map(p.fire,c);
   if(p.stations){const box=el('section','',p.stations);box.className='rj574-card';el('h3','Local personal weather stations',box);el('small','Open Weather Underground for readings; live API access is not configured.',box);for(const id of ids)rj574Link(box,id,'https://www.wunderground.com/dashboard/pws/'+id);}
   rj574PhoneControl(p.notifications);
  }
  if(p.settings)rj574Settings(p.settings,c);
  if(old&&p[old])menu.show(old,false);
 }
 const entry=full.rj583Entry;
 if(entry){
  if(entry.scope!==s.scope)full.rj583Entry=null;
  else if(!entry.section||menu.panels[entry.section]||s.configAt){menu.show(menu.panels[entry.section]?entry.section:null,false);full.rj583Entry=null;}
 }
 if(!enabled)return;
 for(const img of full.querySelectorAll('.rj574-map'))rj574MapRefresh(img);
 const key=JSON.stringify([w,w?.alerts?.filter(x=>Date.parse(x.expires)>Date.now()&&(!x.ends||Date.parse(x.ends)>Date.now())),w?.observation&&Date.now()-Date.parse(w.observation.timestamp)<7200000,w?.hourly?.periods?.filter(x=>Date.parse(x.endTime)>Date.now()).map(x=>x.startTime),w?.forecast?.periods?.filter(x=>Date.parse(x.endTime)>Date.now()).map(x=>x.startTime)]);
 if(menu.liveKey===key)return;menu.liveKey=key;
 const p=menu.panels;
 p.alerts.replaceChildren();const a=el('section','',p.alerts);a.className='rj574-card';el('h3','NWS weather alerts',a);rj574RenderAlerts(a,w);if(w)el('small','Feed checked '+rj574Time(new Date(w.at).toISOString()),a);el('small','Operational information only. NWS warnings and official local guidance take precedence.',a);rj574Link(a,'Official NWS alerts','https://www.weather.gov/alerts');
 p.observations.replaceChildren();const o=el('section','',p.observations);o.className='rj574-card';el('h3','Current observations',o);rj574ObservationView(o,w);
 for(const kind of ['hourly','weekly']){p[kind].replaceChildren();rj574Forecast(p[kind],w,kind);}

}
async function rj574Refresh(force=false){
 const s=rj574State,scope=rj574Scope();if(!scope)return;
 if(s.scope!==scope){rj574Reset();s.scope=scope;}
 const seq=s.seq,valid=()=>s.seq===seq&&rj574Scope()===scope;
 if(!s.configBusy&&(force||Date.now()-s.configAt>300000)){
  s.configBusy=true;try{const result=await rj520Timed(signal=>query(rj520Signal(db.from('rj574_weather_settings').select('*').eq('department_id',current).maybeSingle(),signal)));if(!valid())return;if(rj574Point(s.config)!==rj574Point(result)||!!s.config?.enabled!==!!result?.enabled){s.weather=null;s.weatherAt=0;}s.config=result;s.configAt=Date.now();}
  catch{if(!valid())return;s.config=null;s.weather=null;s.weatherAt=0;s.configAt=Date.now();}finally{if(valid())s.configBusy=false;}
 }
 if(!valid())return;rj574Paint();
 if(!s.config?.enabled||s.weatherBusy||!force&&Date.now()-s.weatherAt<120000)return;
 s.weatherBusy=true;s.weatherAt=Date.now();const point=rj574Point(s.config);
 try{const weather=await rj574Weather(s.config);if(!valid()||point!==rj574Point(s.config))return;s.weather=weather;rj574Paint();void rj574Phone(weather).catch(()=>{});}
 catch{if(valid()){s.weather=null;rj574Paint();}}finally{if(valid())s.weatherBusy=false;}
}
function rj574View(){
 const scope=rj574Scope();if(!scope){rj574Reset();return;}
 if(rj574State.scope!==scope){rj574Reset();rj574State.scope=scope;}
 $('goWeather').hidden=!rj574Admin()&&!rj574State.config?.enabled;
 if(page!=='weather'){const full=$('rj574Page');full.hidden=true;full.replaceChildren();delete full.rj583Menu;delete full.rj583Entry;}
 rj574Paint();void rj574Refresh();
}
function rj574Station(host,stationDB,secret,valid){
 let config=null,busy=false,last=0,seq=0;
 const clear=()=>{seq++;busy=false;last=0;config=null;host.hidden=true;host.replaceChildren();};
 async function refresh(){if(!valid()||busy||Date.now()-last<120000)return;busy=true;last=Date.now();const ticket=seq;
  try{config=await rj520Timed(signal=>query(rj520Signal(stationDB.rpc('rj574_station_weather',{s:secret}),signal)));if(ticket!==seq||!valid())return;
   if(!config?.enabled){host.hidden=true;host.replaceChildren();return;}
   const w=await rj574Weather(config);if(ticket!==seq||!valid())return;
   host.hidden=false;host.replaceChildren();el('h2','Weather & fire danger',host);rj574RenderAlerts(host,w,true);rj574ObservationView(host,w);const url=rj574GovImage(config.fire_map_url);if(url){rj574Link(host,'Official fire danger map',url);if(url===rj574VT&&!rj574Season())el('small','Vermont forecast normally suspended in winter.',host);}
  }catch{if(ticket===seq&&valid()){host.hidden=!config?.enabled;host.replaceChildren();if(config?.enabled)el('p','Weather data unavailable — check official sources.',host);}}
  finally{if(ticket===seq)busy=false;}
 }
 const tick=()=>{if(!valid())return;if(last&&Date.now()-last>360000){host.replaceChildren();el('p','Weather status out of date.',host);}void refresh();};
 return {clear,tick};
}
$('goWeather').onclick=wrap(rj574Open);
setInterval(()=>{if(!document.hidden&&rj574Allowed()){rj574Paint();void rj574Refresh();}},30000);
window.addEventListener('online',()=>{if(rj574Allowed())void rj574Refresh(true);});
window.addEventListener('offline',()=>{if(rj574Allowed())rj574Paint();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&rj574Allowed())void rj574Refresh();});
if('serviceWorker' in navigator&&!location.hash.startsWith('#station='))navigator.serviceWorker.addEventListener('message',e=>{if(e.data?.type==='rj574_weather'&&rj574Allowed())rj574Open('alerts');});

// RC575 — officer-issued event certificates; snapshots are created and authorized server-side.
function rj575Error(e){return ['PGRST202','42883','42P01'].includes(e?.code)?'Training certificate setup required. Run RC575.sql and reopen.':e?.message||String(e);}
function rj575Id(c){return 'RJ-'+String(c.id||'').toUpperCase();}
function rj575Clean(x){return String(x??'').replace(/[\r\n\t]+/g,' ').replace(/\s+/g,' ').trim();}
function rj575Date(day){const d=new Date(String(day)+'T12:00:00');return Number.isNaN(+d)?String(day||''):d.toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'});}
function rj575Wrap(ctx,value,width){const lines=[];let line='';for(const word of rj575Clean(value).split(' ')){if(!word)continue;const candidate=line?line+' '+word:word;if(ctx.measureText(candidate).width<=width){line=candidate;continue;}if(line){lines.push(line);line='';}for(const ch of word){if(line&&ctx.measureText(line+ch).width>width){lines.push(line);line='';}line+=ch;}}if(line)lines.push(line);return lines.length?lines:[''];}
function rj575Fit(ctx,value,x,center,width,preferred,min,maxLines,font,color){
 let size=preferred,lines=[];for(;size>=min;size-=1){ctx.font=font.replace('SIZE',size);lines=rj575Wrap(ctx,value,width);if(lines.length<=maxLines)break;}
 if(size<min){size=min;ctx.font=font.replace('SIZE',size);lines=rj575Wrap(ctx,value,width);}
 const lead=size*1.12;if(lines.length>maxLines)throw Error('Certificate text is too long to fit. Review the training title or profile name.');
 ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';for(let i=0;i<lines.length;i++)ctx.fillText(lines[i],x,center+(i-(lines.length-1)/2)*lead);
}
function rj575Image(src){return new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(Error('Certificate logo failed to decode.'));image.src=src;});}
function rj575Canvas(){const c=document.createElement('canvas');c.width=2376;c.height=1836;const ctx=c.getContext('2d');if(!ctx)throw Error('Certificate rendering is unavailable on this device.');ctx.scale(3,3);ctx.fillStyle='#fff';ctx.fillRect(0,0,792,612);ctx.strokeStyle='#a3212a';ctx.lineWidth=2.5;ctx.strokeRect(20,20,752,572);ctx.strokeStyle='#bc9555';ctx.lineWidth=.8;ctx.strokeRect(26,26,740,560);ctx.strokeStyle='#222';ctx.lineWidth=.5;ctx.strokeRect(30,30,732,552);ctx.textAlign='center';ctx.textBaseline='middle';return {c,ctx};}
function rj575Line(ctx,text,x,y,size,color='#262626',font='Arial'){ctx.fillStyle=color;ctx.font=size+'px '+font;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,x,y);}
function rj575Rule(ctx,x1,y,x2){ctx.strokeStyle='#b79762';ctx.lineWidth=.65;ctx.beginPath();ctx.moveTo(x1,y);ctx.lineTo(x2,y);ctx.stroke();}
function rj575Blob(canvas){return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('PDF image encoding failed.')),'image/jpeg',.94));}
async function rj575PDF(cert,logo){
 if(cert.revoked_at||!cert.id)throw Error('Certificate revoked or unavailable.');
 const pages=[],{c,ctx}=rj575Canvas();let img=null;
 if(logo){if(!/^[A-Za-z0-9+/]+={0,2}$/.test(logo)||logo.length>240000)throw Error('Invalid certificate logo');img=await rj575Image('data:image/jpeg;base64,'+logo);}
 if(img){const w=110*img.width/Math.max(img.width,img.height),h=110*img.height/Math.max(img.width,img.height);ctx.drawImage(img,396-w/2,38+(110-h)/2,w,h);}
 rj575Fit(ctx,cert.department_name,396,155,670,21,13,2,'bold SIZEpx Georgia','#252525');
 rj575Rule(ctx,110,177,682);
 rj575Fit(ctx,'CERTIFICATE OF TRAINING COMPLETION',396,199,680,30,18,1,'bold SIZEpx Georgia','#9e2027');
 rj575Line(ctx,'This certifies that',396,234,13,'#555');
 rj575Fit(ctx,cert.participant_name,396,265,670,34,16,2,'bold SIZEpx Georgia','#222');
 rj575Line(ctx,'has completed the verified training event',396,301,13,'#555');
 rj575Fit(ctx,cert.title,396,344,660,28,13,3,'bold SIZEpx Georgia','#262626');
 rj575Rule(ctx,154,386,638);
 rj575Fit(ctx,rj575Date(cert.training_day)+'  •  '+durationText(cert.minutes)+' verified training',396,406,650,17,12,2,'bold SIZEpx Arial','#9e2027');
 const topics=Array.isArray(cert.topics)?cert.topics:[];
 if(topics.length)rj575Line(ctx,'Verified topic breakdown accompanies this certificate.',396,435,12,'#555');
 rj575Rule(ctx,77,502,362);rj575Rule(ctx,430,502,715);
 rj575Fit(ctx,cert.instructor,219,480,280,16,10,2,'bold SIZEpx Georgia','#222');
 rj575Fit(ctx,cert.issuer_name,573,480,280,16,10,2,'bold SIZEpx Georgia','#222');
 rj575Line(ctx,'Training instructor',219,515,11,'#555');rj575Line(ctx,'Authorizing officer · issued electronically',573,515,10,'#555');
 rj575Line(ctx,rj575Id(cert),396,545,10,'#555');
 rj575Line(ctx,'Issued '+rj575Date(String(cert.issued_at).slice(0,10))+' UTC  •  ReadyJake',396,562,10,'#555');
 pages.push(await rj575Blob(c));c.width=c.height=1;
 // Full verified topic allocations are printed separately to preserve the certificate layout.
 for(let at=0;at<topics.length;at+=8){
  const {c,ctx}=rj575Canvas();rj575Fit(ctx,cert.department_name,396,58,680,18,12,2,'bold SIZEpx Georgia','#252525');
  rj575Line(ctx,'VERIFIED TRAINING TOPICS',396,88,24,'#9e2027','Georgia');rj575Fit(ctx,cert.participant_name+' — '+cert.title,396,118,670,15,10,2,'SIZEpx Arial','#222');rj575Rule(ctx,62,140,730);
  let y=160;for(const t of topics.slice(at,at+8)){
   const title=rj575Clean(t.title),ins=rj575Clean(t.instructor);
   ctx.textAlign='left';ctx.textBaseline='top';ctx.fillStyle='#222';let size=13,lines;
   do{ctx.font='bold '+size+'px Arial';lines=rj575Wrap(ctx,title,510);if(lines.length<=2)break;size--;}while(size>=9);
   for(const [i,line] of lines.entries())ctx.fillText(line,64,y+i*14);
   ctx.font='12px Arial';ctx.fillStyle='#9e2027';ctx.textAlign='right';ctx.fillText(durationText(t.minutes),728,y);
   if(ins){ctx.font='10px Arial';ctx.fillStyle='#555';ctx.textAlign='left';const il=rj575Wrap(ctx,'Instructor: '+ins,650);ctx.fillText(il.join(' '),64,y+30,650);}
   rj575Rule(ctx,64,y+46,728);y+=49;
  }
  const sum=topics.reduce((a,t)=>a+Number(t.minutes||0),0);
  rj575Line(ctx,'Allocated topics: '+durationText(sum)+' · Verified total: '+durationText(cert.minutes),396,558,10,'#444');
  rj575Line(ctx,rj575Id(cert)+' · Topic page '+(Math.floor(at/8)+1)+' of '+Math.ceil(topics.length/8),396,572,9,'#555');
  pages.push(await rj575Blob(c));c.width=c.height=1;
 }
 return rj575PDFImages(pages);
}
async function rj575PDFImages(images){
 const enc=new TextEncoder(),parts=[],offsets=[0];let length=0;
 const write=v=>{const b=typeof v==='string'?enc.encode(v):v;parts.push(b);length+=b.byteLength;};
 const obj=(n,body)=>{offsets[n]=length;write(n+' 0 obj\n');write(body);write('\nendobj\n');};
 write('%PDF-1.4\n');obj(1,'<< /Type /Catalog /Pages 2 0 R >>');obj(2,'<< /Type /Pages /Count '+images.length+' /Kids ['+images.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>');
 for(let i=0;i<images.length;i++){
  const page=3+i*3,content=page+1,img=page+2,b=new Uint8Array(await images[i].arrayBuffer()),cmd='q 792 0 0 612 0 0 cm /Im0 Do Q\n';
  obj(page,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 792 612] /Resources << /XObject << /Im0 '+img+' 0 R >> >> /Contents '+content+' 0 R >>');
  obj(content,'<< /Length '+enc.encode(cmd).length+' >>\nstream\n'+cmd+'endstream');
  offsets[img]=length;write(img+' 0 obj\n<< /Type /XObject /Subtype /Image /Width 2376 /Height 1836 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+b.length+' >>\nstream\n');write(b);write('\nendstream\nendobj\n');
 }
 const xref=length;write('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');for(let i=1;i<offsets.length;i++)write(String(offsets[i]).padStart(10,'0')+' 00000 n \n');write('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
 return new Blob(parts,{type:'application/pdf'});
}
function rj575FileName(cert){const slug=s=>String(s||'').normalize('NFKD').replace(/[^A-Za-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40)||'training';return slug(cert.participant_name)+'-'+slug(cert.title)+'-'+cert.id+'.pdf';}
async function rj575Download(ids,host,valid,status){
 if(!ids.length||ids.length>50)throw Error('Select 1–50 certificates per download.');
 status.textContent='Generating '+ids.length+' certificate(s)…';host.replaceChildren();
 const payload=await query(db.rpc('rj575_download',{ids}));if(!valid())return;
 if(!Array.isArray(payload?.certificates)||payload.certificates.length!==ids.length)throw Error('Certificate download incomplete.');
 const files=[];for(const cert of payload.certificates){if(!valid())return;const pdf=await rj575PDF(cert,payload.logos?.[cert.logo_id]||null);files.push({name:rj575FileName(cert),bytes:new Uint8Array(await pdf.arrayBuffer()),pdf});status.textContent='Generated '+files.length+' / '+ids.length;}
 if(!valid())return;
 // Recheck authority and revocation immediately before exposing the actual file link.
 await query(db.rpc('rj575_download',{ids}));if(!valid())return;
 const blob=files.length===1?files[0].pdf:rj521ZIP(files),name=files.length===1?files[0].name:'ReadyJake-Training-Certificates.zip';
 const url=URL.createObjectURL(blob);const a=el('a','Download '+(files.length===1?'certificate (PDF)':'certificates (ZIP)'),host);a.href=url;a.download=name;a.className='rj521-download';setTimeout(()=>URL.revokeObjectURL(url),300000);status.textContent='Download ready.';
}
function rj575Dialog(title,valid){
 const dlg=el('dialog','',document.body);dlg.className='rj575-dialog';const head=el('div','',dlg);head.className='rj575-dialog-head';el('h2',title,head);const close=()=>{if(dlg.open)dlg.close();dlg.remove();};button('Close',head,close);dlg.addEventListener('cancel',e=>{e.preventDefault();close();});dlg.addEventListener('close',()=>dlg.remove(),{once:true});const body=el('div','',dlg);dlg.showModal();return {dlg,body,valid:()=>dlg.isConnected&&dlg.open&&valid(),close};
}
async function rj575JPEG(file){
 if(!file||file.size>10000000||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Choose PNG, JPEG or WebP under 10 MB.');
 const url=URL.createObjectURL(file);try{const image=await rj575Image(url);const c=document.createElement('canvas');const scale=Math.min(1,512/Math.max(image.width,image.height));c.width=Math.max(1,Math.round(image.width*scale));c.height=Math.max(1,Math.round(image.height*scale));const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(image,0,0,c.width,c.height);let out=c.toDataURL('image/jpeg',.88).split(',')[1];if(out.length>240000)out=c.toDataURL('image/jpeg',.72).split(',')[1];if(out.length>240000)throw Error('Logo is too large. Choose a simpler image.');return out;}finally{URL.revokeObjectURL(url);}
}
function rj575BrandPanel(host,d,b,valid,onSave){
 const section=el('details','',host);section.className='rj575-card';el('summary','Certificate patch / logo',section);
 if(b?.jpeg_base64&&/^[A-Za-z0-9+/]+={0,2}$/.test(b.jpeg_base64)){const img=el('img','',section);img.className='rj575-logo';img.src='data:image/jpeg;base64,'+b.jpeg_base64;img.alt='Current certificate logo';}else el('p','No custom patch; certificates use the issuing department name.',section);
 el('small','Logo revisions apply only to newly issued certificates. The original image is retained with older certificates.',section);
 if(!rj518IsAdmin(d))return;
 const file=el('input','',el('label','New certificate patch / logo',section));file.type='file';file.accept='image/png,image/jpeg,image/webp';
 const feedback=el('p','',section);feedback.className='rj-window-status';feedback.setAttribute('role','status');
 button('Save new logo',section,async()=>{if(!valid()||!rj518IsAdmin(d))return;feedback.textContent='Preparing image…';const logo=await rj575JPEG(file.files?.[0]);if(!valid())return;await query(db.rpc('rj575_save_logo',{d,logo}));if(valid())await onSave();});
 button('Remove logo from future certificates',section,async()=>{if(!valid()||!rj518IsAdmin(d)||!confirm('Remove the custom image from future certificates?'))return;await query(db.rpc('rj575_save_logo',{d,logo:null}));if(valid())await onSave();});
}
async function rj575BrandDialog(d){
 const actor=user?.id,active=current;const ui=rj575Dialog('Training certificate branding',()=>!rj520Leaving&&user?.id===actor&&current===active&&rj518IsAdmin(d));
 async function load(){ui.body.replaceChildren();el('p','Loading certificate branding…',ui.body);try{const b=await query(db.rpc('rj575_brand',{d}));if(ui.valid()){ui.body.replaceChildren();rj575BrandPanel(ui.body,d,b,ui.valid,load);ui.body.querySelector('details').open=true;}}catch(e){if(ui.valid()){ui.body.replaceChildren();el('p',rj575Error(e),ui.body);}}}await load();
}
function rj575Records(host,rows,valid,allowRevoke=false,onChange=()=>{}){
 const section=el('section','',host);section.className='rj575-card';el('h3','Issued certificates',section);
 const filter=el('input','',el('label','Search certificates',section));filter.placeholder='Member, training, date or certificate ID';
 const list=el('div','',section),pager=el('div','',section);pager.className='rj575-pager';const status=el('p','',section);status.className='rj-window-status';status.setAttribute('role','status');const output=el('div','',section);
 let pageNum=0;const selected=new Set();
 const active=rows.filter(c=>!c.revoked_at);
 if(active.length)button('Download active certificates (ZIP batches)',section,async()=>{if(!valid())return;const ids=selected.size?[...selected]:active.map(x=>x.id);if(ids.length>50){status.textContent='Choose up to 50 using the checkboxes; selection persists across pages.';return;}try{await rj575Download(ids,output,valid,status);}catch(e){if(valid())status.textContent=rj575Error(e);}});
 const prev=button('‹ Previous',pager,()=>{pageNum--;paint();}),pageLabel=el('span','',pager),next=button('Next ›',pager,()=>{pageNum++;paint();});
 function paint(){
  if(!valid())return;list.replaceChildren();const q=filter.value.trim().toLowerCase(),filtered=rows.filter(c=>[c.participant_name,c.title,c.training_day,c.id,c.department_name].some(v=>String(v||'').toLowerCase().includes(q)));
  const count=Math.max(1,Math.ceil(filtered.length/10));pageNum=Math.max(0,Math.min(pageNum,count-1));pageLabel.textContent=(pageNum+1)+' / '+count;prev.disabled=pageNum===0;next.disabled=pageNum>=count-1;
  if(!filtered.length)el('p','No certificates found.',list);
  for(const c of filtered.slice(pageNum*10,pageNum*10+10)){
   const row=el('div','',list);row.className='rj575-cert-row';el('strong',c.participant_name+' · '+c.title,row);el('small',c.department_name+' · '+c.training_day+' · '+durationText(c.minutes),row);el('small',rj575Id(c),row);
   if(c.revoked_at){el('p','Revoked · '+(c.revoke_reason||'No reason recorded'),row).className='rj575-revoked';continue;}
   const label=el('label','Select for ZIP',row),check=el('input','',label);check.type='checkbox';check.checked=selected.has(c.id);check.onchange=()=>{if(check.checked)selected.add(c.id);else selected.delete(c.id);status.textContent=selected.size+' selected';};
   button('Download PDF',row,async()=>{try{await rj575Download([c.id],output,valid,status);}catch(e){if(valid())status.textContent=rj575Error(e);}});
   if(allowRevoke)button('Revoke / reissue',row,async()=>{if(!valid())return;const reason=prompt('Reason for revocation (certificate history is retained):');if(reason===null)return;if(!reason.trim()||reason.trim().length>500)throw Error('Enter a correction reason (1–500 characters).');if(!confirm('Revoke this certificate? You may issue a new one from the current verified training record. Previously downloaded copies cannot be recalled.'))return;await query(db.rpc('rj575_revoke',{c:c.id,reason:reason.trim()}));if(valid())await onChange();});
  }
 }filter.oninput=()=>{pageNum=0;paint();};paint();
}
async function rj575EventOpen(d,e){
 if(!can(d,'training'))return;const actor=user?.id,active=current,activePage=page;const ui=rj575Dialog('Training certificates',()=>!rj520Leaving&&user?.id===actor&&current===active&&page===activePage&&can(d,'training'));
 let instructorValue='';
 async function load(){
  ui.body.replaceChildren();el('p','Loading verified event attendance…',ui.body);
  try{
   const [event,brand]=await Promise.all([query(db.rpc('rj575_event',{e})),query(db.rpc('rj575_brand',{d}))]);if(!ui.valid()||event.department_id!==d)return;ui.body.replaceChildren();
   el('h3',event.title,ui.body);el('p',rj575Date(event.training_day)+' · '+event.rows.length+' verified attendee(s)',ui.body);
   rj575BrandPanel(ui.body,d,brand,ui.valid,load);
   const box=el('section','',ui.body);box.className='rj575-card';el('h3','Issue certificates',box);
   if(!event.complete)el('p','Certificates can be issued after the scheduled end of a non-cancelled event.',box);
   else{
    const eligible=event.rows.filter(r=>r.eligible&&!r.active_id);el('small','Only verified records are eligible. Actual minutes and recorded topic allocations are captured at issuance. Existing active certificates cannot be duplicated.',box);
    const instructor=personnelField(box,'Training instructor',instructorValue);instructor.maxLength=160;instructor.oninput=()=>instructorValue=instructor.value;
    const picks=[];const controls=el('div','',box);button('Select all eligible',controls,()=>picks.forEach(p=>p.check.checked=true));button('Clear',controls,()=>picks.forEach(p=>p.check.checked=false));
    if(!eligible.length)el('p','No attendees eligible for new certificates. Verify attendance or review issued certificates below.',box);
    for(const r of event.rows){const row=el('label','',box);row.className='rj575-attendee';const check=el('input','',row);check.type='checkbox';check.disabled=!r.eligible||!!r.active_id;check.checked=!check.disabled;const info=el('span',r.name+' · '+durationText(r.minutes)+(r.active_id?' · Already issued':!r.eligible?' · Independent review required':''),row);if(Array.isArray(r.topics)&&r.topics.length)el('small',r.topics.length+' verified topic allocation(s)',info);if(!check.disabled)picks.push({r,check});}
    const status=el('p','',box);status.className='rj-window-status';status.setAttribute('role','status');const issue=button('Issue selected certificates',box,async()=>{
     if(!ui.valid())return;const people=picks.filter(p=>p.check.checked).map(({r})=>({user_id:r.user_id,minutes:r.minutes,verified_at:r.verified_at,revision:r.revision}));if(!people.length||people.length>250||!instructor.value.trim())throw Error('Choose 1–250 eligible attendees and enter the instructor.');
     if(!confirm('Issue '+people.length+' certificate(s) using the verified attendance records?'))return;issue.disabled=true;status.textContent='Issuing…';
     try{const ids=await query(db.rpc('rj575_issue',{e,people,instructor_name:instructor.value.trim(),expected_start:event.starts_at,expected_title:event.title,expected_logo:brand?.id||null}));if(ui.valid()){await load();notice(ids.length+' training certificate(s) issued.');}}catch(err){if(ui.valid()){status.textContent=rj575Error(err);issue.disabled=false;}}
    });issue.disabled=!eligible.length;
   }
   rj575Records(ui.body,event.certificates,ui.valid,true,load);
  }catch(err){if(ui.valid()){ui.body.replaceChildren();el('p',rj575Error(err),ui.body);button('Retry',ui.body,load);}}
 }
 await load();
}
function rj575Personal(parent){
 const actor=user?.id,active=current,activePage=page;const valid=()=>!rj520Leaving&&user?.id===actor&&current===active&&page===activePage&&parent.isConnected;
 const box=el('details','',parent);box.className='rj575-card';box.dataset.rjStart='My training certificates';el('summary','My training certificates',box);const body=el('div','',box);let ticket=0,loaded=false;
 async function load(){const seq=++ticket;body.replaceChildren();el('p','Loading certificates…',body);try{const rows=await query(db.rpc('rj575_my'));if(!valid()||seq!==ticket)return;body.replaceChildren();button('Refresh certificates',body,load);rj575Records(body,rows,valid);loaded=true;}catch(e){if(valid()&&seq===ticket){body.replaceChildren();el('p',rj575Error(e),body);button('Retry',body,load);}}}
 box.ontoggle=()=>{if(box.open&&!loaded)void load();};
}

if(!cfg?.url?.startsWith('https://')||!cfg?.key||cfg.key.startsWith('YOUR_'))notice('Setup required: edit config.js with your Supabase project URL and public key.');else{db=createClient(cfg.url,cfg.key);db.auth.onAuthStateChange((event,newSession)=>{if(location.hash.startsWith('#station='))return;if(event==='SIGNED_OUT'&&user){rj520Reload();return;}if(event==='SIGNED_IN'&&user&&newSession?.user?.id!==user.id){rj520Reload();return;}if(event==='SIGNED_OUT'||event==='USER_UPDATED'||event==='PASSWORD_RECOVERY'){rj519Reset();rjCloseClinicalWindow();$('importsBody')?.replaceChildren();document.querySelector('#rj515PrintCopy')?.remove();document.body.classList.remove('rj515-print');}if(event==='PASSWORD_RECOVERY'){recoveryPending=true;$('app').hidden=true;$('rj522Footer').hidden=true;$('recoveryDialog').showModal();}});if(location.hash.startsWith('#station=')){void stationMode();}else{$('showRegister').onclick=()=>{$('loginPanel').hidden=true;$('registerPanel').hidden=false;$('registerEmail').value=$('email').value;notice('')};if(new URLSearchParams(location.search).get('register')==='1'&&!location.hash)$('showRegister').click();$('backLogin').onclick=()=>{$('registerPanel').hidden=true;$('loginPanel').hidden=false;notice('')};$('signInForm').onsubmit=e=>{e.preventDefault();void wrap(async()=>{try{await query(db.auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value}));}catch(e){if(/invalid login credentials|invalid sign.in credentials/i.test(e.message||''))throw Error('Unable to sign in. Check your email and password. If your department created your roster profile, create your own ReadyJake account first. If you already registered, use Forgot password? and check your email confirmation.');throw e;}$('password').value='';await session()})(e)};$('registerForm').onsubmit=e=>{e.preventDefault();void wrap(async()=>{const name=$('registerName').value.trim(),email=$('registerEmail').value.trim(),password=$('registerPassword').value;if(!name||password.length<8||password!==$('registerConfirm').value)throw Error('Enter your name and matching passwords of at least 8 characters.');$('signup').disabled=true;try{await query(db.auth.signUp({email,password,options:{data:rj523SignupData(name),emailRedirectTo:location.origin+location.pathname}}));$('registerPassword').value='';$('registerConfirm').value='';await session();if(!user){$('registrationResult').textContent='Check your email (including spam) for a confirmation link. Once confirmed, return to sign in.';$('email').value=email;}}finally{$('signup').disabled=false}})(e)};$('logout').onclick=wrap(async()=>{await disablePushBeforeSignOut();await query(db.auth.signOut());rj520Reload()});$('saveName').onclick=wrap(async()=>{await query(db.from('profiles').upsert({id:user.id,display_name:$('name').value.trim()}));await refresh()});$('active').onchange=wrap(async()=>{rj520Switch($('active').value||null)});$('addRank').onclick=wrap(async()=>{let name=$('newRank').value.trim();if(!name)throw Error('Enter a rank');let rows=await query(db.from('ranks').select('sort_order').eq('department_id',current).order('sort_order',{ascending:false}).limit(1));await query(db.from('ranks').insert({department_id:current,name,sort_order:(rows[0]?.sort_order||0)+1}));$('newRank').value='';await dashboard()});$('addType').onclick=wrap(async()=>{let name=$('newType').value.trim();if(!name)throw Error('Enter a certification type');await query(db.from('cert_types').insert({department_id:current,name}));$('newType').value='';await dashboard()});for(let [id,p] of [['goHome','home'],['goProfile','profile'],['goAdmin','admin'],['goFounder','founder']])$(id).onclick=wrap(async()=>{page=p;view();window.scrollTo(0,0);if(p==='founder')await loadApplications();if(p==='admin'||p==='home')await dashboard();void refreshApprovalCounts();if(p==='profile'){rj551Select('');void updatePushUI();void rj551CheckContact()}});$('activeTop').onchange=wrap(async()=>{rj520Switch($('activeTop').value||null)});$('apply').onclick=wrap(async()=>{if(!profile)throw Error('Save your profile first');let state=$('applyState').value.trim().toUpperCase();if(!/^[A-Z]{2}$/.test(state))throw Error('Enter a two-letter state code');await query(db.from('department_applications').insert({name:$('applyName').value.trim(),state,district:$('applyDistrict').value.trim()||null,agency_type:$('applyType').value}));$('applyName').value='';await loadApplications();void refreshApprovalCounts();notice('Application submitted for verification.')});wrap(session)()}}
for(const id of ['rj528kSupport','rj522Footer','rj522Profile'])$(id).onclick=wrap(()=>rj522Open());
if('serviceWorker' in navigator&&!location.hash.startsWith('#station='))navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(r=>r.update()).catch(console.warn);

function durationText(n){const h=Math.floor(n/60),m=n%60;return [h?`${h} hr`: '',m?`${m} min`: ''].filter(Boolean).join(' ')||'0 min'}
function timeText(value){return new Date(value).toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit',hour12:false})}
async function personalTraining(){const box=clear('portableHistoryBody'),content=el('div','',box);try{await renderHistory(content);}catch(e){if(content.isConnected){content.replaceChildren();el('p','Unable to load training records. Reopen My ReadyJake to retry.',content);}console.warn('Personal training unavailable',e);}}
async function renderHistory(parent){
 rj575Personal(parent);
 let rows=await query(db.rpc('rj_my_training'));
 let manual=await query(db.from('rj_manual_training').select('*').eq('user_id',user.id).order('completed_on',{ascending:false}));
 manual=manual.filter(r=>!(r.status==='denied'&&r.review_note?.startsWith('Voided (RC533):')));
 let verified=manual.filter(r=>r.status==='verified');
 button('Download my verified training CSV',parent,()=>downloadReport('My-training','all',['title','provider','date','minutes'],[...rows.map(r=>({title:r.title,provider:r.department,date:r.starts_at,minutes:r.minutes})),...verified.map(r=>({title:r.title,provider:r.provider,date:r.completed_on,minutes:r.minutes}))]));
 el('p','Total verified general training: '+durationText([...rows,...verified].reduce((a,r)=>a+r.minutes,0)),parent);
 if(page==='records')el('small','Driving and equipment-specific hours are available in the Apparatus & equipment training breakdown. Specialized hours remain separate to avoid double-counting the same training session.',parent);
 for(let r of rows)el('p',r.title+' · '+r.department+' · '+new Date(r.starts_at).toLocaleDateString()+' · '+durationText(r.minutes),parent);
 for(let r of manual){let card=el('section','',parent);el('strong',r.title,card);el('p',r.provider+' · '+r.completed_on+' · '+durationText(r.minutes)+' · '+(r.status==='denied'&&r.review_note?.startsWith('Reclassified as ')?'reclassified':r.status),card);if(r.description)el('p',r.description,card);if(r.review_note)el('p',r.review_note,card);evidencePanel('training',r,card);if(can(r.department_id,'training')&&await rj532SelfTraining(r.department_id))rj533RemoveButton(card,r.department_id,r.user_id,'manual',r.id,r.title,r.status==='denied'&&r.review_note?.startsWith('Reclassified as ')?'reclassified':r.status,r.minutes,()=>page==='records'?loadTraining():personalTraining());}
 let allowed=[];for(let m of members.filter(m=>m.status==='active')){let flags=await query(db.from('modules').select('enabled').eq('department_id',m.department_id).eq('module','training_records'));if(flags.some(f=>f.enabled))allowed.push(m)}
 if(allowed.length){let controls=el('div','',parent);controls.dataset.rjStart='Submit training';let target=el('select','',controls);for(let m of allowed)el('option',depts.find(d=>d.id===m.department_id)?.name||m.department_id,target).value=m.department_id;if(allowed.some(m=>m.department_id===current))target.value=current;let form=el('div','',parent);button('+ Submit independent training',controls,async()=>{form.replaceChildren();await manualForm(form,target.value,false,parent)});}
 if(page==='records'&&allowed.some(m=>m.department_id===current)&&can(current,'training')){let form=el('div','',parent);form.dataset.rjStart='Department training review';button('+ Backload historical training',parent,async()=>{form.replaceChildren();await manualForm(form,current,true,parent)});el('h3','Department training review',parent);let pending=await query(db.from('rj_manual_training').select('*').eq('department_id',current).eq('status','pending'));let roster=await officerRoster(current,'training');for(let r of pending){let card=el('section','',parent);el('strong',r.title,card);el('p',(roster.find(x=>x.user_id===r.user_id)?.profiles?.display_name||r.user_id)+' · '+r.provider+' · '+r.completed_on+' · '+durationText(r.minutes),card);el('p',r.description,card);evidencePanel('training',r,card);if(r.user_id===user.id&&!await rj532SelfTraining(current)){el('p','Another administrator must review your record.',card);continue}for(let yes of [true,false])button(yes?'Verify':'Deny',card,async()=>{let note=prompt('Review note (optional)','');if(note===null)return;await query(db.rpc('rj532_review',{x:r.id,decision:yes,note}));await loadTraining()});rj533RemoveButton(card,current,r.user_id,'manual',r.id,r.title,r.status,r.minutes,loadTraining)}if(!pending.length)el('p','No pending submissions.',parent)}
}
async function manualForm(parent,d,historical,historyParent){
 el('h3',historical?'Historical department training':'Independent training submission',parent);
 function field(label,type){let l=el('label',label,parent),n=el('input','',l);n.type=type;return n}
 let title=field('Training title','text'),provider=field('Training provider','text'),date=field('Date completed','date'),hours=field('Hours','number'),mins=field('Minutes','number');date.max=dayKey(new Date());date.value=date.max;hours.value='2';hours.min='0';hours.max='24';mins.value='0';mins.min='0';mins.max='59';let desc=el('textarea','',el('label','Description / certificate reference',parent));desc.maxLength=4000;let checks=[];
 if(historical){provider.value=depts.find(x=>x.id===d)?.name||'';let roster=await officerRoster(d,'training');el('h3','Attendees',parent);for(let r of roster){let l=el('label','',parent),c=el('input','',l);c.type='checkbox';c.value=r.user_id;l.append(document.createTextNode(r.profiles?.display_name||r.user_id));checks.push(c)}}
 button('Save training',parent,async()=>{let h=Number(hours.value),m=Number(mins.value),total=h*60+m;let people=historical?checks.filter(c=>c.checked).map(c=>c.value):[user.id];if(!title.value.trim()||!provider.value.trim()||!date.value||date.value>date.max||!Number.isInteger(h)||!Number.isInteger(m)||h<0||m<0||m>59||total<1||total>1440||!people.length)throw Error('Complete all fields and select attendees');if(historical||await rj532SelfTraining(d)){await query(db.rpc('rj532_entry',{d,people,k:'training',t:title.value,p:provider.value,dt:null,day:date.value,m:total,notes:desc.value}));}else await query(db.rpc('rj_enter_manual',{d,people,t:title.value,p:provider.value,dt:date.value,m:total,notes:desc.value,historical}));if(page==='records')await loadTraining();else await personalTraining();notice('Training saved. Check the review status in your training records.')});
 button('Close',parent,async()=>parent.replaceChildren());
}
let calendarMonth=new Date(new Date().getFullYear(),new Date().getMonth(),1),calendarDay=dayKey(new Date()),scheduleOpen=false, scheduleType='', calendarFilter='all';
function dayKey(d){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
async function loadTraining(){
 let id=current,parent=clear('trainingBody');$('trainingTitle').textContent=page==='records'?'My verified training':'Calendar';if(page==='records'){const dev=button('Member development ›',parent,()=>rj576Open(id));dev.dataset.rjStart='Member development';dev.className='group-personnel';await trainingRequirements(parent,id);await renderHistory(parent);if(current===id&&page==='records')await rj530Workspace(parent,id);if(current===id&&page==='records')await rj529TrainingBreakdown(parent,id);return}
 let admin=can(id,'training');
 let filters=el('div','',parent);filters.className='calendar-filters';for(const [key,label] of [['all','All'],['department','Department'],['district','District'],['outside','Outside training'],['permits','Burn permits']]){let b=button(label,filters,async()=>{calendarFilter=key;await loadTraining()});b.setAttribute('aria-pressed',String(calendarFilter===key));}
 let toolbar=el('div','',parent);toolbar.className='calendar-toolbar';
 button('‹',toolbar,async()=>{calendarMonth=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()-1,1);calendarDay=dayKey(calendarMonth);await loadTraining()}).setAttribute('aria-label','Previous month');
 el('strong',calendarMonth.toLocaleDateString(undefined,{month:'long',year:'numeric'}),toolbar);
 button('›',toolbar,async()=>{calendarMonth=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()+1,1);calendarDay=dayKey(calendarMonth);await loadTraining()}).setAttribute('aria-label','Next month');
 let actions=el('div','',parent);actions.className='calendar-actions';button('Today',actions,async()=>{let now=new Date();calendarMonth=new Date(now.getFullYear(),now.getMonth(),1);calendarDay=dayKey(now);await loadTraining()});
 const mods=await query(db.from('modules').select('module,enabled').eq('department_id',id));
 const enabled=k=>mods.some(x=>x.module===k&&x.enabled);
 if(enabled('district_calendar'))rj525Invitations(id,parent);
 const choices=[];
 if(admin&&enabled('training_calendar'))choices.push(['training','Training']);
 if(can(id,'events')&&enabled('training_calendar'))for(const k of [...Object.keys(eventColors),'custom'])choices.push([k,k==='custom'?'Custom event':k]);
 if(can(id,'attendance')&&enabled('attendance')){choices.push(['legacy-meeting','Meeting (attendance only)'],['legacy-work','Work session (attendance only)']);}
 if(choices.length){
 const panel=el('section','',parent);panel.className='scheduler-panel';panel.hidden=!scheduleOpen;
 el('h3','Schedule an event',panel);
 const picker=el('select','',el('label','Event type',panel));el('option','Choose event type',picker).value='';for(const [v,l] of choices)el('option',l,picker).value=v;
 const host=el('div','',panel);const feedback=el('p','',panel);feedback.setAttribute('role','status');
 const render=async()=>{host.replaceChildren();feedback.textContent='';scheduleType=picker.value;try{if(scheduleType==='training')trainingScheduleForm(host,id);else if(scheduleType.startsWith('legacy-'))sessionScheduleForm(host,id,scheduleType==='legacy-meeting'?'meeting':'work',true);else if(scheduleType)await generalEventForm(parent,id,host,scheduleType);}catch(e){feedback.textContent=e.message||String(e);}};
 const open=async(type)=>{scheduleOpen=true;panel.hidden=false;picker.value=type;toggle.textContent='Close scheduling';await render();panel.scrollIntoView({block:'nearest'});};
 const toggle=button(scheduleOpen?'Close scheduling':'+ Schedule event',actions,async()=>{if(scheduleOpen){scheduleOpen=false;scheduleType='';panel.hidden=true;host.replaceChildren();toggle.textContent='+ Schedule event';}else await open(choices.length===1?choices[0][0]:'');});
 if(choices.some(x=>x[0]==='training'))button('+ Schedule training',actions,()=>open('training'));
 picker.onchange=wrap(render);if(scheduleOpen){picker.value=choices.some(x=>x[0]===scheduleType)?scheduleType:'';await render();}
 }
 let legend=el('div','',parent);legend.className='calendar-legend';el('span','● Local department',legend).className='local-day';el('span','● Other departments',legend).className='other-day';
 let first=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth(),1),next=new Date(first.getFullYear(),first.getMonth()+1,1);
 let ids=members.filter(m=>m.status==='active').map(m=>m.department_id);
 let events=ids.length?await query(db.from('rj_training_events').select('*').gte('starts_at',first.toISOString()).lt('starts_at',next.toISOString()).order('starts_at')):[];
 let general=ids.length?await query(db.from('rj_calendar_events').select(calendarColumns).in('department_id',ids).gte('starts_at',first.toISOString()).lt('starts_at',next.toISOString()).order('starts_at')):[];let sessions=ids.length?await query(db.from('rj_sessions').select('*').in('department_id',ids).gte('starts_at',first.toISOString()).lt('starts_at',next.toISOString()).order('starts_at')):[];let extra=[...general.map(x=>({...x,general:true})),...sessions.map(x=>({...x,category:x.kind==='meeting'?'Department meeting':'Work session',legacy:true}))];let districtKey=depts.find(d=>d.id===id)?.district_key;const districtTraining=e=>Boolean((e.shared_district||(e.invited_departments||[]).includes(id))&&districtKey&&depts.find(d=>d.id===e.department_id)?.district_key===districtKey);if(calendarFilter==='department'){events=events.filter(e=>e.department_id===id);extra=extra.filter(e=>e.department_id===id)}else if(calendarFilter==='district'){events=events.filter(districtTraining);extra=extra.filter(e=>e.category==='District meeting')}else if(calendarFilter==='outside'){events=events.filter(e=>e.department_id!==id&&!districtTraining(e));extra=[]}for(let [name,color] of Object.entries(eventColors)){let z=el('span','● '+name,legend);z.style.color=color;} el('span','● Multiple events',legend).className='multiple-day'; let permits=[];if(['all','department','permits'].includes(calendarFilter)){try{permits=await rjPermitRange(id,dayKey(first),dayKey(new Date(next.getFullYear(),next.getMonth(),0)));}catch(e){el('p','Burn permit calendar unavailable: '+e.message,parent);}}if(calendarFilter==='permits'){events=[];extra=[];}el('span','● Burn permit',legend).style.color='#f59e42';const permitsOn=key=>permits.filter(p=>p.status==='issued'&&p.starts_on<=key&&p.ends_on>=key);let grid=el('div','',parent);grid.className='month-grid';for(let w of ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'])el('span',w,grid).className='weekday';
 for(let i=0;i<first.getDay();i++)el('span','',grid);
 for(let n=1;n<=new Date(first.getFullYear(),first.getMonth()+1,0).getDate();n++){
 let key=dayKey(new Date(first.getFullYear(),first.getMonth(),n));
 let rows=events.filter(e=>!e.cancelled&&dayKey(new Date(e.starts_at))===key), others=extra.filter(e=>!e.cancelled&&dayKey(new Date(e.starts_at))===key);
 let burns=permitsOn(key),count=rows.length+others.length+burns.length;
 let local=rows.some(e=>e.department_id===id),other=rows.some(e=>e.department_id!==id);
 let b=button('',grid,async()=>{calendarDay=key;await loadTraining()});
 b.className='calendar-day'+(key===calendarDay?' selected':'')+(key===dayKey(new Date())?' today':'');
 let number=el('span',String(n),b);
 if(count>1){number.className='multiple-day';let badge=el('span',String(count)+' events',b);badge.className='multiple-count';}
 else if(local)number.className='local-day';
 else if(other)number.className='other-day';
 else if(others.length)number.style.color=eventColors[others[0].category]||eventColors.Other;else if(burns.length)number.style.color='#f59e42';if(burns.length){let mark=el('span','Burn '+burns.length,b);mark.style.color='#f59e42';mark.style.fontSize='0.68rem';}
 b.setAttribute('aria-label',key+', '+count+(count===1?' event':' events'));
 b.setAttribute('aria-pressed',String(key===calendarDay));
 }

 el('h3',new Date(calendarDay+'T12:00:00').toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'}),parent);
 let selected=events.filter(e=>!e.cancelled&&dayKey(new Date(e.starts_at))===calendarDay);let selectedExtra=extra.filter(e=>!e.cancelled&&dayKey(new Date(e.starts_at))===calendarDay);if(!selected.length&&!selectedExtra.length&&!permitsOn(calendarDay).length)el('p','No events scheduled for this date.',parent);for(const permit of permitsOn(calendarDay))rjPermitCard(permit,parent,false);
 await renderDayEvents(selected,parent); for(let e of selectedExtra)await renderGeneralEvent(e,parent);
}
function trainingScheduleForm(parent,id){let form=el('div','',parent);form.className='schedule-form';el('h3','Schedule training',form);function field(label,type){let l=el('label',label,form);let n=el('input','',l);n.type=type;return n}let title=field('Training title','text'), date=field('Local date and time','datetime-local'),loc=field('Location','text'),hours=field('Duration — hours','number'),mins=field('Duration — minutes','number');hours.min='0';hours.max='24';hours.step='1';hours.value='2';mins.min='0';mins.max='59';mins.step='1';mins.value='0';date.value=calendarDay+'T18:30';date.step='60';let dl=el('label','Training description',form),desc=el('textarea','',dl);desc.rows=4;desc.maxLength=4000;desc.placeholder='Training objectives, required equipment, prerequisites or other details';let cap=field('Maximum participants (blank = unlimited)','number');cap.min=1;cap.max=10000;cap.step=1;const result=el('p','',form);result.setAttribute('role','status');const save=button('Create training',form,async()=>{result.textContent='';save.disabled=true;try{let h=Number(hours.value),m=Number(mins.value),total=h*60+m;if(!title.value.trim()||!date.value||hours.value===''||mins.value===''||!Number.isInteger(h)||!Number.isInteger(m)||h<0||h>24||m<0||m>59||total<1||total>1440)throw Error('Enter a title, date and duration between 1 minute and 24 hours');await query(db.from('rj_training_events').insert({department_id:id,created_by:user.id,title:title.value.trim(),starts_at:new Date(date.value).toISOString(),location:loc.value,planned_minutes:total,description:desc.value.trim(),max_participants:parseCapacity(cap.value)}));calendarDay=dayKey(new Date(date.value));calendarMonth=new Date(new Date(date.value).getFullYear(),new Date(date.value).getMonth(),1);scheduleOpen=false;scheduleType='';await loadTraining();notice('Training scheduled.')}catch(e){result.textContent=e.message||String(e);result.style.color='#ff9696';}finally{save.disabled=false;}})}
async function renderDayEvents(events,parent){
 for(const e of events){
  const box=el('section','',parent); box.className='event-card';
  const id=e.department_id, admin=can(id,'training');
  const dept=depts.find(d=>d.id===id), start=new Date(e.starts_at), end=new Date(start.getTime()+e.planned_minutes*60000);
  el('small',(dept?.name||'Department')+(dept?.code?' · '+dept.code:''),box);
  el('h3',e.title+(e.cancelled?' · Cancelled':''),box);
  el('p',timeText(start)+'–'+timeText(end)+' · '+durationText(e.planned_minutes),box);
  if(e.location)el('p',e.location,box);
  if(e.description)el('p',e.description,box).className='event-description';
  const replies=await query(db.from('rj_training_rsvp').select('*').eq('event_id',e.id));
  const summary=await query(db.rpc('rj_training_summary',{e:e.id}));
  const confirmed=summary.reduce((n,r)=>n+Number(r.yes_count),0), cap=e.max_participants;
  const capacity=el('div','',box);capacity.className='event-capacity';
  const head=el('div','',capacity);head.className='capacity-head';
  el('strong',cap!=null?confirmed+' / '+cap:confirmed+' confirmed',head);
  el('span',cap!=null?(confirmed>=cap?'Training full':(cap-confirmed)+' spaces remaining'):'Unlimited capacity',head).className='capacity-label';
  if(cap!=null){const meter=el('div','',capacity);meter.className='capacity-meter';meter.setAttribute('role','progressbar');meter.setAttribute('aria-label','Confirmed registrations');meter.setAttribute('aria-valuemin','0');meter.setAttribute('aria-valuemax',String(cap));meter.setAttribute('aria-valuenow',String(Math.min(confirmed,cap)));const fill=el('div','',meter);fill.style.width=Math.min(100,confirmed/cap*100)+'%';}
  const chips=el('div','',capacity);chips.className='rsvp-chips';
  for(const r of summary)el('span',r.department_code+' · '+r.yes_count+' Yes',chips);
  const checkins=await query(db.from('rj_training_checkins').select('*').eq('event_id',e.id));
  const own=checkins.find(c=>c.user_id===user.id);
  if(own)el('p','Checked in at '+timeText(own.arrived_at)+' — pending officer verification',box);
  const mine=replies.find(r=>r.user_id===user.id);
  const rsvpBox=el('div','',box);rsvpBox.className='event-rsvp';
  el('small','Your RSVP: '+(mine?mine.response[0].toUpperCase()+mine.response.slice(1):'Not answered'),rsvpBox);
  if(!e.cancelled&&start>new Date()){
   const representing=el('select','',el('label','Representing department',rsvpBox)); const eligible=await query(db.rpc('rj_my_training_departments',{e:e.id})); for(const d of eligible)el('option',d.code||d.name,representing).value=d.id; if(eligible.some(d=>d.id===(mine?.representing_department||current)))representing.value=mine?.representing_department||current; const choices=el('div','',rsvpBox);choices.className='rsvp-choices';
   for(const r of ['yes','maybe','no']){const btn=button(r[0].toUpperCase()+r.slice(1),choices,async()=>{await query(db.rpc('rj_rsvp_as',{e:e.id,r,d:representing.value}));await loadTraining()});btn.className='rsvp-choice '+r+(mine?.response===r?' selected':'');btn.setAttribute('aria-pressed',String(mine?.response===r));}
  }
  if(!admin)continue;
  const details=el('details','',box);details.className='event-admin';el('summary','Event Admin',details);
  const panel=el('div','',details);panel.className='event-admin-panel';
  const roster=(await query(db.rpc('rj_training_participants',{e:e.id}))).map(x=>({...x,profiles:{display_name:x.display_name}}));
  const actions=el('div','',panel);actions.className='event-admin-actions';
  if(!e.cancelled){button('Edit training',actions,()=>editTraining(e,panel));button('Share training',actions,()=>sharingForm(e,panel));button('Edit capacity',actions,async()=>{const v=prompt('Maximum participants (blank = unlimited)',cap??'');if(v===null)return;await query(db.rpc('rj_set_capacity',{e:e.id,n:parseCapacity(v)}));await loadTraining()});if(start.getTime()-1800000<=Date.now()&&end.getTime()+1800000>Date.now()){button('Show training QR (15 min)',actions,()=>trainingQR(e,panel));button('Push QR to station',actions,()=>publishStationEvent(e.department_id,'training',e.id));}}
  const responses=el('details','',panel);el('summary','Individual RSVP responses ('+replies.length+')',responses);
  for(const r of replies)el('p',(roster.find(x=>x.user_id===r.user_id)?.profiles?.display_name||'Former member')+': '+r.response,responses);
  const arrivals=el('details','',panel);el('summary','QR arrivals ('+checkins.length+')',arrivals);
  for(const c of checkins)el('p',(roster.find(r=>r.user_id===c.user_id)?.profiles?.display_name||c.user_id)+' · '+timeText(c.arrived_at),arrivals);
  if(!e.cancelled&&start>new Date())button('Cancel event',panel,async()=>{if(confirm('Cancel this training and notify members?')){await query(db.from('rj_training_events').update({cancelled:true}).eq('id',e.id));await loadTraining();void refreshMessageBell()}}).className='event-cancel';
  if(!e.cancelled&&can(id,'attendance'))rj532ConvertButton(panel,id,'training',e.id,null,e.title,dayKey(start));
  if(!e.cancelled&&start<=new Date()){
   const records=await query(db.from('rj_training_records').select('*').eq('event_id',e.id));
   if(records.length)button('Generate / manage certificates',panel,()=>rj575EventOpen(id,e.id));
   if(records.length){let evolutionHost;button('Record / edit training evolutions',panel,()=>{const actor=user?.id,active=current,activePage=page;return rj530Editor(evolutionHost,id,'event',e.id,()=>!rj520Leaving&&user?.id===actor&&current===active&&page===activePage&&panel.isConnected);});evolutionHost=el('div','',panel);}
   const verify=el('details','',panel);el('summary','Verify attendance',verify);
   const selfTraining=await rj532SelfTraining(id);
   if(rj571Matches(rj571FocusTraining,id)&&rj571FocusTraining.id===e.id){rj571FocusTraining=null;details.open=true;verify.open=true;requestAnimationFrame(()=>verify.scrollIntoView({block:'start'}));}
   rj503BulkAttendance(verify,e,roster,records,checkins,selfTraining);
   for(const r of roster){const existing=records.find(x=>x.user_id===r.user_id);const row=el('div',(existing?.identity_at_record||r.profiles?.display_name||r.user_id)+(existing?' · '+durationText(existing.minutes)+' verified':''),verify);row.className='line';if(r.user_id!==user.id||selfTraining)button('Verify / correct',row,async()=>{const prior=existing?.minutes||e.planned_minutes;const value=prompt('Actual training duration (hours:minutes)',Math.floor(prior/60)+':'+String(prior%60).padStart(2,'0'));if(value===null)return;const match=/^(\d{1,2}):([0-5]\d)$/.exec(value.trim());const m=match?Number(match[1])*60+Number(match[2]):0;if(m<1||m>1440)throw Error('Enter duration as hours:minutes, for example 2:30');await query(db.rpc('rj532_verify',{e:e.id,u:r.user_id,m}));await loadTraining()});if(existing&&(r.user_id!==user.id||selfTraining))rj533RemoveButton(row,id,r.user_id,'training',e.id,e.title+' — '+(r.profiles?.display_name||existing.identity_at_record||r.user_id),'verified',existing.minutes,loadTraining);}
  }
 }
}

async function offerCheckin(){const params=new URL(location.href).searchParams, trainingToken=params.get('training_checkin'), calendarToken=params.get('calendar_checkin'), token=trainingToken||calendarToken||params.get('checkin');if(!token||!profile)return;let old=$('qrOffer');if(old)old.remove();let box=el('section','',$('app'));box.id='qrOffer';$('app').prepend(box);el('h3','Attendance check-in',box);button('Confirm my attendance',box,async()=>{let title=await query(db.rpc(trainingToken?'rj_training_checkin':calendarToken?'rj_calendar_checkin':'rj_checkin',{tok:token}));let url=new URL(location.href);url.searchParams.delete(trainingToken?'training_checkin':calendarToken?'calendar_checkin':'checkin');history.replaceState(null,'',url);box.remove();notice('Attendance recorded: '+title)});}
function sessionScheduleForm(parent,d,initial,fromCalendar){let f=el('section','',parent);if(!fromCalendar)f.dataset.rjStart='Schedule or back-enter';function field(label,type){let i=el('input','',el('label',label,f));i.type=type;return i}let kind=el('select','',el('label','Session type',f));el('option','Meeting',kind).value='meeting';el('option','Work session',kind).value='work';let t=field('Title','text'),dt=field('Date and time','datetime-local'),h=field('Hours','number'),m=field('Minutes','number');kind.value=initial;dt.value=(fromCalendar?calendarDay:dayKey(new Date()))+'T18:30';h.value=1;m.value=0;let n=el('textarea','',el('label','Description',f));button('Save session',f,async()=>{let hours=Number(h.value),mins=Number(m.value);if(!t.value.trim()||!dt.value||!Number.isInteger(hours)||hours<0||!Number.isInteger(mins)||mins<0||mins>59||hours*60+mins<1||hours*60+mins>1440)throw Error('Enter valid title, date and duration');await query(db.rpc('rj_create_session',{d,k:kind.value,t:t.value,dt:new Date(dt.value).toISOString(),m:hours*60+mins,n:n.value}));if(fromCalendar){let date=new Date(dt.value);calendarDay=dayKey(date);calendarMonth=new Date(date.getFullYear(),date.getMonth(),1);scheduleOpen=false;scheduleType='';await loadTraining()}else await loadAttendance()});if(!fromCalendar)button('Close',f,()=>f.closest('dialog.rj-incident-window')?rjCloseIncidentWindow():f.remove())}
// RC570 — show both attendance ledgers in the same department Attendance view.
// Read the existing rows; do not copy or create sessions to make them visible.
let rj570AttendanceTicket=0;
function rj570AttendanceEvents(sessions,calendar){
 return [...sessions.filter(s=>!s.cancelled&&['meeting','work'].includes(s.kind)).map(s=>({...s,ledger:'session',category:s.kind==='meeting'?'Meeting':'Work session'})),
  ...calendar.filter(e=>!e.cancelled&&e.attendance_enabled&&['work session','department meeting'].includes(String(e.category||'').toLowerCase())).map(e=>({...e,ledger:'calendar',category:String(e.category).toLowerCase()==='work session'?'Work session':'Meeting'}))]
 .sort((a,b)=>new Date(b.starts_at)-new Date(a.starts_at)||String(a.title||'').localeCompare(String(b.title||'')));
}
// RC573 — browse many records without mounting all of the expanded forms.
const rj573AttendanceState={scope:'',search:'',year:'all',month:'all',kind:'all',index:0,selected:null};
const rj573PageSize=10;
function rj573RecordKey(e){return e.ledger+':'+e.id;}
function rj573PageSlice(rows,index,size=rj573PageSize){
 const pages=Math.max(1,Math.ceil(rows.length/size)),page=Math.max(0,Math.min(Number(index)||0,pages-1));
 return {page,pages,first:page*size,last:Math.min(rows.length,(page+1)*size),rows:rows.slice(page*size,(page+1)*size)};
}
function rj573RecordPager(parent,rows,state,draw,valid,afterPage=null){
 parent.replaceChildren();const data=rj573PageSlice(rows,state.index);state.index=data.page;
 const count=el('p',rows.length?'Showing '+(data.first+1)+'–'+data.last+' of '+rows.length+' records':'No matching records.',parent);
 count.className='rj573-count';count.setAttribute('role','status');
 const list=el('div','',parent);list.className='rj573-record-list';
 const items=data.rows.map(r=>({record:r,node:draw(r,list)}));
 if(data.pages>1){
  const nav=el('div','',parent);nav.className='rj573-page-nav';nav.setAttribute('aria-label','Record pages');
  const change=i=>{if(!valid())return;state.index=i;rj573RecordPager(parent,rows,state,draw,valid,afterPage);parent.scrollIntoView?.({block:'start'});};
  const prev=button('‹ Previous',nav,()=>change(data.page-1));prev.disabled=data.page===0;
  el('span','Page '+(data.page+1)+' of '+data.pages,nav);
  const next=button('Next ›',nav,()=>change(data.page+1));next.disabled=data.page===data.pages-1;
 }
 if(afterPage&&items.length)void afterPage(items,()=>valid()&&list.isConnected);
}
function rj573Row(host,title,meta,extra,open,category=''){
 const row=button('',host,open);row.className='rj573-record-row';if(category)row.dataset.category=category;
 const content=el('span','',row);content.className='rj573-record-copy';el('strong',title||'Untitled record',content);el('small',meta,content);
 const badge=el('small',extra||'',content);badge.className='rj573-row-status';badge.hidden=!extra;
 const arrow=el('span','›',row);arrow.className='rj573-chevron';arrow.setAttribute('aria-hidden','true');
 return {row,badge};
}
function rj573AttendanceFilter(events,state){
 const term=state.search.trim().toLowerCase();
 return events.filter(e=>{
  const dt=new Date(e.starts_at);
  return (state.kind==='all'||e.category===state.kind)&&(state.year==='all'||String(dt.getFullYear())===state.year)&&(state.month==='all'||String(dt.getMonth()+1)===state.month)&&[e.title,e.category,e.location,e.description,dayKey(dt),dt.toLocaleDateString()].filter(Boolean).join(' ').toLowerCase().includes(term);
 });
}
async function loadAttendance(){
 const d=current,actor=user?.id,parent=clear('attendanceBody'),ticket=++rj570AttendanceTicket;
 const valid=()=>!rj520Leaving&&current===d&&user?.id===actor&&page==='attendance'&&ticket===rj570AttendanceTicket&&parent.isConnected;
 const sessionAdmin=can(d,'attendance'),calendarAdmin=can(d,'events'),scope=rj571Scope(d),state=rj573AttendanceState;
 if(state.scope!==scope)Object.assign(state,{scope,search:'',year:'all',month:'all',kind:'all',index:0,selected:null});
 const loading=el('p','Loading attendance records…',parent);loading.setAttribute('role','status');
 // Read both authoritative ledgers in stable, paginated order. No per-event
 // attendee/roster queries are made until the corresponding record is opened.
 const results=await Promise.allSettled([
  rj571ReadAll(()=>db.from('rj_sessions').select('*').eq('department_id',d).order('starts_at',{ascending:false}).order('id')),
  rj571ReadAll(()=>db.from('rj_calendar_events').select(calendarColumns).eq('department_id',d).eq('attendance_enabled',true).or('category.ilike.Work session,category.ilike.Department meeting').order('starts_at',{ascending:false}).order('id'))
 ]);
 if(!valid())return;loading.remove();
 const [legacy,general]=results;
 for(const [index,result] of results.entries())if(result.status==='rejected')el('p',(index===0?'Attendance-only sessions':'Calendar meetings and work sessions')+' could not be loaded. Results may be incomplete.',parent);if(results.some(r=>r.status==='rejected'))button('Retry unavailable records',parent,()=>loadAttendance());
 const events=rj570AttendanceEvents(legacy.status==='fulfilled'?legacy.value||[]:[],general.status==='fulfilled'?general.value||[]:[]);
 const browse=el('div','',parent),detail=el('div','',parent);detail.hidden=true;
 if(sessionAdmin||calendarAdmin)rj537MergePanel(browse,d);
 const controls=el('div','',browse);controls.className='rj573-record-controls';
 const search=personnelField(controls,'Search attendance records',state.search,'search');search.placeholder='Title, date, or location';
 const filters=el('div','',controls);filters.className='rj573-record-filters';
 const years=[...new Set(events.map(e=>String(new Date(e.starts_at).getFullYear())).filter(x=>x!=='NaN'))].sort((a,b)=>Number(b)-Number(a));
 if(state.year!=='all'&&!years.includes(state.year))state.year='all';
 const year=maintenanceSelect(filters,'Year',[['all','All years'],...years.map(y=>[y,y])],state.year);
 const month=maintenanceSelect(filters,'Month',[['all','All months'],...Array.from({length:12},(_,i)=>[String(i+1),new Date(2000,i,1).toLocaleString(undefined,{month:'short'})])],state.month);
 const kind=maintenanceSelect(filters,'Type',[['all','All activities'],['Meeting','Meetings'],['Work session','Work sessions']],state.kind);
 const out=el('div','',browse);
 const refreshList=button('Refresh records',controls,()=>loadAttendance());refreshList.className='secondary rj573-refresh';
 function browseRecords(){
  if(!valid())return;detail.hidden=true;detail.replaceChildren();browse.hidden=false;state.selected=null;
  const rows=rj573AttendanceFilter(events,state);
  rj573RecordPager(out,rows,state,(e,list)=>{
   const date=new Date(e.starts_at),row=rj573Row(list,e.title,date.toLocaleDateString()+' · '+timeText(e.starts_at)+' · '+e.category+' · '+durationText(e.minutes),date>Date.now()?'Upcoming':'Checking my attendance…',()=>openRecord(e));
   row.row.dataset.recordKey=rj573RecordKey(e);return row;
  },valid,async(items,live)=>{
   // At most two batched, member-only lookups per list page. Do not load
   // officer rosters, other attendees, or edit actions into the list.
   await Promise.all(['session','calendar'].map(async ledger=>{
    const group=items.filter(x=>x.record.ledger===ledger);if(!group.length)return;
    const key=ledger==='calendar'?'event_id':'session_id',table=ledger==='calendar'?'rj_calendar_attendance':'rj_session_attendance';
    try{
     const entries=await query(db.from(table).select(key+',user_id,actual_minutes').eq('user_id',actor).in(key,group.map(x=>x.record.id)));
     if(!live()||browse.hidden)return;
     for(const {record:e,node} of group){const own=entries.find(r=>r[key]===e.id);node.badge.textContent=own?'My attendance · '+durationText(own.actual_minutes??e.minutes):new Date(e.starts_at)>Date.now()?'Upcoming':'My attendance · Not recorded';node.badge.dataset.tone=own?'good':new Date(e.starts_at)>Date.now()?'neutral':'muted';}
    }catch{if(live()&&!browse.hidden)for(const {node} of group){node.badge.textContent='Attendance status unavailable';node.badge.dataset.tone='warning';}}
   }));
  });
 }
 function change(){state.search=search.value;state.year=year.value;state.month=month.value;state.kind=kind.value;state.index=0;browseRecords();}
 search.oninput=change;year.onchange=change;month.onchange=change;kind.onchange=change;
 async function openRecord(e,scroll=true){
  if(!valid())return;state.selected=rj573RecordKey(e);browse.hidden=true;detail.hidden=false;detail.replaceChildren();
  const record=el('section','',detail);record.className='rj573-record-detail';
  button('‹ Back to attendance records',record,()=>{const key=state.selected;browseRecords();const row=Array.from(out.querySelectorAll('.rj573-record-row')).find(n=>n.dataset.recordKey===key);row?.focus({preventScroll:true});out.scrollIntoView?.({block:'start'});}).className='rj-section-back';
  el('small',e.category+' · '+(e.ledger==='calendar'?(e.audience==='all'?'Calendar':'Calendar · Restricted'):'Attendance'),record);
  el('h3',e.title,record);el('p',new Date(e.starts_at).toLocaleDateString()+' · '+timeText(e.starts_at)+' · '+durationText(e.minutes)+' scheduled',record);
  if(e.location)el('p',e.location,record);if(e.description)el('p',e.description,record);
  const host=el('div','',record),status=el('p','Loading attendance…',host);status.setAttribute('role','status');
  const recordValid=()=>valid()&&state.selected===rj573RecordKey(e)&&record.isConnected&&!detail.hidden;
  if(scroll)record.scrollIntoView?.({block:'start'});
  await rj573AttendanceDetail({e,d,actor,host,status,valid:recordValid,sessionAdmin,calendarAdmin});
 }
 const selected=events.find(e=>rj573RecordKey(e)===state.selected);
 if(selected)await openRecord(selected,false);else browseRecords();
}

async function rj573AttendanceDetail({e,d,actor,host,status,valid,sessionAdmin,calendarAdmin}){
 try{
    const calendar=e.ledger==='calendar',table=calendar?'rj_calendar_attendance':'rj_session_attendance',key=calendar?'event_id':'session_id';
    const admin=calendar?calendarAdmin:sessionAdmin;
    const rows=await rj571ReadAll(()=>{let q=db.from(table).select('*').eq(key,e.id);if(!admin)q=q.eq('user_id',actor);return q.order('user_id');});
    if(!valid())return;
    status.remove();const own=rows.find(r=>r.user_id===actor);
    el('p',own?'Your attendance: recorded · '+durationText(own.actual_minutes??e.minutes):'Your attendance: not recorded',host);
    if(!admin)return;
    const roster=calendar?await query(db.rpc('rj_calendar_invitable',{e:e.id})).catch(()=>null):await query(db.rpc('rj_officer_roster',{d,k:'attendance'})).then(rows=>rows.map(x=>({...x,profiles:{display_name:x.display_name}}))).catch(()=>null);
    if(!valid())return;
    el('p','Recorded attendees: '+rows.length,host);
    if(roster===null)el('p','Member roster unavailable. Attendance is shown; attendee entry is unavailable until the roster loads.',host);
    for(const r of rows){
     const line=el('div','',host);line.className='line';
     el('strong',roster?.find(x=>x.user_id===r.user_id)?.display_name||roster?.find(x=>x.user_id===r.user_id)?.profiles?.display_name||'Member',line);
     el('p',durationText(r.actual_minutes??e.minutes)+(r.source?' · '+r.source:''),line);
     if(new Date(e.starts_at)<=new Date()&&(!calendar||e.audience==='all'||r.user_id===actor))rj537TimeButton(line,d,r.user_id,e.ledger,e.id,r.actual_minutes??e.minutes,loadAttendance);
    }
    if(new Date(e.starts_at)<=new Date()&&roster!==null&&(!calendar||e.audience==='all'))button('Back-enter attendees',host,()=>rj537Backfill(host,d,e.ledger,e,roster,rows,loadAttendance));
    if(calendar&&e.audience!=='all')button('Open event in Calendar',host,async()=>{
     if(!valid())return;const dt=new Date(e.starts_at);calendarDay=dayKey(dt);calendarMonth=new Date(dt.getFullYear(),dt.getMonth(),1);calendarFilter='department';scheduleOpen=false;scheduleType='';page='training';view();await loadTraining();
    });
    const qrWindow=new Date(e.starts_at).getTime()-1800000<=Date.now()&&new Date(e.starts_at).getTime()+e.minutes*60000+1800000>Date.now();
    if(qrWindow&&(!calendar||e.qr_enabled)){
     button('Show QR check-in (15 min)',host,async()=>{
      if(!valid())return;
      const token=await query(db.rpc(calendar?'rj_calendar_open':'rj_open_checkin',{e:e.id}));if(!valid())return;
      const url=new URL(location.origin+location.pathname);url.searchParams.set(calendar?'calendar_checkin':'checkin',token);host.querySelector('.qr-display')?.remove();
      const lib=await import('https://esm.sh/qrcode@1.5.4');if(!valid())return;
      const image=await (lib.default||lib).toDataURL(url.toString(),{width:300,margin:4});if(!valid())return;
      const q=el('div','',host);q.className='qr-display';const img=el('img','',q);img.alt='Scan attendance QR code';img.style.cssText='width:240px;max-width:100%;display:block';img.src=image;
      el('p','Scan with your phone camera, sign in if needed, and confirm. Code expires in 15 minutes.',q);const link=el('a','Open check-in link',q);link.href=url.toString();link.style.color='#f0d39a';
     });
     if(!calendar||e.audience==='all')button('Push QR to station',host,()=>valid()?publishStationEvent(d,e.ledger,e.id):undefined);
    }
    button(calendar?'Cancel event':'Cancel session',host,async()=>{
     if(valid()&&confirm('Cancel this '+(calendar?'event':'session')+' and notify members?')){
      await query(db.rpc(calendar?'rj_calendar_cancel':'rj_cancel_session',{e:e.id}));if(valid()){await loadAttendance();void refreshMessageBell();}
     }
    });
   }catch(err){if(valid()){status.remove();el('p','Attendance unavailable: '+(err.message||err),host);button('Retry record',host,()=>valid()?loadAttendance():undefined);}}
}

async function trainingQR(e,box){let token=await query(db.rpc('rj_open_training_checkin',{e:e.id}));let url=new URL(location.origin+location.pathname);url.searchParams.set('training_checkin',token);box.querySelector('.qr-display')?.remove();let q=el('div','',box);q.className='qr-display';let lib=await import('https://esm.sh/qrcode@1.5.4');let img=el('img','',q);img.alt='Training check-in QR';img.style.cssText='width:240px;max-width:100%;display:block';img.src=await (lib.default||lib).toDataURL(url.toString(),{width:300,margin:4});el('p','Scan and confirm attendance. Expires in 15 minutes. Officer verification is required for training credit.',q);let a=el('a','Open training check-in link',q);a.href=url.toString();a.style.color='#f0d39a';}
function editTraining(e,box){box.querySelector('.edit-training')?.remove();let f=el('section','',box);f.className='edit-training';function field(label,type,value){let i=el('input','',el('label',label,f));i.type=type;i.value=value;return i}let date=new Date(e.starts_at);let t=field('Title','text',e.title),dt=field('Date and time','datetime-local',dayKey(date)+'T'+String(date.getHours()).padStart(2,'0')+':'+String(date.getMinutes()).padStart(2,'0')),l=field('Location','text',e.location),h=field('Hours','number',Math.floor(e.planned_minutes/60)),m=field('Minutes','number',e.planned_minutes%60),n=el('textarea','',el('label','Description',f));n.value=e.description||'';button('Save changes',f,async()=>{let hours=Number(h.value),mins=Number(m.value),total=hours*60+mins;if(!t.value.trim()||!dt.value||!Number.isInteger(hours)||!Number.isInteger(mins)||hours<0||mins<0||mins>59||total<1||total>1440)throw Error('Enter valid title, date and duration');await query(db.rpc('rj_edit_training',{e:e.id,t:t.value,dt:new Date(dt.value).toISOString(),l:l.value,m:total,n:n.value}));calendarDay=dayKey(new Date(dt.value));calendarMonth=new Date(new Date(dt.value).getFullYear(),new Date(dt.value).getMonth(),1);await loadTraining()});button('Close',f,()=>f.closest('dialog.rj-incident-window')?rjCloseIncidentWindow():f.remove());}

function parseCapacity(v){if(String(v).trim()==='')return null;let n=Number(v);if(!Number.isInteger(n)||n<1||n>10000)throw Error('Capacity must be a whole number from 1 to 10000');return n;}

const ppeFields={helmet:'Helmet',jacket:'Turnout jacket',pants:'Turnout pants',boots:'Boots',gloves:'Gloves',facepiece:'SCBA facepiece'};
function personnelField(parent,label,value='',type='text'){let i=el('input','',el('label',label,parent));i.type=type;i.value=value||'';i.maxLength=150;return i}
async function personalEquipment(){
 $('personalEquipment')?.remove();let box=el('section','',$('personal'));box.id='personalEquipment';if(!profile){el('p','Save your profile first.',box);return;}
 el('h2','My PPE sizes',box);let saved=await query(db.from('rj_ppe_sizes').select('*').eq('user_id',user.id).maybeSingle());let inputs={};for(let [k,l] of Object.entries(ppeFields)){inputs[k]=personnelField(box,l,saved?.[k]);inputs[k].maxLength=100;inputs[k].placeholder='Unknown / not entered';}button('Save sizes',box,async()=>{await query(db.from('rj_ppe_sizes').upsert({user_id:user.id,...Object.fromEntries(Object.entries(inputs).map(([k,i])=>[k,i.value.trim()])),updated_at:new Date().toISOString()}));notice('PPE sizes saved')});
 el('h2','My department assignments',box);let assignments=await query(db.from('rj_member_assignments').select('*').eq('user_id',user.id));for(let a of assignments)el('p',(depts.find(d=>d.id===a.department_id)?.name||'Former department')+' · '+a.assignment,box);if(!assignments.length)el('p','No assignments recorded.',box);
 el('h2','My issued equipment',box);let rows=await query(db.from('rj_issued_equipment').select('*').eq('user_id',user.id).order('item'));for(let r of rows){let card=el('div','',box);card.className='line';el('small',depts.find(d=>d.id===r.department_id)?.name||'Former department',card);renderIssued(r,card);}if(!rows.length)el('p','No issued equipment recorded.',box);
}
function renderIssued(r,card){el('strong',r.item,card);el('p',[r.asset_number&&'Asset '+r.asset_number,r.size&&'Size '+r.size,'Issued: '+(r.issued_on||'Unknown'),'Replacement: '+(r.replacement_on||'Unknown / not scheduled'),r.returned_on?'Returned: '+r.returned_on:'Currently issued'].filter(Boolean).join(' · '),card);if(!r.returned_on&&r.replacement_on){let days=Math.ceil((new Date(r.replacement_on+'T00:00:00')-new Date(new Date().toDateString()))/86400000);if(days<=90){let p=el('p',days<0?'Replacement date passed':`Replacement due in ${days} days`,card);p.style.color=days<0?'#ff7777':'#f0d39a';}}}
// RC479: one selected member at a time, retaining existing authorization and save handlers.
var rjDirectoryState=new Map();
function rjMemberDirectory(parent,rows,key,openMember,withStatus=false){
 key=(user?.id||'')+':'+key;let state=rjDirectoryState.get(key);if(!state){state={search:'',filter:'all',selected:null,account:'all'};rjDirectoryState.set(key,state);}
 rows=[...rows].sort((a,b)=>(a.display_name||'').localeCompare(b.display_name||''));
 const matches=()=>rows.filter(r=>(!state.account||state.account==='all'||(state.account==='managed'?!!r.managed:!r.managed))&&(!state.rank||r.rank_name===state.rank)&&(state.filter==='all'||(state.filter==='inactive'?!['active','pending'].includes(r.status):r.status===state.filter))&&[r.display_name,r.rank_name,rj541RadioLabel(r),r.role].join(' ').toLowerCase().includes(state.search.toLowerCase().trim()));
 function draw(){parent.replaceChildren();const list=matches(),selected=list.find(r=>r.user_id===state.selected);if(selected){const nav=el('div','',parent);nav.className='rj-member-nav';button('‹ Back to directory',nav,()=>{state.selected=null;draw()});const i=list.indexOf(selected);button('‹ Previous',nav,()=>{state.selected=list[i-1].user_id;draw()}).disabled=i===0;button('Next ›',nav,()=>{state.selected=list[i+1].user_id;draw()}).disabled=i===list.length-1;el('p',`${i+1} of ${list.length}`,parent);el('h2',selected.display_name,parent);el('p',[selected.rank_name,selected.status,selected.role,rj541RadioLabel(selected),selected.managed?'Department managed':'Registered'].filter(Boolean).join(' · '),parent);const body=el('div','',parent);Promise.resolve(openMember(selected,body)).catch(e=>{if(body.isConnected)el('p',e.message||String(e),body)});return;}
 state.selected=null;el('p',`${rows.length} members`+(withStatus?` · ${rows.filter(r=>r.status==='pending').length} pending`:''),parent);const search=personnelField(parent,'Search members',state.search);search.type='search';let filter;if(withStatus){filter=el('select','',el('label','Membership status',parent));for(const [v,l] of [['all','All members'],['active','Active'],['pending','Pending'],['inactive','Inactive']])el('option',l,filter).value=v;filter.value=state.filter;}
 const accountFilter=el('select','',el('label','Account type',parent));for(const [v,l] of [['all','All members'],['managed','Department managed'],['registered','Registered']])el('option',l,accountFilter).value=v;accountFilter.value=state.account||'all';accountFilter.onchange=()=>{state.account=accountFilter.value;render()};const rankFilter=key.includes(':personnel:')?el('select','',el('label','Rank',parent)):null;if(rankFilter){el('option','All ranks',rankFilter).value='';for(const rank of [...new Set(rows.map(r=>r.rank_name).filter(Boolean))].sort())el('option',rank,rankFilter).value=rank;rankFilter.value=state.rank||'';}const results=el('div','',parent);function render(){results.replaceChildren();const visible=matches();if(!visible.length)el('p','No matching members.',results);for(const r of visible){const row=el('div','',results);row.className='line';const b=button(r.display_name||r.user_id,row,()=>{state.selected=r.user_id;draw();parent.scrollIntoView({block:'start'});});b.className='rj-member-link';if(key.includes(':personnel:')){row.classList.add('rj-roster-card');const avatar=el('span',(r.display_name||'?').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase(),row);avatar.className='rj-roster-avatar';row.prepend(avatar);b.textContent=(r.display_name||r.user_id)+'  ›';}el('small',[r.rank_name,r.status,r.role,rj541RadioLabel(r),r.managed?'Department managed':'Registered'].filter(Boolean).join(' · '),row);}}search.oninput=()=>{state.search=search.value;render()};if(filter)filter.onchange=()=>{state.filter=filter.value;render()};if(rankFilter)rankFilter.onchange=()=>{state.rank=rankFilter.value;render()};render();}
 draw();
}
async function loadPersonnel(){const d=current,parent=clear('personnelBody');if(!d)return;const roster=await query(db.rpc('rj_personnel_roster',{d})),extra=await query(db.rpc('rj_extra_ranks',{d})),managed=await rj511ManagedMap(d);if(current!==d||page!=='personnel')return;const admin=members.some(m=>m.department_id===d&&m.status==='active'&&m.role==='admin');if(admin){const ranks=await query(db.from('ranks').select('*').eq('department_id',d).order('sort_order'));if(current!==d||page!=='personnel')return;rj511AddControl(parent,d,ranks);}for(const r of roster){r.managed=managed.get(r.user_id);r.rank_name=[r.rank_name,...extra.filter(x=>x.user_id===r.user_id).map(x=>x.rank_name)].filter(Boolean).filter((v,i,a)=>a.indexOf(v)===i).join(' · ');}if(admin||can(d,'events'))rj549NotificationPanel(parent,d,roster);const directory=el('div','',parent);rjMemberDirectory(directory,roster,`personnel:${d}`,async(r,body)=>{rj564MemberMenu(d,r,body,true,admin);});}
async function memberDetails(d,r,parent,part){
 if(part==='assignments'&&members.some(m=>m.department_id===d&&m.status==='active'&&m.role==='admin')){let a=await query(db.from('rj_member_assignments').select('*').eq('department_id',d).eq('user_id',r.user_id));el('h3','Duty assignments',parent);for(let x of a){let row=el('div',x.assignment,parent);button('Remove',row,async()=>{if(!confirm('Remove assignment?'))return;await query(db.from('rj_member_assignments').delete().eq('department_id',d).eq('user_id',r.user_id).eq('assignment',x.assignment));parent.replaceChildren();await memberDetails(d,r,parent,'assignments')})}let assignment=personnelField(parent,'Add assignment');assignment.maxLength=100;button('Add assignment',parent,async()=>{if(!assignment.value.trim())throw Error('Enter assignment');await query(db.from('rj_member_assignments').insert({department_id:d,user_id:r.user_id,assignment:assignment.value.trim()}));parent.replaceChildren();await memberDetails(d,r,parent,'assignments')});}
 if(part==='equipment'&&can(d,'equipment')){el('h3','Member PPE sizes',parent);let sizes=await query(db.from('rj_ppe_sizes').select('*').eq('user_id',r.user_id).maybeSingle());for(let [k,l] of Object.entries(ppeFields))el('p',l+': '+(sizes?.[k]||'Unknown'),parent);
 el('h3','Issued equipment',parent);let items=await query(db.from('rj_issued_equipment').select('*').eq('department_id',d).eq('user_id',r.user_id).order('item'));for(let x of items){let card=el('section','',parent);renderIssued(x,card);button('Edit equipment',card,()=>equipmentForm(d,r,parent,x,card));}button('+ Issue equipment',parent,()=>equipmentForm(d,r,parent,null,parent));}if(part==='certifications'&&can(d,'qualifications'))await memberQualifications(d,r,parent);
}
function equipmentForm(d,r,parent,x,host){host.querySelector('.equipment-form')?.remove();let f=el('section','',host);f.className='equipment-form';const service=inventorySectionField(f,x||{service_section:'unclassified'});let item=personnelField(f,'Equipment name (e.g. AED, radio, helmet)',x?.item),asset=personnelField(f,'Department equipment number',x?.asset_number),size=personnelField(f,'Size',x?.size),issued=personnelField(f,'Issue date (blank = unknown)',x?.issued_on,'date'),replacement=personnelField(f,'Replacement / expiration date (blank = unknown)',x?.replacement_on,'date'),returned=personnelField(f,'Return date (blank = still issued)',x?.returned_on,'date');button('Save equipment',f,async()=>{if(!item.value.trim())throw Error('Enter equipment name');let data={service_section:service.value,item:item.value.trim(),asset_number:asset.value.trim(),size:size.value.trim(),issued_on:issued.value||null,replacement_on:replacement.value||null,returned_on:returned.value||null};if(x)await query(db.from('rj_issued_equipment').update(data).eq('id',x.id).eq('department_id',d));else await query(db.from('rj_issued_equipment').insert({...data,department_id:d,user_id:r.user_id}));parent.replaceChildren();await memberDetails(d,r,parent,'equipment')});button('Close',f,()=>f.closest('dialog.rj-incident-window')?rjCloseIncidentWindow():f.remove());}

// Alpha 0.4.6 — personal qualifications and department review.
function qualificationState(q){
 if(q.status!=='verified')return [q.status==='pending'?'Pending verification':'Denied','#e4b56c'];
 if(q.expiry_kind==='none')return ['Verified · no expiration','#72d99a'];
 if(q.expiry_kind==='unknown')return ['Verified · expiration unknown','#e4b56c'];
 let days=Math.round((Date.parse(q.expires_on+'T00:00:00Z')-Date.parse(dayKey(new Date())+'T00:00:00Z'))/86400000);
 return days<0?['Expired','#ff7777']:days<=90?[`Renewal due in ${days} days (${days<=30?'30':days<=60?'60':'90'}-day window)`,'#e4b56c']:['Current','#72d99a'];
}
function qualificationCard(q,parent){let box=el('div','',parent);box.className='line';el('strong',q.title,box);el('p',q.category+' · '+q.issuer,box);el('small','Earned: '+(q.earned_on||'Unknown')+' · Expiration: '+(q.expires_on|| (q.expiry_kind==='none'?'None':'Unknown')),box);let [state,color]=qualificationState(q);let p=el('p',state,box);p.style.color=color;if(q.credential_number)el('p','Credential #: '+q.credential_number,box);if(q.notes)el('p',q.notes,box);if(q.review_note)el('p','Review: '+q.review_note,box);evidencePanel('qualification',q,box);return box;}
async function personalQualifications(parent=page==='memberProfile'?$('memberProfileBody'):$('personal')){
 $('personalQualifications')?.remove();let box=el('section','',parent);box.id='personalQualifications';el('h2','My qualifications',box);if(!profile){el('p','Save your profile first.',box);return;}
 let rows=await query(db.from('rj_qualifications').select('*').eq('user_id',user.id).order('entered_at',{ascending:false}));for(let q of rows){let card=qualificationCard(q,box);el('small','Review department: '+(depts.find(d=>d.id===q.department_id)?.name||'Former department'),card);}if(!rows.length)el('p','No qualifications recorded.',box);
 let allowed=[];for(let m of members.filter(m=>m.status==='active')){let f=await query(db.from('modules').select('enabled').eq('department_id',m.department_id).eq('module','personnel'));if(f.some(x=>x.enabled))allowed.push(m);}
 if(allowed.length){let target=el('select','',el('label','Department for verification',box));for(let m of allowed)el('option',depts.find(d=>d.id===m.department_id)?.name||m.department_id,target).value=m.department_id;if(allowed.some(m=>m.department_id===current))target.value=current;let host=el('div','',box);button('+ Submit qualification',box,async()=>{host.replaceChildren();await qualificationForm(target.value,user.id,host,()=>personalQualifications(parent))});}
}
async function memberQualifications(d,r,parent){let box=el('div','',parent);el('h3','Qualifications',box);el('small','Supporting documents are optional. An authorized officer can verify a credential using known certification information.',box);let rows=await query(db.from('rj_qualifications').select('*').eq('department_id',d).eq('user_id',r.user_id).order('entered_at',{ascending:false}));let refresh=async()=>{parent.replaceChildren();await memberDetails(d,r,parent,'certifications')};const actor=user?.id,own=r.user_id===actor,selfAllowed=own&&await rj514aSelfCert(d);if(user?.id!==actor||current!==d||!box.isConnected)return;for(let q of rows){let card=qualificationCard(q,box);if(!own||selfAllowed){const controls=el('div','',card);const editHost=el('div','',controls);const edit=button('Edit / renew certification',controls,()=>rj580EditQualification(d,q,editHost,refresh));edit.className='secondary';controls.insertBefore(edit,editHost);const evidence=card.querySelector('details');if(evidence?.parentElement===card)card.insertBefore(controls,evidence);}if(q.status==='pending'){if(own&&!selfAllowed)el('small','Another administrator must verify your qualification.',card);else for(let approve of (own?[true]:[true,false]))button(own?'Verify my certification (beta)':approve?'Verify':'Deny',card,async()=>{if(user?.id!==actor||current!==d||!box.isConnected)return;let n=rj514aReviewNote(own);if(n===null)return;await query(db.rpc('rj_review_qualification',{q:q.id,approve,n}));void refreshQualificationCount();await refresh()});}}if(!rows.length)el('p','No qualifications submitted to this department.',box);let host=el('div','',box);button('+ Enter qualification',box,async()=>{host.replaceChildren();await qualificationForm(d,r.user_id,host,refresh)});}
// RC580 — edit the original credential, not a duplicate. Verify revised
// details explicitly; document attachment is optional.
function rj580EditQualification(d,q,host,refresh){
 if(current!==d||!can(d,'qualifications')||!host.isConnected)return;
 host.replaceChildren();const f=el('section','',host);f.className='rj580-cert-edit';
 el('h3','Edit / renew certification',f);
 el('p','Update the existing '+q.title+' record. Supporting documents are optional; an authorized officer must independently confirm verified details.',f).className='muted';
 const actor=user?.id,valid=()=>!rj520Leaving&&user?.id===actor&&current===d&&f.isConnected&&can(d,'qualifications');
 const keys=['category','title','issuer','credential_number','earned_on','expiry_kind','expires_on','notes','status','reviewed_by','reviewed_at','review_note'];
 const expected=Object.fromEntries(keys.map(k=>[k,q[k]??null]));
 const category=el('select','',el('label','Category',f));for(const k of ['Fire','EMS','Rescue','Driver/Operator','Instructor','Other'])el('option',k,category).value=k;category.value=q.category;
 const title=personnelField(f,'Certification title',q.title),issuer=personnelField(f,'Issuing authority',q.issuer),number=personnelField(f,'Certification / license number',q.credential_number);
 const earned=personnelField(f,'Date earned (optional)',q.earned_on,'date');earned.max=dayKey(new Date());
 const kind=el('select','',el('label','Expiration type',f));for(const [v,l] of [['unknown','Unknown'],['none','No expiration'],['date','Expires on a date']])el('option',l,kind).value=v;kind.value=q.expiry_kind;
 const expiry=personnelField(f,'Expiration date',q.expires_on,'date');
 const updateExpiry=()=>{expiry.parentElement.hidden=kind.value!=='date';expiry.required=kind.value==='date';};kind.onchange=updateExpiry;updateExpiry();
 const notes=el('textarea','',el('label','Notes (optional)',f));notes.value=q.notes||'';notes.maxLength=4000;
 const why=el('textarea','',el('label','Reason / verification note (required)',f));why.maxLength=1000;why.placeholder='Example: confirmed credential number and expiration with member or issuer.';
 el('small','Do not put credential numbers in the revision reason; use the dedicated number field.',f);
 let attestation=null;
 if(q.status==='verified'){
  const label=el('label','',f);label.className='rj580-attest';attestation=el('input','',label);attestation.type='checkbox';label.append(document.createTextNode(' I have confirmed the revised certification information and reaffirm verification.'));
 }else el('p','Saving changes returns this record to the normal certification review queue.',f).className='muted';
 const status=el('p','',f);status.className='rj580-edit-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const actions=el('div','',f);actions.className='rj580-edit-actions';
 let busy=false;
 const save=button(q.status==='verified'?'Save and confirm verification':'Save and submit for review',actions,async()=>{
  if(!valid()||busy)return;
  const p={category:category.value,title:title.value.trim(),issuer:issuer.value.trim(),credential_number:number.value.trim(),earned_on:earned.value||null,expiry_kind:kind.value,expires_on:kind.value==='date'?expiry.value||null:null,notes:notes.value};
  const reason=why.value.trim();
  function error(message){status.textContent=message;status.dataset.tone='error';}
  if(!p.category||!p.title||!p.issuer||!p.expiry_kind||p.expiry_kind==='date'&&!p.expires_on){error('Enter a title, issuer and applicable expiration date.');return;}
  if(p.earned_on&&p.expires_on&&p.expires_on<p.earned_on){error('Expiration cannot precede the earned date.');return;}
  if(!reason){error('Enter a brief reason / verification note.');why.focus();return;}
  if(attestation&&!attestation.checked){error('Confirm that you verified the revised certification details.');attestation.focus();return;}
  busy=true;save.disabled=true;cancel.disabled=true;status.dataset.tone='neutral';status.textContent='Saving certification…';
  try{await query(db.rpc('rj580_edit_qualification',{d,q:q.id,p,expected,confirm_verified:!!attestation?.checked,reason}));}
  catch(e){if(valid())error('Unable to save: '+(e.message||String(e)));busy=false;save.disabled=false;cancel.disabled=false;return;}
  if(!valid())return;
  status.textContent='Certification updated.';status.dataset.tone='success';
  void refreshQualificationCount();
  try{await refresh();notice('Certification updated.');}catch(e){if(f.isConnected){status.textContent='Saved, but refreshing failed. Reopen the member certification list.';status.dataset.tone='success';}notice('Certification saved; reopen list to see changes.');}
 });
 const cancel=button('Cancel',actions,()=>{if(!busy)host.replaceChildren();});cancel.className='secondary';
}
async function qualificationForm(d,u,host,refresh){let f=el('section','',host);el('h3','Qualification details',f);el('small','Supporting documents are optional. The certificate can be verified by an authorized officer based on confirmed details.',f);let c=el('select','',el('label','Category',f));for(let name of ['Fire','EMS','Rescue','Driver/Operator','Instructor','Other'])el('option',name,c).value=name;let presets=el('select','',el('label','Suggested qualifications (optional)',f));el('option','Choose or enter your own',presets).value='';let t=personnelField(f,'Qualification title');let i=personnelField(f,'Issuing authority');let num=personnelField(f,'Certification / license number (optional)');let earned=personnelField(f,'Date earned (blank = unknown)','','date');earned.max=dayKey(new Date());let k=el('select','',el('label','Expiration type',f));for(let [v,l] of [['unknown','Unknown'],['none','No expiration'],['date','Expires on a date']])el('option',l,k).value=v;let expiry=personnelField(f,'Expiration date','','date');expiry.parentElement.hidden=true;k.onchange=()=>{expiry.parentElement.hidden=k.value!=='date';if(k.value!=='date')expiry.value=''};let notes=el('textarea','',el('label','Notes / certificate reference',f));notes.maxLength=4000;let types=await query(db.from('cert_types').select('name').eq('department_id',d).eq('archived',false).order('name'));let suggestions={Fire:['Firefighter I','Firefighter II','Fire Officer I','Fire Officer II','Fire Officer III','Fire Officer IV','Hazmat Awareness','Hazmat Operations','Hazmat Technician','FAST/RIT'],EMS:[...new Set([...types.map(x=>x.name),'CPR/AED'])],Rescue:['Technical rescue'], 'Driver/Operator':['Driver/Operator','Pump Operator','EVOC'],Instructor:['Fire Instructor'],Other:[]};function updatePresets(){presets.replaceChildren();el('option','Choose or enter your own',presets).value='';for(let name of suggestions[c.value])el('option',name,presets).value=name;}c.onchange=updatePresets;presets.onchange=()=>{if(presets.value)t.value=presets.value};updatePresets();const status=el('p','',f);status.setAttribute('role','status');status.setAttribute('aria-live','polite');const submit=button('Submit for verification',f,async()=>{status.textContent='';if(!t.value.trim()||!i.value.trim()||(k.value==='date'&&!expiry.value)){status.style.color='#ff9999';status.textContent='Enter qualification title, issuing authority and applicable expiration date.';(!t.value.trim()?t:!i.value.trim()?i:expiry).focus();return;}submit.disabled=true;status.style.color='#e4b56c';status.textContent='Submitting certification…';try{await query(db.rpc('rj_submit_qualification',{d,u,c:c.value,t:t.value.trim(),i:i.value.trim(),num:num.value.trim(),earned:earned.value||null,k:k.value,expiry:k.value==='date'?expiry.value:null,n:notes.value}));}catch(e){status.style.color='#ff9999';status.textContent='Submission failed: '+(e.message||String(e))+(e.code?' ('+e.code+')':'')+(e.details?' — '+e.details:'');submit.disabled=false;return;}status.style.color='#72d99a';status.textContent='Certification saved and submitted for verification.';submit.textContent='Submitted';void refreshQualificationCount();try{await refresh();const parent=$('personalQualifications')||host.closest('section');if(parent?.isConnected){const confirmation=el('p','Certification submitted for verification.',null);confirmation.setAttribute('role','status');confirmation.style.color='#72d99a';parent.prepend(confirmation);}notice('Qualification submitted to the selected department’s verification queue.');}catch(e){status.textContent='Certification submitted, but refreshing the list failed: '+(e.message||String(e));notice(status.textContent);}});button('Close',f,()=>f.closest('dialog.rj-incident-window')?rjCloseIncidentWindow():f.remove());}

const calendarColumns='id,department_id,category,title,starts_at,minutes,location,description,audience,rsvp_enabled,attendance_enabled,qr_enabled,max_participants,cancelled';
const eventColors={'Department meeting':'#5899e8','Work session':'#e4a53b','Community event':'#b98be5','Fundraiser':'#d5be55','District meeting':'#47bfc5','Selectboard meeting':'#ff79c6','Other':'#e0e0e0'};
async function generalEventForm(parent,d,host=null,initial=null){
 parent.querySelector('.general-form')?.remove();let f=el('section','',parent);f.className='general-form';if(host)host.append(f);else parent.querySelector('.calendar-actions').after(f);el('h3','Schedule event',f);
 let category=el('select','',el('label','Event category',f));for(let k of Object.keys(eventColors))el('option',k,category).value=k;el('option','Custom category',category).value='custom';let custom=personnelField(f,'Custom category');custom.parentElement.hidden=true;category.onchange=()=>custom.parentElement.hidden=category.value!=='custom';if(initial){category.value=initial;category.parentElement.hidden=true;category.onchange();}
 let title=personnelField(f,'Title'),dt=personnelField(f,'Date and time',calendarDay+'T18:30','datetime-local'),h=personnelField(f,'Hours','1','number'),m=personnelField(f,'Minutes','0','number'),loc=personnelField(f,'Location'),desc=el('textarea','',el('label','Description',f));desc.maxLength=4000;
 let a=el('select','',el('label','Who can see this event?',f));for(let [v,l] of [['all','All department members'],['admins','Department administrators only'],['selected','Selected members'],['assignments','Specific duty assignments'],['personal','Only me']])el('option',l,a).value=v;a.value=['Work session','Department meeting'].includes(category.value)?'all':'selected';
 let roster=await officerRoster(d,'events');
 let peopleBox=el('div','',f),groupsBox=el('div','',f),people=[],groups=[];function check(host,label,value,arr){let l=el('label','',host),c=el('input','',l);c.type='checkbox';c.value=value;l.append(document.createTextNode(label));arr.push(c);return c;}
 for(let x of roster)check(peopleBox,x.display_name,x.user_id,people);let assignments=await query(db.rpc('rj_event_assignments',{d}));for(let x of [...new Set(assignments.map(x=>x.assignment))].sort())check(groupsBox,x,x,groups);if(!groups.length)el('p','No accessible duty assignments configured.',groupsBox);function audienceChange(){peopleBox.hidden=a.value!=='selected';groupsBox.hidden=a.value!=='assignments';}a.onchange=audienceChange;audienceChange();
 let r=check(f,'Enable RSVP','',[]),b=check(f,'Track attendance','',[]),q=check(f,'Enable QR check-in','',[]);r.checked=true;el('small','New future events notify invited members with Events phone notifications enabled. RSVP is available in Calendar.',f);b.checked=['Work session','Department meeting'].includes(category.value);q.disabled=!b.checked;b.onchange=()=>{q.disabled=!b.checked;if(!b.checked)q.checked=false};let cap=personnelField(f,'Maximum participants (blank = unlimited)','','number');r.onchange=()=>{cap.disabled=!r.checked;if(!r.checked)cap.value=''};
 button('Save event',f,async()=>{let hours=Number(h.value),mins=Number(m.value),total=hours*60+mins;let k=category.value==='custom'?custom.value.trim():category.value;if(!k||!title.value.trim()||!dt.value||!Number.isInteger(hours)||!Number.isInteger(mins)||hours<0||mins<0||mins>59||total<1||total>1440)throw Error('Enter valid event details and duration');await query(db.rpc('rj_calendar_create',{d,k,t:title.value,dt:new Date(dt.value).toISOString(),m:total,l:loc.value,n:desc.value,a:a.value,people:a.value==='selected'?people.filter(x=>x.checked).map(x=>x.value):[],groups:a.value==='assignments'?groups.filter(x=>x.checked).map(x=>x.value):[],r:r.checked,b:b.checked,q:q.checked,cap:r.checked?parseCapacity(cap.value):null}));let date=new Date(dt.value);calendarDay=dayKey(date);calendarMonth=new Date(date.getFullYear(),date.getMonth(),1);scheduleOpen=false;scheduleType='';await loadTraining();notice('Event saved. Future events are queued for invited members with event notifications enabled.');});if(!host)button('Close',f,()=>f.closest('dialog.rj-incident-window')?rjCloseIncidentWindow():f.remove());
}
async function renderGeneralEvent(e,parent){let box=el('section','',parent);box.className='event-card';box.style.borderLeft='4px solid '+(eventColors[e.category]||'#ddd');let dept=depts.find(d=>d.id===e.department_id);el('small',e.category+' · '+(dept?.code||dept?.name||'Department')+(e.audience&&e.audience!=='all'?' · Restricted':''),box);el('h3',e.title+(e.cancelled?' · Cancelled':''),box);let start=new Date(e.starts_at),end=new Date(start.getTime()+e.minutes*60000);el('p',timeText(start)+'–'+timeText(end)+' · '+durationText(e.minutes),box);if(e.location)el('p',e.location,box);if(e.description)el('p',e.description,box).className='event-description';let admin=can(e.department_id,'events');
 if(e.legacy){if(can(e.department_id,'attendance'))button('Cancel event',box,async()=>{if(confirm('Cancel this session and notify members?')){await query(db.rpc('rj_cancel_session',{e:e.id}));await loadTraining();void refreshMessageBell();}});button('Open attendance records',box,async()=>{current=e.department_id;$('activeTop').value=current;$('active').value=current;page='attendance';view();await loadAttendance()});return;}
 if(e.rsvp_enabled){let replies=await query(db.from('rj_calendar_rsvp').select('*').eq('event_id',e.id)),count=Number(await query(db.rpc('rj_calendar_count',{e:e.id}))),cap=e.max_participants;let head=el('div','',box);head.className='capacity-head';el('strong',cap?`${count} / ${cap}`:`${count} confirmed`,head);if(cap){el('span',`${Math.max(0,cap-count)} spaces remaining`,head).className='capacity-label';let bar=el('div','',box);bar.className='capacity-meter';el('div','',bar).style.width=Math.min(100,count/cap*100)+'%';}let own=replies.find(x=>x.user_id===user.id);el('small','Your RSVP: '+(own?.response||'Not answered'),box);if(!e.cancelled&&start>new Date()){let choices=el('div','',box);choices.className='rsvp-choices';for(let r of ['yes','maybe','no'])button(r[0].toUpperCase()+r.slice(1),choices,async()=>{await query(db.rpc('rj_calendar_reply',{e:e.id,r}));await loadTraining()}).className='rsvp-choice '+r+(own?.response===r?' selected':'');}}
 let rows=e.attendance_enabled?await query(db.from('rj_calendar_attendance').select('*').eq('event_id',e.id)):[];if(e.attendance_enabled)el('p',rows.some(x=>x.user_id===user.id)?'Your attendance: recorded':'Your attendance: not recorded',box);if(!admin)return;let details=el('details','',box);details.className='event-admin';el('summary','Event Admin',details);let panel=el('div','',details);panel.className='event-admin-panel';let roster=await query(db.rpc('rj_calendar_invitable',{e:e.id}));if(e.rsvp_enabled){let r=await query(db.from('rj_calendar_rsvp').select('*').eq('event_id',e.id));let list=el('details','',panel);el('summary','Individual RSVP responses ('+r.length+')',list);for(let x of r)el('p',(roster.find(y=>y.user_id===x.user_id)?.display_name||'Former member')+' · '+x.response,list);}
 if(e.attendance_enabled){el('p','Recorded attendees: '+rows.length,panel);for(let x of rows){const line=el('div','',panel);line.className='line';el('strong',roster.find(y=>y.user_id===x.user_id)?.display_name||'Former member',line);el('p',durationText(x.actual_minutes??e.minutes)+' · '+x.source,line);if(!e.cancelled&&start<=new Date()&&['Work session','Department meeting'].includes(e.category)&&(e.audience==='all'||x.user_id===user.id))rj537TimeButton(line,e.department_id,x.user_id,'calendar',e.id,x.actual_minutes??e.minutes,loadTraining);}if(!e.cancelled&&e.qr_enabled&&start.getTime()-1800000<=Date.now()&&end.getTime()+1800000>Date.now())button('Show QR check-in (15 min)',panel,async()=>{let token=await query(db.rpc('rj_calendar_open',{e:e.id}));let url=new URL(location.origin+location.pathname);url.searchParams.set('calendar_checkin',token);panel.querySelector('.qr-display')?.remove();let div=el('div','',panel);div.className='qr-display';let lib=await import('https://esm.sh/qrcode@1.5.4');let img=el('img','',div);img.alt='Attendance QR';img.style.cssText='width:240px;max-width:100%';img.src=await (lib.default||lib).toDataURL(url.toString(),{width:300,margin:4});el('p','Expires in 15 minutes.',div);let link=el('a','Open check-in link',div);link.href=url.toString();link.style.color='#f0d39a';});if(!e.cancelled&&e.audience==='all'&&e.qr_enabled&&start.getTime()-1800000<=Date.now()&&end.getTime()+1800000>Date.now())button('Push QR to station',panel,()=>publishStationEvent(e.department_id,'calendar',e.id));if(!e.cancelled&&start<=new Date())button('Back-enter attendees',panel,()=>{if(['Work session','Department meeting'].includes(e.category)&&e.audience==='all')return rj537Backfill(panel,e.department_id,'calendar',e,roster,rows,loadTraining);let form=el('div','',panel),checks=[];for(let x of roster.filter(x=>!rows.some(y=>y.user_id===x.user_id))){let label=el('label','',form),c=el('input','',label);c.type='checkbox';c.value=x.user_id;label.append(document.createTextNode(x.display_name));checks.push(c);}button('Save attendance',form,async()=>{await query(db.rpc('rj_calendar_back',{e:e.id,people:checks.filter(x=>x.checked).map(x=>x.value)}));await loadTraining()});button('Close',form,()=>form.remove());});}
 if(!e.cancelled)button('Cancel event',panel,async()=>{if(confirm('Cancel this event and notify members?')){await query(db.rpc('rj_calendar_cancel',{e:e.id}));await loadTraining();void refreshMessageBell()}});
}

// Alpha 0.4.8 — private supporting evidence, loaded on demand.
function evidencePanel(kind,record,parent){
 const detail=el('details','',parent); detail.className='evidence-panel';
 el('summary','Supporting documents',detail); const body=el('div','',detail);
 const prefix=kind+'/'+record.id;
 async function load(){
  body.replaceChildren();
  const files=await query(db.storage.from('rj-evidence').list(prefix,{limit:100,sortBy:{column:'name',order:'asc'}}));
  for(const file of files){
   if(!file.id)continue;
   const name=file.name.slice(37);const row=el('div','',body);
   button('Download '+name,row,async()=>{
    const blob=await query(db.storage.from('rj-evidence').download(prefix+'/'+file.name));
    const url=URL.createObjectURL(blob); const a=el('a','',document.body); a.href=url;a.download=name;a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
   });
  }
  if(!files.length)el('p','No supporting documents uploaded.',body);
  const canWrite=record.status==='pending'&&members.some(m=>m.department_id===record.department_id&&m.status==='active'&&(can(record.department_id,kind==='qualification'?'qualifications':'training')||record.user_id===user.id));
  if(canWrite){
   const input=el('input','',el('label','Add certificate or evidence (PDF, JPG, PNG; up to 10 MB)',body)); input.type='file';input.accept='.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png';
   button('Upload document',body,async()=>{
    const file=input.files?.[0];if(!file)throw Error('Choose a file first');
    if(!['application/pdf','image/jpeg','image/png'].includes(file.type)||file.size>10485760||file.size===0)throw Error('Choose a nonempty PDF, JPEG or PNG up to 10 MB');
    const name=file.name.replace(/[^A-Za-z0-9_.-]/g,'_').slice(0,120)||'document';
    await query(db.storage.from('rj-evidence').upload(prefix+'/'+crypto.randomUUID()+'_'+name,file,{contentType:file.type,upsert:false}));
    await load();notice('Supporting document uploaded.');
   });
  }else el('small','Documents are read-only after review.',body);
 }
 detail.addEventListener('toggle',()=>{if(detail.open)wrap(load)()});
}

async function permissionEditor(d,x,row){
 row.querySelector('.permission-editor')?.remove();const panel=el('section','',row);panel.className='permission-editor';
 el('h3','Delegated Permissions',panel);el('small','Members can receive these permissions without holding officer rank. Permissions are independent of rank and duty assignments.',panel);
 const rows=await query(db.from('rj_officer_permissions').select('*').eq('department_id',d).eq('user_id',x.user_id));
 for(const [k,label] of Object.entries(permissionLabels)){const l=el('label','',panel),c=el('input','',l);c.type='checkbox';c.checked=rows.some(p=>p.permission===k);l.append(document.createTextNode(label));c.onchange=wrap(async()=>{const enabled=c.checked;c.disabled=true;try{await query(db.rpc('rj_set_permission',{d,u:x.user_id,k,enabled}));notice('Permission saved.')}catch(e){c.checked=!enabled;throw e}finally{c.disabled=false}});}
 if(!row.closest('.rj564-profile-panel'))button('Close',panel,()=>panel.remove());
}

// Alpha 0.4.10 — annual requirements and historical CSV import.
async function trainingRequirements(parent,d){
 const box=el('section','',parent);el('h2','Annual training requirements',box);
 el('small','Verified records credited to this department only. Scheduled training years use UTC. Requirements apply to each selected year using current targets.',box);
 const year=el('input','',el('label','Reporting year',box));year.type='number';year.min='1900';year.max='2100';year.value=new Date().getFullYear();
 const results=el('div','',box);
 async function progress(){let y=Number(year.value);if(!Number.isInteger(y)||y<1900||y>2100)throw Error('Enter a year from 1900 to 2100');const rows=await query(db.rpc('rj_requirement_progress',{d,y}));results.replaceChildren();if(!rows.length)el('p','No active requirements configured.',results);for(const r of rows){const line=el('div','',results);line.className='line';el('strong',r.label,line);el('p',durationText(Number(r.credited_minutes))+' / '+durationText(r.target_minutes),line);const meter=el('div','',line);meter.className='capacity-meter';el('div','',meter).style.width=Math.min(100,100*Number(r.credited_minutes)/r.target_minutes)+'%';el('small',Number(r.credited_minutes)>=r.target_minutes?'Complete':'Remaining: '+durationText(r.target_minutes-Number(r.credited_minutes)),line);}}
 year.onchange=wrap(progress);await progress();
 if(!can(d,'training'))return;
 const admin=el('details','',box);admin.className='event-admin';el('summary','Training Requirements Admin',admin);
 const form=el('div','',admin);const label=el('input','',el('label','Requirement name',form));label.maxLength=150;
 const title=el('input','',el('label','Exact training title (blank = all verified training)',form));title.maxLength=150;
 const h=el('input','',el('label','Annual target hours',form));h.type='number';h.min='0';h.max='8760';h.value='2';
 const m=el('input','',el('label','Additional minutes',form));m.type='number';m.min='0';m.max='59';m.value='0';
 button('Add requirement',form,async()=>{const total=Number(h.value)*60+Number(m.value);if(!label.value.trim()||!Number.isInteger(Number(h.value))||!Number.isInteger(Number(m.value))||Number(h.value)<0||Number(m.value)<0||Number(m.value)>59||total<1||total>525600)throw Error('Enter a valid name and duration');await query(db.from('rj_training_requirements').insert({department_id:d,label:label.value.trim(),match_title:title.value.trim(),target_minutes:total}));await loadTraining()});
 const defs=await query(db.from('rj_training_requirements').select('*').eq('department_id',d).order('label'));for(const r of defs){let line=el('div','',admin);el('p',r.label+' · '+durationText(r.target_minutes)+(r.active?'':' · Archived'),line);button(r.active?'Archive':'Restore',line,async()=>{await query(db.from('rj_training_requirements').update({active:!r.active}).eq('id',r.id));await loadTraining()});}
 const imp=el('details','',box);imp.className='event-admin';el('summary','Historical CSV import',imp);await historicalCSV(imp,d);
}
function parseTrainingCSV(s){
 s=s.replace(/^\uFEFF/,'');let rows=[],row=[],field='',quoted=false,closed=false;
 for(let i=0;i<s.length;i++){let c=s[i];if(quoted){if(c==='"'){if(s[i+1]==='"'){field+='"';i++}else{quoted=false;closed=true}}else field+=c;continue}
 if(c==='"'){if(field||closed)throw Error('Unexpected quote in CSV');quoted=true;continue}if(c===','||c==='\n'||c==='\r'){row.push(field);field='';closed=false;if(c!==','){if(c==='\r'&&s[i+1]==='\n')i++;if(row.some(v=>v.trim()))rows.push(row);row=[]}continue}if(closed)throw Error('Unexpected characters after quoted field');field+=c;}
 if(quoted)throw Error('Unclosed quoted field');row.push(field);if(row.some(v=>v.trim()))rows.push(row);return rows;
}
async function historicalCSV(parent,d){
 const roster=await officerRoster(d,'training');const headers=['user_id','title','provider','completed_on','minutes','description'];
 el('p','Use registered active member IDs. Dates: YYYY-MM-DD. Duration: total minutes. Up to 250 rows. Existing exact manual duplicates are skipped; your own records require another officer’s review.',parent);
 function save(name,rows){const csv=rows.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));const a=el('a','',document.body);a.href=url;a.download=name;a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
 button('Download CSV template',parent,()=>save('readyjake-training-template.csv',[headers]));button('Download member ID roster',parent,()=>save('readyjake-member-ids.csv',[['user_id','display_name'],...roster.map(r=>[r.user_id,"'"+r.profiles.display_name])]));
 const file=el('input','',el('label','Choose CSV file',parent));file.type='file';file.accept='.csv,text/csv';const preview=el('div','',parent);let ready=[];
 file.onchange=()=>{ready=[];preview.replaceChildren()};
 button('Preview import',parent,async()=>{ready=[];preview.replaceChildren();if(!file.files?.[0]||file.files[0].size>2000000)throw Error('Choose a CSV under 2 MB');let rows=parseTrainingCSV(await file.files[0].text());if(rows.shift()?.map(v=>v.trim()).join(',')!==headers.join(','))throw Error('Use the exact template headers');if(!rows.length||rows.length>250)throw Error('Import 1 to 250 rows');const ids=new Set(roster.map(r=>r.user_id));let parsed=rows.map((r,i)=>{if(r.length!==6)throw Error('Row '+(i+2)+': expected six columns');let [user_id,title,provider,completed_on,minutes,description]=r.map(v=>v.trim());let num=Number(minutes);if(!ids.has(user_id)||!title||title.length>150||!provider||provider.length>150||!/^\d{4}-\d{2}-\d{2}$/.test(completed_on)||completed_on>dayKey(new Date())||!Number.isInteger(num)||num<1||num>1440||description.length>4000)throw Error('Row '+(i+2)+': invalid member, title, provider, date or duration');return {user_id,title,provider,completed_on,minutes:num,description}});ready=parsed;el('h3',ready.length+' rows ready for review',preview);for(const r of ready)el('p',roster.find(x=>x.user_id===r.user_id).profiles.display_name+' · '+r.title+' · '+r.completed_on+' · '+durationText(r.minutes),preview);button('Confirm historical import',preview,async()=>{if(!ready.length)return;const result=await query(db.rpc('rj_import_training',{d,rows:ready}));ready=[];preview.replaceChildren();el('p',`Imported ${result.inserted}; skipped ${result.skipped} duplicates; ${result.pending} pending self-review.`,preview);notice('Historical import complete. Reopen Training records to refresh totals.')});});
}

function sharingForm(e,parent){
 parent.querySelector('.sharing-form')?.remove();const f=el('section','',parent);f.className='sharing-form';el('h3','Training invitations',f);el('p','Home department members always have access. Invited departments must enable District calendar. Invitations make training visible in their calendar; they do not enroll members or automatically send a new phone notification.',f);
 const collect=rj525Audience(f,e);
 button('Save training invitations',f,async()=>{if(!f.isConnected||!can(e.department_id,'training'))return;const audience=collect();if(!confirm('Save the selected training audience?'))return;await query(db.rpc('rj_share_training',{e:e.id,...audience}));notice('Training audience saved. Members can RSVP in their calendar.');await loadTraining();});
 button('Close',f,()=>f.closest('dialog.rj-incident-window')?rjCloseIncidentWindow():f.remove());
}

function normalizeAssetCode(v){return String(v??'').trim().toLowerCase();}
function assetLookupText(x,extra=''){return [x.item,x.asset_number,x.serial_number,x.barcode_value,x.category,x.location,extra].filter(Boolean).join(' ').toLowerCase();}
// RC520a: match the decoder to the visibly cropped camera image, not the hidden sensor margins.
function rj520aScanCrop(sw,sh,vw,vh,wide){
 if(!wide||!vw||!vh||!sw||!sh)return {x:0,y:0,w:sw,h:sh};
 const target=vw/vh,source=sw/sh;
 if(source>target){const w=Math.min(sw,sh*target);return {x:(sw-w)/2,y:0,w,h:sh};}
 const h=Math.min(sh,sw/target);return {x:0,y:(sh-h)/2,w:sw,h};
}
async function openEquipmentLookup({title,rows=[],onFound,onCode}){
 if(document.getElementById('rjEquipmentScanner'))return;
 const dlg=document.createElement('dialog');dlg.id='rjEquipmentScanner';document.body.append(dlg);el('h2',title||'Scan equipment barcode',dlg);
 const status=el('p','Camera is optional. Scan a barcode / QR label or type the printed number below.',dlg);status.setAttribute('role','status');
 const viewport=el('div','',dlg);viewport.className='rj520a-scan-viewport';viewport.hidden=true;viewport.dataset.view='wide';
 const video=el('video','',viewport);video.playsInline=true;video.muted=true;video.autoplay=true;video.hidden=true;video.setAttribute('aria-label','Rear camera barcode preview');
 const scanGuide=el('div','',viewport);scanGuide.className='rj520a-scan-guide';scanGuide.setAttribute('aria-hidden','true');
 const modes=el('div','',dlg);modes.className='rj520a-scan-modes';modes.hidden=true;
 let wide=true;
 const layout=()=>{viewport.dataset.view=wide?'wide':'full';const w=video.videoWidth,h=video.videoHeight;if(w&&h)viewport.style.setProperty('--rj520a-native-ratio',String(w/h));wideButton.setAttribute('aria-pressed',String(wide));fullButton.setAttribute('aria-pressed',String(!wide));};
 const wideButton=button('Wide barcode view',modes,()=>{wide=true;layout();});
 const fullButton=button('Full camera view',modes,()=>{wide=false;layout();});
 video.addEventListener('loadedmetadata',layout);video.addEventListener('resize',layout);layout();
 const canvas=document.createElement('canvas');let stream=null,frame=0,closed=false,running=false,reader=null,zxing=null,cameraGeneration=0,starting=false;
 const stop=()=>{cameraGeneration++;running=false;cancelAnimationFrame(frame);if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;video.hidden=true;viewport.hidden=true;modes.hidden=true};
 const suspend=()=>{if(running||starting||stream){stop();status.textContent='Camera paused. Start the rear camera to scan again.';}};
 const onVisibility=()=>{if(document.hidden)suspend();};
 const close=()=>{if(closed)return;closed=true;stop();document.removeEventListener('visibilitychange',onVisibility);window.removeEventListener('pagehide',suspend);if(dlg.open)dlg.close();dlg.remove();};
 dlg.addEventListener('cancel',e=>{e.preventDefault();close()});dlg.addEventListener('close',close);document.addEventListener('visibilitychange',onVisibility);window.addEventListener('pagehide',suspend);
 const route=async raw=>{const code=String(raw??'').trim();if(!code)throw Error('Enter or scan a barcode, asset number or serial number');input.value=code;stop();if(onCode){close();await onCode(code);return;}const matches=rows.filter(x=>normalizeAssetCode(x.barcode_value)===normalizeAssetCode(code)||normalizeAssetCode(x.asset_number)===normalizeAssetCode(code)||normalizeAssetCode(x.serial_number)===normalizeAssetCode(code)||normalizeAssetCode(x.electronic_id)===normalizeAssetCode(code));if(!matches.length)throw Error('Read '+code+' — no matching equipment. Associate this label in Edit equipment first.');if(matches.length>1)throw Error('Read '+code+' — multiple matching assets. Search manually.');close();await onFound(matches[0],code)};
 const input=personnelField(dlg,'Barcode / asset number');input.maxLength=2048;
 button(onCode?'Use label number':'Find equipment',dlg,async()=>{try{await route(input.value)}catch(e){status.textContent=e.message;throw e}});
 const start=button('Start rear camera',dlg,async()=>{if(running||starting)return;starting=true;const generation=++cameraGeneration;start.disabled=true;try{if(!navigator.mediaDevices?.getUserMedia)throw Error('Camera unavailable. Use HTTPS or type the label number.');status.textContent='Starting camera…';const got=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}},audio:false});if(closed||generation!==cameraGeneration||document.hidden){got.getTracks().forEach(t=>t.stop());return}stream=got;video.srcObject=stream;video.hidden=false;viewport.hidden=false;modes.hidden=false;await video.play();if(closed||generation!==cameraGeneration)return;layout();
 // ZXing supports ordinary one-dimensional barcodes on Safari as well as QR.
 zxing=await import('https://esm.sh/@zxing/library@0.21.3?bundle');
 const hints=new Map();hints.set(zxing.DecodeHintType.POSSIBLE_FORMATS,[zxing.BarcodeFormat.CODE_128,zxing.BarcodeFormat.CODE_39,zxing.BarcodeFormat.CODE_93,zxing.BarcodeFormat.EAN_13,zxing.BarcodeFormat.EAN_8,zxing.BarcodeFormat.UPC_A,zxing.BarcodeFormat.UPC_E,zxing.BarcodeFormat.ITF,zxing.BarcodeFormat.CODABAR,zxing.BarcodeFormat.QR_CODE,zxing.BarcodeFormat.DATA_MATRIX]);hints.set(zxing.DecodeHintType.TRY_HARDER,true);reader=new zxing.MultiFormatReader();reader.setHints(hints);
 if(closed||generation!==cameraGeneration)return;running=true;status.textContent='Center the entire barcode in the frame, including its blank margins. Hold steady.';let last=0;
 const scan=async ts=>{if(!running||closed)return;if(ts-last>250&&video.readyState>=2&&video.videoWidth){last=ts;try{const crop=rj520aScanCrop(video.videoWidth,video.videoHeight,video.clientWidth,video.clientHeight,wide);const scale=Math.min(1,1600/Math.max(crop.w,crop.h));canvas.width=Math.max(1,Math.round(crop.w*scale));canvas.height=Math.max(1,Math.round(crop.h*scale));const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(video,crop.x,crop.y,crop.w,crop.h,0,0,canvas.width,canvas.height);const im=ctx.getImageData(0,0,canvas.width,canvas.height);const gray=new Uint8ClampedArray(im.width*im.height);for(let i=0,j=0;i<gray.length;i++,j+=4)gray[i]=(im.data[j]+2*im.data[j+1]+im.data[j+2])>>2;const bitmap=new zxing.BinaryBitmap(new zxing.HybridBinarizer(new zxing.RGBLuminanceSource(gray,im.width,im.height)));let raw;try{raw=reader.decodeWithState(bitmap).getText()}catch(e){if(!(e instanceof zxing.NotFoundException||e instanceof zxing.ChecksumException||e instanceof zxing.FormatException))throw e}if(raw){try{await route(raw)}catch(e){status.textContent=e.message||String(e)}return}}catch(e){stop();status.textContent='Scanner error: '+(e.message||e);return}}if(running&&!closed)frame=requestAnimationFrame(scan)};frame=requestAnimationFrame(scan);
 }catch(e){if(!closed&&generation===cameraGeneration){stop();status.textContent='Camera or decoder unavailable: '+(e.message||e)+'. Type the label number instead.'}}finally{starting=false;start.disabled=false}});
 button('Close scanner',dlg,close);rj528kModalSupport(dlg,'inventory',suspend);dlg.showModal();
}

let inventorySection='all', inventoryDepartment=null, rj567Mode='departments', rj567Unit=null, rj567Ticket=0;
const inventorySections=[['all','All inventory'],['fire','Fire Department'],['ems','EMS / Rescue Squad'],['shared','Shared equipment'],['unclassified','Unclassified']];
function inventorySectionField(host,x){el('label','Inventory section',host);const select=el('select','',host);for(const [v,label] of inventorySections.slice(1))el('option',label,select).value=v;select.value=x?.service_section||(inventorySection==='all'?'unclassified':inventorySection);const accent=()=>{host.dataset.serviceAccent=select.value;};select.addEventListener('change',accent);accent();return select;}
// RC565 — active members view a restricted projection, not the administrative tables.
// Equipment-type tabs use the existing category (no schema change or duplicate assets).
const rj565TypePresets=['SCBA','Nozzles','Hose','Pumps','Ladders','Hand tools','Rescue tools','PPE','EMS equipment','Portable radio','Mobile radio','Pager','Thermal imaging / FLIR','Computer / tablet','Base station / repeater','Battery / charger','Other electronics','Other'];
function rj565AssetType(asset){
 const raw=String(asset.category||'').trim().replace(/\s+/g,' ');
 const norm=raw.toLowerCase();
 // Normalize common singular/plural labels; leave a department's custom categories intact.
 const aliases=[[/^(scbas?|self[- ]contained breathing apparatus|breathing apparatus)$/i,'SCBA'],[/^(nozzles?|fire nozzles?|hose nozzles?)$/i,'Nozzles'],[/^(hoses?|fire hoses?|supply hoses?|attack hoses?)$/i,'Hose'],[/^(pumps?|portable pumps?|fire pumps?)$/i,'Pumps'],[/^ladders?$/i,'Ladders'],[/^hand tools?$/i,'Hand tools'],[/^(rescue tools?|hydraulic rescue tools?)$/i,'Rescue tools'],[/^(ppe|personal protective equipment)$/i,'PPE']];
 for(const [pattern,name] of aliases)if(pattern.test(raw))return name;
 const preset=rj565TypePresets.find(x=>x.toLowerCase()===norm);
 if(raw&&!['other','unclassified','unknown','uncategorized'].includes(norm))return preset||raw;
 // Suggest a display-only grouping for clearly named, uncategorized legacy assets.
 // Explicit categories always win. No database record is modified.
 const item=String(asset.item||'').toLowerCase();
 if(/\bscbas?\b|self[- ]contained breathing apparatus/.test(item))return 'SCBA';
 if(/\bnozzles?\b/.test(item))return 'Nozzles';
 if(/\b(?:fire|attack|supply) hoses?\b/.test(item))return 'Hose';
 if(/\bportable pumps?\b/.test(item))return 'Pumps';
 if(/\bladders?\b/.test(item))return 'Ladders';
 return 'Other / uncategorized';
}
function rj565TypeGroups(rows){
 const groups=new Map();
 for(const row of rows){const label=rj565AssetType(row),key='type:'+label.toLowerCase();if(!groups.has(key))groups.set(key,{key,label,count:0});groups.get(key).count++;}
 return [...groups.values()].sort((a,b)=>a.label.localeCompare(b.label));
}
function rj565TypeTabs(host,rows,selected,onSelect){
 host.replaceChildren();host.className='rj565-type-tabs';
 host.setAttribute('aria-label','Individual equipment types');
 for(const t of [{key:'all',label:'All types',count:rows.length},...rj565TypeGroups(rows)]){
  const b=button(t.label+' · '+t.count,host,()=>onSelect(t.key));b.setAttribute('aria-pressed',String(t.key===selected));
 }
}
function rj565CategorySuggestions(input){
 const list=el('datalist','',input.parentElement);list.id='rj565-types-'+crypto.randomUUID();for(const label of rj565TypePresets)el('option','',list).value=label;input.setAttribute('list',list.id);
}
// RC566 — compact individual asset buttons, linked apparatus filter and one open record.
function rj566ApparatusLabel(unit){
 if(!unit)return 'Assigned apparatus (name unavailable)';
 return [unit.unit_number,unit.name].filter((x,i,a)=>x&&a.indexOf(x)===i).join(' · ')||'Assigned apparatus (name unavailable)';
}
function rj566ApparatusMatch(value,key){
 return value==='all'||(value==='not-assigned'?!key:value==='assigned'?!!key:value==='unit:'+String(key));
}
function rj566ApparatusOptions(select,rows,key,label,prior='all'){
 select.replaceChildren();
 for(const [v,t] of [['all','All equipment'],['assigned','Any assigned apparatus'],['not-assigned','Not assigned to apparatus']])el('option',t,select).value=v;
 const choices=new Map();
 for(const x of rows){const k=key(x);if(k&&!choices.has(String(k)))choices.set(String(k),label(x));}
 for(const [k,t] of [...choices].sort((a,b)=>String(a[1]).localeCompare(String(b[1]))))el('option',t,select).value='unit:'+k;
 select.value=prior==='all'||prior==='assigned'||prior==='not-assigned'||choices.has(prior.slice(5))?prior:'all';
}
function rj566AssetDirectory(host,rows,location,renderDetail,{privateIds=false,empty='No matching equipment.'}={}){
 host.replaceChildren();
 const grid=el('div','',host);grid.className='rj566-asset-grid';grid.setAttribute('aria-label','Individual equipment');
 const detail=el('div','',host);detail.className='rj566-asset-detail';detail.hidden=true;
 const duplicates=new Map(),seen=new Map(),buttons=new Map();
 const key=x=>[x.item,x.asset_number||(privateIds?x.serial_number:''),location(x),x.condition].join('|');
 for(const x of rows){const k=key(x);duplicates.set(k,(duplicates.get(k)||0)+1);}
 function back(focus){
  detail.hidden=true;detail.replaceChildren();grid.hidden=false;
  focus?.focus?.({preventScroll:true});host.scrollIntoView?.({block:'start'});
 }
 function open(x){
  if(!rows.includes(x))return;
  grid.hidden=true;detail.hidden=false;detail.replaceChildren();
  const b=button('‹ Back to equipment list',detail,()=>back(buttons.get(x)));b.className='rj-section-back';
  const card=el('section','',detail);card.dataset.serviceAccent=x.service_section||'unclassified';renderDetail(x,card);
  b.focus?.({preventScroll:true});host.scrollIntoView?.({block:'start'});
 }
 for(const x of rows){
  const k=key(x),count=(seen.get(k)||0)+1;seen.set(k,count);
  const b=button('',grid,()=>open(x));b.className='rj566-asset-button';buttons.set(x,b);
  const c=x.condition||'Unknown';b.dataset.tone=c==='Serviceable'?'good':['Needs repair','Out of service','Retired'].includes(c)?'alert':'unknown';
  el('strong',x.item||'Unnamed equipment',b);
  const id=x.asset_number?'Asset '+x.asset_number:privateIds&&x.serial_number?'Serial '+x.serial_number:'';
  if(id)el('small',id,b);
  const loc=location(x);if(loc)el('small',loc,b);
  if(duplicates.get(k)>1)el('small','Record '+count+' of '+duplicates.get(k),b);
  el('span',c,b).className='rj566-condition';
 }
 if(!rows.length)el('p',empty,grid);
 return {open};
}
// RC567 — service → inventory area → apparatus → assigned equipment.
function rj567Go(mode,unit=null,section=inventorySection){
 rj567Mode=mode;rj567Unit=unit;inventorySection=section;
 return loadInventory();
}
function rj567Grid(host,choices,choose){
 const grid=el('div','',host);grid.className='rj-section-menu rj567-inventory-menu';
 for(const x of choices){const b=button('',grid,()=>choose(x.key));el('strong',x.label,b);if(x.count!=null)el('small',x.count+' equipment '+(x.count===1?'record':'records'),b);}
 if(!choices.length)el('p','No apparatus in this department roster.',grid);
 return grid;
}
function rj567RosterChoices(roster,rows,key,label){
 const choices=new Map();
 for(const a of roster||[]){if(a.key&&!choices.has(String(a.key)))choices.set(String(a.key),{key:String(a.key),label:a.label||'Unnamed apparatus',count:0});}
 for(const x of rows){const id=key(x);if(!id)continue;const k=String(id);if(!choices.has(k))choices.set(k,{key:k,label:label(x)||'Assigned apparatus (name unavailable)',count:0});choices.get(k).count++;}
 return [...choices.values()].sort((a,b)=>a.label.localeCompare(b.label,undefined,{numeric:true}));
}
function rj567ApparatusMenu(host,roster,rows,key,label){
 el('h2','Apparatus equipment',host);el('p','Select an apparatus to view equipment linked to it in this inventory section.',host).className='muted';
 return rj567Grid(host,rj567RosterChoices(roster,rows,key,label),unit=>rj567Go('apparatus',unit));
}
function rj567MemberKey(x){return x.apparatus_key||x.apparatus||null;}
function rj565InventoryRows(data,kind,section,condition,search,today,type='all',apparatus='all'){
 const rows=kind==='stock'?(data.stock||[]):(data.assets||[]);
 const query=String(search||'').trim().toLowerCase();
 return rows.filter(x=>{
  if(section!=='all'&&x.service_section!==section)return false;
  if(kind==='assets'&&type!=='all'&&'type:'+rj565AssetType(x).toLowerCase()!==type)return false;
  if(kind==='assets'&&!rj566ApparatusMatch(apparatus,rj567MemberKey(x)))return false;
  const expired=!!x.expires_on&&x.expires_on<today;
  const status=kind==='stock'?(expired?'Expired':Number(x.on_hand)>0?'On hand':'None on hand'):(x.condition||'Unknown');
  if(condition!=='all'&&status!==condition)return false;
  return [x.item,x.asset_number,x.category,kind==='assets'?rj565AssetType(x):'',x.size,x.kind,x.location,x.apparatus,x.condition,status].filter(Boolean).join(' ').toLowerCase().includes(query);
 });
}
async function rj565LoadMemberInventory(d,root,electronicsOnly,flow=null){
 const actor=user?.id,expected=electronicsOnly?'electronics':'inventory';
 const host=el('div','',root);host.className='rj565-member-inventory';
 const valid=()=>host.isConnected&&current===d&&page===expected&&user?.id===actor&&!rj520Leaving;
 const info=el('p','Loading department inventory…',host);info.setAttribute('role','status');
 try{
  const data=await query(db.rpc('rj565_member_inventory',{d,electronics_only:electronicsOnly}));
  if(!valid())return;host.replaceChildren();
  const apparatusReady=(data.assets||[]).every(x=>Object.prototype.hasOwnProperty.call(x,'apparatus'));
  const rosterReady=Array.isArray(data.apparatus);
  const serviceAssets=(data.assets||[]).filter(x=>!flow||flow.section==='all'||x.service_section===flow.section);
  if(flow?.mode==='apparatus'&&!flow.unit){
   if(!rosterReady){el('p','Install RC568.sql to load the complete apparatus roster.',host);return;}
   rj567ApparatusMenu(host,data.apparatus,serviceAssets,rj567MemberKey,x=>x.apparatus);return;
  }
  if(flow?.mode==='apparatus'&&flow.unit&&!rosterReady){el('p','Install RC568.sql to browse equipment by linked apparatus.',host);return;}
  const unitChoice=flow?.unit?rj567RosterChoices(data.apparatus,serviceAssets,rj567MemberKey,x=>x.apparatus).find(x=>x.key===flow.unit):null;
  el('h2',unitChoice?unitChoice.label:electronicsOnly?'Communications & electronics inventory':flow?.mode==='stock'?'Stock & consumables':'Individual assets',host);
  el('p','Read-only operational inventory. Recorded conditions and quantities may not reflect the latest changes; confirm critical equipment before use.',host).className='muted';
  button('Refresh inventory',host,()=>electronicsOnly?loadElectronics():loadInventory()).classList.add('secondary');
  const controls=el('div','',host);controls.className='rj565-inventory-controls';
  let kind=flow?.mode==='stock'?'stock':'assets',type='all';const kindButtons=[];
  if(!electronicsOnly&&!flow){
   const tabs=el('div','',controls);tabs.className='rj565-inventory-tabs';
   for(const [k,label] of [['assets','Individual equipment'],['stock','Stock & consumables']]){
    const b=button(label,tabs,()=>{kind=k;type='all';setupConditions();setupTypes();render();});kindButtons.push([k,b]);
   }
  }
  const serviceLabel=el('label','Inventory section',controls);const service=el('select','',serviceLabel);for(const [v,label] of inventorySections)el('option',label,service).value=v;service.value=flow?.section||'all';serviceLabel.hidden=!!flow;
  const typeTabs=el('div','',controls);
  const apparatusLabel=el('label','Apparatus assignment',controls);const apparatus=el('select','',apparatusLabel);if(!apparatusReady){apparatus.disabled=true;el('small','Install RC568.sql to enable linked apparatus filtering. Location search remains available.',controls);}
  const condition=el('select','',el('label','Condition / stock status',controls));
  const search=personnelField(controls,'Search equipment, asset number, category, apparatus or location');search.type='search';
  const summary=el('p','',host);summary.setAttribute('role','status');const list=el('div','',host);
  const today=dayKey(new Date());
  function setupConditions(){
   for(const [k,b] of kindButtons)b.setAttribute('aria-pressed',String(k===kind));
   condition.replaceChildren();el('option','All conditions / quantities',condition).value='all';
   for(const c of (kind==='stock'?['On hand','None on hand','Expired']:['Serviceable','Needs repair','Out of service','Unknown']))el('option',c,condition).value=c;
   condition.value='all';
  }
  function setupTypes(){
   typeTabs.hidden=kind==='stock';apparatusLabel.hidden=kind==='stock'||!!flow?.unit;if(kind==='stock')return;
   const scoped=(data.assets||[]).filter(x=>(service.value==='all'||x.service_section===service.value)&&(!flow?.unit||String(rj567MemberKey(x))===flow.unit));
   rj566ApparatusOptions(apparatus,scoped,rj567MemberKey,x=>x.apparatus,flow?.unit?'unit:'+flow.unit:apparatus.value||'all');
   if(type!=='all'&&!rj565TypeGroups(scoped).some(x=>x.key===type))type='all';
   rj565TypeTabs(typeTabs,scoped,type,k=>{type=k;setupTypes();render();});
  }
  function render(){
   if(!valid())return;
   const rows=rj565InventoryRows(data,kind,service.value,condition.value,search.value,today,type,flow?.unit?'unit:'+flow.unit:apparatus.value||'all');
   list.replaceChildren();summary.textContent=rows.length+' '+(kind==='stock'?'stock lines':'equipment items');
   function drawCard(x,card){
    card.className='rj565-inventory-card';card.dataset.serviceAccent=x.service_section||'unclassified';
    el('h3',x.item+(kind==='stock'&&x.size?' · '+x.size:''),card);
    const label=inventorySections.find(v=>v[0]===x.service_section)?.[1]||'Unclassified';
    el('p',[label,x.category||x.kind,x.asset_number&&'Asset '+x.asset_number].filter(Boolean).join(' · '),card);
    el('p','Location: '+(x.location||'Not recorded'),card);
    if(kind==='stock'){
     const expired=!!x.expires_on&&x.expires_on<today;const state=el('strong',expired?'Expired — do not count as usable stock':Number(x.on_hand)>0?'Recorded on hand':'None on hand',card);state.dataset.tone=expired||!Number(x.on_hand)?'alert':'good';
     el('p',String(x.on_hand??'Unknown')+' '+(x.unit||'')+' recorded'+(x.expires_on?' · Expires '+x.expires_on:''),card);
    }else{
     const c=x.condition||'Unknown',state=el('strong',c,card);state.dataset.tone=c==='Serviceable'?'good':['Needs repair','Out of service'].includes(c)?'alert':'unknown';
     const overdue=[];if(x.inspection_due&&x.inspection_due<today)overdue.push('Inspection overdue');if(x.replacement_on&&x.replacement_on<today)overdue.push('Replacement date passed');
     if(overdue.length){const warning=el('p',overdue.join(' · ')+' — verify before use',card);warning.className='rj565-warning';}
     el('small','Inspection due: '+(x.inspection_due||'Not recorded')+' · Replacement: '+(x.replacement_on||'Not recorded'),card);
    }
   }
   if(kind==='assets'){rj566AssetDirectory(list,rows,x=>x.location||'',drawCard,{empty:'No matching inventory records.'});}
   else{for(const x of rows)drawCard(x,el('section','',list));if(!rows.length)el('p','No matching inventory records.',list);}
  }
  service.onchange=()=>{type='all';apparatus.value='all';setupTypes();render();};apparatus.onchange=condition.onchange=search.oninput=render;setupConditions();setupTypes();render();
 }catch(e){if(valid()){host.replaceChildren();el('p',e?.code==='PGRST202'?'Inventory viewing update required. Ask your administrator to install RC568.sql.':'Inventory unavailable: '+(e.message||e),host);button('Retry',host,()=>electronicsOnly?loadElectronics():loadInventory());}}
}
async function loadInventory(){
 const d=current,actor=user?.id,parent=clear('inventoryBody'),ticket=++rj567Ticket;parent.dataset.serviceAccent='all';
 const scope=String(actor)+'|'+String(d);
 if(inventoryDepartment!==scope){inventoryDepartment=scope;inventorySection='all';rj567Mode='departments';rj567Unit=null;}
 const selected=inventorySection,mode=rj567Mode,unit=rj567Unit,manage=can(d,'equipment');
 rj571BackLink(d,parent,'inventory');
 const valid=()=>d===current&&actor===user?.id&&page==='inventory'&&ticket===rj567Ticket&&selected===inventorySection&&mode===rj567Mode&&unit===rj567Unit;
 if(mode==='departments'){
  el('h2','Equipment inventory',parent);
  const checks=button('Perform Inventory Checks',parent,()=>rj567Go('checks'));checks.className='rj569-start-checks';
  rj567Grid(parent,inventorySections.map(([key,label])=>({key,label})),key=>rj567Go('menu',null,key));
  button('Communications & Electronics',parent,openElectronics);return;
 }
 if(mode==='checks'){
  const b=button(unit?'‹ Back to apparatus':'‹ Equipment inventory',parent,()=>unit?rj567Go('checks'):rj567Go('departments',null,'all'));b.className='rj-section-back';
  await rj569Checks(d,parent,unit,valid);return;
 }
 const sectionLabel=inventorySections.find(x=>x[0]===selected)?.[1]||'All inventory';
 parent.dataset.serviceAccent=selected;
 const back=button(mode==='menu'?'‹ All inventory sections':mode==='apparatus'&&unit?'‹ Back to apparatus':('‹ '+sectionLabel),parent,()=>mode==='menu'?rj567Go('departments',null,'all'):mode==='apparatus'&&unit?rj567Go('apparatus'):rj567Go('menu'));back.className='rj-section-back';
 el('h2',sectionLabel,parent);
 if(mode==='menu'){
  const choices=[{key:'assets',label:'Individual Assets'},{key:'apparatus',label:'Apparatus Equipment'},{key:'stock',label:'Stock & Consumables'}];
  if(manage)choices.push({key:'forecast',label:'Capital Replacement Forecast'});
  rj567Grid(parent,choices,k=>rj567Go(k));return;
 }
 if(!manage){await rj565LoadMemberInventory(d,parent,false,{section:selected,mode,unit});return;}
 const allRows=await query(db.from('rj_issued_equipment').select('*').eq('department_id',d).order('item'));const serviceRows=allRows.filter(r=>selected==='all'||r.service_section===selected);
 if(!valid())return;
 if(mode==='stock'){await stockPanel(d,parent,serviceRows,selected);return;}
 let rows=serviceRows;
 const roster=mode==='forecast'?[]:await officerRoster(d,'equipment');
 let apparatusRows=[];if(mode!=='forecast')try{apparatusRows=await query(db.from('rj_apparatus').select('id,unit_number,name,status').eq('department_id',d));}catch(e){if(valid())el('p','Apparatus roster unavailable: '+(e.message||e),parent);}
 if(!valid())return;
 const apparatusNames=new Map(apparatusRows.map(x=>[x.id,rj566ApparatusLabel(x)]));
 const apparatusName=x=>x.apparatus_id?(apparatusNames.get(x.apparatus_id)||'Assigned apparatus (name unavailable)'):'';
 const units=apparatusRows.filter(x=>x.status!=='Retired').map(x=>({key:x.id,label:rj566ApparatusLabel(x)}));
 if(mode==='apparatus'&&!unit){rj567ApparatusMenu(parent,units,serviceRows,x=>x.apparatus_id,apparatusName);return;}
 if(mode==='apparatus'&&unit){const choice=rj567RosterChoices(units,serviceRows,x=>x.apparatus_id,apparatusName).find(x=>x.key===unit);el('h2',choice?.label||'Assigned apparatus',parent);rows=serviceRows.filter(x=>String(x.apparatus_id||'')===unit);}
 else if(mode==='assets')el('h2','Individual assets',parent);

 const names=new Map(roster.map(r=>[r.user_id,r.display_name||r.profiles?.display_name]));
 const today=new Date().toISOString().slice(0,10), due=new Date(Date.now()+90*86400000).toISOString().slice(0,10);
 const active=rows.filter(r=>r.condition!=='Retired');
 el('p',`${active.length} active items · ${active.filter(r=>r.user_id&&!r.returned_on).length} issued · ${active.filter(r=>r.replacement_on&&r.replacement_on<today).length} overdue · ${active.filter(r=>r.replacement_on&&r.replacement_on>=today&&r.replacement_on<=due).length} due within 90 days`,parent);
 el('p',`${active.filter(r=>!r.replacement_on).length} unknown replacement dates · ${active.filter(r=>r.inspection_due&&r.inspection_due<=today).length} inspections due`,parent);
 if(mode==='forecast'){
 const forecast=el('section','',parent);forecast.dataset.rjStart='Replacement forecast';el('h2','Capital replacement forecast',forecast);
 const horizon=el('select','',forecast);for(const n of [1,5,10])el('option',`${n}-year forecast`,horizon).value=n;horizon.value='5';
 const inflation=personnelField(forecast,'Annual inflation estimate (%)','0','number');const output=el('div','',forecast);
 function report(){output.replaceChildren();const yr=new Date().getFullYear(), rate=Number(inflation.value);if(!Number.isFinite(rate)||rate<0||rate>100){el('p','Enter inflation between 0 and 100%.',output);return;}const money=n=>n.toLocaleString('en-US',{style:'currency',currency:'USD'});let total=0;let unknown=0;for(let i=0;i<Number(horizon.value);i++){let group=active.filter(x=>x.replacement_on&&(i===0?Number(x.replacement_on.slice(0,4))<=yr:Number(x.replacement_on.slice(0,4))===yr+i));let cost=group.reduce((a,x)=>a+(x.replacement_cost===null?0:Number(x.replacement_cost))*Math.pow(1+rate/100,i),0);let missing=group.filter(x=>x.replacement_cost===null).length;total+=cost;unknown+=missing;el('p',`${yr+i}${i===0?' (includes overdue)':''}: ${group.length} items · ${money(cost)}${missing?' · '+missing+' missing costs':''}`,output);}el('h3','Known estimated costs: '+money(total),output);el('p',`${unknown} items in forecast have no cost estimate; ${active.filter(r=>!r.replacement_on).length} items have no replacement date and are excluded.`,output);}
 horizon.onchange=report;inflation.oninput=report;report();
 return;}
 const actionBar=el('div','',parent);actionBar.className='message-toolbar';actionBar.dataset.rjStart='Individual assets';
 const targetUnit=mode==='apparatus'?units.find(x=>x.key===unit):null;
 const addAssetButton=button(targetUnit?'+ Add new asset':'+ Add individual asset',actionBar,()=>{if(assetFormHost.querySelector('.inventory-form')){assetFormHost.replaceChildren();addAssetButton.setAttribute('aria-expanded','false');return;}assetFormHost.replaceChildren();inventoryForm(d,null,assetFormHost,{units,defaultUnit:targetUnit?.key||null});addAssetButton.setAttribute('aria-expanded','true');});
 addAssetButton.hidden=mode==='apparatus'&&!targetUnit;
 if(targetUnit)button('Assign existing asset',actionBar,()=>{assetFormHost.replaceChildren();addAssetButton.setAttribute('aria-expanded','false');rj568AssignExisting(d,targetUnit,serviceRows,apparatusName,assetFormHost);});
 const scanAssetButton=button('Scan / find asset',actionBar,()=>openEquipmentLookup({title:'Find inventory asset',rows,onFound:async(hit,code)=>{assetType='all';apparatusFilter.value='all';drawTypes();search.value='';render(hit);notice('Found '+hit.item+(hit.asset_number?' · '+hit.asset_number:''));}}));scanAssetButton.classList.add('secondary');scanAssetButton.disabled=true;
 const assetFormHost=el('div','',parent);assetFormHost.id='assetFormHost';addAssetButton.setAttribute('aria-controls','assetFormHost');addAssetButton.setAttribute('aria-expanded','false');
 let assetType='all';const typeTabs=el('div','',parent);typeTabs.dataset.rjStart='Individual assets';
 const apparatusLabel=el('label','Apparatus assignment',parent);apparatusLabel.dataset.rjStart='Individual assets';const apparatusFilter=el('select','',apparatusLabel);rj566ApparatusOptions(apparatusFilter,rows,x=>x.apparatus_id,apparatusName);apparatusLabel.hidden=mode==='apparatus';
 const search=personnelField(parent,'Search name, equipment number, serial, barcode, category, apparatus, compartment or member');search.parentElement.dataset.rjStart='Individual assets';const list=el('div','',parent);
 function drawTypes(){rj565TypeTabs(typeTabs,rows,assetType,k=>{assetType=k;drawTypes();render();});}
 const assignment=x=>x.apparatus_id?[apparatusName(x),x.apparatus_location].filter(Boolean).join(' · '):x.user_id&&!x.returned_on?'Issued to '+(names.get(x.user_id)||'Former member'):x.location||'Unassigned / returned';
 function render(hit){
  const found=rows.filter(r=>(assetType==='all'||'type:'+rj565AssetType(r).toLowerCase()===assetType)&&rj566ApparatusMatch(apparatusFilter.value,r.apparatus_id)&&assetLookupText(r,[names.get(r.user_id),apparatusName(r),r.apparatus_location].filter(Boolean).join(' ')).includes(search.value.trim().toLowerCase()));
  const directory=rj566AssetDirectory(list,found,assignment,(x,card)=>{el('h3',x.item,card);el('p',[x.asset_number&&'ID: '+x.asset_number,x.barcode_value&&'Barcode: '+x.barcode_value,x.serial_number&&'Serial: '+x.serial_number,x.category,inventorySections.find(a=>a[0]===x.service_section)?.[1],x.condition].filter(Boolean).join(' · '),card);el('p','Location / assignment: '+assignment(x),card);el('p','Replacement: '+(x.replacement_on||'Unknown')+' · Inspection due: '+(x.inspection_due||'Unknown'),card);if(x.replacement_on&&x.replacement_on<=due)el('p',x.replacement_on<today?'Replacement overdue':'Replacement due soon',card).style.color='#ffb46b';const admin=el('details','',card);el('summary','Equipment Admin',admin);button('Edit equipment',admin,()=>inventoryForm(d,x,admin,{units}));if(x.apparatus_id)el('p','To issue this asset to a member, first remove its apparatus assignment in Edit equipment.',admin);const member=el('select','',admin);el('option','Return to inventory',member).value='';for(const [id,name] of names)el('option',name,member).value=id;const date=personnelField(admin,'Assignment / return date',today,'date');button('Save assignment / return',admin,async()=>{if(x.apparatus_id)throw Error('Remove apparatus assignment in Edit equipment first.');if(!confirm('Record this assignment change?'))return;await query(db.rpc('rj_inventory_assign',{e:x.id,u:member.value||null,dt:date.value}));await loadInventory()});button('Assignment history',admin,async()=>{const h=await query(db.from('rj_equipment_assignment_history').select('*').eq('equipment_id',x.id).order('recorded_at',{ascending:false}));const out=el('div','',admin);for(const a of h)el('p',`${names.get(a.member_id)||'Former member'} · ${a.issued_on||'Unknown'} – ${a.returned_on||'Unknown'}`,out);if(!h.length)el('p','No previous assignments recorded.',out);});
  },{privateIds:true});if(hit&&found.includes(hit))directory.open(hit);
 }
 apparatusFilter.onchange=search.oninput=()=>render();drawTypes();const focus=rj571Matches(rj571FocusAsset,d)?rows.find(x=>x.id===rj571FocusAsset.id):null;rj571FocusAsset=null;render(focus);scanAssetButton.disabled=false;
}
// RC569 — independent, mobile-first inventory check workflow.
function rj569Status(x){
 const h=x.latest;
 if(!h)return {label:'Not checked',tone:'unknown'};
 if((h.apparatus_id||null)!==(x.apparatus_id||null))return {label:'Check previous assignment',tone:'unknown'};
 if(!h.present)return {label:'NOT PRESENT',tone:'alert'};
 const c=h.condition||'Unknown';
 return {label:c+(h.review_needed?' · Review needed':''),tone:c==='Serviceable'&&!h.review_needed?'good':c==='Unknown'?'unknown':'alert'};
}
// RC569b — show the reason for a defective item's latest check in quick look.
function rj569bIssueNote(x){
 const h=x.latest;
 if(!h?.present||(h.apparatus_id||null)!==(x.apparatus_id||null)||!['Needs repair','Out of service'].includes(h.condition))return '';
 return typeof h.notes==='string'?h.notes.trim():'';
}
function rj569bNotePreview(note){
 const chars=Array.from(note);
 return chars.length>180?chars.slice(0,180).join('').trimEnd()+'… (tap for full note)':note;
}
function rj569Date(value){return new Date(value).toLocaleString(undefined,{year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});}
function rj569Location(x){return [x.apparatus_label,x.location].filter(Boolean).join(' · ')||'No location recorded';}
async function rj569Checks(d,parent,unit,valid){
 el('h2','Perform inventory checks',parent);
 const info=el('p','Loading equipment for checks…',parent);info.setAttribute('role','status');
 let data,mods;
 try{[data,mods]=await Promise.all([query(db.rpc('rj569_checks_list',{d})),rj571Modules(d).catch(()=>new Set())]);}
 catch(e){if(valid()){info.textContent='Unable to load inventory checks: '+(e.message||e);button('Retry',parent,loadInventory);}return;}
 if(!valid())return;info.remove();
 const rows=data.assets||[], roster=data.apparatus||[];
 if(!unit){
  el('p','Select an apparatus or station inventory to check individual equipment.',parent).className='muted';
  const choices=rj567RosterChoices(roster,rows,x=>x.apparatus_id,x=>x.apparatus_label);
  choices.push({key:'station',label:'Station / unassigned equipment',count:rows.filter(x=>!x.apparatus_id).length});
  rj567Grid(parent,choices,k=>rj567Go('checks',k));return;
 }
 const allUnitRows=rows.filter(x=>unit==='station'?!x.apparatus_id:x.apparatus_id===unit);
 const label=unit==='station'?'Station / unassigned equipment':rj567RosterChoices(roster,rows,x=>x.apparatus_id,x=>x.apparatus_label).find(x=>x.key===unit)?.label||'Assigned apparatus';
 el('h3',label,parent);
 if(!rj571Matches(rj571CheckState,d)||rj571CheckState.unit!==unit)rj571CheckState={scope:rj571Scope(d),unit,filter:'all',search:''};
 const state=rj571CheckState;
 const cabinets=rj585Cabinets(allUnitRows);
 if(unit!=='station'){
  if(state.openId&&state.cabinet!==null){const focus=allUnitRows.find(x=>x.id===state.openId);if(focus)state.cabinet=rj585CabinetKey(focus.location);}
  if(state.cabinet===undefined){
   el('p','Choose a cabinet / recorded equipment location, or check the entire apparatus.',parent);
   rj567Grid(parent,[{key:null,label:'All apparatus equipment',count:allUnitRows.length},...cabinets],k=>{state.cabinet=k;state.filter='all';state.search='';return loadInventory();});return;
  }
  button('‹ Select another cabinet',parent,()=>{delete state.cabinet;state.filter='all';state.search='';state.openId=state.nextAfter=null;return loadInventory();}).className='rj-section-back';
  if(state.cabinet!==null){const name=cabinets.find(c=>c.key===state.cabinet)?.label||(state.cabinet||'Location not assigned');el('h3',name,parent);
   if(cabinets.some(c=>c.key===state.cabinet)){const box=el('details','',parent);el('summary','Optional cabinet QR label',box);rj585QR(box,d,{id:unit,unit_number:label},'rj585_cabinet',state.cabinet,name,valid);}
  }
 }
 const unitRows=unit==='station'||state.cabinet===null?allUnitRows:allUnitRows.filter(x=>rj585CabinetKey(x.location)===state.cabinet);
 const checked=unitRows.filter(x=>rj571CheckedToday(x)).length,missing=unitRows.filter(x=>rj571CurrentCheck(x)&&!x.latest.present).length,issues=unitRows.filter(rj571Issue).length;
 const progress=el('div','',parent);progress.className='rj571-progress';
 el('strong',checked+' of '+unitRows.length+' checked today',progress);
 const bar=el('progress','',progress);bar.max=unitRows.length||1;bar.value=checked;bar.setAttribute('aria-label','Inventory items checked today');
 el('small',(unitRows.length-checked)+' unchecked today · '+issues+' need attention'+(missing?' · '+missing+' last reported missing':''),progress);
 if(unitRows.length&&checked===unitRows.length)el('p','All listed items have a check recorded today. Review deficiencies separately.',progress);
 el('p','Tap an item to record its presence, condition and location. Each save records your name and the server date and time.',parent).className='muted';
 if(!data.can_update_master)el('p','Your observations are saved immediately. Changes to the master asset require an equipment administrator; discrepancies are marked for review.',parent).className='muted';
 button('Refresh checks',parent,loadInventory).classList.add('secondary');
 const filters=el('div','',parent);filters.className='rj571-check-filters';
 const filter=el('select','',el('label','Show equipment',filters));
 for(const [key,text] of [['all','All equipment'],['unchecked','Unchecked today'],['issues','Needs attention']])el('option',text,filter).value=key;
 filter.value=state.filter;
 const search=personnelField(filters,'Find equipment',state.search);search.type='search';
 const list=el('div','',parent);
 function render(){
  if(!valid())return;
  const term=search.value.trim().toLowerCase();
  const found=unitRows.filter(x=>(filter.value==='all'||(filter.value==='unchecked'?!rj571CheckedToday(x):rj571Issue(x)))&&[x.item,x.asset_number,x.location,x.category].filter(Boolean).join(' ').toLowerCase().includes(term));
  state.filter=filter.value;state.search=search.value;
  list.replaceChildren();
  const grid=el('div','',list);grid.className='rj566-asset-grid';
  const detail=el('div','',list);detail.hidden=true;detail.className='rj566-asset-detail';
  const tileMap=new Map();
  for(const x of found){
   const b=button('',grid,()=>open(x,b));tileMap.set(x.id,b);b.className='rj566-asset-button';
   const status=rj569Status(x);b.dataset.tone=status.tone;
   el('strong',x.item||'Unnamed equipment',b);
   if(x.asset_number)el('small','Asset '+x.asset_number,b);
   if(x.location)el('small',x.location,b);
   el('span',status.label,b).className='rj566-condition';
   const issueNote=rj569bIssueNote(x);if(issueNote)el('small','Note: '+rj569bNotePreview(issueNote),b).className='rj569b-issue-note';
   if(['Needs repair','Out of service'].includes(x.condition)&&(!rj571CurrentCheck(x)||x.latest.condition!==x.condition))el('small','Inventory status: '+x.condition,b).className='rj569b-issue-note';
   if(x.latest)el('small',rj569Date(x.latest.checked_at),b);
  }
  if(!found.length)el('p',unitRows.length?'No equipment matches this filter.':'No individual equipment recorded in this location. Select another cabinet if the location was renamed.',grid);
  if(state.anchorId){const anchor=tileMap.get(state.anchorId);state.anchorId=null;if(anchor){anchor.focus?.({preventScroll:true});anchor.scrollIntoView?.({block:'nearest'});}}
  if(state.openId||state.nextAfter){const report=state.report===true,requested=state.openId?unitRows.find(x=>x.id===state.openId):rj571NextUnchecked(unitRows,state.nextAfter);state.openId=state.nextAfter=null;state.report=false;
   if(requested){const tile=tileMap.get(requested.id);if(tile)open(requested,tile,report);else{state.filter='all';state.search='';filter.value='all';search.value='';state.openId=requested.id;state.report=report;render();}}
   else if(!report)el('p','No unchecked equipment remains for today.',grid);
  }
  function open(x,b,report=false){
   if(!valid())return;
   grid.hidden=true;filters.hidden=true;detail.hidden=false;detail.replaceChildren();
   const back=button('‹ Back to equipment checks',detail,()=>{detail.hidden=true;grid.hidden=false;filters.hidden=false;detail.replaceChildren();b.focus?.();});back.className='rj-section-back';
   const f=el('section','',detail);f.dataset.serviceAccent=x.service_section||'unclassified';f.className='rj569-check-form';
   el('h3',x.item,f);if(x.asset_number)el('p','Asset '+x.asset_number,f);
   el('p','Inventory location: '+rj569Location(x),f);
   el('p','Recorded condition: '+x.condition,f);
   if(x.latest){
    const h=x.latest;const t=el('div','',f);t.className='rj569-last-check';
    el('strong','Last check: '+(h.present?h.condition:'Not present'),t);
    el('p',h.checker_name+' · '+rj569Date(h.checked_at),t);
    if(h.present)el('p','Observed location: '+([h.apparatus_label,h.location].filter(Boolean).join(' · ')||'Not recorded'),t);
    if(typeof h.notes==='string'&&h.notes.trim())el('p','Note: '+h.notes.trim(),t).className='rj569b-full-note';
    if(h.review_needed)el('p','Flagged for equipment review at time of check.',t);
   }
   if(mods.has('maintenance')&&rj571Issue(x)){const repairHost=el('div','',f);const defect=rj571CurrentCheck(x)&&!x.latest.present?'Not present':rj571CurrentCheck(x)&&['Needs repair','Out of service'].includes(x.latest.condition)?x.latest.condition:['Needs repair','Out of service'].includes(x.condition)?x.condition:'Observed discrepancy';const launch=()=>rj571RepairForm(d,x,repairHost,defect,rj571CurrentCheck(x)?x.latest.notes:'',valid);button('Report deficiency / request repair',repairHost,launch);if(report)launch();}
   const field=el('fieldset','',f);el('legend','Is the item present?',field);
   const group=el('div','',field);group.className='rj569-presence';const presenceName='rj569-presence-'+x.id;
   function choice(label,value){const l=el('label','',group);const i=el('input','',l);i.type='radio';i.name=presenceName;i.value=value;el('span',label,l);return i;}
   const yes=choice('Present','yes'),no=choice('Not present','no');
   const observed=el('div','',f);observed.className='rj569a-observed';
   const condition=el('select','',el('label','Equipment status (observed condition)',observed));
   el('option','Select status…',condition).value='';
   for(const c of ['Serviceable','Needs repair','Out of service','Unknown'])el('option',c,condition).value=c;
   const missingHint=el('small','Status and location cannot be verified when the item is not present.',observed);missingHint.hidden=true;
   const changeLabel=el('label','',observed);changeLabel.className='rj569-change-location';
   const change=el('input','',changeLabel);change.type='checkbox';el('span','Change location',changeLabel);
   const location=personnelField(observed,x.apparatus_id?'Compartment / mounting location':'Station / storage location',x.location||'');
   location.parentElement.hidden=true;location.disabled=true;
   change.onchange=()=>{location.disabled=no.checked||!change.checked;location.parentElement.hidden=!change.checked;if(change.checked&&!no.checked)location.focus?.();};
   const notes=el('textarea','',el('label','Notes (optional)',f));notes.maxLength=1000;notes.rows=3;
   const feedback=el('p','',f);feedback.setAttribute('role','status');
   const actionRow=el('div','',f);actionRow.className='rj571-check-actions';let saving=false;
   async function submitCheck(after){
    if(!valid()||saving)return;
    if(!yes.checked&&!no.checked){feedback.textContent='Select present or not present.';return;}
    if(yes.checked&&!condition.value){feedback.textContent='Select the observed equipment status.';return;}
    saving=true;sync();feedback.textContent='Saving check…';
    try{
     const p={present:yes.checked,condition:yes.checked?condition.value:null,location:yes.checked?(change.checked?location.value.trim():x.location||''):null,notes:notes.value.trim(),
      expected_latest:x.latest?.id||null,expected_apparatus:x.apparatus_id||null,expected_location:x.location||'',expected_condition:x.condition};
     const h=await query(db.rpc('rj569_save_check',{d,e:x.id,p}));
     if(!valid()||!f.isConnected)return;
     notice('Inventory check saved · '+h.checker_name+' · '+rj569Date(h.checked_at)+(h.review_needed?' · Flagged for review':''));
     if(after==='next'){state.nextAfter=x.id;state.filter='all';state.search='';}else if(after==='repair'){state.openId=x.id;state.report=true;state.filter='all';state.search='';}else state.anchorId=x.id;
     try{await loadInventory();}catch(e){notice('Check saved; unable to reload inventory: '+(e.message||e));}
    }catch(e){if(valid()&&f.isConnected){feedback.textContent='Check not saved: '+(e.message||e);saving=false;sync();}}
   }
   const save=button('Save inventory check',actionRow,()=>submitCheck('list'));
   const next=button('Save & next unchecked',actionRow,()=>submitCheck('next'));next.className='rj571-primary';
   const repair=button('Save & report deficiency',actionRow,()=>submitCheck('repair'));
   function sync(){condition.disabled=saving||no.checked;change.disabled=saving||no.checked;location.disabled=saving||no.checked||!change.checked;yes.disabled=no.disabled=saving;notes.disabled=saving;missingHint.hidden=!no.checked;save.disabled=next.disabled=saving||(!no.checked&&!(yes.checked&&condition.value));repair.hidden=!mods.has('maintenance')||!(yes.checked&&['Needs repair','Out of service'].includes(condition.value)||no.checked);repair.disabled=save.disabled;}
   yes.onchange=no.onchange=condition.onchange=sync;sync();
   const history=el('details','',f);el('summary','Check history',history);
   const hout=el('div','',history);let cursor=null,loaded=false;
   const more=button('Load check history',history,async()=>{
    more.disabled=true;
    try{
     const entries=await query(db.rpc('rj569_check_history',{d,e:x.id,before_id:cursor}));
     if(!valid()||!f.isConnected)return;
     if(!loaded&&!entries.length)el('p','No previous checks.',hout);
     for(const h of entries){
      const line=el('div','',hout);line.className='rj569-history-entry';
      el('strong',(h.present?h.condition:'NOT PRESENT')+' · '+h.checker_name,line);
      el('p',rj569Date(h.checked_at),line);
      if(h.present){el('p','Location: '+([h.apparatus_label,h.location].filter(Boolean).join(' · ')||'Not recorded'),line);if(h.previous_location!==h.location)el('small','Previous location: '+(h.previous_location||'Not recorded'),line);}
      if(h.notes)el('p',h.notes,line);
      if(h.review_needed)el('small','Flagged for review at time of check',line);
      else if(h.master_updated)el('small','Master inventory updated',line);
     }
     loaded=true;cursor=entries.at(-1)?.id||cursor;more.hidden=entries.length<50;more.textContent='Load older checks';more.disabled=false;
    }catch(e){if(f.isConnected){el('p','History unavailable: '+(e.message||e),hout);more.disabled=false;}}
   });
   back.focus?.();list.scrollIntoView?.({block:'start'});
  }
 }
 search.oninput=filter.onchange=render;render();
}

// RC568 — store exact truck compartment independently of the station storage location.
function rj568AssignmentFields(host,units,x,defaultUnit){
 const activeMember=!!(x?.user_id&&!x?.returned_on);
 if(activeMember){el('p','Return this member-issued asset to inventory before assigning it to apparatus.',host).className='muted';return null;}
 const original=x?.apparatus_id||'',wrap=el('section','',host);
 const select=el('select','',el('label','Apparatus assignment',wrap));
 el('option','Not assigned to apparatus',select).value='';
 for(const u of units)el('option',u.label,select).value=u.key;
 if(original&&!units.some(u=>u.key===original))el('option','Current apparatus (unavailable / retired)',select).value=original;
 select.value=original||defaultUnit||'';
 const compartment=personnelField(wrap,'Compartment / mounting location',x?.apparatus_location||'');compartment.placeholder='e.g. Driver side — Compartment 2';
 const sync=()=>{compartment.parentElement.hidden=!select.value;compartment.disabled=!select.value;};
 select.onchange=()=>{compartment.value=select.value===original?(x?.apparatus_location||''):'';sync();};sync();
 return {select,compartment};
}
function rj568AssignExisting(d,unit,rows,apparatusName,host){
 const f=el('section','',host);f.className='inventory-form';
 el('h3','Assign existing asset to '+unit.label,f);
 const eligible=rows.filter(x=>x.condition!=='Retired'&&(!x.user_id||x.returned_on)&&x.apparatus_id!==unit.key);
 const search=personnelField(f,'Find asset by name, number, category or current location');search.type='search';
 const select=el('select','',el('label','Select equipment',f));
 const rebuild=()=>{const last=select.value;select.replaceChildren();el('option','Choose an asset',select).value='';for(const x of eligible.filter(x=>assetLookupText(x,[apparatusName(x),x.apparatus_location].filter(Boolean).join(' ')).includes(search.value.trim().toLowerCase())))el('option',[x.item,x.asset_number||x.serial_number,apparatusName(x)||x.location].filter(Boolean).join(' · '),select).value=x.id;select.value=[...eligible].some(x=>x.id===last)?last:'';};
 search.oninput=rebuild;rebuild();
 const location=personnelField(f,'Compartment / mounting location');location.placeholder='e.g. Officer side — Compartment 1';
 const feedback=el('p','',f);feedback.setAttribute('role','alert');feedback.style.color='#ffb1a8';
 if(!eligible.length)el('p','No available assets in this inventory section. Add a new asset or return member-issued equipment first.',f);
 const save=button('Save assignment',f,async()=>{feedback.textContent='';const x=eligible.find(x=>x.id===select.value);if(!x){feedback.textContent='Choose an asset first.';return;}if(x.apparatus_id&&!confirm('Move '+x.item+' from '+apparatusName(x)+' to '+unit.label+'?'))return;save.disabled=true;try{let q=db.from('rj_issued_equipment').update({apparatus_id:unit.key,apparatus_location:location.value.trim()||null,apparatus_location_unit:unit.key}).eq('id',x.id).eq('department_id',d);q=x.apparatus_id?q.eq('apparatus_id',x.apparatus_id):q.is('apparatus_id',null);await query(q.select('id').single());if(current===d&&page==='inventory')await loadInventory();}catch(e){feedback.textContent='Unable to assign equipment: '+(e.message||e);}finally{save.disabled=false;}});
 save.disabled=!eligible.length;button('Close',f,()=>f.remove());f.scrollIntoView({block:'start',behavior:'smooth'});
}
function inventoryForm(d,x,host,{units=[],defaultUnit=null}={}){host.querySelector('.inventory-form')?.remove();const f=el('section','',host);f.className='inventory-form';el('h3',x?'Edit equipment':'Add equipment',f);const service=inventorySectionField(f,x);const assignmentFields=rj568AssignmentFields(f,units,x,defaultUnit);const fields={};for(const [k,label,type] of [['item','Equipment name'],['asset_number','Department equipment number'],['barcode_value','Barcode / label number'],['serial_number','Manufacturer serial number'],['category','Equipment type / category'],['manufacturer','Manufacturer'],['model','Model'],['size','Size'],['location','Storage location'],['manufactured_on','Manufacture date','date'],['purchased_on','Purchase date','date'],['in_service_on','In-service date','date'],['replacement_on','Replacement / expiration date','date'],['inspection_due','Next inspection date','date'],['replacement_cost','Estimated replacement cost ($)','number'],['notes','Notes']])fields[k]=personnelField(f,label,x?.[k]??(k==='category'?'Other':''),type||'text');rj565CategorySuggestions(fields.category);button('Scan barcode into this field',f,()=>openEquipmentLookup({title:'Associate asset barcode',onCode:code=>{fields.barcode_value.value=code}}));el('p','Barcode is optional. Use any unique printed label number or scannable code assigned to this item.',f).className='muted';el('label','Condition',f);const cond=el('select','',f);for(const c of ['Unknown','Serviceable','Needs repair','Out of service','Retired'])el('option',c,cond).value=c;cond.value=x?.condition||'Unknown';const feedback=el('p','',f);feedback.setAttribute('role','alert');feedback.style.color='#ffb1a8';const save=button('Save equipment',f,async()=>{feedback.textContent='';save.disabled=true;try{const data={condition:cond.value,service_section:service.value};for(const [k,v] of Object.entries(fields))data[k]=v.type==='date'?v.value||null:k==='replacement_cost'?(v.value===''?null:Number(v.value)):v.value.trim();if(!data.item)throw Error('Equipment name required');if(data.replacement_cost!==null&&(!Number.isFinite(data.replacement_cost)||data.replacement_cost<0))throw Error('Enter a valid replacement cost');if(assignmentFields){const target=assignmentFields.select.value||null;const compartment=target?assignmentFields.compartment.value.trim()||null:null;if(target!==(x?.apparatus_id||null)||compartment!==(x?.apparatus_location||null)){data.apparatus_id=target;data.apparatus_location=compartment;data.apparatus_location_unit=target;}}
 if(x){let q=db.from('rj_issued_equipment').update(data).eq('id',x.id).eq('department_id',d);if(Object.hasOwn(data,'apparatus_id'))q=x.apparatus_id?q.eq('apparatus_id',x.apparatus_id):q.is('apparatus_id',null);await query(q.select('id').single());}
 else await query(db.from('rj_issued_equipment').insert({...data,department_id:d,user_id:null}).select('id').single());
 if(current===d&&page==='inventory')await loadInventory();}catch(err){feedback.textContent='Unable to save equipment: '+(err.message||String(err));}finally{save.disabled=false;}});button('Close',f,()=>{f.remove();if(host.id==='assetFormHost')host.previousElementSibling?.setAttribute('aria-expanded','false');});fields.replacement_cost.step='0.01';fields.replacement_cost.min='0';f.scrollIntoView({block:'start',behavior:'smooth'});}

async function stockPanel(d,parent,assets,selected){
 const panel=el('section','',parent);panel.dataset.rjStart='Stock & reorder'; el('h3','Stock & reorder management',panel);
 const groups=new Map();
 for(const a of assets.filter(a=>a.condition!=='Retired')){const key=[a.item,a.size||''].join(' · ');const g=groups.get(key)||{total:0,issued:0,available:0,other:0,apparatus:0};g.total++;if(a.apparatus_id)g.apparatus++;else if(a.user_id&&!a.returned_on)g.issued++;else if(a.condition==='Serviceable'&&(!a.replacement_on||a.replacement_on>=new Date().toISOString().slice(0,10)))g.available++;else g.other++;groups.set(key,g);}
 const counts=el('details','',panel);el('summary','Individual asset counts by item and size',counts);
 for(const [key,g] of groups)el('p',`${key}: ${g.total} total · ${g.issued} issued · ${g.apparatus} on apparatus · ${g.available} serviceable on hand · ${g.other} other unassigned`,counts);
 el('p','Stock below is separate from individually tracked assets. Do not enter the same equipment in both lists.',panel);
 const allRows=await query(db.from('rj_stock').select('*').eq('department_id',d).order('item'));const rows=allRows.filter(r=>selected==='all'||r.service_section===selected);if(d!==current||page!=='inventory'||selected!==inventorySection)return;
 const formHost=el('div','',panel);button('+ Add stock / consumable',panel,()=>stockForm(d,null,formHost));
 const active=rows.filter(x=>!x.archived), today=new Date().toISOString().slice(0,10);
 const reorder=el('details','',panel);el('summary','Reorder recommendations',reorder);let cost=0,unknown=0,count=0;
 for(const x of active){let available=x.expires_on&&x.expires_on<today?0:x.on_hand;let needed=available<x.minimum?Math.max(0,x.target-available-x.on_order):0;if(!needed)continue;count++;if(x.unit_cost===null)unknown++;else cost+=needed*Number(x.unit_cost);el('p',`${x.item} ${x.size} · order ${needed} ${x.unit} · ${x.unit_cost===null?'Cost unknown':'$'+(needed*Number(x.unit_cost)).toFixed(2)}`,reorder);}
 el('p',`${count} stock lines to reorder · known cost $${cost.toFixed(2)} · ${unknown} missing costs`,reorder);
 const search=personnelField(panel,'Search stock');const list=el('div','',panel);
 function render(){list.replaceChildren();for(const x of rows.filter(x=>[x.item,x.size,x.model,x.location,x.batch].join(' ').toLowerCase().includes(search.value.toLowerCase()))){const card=el('section','',list);card.dataset.serviceAccent=x.service_section||'unclassified';el('h3',x.item+(x.size?' · '+x.size:''),card);const expired=x.expires_on&&x.expires_on<today;const p=el('p',`${x.on_hand} ${x.unit} on hand · ${x.on_order} on order · min ${x.minimum} · target ${x.target}`,card);p.style.color=x.archived?'#aaa':expired||x.on_hand<x.minimum?'#ef7777':'#78dda1';el('p',[inventorySections.find(a=>a[0]===x.service_section)?.[1],x.kind,x.location,x.batch&&'Batch '+x.batch,x.expires_on&&'Expires '+x.expires_on,x.archived&&'Archived',expired&&'Expired stock — unavailable for reorder calculation'].filter(Boolean).join(' · '),card);const admin=el('details','',card);el('summary','Stock Admin',admin);button('Edit stock',admin,()=>stockForm(d,x,admin));button(x.archived?'Restore':'Archive',admin,async()=>{if(!confirm('Change stock archive status?'))return;await query(db.from('rj_stock').update({archived:!x.archived}).eq('id',x.id).eq('department_id',d));await loadInventory()});if(!x.archived){const k=el('select','',admin);for(const [v,l] of [['receive','Receive stock'],['issue','Issue / consume stock'],['return','Return stock'],['adjust','Set counted on-hand quantity'],['order','Record order'],['cancel_order','Cancel ordered quantity'],['receive_order','Receive ordered stock']])el('option',l,k).value=v;const q=personnelField(admin,'Quantity','','number');q.min='0';q.step='1';const n=personnelField(admin,'Notes / adjustment reason');button('Record movement',admin,async()=>{if(q.value===''||!Number.isInteger(Number(q.value))||Number(q.value)<0)throw Error('Enter a whole quantity');await query(db.rpc('rj_stock_move',{s:x.id,k:k.value,q:Number(q.value),n:n.value}));await loadInventory()});}button('Movement history',admin,async()=>{const h=await query(db.from('rj_stock_movements').select('*').eq('stock_id',x.id).order('created_at',{ascending:false}).limit(100));const out=el('div','',admin);for(const v of h)el('p',`${new Date(v.created_at).toLocaleString()} · ${v.kind} ${v.quantity} · on hand ${v.hand_after} · on order ${v.order_after} ${v.note}`,out);if(!h.length)el('p','No movements recorded.',out);});}}
 search.oninput=render;render();
}
function stockForm(d,x,host){host.querySelector('.stock-form')?.remove();const f=el('section','',host);f.className='stock-form';el('h3',x?'Edit stock':'Add stock',f);const service=inventorySectionField(f,x);const kind=el('select','',f);el('option','Quantity-based stock',kind).value='stock';el('option','Consumable',kind).value='consumable';kind.value=x?.kind||'stock';const fields={};for(const [k,l,t] of [['item','Item name'],['size','Size'],['model','Model'],['location','Storage location'],['unit','Unit (each, pair, box)'],['vendor','Preferred vendor'],['batch','Batch / lot'],['expires_on','Batch expiration','date'],['minimum','Minimum quantity','number'],['target','Desired quantity','number'],['unit_cost','Unit cost ($)','number']])fields[k]=personnelField(f,l,x?.[k]??(k==='unit'?'each':['minimum','target'].includes(k)?'0':''),t||'text');button('Save stock',f,async()=>{const data={kind:kind.value,service_section:service.value};for(const [k,v] of Object.entries(fields))data[k]=v.type==='date'?v.value||null:v.type==='number'?(v.value===''?(k==='unit_cost'?null:0):Number(v.value)):v.value.trim();if(!data.item||!data.unit)throw Error('Item and unit required');if(!Number.isInteger(data.minimum)||!Number.isInteger(data.target)||data.minimum<0||data.target<data.minimum)throw Error('Desired quantity must be at least minimum');if(x)await query(db.from('rj_stock').update(data).eq('id',x.id).eq('department_id',d));else await query(db.from('rj_stock').insert({...data,department_id:d}));await loadInventory()});button('Close',f,()=>f.closest('dialog.rj-incident-window')?rjCloseIncidentWindow():f.remove());}

// Alpha 0.7 apparatus and inspection module
async function loadApparatus(){
 const d=current,p=page,actor=user?.id,host=clear('apparatusBody'),ticket=(loadApparatus.ticket||0)+1;loadApparatus.ticket=ticket;const valid=()=>current===d&&page===p&&user?.id===actor&&ticket===loadApparatus.ticket&&host.isConnected;$('apparatusTitle').textContent=p==='inspections'?'Apparatus inspections':'Apparatus';
 const mods=await query(db.from('modules').select('*').eq('department_id',d));const on=k=>mods.some(x=>x.module===k&&x.enabled);
 if(!on(p==='inspections'?'inspections':'apparatus')){el('p','Module disabled.',host);return;}
 const manage=can(d,'equipment')&&on('apparatus');
 const units=await query(db.from('rj_apparatus').select('*').eq('department_id',d).order('unit_number'));
 let readiness=null;try{readiness=await query(db.rpc('rj_readiness_feed',{d}));}catch{el('p','Readiness alerts unavailable — verify apparatus conditions directly.',host).className='rj505-warning';}
 const checks=on('inspections')?await query(db.from('rj_apparatus_checks').select('*').eq('department_id',d).order('sort_order')):[];
 const inspections=on('inspections')?await query(db.from('rj_apparatus_inspections').select('*').eq('department_id',d).order('inspected_at',{ascending:false})):[];
 const assets=manage&&on('inventory')?await query(db.from('rj_issued_equipment').select('*').eq('department_id',d).order('item')):[];
 if(!valid())return;
 if(!rj571Matches(rj571AppState,d)||rj571AppState.page!==p)rj571AppState={scope:rj571Scope(d),page:p,unit:null,filter:'all',search:''};const state=rj571AppState;
 const last=a=>inspections.find(x=>x.apparatus_id===a.id);const due=a=>!last(a)||last(a).result!=='pass'||Date.now()-new Date(last(a).inspected_at).getTime()>=a.inspection_interval*86400000;
 const active=units.filter(a=>a.status!=='Retired');el('p',`${active.length} active units · ${active.filter(a=>a.status==='In service').length} marked in service · ${active.filter(a=>a.status==='Out of service').length} out of service`,host);
 if(on('inspections'))el('p',`${active.filter(due).length} units due for inspection or follow-up`,host);
 if(manage)button('+ Add apparatus',host,()=>apparatusForm(d,null,host));
 const search=personnelField(host,'Search unit or apparatus type',state.search);search.parentElement.dataset.rjStart='Apparatus roster & inspections';const list=el('div','',host);list.dataset.rjStart='Apparatus roster & inspections';
 function render(){if(!valid())return;list.replaceChildren();state.search=search.value;
  const chosen=units.find(x=>x.id===state.unit);if(!chosen){
   state.unit=null;search.parentElement.hidden=false;
   if(on('inspections')){const f=el('select','',el('label','Show apparatus',list));el('option','All apparatus',f).value='all';el('option','Inspection due / follow-up',f).value='due';f.value=state.filter||'all';f.onchange=()=>{state.filter=f.value;render();};}
   const grid=el('div','',list);grid.className='rj566-asset-grid';
   const shown=units.filter(a=>(state.filter!=='due'||a.status!=='Retired'&&due(a))&&[a.unit_number,a.name,a.kind,a.station].join(' ').toLowerCase().includes(search.value.toLowerCase()));
   for(const a of shown){const b=button('',grid,()=>{state.unit=a.id;render();list.scrollIntoView?.({block:'start'});});b.className='rj566-asset-button';b.dataset.tone=a.status==='Out of service'?'alert':a.status==='In service'?'good':'unknown';el('strong',a.unit_number+' · '+a.name,b);el('span',a.status,b).className='rj566-condition';if(on('inspections')&&a.status!=='Retired')el('small',due(a)?'Inspection due / follow-up':'Inspection within interval',b);for(const alert of (readiness||[]).filter(x=>x.apparatus_id===a.id)){el('small',rj505Labels[alert.kind]||alert.kind,b).className='rj569b-issue-note';if(alert.note)el('small',alert.note,b);}}
   if(!shown.length)el('p',units.length?'No apparatus match this filter.':'No apparatus entered yet.',grid);return;
  }
  search.parentElement.hidden=true;button('‹ Back to apparatus roster',list,()=>{state.unit=null;render();list.scrollIntoView?.({block:'start'});}).className='rj-section-back';
  for(const a of [chosen]){
 const card=el('section','',list);el('h3',`${a.unit_number} · ${a.name}`,card);el('p',[a.kind,a.model_year,a.manufacturer,a.model,a.station].filter(Boolean).join(' · '),card);
 el('p','Recorded service status: '+a.status,card).style.color=a.status==='In service'?'#78dda1':a.status==='Out of service'?'#ef7777':'#e8b554';
 if(readiness!==null)rj505UnitAlerts(card,a,d,readiness,manage);
 const quick=el('div','',card);quick.className='rj571-unit-actions';
 const origin={type:'apparatus',unit:a.id,label:a.unit_number+' workspace',page:p};
 if(a.status!=='Retired')rj572QRControl(d,a,card,valid);
 if(on('inventory')&&a.status!=='Retired')button('Perform inventory check',quick,()=>rj571OpenInventory(d,'checks',a.id,origin)).className='rj571-primary';
 if(on('inventory'))button('Assigned equipment',quick,()=>rj571OpenInventory(d,'apparatus',a.id,origin));
 if(on('maintenance')){button('Maintenance',quick,()=>rj571OpenMaintenance(d,a.id,origin));button('Service history',quick,()=>rj571OpenMaintenance(d,a.id,origin,null,null,'service'));}
 if(on('personnel')&&on('apparatus')&&can(d,'qualifications')){const operatorHost=el('div','',card);button('Qualified operators',quick,async()=>{
  operatorHost.replaceChildren();el('h3','Recorded qualified operators',operatorHost);const status=el('p','Loading…',operatorHost);
  try{const data=await query(db.rpc('rj535_readiness',{d}));if(!valid()||!operatorHost.isConnected)return;status.remove();const qualified=(data.members||[]).flatMap(m=>(m.apparatus_qualifications?.items||[]).filter(q=>q.id===a.id&&q.status==='qualified').map(q=>({m,q})));
  for(const {m,q} of qualified)el('p',m.display_name+' · '+rj528yScope(q.scope)+(q.expires_on?' · expires '+q.expires_on:''),operatorHost);if(!qualified.length)el('p','No qualified operators visible in the recorded data.',operatorHost);
  el('small','Recorded qualifications only; verify current authorization and department procedures.',operatorHost);}
  catch(e){if(operatorHost.isConnected)status.textContent='Qualifications unavailable: '+(e.message||e);}
 });}
 const recent=last(a);if(on('inspections')){el('p',recent?`Last inspection: ${new Date(recent.inspected_at).toLocaleString()} · ${recent.result} · ${due(a)?'Due / follow-up required':'Within interval'}`:'No inspection recorded',card).style.color=due(a)?'#e8b554':'#78dda1';if(recent){el('p',`Mileage: ${recent.mileage??'Unknown'} · Engine hours: ${recent.engine_hours??'Unknown'}`,card);for(const r of recent.results.filter(r=>r.status!=='pass'))el('p',`${r.label} · ${r.status==='fail'?'Deficiency':'N/A'}: ${r.note}`,card).style.color='#efaa77';}
 if(a.status!=='Retired'){button('Shared team inspection',quick,()=>rj585Open(d,a)).className='rj571-primary';button('Start individual inspection',quick,async()=>{let active=false;try{active=!!(await query(db.rpc('rj585_read',{d,a:a.id,i:null})))?.session;}catch{}if(!valid()||!card.isConnected)return;if(active&&!confirm('A shared inspection is already open. Start a separate individual inspection anyway?'))return;inspectionForm(a,checks.filter(c=>c.apparatus_id===a.id&&c.active),card);});}
 const hist=el('details','',card);el('summary','Inspection history',hist);const historyLoad=button('Load inspection history',hist,async()=>{const rows=await query(db.from('rj_apparatus_inspections').select('*').eq('apparatus_id',a.id).order('inspected_at',{ascending:false}).limit(100));hist.querySelector('.history-results')?.remove();const out=el('div','',hist);out.className='history-results';for(const x of rows){const h=el('details','',out);el('summary',`${new Date(x.inspected_at).toLocaleString()} · ${x.result}`,h);el('p',`Inspector ID: ${x.inspected_by} · Mileage: ${x.mileage??'Unknown'} · Hours: ${x.engine_hours??'Unknown'}`,h);for(const r of x.results)el('p',`${r.label}: ${r.status}${r.note?' — '+r.note:''}`,h);if(x.notes)el('p',x.notes,h);}if(!rows.length)el('p','No inspections recorded.',out);});button('Inspection history',quick,()=>{hist.open=true;historyLoad.click();hist.scrollIntoView?.({block:'start'});});}
 if(manage){const admin=el('details','',card);el('summary','Apparatus Admin',admin);button('Edit apparatus / service status',admin,()=>apparatusForm(d,a,admin));if(on('inspections')){const panel=el('details','',admin);el('summary','Customize checklist',panel);const currentChecks=checks.filter(c=>c.apparatus_id===a.id);for(const c of currentChecks){const r=el('div','',panel);el('p',c.label+(c.active?'':' (archived)'),r);button(c.active?'Archive':'Restore',r,async()=>{await query(db.from('rj_apparatus_checks').update({active:!c.active}).eq('id',c.id));await loadApparatus()});button('Edit',r,async()=>{const label=prompt('Checklist item',c.label);if(label===null||!label.trim())return;await query(db.from('rj_apparatus_checks').update({label:label.trim()}).eq('id',c.id));await loadApparatus()});}
 const field=personnelField(panel,'New check (e.g. fuel level)');button('Add check',panel,async()=>{if(!field.value.trim())throw Error('Enter a checklist item');await query(db.from('rj_apparatus_checks').insert({department_id:d,apparatus_id:a.id,label:field.value.trim(),sort_order:Math.max(0,...currentChecks.map(c=>c.sort_order))+1}));await loadApparatus()});rj572TemplateControl(panel,d,a,currentChecks,valid);}
 if(on('inventory')){const eq=el('details','',admin);el('summary','Assigned equipment',eq);for(const asset of assets.filter(x=>x.apparatus_id===a.id)){const r=el('div',`${asset.item} · ${asset.asset_number||'No asset number'} · ${asset.condition}${asset.apparatus_location?' · '+asset.apparatus_location:''}`,eq);button('Return to inventory',r,async()=>{await query(db.rpc('rj_link_apparatus_asset',{e:asset.id,a:null}));await loadApparatus()});}const sel=el('select','',eq);el('option','Select unassigned asset',sel).value='';for(const x of assets.filter(x=>!x.user_id&&!x.apparatus_id&&!['Retired','Needs repair','Out of service'].includes(x.condition)))el('option',`${x.item} · ${x.asset_number||'No ID'}`,sel).value=x.id;button('Assign equipment to apparatus',eq,async()=>{if(!sel.value)throw Error('Choose equipment');await query(db.rpc('rj_link_apparatus_asset',{e:sel.value,a:a.id}));await loadApparatus()});}}
 }
 if(!units.length)el('p','No apparatus entered yet.',list);}
 search.oninput=render;render();rjRevealSection(list);
}
function apparatusForm(d,a,host){host.querySelector('.apparatus-form')?.remove();const f=el('section','',host);f.className='apparatus-form';el('h3',a?'Edit apparatus':'Add apparatus',f);const fields={};for(const [k,l,t] of [['unit_number','Unit number'],['name','Apparatus name'],['kind','Apparatus type'],['model_year','Model year','number'],['manufacturer','Manufacturer'],['model','Model'],['vin','VIN'],['plate','License plate'],['station','Station / location'],['inspection_interval','Inspection interval (days)','number'],['notes','Notes']])fields[k]=personnelField(f,l,a?.[k]??(k==='inspection_interval'?'7':k==='kind'?'Engine':''),t||'text');const status=el('select','',el('label','Service status',f));for(const v of ['Unknown','In service','Limited service','Out of service','Retired'])el('option',v,status).value=v;status.value=a?.status||'Unknown';button('Save apparatus',f,async()=>{const data={status:status.value};for(const [k,v] of Object.entries(fields))data[k]=v.type==='number'?(v.value===''?null:Number(v.value)):v.value.trim();if(!data.unit_number||!data.name||!Number.isInteger(data.inspection_interval)||data.inspection_interval<1||data.inspection_interval>365)throw Error('Enter unit number, name and interval (1–365 days)');if(a)await query(db.from('rj_apparatus').update(data).eq('id',a.id).eq('department_id',d));else await query(db.from('rj_apparatus').insert({...data,department_id:d}));await loadApparatus()});button('Close',f,()=>f.closest('dialog.rj-incident-window')?rjCloseIncidentWindow():f.remove());}
function inspectionForm(a,checks,host){host.querySelector('.inspection-form')?.remove();const f=el('section','',host);f.className='inspection-form';el('h3','Inspect '+a.unit_number,f);if(!checks.length){el('p','An authorized officer must configure the checklist first.',f);return;}const inputs=[];for(const c of checks){const row=el('div','',f);row.className='line';el('label',c.label,row);const s=el('select','',row);for(const [v,l] of [['','Select result'],['pass','Pass'],['fail','Deficiency'],['na','Not applicable']])el('option',l,s).value=v;const n=personnelField(row,'Notes (required for deficiency or N/A)');inputs.push([c.id,s,n]);}const mi=personnelField(f,'Mileage (optional)','','number'),hrs=personnelField(f,'Engine hours (optional)','','number');mi.min=hrs.min='0';hrs.step='0.1';const notes=el('textarea','',el('label','Additional notes',f));notes.maxLength=4000;button('Submit inspection',f,async()=>{const answers={};for(const [id,s,n] of inputs){if(!s.value||(['fail','na'].includes(s.value)&&!n.value.trim()))throw Error('Complete every check and explain deficiencies / N/A');answers[id]={status:s.value,note:n.value.trim()};}if(!confirm('Submit this inspection? It will be saved as a historical record.'))return;await query(db.rpc('rj_submit_apparatus_inspection',{a:a.id,answers,mi:mi.value===''?null:Number(mi.value),hrs:hrs.value===''?null:Number(hrs.value),n:notes.value}));await loadApparatus();notice('Inspection saved. Report safety-critical issues immediately according to department procedures.');});button('Close',f,()=>f.closest('dialog.rj-incident-window')?rjCloseIncidentWindow():f.remove());}

// Alpha 0.8 maintenance and deficiencies
function maintenanceSelect(parent,label,options,value=''){const s=el('select','',el('label',label,parent));for(const [v,l] of options)el('option',l,s).value=v;s.value=value;return s;}
function maintenanceNotes(parent,label,value=''){const n=el('textarea','',el('label',label,parent));n.value=value;n.maxLength=4000;return n;}
function localDate(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
async function loadMaintenance(){
 const d=current,actor=user?.id,host=clear('maintenanceBody');const state=rj571Matches(rj571MaintenanceState,d)?rj571MaintenanceState:null;rj571BackLink(d,host,'maintenance');const mods=await query(db.from('modules').select('*').eq('department_id',d));const on=k=>mods.some(x=>x.module===k&&x.enabled);
 if(!on('maintenance')){el('p','Maintenance module disabled.',host);return;}
 const manage=can(d,'equipment');
 const [orders,plans,service,units,assets]=await Promise.all([
 query(db.from('rj_maintenance_orders').select('*').eq('department_id',d).order('reported_at',{ascending:false})),
 query(db.from('rj_maintenance_plans').select('*').eq('department_id',d).order('next_due')),
 query(db.from('rj_maintenance_service').select('*').eq('department_id',d).order('completed_on',{ascending:false})),
 (on('apparatus')||on('inspections'))?query(db.from('rj_apparatus').select('id,unit_number,name,status').eq('department_id',d)):[],
 on('inventory')?query(db.from('rj_issued_equipment').select('id,item,asset_number,condition,apparatus_id').eq('department_id',d)):[]]);
 if(current!==d||user?.id!==actor||page!=='maintenance')return;
 const today=localDate();
 const inUnit=x=>!state?.unit||x.apparatus_id===state.unit||assets.some(a=>a.id===x.asset_id&&a.apparatus_id===state.unit);
 const scopedOrders=orders.filter(x=>inUnit(x)&&(!state?.order||x.id===state.order)&&(!state?.asset||x.asset_id===state.asset));
 const scopedPlans=plans.filter(x=>!state?.unit||x.apparatus_id===state.unit);
 const open=scopedOrders.filter(x=>!['Resolved','Cancelled'].includes(x.status)),active=scopedPlans.filter(x=>x.active);
 if(state?.unit||state?.order||state?.asset){el('p',state.unit?'Maintenance for '+(units.find(a=>a.id===state.unit)?.unit_number||'selected apparatus'):state.order?'Selected work order':'Selected equipment',host);button('Show all department maintenance',host,()=>{rj571MaintenanceState=null;return loadMaintenance();}).className='secondary';}
 const unitName=id=>units.find(x=>x.id===id)?.unit_number||'Apparatus';
 const assetName=id=>assets.find(x=>x.id===id)?.item||'Equipment';
 const title=x=>x.apparatus_id?unitName(x.apparatus_id):x.asset_id?assetName(x.asset_id):'General / station';
 el('p',`${open.length} open work orders · ${open.filter(x=>x.priority==='Urgent').length} urgent · ${active.filter(x=>x.next_due<=today).length} preventive services due`,host);
 el('p','For critical defects, notify command immediately using department procedures. Closing a work order does not change apparatus service status.',host).className='muted';
 const report=el('details','',host);report.className='rj571-report';el('summary','+ Report a deficiency / request repair',report);
 const t=personnelField(report,'Issue title'),n=maintenanceNotes(report,'Describe the issue'),priority=maintenanceSelect(report,'Priority',['Normal','High','Urgent'].map(v=>[v,v]),'Normal');
 const target=maintenanceSelect(report,'Equipment / apparatus',[['','General / station'],...units.filter(x=>x.status!=='Retired').map(x=>['a:'+x.id,x.unit_number+' · '+x.name]),...assets.filter(x=>x.condition!=='Retired').map(x=>['e:'+x.id,x.item+' · '+(x.asset_number||'No ID')])]);
 if(state?.asset&&assets.some(a=>a.id===state.asset))target.value='e:'+state.asset;else if(state?.unit&&units.some(a=>a.id===state.unit))target.value='a:'+state.unit;
 button('Submit maintenance request',report,async()=>{if(!t.value.trim()||!n.value.trim())throw Error('Enter a title and description');await query(db.rpc('rj_report_maintenance',{d,a:target.value.startsWith('a:')?target.value.slice(2):null,e:target.value.startsWith('e:')?target.value.slice(2):null,t:t.value.trim(),n:n.value,p:priority.value}));await loadMaintenance();notice('Maintenance request recorded.');});
 const openHeading=el('h3','Open work orders',host);
 for(const x of open)renderOrder(x,host);
 if(!open.length)el('p','No open work orders.',host);
 const closed=el('details','',host);el('summary','Closed work orders ('+(scopedOrders.length-open.length)+')',closed);for(const x of scopedOrders.filter(x=>!open.includes(x)))renderOrder(x,closed);
 function renderOrder(x,parent){const card=el('section','',parent);el('h3',title(x)+' · '+x.title,card);const line=el('p',`${x.priority} · ${x.status} · ${new Date(x.reported_at).toLocaleDateString()}`,card);if(x.priority==='Urgent'&&open.includes(x))line.style.color='#ff7777';el('p',x.description,card);if(x.inspection_id)el('p','Source: failed apparatus inspection check',card);if(x.due_on)el('p','Due: '+x.due_on,card);if(x.vendor||x.cost!==null)el('p',`Vendor: ${x.vendor||'Unknown'} · Cost: ${x.cost===null?'Unknown':'$'+Number(x.cost).toFixed(2)}`,card);if(x.resolution)el('p','Work notes: '+x.resolution,card);if(x.closed_at)el('p','Closed: '+new Date(x.closed_at).toLocaleString(),card);
 if(!manage||!open.includes(x))return;const f=el('details','',card);el('summary','Maintenance Admin',f);const s=maintenanceSelect(f,'Status',['Open','In progress','Awaiting parts','Resolved','Cancelled'].map(v=>[v,v]),x.status),p=maintenanceSelect(f,'Priority',['Normal','High','Urgent'].map(v=>[v,v]),x.priority),dt=personnelField(f,'Due date',x.due_on||'','date'),v=personnelField(f,'Vendor',x.vendor),c=personnelField(f,'Actual repair cost',x.cost===null?'':String(x.cost),'number'),n=maintenanceNotes(f,'Work performed / closure reason',x.resolution);c.min='0';c.step='0.01';button('Save work order',f,async()=>{if(['Resolved','Cancelled'].includes(s.value)&&!n.value.trim())throw Error('Document closure reason');if(['Resolved','Cancelled'].includes(s.value)&&!confirm('Close this work order? Apparatus service status is unchanged.'))return;await query(db.rpc('rj_update_maintenance',{w:x.id,s:s.value,p:p.value,dt:dt.value||null,v:v.value,c:c.value===''?null:Number(c.value),n:n.value}));await loadMaintenance();});}
 const preventive=el('h3','Preventive maintenance',host);
 if(manage&&units.some(x=>x.status!=='Retired')){const f=el('details','',host);el('summary','+ Add maintenance schedule',f);const a=maintenanceSelect(f,'Apparatus',units.filter(x=>x.status!=='Retired').map(x=>[x.id,x.unit_number+' · '+x.name]));a.selectedIndex=0;if(state?.unit&&units.some(u=>u.id===state.unit&&u.status!=='Retired'))a.value=state.unit;const t=personnelField(f,'Service (e.g. oil change)'),i=personnelField(f,'Interval in days','365','number'),dt=personnelField(f,'Next due date',today,'date');i.min='1';i.max='3650';button('Save schedule',f,async()=>{if(!t.value.trim()||!dt.value||!Number.isInteger(Number(i.value)))throw Error('Complete schedule fields');await query(db.from('rj_maintenance_plans').insert({department_id:d,apparatus_id:a.value,title:t.value.trim(),interval_days:Number(i.value),next_due:dt.value}));await loadMaintenance();});}
 for(const x of scopedPlans){const f=el('details','',host);el('summary',`${unitName(x.apparatus_id)} · ${x.title} · ${x.active?'Due '+x.next_due:'Archived'}`,f);if(x.active&&x.next_due<=today)el('p','Service due / overdue',f).style.color='#ffb46b';el('p',`Every ${x.interval_days} days`,f);if(manage){button(x.active?'Archive schedule':'Restore schedule',f,async()=>{await query(db.from('rj_maintenance_plans').update({active:!x.active}).eq('id',x.id));await loadMaintenance();});if(x.active){const dt=personnelField(f,'Completed on',today,'date'),v=personnelField(f,'Vendor'),c=personnelField(f,'Actual cost','','number'),n=maintenanceNotes(f,'Service performed');c.min='0';c.step='0.01';button('Record completed service',f,async()=>{if(!n.value.trim())throw Error('Document the service performed');await query(db.rpc('rj_complete_maintenance',{p:x.id,dt:dt.value,v:v.value,c:c.value===''?null:Number(c.value),n:n.value}));await loadMaintenance();});}}
 const h=el('details','',f);el('summary','Service history',h);for(const y of service.filter(y=>y.plan_id===x.id)){el('p',`${y.completed_on} · ${y.vendor||'Vendor not recorded'} · ${y.cost===null?'Cost unknown':'$'+Number(y.cost).toFixed(2)}`,h);el('p',y.notes,h);}if(!service.some(y=>y.plan_id===x.id))el('p','No service recorded.',h);}
 if(!scopedPlans.length)el('p','No preventive maintenance schedules.',host);
 if(state?.unit||state?.order||state?.asset){const dest=state.section==='service'?preventive:openHeading;rjRevealSection(dest);if(state.section==='service'){for(const f of host.querySelectorAll('details'))if(f.querySelector('summary')?.textContent==='Service history'){f.parentElement.open=true;f.open=true;}}}
}

async function loadOfficeModule(key, archivedView=false){
 const d=current,host=clear(key+'Body'),admin=members.some(m=>m.department_id===d&&m.status==='active'&&m.role==='admin');
 if(key==='communications'){
  if(can(d,'network')||members.some(m=>can(m.department_id,'network')))button('Officer Network',host,openNetwork);
  archivedView=Boolean(archivedView&&admin);
  const rows=await query(db.from('rj_announcements').select('*').eq('department_id',d).eq('archived',archivedView).order('created_at',{ascending:false}));if(current!==d||page!==key)return;
  const ids=rows.map(x=>x.id),acks=ids.length?await query(db.from('rj_notice_ack').select('*').in('notice_id',ids)):[];
  if(current!==d||page!==key)return;void refreshMessageBell();
  const bar=admin?el('div','',host):null;
  if(bar){bar.className='message-toolbar';button(archivedView?'Back to active messages':'Open archive',bar,()=>loadOfficeModule(key,!archivedView)).classList.add('secondary');}if(can(d,'station')){const calls=await query(db.from('modules').select('enabled').eq('department_id',d).eq('module','calls').maybeSingle());if(current!==d||page!==key)return;if(calls?.enabled)button('Station messaging',bar||host,()=>openStationMessaging());}
  if(archivedView)el('h3','Archived messages',host);
  const cancellations=await query(db.from('rj_event_notices').select('*').order('created_at',{ascending:false}));
  if(current!==d||page!==key)return;
  if(!archivedView){const section=el('section','',host);el('h3','Event cancellations',section);const old=el('details','',section);el('summary','Read cancellation notices',old);for(const n of cancellations){const card=el('section','',n.read_at?old:section);el('h3','CANCELLED · '+n.title,card).style.color='#ef7777';el('p',n.department_name+' · Originally scheduled: '+new Date(n.starts_at).toLocaleString(),card);if(!n.read_at)button('Mark as read',card,async()=>{await query(db.rpc('rj_event_notice_read',{n:n.id}));await loadOfficeModule(key);});}if(!cancellations.length)el('p','No cancellation notices.',section);}

  if(!archivedView)await rj512Inbox(d,host);if(current!==d||page!==key)return;
  const roster=admin?await query(db.rpc('rj_message_roster',{d})):[];
  const unread=await query(db.rpc('rj_unread_items',{d}));const replies=ids.length?await query(db.from('rj_notice_replies').select('*').in('notice_id',ids).order('created_at')):[];
  const responses=replies.length?await query(db.from('rj_admin_responses').select('*').in('reply_id',replies.map(r=>r.id)).order('created_at')):[];
  if(current!==d||page!==key)return;
  if(admin&&!archivedView){
   const f=el('div','',host);f.className='message-compose';f.hidden=true;const compose=button('+ New message',bar,()=>{f.hidden=!f.hidden;compose.textContent=f.hidden?'+ New message':'Close composer';compose.setAttribute('aria-expanded',String(!f.hidden));if(!f.hidden)t.focus({preventScroll:true});else{t.value='';n.value='';c.checked=false;group.value='all';apply();}});compose.setAttribute('aria-expanded','false');bar.prepend(compose);const t=personnelField(f,'Title'),n=maintenanceNotes(f,'Message'),c=el('input','',el('label','Require acknowledgment',f));c.type='checkbox';
   el('h3','Recipients',f);const group=el('select','',f);for(const [v,l] of [['all','All active members'],['officers','Admins and delegated officers'],['custom','Select individuals'],...Array.from(new Set(roster.map(r=>r.rank_name).filter(Boolean))).map(r=>['rank:'+r,'Rank: '+r])])el('option',l,group).value=v;
   const choices=roster.map(r=>{const label=el('label','',f),box=el('input','',label);box.type='checkbox';label.append(document.createTextNode(r.display_name+(r.rank_name?' · '+r.rank_name:'')));return {r,box};});
   const apply=()=>{for(const {r,box} of choices)box.checked=group.value==='all'||(group.value==='officers'&&r.officer)||(group.value==='rank:'+r.rank_name);};group.onchange=apply;apply();
   button('Send message',f,async()=>{const people=choices.filter(x=>x.box.checked).map(x=>x.r.user_id);if(!t.value.trim()||!n.value.trim()||!people.length)throw Error('Enter title, message and recipients');await query(db.rpc('rj_publish_message',{d,t:t.value.trim(),b:n.value.trim(),c:c.checked,people}));await loadOfficeModule(key);});
  }
  const entries=[];
  if(!archivedView){const net=await query(db.rpc('rj_network_inbox'));if(current!==d||page!==key)return;for(const x of net)entries.push({time:x.last_at,title:x.subject,sub:x.participants||'Officer Network',preview:'Officer conversation',blue:Number(x.blue),green:Number(x.green),open:()=>openNetworkThread(x,()=>loadOfficeModule(key))});}
  for(const x of rows){const pending=unread.filter(i=>i.notice_id===x.id),rr=replies.filter(r=>r.notice_id===x.id),zz=responses.filter(z=>rr.some(r=>r.id===z.reply_id));const latest=[...rr,...zz].sort((a,b)=>b.created_at.localeCompare(a.created_at))[0];entries.push({time:latest?.created_at||x.created_at,title:(x.critical?'CRITICAL · ':'')+x.title,sub:'Department announcement',preview:latest?.body||x.body,blue:pending.filter(i=>i.kind==='message').length,green:pending.filter(i=>i.kind!=='message').length,open:()=>openDepartmentChat(d,x,admin,archivedView)});}
  renderChatInbox(host,entries,archivedView?'No archived messages.':'No conversations yet.');
 }else if(key==='treasurer'){await loadTreasurer(d,host);
 }else if(key==='minutes'){await loadMinutes(d,host);
 }else if(key==='documents'){await loadFileLibrary(d,host,false);

 }else{
  if(!admin){el('p','Reports are available to department administrators.',host);return;}
  button('Department data exports ›',host,()=>rj521Open(d));
  await rj515Reports(d,host,async(host)=>{
  const yr=personnelField(host,'Reporting year',String(new Date().getFullYear()),'number'),out=el('div','',host);out.id='reportsOutput';rjAttachSectionRoot(out,'Administrative reports');
  const run=async()=>{const y=Number(yr.value);if(!Number.isInteger(y)||y<1900||y>2200)throw Error('Invalid year');const report=await query(db.rpc('rj_beta_report',{d,y}));if(current!==d||page!==key)return;out.replaceChildren();el('h3',`Annual report — ${y}`,out);el('p','UTC reporting year. Training credit covers department-hosted and department-verified manual records only. Current roster and current targets are used; call percentages are not eligibility-adjusted compliance measures. Empty tables may indicate disabled modules.',out);const members=report.members.map(m=>({...m,call_participation_pct:m.department_calls?Math.round(m.calls_attended/m.department_calls*1000)/10:null}));const summary=Object.entries(report.summary).map(([metric,value])=>({metric,value}));const costs=report.maintenance;const known=costs.filter(x=>x.cost!==null);el('p',`Recorded maintenance costs: $${known.reduce((a,x)=>a+Number(x.cost),0).toFixed(2)} (${costs.length-known.length} unknown costs; work orders and service entries may overlap)`,out);for(const [title,rows] of [['Summary',summary],['Member participation',members],['Training requirements',report.requirements],['Equipment replacement list (current)',report.equipment],['Apparatus inspections',report.inspections],['Recorded maintenance costs',costs]])reportTable(out,title,rows,y);button('Print report',out,()=>{document.body.classList.add('printing-report');try{window.print()}finally{document.body.classList.remove('printing-report')}});};button('Generate report',host,run);await run();
  });
 }
}

// Message center indicator: outstanding critical acknowledgments only.
let bellRequest=0;
async function refreshMessageBell(){
 const seq=++bellRequest,d=current,u=user?.id,b=$('goMessages'),badge=$('messageCount');
 if(!u||!d||b.hidden||$('app').hidden){badge.hidden=true;if($('newMessageCount'))$('newMessageCount').hidden=true;if($('replyCount'))$('replyCount').hidden=true;return;}
 try{
  const count=Number(await query(db.rpc('rj_message_pending',{d})))+(await query(db.from('rj_event_notices').select('id').is('read_at',null))).length;
  if(seq!==bellRequest||current!==d||user?.id!==u||b.hidden||$('app').hidden)return;
  const items=await query(db.rpc('rj_unread_items',{d}));if(seq!==bellRequest||current!==d||user?.id!==u)return;
  const net=await query(db.rpc('rj_network_inbox'));if(seq!==bellRequest||current!==d||user?.id!==u)return;const localBlue=items.filter(x=>x.kind==='message').length;let reminderN=0;try{reminderN=Number((await query(db.rpc('rj512_list',{d})))?.unread||0);}catch(e){console.warn('Reminder count unavailable',e);}if(seq!==bellRequest||current!==d||user?.id!==u||b.hidden||$('app').hidden)return;const blue=localBlue+net.reduce((n,x)=>n+Number(x.blue),0)+reminderN,green=items.length-localBlue+net.reduce((n,x)=>n+Number(x.green),0);
  for(const [id,n] of [['messageCount',count],['newMessageCount',blue],['replyCount',green]]){const z=$(id);if(!z)continue;z.textContent=n>99?'99+':String(n);z.hidden=!n;}
  b.setAttribute('aria-label',`Message center: ${count} critical or cancellation, ${blue} new messages or reminders, ${green} replies`);

 }catch(e){if(seq===bellRequest){badge.hidden=true;if($('newMessageCount'))$('newMessageCount').hidden=true;if($('replyCount'))$('replyCount').hidden=true;b.setAttribute('aria-label','Message center, notice count unavailable');}console.warn('Message indicator unavailable',e);}
}
$('goMessages').onclick=wrap(async()=>{if($('goMessages').hidden||!current)return;page='communications';view();window.scrollTo(0,0);await loadOfficeModule('communications');});
setInterval(()=>{if(!document.hidden&&!rj520Leaving){void refreshMessageBell();void refreshApprovalCounts();void rj520AccessCheck();}},60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!rj520Leaving){void refreshMessageBell();void refreshApprovalCounts();void rj520AccessCheck();}});
window.addEventListener('offline',()=>{if(user&&!rj520Leaving)rj520Status('Offline — displayed records may be out of date.');});
window.addEventListener('online',()=>{if(user&&!rj520Leaving)void rj520AccessCheck(true);});

// Alpha 0.10 — retrospective call attendance (not dispatch).
function rjCallCategory(c){return c.call_category||c.dispatch_category||(/^WORF(?:\s|$)/i.test((c.incident_number||'').trim())?'fire':/^WORM(?:\s|$)/i.test((c.incident_number||'').trim())?'ems':'unclassified')}
function rjCallCategoryLabel(c){return ({fire:'Fire',ems:'EMS',both:'Fire + EMS',unclassified:'Unclassified'})[rjCallCategory(c)]||'Unclassified'}
function rj544Window(c){const a=Date.parse(c.started_at),b=Date.parse(c.ended_at);return Number.isFinite(a)&&Number.isFinite(b)&&b>=a?Math.round((b-a)/60000):null;}
function rj544Basis(r){if(r?.rj548_apparatus_label&&!r?.rj547_manual_clear)return ' · apparatus scene time';if(r?.rj547_manual_clear)return r?.scene_arrived_at?' · individual clear (officer)':' · individual clear recorded (arrival unknown)';return r?.rj544_time_basis==='incident_window'?' · incident-window estimate (arrival unknown)':r?.rj544_time_basis==='response_signon'?' · responding-to-clear time (arrival unknown)':r?.scene_arrived_at&&r?.scene_departed_at?' · scene time':'';}
function rj544Mismatch(c,r){const n=rj544Window(c);return n!==null&&r?.assignment==='Scene'&&r.minutes!=null&&r.minutes>n;}
async function rj544Reconcile(d,c,refresh){
 if(current!==d||!c.ended_at)return;const n=rj544Window(c);
 if(!confirm('Confirm '+new Date(c.ended_at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})+' was the actual all-clear? Incident elapsed time is '+n+' min. Correct verified response times from radio evidence or label a stale full-window value as an estimate?'))return;
 const changed=await query(db.rpc('rj544_reconcile_clear',{c:c.id,expected:c.ended_at}));rjCloseIncidentWindow();if(refresh)await refresh();notice('Clear confirmed · '+changed+' verified duration(s) reconciled');
}

async function loadCalls(reportYear){
 const d=current, u=user.id, root=clear('callsBody'), manage=can(d,'attendance'),state={index:0,search:'',selected:null,year:null},ticket=(loadCalls.ticket||0)+1;loadCalls.ticket=ticket;let renderTicket=0;
 const valid=()=>!rj520Leaving&&current===d&&user?.id===u&&page==='calls'&&root.isConnected&&loadCalls.ticket===ticket;
 el('p','Retrospective attendance only. Do not enter patient names, addresses or medical details. Not a dispatch or live accountability system.',root);
 const year=personnelField(root,'Reporting year',String(reportYear||new Date().getFullYear()),'number');
 const filter=el('select','',el('label','Call classification',root));for(const [v,t] of [['all','All calls'],['fire','Fire (including combined)'],['ems','EMS (including combined)'],['both','Fire + EMS only'],['unclassified','Unclassified']]){const o=el('option',t,filter);o.value=v;}
 const status=el('p','Loading incidents…',root);status.setAttribute('role','status');
 const out=el('div','',root);out.dataset.rjStart='View incidents';
 if(manage){button('Import dispatch PDFs / backload',root,()=>dispatchImportForm(d,root,refresh));button('Add incident',root,()=>rjOpenIncidentWindow('Add incident',d,null,h=>callForm(d,null,h)));button('Clear station displays',root,async()=>{if(!confirm('Remove all currently displayed attendance QR codes?'))return;await query(db.rpc('rj_station_publish_multi',{d,c:null}));notice('Station displays cleared')});}
 async function render(){
  const seq=++renderTicket;const y=Number(year.value);if(!Number.isInteger(y)||y<1900||y>2200)throw Error('Invalid year');if(state.year!==y){state.index=0;state.selected=null;state.year=y;}
  const live=()=>valid()&&seq===renderTicket;
  const start=new Date(y,0,1).toISOString(),end=new Date(y+1,0,1).toISOString();
  status.textContent='Loading incidents…';
  const calls=await rj571ReadAll(()=>db.from('rj_calls').select('*').eq('department_id',d).gte('started_at',start).lt('started_at',end).order('started_at',{ascending:false}).order('id'));if(!live())return;
  if(manage&&live()){const recent=calls.filter(c=>!c.cancelled&&Date.now()-new Date(c.started_at).getTime()<7*86400000).slice(0,30);const results=await Promise.allSettled(recent.map(c=>rjSyncRadioAttendance(d,c)));const failures=results.filter(x=>x.status==='rejected');if(failures.length)notice('Automatic radio attendance sync unavailable: '+(failures[0].reason?.message||failures[0].reason));}
  if(!live())return;
  const [entries,submissions]=await Promise.all([rj571ReadAll(()=>db.from('rj_call_attendance').select('*').eq('department_id',d).eq('user_id',u).order('call_id')),rj571ReadAll(()=>db.from('rj_call_submissions').select('*').eq('user_id',u).order('call_id'))]);
  if(!live())return;
  status.textContent=`${calls.length} incident(s) found for ${y} · ${depts.find(x=>x.id===d)?.name||'Active department'}`;
  out.replaceChildren();const active=calls.filter(x=>!x.cancelled),mine=entries.filter(x=>active.some(c=>c.id===x.call_id));
  el('p',`${active.length} logged incidents · ${mine.length} attended by you · ${durationText(mine.reduce((s,x)=>s+(x.minutes||0),0))} recorded response time`,out);
  const browse=el('div','',out),detail=el('div','',out),search=personnelField(browse,'Search incident / run number, type or status',state.search,'search');detail.hidden=true;search.placeholder='Incident number, run #, type, status';
  const cards=el('div','',browse);
  const ownById=new Map(entries.map(e=>[e.call_id,e])),subById=new Map(submissions.map(e=>[e.call_id,e]));
  function ownStatus(c){const own=ownById.get(c.id),sub=subById.get(c.id);return c.cancelled?'Cancelled':own?'My attendance · Verified':sub?.status==='pending'?'My attendance · Pending':sub?.status==='denied'?'My attendance · Denied':'No personal attendance recorded';}
  function apply(reset=false){
   if(!live())return;if(reset)state.index=0;state.selected=null;detail.hidden=true;detail.replaceChildren();browse.hidden=false;state.search=search.value;filter.dataset.serviceAccent=filter.value;
   const term=state.search.trim().toLowerCase(),rows=calls.filter(c=>{const cat=rjCallCategory(c);return (filter.value==='all'||cat===filter.value||(cat==='both'&&['fire','ems'].includes(filter.value)))&&[c.incident_number,c.run_number,c.kind,rjCallCategoryLabel(c),ownStatus(c),new Date(c.started_at).toLocaleDateString()].filter(Boolean).join(' ').toLowerCase().includes(term);});
   rj573RecordPager(cards,rows,state,(c,host)=>{
    const row=rj573Row(host,c.incident_number+' · '+c.kind,new Date(c.started_at).toLocaleString()+' · '+rjCallCategoryLabel(c)+(c.run_number?' · Run #'+c.run_number:''),ownStatus(c),()=>openRecord(c),rjCallCategory(c));row.row.dataset.callId=c.id;row.badge.dataset.tone=c.cancelled?'warning':ownById.has(c.id)?'good':subById.get(c.id)?.status==='pending'?'warning':'muted';return row;
   },live);
  }
  search.oninput=()=>apply(true);filter.onchange=()=>apply(true);
  function openRecord(c,scroll=true){
   if(!live())return;state.selected=c.id;browse.hidden=true;detail.hidden=false;detail.replaceChildren();
   button('‹ Back to incident records',detail,()=>{const id=state.selected;apply();const row=[...cards.querySelectorAll('.rj573-record-row')].find(n=>n.dataset.callId===id);row?.focus({preventScroll:true});cards.scrollIntoView?.({block:'start'});}).className='rj-section-back';
   const card=el('section','',detail);card.dataset.category=rjCallCategory(c);card.dataset.search=[c.incident_number,c.run_number,c.kind,rjCallCategoryLabel(c)].join(' ').toLowerCase();card.dataset.callId=c.id;el('h3',c.incident_number+' · '+c.kind,card);el('p','Department run #: '+(c.run_number||'Not assigned')+' · '+rjCallCategoryLabel(c),card);el('p',new Date(c.started_at).toLocaleString()+(c.ended_at?' – '+new Date(c.ended_at).toLocaleString():'')+(c.cancelled?' · Cancelled':''),card);const own=entries.find(x=>x.call_id===c.id), sub=submissions.find(x=>x.call_id===c.id);const elapsed=rj544Window(c);if(elapsed!==null)el('p',(c.rj544_clear_confirmed_at?'Incident dispatch-to-clear: ':'Recorded incident interval: ')+durationText(elapsed),card);el('p',own?`Your attendance: Verified · ${own.rj548_apparatus_label||own.assignment} · ${own.minutes===null?'Time unknown':durationText(own.minutes)}${rj544Basis(own)}`:sub?.status==='pending'?`Your attendance: Pending officer review · ${sub.assignment} · ${sub.minutes??'Unknown'} min`:sub?.status==='denied'?'Your attendance: Denied — you may resubmit':'No personal attendance recorded',card);
   const actions=el('div','',card);actions.className='rj-incident-actions';
   if(manage&&!c.cancelled&&c.rj544_clear_confirmed_at&&own?.assignment==='Scene'&&['incident_window','response_signon'].includes(own.rj544_time_basis)){button('Refresh radio times',actions,async()=>{await rjSyncRadioAttendance(d,c);await render();});}
   if(manage&&!c.cancelled&&['fire','ems'].includes(rjCallCategory(c))&&rj544Mismatch(c,own)){el('p','Verified time exceeds the incident interval.',card).className='muted';button('Confirm clear / fix attendance time',actions,()=>rj544Reconcile(d,c,render));}
   if(manage)button('View incident',actions,()=>rjOpenIncidentWindow('Incident record',d,c,h=>rjIncidentView(d,c,h,render)));
   if(!c.cancelled&&!own)button(sub?.status==='pending'?'Edit my participation':'Submit my participation',actions,()=>rjOpenIncidentWindow('My participation',d,c,h=>callSubmission(c,h)));
   if(manage&&!c.cancelled){button('Manage attendance',actions,()=>rjOpenIncidentWindow('Manage attendance',d,c,h=>callAttendance(d,c,h,render)));button('Attendance QR',actions,()=>rjOpenIncidentWindow('Attendance QR',d,c,h=>rjQRWindow(d,c,h)));}
   if(manage){button('Edit incident',actions,()=>rjOpenIncidentWindow('Edit incident',d,c,h=>callForm(d,c,h)));button('Dispatch report',actions,()=>rjOpenIncidentWindow('Dispatch report',d,c,h=>dispatchDetails(d,c,h,render)));button(c.cancelled?'Restore incident':'Cancel incident',actions,async()=>{if(!confirm('Change incident cancellation status?'))return;await query(db.from('rj_calls').update({cancelled:!c.cancelled}).eq('id',c.id).eq('department_id',d));await render();notice('Incident updated')});if(members.some(m=>m.department_id===d&&m.status==='active'&&m.role==='admin'))button('Delete duplicate',actions,async()=>{if(!confirm('Permanently delete '+c.incident_number+' · '+c.kind+'? Associated attendance, submissions, narratives and dispatch reports will be removed from active records and archived for recovery. Verify this is the duplicate, not the original.'))return;await query(db.rpc('rj_delete_empty_incident',{c:c.id}));await render();notice('Duplicate incident deleted');alert('Duplicate incident deleted.');}).classList.add('rj-delete-incident');}

   if(scroll)detail.scrollIntoView?.({block:'start'});
  }
  const selected=calls.find(c=>c.id===state.selected);if(selected)openRecord(selected,false);else apply();
 }
 const refresh=async()=>{try{await render();if(current===d&&page==='calls'&&out.isConnected)rjRevealSection(out)}catch(e){status.textContent='Unable to load incidents: '+(e.message||String(e));throw e}};
 button('Apply year / refresh incidents',root,refresh);await refresh();
}
async function callForm(d,c,host){host.querySelector('.call-form')?.remove();const f=el('section','',host);f.className='call-form';el('h3',c?'Edit incident':'Add incident',f);
 const local=v=>{const x=new Date(v);return new Date(x.getTime()-x.getTimezoneOffset()*60000).toISOString().slice(0,16)};
 const numbers=el('div','',f);numbers.className='rj-number-fields';const num=personnelField(numbers,'Dispatch incident number',c?.incident_number||''),run=personnelField(numbers,'Department run number',c?.run_number||'');run.maxLength=80;const classification=el('select','',el('label','Call classification',f));for(const [v,t] of [['','Automatic (WORF / WORM)'],['fire','Fire'],['ems','EMS'],['both','Fire + EMS'],['unclassified','Unclassified']]){const o=el('option',t,classification);o.value=v;}classification.value=c?.call_category||'';const auto=el('p','',f);const showAuto=()=>{const info={incident_number:num.value,call_category:classification.value,dispatch_category:c?.dispatch_category};auto.textContent='Effective classification: '+rjCallCategoryLabel(info);const dialog=f.closest('dialog.rj-incident-window');if(dialog)dialog.dataset.serviceAccent=rjCallCategory(info);};num.oninput=showAuto;classification.onchange=showAuto;showAuto();const kind=personnelField(f,'Incident type (e.g. fire, EMS, mutual aid)',c?.kind||''),start=personnelField(f,'Incident date and time',local(c?.started_at||Date.now()),'datetime-local'),end=personnelField(f,'Clear time (optional)',c?.ended_at?local(c.ended_at):'','datetime-local');
 const runHint=el('p','',f);runHint.className='muted';
 let runPolicy=null;try{runPolicy=await query(db.rpc('rj528u_policy',{d}));}catch(e){runHint.textContent='Automatic numbering settings unavailable; server numbering rules still apply.';}
 if(current!==d||!f.isConnected)return;
 if(runPolicy){const updateRunField=()=>{const date=rj528uLocalDate(start.value?new Date(start.value):null,runPolicy.timezone);const managed=!!date&&date>=runPolicy.start_date;run.readOnly=managed;runHint.textContent=managed?'Automatic department numbering — assigned by ReadyJake when the incident qualifies.':'Historical/manual run number before the configured activation date.';};start.addEventListener('change',updateRunField);updateRunField();}

 let latest=null;
 if(c&&!c.cancelled){const versions=await query(db.rpc('rj_incident_narrative_list',{c:c.id}));if(current!==d||!f.isConnected)return;latest=versions[0]||null;}
 el('p','Incident times only. For fire calls, use the linked Fire Service Report. EMS patient reports stay in the state EMR.',f).className='muted';
 const save=button('Save incident',f,async()=>{if(save.disabled)return;save.disabled=true;try{if(current!==d||!num.value.trim()||!kind.value.trim()||!start.value)throw Error('Incident number, type and start time required');const data={incident_number:num.value.trim(),run_number:run.value.trim()||null,call_category:classification.value||null,kind:kind.value.trim(),started_at:new Date(start.value).toISOString(),ended_at:end.value?new Date(end.value).toISOString():null};if(data.ended_at&&Date.parse(data.ended_at)<Date.parse(data.started_at))throw Error('Clear time must follow start time');const matches=await query(db.from('rj_calls').select('id,incident_number').eq('department_id',d).ilike('incident_number',data.incident_number.replace(/[\\%_]/g,x=>'\\'+x)));if(matches.some(x=>x.id!==c?.id))throw Error('Incident number already exists in this department');if(c&&!c.cancelled){if(data.ended_at&&Date.parse(data.ended_at)!==Date.parse(c.ended_at)&&!confirm('Save this as the actual incident clear time? For single-service calls, ReadyJake reconciles the response metrics and verified durations.'))return;await query(db.rpc('rj544_edit_incident',{c:c.id,p:data,expected_revision:latest?.id??null,expected_start:c.started_at,expected_end:c.ended_at??null}));}else if(c)await query(db.from('rj_calls').update(data).eq('id',c.id).eq('department_id',d));else await query(db.from('rj_calls').insert({...data,department_id:d,created_by:user.id}));rjCloseIncidentWindow();await loadCalls(new Date(start.value).getFullYear());notice('Incident saved')}finally{save.disabled=false}});button('Close',f,()=>f.closest('dialog.rj-incident-window')?rjCloseIncidentWindow():f.remove());
}

// RC547: independently save a member's individual scene-clear timestamp.
function rj547MemberClear(d,c,r,timing,host,action,reload){
 const zone=timing.timezone||'America/New_York',day=rj542Local(c.started_at,zone).slice(0,10),metrics=timing.metrics||[],radio=(timing.radio||[]).filter(x=>x.user_id===r.user_id),local=v=>rj542Local(v,zone);
 const service=r.scene_time_service|| (metrics.length===1?metrics[0].service:radio.length===1?radio[0].service:null);
 const get=svc=>{
  const m=metrics.find(x=>x.service===svc),log=radio.find(x=>x.service===svc),saved=!r.scene_time_service||r.scene_time_service===svc;
  const arrival=(saved?r.scene_arrived_at:null)||log?.scene_at||null;
  let clear=saved?r.scene_departed_at:null;
  if(!r.rj547_manual_clear&&log?.departed_at&&(!clear||clear===m?.clear_at))clear=log.departed_at;
  return {m,log,arrival,clear,defaultClear:clear||m?.clear_at||null};
 };
 if(service){const x=get(service);el('p','Responding '+rj543Clock(x.log?.responding_at,zone,day)+' · On scene '+rj543Clock(x.arrival,zone,day)+' · '+(x.clear?'Clear '+rj543Clock(x.clear,zone,day):'Individual clear not recorded'),host);}
 const toggle=button(r.rj547_manual_clear?'Edit individual clear time':'Set clear time',host,()=>{
  const existing=host.querySelector('.rj547-member-clear');if(existing){existing.remove();return;}
  const panel=el('section','',host);panel.className='rj547-member-clear';el('h4','Individual clear time',panel);
  if(!metrics.length){el('p','Classify this incident as Fire or EMS before saving times.',panel);return;}
  const picker=metrics.length>1?maintenanceSelect(panel,'Response service',[["",'Select service'],...metrics.map(m=>[m.service,m.service==='ems'?'EMS':'Fire'])],service||''):null;
  if(picker&&r.scene_time_service)picker.disabled=true;
  const dep=personnelField(panel,'Actual clear / returning time','','datetime-local');dep.step='1';
  const arr=personnelField(panel,'On-scene time (from radio log; correct if needed)','','datetime-local');arr.step='1';
  const guidance=el('p','',panel);guidance.className='muted';
  const preview=el('p','',panel);preview.setAttribute('role','status');
  const svc=()=>picker?picker.value:metrics[0].service;
  const update=()=>{
   const a=rj542WallInstant(arr.value,zone),b=rj542WallInstant(dep.value,zone),m=get(svc()).m;
   if(!svc()){preview.textContent='Select the response service.';return;}
   if(!dep.value){preview.textContent='Enter the time this member left the scene.';return;}
   if(b===null||(arr.value&&a===null)||(a!==null&&b<a)){preview.textContent='Check arrival and clear time.';return;}
   if(m?.clear_at&&b>Date.parse(m.clear_at)){preview.textContent='Clear is later than incident all-clear. Correct the incident time first.';return;}
   preview.textContent=a===null?'Arrival unknown. Clear will be saved; exact scene minutes remain unknown.':'On scene: '+Math.round((b-a)/60000)+' min';
  };
  const fill=()=>{const x=get(svc());arr.value=local(x.arrival);dep.value=local(x.defaultClear);guidance.textContent=x.m?.clear_at?'Incident all-clear: '+rj543Clock(x.m.clear_at,zone,day)+' · Saving here changes only this member.':'No incident all-clear recorded · Saving here changes only this member.';update();};
  if(picker)picker.onchange=fill;arr.oninput=update;dep.oninput=update;fill();
  action('Save member clear time',panel,async()=>{
   const a=rj542WallInstant(arr.value,zone),b=rj542WallInstant(dep.value,zone);
   if(!svc()||b===null||(arr.value&&a===null)||a!==null&&b<a)throw Error('Enter a valid individual clear and arrival time');
   if(a===null&&r.minutes!=null&&!confirm('Arrival is unknown. Save the individual clear and mark scene minutes unknown until arrival is recorded?'))return;
   const result=await query(db.rpc('rj547_save_member_clear',{c:c.id,u:r.user_id,svc:svc(),expected:r.recorded_at??null,p:{timezone:zone,arrived_at:arr.value||null,departed_at:dep.value}}));
   await reload('Member clear saved'+(result.minutes==null?' · Arrival unknown':' · '+result.minutes+' min on scene'));
  });
  button('Cancel',panel,()=>panel.remove());
 });
}

function rj548ApparatusEditor(d,c,timing,host,action,reload){
 const units=timing.units||[];if(!units.length)return;
 const zone=timing.timezone||'America/New_York',day=rj542Local(c.started_at,zone).slice(0,10);
 const box=el('section','',host);el('h3','Apparatus times',box);
 el('p','Radio log fills unit times. Correct a unit once to update its verified crew. Missing unit clear stays unknown; station/direct members are separate.',box);
 for(const u of units.filter(u=>u.active||u.scene_at||u.clear_at)){
  const l=el('section','',box);el('strong',u.label,l);const fmt=v=>rj543Clock(v,zone,day);
  el('p','Responding '+fmt(u.responding_at)+' · On scene '+fmt(u.scene_at)+' · Clear '+fmt(u.clear_at)+' · In quarters '+fmt(u.available_at)+' · '+(u.minutes==null?'Unknown scene minutes':u.minutes+' min on scene'),l);
  const edit=el('details','',l);el('summary','Correct apparatus times',edit);const fields={};
  for(const [k,label] of [['responding_at','Responding'],['scene_at','On scene'],['clear_at','Clear of scene'],['available_at','Back in quarters']]){fields[k]=personnelField(edit,label,rj542Local(u[k],zone),'datetime-local');fields[k].step='1';}
  action('Save apparatus times',edit,async()=>{const p={timezone:zone};for(const [k,v] of Object.entries(fields))p[k]=v.value||null;const n=await query(db.rpc('rj548_save_unit',{c:c.id,aid:u.apparatus_id,p}));await reload('Apparatus times saved · '+n+' crew record(s) updated');});
 }
}
function rj548CrewPicker(d,c,r,timing,host,action,reload){
 const units=(timing.units||[]).filter(u=>u.active);if(!units.length||r.rj547_manual_clear)return;
 const edit=el('details','',host);el('summary',r.rj548_apparatus_label?'Change apparatus':'Assign apparatus',edit);
 const picker=maintenanceSelect(edit,'Apparatus', [['','Select apparatus'],...units.map(u=>[u.apparatus_id,u.label])],r.rj548_apparatus_id||'');
 action('Save crew assignment',edit,async()=>{if(!picker.value)throw Error('Select an apparatus');await query(db.rpc('rj548_apply_crew',{c:c.id,u:r.user_id,aid:picker.value}));await reload('Crew assignment saved');});
}

async function callAttendance(d,c,host,render){host.querySelector('.call-attendance')?.remove();const f=el('section','',host);f.className='call-attendance';el('h3','Incident attendance',f);
 if(!c.cancelled&&can(d,'attendance'))try{await rjSyncRadioAttendance(d,c)}catch(e){el('p','Automatic radio attendance sync unavailable: '+e.message,f);}
 if(!c.cancelled&&can(d,'attendance'))button('Actual times / all clear',f,()=>rjOpenIncidentWindow('Actual incident times',d,c,h=>rj543TimingEditor(d,c,h,render)));
 const timing=await query(db.rpc('rj543_timing_workspace',{c:c.id}));const workspace=timing.attendance;const roster=workspace.roster,rows=workspace.attendance,subs=workspace.submissions;
 if(current!==d||!f.isConnected)return;
 if(!roster.some(x=>x.user_id===user.id)&&can(d,'attendance'))roster.push({user_id:user.id,display_name:profile?.display_name||'Your account'});
 const name=id=>roster.find(x=>x.user_id===id)?.display_name||'Former member';
 const feedback=el('p','',f);feedback.setAttribute('role','status');
 const reload=async msg=>{if(render)await render();if(host.isConnected&&current===d){await callAttendance(d,c,host,render);const status=host.closest('dialog')?.querySelector('.rj-window-status');if(status)status.textContent=msg;}notice(msg)};
 const action=(label,parent,fn)=>{const b=button(label,parent,async()=>{if(current!==d||!f.isConnected)throw Error('Department changed');b.disabled=true;feedback.textContent='Saving…';try{await fn()}catch(e){feedback.textContent=e.message||String(e);throw e}finally{b.disabled=false}});return b};
 if(!c.cancelled&&can(d,'attendance'))rj548ApparatusEditor(d,c,timing,f,action,reload);
 for(const r of subs.filter(x=>x.status==='pending'&&!rows.some(y=>y.user_id===x.user_id))){const l=el('section','',f);el('strong',name(r.user_id),l);const unit=(timing.units||[]).find(u=>u.apparatus_id===r.rj548_apparatus_id);const radioMinutes=r.rj548_apparatus_label?unit?.minutes??null:r.assignment==='Scene'&&r.minutes==null?rj543PendingMinutes(timing,r.user_id):null;el('p',`Pending review · ${r.rj548_apparatus_label||r.assignment} · ${r.rj548_apparatus_label?(radioMinutes??'Unknown'):(r.minutes??radioMinutes??'Unknown')} min${radioMinutes!=null?' (radio-derived on approval)':''}`,l);if(r.rj548_apparatus_label)el('small','Apparatus scene times will be inherited on approval.',l);else if(r.assignment==='Scene')el('small','Approve attendance to set an individual clear time.',l);if(r.user_id===user.id){action('Approve my attendance',l,async()=>{if(!confirm('Confirm your attendance against dispatch logs or another reliable record?')){feedback.textContent='';return}await query(db.rpc('rj543_approve_pending',{c:c.id,u:r.user_id}));await reload('Your attendance approved')})}else for(const approve of [true,false])action(approve?'Approve':'Deny',l,async()=>{if(approve)await query(db.rpc('rj543_approve_pending',{c:c.id,u:r.user_id}));else await query(db.rpc('rj_call_review',{c:c.id,u:r.user_id,approve:false}));await reload(approve?'Attendance approved':'Submission denied')});}
 for(const r of rows){const l=el('section','',f);el('strong',r.identity_at_record||name(r.user_id),l);el('p',`Verified · ${r.rj548_apparatus_label||r.assignment} · ${r.minutes??'Unknown'} min${rj544Basis(r)}`,l);if(!c.cancelled&&can(d,'attendance')&&r.assignment==='Scene'&&roster.some(x=>x.user_id===r.user_id)){rj547MemberClear(d,c,r,timing,l,action,reload);rj548CrewPicker(d,c,r,timing,l,action,reload);}if(r.user_id!==user.id)action('Remove',l,async()=>{if(!confirm('Remove attendance entry?')){feedback.textContent='';return}await query(db.rpc('rj_record_call',{c:c.id,u:r.user_id,a:r.assignment,m:r.minutes,remove_entry:true}));await reload('Attendance removed')});}
 for(const r of subs.filter(x=>x.status==='denied'&&!rows.some(y=>y.user_id===x.user_id)))el('p',name(r.user_id)+' · Denied',f);
 el('h3','Record responders',f);el('p',`${roster.length} active members · ${rows.length} verified responders`,f);el('p','Select members with the same assignment and actual duration. The dispatch record length is not the on-scene duration; leave unknown minutes blank. Existing verified entries are not overwritten by bulk entry.',f);
 const checks=[];for(const r of roster.filter(x=>!rows.some(y=>y.user_id===x.user_id))){const l=el('label','',f);l.className='rj-attendance-choice';const check=el('input','',l);check.type='checkbox';check.value=r.user_id;l.append(document.createTextNode(r.display_name+(r.user_id===user.id?' · you':'')+(subs.some(x=>x.user_id===r.user_id&&x.status==='pending')?' · pending':'')));checks.push(check)}
 if(!checks.length)el('p','No unrecorded active members.',f);
 const assignment=maintenanceSelect(f,'Response assignment',['Scene','Station','Standby','Other'].map(x=>[x,x]),'Scene'),minutes=personnelField(f,'Response minutes (optional)','','number');minutes.min='0';minutes.max='10080';minutes.step='1';
 if(checks.length){button('Select all unrecorded members',f,()=>checks.forEach(x=>x.checked=true));button('Clear selection',f,()=>checks.forEach(x=>x.checked=false));}
 if(checks.length)action('Record selected responders',f,async()=>{const people=checks.filter(x=>x.checked).map(x=>x.value);if(!people.length)throw Error('Select at least one responder');if(people.includes(user.id)&&!confirm('Confirm your own attendance against dispatch logs or another reliable record?')){feedback.textContent='';return}const m=minutes.value===''?null:Number(minutes.value);if(m!==null&&(!Number.isInteger(m)||m<0||m>10080))throw Error('Invalid response minutes');if(people.length===1)await query(db.rpc('rj_record_call',{c:c.id,u:people[0],a:assignment.value,m,remove_entry:false}));else await query(db.rpc('rj_record_call_bulk',{c:c.id,people,a:assignment.value,m}));await reload(people.length+' responder(s) recorded')});
 if(!rows.some(x=>x.user_id===user.id)){action('Record and approve my attendance',f,async()=>{if(!confirm('Verify your own attendance against dispatch logs or another reliable record?')){feedback.textContent='';return}const m=minutes.value===''?null:Number(minutes.value);if(m!==null&&(!Number.isInteger(m)||m<0||m>10080))throw Error('Invalid response minutes');await query(db.rpc('rj_record_call',{c:c.id,u:user.id,a:assignment.value,m,remove_entry:false}));await reload('Your attendance approved')});button('Submit my own attendance for review',f,()=>callSubmission(c,f));}
 const editable=rows.filter(x=>roster.some(r=>r.user_id===x.user_id));if(editable.length){const edit=el('details','',f);el('summary','Correct a verified attendance entry',edit);const member=maintenanceSelect(edit,'Member',editable.map(x=>[x.user_id,name(x.user_id)]),editable[0].user_id),a=maintenanceSelect(edit,'Assignment',['Scene','Station','Standby','Other'].map(x=>[x,x]),'Scene'),m=personnelField(edit,'Minutes (optional)','','number');member.onchange=()=>{const x=editable.find(r=>r.user_id===member.value);a.value=x.assignment;m.value=x.minutes??''};member.onchange();action('Save correction',edit,async()=>{if(member.value===user.id&&!confirm('Confirm your corrected attendance against dispatch logs or another reliable record?')){feedback.textContent='';return}const v=m.value===''?null:Number(m.value);if(v!==null&&(!Number.isInteger(v)||v<0||v>10080))throw Error('Invalid response minutes');await query(db.rpc('rj_record_call',{c:c.id,u:member.value,a:a.value,m:v,remove_entry:false}));await reload('Attendance corrected')})}
 button('Close',f,()=>f.closest('dialog.rj-incident-window')?rjCloseIncidentWindow():f.remove());
}

function callLink(t){const u=new URL(location.origin+location.pathname);u.searchParams.set('call_checkin',t);return u.href}
async function drawCallQR(t,host){const lib=await import('https://esm.sh/qrcode@1.5.4');const image=el('img','',host);image.alt='Scan to submit response attendance';image.style.cssText='width:320px;max-width:100%;display:block;margin:12px auto';image.src=await (lib.default||lib).toDataURL(callLink(t),{width:400,margin:4});const a=el('a','Open attendance link',host);a.href=callLink(t);a.style.color='#f0d39a'}
async function callQR(c,host){const t=await query(db.rpc('rj_call_open',{c:c.id}));host.querySelector('.call-qr')?.remove();const box=el('section','',host);box.className='call-qr';el('p','Scan to submit participation. A standalone code can be valid for up to 24 hours; station publication uses the department’s shorter window.',box);await drawCallQR(t,box)}
async function callSubmission(c,host,t=null){
 host.querySelector('.call-submission')?.remove();const f=el('section','',host);f.className='call-submission';el('h3',c.incident_number+' · '+c.kind,f);
 const existing=(await query(db.from('rj_call_submissions').select('*').eq('call_id',c.id).eq('user_id',user.id)))[0];
 const opts=await query(db.rpc('rj548_member_options',{c:c.id}));if(!f.isConnected)return;
 if(existing)el('p','Submission status: '+existing.status,f);
 let submit;
 if(opts.fire){
  el('p','Select the apparatus you rode, Station if you stayed there, or Direct to scene.',f);
  const choices=[['','Select participation'],...(opts.units||[]).map(a=>[a.id,a.label]),['station','Station / standby'],['direct','Direct to scene']];
  const previous=existing?.rj548_apparatus_id||(['station','direct'].includes(existing?.rj548_choice)?existing.rj548_choice:'');
  const choice=maintenanceSelect(f,'Your participation',choices,previous);
  submit=async()=>{if(!choice.value)throw Error('Select an apparatus, Station, or Direct to scene');await query(db.rpc('rj548_submit',{c:c.id,choice:choice.value,t:t||null}));};
 }else{
  const a=maintenanceSelect(f,'Participation',['Scene','Station','Standby','Other'].map(x=>[x,x]),existing?.assignment||'Scene');const m=personnelField(f,'Response minutes (optional)',String(existing?.minutes??''),'number');m.min='0';m.max='10080';m.step='1';
  submit=async()=>{const minutes=m.value===''?null:Number(m.value);if(minutes!==null&&(!Number.isInteger(minutes)||minutes<0||minutes>10080))throw Error('Invalid response minutes');await query(db.rpc('rj_call_submit',{c:c.id,a:a.value,m:minutes,t}));};
 }
 const save=button('Submit for officer review',f,async()=>{save.disabled=true;try{await submit();if(t){const url=new URL(location.href);url.searchParams.delete('call_checkin');history.replaceState(null,'',url);host.remove()}else{f.remove();if(host.closest('dialog.rj-incident-window'))rjCloseIncidentWindow();}if(page==='calls')await loadCalls();notice('Participation submitted for review')}finally{save.disabled=false}});
 button('Close',f,()=>f.closest('dialog.rj-incident-window')?rjCloseIncidentWindow():f.remove());
}
async function offerCallQR(){const t=new URL(location.href).searchParams.get('call_checkin');if(!t||!profile)return;const c=await query(db.rpc('rj_call_lookup',{t}));if(!c){notice('Attendance QR expired or unavailable for your membership');return}document.getElementById('callOffer')?.remove();const host=el('section','',$('app'));host.id='callOffer';$('app').prepend(host);await callSubmission(c,host,t)}
// Both admin and communications edit the same server-backed station notice.
async function rj528gStationAnnouncement(d,host){
 const actor=user?.id, panel=el('section','',host);panel.className='rj528g-station-notice';
 const valid=()=>panel.isConnected&&!rj520Leaving&&current===d&&user?.id===actor;
 el('h3','Station announcement',panel);
 el('p','Visible to anyone viewing a registered station display. Do not include confidential information.',panel).className='muted';
 const displayCount=el('p','Loading station displays…',panel);
 el('strong','Currently published',panel);
 const published=el('div','Loading announcement…',panel);published.className='rj528g-published-notice';published.setAttribute('aria-live','polite');
 const board=maintenanceNotes(panel,'Edit station announcement','');board.maxLength=1000;board.rows=5;
 const status=el('p','',panel);status.setAttribute('role','status');
 const actions=el('div','',panel);let rows=[],baseline='',loaded=false,busy=false;
 const publish=button('Publish to all station displays',actions,()=>write(false));
 const clearButton=button('Clear station announcement',actions,()=>write(true));
 const refresh=button('Refresh current announcement',actions,()=>load(false,''));
 function controls(){board.disabled=busy||!loaded||!rows.length;publish.disabled=clearButton.disabled=busy||!loaded||!rows.length;refresh.disabled=busy;}
 function paint(next,forceDraft){
  rows=Array.isArray(next)?next:[];loaded=true;
  const dirty=board.value!==baseline;
  const texts=[...new Set(rows.map(r=>String(r.board_notice??'')))];
  const common=texts.length===1?texts[0]:'';
  displayCount.textContent=rows.length+' active station display'+(rows.length===1?'':'s');
  published.replaceChildren();
  if(!rows.length)published.textContent='No active station displays. Register a display first.';
  else if(texts.length===1)published.textContent=common||'No announcement currently published.';
  else{
   el('p','Displays currently have different announcements. Publishing will replace them all.',published);
   for(const row of rows){const line=el('div','',published);el('strong',row.label||row.display_name||'Station display',line);el('p',String(row.board_notice??'')||'No announcement',line);}
  }
  if(forceDraft||!dirty){board.value=common;baseline=common;}
  return dirty&&!forceDraft;
 }
 async function read(forceDraft,successText){
  try{
   const next=await query(db.rpc('rj_station_message_status',{d}));
   if(!valid())return;
   const retained=paint(next,forceDraft);
   status.textContent=successText||(retained?'Current announcement refreshed. Your unsaved draft was retained.':'Current announcement loaded.');
  }catch(e){
   if(!valid())return;
   loaded=false;published.textContent='Unable to load the current announcement.';displayCount.textContent='Station display status unavailable.';
   status.textContent=(successText?successText+' ':'')+'Refresh to verify the published announcement: '+(e.message||String(e));
  }
 }
 async function load(forceDraft,successText){
  if(busy||!valid())return;
  busy=true;controls();try{await read(forceDraft,successText);}finally{busy=false;if(valid())controls();}
 }
 async function write(clearing){
  if(!valid()||busy||!loaded||!rows.length)return;
  const text=clearing?'':board.value.trim();
  if(!clearing&&!text){status.textContent='Enter an announcement or use Clear station announcement.';return;}
  if(!confirm(clearing?'Clear the announcement from every station display?':'Publish this announcement to every station display?'))return;
  busy=true;controls();
  try{
   await query(db.rpc('rj_station_notice',{d,n:text}));
   if(!valid())return;
   // A successful write is shared by every screen. Re-read the authoritative value.
   board.value=text;baseline=text;
   await read(true,clearing?'Station announcement cleared.':'Announcement published. Displays refresh approximately every 10 seconds.');
  }catch(e){if(valid())status.textContent='Announcement was not updated: '+(e.message||String(e));}
  finally{busy=false;if(valid())controls();}
 }
 controls();await load(true,'');return panel;
}
async function openStationMessaging(){
 const d=current;if(!can(d,'station'))throw Error('Station operations permission required');
 const mod=await query(db.from('modules').select('enabled').eq('department_id',d).eq('module','calls').maybeSingle());if(current!==d)return;if(!mod?.enabled)throw Error('Enable Emergency Call Attendance to use station messaging.');
 page='stationMessage';view();window.scrollTo(0,0);const host=clear('stationMessageBody');el('p','Publish an announcement to every registered display in this department. This is separate from private member messages.',host);
 await rj528gStationAnnouncement(d,host);if(current!==d||page!=='stationMessage')return;
 if(members.some(m=>m.department_id===d&&m.status==='active'&&m.role==='admin'))button('Manage station displays',host,async()=>{if(current!==d)return;page='admin';await dashboard();if(current!==d||page!=='admin')return;rjRevealSection($('stationControls'));await stationAdmin(d,$('stationControls'));$('stationControls').scrollIntoView({block:'start'});});
 button('Back to dashboard',host,async()=>{page='home';await dashboard();window.scrollTo(0,0);});
}
async function stationAdmin(d,root){root.querySelector('.station-admin')?.remove();const f=el('section','',root);f.className='station-admin';el('h3','Station displays',f);el('p','Open the private display link on a dedicated station browser. Anyone holding it can view the station information, current member display names and availability, and published attendance QR until revoked. Do not share publicly. No officer login is needed.',f);const duration=personnelField(f,'Incident QR display duration (minutes)',String(await query(db.rpc('rj_station_qr_duration',{d,m:null}))),'number');duration.min='15';duration.max='240';duration.step='1';button('Save QR duration',f,async()=>{const m=Number(duration.value);if(!Number.isInteger(m)||m<15||m>240)throw Error('Choose 15–240 minutes');await query(db.rpc('rj_station_qr_duration',{d,m}));notice('QR duration saved for future publications');});el('p','Each incident has its own countdown. Default 60 minutes; changes apply when a QR is published or reopened.',f).className='muted';await eventAutoSettings(d,f);await rj528gStationAnnouncement(d,f);if(current!==d||!f.isConnected)return;const n=personnelField(f,'Display name','Main station');button('Register display',f,async()=>{await query(db.rpc('rj_station_create',{d,n:n.value}));await stationAdmin(d,root)});const rows=await query(db.from('rj_station_displays').select('*').eq('department_id',d).eq('revoked',false));for(const r of rows){const l=el('div',r.label,f);const u=location.origin+location.pathname+'#station='+r.secret;const a=el('a','Open display',l);a.href=u;a.target='_blank';a.rel='noopener noreferrer';a.style.color='#f0d39a';button('Copy private link',l,async()=>{await navigator.clipboard.writeText(u);notice('Display link copied')});button('Revoke',l,async()=>{if(!confirm('Revoke this display?'))return;await query(db.rpc('rj_station_revoke',{s:r.id}));await stationAdmin(d,root)})}await rj528cTestControls(d,f,rows.length);button('Close',f,()=>f.closest('dialog.rj-incident-window')?rjCloseIncidentWindow():f.remove())}
async function rj528cTestControls(d,root,count){
 const box=el('section','',root);box.className='rj528c-test-controls';
 el('h3','Station QR test',box);
 el('p','Push a five-minute TEST ONLY code to this department’s registered displays. Real attendance QR codes take priority. Use Scan test QR below or your phone’s regular camera. This is not a calendar event, creates no attendance record, and sends no phone notification.',box);
 const status=el('p','Checking test status…',box);status.setAttribute('role','status');
 const actions=el('div','',box);let running=false;
 const start=button('Push test QR',actions,()=>run('start'));
 const scan=button('Scan test QR',actions,()=>openAttendanceScanner(d));scan.className='rj528d-scan-test';
 const stop=button('Stop test QR',actions,()=>run('stop'));
 const refresh=button('Refresh test status',actions,()=>run('status'));
 function paint(data){
  const active=!!data?.active;
  status.textContent=active?'Test active until '+new Date(data.expires_at).toLocaleTimeString()+'. Displays refresh automatically.':'No active station QR test.';
  start.disabled=!count;stop.disabled=!active;refresh.disabled=false;
 }
 async function run(a){
  if(running||current!==d||!box.isConnected)return;
  if(a==='start'&&!confirm('Push a test-only QR to this department’s station displays for five minutes?'))return;
  running=true;start.disabled=stop.disabled=refresh.disabled=true;
  try{const data=await query(db.rpc('rj528c_station_test',{d,a}));if(box.isConnected&&current===d)paint(data);}
  catch(e){if(box.isConnected){status.textContent='Station QR test unavailable: '+(e.message||String(e));start.disabled=!count;stop.disabled=false;refresh.disabled=false;}}
  finally{running=false;}
 }
 await run('status');
}
// A dedicated, persistent ticker avoids resetting its animation on unrelated
// ten-second station-data refreshes. All stored notice text remains intact.
function rj528hNoticeText(raw){return String(raw??'').replace(/\s+/g,' ').trim();}
function rj528hTicker(host,raw){
 const text=rj528hNoticeText(raw);if(!text)return null;
 const panel=el('section','',host);panel.className='station-notice rj528h-ticker';panel.dataset.paused='false';
 el('h2','ANNOUNCEMENT',panel);
 const viewport=el('div','',panel);viewport.className='rj528h-ticker-viewport';viewport.tabIndex=0;viewport.setAttribute('aria-label','Station announcement');viewport.title=text;
 const track=el('div','',viewport);track.className='rj528h-ticker-track';track.setAttribute('aria-live','polite');
 const first=el('span',text,track);first.className='rj528h-ticker-copy';
 const second=el('span',text,track);second.className='rj528h-ticker-copy';second.setAttribute('aria-hidden','true');
 const pause=el('button','Pause',panel);pause.type='button';pause.className='rj528h-ticker-pause';pause.setAttribute('aria-label','Pause scrolling announcement');pause.setAttribute('aria-pressed','false');
 pause.onclick=()=>{const paused=panel.dataset.paused!=='true';panel.dataset.paused=String(paused);pause.textContent=paused?'Resume':'Pause';pause.setAttribute('aria-label',paused?'Resume scrolling announcement':'Pause scrolling announcement');pause.setAttribute('aria-pressed',String(paused));};
 let measured=0,frame=0,observer=null,disposed=false;
 function measure(){
  if(disposed||!panel.isConnected)return;
  const width=viewport.clientWidth;if(!width)return;
  // Each copy is at least one viewport wide, or the full sentence plus a gap.
  first.style.minWidth=second.style.minWidth=width+'px';
  const distance=Math.ceil(first.getBoundingClientRect().width);
  if(!distance)return;
  if(distance!==measured){measured=distance;track.style.setProperty('--rj528h-shift','-'+distance+'px');track.style.setProperty('--rj528h-time',Math.max(8,distance/50)+'s');}
  panel.dataset.ready='true';
 }
 function schedule(){cancelAnimationFrame(frame);frame=requestAnimationFrame(measure);}
 if(typeof ResizeObserver==='function'){observer=new ResizeObserver(schedule);observer.observe(viewport);}else window.addEventListener('resize',schedule);
 schedule();
 return {text,panel,dispose(){disposed=true;cancelAnimationFrame(frame);observer?.disconnect();window.removeEventListener('resize',schedule);panel.remove();}};
}
// RC559 station board: a separate compact render prevents availability
// changes from rebuilding the attendance QR, apparatus alerts or ticker.
function rj559StationRender(host,data){
 const c=data?.counts;if(!c)throw Error('Invalid station availability snapshot');
 const status=rj554Staffing(c.initial,data.general_target);
 const ordered=['available','home','work','delayed','standby','unavailable','unknown'];
 const groups=Array.isArray(data.groups)?data.groups:[];
 host.replaceChildren();host.hidden=false;
 const panel=el('section','',host);panel.className='rj559-station-availability';panel.dataset.staffing=status.state;
 const top=el('div','',panel);top.className='rj559-station-top';
 const title=el('div','',top);title.className='rj559-station-title';el('h2','Response Availability',title);el('small',status.label,title);
 const metrics=el('div','',top);metrics.className='rj559-station-metrics';
 for(const [k,label] of [['initial','Initial'],['delayed','Delayed'],['standby','Standby'],['unavailable','Unavailable'],['unknown','Unknown']]){
  const item=el('div','',metrics);item.dataset.state=k;el('strong',String(c[k]),item);el('small',label,item);
 }
 const roster=el('div','',panel);roster.className='rj559-station-roster';
 for(const k of ordered){
  const g=groups.find(x=>x.status===k);if(!g||!Array.isArray(g.names)||!g.names.length)continue;
  const row=el('div','',roster);row.className='rj559-station-group';row.dataset.state=k;el('strong',rj552Labels[k]+' ('+g.names.length+')',row);el('span',g.names.join(' · '),row);
 }
 if(!groups.length)el('small','No active members.',roster);
 el('small','Declared availability · not incident acknowledgments',panel).className='rj559-station-note';
}
async function stationMode(){
 const secret=location.hash.slice(9),main=document.querySelector('main');document.body.classList.add('station-mode');$('login').hidden=true;$('app').hidden=true;
 const out=el('div','',main);out.className='station-board';const head=el('div','',out);head.className='station-heading';const img=el('img','',head);img.src='readyjake-brand-rc528p.webp';img.alt='ReadyJake — Ready for Every Call';const brand=el('div','',head);brand.className='rj-station-brand';const deptTitle=el('h1','ReadyJake',brand);const deptBrand=el('div','',brand);deptBrand.className='rj519-station-brand';deptBrand.hidden=true;let brandRevision=null,brandCheck=0,brandTicket=0;const clearBrand=()=>{brandTicket++;rj519Paint(deptBrand,null);brandRevision=null;brandCheck=0;};const time=el('div','',head);time.className='station-clock';const clock=()=>{const now=new Date();time.textContent=now.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',hour12:false})+' · '+now.toLocaleDateString([], {weekday:'long',month:'long',day:'numeric'})};clock();const clockTimer=setInterval(clock,1000);const fs=el('button','Full screen',head);const updateFs=()=>{fs.textContent=document.fullscreenElement?'Exit full screen':'Full screen'};document.addEventListener('fullscreenchange',updateFs);fs.onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{fs.textContent='Use browser full screen'}};
 const exit=el('button','Exit station display',head);exit.type='button';exit.className='station-exit';let stopped=false,pollTimer=null,qrTimer=null;exit.onclick=()=>{if(stopped)return;stopped=true;clearInterval(clockTimer);clearInterval(qrTimer);clearInterval(pollTimer);window.removeEventListener('offline',onStationOffline);clearTicker();document.removeEventListener('fullscreenchange',updateFs);if(document.fullscreenElement){try{document.exitFullscreen().catch(()=>{})}catch{}}try{window.close()}catch{};out.replaceChildren();el('h1','Station display closed',out);el('p','If this tab remains open, your browser has blocked automatic closing. Press Ctrl+W (Windows/Linux) or Command+W (Mac) to close only this tab and return to your other open tabs. If using browser full screen, press F11 or Esc as needed.',out);button('Resume station display',out,()=>location.reload());};
 const content=el('div','',out);const noticeHost=el('div','',out);const availabilityHost=el('div','',out);availabilityHost.hidden=true;const weatherHost=el('section','',out);weatherHost.hidden=true;weatherHost.className='rj574-station';const detailsHost=el('div','',out);const state=el('p','Connecting…',out);state.className='rj560-station-connection';state.dataset.connection='connecting';state.setAttribute('role','status');let ticker=null;const clearTicker=()=>{ticker?.dispose();ticker=null;noticeHost.replaceChildren();};const setTicker=raw=>{const text=rj528hNoticeText(raw);if(ticker?.text===text)return;clearTicker();if(text)ticker=rj528hTicker(noticeHost,text);};const clearStationContent=()=>{content.replaceChildren();detailsHost.replaceChildren();clearTicker();clearAvailability();stationWeather.clear();};const stationDB=createClient(cfg.url,cfg.key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});let busy=false,last='',qrPanel=null;const stationWeather=rj574Station(weatherHost,stationDB,secret,()=>!stopped&&weatherHost.isConnected&&state.dataset.connection==='connected'&&navigator.onLine!==false);
 let availabilityBusy=false,availabilityTicket=0,availabilityAt=0,availabilityKey='';
 function clearAvailability(){availabilityTicket++;availabilityBusy=false;availabilityAt=0;availabilityKey='';availabilityHost.replaceChildren();availabilityHost.hidden=true;}
 function availabilityError(label){availabilityAt=0;availabilityKey='';availabilityHost.replaceChildren();availabilityHost.hidden=false;const box=el('div','Response Availability · '+label,availabilityHost);box.className='rj559-station-error';}
 function tickAvailability(){if(availabilityAt&&Date.now()-availabilityAt>=30000)availabilityError('data out of date');}
 async function refreshAvailability(){
  if(stopped||availabilityBusy||navigator.onLine===false)return;
  availabilityBusy=true;const ticket=++availabilityTicket;
  try{
   const data=await rj520Timed(signal=>query(rj520Signal(stationDB.rpc('rj559_station_availability',{s:secret}),signal)));
   if(stopped||ticket!==availabilityTicket||navigator.onLine===false)return;
   if(!data){clearAvailability();return;}
   const key=JSON.stringify([data.counts,data.general_target,data.groups]);
   if(key!==availabilityKey){rj559StationRender(availabilityHost,data);availabilityKey=key;}
   availabilityAt=Date.now();
  }catch(e){if(!stopped&&ticket===availabilityTicket)availabilityError('unavailable');}
  finally{if(ticket===availabilityTicket)availabilityBusy=false;}
 }

 const removeQR=()=>{qrPanel?.remove();qrPanel=null;last=''};
 const onStationOffline=()=>{if(stopped)return;clearBrand();deptTitle.textContent='ReadyJake';clearStationContent();removeQR();state.dataset.connection='offline';state.textContent='Offline — station information hidden until connection returns';};window.addEventListener('offline',onStationOffline);
 const tickQR=()=>{if(!qrPanel)return;const now=Date.now();for(const card of qrPanel.querySelectorAll('[data-expires]')){const left=Number(card.dataset.expires)-now;if(left<=0){card.remove();continue}const seconds=Math.ceil(left/1000);card.querySelector('.station-qr-countdown').textContent=Math.floor(seconds/60)+'m '+String(seconds%60).padStart(2,'0')+'s left';}const count=qrPanel.querySelectorAll('[data-expires]').length;if(!count){qrPanel.remove();qrPanel=null;last='';}else qrPanel.querySelector('.station-qr-strip-title').textContent=qrPanel.dataset.test==='true'?'TEST ONLY · Station QR':('Attendance · '+count+' active');};qrTimer=setInterval(()=>{tickQR();tickAvailability();},1000);
 async function renderQRs(data){const now=Date.now(),seen=new Set(),items=[...(Array.isArray(data.incident_qrs)?data.incident_qrs:[]),...(Array.isArray(data.event_qrs)?data.event_qrs:[]),...(data.qr?[{...data.qr,category:'event'}]:[])].filter(q=>{const key=q.param+':'+q.token;if(!q.token||!['call_checkin','checkin','training_checkin','calendar_checkin'].includes(q.param)||Date.parse(q.expires_at)<=now||seen.has(key))return false;seen.add(key);return true;});
 if(!items.length){
  const test=data.station_test;
  if(test?.token&&Number.isFinite(Date.parse(test.expires_at))&&Date.parse(test.expires_at)>now){
   items.push({...test,category:'test',title:'Station QR test'});
  }
 }
 if(!items.length)return;const testOnly=items[0].category==='test';qrPanel=el('section','',content);qrPanel.dataset.test=String(testOnly);qrPanel.className='station-qr-strip';const alerts=content.querySelector('.rj505-alerts');if(alerts)alerts.after(qrPanel);else content.prepend(qrPanel);el('h2',testOnly?'TEST ONLY · Station QR':'Attendance · '+items.length+' active',qrPanel).className='station-qr-strip-title';const cards=el('div','',qrPanel);cards.className='station-qr-cards';const panel=qrPanel;
 try{const lib=await import('https://esm.sh/qrcode@1.5.4');if(stopped||!panel.isConnected)return;await Promise.all(items.map(async q=>{if(Date.parse(q.expires_at)<=Date.now())return;const card=el('div','',cards);card.className='station-qr-card';card.dataset.service=['fire','ems','both','event','test'].includes(q.category)?q.category:'unclassified';card.dataset.expires=String(Date.parse(q.expires_at));const image=el('img','',card);image.alt=testOnly?'Scan station QR test':'Scan attendance for '+(q.title||'event');const details=el('div','',card);details.className='station-qr-details';el('strong',q.title||'Attendance',details);el('p',testOnly?'Scan to verify display delivery. No attendance recorded.':'Scan to record attendance',details).className='station-qr-instruction';if(q.incident_number)el('p',q.incident_number,details);if(q.starts_at)el('p','Event '+new Date(q.starts_at).toLocaleString(),details);if(q.started_at)el('p','Dispatch '+new Date(q.started_at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',hour12:false}),details);el('p','',details).className='station-qr-countdown';const url=testOnly?new URL('station-test.html',location.href):new URL(location.origin+location.pathname);if(testOnly){url.hash='test='+encodeURIComponent(q.token);url.search='';}else url.searchParams.set(q.param,q.token);try{image.src=await (lib.default||lib).toDataURL(url.href,{width:testOnly?540:360,margin:4,errorCorrectionLevel:'M'});}catch{image.remove();el('p','QR unavailable — retrying on next refresh',details);last='';}}));tickQR();}catch{if(panel.isConnected){el('p','Attendance QR rendering unavailable — retrying on next refresh.',panel);last='';}}
 }
 async function poll(){if(stopped||busy)return;if(navigator.onLine===false){onStationOffline();return;}busy=true;try{let data;try{data=await rj520Timed(signal=>query(rj520Signal(stationDB.rpc('rj528c_station_board',{s:secret}),signal)));}catch(e){if(e.code!=='PGRST202')throw e;data=await rj520Timed(signal=>query(rj520Signal(stationDB.rpc('rj_station_board_readiness',{s:secret}),signal)));}if(stopped)return;if(navigator.onLine===false){onStationOffline();return;}if(!data){clearBrand();deptTitle.textContent='ReadyJake';clearStationContent();removeQR();state.dataset.connection='offline';state.textContent='Display unavailable or revoked';return}state.dataset.connection='connected';state.textContent='● Connected · '+data.label+' · Updated '+new Date().toLocaleTimeString();if(Date.now()-brandCheck>=60000){brandCheck=Date.now();const ticket=++brandTicket;void (async()=>{try{const b=await rj520Timed(signal=>query(rj520Signal(stationDB.rpc('rj519_station_branding',{s:secret,known:brandRevision}),signal)));if(stopped||ticket!==brandTicket)return;if(!b){rj519Paint(deptBrand,null);brandRevision=null;}else if(b.revision!==brandRevision){rj519Paint(deptBrand,b);brandRevision=b.revision;}}catch{if(!stopped&&ticket===brandTicket){rj519Paint(deptBrand,null);brandRevision=null;}}})();}void refreshAvailability();stationWeather.tick();const key=JSON.stringify(data);if(key===last)return;last=key;content.replaceChildren();detailsHost.replaceChildren();qrPanel=null;deptTitle.textContent=data.department;
 rj505RenderAlerts(content,data.readiness_alerts);
 setTicker(data.notice);const grid=el('div','',detailsHost);grid.className='station-grid';const ev=el('section','',grid);el('h2','Upcoming events',ev);const eventItems=el('div','',ev);eventItems.className='station-items';for(const e of data.events||[]){const r=el('div','',eventItems);r.className='station-row';el('strong',e.title,r);el('p',e.kind+' · '+new Date(e.starts_at).toLocaleString(),r)}if(!data.events?.length)el('p','No upcoming events',ev);if(data.apparatus!==null){const a=el('section','',grid);el('h2','Apparatus readiness',a);const apparatusItems=el('div','',a);apparatusItems.className='station-items';for(const x of data.apparatus){const r=el('div','',apparatusItems);r.className='station-row';el('strong',x.unit+' · '+x.name,r);const st=el('p',x.status,r);st.style.color=x.status==='In service'?'#78dda1':x.status==='Out of service'?'#ff8585':'#ffd080'}if(!data.apparatus.length)el('p','No apparatus configured',a);if(data.deficiencies!==null)el('p',data.deficiencies+' open apparatus maintenance orders',a)}
 await renderQRs(data);
 }catch(e){clearBrand();deptTitle.textContent='ReadyJake';clearStationContent();removeQR();state.dataset.connection='offline';state.textContent='Connection lost or station feed unavailable — information hidden until refreshed'}finally{busy=false}}await poll();if(!stopped)pollTimer=setInterval(poll,10000)
}
async function publishStationEvent(d,k,e){await query(db.rpc('rj_station_event',{d,k,e}));notice('Attendance QR published to station displays')}


for(const b of document.querySelectorAll('.install-help'))b.addEventListener('click',()=>rj528kOpenInfoDialog('installGuide'));

$('goCalendar').onclick=wrap(async()=>{if($('goCalendar').hidden||!current)return;page='training';view();window.scrollTo(0,0);await loadTraining()});
function rj528kOpenInfoDialog(id){const dlg=$(id);dlg.querySelector('.rj528k-modal-support')?.remove();rj528kModalSupport(dlg,'account');dlg.showModal();}
$('openLegal').onclick=()=>rj528kOpenInfoDialog('legalDialog');

// Guided onboarding uses current database records; no writes or forced reset.
function setupJump(id){const n=$(id);if(n){rjRevealSection(n);}if(n)n.scrollIntoView({behavior:'smooth',block:'center'});}
function setupLine(parent,title,status,action,fn){const row=el('div','',parent);row.className='setup-row';const left=el('div','',row);el('strong',title,left);const st=el('small',status,left);st.className='setup-status'+(status==='Complete'?' setup-ok':'');if(action)button(action,row,fn);}
function renderMemberSetup(){
 const root=$('memberSetup');if(!root||!user)return;root.replaceChildren();
 const active=members.some(m=>rj520Active(m,depts)),hint=rj523InvitationId();
 const invited=depts.find(d=>d.id===hint&&d.verified&&!d.archived_at&&(!members.some(m=>m.department_id===d.id)||members.some(m=>m.department_id===d.id&&['revoked','pending'].includes(m.status))));
 const pending=invited?members.some(m=>m.department_id===invited.id&&m.status==='pending'):members.some(m=>m.status==='pending');
 root.hidden=!!(profile?.display_name&&active&&!invited);if(root.hidden)return;
 el('h2',invited?'Join '+invited.name:'Welcome to ReadyJake',root);
 const step=!profile?.display_name?1:!rj551ContactComplete?2:pending?4:3;el('p',`Step ${step} of 4`,root);const track=el('div','',root);track.className='setup-track';const fill=el('div','',track);fill.className='setup-fill';fill.style.width=`${step/4*100}%`;
 if(step===1){const name=personnelField(root,'Your name',user.user_metadata?.display_name||'');name.maxLength=100;button('Save and continue',root,async()=>{const value=name.value.trim();if(value.length<2)throw Error('Enter your name');await query(db.from('profiles').upsert({id:user.id,display_name:value}));await refresh();});}
 else if(step===2){
  el('p','Complete your required contact and emergency contact information before requesting membership.',root);button('Complete my profile',root,rj551OpenContact);
 }else if(step===3){
  el('p',invited?'Your invitation selects this department. Confirm your intended department below. An administrator must approve your request.':'Choose your department. Your administrator will review your request.',root);
  const search=personnelField(root,'Find department'),select=el('select','',el('label','Department',root));
  function options(initial=false){const previous=select.value;select.replaceChildren();el('option','Choose department',select).value='';for(const d of depts.filter(d=>{const m=members.find(x=>x.department_id===d.id);return d.verified&&!d.archived_at&&(!m||m.status==='revoked')&&(d.name+' '+d.state).toLowerCase().includes(search.value.toLowerCase())}))el('option',d.name+' — '+d.state,select).value=d.id;const preferred=initial&&invited?invited.id:previous;if([...select.options].some(o=>o.value===preferred))select.value=preferred;}
  search.oninput=()=>options(false);options(true);
  button('Request membership',root,async()=>{if(!select.value||!depts.some(d=>d.id===select.value&&d.verified&&!d.archived_at))throw Error('Choose a verified department');if(!rj551ContactComplete){rj551OpenContact();throw Error('Complete your required contact profile first.');}await query(db.rpc('request_membership',{d:select.value}));await refresh();});
  button('Department not listed? Register a department',root,()=>setupJump('applyName'));
 }else{el('h3','Request submitted',root);for(const m of members.filter(x=>x.status==='pending'))el('p',(depts.find(d=>d.id===m.department_id)?.name||'Department')+' · Awaiting approval',root);el('p','Your department administrator must approve your request before you can access its dashboard.',root);button('Check approval status',root,async()=>{await refresh();if(current){page='home';await dashboard();}});}
 button('Install on your phone (optional)',root,()=>rj528kOpenInfoDialog('installGuide'));
}
async function setupCount(table,d,filter){try{let q=db.from(table).select('id',{count:'exact',head:true}).eq('department_id',d);if(filter)q=filter(q);let {count,error}=await q;if(error)throw error;return count;}catch{return null;}}
async function renderDepartmentSetup(id,d,mods,ranks,types,roster){const enabled=k=>mods.some(x=>x.module===k&&x.enabled);const [apparatus,requirements,displays]=await Promise.all([enabled('apparatus')?setupCount('rj_apparatus',id,q=>q.neq('status','Retired')):null,enabled('training_records')?setupCount('rj_training_requirements',id,q=>q.eq('active',true)):null,enabled('calls')?setupCount('rj_station_displays',id,q=>q.eq('revoked',false)):null]);if(current!==id||!members.some(m=>m.department_id===id&&m.status==='active'&&m.role==='admin'))return;const root=clear('setupBody'),panel=$('setupAssistant');panel.hidden=false;const launch=el('div','',root);launch.className='rj518-actions';button('Beta II pilot checklist ›',launch,()=>rj523Open(id));button('Bulk data imports ›',launch,()=>rj518Open(id));button('Department data exports ›',launch,()=>rj521Open(id));rj519AdminPanel(root,id);if(enabled('calls'))rj528uAdminPanel(root,id);const contact=el('details','',root);el('summary','Department contact information',contact);const body=el('div','',contact);contact.addEventListener('toggle',()=>{if(contact.open&&current===id&&page==='admin')void rj518Contact(id,body);});el('p','Verified department: '+d.name+' · '+d.state+' · District: '+(d.district_key||'Not configured')+'. District affiliation is managed by ReadyJake administration.',root);const adminJump=async target=>{page='admin';view();setupJump(target)};const moduleJump=async key=>{page='home';view();const tile=[...$('tiles').querySelectorAll('button')].find(b=>b.textContent===labels[key]);if(tile)tile.click();};const countStatus=(on,n)=>!on?'Optional · module disabled':n===null?'Unable to check':n>0?'Complete':'Not configured';const rows=[['Department registration',d.verified?'Complete':'Awaiting verification'],['Department code',d.code?'Complete':'Recommended','Edit',()=>adminJump('deptCode')],['Choose modules',mods.some(x=>x.enabled)?'Complete':'Choose enabled modules','Configure',()=>adminJump('moduleList')],['Rank structure',ranks.some(r=>!r.archived)?'Complete':'Add department ranks','Configure',()=>adminJump('ranks')],['EMS certification types',types.some(r=>!r.archived)?'Complete':'Optional · configure as needed','Configure',()=>adminJump('types')],['Membership and delegated permissions',roster.filter(x=>x.status==='active').length>1?'Complete':'Invite members and review access','Review',()=>adminJump('roster')],['Apparatus records',countStatus(enabled('apparatus'),apparatus),enabled('apparatus')?'Open':null,()=>moduleJump('apparatus')],['Training requirements',countStatus(enabled('training_records'),requirements),enabled('training_records')?'Open':null,()=>moduleJump('training_records')],['Station displays',countStatus(enabled('calls'),displays),enabled('calls')?'Manage':null,()=>{page='admin';view();setupJump('stationControls');$('stationControls').querySelector('button')?.click()}]];let done=rows.filter(r=>r[1]==='Complete').length;let applicable=rows.filter(r=>!r[1].startsWith('Optional')).length;el('p',`${done} of ${applicable} applicable setup checks complete. Optional steps do not prevent use.`,root);const track=el('div','',root);track.className='setup-track';const fill=el('div','',track);fill.className='setup-fill';fill.style.width=`${applicable?done/applicable*100:0}%`;for(const r of rows)setupLine(root,...r);el('p','Invite firefighters using the secure ReadyJake registration link below. They request membership in your department, then an administrator approves their request. This link does not grant membership.',root);rj523CopyInvite(root,d);}

async function loadTreasurer(d,host){
 const manager=can(d,'treasurer');const rows=await query(db.from('rj_treasurer_reports').select('*').eq('department_id',d).order('period_end',{ascending:false}));if(current!==d||page!=='treasurer')return;
 const money=x=>Number(x).toLocaleString('en-US',{style:'currency',currency:'USD'});
 function editor(x){host.querySelector('.finance-editor')?.remove();const f=el('section','',host);f.className='finance-editor';host.prepend(f);el('h3',x?'Edit draft':'New treasurer report',f);const a=personnelField(f,'Period start',x?.period_start||'','date'),b=personnelField(f,'Period end',x?.period_end||'','date');const fields=[['opening','Opening balance'],['income','Receipts / income'],['expenses','Disbursements / expenses']].map(([k,l])=>{const i=personnelField(f,l,String(x?.[k]??'0'),'number');i.step='0.01';if(k!=='opening')i.min='0';return [k,i]});const notes=maintenanceNotes(f,'Notes / financial summary');notes.value=x?.notes||'';const balance=el('p','',f);const update=()=>balance.textContent='Calculated closing balance: '+money(Number(fields[0][1].value)+Number(fields[1][1].value)-Number(fields[2][1].value));for(const [,i] of fields)i.oninput=update;update();const save=async publish=>{if(!a.value||!b.value||b.value<a.value||fields.some(([k,i])=>!i.value.trim()||!Number.isFinite(Number(i.value))||(k!=='opening'&&Number(i.value)<0)))throw Error('Enter valid dates and amounts');if(publish&&!confirm('Publish this report to all active department members? Published reports are read-only.'))return;await query(db.rpc('rj_save_treasurer',{d,r:x?.id||null,a:a.value,b:b.value,o:Number(fields[0][1].value),i:Number(fields[1][1].value),e:Number(fields[2][1].value),n:notes.value,publish}));await loadOfficeModule('treasurer')};button('Save draft',f,()=>save(false));button('Publish report',f,()=>save(true));button('Close',f,()=>f.closest('dialog.rj-incident-window')?rjCloseIncidentWindow():f.remove());}
 const bar=el('div','',host);bar.className='library-tabs';if(manager)button('+ Create Report',bar,()=>{reports.hidden=true;editor(null);});const browse=button('Browse Reports',bar,()=>{host.querySelector('.finance-editor')?.remove();reports.hidden=!reports.hidden;browse.setAttribute('aria-expanded',String(!reports.hidden));});browse.setAttribute('aria-expanded','false');el('p','Periodic financial summaries, not a bank reconciliation or accounting ledger. Published reports are visible to active department members.',host);
 const reports=el('div','',host);reports.hidden=true;reports.className='library-list';const search=el('input','',reports);search.type='search';search.placeholder='Search reporting period or status…';const cards=[];for(const x of rows){const f=el('section','',reports);f.className='library-file';cards.push([f,x.period_start+' '+x.period_end+' '+(x.published?'Published':'Draft')]);el('h3',x.period_start+' to '+x.period_end+(x.published?' · Published':' · Draft'),f);for(const [label,value] of [['Opening balance',x.opening],['Receipts',x.income],['Disbursements',x.expenses],['Closing balance',x.closing]])el('p',label+': '+money(value),f);if(x.notes)el('p',x.notes,f).className='event-description';if(manager&&!x.published)button('Edit draft',f,()=>editor(x));}
 if(!rows.length)el('p','No treasurer reports yet.',reports);search.oninput=()=>{for(const [card,label] of cards)card.hidden=!label.toLowerCase().includes(search.value.trim().toLowerCase());};
}
async function loadMinutes(d,host){await loadFileLibrary(d,host,true);}
async function loadFileLibrary(d,host,minutes){
 const key=minutes?'minutes':'documents',u=user?.id,manager=minutes?can(d,'secretary'):members.some(m=>m.department_id===d&&m.status==='active'&&m.role==='admin'),bucket=db.storage.from(minutes?'rj-minutes':'rj-documents');
 const valid=()=>current===d&&page===key&&user?.id===u&&host.isConnected;
 const bar=el('div','',host);bar.className='library-tabs';const uploadPanel=el('section','',host),browsePanel=el('section','',host);uploadPanel.className='library-panel';browsePanel.className='library-panel';uploadPanel.hidden=true;browsePanel.hidden=true;
 let uploadTab=null,browseTab=null,loaded=false,loading=false,files=[];
 const show=mode=>{uploadPanel.hidden=mode!=='upload';browsePanel.hidden=mode!=='browse';for(const [tab,on] of [[uploadTab,mode==='upload'],[browseTab,mode==='browse']])if(tab)tab.setAttribute('aria-expanded',String(on));};
 if(manager)uploadTab=button(minutes?'+ Upload Meeting Minutes':'+ Upload Document / SOG',bar,()=>show(uploadPanel.hidden?'upload':null));
 browseTab=button(minutes?'Browse Meeting Minutes':'Browse Documents',bar,async()=>{if(!browsePanel.hidden){show(null);return;}show('browse');if(!loaded)await fetchFiles();});
 el('p',minutes?'Approved meeting minutes are visible to active department members.':'Department documents are visible to active department members.',host);
 const search=el('input','',browsePanel);search.type='search';search.placeholder=minutes?'Search meeting date or filename…':'Search documents…';search.setAttribute('aria-label',search.placeholder);const status=el('p','',browsePanel);status.setAttribute('role','status');const list=el('div','',browsePanel);list.className='library-list';
 const filename=x=>x.name.replace(minutes?/^\d{4}-\d{2}-\d{2}_[0-9a-f-]{36}_/i:/^[0-9a-f-]{36}_/i,'');
 function render(){list.replaceChildren();const q=search.value.trim().toLowerCase();const visible=files.filter(x=>(filename(x)+' '+(minutes?x.name.slice(0,10):'')).toLowerCase().includes(q));for(const x of visible){const name=filename(x),card=el('article','',list);card.className='library-file';el('h3',name,card);const date=minutes?x.name.slice(0,10):x.created_at?new Date(x.created_at).toLocaleDateString():'';el('small',(minutes?'Meeting date: ':'Uploaded: ')+(date||'Unknown')+' · '+(name.split('.').pop()||'File').toUpperCase(),card);const actions=el('div','',card);actions.className='library-actions';
 button('View',actions,async()=>{if(!valid())return;const w=window.open('about:blank','_blank');if(w)w.opener=null;try{const data=await query(bucket.createSignedUrl(d+'/'+x.name,60));if(!valid()){w?.close();return;}if(w)w.location.href=data.signedUrl;else{const a=el('a','Open document (link expires in 60 seconds)',card);a.href=data.signedUrl;a.target='_blank';a.rel='noopener noreferrer';}}catch(e){w?.close();throw e;}}).className='library-view';
 button('Download',actions,async()=>{if(!valid())return;const blob=await query(bucket.download(d+'/'+x.name));if(!valid())return;const url=URL.createObjectURL(blob),a=el('a','',document.body);a.href=url;a.download=name;a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}).className='library-download';
 if(manager&&!minutes){const admin=el('details','',card);el('summary','Manage document',admin);button('Delete document',admin,async()=>{if(!valid()||!confirm('Permanently delete '+name+'?'))return;await query(bucket.remove([d+'/'+x.name]));if(valid())await fetchFiles();});}}
 if(!visible.length)el('p',q?'No matching files.':minutes?'No meeting minutes uploaded.':'No department documents uploaded.',list);status.textContent=visible.length+' of '+files.length+' files';}
 search.oninput=render;
 async function fetchFiles(){if(loading||!valid())return;loading=true;status.textContent='Loading files…';try{let all=[],offset=0;while(true){const batch=await query(bucket.list(d,{limit:100,offset,sortBy:{column:'name',order:'asc'}}));if(!valid())return;all.push(...batch.filter(x=>x.id));if(batch.length<100)break;offset+=100;}files=all.sort((a,b)=>minutes?b.name.localeCompare(a.name):filename(a).localeCompare(filename(b)));loaded=true;render();}catch(e){loaded=false;status.textContent='Unable to load files: '+(e.message||String(e));}finally{loading=false;}}
 button('Refresh list',browsePanel,fetchFiles).className='secondary';
 if(manager){const date=minutes?personnelField(uploadPanel,'Meeting date','','date'):null;el('p',minutes?'PDF only · Up to 10 MB':'PDF, JPEG or PNG · Up to 10 MB',uploadPanel);const input=el('input','',uploadPanel);input.type='file';input.accept=minutes?'.pdf,application/pdf':'.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png';const msg=el('p','',uploadPanel);msg.setAttribute('role','status');const upload=button('Upload selected file',uploadPanel,async()=>{if(!valid())return;const file=input.files[0];if(!file||file.size>10485760||!(minutes?['application/pdf']:['application/pdf','image/jpeg','image/png']).includes(file.type)||(minutes&&!date.value)){msg.textContent=minutes?'Select a meeting date and PDF up to 10 MB.':'Select a PDF, JPEG or PNG up to 10 MB.';return;}upload.disabled=true;try{msg.textContent='Uploading…';const name=file.name.replace(/[^A-Za-z0-9_.-]/g,'_').slice(minutes?-100:-120)||'document';await query(bucket.upload(d+'/'+(minutes?date.value+'_':'')+crypto.randomUUID()+'_'+name,file,{contentType:file.type,upsert:false}));if(!valid())return;input.value='';loaded=false;show('browse');await fetchFiles();notice('Document uploaded successfully.');}catch(e){msg.textContent=e.message||String(e);}finally{upload.disabled=false;}});upload.className='library-download';}
}

// RC564 — compact member profiles, with existing authorization retained.
function rj564Menu(parent,sections){
 const shell=el('div','',parent);shell.className='rj564-profile-menu';
 const nav=el('div','',shell);nav.className='rj-section-menu';nav.setAttribute('aria-label','Member profile sections');
 const toolbar=el('div','',shell);toolbar.hidden=true;
 const back=button('‹ Back to profile sections',toolbar,()=>show(null));back.className='rj-section-back';
 const heading=el('h3','',toolbar);heading.className='rj-section-heading';
 const panels=new Map();let active=null;
 function show(key){
  active=key;nav.hidden=key!==null;toolbar.hidden=key===null;
  for(const [k,entry] of panels)entry.panel.hidden=k!==key;
  if(key===null){nav.querySelector('button')?.focus({preventScroll:true});shell.scrollIntoView({block:'start'});return;}
  heading.textContent=key;back.focus({preventScroll:true});shell.scrollIntoView({block:'start'});
 }
 for(const [label,load,action] of sections){
  button(label+' ›',nav,async()=>{
   if(action){await load();return;}
   let entry=panels.get(label);
   if(!entry){const panel=el('div','',shell);panel.className='rj564-profile-panel';panel.hidden=true;entry={panel,loaded:false,loading:false};panels.set(label,entry);}
   show(label);if(entry.loaded||entry.loading)return;
   entry.loading=true;entry.panel.replaceChildren();const status=el('p','Loading…',entry.panel);status.setAttribute('role','status');
   try{await load(entry.panel);status.remove();if(!entry.panel.childElementCount)el('p','No records or enabled features in this section.',entry.panel);entry.loaded=true;}
   catch(e){entry.panel.replaceChildren();el('p','Unable to load this section: '+(e.message||e),entry.panel);el('small','Return to the profile sections and reopen to retry.',entry.panel);}
   finally{entry.loading=false;}
  });
 }
 return shell;
}
function rj564MemberSections(d,r,personnel=true,admin=members.some(m=>m.department_id===d&&m.status==='active'&&m.role==='admin')){
 const own=r.user_id===user.id,name=r.display_name||r.profiles?.display_name||'',sections=[];
 if(personnel&&admin)sections.push(['Contact & member details',async host=>{if(r.managed)rj511EditControl(host,d,r,()=>loadPersonnel());else{rj539RegisteredContact(host,d,r);if(r.status==='active')rj551OfficerContact(host,d,r.user_id);}}]);
 if(personnel&&(own||['attendance','training','qualifications','equipment'].some(k=>can(d,k))))sections.push(['Member quick look',host=>rjQuickLook(d,r.user_id,host,name)]);
 if(own||can(d,'training'))sections.push(['Member development',()=>rj576Open(d,r.user_id),true]);
 if(own||['training','attendance','events'].some(k=>can(d,k)))sections.push(['Training & activities',host=>rj531Panel(d,r.user_id,host,name)]);
 if(own||can(d,'qualifications'))sections.push(['Apparatus qualifications',host=>rj528yPanel(d,r.user_id,host)]);
 if(own||can(d,'qualifications')||can(d,'training'))sections.push(['Driving & equipment training',host=>rj528zPanel(d,r.user_id,host)]);
 if(can(d,'qualifications')){sections.push(['Certifications',host=>memberDetails(d,r,host,'certifications')]);if(personnel&&r.user_id&&(r.status==null||r.status==='active'))sections.push(['Response capability roles',host=>rj553RolePanel(host,d,r.user_id)]);}
 if(admin)sections.push(['Duty assignments',host=>memberDetails(d,r,host,'assignments')]);
 if(can(d,'equipment'))sections.push(['Issued equipment & PPE',host=>memberDetails(d,r,host,'equipment')]);
 return sections;
}
function rj564MemberMenu(d,r,body,personnel=true,admin){const sections=rj564MemberSections(d,r,personnel,admin);if(sections.length){const shell=rj564Menu(body,sections);if(rj571Matches(rj571MemberTarget,d)&&rj571MemberTarget.id===r.user_id){rj571MemberTarget=null;Array.from(shell.querySelectorAll('button')).find(b=>b.textContent==='Certifications ›')?.click();}}}
async function loadMemberProfile(){
 const host=clear('memberProfileBody'); if(!profile){el('p','Complete your account name in My ReadyJake first.',host);return;}
 const identity=el('div','',host);identity.className='rj564-identity';
 el('h2',profile.display_name,identity);el('p',user.email||'',identity);
 const active=members.filter(x=>x.status==='active'),d=current,actor=user.id;
 // Render the section buttons immediately; load identity details into the dedicated header.
 const inDept=d&&active.some(m=>m.department_id===d);
 const sections=[['Contact & emergency information',rj551OpenContact,true]];
 if(inDept){sections.push(['Member quick look',p=>rjQuickLook(d,actor,p,profile.display_name)]);sections.push(['Certification & equipment reminders',p=>{rj527DuePanel(d,p);const detail=p.querySelector('details');if(detail)detail.open=true;}]);}
 sections.push(['Profile & PPE sizes',async p=>{
  const saved=await query(db.from('rj_ppe_sizes').select('*').eq('user_id',actor).maybeSingle());
  if(!p.isConnected)return;
  const form=el('section','',p);const name=personnelField(form,'Name only (no rank or radio identifier)',profile.display_name);name.maxLength=100;
  const inputs={};for(const [k,l] of Object.entries(ppeFields)){inputs[k]=personnelField(form,l,saved?.[k]);inputs[k].maxLength=100;inputs[k].placeholder='Not entered';}
  button('Save profile & sizes',form,async()=>{if(name.value.trim().length<2)throw Error('Enter your name');if(user.id!==actor||!p.isConnected)throw Error('Profile changed');await query(db.from('profiles').upsert({id:actor,display_name:name.value.trim()}));await query(db.from('rj_ppe_sizes').upsert({user_id:actor,...Object.fromEntries(Object.entries(inputs).map(([k,i])=>[k,i.value.trim()])),updated_at:new Date().toISOString()}));profile=await query(db.from('profiles').select('*').eq('id',actor).single());await loadMemberProfile();notice('Profile saved');});
 }]);
 if(inDept)sections.push(['Training & activities',p=>rj531Panel(d,actor,p,profile.display_name)]);
 if(inDept)sections.push(['Member development',()=>rj576Open(d,actor),true]);
 sections.push(['Certifications',p=>personalQualifications(p)],
 ['Apparatus qualifications',async p=>{for(const m of active){const dept=depts.find(x=>x.id===m.department_id);if(dept)await rj528yPanel(m.department_id,actor,p,dept.name);}}],
 ['Driving & equipment training',async p=>{for(const m of active){const dept=depts.find(x=>x.id===m.department_id);if(dept)await rj528zPanel(m.department_id,actor,p,dept.name);}}],
 ['Department assignments',async p=>{const rows=await query(db.from('rj_member_assignments').select('*').eq('user_id',actor));for(const a of rows)el('p',(depts.find(x=>x.id===a.department_id)?.name||'Former department')+' · '+a.assignment,p);if(!rows.length)el('p','No assignments recorded.',p);}],
 ['Issued equipment',async p=>{const rows=await query(db.from('rj_issued_equipment').select('*').eq('user_id',actor).order('item'));for(const a of rows)renderIssued(a,el('section','',p));if(!rows.length)el('p','No issued equipment recorded.',p);}]);
 rj564Menu(host,sections);
 for(const m of active){const dept=depts.find(x=>x.id===m.department_id);if(!dept)continue;try{const rank=m.rank_id?await query(db.from('ranks').select('name').eq('id',m.rank_id).maybeSingle()):null;const extra=await query(db.rpc('rj_extra_ranks',{d:m.department_id}));if(!identity.isConnected||user.id!==actor)return;el('p',formatIdentity(profile.display_name,rank?.name,rj541RadioLabel(m))+' · '+dept.name,identity);for(const x of extra.filter(x=>x.user_id===actor&&x.rank_id!==m.rank_id))el('p','Additional position: '+x.rank_name,identity);}catch(e){if(identity.isConnected)el('p',[dept.name,rj541RadioLabel(m)].filter(Boolean).join(' · '),identity);}}
}

async function renderFounderDirectory(parent){
 const data=await query(db.rpc('rj_founder_members'));
 el('h3','Platform overview',parent);
 el('p',`${data.length} registered accounts · ${data.filter(x=>x.beta).length} beta testers`,parent);
 const panel=el('details','',parent); el('summary','Member & beta tester management',panel);
 el('p','Only explicitly marked test accounts without operational records can be deleted. Founder accounts are protected.',panel);
 const search=el('input','',panel);search.type='search';search.placeholder='Search name, email or department';search.setAttribute('aria-label','Search members');
 const filter=el('select','',panel);for(const [v,t] of [['all','All accounts'],['beta','Beta testers only']])el('option',t,filter).value=v;
 const list=el('div','',panel);
 function draw(){list.replaceChildren();const q=search.value.toLowerCase().trim();const rows=data.filter(m=>(filter.value!=='beta'||m.beta)&&[m.display_name,m.email,...(m.departments||[]).map(d=>d.name)].join(' ').toLowerCase().includes(q));
 if(!rows.length)el('p','No matching accounts.',list);
 for(const m of rows){const row=el('div','',list);row.className='line';el('strong',m.display_name+(m.protected?' · Founder':m.beta?' · Beta tester':''),row);el('p',m.email||'No email',row);el('p','Registered: '+new Date(m.registered_at).toLocaleDateString(),row);for(const d of m.departments||[])el('p',d.name+' · '+d.status+' · '+d.role,row);
 if(!m.protected){button(m.beta?'Remove beta designation':'Mark as beta tester',row,async()=>{await query(db.rpc('rj_founder_mark_beta',{u:m.id,b:!m.beta}));await loadApplications();notice('Beta designation updated.');});
 if(m.beta&&m.email)button('Permanently delete empty test account',row,async()=>{let confirmation=prompt('This permanently deletes the sign-in and empty profile. Operational records block deletion. Type the exact email: '+m.email);if(confirmation!==m.email)return;await query(db.rpc('rj_founder_delete_beta',{u:m.id,confirmation}));await loadApplications();notice('Test account deleted.');}).classList.add('secondary');}}
 }search.oninput=draw;filter.onchange=draw;draw();
 const activity=el('details','',parent);el('summary','Founder account activity',activity);for(const a of await query(db.rpc('rj_founder_activity')))el('p',new Date(a.created_at).toLocaleString()+' · '+a.action+' · '+a.target,activity);
}

function reportTable(parent,title,rows,year){const section=el('section','',parent);el('h3',title,section);if(!rows.length){el('p','No records available.',section);return;}const keys=Object.keys(rows[0]);const scroll=el('div','',section);scroll.style.overflowX='auto';const table=el('table','',scroll);table.className='report-table';const header=el('tr','',el('thead','',table));for(const k of keys)el('th',k.replaceAll('_',' '),header);const body=el('tbody','',table);for(const row of rows){const tr=el('tr','',body);for(const k of keys)el('td',row[k]??'—',tr);}button('Download CSV',section,()=>downloadReport(title,year,keys,rows));}
function downloadReport(title,year,keys,rows){const cell=v=>{let t=String(v??'');if(typeof v==='string'&&/^[\s]*[=+@-]|^[\t\r\n]/.test(t))t="'"+t;return '"'+t.replaceAll('"','""')+'"'};const csv=[keys.map(cell).join(','),...rows.map(r=>keys.map(k=>cell(r[k])).join(','))].join('\r\n');const url=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));const a=el('a','',document.body);a.href=url;a.download='ReadyJake-'+title.replace(/[^a-z0-9]+/gi,'-')+'-'+year+'.csv';a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}

$('forgotPassword').onclick=wrap(async()=>{const email=$('email').value.trim();if(!email||!$('email').checkValidity())throw Error('Enter your account email first.');await query(db.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname}));notice('If the account is eligible, a password reset email will arrive. Check spam.');});
$('recoveryDialog').addEventListener('cancel',e=>e.preventDefault());$('recoveryForm').onsubmit=e=>{e.preventDefault();void wrap(async()=>{const p=$('newPassword').value;if(p.length<8||p!==$('confirmNewPassword').value)throw Error('Enter matching passwords of at least eight characters.');await query(db.auth.updateUser({password:p}));$('newPassword').value=$('confirmNewPassword').value='';recoveryPending=false;$('recoveryDialog').close();await disablePushBeforeSignOut();await query(db.auth.signOut());rj520Reload();})(e)};
$('cancelRecovery').onclick=wrap(async()=>{await disablePushBeforeSignOut();await query(db.auth.signOut());rj520Reload();});

async function extraRankEditor(d,m,ranks,host){host.querySelector('.extra-rank-editor')?.remove();const f=el('section','',host);f.className='extra-rank-editor';el('h3','Additional ranks and positions',f);el('p','Create additional titles in the department rank list. Titles do not grant permissions.',f);const rows=(await query(db.rpc('rj_extra_ranks',{d}))).filter(x=>x.user_id===m.user_id);for(const x of rows){const r=el('div',x.rank_name,f);button('Remove',r,async()=>{await query(db.rpc('rj_set_extra_rank',{d,u:m.user_id,r:x.rank_id,enabled:false}));await extraRankEditor(d,m,ranks,host)});}const select=el('select','',f);for(const x of ranks.filter(x=>!x.archived&&x.id!==m.rank_id&&!rows.some(r=>r.rank_id===x.id)))el('option',x.name,select).value=x.id;button('Add position',f,async()=>{if(!select.value)throw Error('Create or select a rank first');await query(db.rpc('rj_set_extra_rank',{d,u:m.user_id,r:select.value,enabled:true}));await extraRankEditor(d,m,ranks,host)});}

// RC3.3 — private internal and external officer conversations.
async function openNetwork(){page='network';view();window.scrollTo(0,0);await loadNetwork();}
async function loadNetwork(){
 const host=clear('networkBody'),u=user.id;const target=rj524Target?.actor===u&&rj524Target.d===current?rj524Target:null;rj524Target=null;let targetId=target?.id||null;const allowed=members.filter(m=>can(m.department_id,'network'));const valid=()=>page==='network'&&user?.id===u&&host.isConnected;
 el('p','Private officer communications. Not for emergency dispatch or patient information.',host);
 button('Back to Message Center',host,async()=>{page='communications';view();await loadOfficeModule('communications')});
 const inbox=await query(db.rpc('rj_network_inbox'));if(!valid())return;
 renderChatInbox(host,inbox.map(x=>({time:x.last_at,title:x.subject,sub:x.participants||'Officer Network',preview:'Officer conversation',blue:Number(x.blue),green:Number(x.green),open:()=>openNetworkThread(x,loadNetwork)})),'No conversations yet.');
 if(!allowed.length){el('p','Ask your department administrator to grant Officer Network permission.',host);return;}
 const f=el('details','',host);el('summary','+ New officer message',f);const affiliation=el('select','',f);for(const m of allowed){const dep=depts.find(d=>d.id===m.department_id);if(dep)el('option',dep.name,affiliation).value=dep.id;}if(allowed.some(m=>m.department_id===current))affiliation.value=current;
 if(target&&allowed.some(m=>m.department_id===target.d)){affiliation.value=target.d;f.open=true;}
 const search=el('input','',f);search.placeholder='Name, rank, department, district or state';if(target)search.value=target.name;const scope=el('select','',f);el('option','All departments',scope).value='all';el('option','My department',scope).value='local';const result=el('div','',f),selected=new Map(),chosen=el('div','',f);const renderSelected=()=>{chosen.replaceChildren();el('p',`${selected.size} selected (maximum 30)`,chosen);for(const [id,x] of selected){const row=el('div',x.display_name+' · '+x.department_name,chosen);button('Remove',row,()=>{selected.delete(id);renderSelected();for(const box of result.querySelectorAll('input'))if(box.dataset.uid===id)box.checked=false;});}};
 let seq=0;const run=async()=>{const token=++seq,d=affiliation.value;if(!d)return;let rows=await query(db.rpc('rj_network_directory',{d,q:search.value,local_only:scope.value==='local'}));if(!valid()||token!==seq)return;if(targetId)rows=rows.filter(x=>x.department_id===targetId);result.replaceChildren();if(!rows.length)el('p','No matching authorized officers.',result);for(const x of rows){const row=el('label','',result);row.className='network-row';row.style.display='block';const box=el('input','',row);box.type='checkbox';box.dataset.uid=x.user_id;box.checked=selected.get(x.user_id)?.department_id===x.department_id;row.append(document.createTextNode(`${x.display_name} · ${x.department_name} (${x.state})${x.titles?' · '+x.titles:''}`));box.onchange=()=>{if(box.checked){if(selected.size>=30&&!selected.has(x.user_id)){box.checked=false;return;}selected.set(x.user_id,x);}else if(selected.get(x.user_id)?.department_id===x.department_id)selected.delete(x.user_id);for(const other of result.querySelectorAll('input'))if(other!==box&&other.dataset.uid===x.user_id)other.checked=false;renderSelected();};}};
 button('Search officers',f,run);if(target){const focused=el('p','Directory selection: '+target.name,f);button('Search all authorized officers',f,async()=>{targetId=null;focused.remove();search.value='';selected.clear();renderSelected();await run();});}scope.onchange=wrap(run);affiliation.onchange=wrap(async()=>{targetId=null;selected.clear();renderSelected();await run()});renderSelected();const title=personnelField(f,'Subject','','text');title.maxLength=200;const body=maintenanceNotes(f,'Private message');body.maxLength=4000;const send=button('Send message to selected officers',f,async()=>{if(!selected.size||!title.value.trim()||!body.value.trim())throw Error('Select officers and enter a subject and message');send.disabled=true;try{const k=await query(db.rpc('rj_network_create',{d:affiliation.value,t:title.value,b:body.value,people:[...selected.values()].map(x=>({user_id:x.user_id,department_id:x.department_id}))}));if(valid())await openNetworkThread({thread_id:k,subject:title.value});}finally{send.disabled=false;}});f.addEventListener('toggle',()=>{if(!f.open){title.value='';body.value='';selected.clear();renderSelected();for(const box of result.querySelectorAll('input'))box.checked=false;}});await run();
}
// RC3.3 — conversation inbox and reusable private chat window.
function renderChatInbox(host,entries,empty){
 const search=el('input','',host);search.placeholder='Search conversations';search.setAttribute('aria-label','Search conversations');const list=el('div','',host);list.className='chat-inbox';
 const render=()=>{list.replaceChildren();const q=search.value.trim().toLowerCase();const matched=entries.filter(x=>[x.title,x.sub,x.preview].join(' ').toLowerCase().includes(q)).sort((a,b)=>b.time.localeCompare(a.time));for(const x of matched){const row=button('',list,x.open);row.className='chat-inbox-row';const avatar=el('span',x.title.replace(/^CRITICAL · /,'').slice(0,2).toUpperCase(),row);avatar.className='chat-avatar';const text=el('span','',row);text.className='chat-row-text';el('strong',x.title,text);el('small',x.sub,text);el('span',x.preview,text).className='chat-preview';const meta=el('span','',row);meta.className='chat-meta';el('small',new Date(x.time).toLocaleDateString(undefined,{month:'short',day:'numeric'}),meta);for(const [n,c] of [[x.blue,'blue'],[x.green,'green']])if(n)el('span',String(n),meta).className='chat-badge '+c;}if(!matched.length)el('p',q?'No matching conversations.':empty,list);};search.oninput=render;render();
}
let activeChat=null;
function closeChat(refresh=true){const c=activeChat;if(!c)return;activeChat=null;clearInterval(c.timer);c.dialog.remove();if(refresh&&c.onClose&&user?.id===c.u&&current===c.d&&page===c.page)Promise.resolve(c.onClose()).catch(e=>notice(e.message));}
function chatWindow(title,subtitle,onClose){closeChat(false);const d=current,u=user.id,p=page;const dialog=el('dialog','',document.body);dialog.className='rj-chat';const head=el('div','',dialog);head.className='chat-head';const back=button('‹ Inbox',head,()=>closeChat());back.className='secondary';const heading=el('div','',head);el('strong',title,heading);el('small',subtitle,heading);const tools=el('div','',dialog);tools.className='chat-tools';const stream=el('div','',dialog);stream.className='chat-stream';stream.setAttribute('role','log');const error=el('div','',dialog);error.className='chat-error';const footer=el('form','',dialog);footer.className='chat-composer';const input=el('textarea','',footer);input.placeholder='Type a message…';input.setAttribute('aria-label','Message');input.rows=1;input.maxLength=4000;const send=el('button','Send ➤',footer);send.type='submit';send.className='chat-send';const c={dialog,head,tools,stream,error,footer,input,send,u,d,page:p,onClose,timer:null};activeChat=c;dialog.addEventListener('cancel',e=>{e.preventDefault();closeChat()});rj528kModalSupport(dialog,'communications',null,head);dialog.showModal();return c;}
function chatValid(c){return activeChat===c&&user?.id===c.u&&current===c.d&&page===c.page;}
function chatRows(c,rows){const signature=JSON.stringify(rows);if(c.signature===signature)return;c.signature=signature;const near=c.stream.scrollHeight-c.stream.scrollTop-c.stream.clientHeight<90;const first=!c.stream.childElementCount;const old=c.stream.scrollTop;c.stream.replaceChildren();for(const m of rows){const row=el('div','',c.stream);row.className='chat-line '+(m.mine?'out':'in');el('small',m.name+' · '+new Date(m.at).toLocaleString(),row);el('div',m.body,row).className='chat-bubble';}if(first||near||c.scrollNext)c.stream.scrollTop=c.stream.scrollHeight;else c.stream.scrollTop=old;c.scrollNext=false;}
function chatRun(c,fetchRows,sendMessage){let busy=false;const refresh=async()=>{if(!chatValid(c)){if(activeChat===c)closeChat(false);return;}if(busy||document.hidden)return;busy=true;try{await fetchRows();if(chatValid(c))c.error.textContent='';}catch(e){if(chatValid(c))c.error.textContent=e.message||String(e);}finally{busy=false;}};c.footer.hidden=!sendMessage;c.footer.onsubmit=async e=>{e.preventDefault();if(!chatValid(c)||c.send.disabled||!c.input.value.trim())return;c.send.disabled=true;for(const select of c.tools.querySelectorAll('select'))select.disabled=true;const text=c.input.value.trim();try{await sendMessage(text);if(!chatValid(c))return;c.input.value='';c.scrollNext=true;await refresh();}catch(e){if(chatValid(c))c.error.textContent=e.message||String(e);}finally{c.send.disabled=false;for(const select of c.tools.querySelectorAll('select'))select.disabled=false;}};c.timer=setInterval(refresh,8000);return refresh();}
async function openNetworkThread(x,onClose=loadNetwork){const c=chatWindow(x.subject,x.participants||'Officer conversation',onClose);await chatRun(c,async()=>{const rows=await query(db.rpc('rj_network_history',{k:x.thread_id}));if(!chatValid(c))return;chatRows(c,rows.map(m=>({mine:m.sender===c.u,name:m.sender===c.u?'You':m.display_name+' · '+m.department_name,at:m.created_at,body:m.body})));const ids=rows.filter(m=>m.sender!==c.u).map(m=>m.message_id);if(ids.length)await query(db.rpc('rj_network_read',{k:x.thread_id,ids}));void refreshMessageBell();},b=>query(db.rpc('rj_network_reply',{k:x.thread_id,b})));}
async function openDepartmentChat(d,x,admin,archived){const c=chatWindow(x.title,'Department announcement',()=>loadOfficeModule('communications',archived));try{const identities=new Map((await query(db.rpc('rj_department_identities',{d}))).map(i=>[i.user_id,i.display_name]));const recipient=await query(db.rpc('rj_message_is_recipient',{a:x.id}));const people=admin?await query(db.rpc('rj_message_recipients',{a:x.id})):[];if(!chatValid(c))return;
 if(x.critical&&recipient){const ack=await query(db.from('rj_notice_ack').select('notice_id').eq('notice_id',x.id).eq('user_id',c.u));if(!chatValid(c))return;if(!ack.length&&!archived){const b=button('Acknowledge critical notice',c.tools,async()=>{await query(db.rpc('rj_acknowledge',{a:x.id}));b.remove();void refreshMessageBell()});b.className='reply-action';}}
 if(admin){const details=el('details','',c.tools);el('summary',`Recipients (${people.length})`,details);for(const p of people)el('p',p.display_name+(x.critical?' · '+(p.acknowledged_at?'Acknowledged':'Awaiting acknowledgment'):''),details);button(archived?'Restore announcement':'Archive announcement',c.tools,async()=>{await query(db.from('rj_announcements').update({archived:!archived}).eq('id',x.id).eq('department_id',d));closeChat()});}
 let target=admin?null:c.u,latestReply=null;
 // Open the sole recipient automatically; for broadcasts prefer the latest unread private reply.
 if(admin&&people.length===1)target=people[0].user_id;
 else if(admin&&people.length>1){
  const replies=await query(db.from('rj_notice_replies').select('id,user_id,created_at').eq('notice_id',x.id).order('created_at',{ascending:false}));
  const unread=archived?[]:await query(db.rpc('rj_unread_items',{d}));
  if(!chatValid(c))return;
  const ids=new Set(unread.filter(i=>i.kind==='reply'&&i.notice_id===x.id).map(i=>i.item_id));
  const eligible=replies.filter(r=>people.some(p=>p.user_id===r.user_id));
  target=(eligible.find(r=>ids.has(r.id))||eligible[0])?.user_id||null;
 }
 const choose=admin?el('select','',c.tools):null;if(choose){choose.setAttribute('aria-label','Private conversation');el('option','Select a private member conversation',choose).value='';for(const p of people)el('option',p.display_name,choose).value=p.user_id;choose.value=target||'';choose.hidden=people.length===1;choose.onchange=()=>{target=choose.value||null;latestReply=null;c.input.value='';c.footer.hidden=true;c.stream.replaceChildren();c.signature=null;void refresh();};}
 const fetchRows=async()=>{const selected=target;const rr=await query(db.from('rj_notice_replies').select('*').eq('notice_id',x.id).order('created_at'));if(!chatValid(c)||selected!==target)return;const own=rr.filter(r=>r.user_id===selected);const zz=own.length?await query(db.from('rj_admin_responses').select('*').in('reply_id',own.map(r=>r.id)).order('created_at')):[];if(!chatValid(c)||selected!==target)return;latestReply=own.at(-1)?.id||null;const rows=[{mine:x.created_by===c.u,name:x.created_by===c.u?'You':identities.get(x.created_by)||'Department administration',at:x.created_at,body:x.body},...own.map(r=>({mine:r.user_id===c.u,name:r.user_id===c.u?'You':people.find(p=>p.user_id===r.user_id)?.display_name||'Member',at:r.created_at,body:r.body})),...zz.map(z=>({mine:z.user_id===c.u,name:z.user_id===c.u?'You':identities.get(z.user_id)||'Department administration',at:z.created_at,body:z.body}))].sort((a,b)=>a.at.localeCompare(b.at));chatRows(c,rows);c.footer.hidden=archived||!(admin?latestReply:recipient);if(!archived){await query(db.rpc('rj_read_items',{d,k:'message',items:[x.id]}));for(const [k,items] of [['reply',own.map(r=>r.id)],['response',zz.map(z=>z.id)]])if(items.length)await query(db.rpc('rj_read_items',{d,k,items}));void refreshMessageBell();}};
 const sendMessage=b=>admin?(latestReply?query(db.rpc('rj_admin_respond',{r:latestReply,b})):Promise.reject(Error('Select a member who has replied'))):query(db.rpc('rj_message_reply',{a:x.id,b}));const refresh=()=>fetchRows().catch(e=>{if(chatValid(c))c.error.textContent=e.message});await chatRun(c,fetchRows,archived?null:sendMessage);
 }catch(e){if(chatValid(c))c.error.textContent=e.message||String(e);}}


// RC4: subscriptions are explicitly enabled per browser/device/account.
function pushSupported(){return isSecureContext && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;}
function pushPublicKey(){return String(window.READYJAKE_PUSH_PUBLIC_KEY||'').trim();}
function pushKeyBytes(key){const raw=atob(key.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-key.length%4)%4));return Uint8Array.from(raw,c=>c.charCodeAt(0));}
async function pushRegistration(){const r=await navigator.serviceWorker.getRegistration('./');if(!r?.active)throw Error('Phone notification service is not ready. Reopen ReadyJake and try again.');return r;}
function pushCategoryValues(){return [...$('pushCategories').querySelectorAll('input:checked')].filter(x=>!x.closest('label').hidden).map(x=>x.value);}
// RC549: persistent device-specific setup reminder and officer-only account readiness.
function rj549NotificationPanel(parent,d,roster){
 const panel=el('details','',parent);el('summary','Notification readiness',panel);
 const body=el('div','',panel),actor=user?.id;
 async function load(){
  body.replaceChildren();el('p','Checking notification registrations…',body);
  try{
   const data=await query(db.rpc('rj549_notification_readiness',{d}));
   if(!body.isConnected||current!==d||user?.id!==actor||!can(d,'events'))return;
   body.replaceChildren();
   const byId=new Map(roster.map(r=>[r.user_id,r]));
   const rows=(data||[]).map(x=>({...x,member:byId.get(x.user_id),state:Number(x.active_devices)===0?'none':Number(x.event_devices)===0?'off':x.event_delivery_issue?'issue':'ready'}));
   const ready=rows.filter(x=>x.state==='ready').length;
   el('strong',ready+' / '+rows.length+' active members registered for events with no known delivery issue',body);
   el('p','Based on server registrations, not a guarantee of phone delivery. Focus mode, device settings and stale subscriptions can still prevent alerts.',body).className='muted';
   const labels={none:'No active notification registration',off:'Events notifications off',issue:'Registered · delivery issue',ready:'Events notifications registered'};
   const colors={none:'#ff9999',off:'#e4b56c',issue:'#e4b56c',ready:'#72d99a'};
   const order={none:0,off:1,issue:2,ready:3};
   rows.sort((a,b)=>order[a.state]-order[b.state]||String(a.member?.display_name||'').localeCompare(String(b.member?.display_name||'')));
   for(const x of rows){
    const row=el('div','',body);row.className='line';
    el('strong',x.member?.display_name||'Active member',row);
    el('p',labels[x.state]+(x.member?.managed?' · Department managed':''),row).style.color=colors[x.state];
    if(Number(x.active_devices)>0)el('small',x.event_devices+' of '+x.active_devices+' registered devices accept event alerts'+(x.last_accepted_at?' · Last push service acceptance '+new Date(x.last_accepted_at).toLocaleString():''),row);
   }
   if(!rows.length)el('p','No active members.',body);
  }catch(e){if(body.isConnected){body.replaceChildren();el('p','Notification readiness unavailable. Apply RC549 SQL or check officer access.',body);}}
 }
 button('Refresh notification readiness',panel,load).className='secondary';
 panel.addEventListener('toggle',()=>{if(panel.open)void load();});
}
function rj549PushBanner(message){
 const banner=$('rj549PushBanner');if(!banner)return;
 $('rj549PushMessage').textContent=message||'';
 banner.hidden=!message;
}
function rj549OpenPushSettings(){
 page='profile';view();rj551Select('push');$('pushSettings').scrollIntoView({block:'start'});
}
let rj549PushCheck=0;
async function updatePushUI(){
 const box=$('pushStatus');if(!box||!user||rj520Leaving||location.hash.startsWith('#station='))return;
 const actor=user.id,seq=++rj549PushCheck;
 const valid=()=>!rj520Leaving&&user?.id===actor&&seq===rj549PushCheck;
 const tell=(msg,remind=true)=>{if(valid()){box.textContent=msg;rj549PushBanner(remind?msg:'');}};
 for(const input of $('pushCategories').querySelectorAll('[data-approval]')){const allowed=input.dataset.approval==='founder'?founder:members.some(m=>m.status==='active'&&m.role==='admin');input.closest('label').hidden=!allowed;}
 $('pushTest').disabled=true;
 if(!pushSupported()){tell('Phone notifications are unavailable in this browser. On iPhone, add ReadyJake to the Home Screen and open it from its icon.');$('pushEnable').disabled=true;return;}
 $('pushEnable').disabled=!/^[A-Za-z0-9_-]{87}$/.test(pushPublicKey());
 if($('pushEnable').disabled){tell('Phone push delivery is awaiting server setup.');return;}
 try{
  const r=await pushRegistration(),sub=await r.pushManager.getSubscription();if(!valid())return;
  if(Notification.permission==='denied'){
   // If the browser still exposes a revoked subscription, remove the stale server registration.
   if(sub)try{await query(db.rpc('rj_push_disable',{e:sub.endpoint}));}catch{}
   tell('Notifications blocked in device settings. Allow ReadyJake notifications in your phone settings.');return;
  }
  if(!sub||Notification.permission!=='granted'){tell('Notifications are off on this device. Enable them to receive ReadyJake meeting, training and message alerts.');return;}
  const [status]=await query(db.rpc('rj_push_status',{e:sub.endpoint}));if(!valid())return;
  if(!status?.enabled){tell('This device is not registered to your current account. Enable notifications to register it.');return;}
  for(const input of $('pushCategories').querySelectorAll('input'))input.checked=status.categories.includes(input.value);
  $('pushTest').disabled=false;
  if(!status.categories.includes('events')){tell('Calendar notifications are off on this device. Enable New department calendar events and save.');return;}
  tell('Notifications enabled on this device.'+(status.last_result?' · '+status.last_result:'')+(status.last_delivery_at?' · Last accepted '+new Date(status.last_delivery_at).toLocaleString():''),false);
 }catch(e){tell('Notification status could not be checked. Open notification settings to retry.');}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&user&&!rj520Leaving)void updatePushUI();});
async function removePushDevice(){
 if(!pushSupported())return;
 const r=await navigator.serviceWorker.getRegistration('./'),sub=await r?.pushManager.getSubscription();if(!sub)return;
 // Remove the server registration first; always try local unsubscribe even if offline.
 let err;try{if(user)await query(db.rpc('rj_push_disable',{e:sub.endpoint}));}catch(e){err=e;}
 const removed=await sub.unsubscribe();if(!removed && await r.pushManager.getSubscription())throw Error('Unable to unsubscribe this device; try again.');
 if(err)throw err;
}
async function disablePushBeforeSignOut(){try{await removePushDevice();}catch(e){console.warn('ReadyJake notification unregister was incomplete');}}
if(!location.hash.startsWith('#station=')){
 $('rj549PushSettings').onclick=rj549OpenPushSettings;
 $('pushEnable').onclick=async()=>{
  const status=$('pushStatus'), btn=$('pushEnable');if(!user)return;btn.disabled=true;
  try{
   if(!pushSupported())throw Error('Install ReadyJake on the Home Screen or use a supported browser.');
   const key=pushPublicKey();if(!/^[A-Za-z0-9_-]{87}$/.test(key))throw Error('Server configuration is not complete.');
   // Request permission immediately from the direct tap (required on iOS).
   const permission=await Notification.requestPermission();if(permission!=='granted')throw Error('Notification permission was not granted.');
   const r=await pushRegistration();let sub=await r.pushManager.getSubscription();const bytes=pushKeyBytes(key);
   if(sub){const old=sub.options.applicationServerKey;if(old&&new Uint8Array(old).toString()!==bytes.toString()){await removePushDevice();sub=null;}}
   if(sub){const [own]=await query(db.rpc('rj_push_status',{e:sub.endpoint}));if(!own){await sub.unsubscribe();sub=null;}}
   sub=sub||await r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});
   const j=sub.toJSON();await query(db.rpc('rj_push_register',{e:j.endpoint,p:j.keys.p256dh,a:j.keys.auth,c:pushCategoryValues()}));await updatePushUI();
  }catch(e){status.textContent=e.message||String(e);if('Notification' in window&&Notification.permission==='denied')rj549PushBanner('Notifications blocked in device settings. Allow ReadyJake notifications in your phone settings.');}finally{btn.disabled=false;}
 };
 $('pushTest').onclick=async()=>{const btn=$('pushTest');btn.disabled=true;try{const r=await pushRegistration(),sub=await r.pushManager.getSubscription();if(!sub)throw Error('Enable notifications first.');await query(db.rpc('rj_push_test',{e:sub.endpoint}));$('pushStatus').textContent='Test queued. A scheduled delivery Worker must be active. Check your phone, then reopen settings to view delivery status.';}catch(e){$('pushStatus').textContent=e.message||String(e);}finally{btn.disabled=false;}};
 $('pushDisable').onclick=async()=>{try{await removePushDevice();await updatePushUI();}catch(e){$('pushStatus').textContent=e.message||String(e);}};
}

// RC4.1 — founder-only cost assessment, loaded on demand.
function renderCostPanel(parent){
 const panel=el('details','',parent);el('summary','Usage & operating costs',panel);const body=el('div','',panel);
 let loaded=false;
 async function load(){
  body.replaceChildren();el('p','Loading usage…',body);
  try{
   const data=await query(db.rpc('rj_cost_overview'));body.replaceChildren();
   const settings=data.settings||{}, rows=data.departments||[], active=rows.filter(r=>r.active);
   const money=v=>Number(v).toLocaleString('en-US',{style:'currency',currency:'USD'}), mb=v=>(Number(v)/1048576).toFixed(2), num=v=>Number(v||0).toLocaleString('en-US');
   el('p','Snapshot: '+new Date(data.as_of).toLocaleString(),body);
   el('p','Measured: '+active.length+' active departments · '+num(data.enabled_devices)+' enabled push devices · '+mb(data.storage_bytes)+' MiB known file storage · '+num(data.push_jobs)+' push jobs this UTC month · '+num(data.pending_jobs)+' pending jobs',body);
   el('small','Push jobs count queued device deliveries, not successful notifications. History starts with retained queue records at installation; earlier deleted jobs cannot be recovered. File sizes exclude database and backups; '+num(data.storage_unknown_sizes)+' objects have unknown sizes. '+mb(data.unallocated_bytes)+' MiB and '+num(data.unallocated_push_jobs)+' push jobs are not attributed to an existing department.',body);
   const form=el('section','',body);el('h3','Budget & pricing assumptions',form);
   const field=(label,value,step,min,max)=>{const l=el('label',label,form),n=el('input','',l);n.type='number';n.value=value;n.step=step;n.min=min;if(max)n.max=max;n.required=true;return n;};
   const cost=field('Actual or budgeted monthly expenses ($)',settings.monthly_cost,'0.01',0,9999999999),fee=field('Proposed annual fee per department ($)',settings.annual_fee,'0.01',0,9999999999),warn=field('Storage warning threshold per department (MiB)',settings.storage_warning_mb,1,1,2147483647),interval=field('Assumed station refresh interval (seconds; planning only)',settings.refresh_seconds,1,1,3600);
   const projection=el('div','',form);
   function calculate(){projection.replaceChildren();const c=Number(cost.value),f=Number(fee.value);if(![cost,fee,warn,interval].every(n=>n.checkValidity()))return;el('p','Annual expenses: '+money(c*12),projection);el('p','Annual revenue if all '+active.length+' active departments pay: '+money(active.length*f),projection);el('p','Projected annual surplus / shortfall before taxes and other costs: '+money(active.length*f-c*12),projection);el('p','Break-even departments: '+(f>0?num(Math.ceil(c*12/f)):'Not available at $0 fee'),projection);el('p','Estimated monthly station polling: '+num(Math.round(active.reduce((a,r)=>a+Number(r.displays),0)*2592000/Number(interval.value)))+' requests (30 days, every registered active-department display running continuously; not measured or billed requests).',projection);}
   for(const n of [cost,fee,warn,interval])n.oninput=calculate;calculate();
   button('Save planning assumptions',form,async()=>{if(![cost,fee,warn,interval].every(n=>n.reportValidity()))return;await query(db.rpc('rj_cost_save',{c:Number(cost.value),f:Number(fee.value),w:Number(warn.value),s:Number(interval.value)}));await load();notice('Cost assumptions saved.');});
   el('small','Enter your own actual provider expenses. No billing API, automatic charges or enforced storage quotas. Warnings are advisory.',form);
   const report=rows.map(r=>({department:r.name,state:r.state,status:r.active?'Active':'Inactive / archived',members:r.members,registered_displays:r.displays,files:r.files,known_storage_mib:mb(r.bytes),unknown_file_sizes:r.unknown_sizes,push_jobs_this_month:r.push_jobs,storage_warning:Number(r.bytes)>=Number(settings.storage_warning_mb)*1048576?'Review':'—'}));
   reportTable(body,'Department usage',report,new Date().getUTCFullYear());
   button('Refresh usage',body,load).classList.add('secondary');
  }catch(e){body.replaceChildren();el('p','Usage dashboard unavailable: '+(e.message||String(e)),body);button('Retry',body,load);}
 }
 panel.addEventListener('toggle',()=>{if(panel.open&&!loaded){loaded=true;void load();}});
}

// RC4.6.1 — live pending-approval counts, independent of message indicators.
async function refreshApprovalCounts(){
 void refreshQualificationCount();
 const u=user?.id,d=current||null;
 const seq=(refreshApprovalCounts.seq||0)+1;refreshApprovalCounts.seq=seq;
 const set=(id,n)=>{const b=$(id+'Approvals');if(!b)return;b.textContent=n>99?'99+':String(n);b.hidden=!n;};
 if(!u||$('app').hidden){for(const id of ['goAdmin','goFounder','goProfile'])set(id,0);return;}
 if(!founder&&!members.some(m=>m.department_id===d&&m.status==='active'&&m.role==='admin')){for(const id of ['goAdmin','goFounder','goProfile'])set(id,0);return;}
 try{const r=await query(db.rpc('rj_approval_counts',{d}));if(seq!==refreshApprovalCounts.seq||user?.id!==u||(current||null)!==d)return;set('goAdmin',Number(r.membership)||0);set('goFounder',Number(r.departments)||0);set('goProfile',Number(r.departments)||0);}
 catch(e){if(seq===refreshApprovalCounts.seq){for(const id of ['goAdmin','goFounder','goProfile'])set(id,0);}console.warn('Approval counts unavailable',e);}
}

// RC4.6.1: shared equipment inventory with a scoped electronics workspace.
const electronicCategories=['Portable radio','Mobile radio','Pager','Thermal imaging / FLIR','Computer / tablet','Base station / repeater','Battery / charger','Other electronics'];
const electronicFields=[['item','Equipment name'],['asset_number','Asset number'],['barcode_value','Barcode / label number'],['manufacturer','Manufacturer'],['model','Model'],['serial_number','Serial number'],['electronic_id','Programmed electronic ID'],['location','Location'],['purchased_on','Purchase date','date'],['programmed_on','Last programming date','date'],['firmware','Firmware / operating system'],['battery_condition','Battery condition'],['battery_replace_on','Battery replacement date','date'],['warranty_until','Warranty expiration','date'],['inspection_due','Next inspection / service','date'],['verified_on','Last inventory verification','date'],['replacement_on','Replacement date','date'],['replacement_cost','Replacement cost ($)','number'],['notes','Notes']];
const electronicConditions=['Unknown','Serviceable','Needs repair','Out of service','Retired'];
function electronicSelect(host,label,values,selected){const s=el('select','',el('label',label,host));for(const v of values)el('option',v[1],s).value=v[0];s.value=selected??values[0][0];return s;}
async function openElectronics(){page='electronics';view();window.scrollTo(0,0);await loadElectronics();}
async function loadElectronics(){
 const d=current,host=clear('electronicsBody');if(!can(d,'electronics')&&!can(d,'equipment')){button('‹ Equipment inventory',host,async()=>{page='inventory';view();window.scrollTo(0,0);await loadInventory();});await rj565LoadMemberInventory(d,host,true);return;}
 const data=await query(db.rpc('rj_electronics_overview',{d}));if(current!==d||page!=='electronics')return;
 el('p','Existing assets can be included without duplication: an Equipment Officer or administrator can edit their category in the general inventory to match one of the categories below.',host);
 const rows=data.assets, membersById=new Map(data.members.map(x=>[x.id,x.name])), apparatusById=new Map(data.apparatus.map(x=>[x.id,rj566ApparatusLabel(x)]));
 const assignment=x=>x.apparatus_id?(apparatusById.get(x.apparatus_id)||'Former apparatus'):x.user_id&&!x.returned_on?(membersById.get(x.user_id)||'Former member'):x.location||'Stock / unassigned';
 const counts=el('div','',host);counts.className='tile-grid';const filter=electronicSelect(host,'Equipment category',[['all','All electronics'],...electronicCategories.map(x=>[x,x])],'all');
 for(const c of electronicCategories){const b=button(c+' · '+rows.filter(x=>x.category===c&&x.condition!=='Retired').length,counts,()=>{filter.value=c;render()});b.className='group-comms';}
 const formHost=el('div','',host);const actionBar=el('div','',host);actionBar.className='message-toolbar';button('+ Add equipment',actionBar,()=>edit(null));button('Scan / find equipment',actionBar,()=>openEquipmentLookup({title:'Find communications / electronics asset',rows,onFound:async(hit,code)=>{filter.value='all';apparatusFilter.value='all';search.value='';render(hit);notice('Found '+hit.item+(hit.asset_number?' · '+hit.asset_number:''));}})).classList.add('secondary');button('Import inventory (CSV / paste)',actionBar,()=>electronicsImport(d,formHost));
 button('Export inventory CSV',host,()=>downloadReport('Communications-Electronics',new Date().getFullYear(),['category','item','asset_number','barcode_value','manufacturer','model','serial_number','electronic_id','condition','assigned_to','location','service_section','purchased_on','programmed_on','firmware','battery_condition','battery_replace_on','warranty_until','inspection_due','verified_on','replacement_on','replacement_cost','notes'],rows.map(x=>({...x,assigned_to:assignment(x)}))));
 button('Print inventory',host,()=>{const w=window.open('','_blank');if(!w)throw Error('Allow pop-ups to print');const doc=w.document;doc.title='ReadyJake Communications & Electronics';const title=doc.createElement('h1');title.textContent='Communications & Electronics — '+(depts.find(x=>x.id===d)?.name||'');doc.body.append(title);for(const x of rows){const p=doc.createElement('p');p.textContent=[x.category,x.item,x.asset_number,x.serial_number,x.condition,assignment(x)].filter(Boolean).join(' · ');doc.body.append(p)}w.print();});
 const forecast=el('details','',host);el('summary','Replacement forecast',forecast);const yr=new Date().getFullYear();for(const n of [1,5,10]){const group=rows.filter(x=>x.condition!=='Retired'&&x.replacement_on&&Number(x.replacement_on.slice(0,4))<yr+n);el('p',`${n} year(s), including overdue: ${group.length} items · ${group.reduce((a,x)=>a+Number(x.replacement_cost||0),0).toLocaleString('en-US',{style:'currency',currency:'USD'})} known cost · ${group.filter(x=>x.replacement_cost==null).length} missing costs`,forecast)}el('p',`${rows.filter(x=>x.condition!=='Retired'&&!x.replacement_on).length} active assets without replacement dates.`,forecast);
 const apparatusFilter=el('select','',el('label','Apparatus assignment',host));rj566ApparatusOptions(apparatusFilter,rows,x=>x.apparatus_id,assignment);
 const search=personnelField(host,'Search equipment, barcode, serial, assigned member or apparatus');const list=el('div','',host);
 function edit(x){formHost.replaceChildren();const f=el('section','',formHost);el('h3',x?'Edit electronics':'Add electronics',f);const cat=electronicSelect(f,'Category',electronicCategories.map(v=>[v,v]),x?.category||(filter.value==='all'?electronicCategories[0]:filter.value));const cond=electronicSelect(f,'Condition',electronicConditions.map(v=>[v,v]),x?.condition||'Unknown');const service=inventorySectionField(f,x||{service_section:'unclassified'});const fields={};for(const [k,l,t] of electronicFields){fields[k]=personnelField(f,l,x?.[k]??'',t||'text');if(k==='replacement_cost'){fields[k].value=x?.[k]??'';fields[k].min=0;fields[k].step='0.01';}if(k==='notes')fields[k].maxLength=4000;}button('Scan barcode into this field',f,()=>openEquipmentLookup({title:'Associate electronics barcode',onCode:code=>{fields.barcode_value.value=code}}));const save=button('Save equipment',f,async()=>{const row={category:cat.value,condition:cond.value,service_section:service.value};for(const [k,v] of Object.entries(fields))row[k]=v.type==='date'?v.value||null:v.type==='number'?v.value===''?null:Number(v.value):v.value.trim();if(!row.item)throw Error('Equipment name required');save.disabled=true;try{await query(db.rpc('rj_electronics_save',{d,e:x?.id||null,items:[row]}));await loadElectronics();notice('Equipment saved.')}finally{save.disabled=false;}});button('Cancel',f,()=>formHost.replaceChildren());f.scrollIntoView({block:'start'});}
 function render(hit){const found=rows.filter(x=>(filter.value==='all'||x.category===filter.value)&&rj566ApparatusMatch(apparatusFilter.value,x.apparatus_id)&&assetLookupText(x,assignment(x)+' '+x.electronic_id+' '+x.model+' '+x.manufacturer).includes(search.value.trim().toLowerCase()));const directory=rj566AssetDirectory(list,found,assignment,(x,card)=>{el('h3',x.item,card);el('p',[x.category,x.asset_number,x.barcode_value&&'Barcode: '+x.barcode_value,x.manufacturer,x.model,x.serial_number&&'Serial: '+x.serial_number,x.condition].filter(Boolean).join(' · '),card);el('p','Assigned to: '+assignment(x),card);el('p','Programmed: '+(x.programmed_on||'Unknown')+' · Inspection: '+(x.inspection_due||'Unknown')+' · Verified: '+(x.verified_on||'Unknown'),card);button('Edit equipment',card,()=>edit(x));const a=el('details','',card);el('summary','Assign / transfer / return',a);const choices=[['','Stock / station'],...data.members.map(m=>['m:'+m.id,m.name]),...data.apparatus.map(t=>['a:'+t.id,t.name])];const selected=electronicSelect(a,'Assign to',choices,x.apparatus_id?'a:'+x.apparatus_id:x.user_id&&!x.returned_on?'m:'+x.user_id:'');const loc=personnelField(a,'Station / storage location',x.location);const dt=personnelField(a,'Assignment date',dayKey(new Date()),'date');button('Save assignment',a,async()=>{if(!confirm('Record this assignment change?'))return;await query(db.rpc('rj_electronics_assign',{e:x.id,u:selected.value.startsWith('m:')?selected.value.slice(2):null,a:selected.value.startsWith('a:')?selected.value.slice(2):null,l:loc.value,dt:dt.value}));await loadElectronics();});const service=el('details','',card);el('summary','Service, repairs & verification',service);const note=el('textarea','',service);note.placeholder='Repair, programming or inspection notes';note.maxLength=4000;button('Save service note',service,async()=>{await query(db.rpc('rj_electronics_log',{e:x.id,n:note.value}));note.value='';notice('Service note saved.');});button('Mark inventory verified today',service,async()=>{await query(db.rpc('rj_electronics_save',{d,e:x.id,items:[{verified_on:dayKey(new Date())}]}));await loadElectronics();});const hist=el('div','',service);button('View equipment history',service,async()=>{hist.replaceChildren();const entries=await query(db.rpc('rj_electronics_history_for',{e:x.id}));for(const h of entries){const z=h.detail;const target=(m,a,l)=>m?(membersById.get(m)||m):a?(apparatusById.get(a)||a):l||'Stock';el('p',new Date(h.recorded_at).toLocaleString()+' · '+h.action+' · '+(h.action==='Assignment'?target(z.from_member,z.from_apparatus,z.from_location)+' → '+target(z.to_member,z.to_apparatus,z.to_location):z.note||[z.item,z.condition].filter(Boolean).join(' · ')),hist);}if(!entries.length)el('p','No electronics history yet.',hist);});},{privateIds:true,empty:'No matching equipment. Add or import inventory to get started.'});if(hit&&found.includes(hit))directory.open(hit);}
 filter.onchange=apparatusFilter.onchange=search.oninput=()=>render();render();
}
function electronicsImport(d,host){host.replaceChildren();const f=el('section','',host);el('h3','Import existing electronics inventory',f);el('p','Upload CSV or paste authorized spreadsheet rows with a header row. Map columns, preview, then import up to 250 records. Dates must be YYYY-MM-DD. Assign equipment after import; include old assignment text in Notes if needed. Duplicate identifiers reject the entire batch.',f);const file=el('input','',f);file.type='file';file.accept='.csv,.tsv,text/csv,text/tab-separated-values';const text=el('textarea','',f);text.rows=6;text.placeholder='Paste CSV or tab-separated spreadsheet rows';file.onchange=wrap(async()=>{if(!file.files[0])return;if(file.files[0].size>1000000)throw Error('File too large');text.value=await file.files[0].text();});const out=el('div','',f);button('Map columns',f,()=>{out.replaceChildren();const raw=text.value.trim();if(!raw)throw Error('Paste or upload inventory first');const table=raw.split(/\r?\n/,1)[0].includes('\t')?raw.split(/\r?\n/).filter(Boolean).map(s=>s.split('\t')):parseTrainingCSV(raw);const headers=table.shift();if(!headers||!table.length||table.length>250||table.some(r=>r.length!==headers.length))throw Error('Expected a header and 1–250 rows with matching column counts');const mappings={};const norm=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'');const options=[['','Not imported'],...headers.map((h,i)=>[String(i),h])];for(const [k,l] of [...electronicFields,['category','Category'],['condition','Condition'],['service_section','Inventory section']]){const idx=headers.findIndex(h=>norm(h)===norm(k)||norm(h)===norm(l));mappings[k]=electronicSelect(out,l,options,idx<0?'':String(idx));}const defaultCategory=electronicSelect(out,'Default category if not mapped',electronicCategories.map(x=>[x,x]),'Other electronics');const preview=el('div','',out);button('Preview import',out,()=>{preview.replaceChildren();const payload=table.map(r=>{const x={category:defaultCategory.value};for(const [k,v] of Object.entries(mappings)){if(v.value==='')continue;const t=r[Number(v.value)].trim();if(electronicFields.some(z=>z[0]===k&&z[2]==='date')){if(t&&!/^\d{4}-\d{2}-\d{2}$/.test(t))throw Error('Use YYYY-MM-DD dates: '+t);x[k]=t||null;}else if(k==='replacement_cost'){if(t&&(!Number.isFinite(Number(t))||Number(t)<0))throw Error('Invalid replacement cost: '+t);x[k]=t?Number(t):null;}else if(t)x[k]=t;}if(!x.item||!electronicCategories.includes(x.category)||x.condition&&!electronicConditions.includes(x.condition)||x.service_section&&!['fire','ems','shared','unclassified'].includes(x.service_section))throw Error('Each row needs a name and valid category, condition and inventory section.');return x;});el('h3',payload.length+' records ready for review',preview);for(const x of payload){const card=el('details','',preview);el('summary',[x.item,x.category,x.asset_number,x.serial_number].filter(Boolean).join(' · '),card);for(const [k,v] of Object.entries(x))el('p',k+': '+(v??''),card);}const save=button('Import '+payload.length+' new assets',preview,async()=>{if(!confirm('Add these records? Existing inventory will not be overwritten.'))return;save.disabled=true;try{const n=await query(db.rpc('rj_electronics_save',{d,e:null,items:payload}));await loadElectronics();notice(n+' assets imported.');}finally{save.disabled=false;}});});});button('Close import',f,()=>host.replaceChildren());f.scrollIntoView({block:'start'});}

// Attendance scanner: native decoder where available, pinned JS decoder on iOS.
// Test QR links are intentionally separate from all attendance routes.
function rj528dTestToken(raw,hostname){
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 let url;try{url=new URL(raw.trim());}catch{throw Error('Scan or paste a ReadyJake station test QR link.');}
 if(!rj528fTrustedQR(url,hostname))throw Error('QR detected, but the link is not an approved ReadyJake address.');
 if(!url.pathname.endsWith('/station-test.html')||url.search)throw Error('Not a station test QR. Real attendance codes must use the attendance scanner.');
 const params=new URLSearchParams(url.hash.slice(1)),tokens=params.getAll('test');
 if(tokens.length!==1||Array.from(params.keys()).length!==1||!uuid.test(tokens[0]))throw Error('Invalid station test code.');
 return tokens[0];
}
// The officer app and station display may use different approved ReadyJake origins.
function rj528fTrustedQR(url,hostname){
 return ['https:','http:'].includes(url.protocol)&&!url.username&&!url.password
  &&['readyjake.com','www.readyjake.com','app.readyjake.com','readyjake.readyjakeapp.workers.dev',hostname].includes(url.hostname);
}
// Preserve QR pixels: alternate full frame and increasingly tight center crops.
function rj528eQRFrame(w,h,pass){
 if(!w||!h)return null;
 const side=Math.min(w,h)*([1,.82,.55][pass%3]);
 const cw=pass%3===0?w:Math.round(side),ch=pass%3===0?h:Math.round(side);
 const scale=Math.min(1,1920/Math.max(cw,ch));
 return {x:Math.round((w-cw)/2),y:Math.round((h-ch)/2),w:cw,h:ch,outW:Math.max(1,Math.round(cw*scale)),outH:Math.max(1,Math.round(ch*scale))};
}
// ZXing and jsQR are independent software decoders; do not trust a native
// detector to be the only reader just because it advertises QR support.
function rj528eZXing(z,reader,im){
 const gray=new Uint8ClampedArray(im.width*im.height);
 for(let i=0,j=0;i<gray.length;i++,j+=4)gray[i]=(im.data[j]+2*im.data[j+1]+im.data[j+2])>>2;
 const bitmap=new z.BinaryBitmap(new z.HybridBinarizer(new z.RGBLuminanceSource(gray,im.width,im.height)));
 try{return reader.decodeWithState(bitmap).getText()}catch{return null;}
}
function rj528nAttendanceQR(raw,kind,mode,hostname){
 const keys=['training_checkin','calendar_checkin','checkin','call_checkin'];
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 let key=kind,token=raw.trim();
 if(!uuid.test(token)){
  let url;try{url=new URL(token)}catch{throw Error('Use a ReadyJake attendance link or UUID code')}
  if(!rj528fTrustedQR(url,hostname))throw Error('QR detected, but the link is not an approved ReadyJake address.');
  if(url.pathname.endsWith('/station-test.html'))throw Error('Station test QR — use Scan test QR beside Push test QR in Station displays.');
  const found=keys.filter(k=>url.searchParams.has(k));
  if(found.length!==1||url.searchParams.getAll(found[0]).length!==1)throw Error('Not a recognized attendance code');
  key=found[0];token=url.searchParams.get(key);
 }
 if(!keys.includes(key)||!uuid.test(token))throw Error('Invalid attendance code');
 if(mode==='scheduled'&&key==='call_checkin')throw Error('Emergency incident QR — use the red Scan QR button.');
 if(mode==='incident'&&key!=='call_checkin')throw Error('Scheduled-event QR — use the green Scan QR button.');
 return {key,token};
}
async function openAttendanceScanner(testDepartment=null,mode='all'){
 const testMode=typeof testDepartment==='string'&&testDepartment!=='';
 if(!user||!profile)throw Error('Sign in and complete your profile first');
 if(testMode&&current!==testDepartment)throw Error('Select the department again.');
 if(document.getElementById('rjScanner'))return;
 const actor=user.id;
 const valid=()=>!rj520Leaving&&user?.id===actor&&(!testMode||current===testDepartment);
 const dlg=document.createElement('dialog');dlg.id='rjScanner';document.body.append(dlg);el('h2',testMode?'Scan station test QR':mode==='incident'?'Scan emergency incident QR':mode==='scheduled'?'Scan scheduled attendance QR':'Scan ReadyJake QR Code',dlg);if(testMode)el('p','TEST ONLY · No attendance will be recorded.',dlg).className='rj528d-test-note';const status=el('p',testMode?'Point the rear camera at the station test QR, or paste its link.':mode==='incident'?'Fire and EMS incident attendance only. Scan or paste an incident check-in link.':mode==='scheduled'?'Training, meetings, work sessions and other scheduled events. Scan or paste a check-in link.':'Camera is optional. You can paste a check-in link below.',dlg);status.setAttribute('role','status');
 const video=el('video','',dlg);video.playsInline=true;video.muted=true;video.autoplay=true;video.hidden=true;video.setAttribute('playsinline','');video.setAttribute('aria-label','Rear camera QR preview');
 const diagnostic=el('p','',dlg);diagnostic.className='rj528e-scan-diagnostic';diagnostic.hidden=true;
 const canvas=document.createElement('canvas');let stream=null,frame=0,closed=false,running=false,detector=null,decode=null,checking=false,starting=false,generation=0,zxing=null,reader=null,loading=null,enginesSettled=false;
 const stop=()=>{generation++;running=false;cancelAnimationFrame(frame);if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;video.hidden=true};
 const suspend=()=>{if(running||starting||stream){stop();setStatus('Camera paused. Start rear camera to try again.');}};
 const onVisibility=()=>{if(document.hidden)suspend();};
 const close=()=>{if(closed)return;closed=true;stop();document.removeEventListener('visibilitychange',onVisibility);window.removeEventListener('pagehide',suspend);if(dlg.open)dlg.close();dlg.remove()};dlg.addEventListener('cancel',e=>{e.preventDefault();close()});dlg.addEventListener('close',close);document.addEventListener('visibilitychange',onVisibility);window.addEventListener('pagehide',suspend);
 const setStatus=(message,state='')=>{if(!closed&&valid()){status.textContent=message;status.dataset.state=state;}};
 async function verifyTest(raw){
  const token=rj528dTestToken(raw,location.hostname);
  if(checking||closed||!valid())return;
  checking=true;stop();start.disabled=submit.disabled=true;setStatus('Test QR detected. Verifying…');
  try{
   const ok=await rj520Timed(signal=>query(rj520Signal(db.rpc('rj528c_station_test_check',{t:token}),signal)),12000);
   if(ok===true)setStatus('✓ Station QR test successful. No attendance recorded.','ok');
   else if(ok===false)setStatus('Test expired, stopped or unrecognized. Push a fresh test QR. No attendance recorded.','error');
   else setStatus('Unexpected verification response. Retry the test. No attendance recorded.','error');
  }catch{setStatus('QR read, but verification unavailable. Check your connection and retry. No attendance recorded.','error');}
  finally{checking=false;if(!closed&&valid())start.disabled=submit.disabled=false;}
 }
 const keys=['training_checkin','calendar_checkin','checkin','call_checkin'];
 const route=async(raw,kind)=>{
  if(!valid())throw Error('Scanner session is no longer active');
  if(testMode)return verifyTest(raw);
  const {key,token}=rj528nAttendanceQR(raw,kind,mode,location.hostname);
  close();
  document.getElementById(key==='call_checkin'?'qrOffer':'callOffer')?.remove();
  const url=new URL(location.href);for(const k of keys)url.searchParams.delete(k);url.searchParams.set(key,token);history.replaceState(null,'',url);
  if(key==='call_checkin')await offerCallQR();else await offerCheckin();
  document.getElementById(key==='call_checkin'?'callOffer':'qrOffer')?.scrollIntoView({block:'start'});
 };
 const options=[['training_checkin','Training'],['calendar_checkin','Calendar event'],['checkin','Meeting / work session'],['call_checkin','Emergency call']].filter(([key])=>mode==='incident'?key==='call_checkin':mode==='scheduled'?key!=='call_checkin':true);
 const kind=testMode?null:maintenanceSelect(dlg,'Code type (for manual UUID entry)',options,options[0][0]);const input=personnelField(dlg,testMode?'Paste station test link':'Paste attendance link or code');input.maxLength=2048;
 const submit=button(testMode?'Verify test link':'Open attendance code',dlg,async()=>{try{await route(input.value,kind?.value)}catch(e){setStatus(e.message,'error');if(!testMode)throw e}});
 function loadEngines(){
  if(loading)return loading;
  enginesSettled=false;
  loading=Promise.allSettled([
   (async()=>{if('BarcodeDetector' in window){try{if((await BarcodeDetector.getSupportedFormats()).includes('qr_code'))detector=new BarcodeDetector({formats:['qr_code']})}catch{}}})(),
   (async()=>{const lib=await import('https://esm.sh/jsqr@1.4.0');const fn=lib.default?.default||lib.default||lib.jsQR;if(typeof fn==='function')decode=fn;})(),
   (async()=>{const lib=await import('https://esm.sh/@zxing/library@0.21.3?bundle');const hints=new Map();hints.set(lib.DecodeHintType.POSSIBLE_FORMATS,[lib.BarcodeFormat.QR_CODE]);hints.set(lib.DecodeHintType.TRY_HARDER,true);const r=new lib.MultiFormatReader();r.setHints(hints);zxing=lib;reader=r;})()
  ]).finally(()=>{enginesSettled=true;});
  return loading;
 }
 function engineNames(){return [detector?'Native':null,decode?'jsQR':null,reader?'ZXing':null].filter(Boolean).join(' + ')||'none';}
 async function readFrame(source,w,h,pass){
  const crop=rj528eQRFrame(w,h,pass);if(!crop)return null;
  canvas.width=crop.outW;canvas.height=crop.outH;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error('Camera pixel reader unavailable');
  ctx.drawImage(source,crop.x,crop.y,crop.w,crop.h,0,0,canvas.width,canvas.height);
  if(detector){
   let timer;try{
    const hits=await Promise.race([detector.detect(canvas),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Native QR timeout')),450)})]);
    if(hits?.[0]?.rawValue)return hits[0].rawValue;
   }catch{detector=null;}finally{clearTimeout(timer);}
  }
  if(!decode&&!reader)return null;
  const im=ctx.getImageData(0,0,canvas.width,canvas.height);
  // Software fallback runs even when a native detector returns no matches.
  if(decode){try{const raw=decode(im.data,im.width,im.height,{inversionAttempts:'attemptBoth'})?.data;if(raw)return raw;}catch{}}
  if(reader){try{return rj528eZXing(zxing,reader,im)}catch{}}
  return null;
 }
 const start=button('Start rear camera',dlg,async()=>{
  if(running||starting||checking||closed||!valid())return;
  starting=true;const ticket=++generation;start.disabled=true;submit.disabled=true;
  try{
   if(!navigator.mediaDevices?.getUserMedia)throw Error('Camera unavailable. Use HTTPS or paste a link.');
   setStatus('Starting rear camera…');diagnostic.hidden=false;diagnostic.textContent='Loading QR readers…';
   void loadEngines();
   let got;try{got=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}},audio:false});}
   catch(e){if(e.name!=='OverconstrainedError')throw e;got=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});}
   if(closed||!valid()||ticket!==generation||document.hidden){got.getTracks().forEach(t=>t.stop());return;}
   stream=got;video.srcObject=stream;video.hidden=false;await video.play();
   if(closed||!valid()||ticket!==generation)return;
   // Keep autofocus enabled where the camera exposes an adjustable focus mode.
   const track=got.getVideoTracks?.()[0];
   try{if(track?.getCapabilities?.().focusMode?.includes('continuous'))void track.applyConstraints({advanced:[{focusMode:'continuous'}]}).catch(()=>{});}catch{}
   running=true;setStatus('Center the entire QR, including its white border. Hold steady, then move slightly closer or farther.');
   let last=0,pass=0,reads=0;const began=performance.now();
   const scan=async ts=>{
    if(!running||closed||ticket!==generation)return;
    if(!valid()){close();return;}
    if(ts-last>=300&&video.readyState>=2&&video.videoWidth&&video.videoHeight){
     last=ts;
     try{
      if(!detector&&!decode&&!reader){
       diagnostic.textContent='Camera '+video.videoWidth+'×'+video.videoHeight+' · loading readers';
       if(enginesSettled||ts-began>15000){stop();loading=null;setStatus('Camera works, but QR readers failed to load. Check your internet connection and restart, or paste a link.','error');diagnostic.textContent='QR readers unavailable';return;}
      }else{
       const raw=await readFrame(video,video.videoWidth,video.videoHeight,pass++);
       if(closed||!running||ticket!==generation)return;
       reads++;diagnostic.textContent='Camera '+video.videoWidth+'×'+video.videoHeight+' · '+engineNames()+' · '+reads+' frames checked';
       if(raw){try{await route(raw,null);return;}catch(e){setStatus(e.message||String(e),'error');if(closed){notice(e.message||String(e));return;}}}
      }
     }catch(e){stop();setStatus('Scanner error: '+(e.message||e),'error');return;}
    }
    if(running&&!closed&&ticket===generation)frame=requestAnimationFrame(scan);
   };
   frame=requestAnimationFrame(scan);
  }catch(e){if(!closed&&ticket===generation){stop();setStatus('Camera unavailable: '+(e.message||e)+'. Paste a link instead.','error');}}
  finally{starting=false;if(!closed){start.disabled=false;if(!checking)submit.disabled=false;}}
 });
 button('Close scanner',dlg,close);rj528kModalSupport(dlg,testMode?'station':mode==='incident'?'incidents':'calendar',suspend);dlg.showModal();if(testMode||mode==='scheduled'||mode==='incident')start.click();
}


// RC4.6.7: section menus retain original DOM nodes, event listeners, input values,
// and native hidden flags. Only direct children of explicitly selected workspaces are classified.
// RC553 — department planning intelligence, not an operational safety rating.
const rj553RoleNames={driver:'Qualified driver',pump:'Pump operator',interior:'Interior firefighter',ems:'EMS provider',brush:'Brush / wildland firefighter',rescue:'Rescue operator'};
const rj553RoleKeys=Object.keys(rj553RoleNames);
const rj553Types={general:'General staffing',structure:'Structure fire',ems:'EMS first response',brush:'Brush fire',mvc:'Motor vehicle / rescue'};
function rj553Allowed(d){return rj552Allowed(d)&&(can(d,'attendance')||can(d,'qualifications'));}
const rj553Formats=new Map();
function rj553LocalParts(t,zone){
 let f=rj553Formats.get(zone);if(!f){f=new Intl.DateTimeFormat('en-US',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',weekday:'short',hour:'2-digit',hourCycle:'h23'});rj553Formats.set(zone,f);}
 return Object.fromEntries(f.formatToParts(new Date(t)).map(x=>[x.type,x.value]));
}
function rj553LocalDay(t,zone){const p=rj553LocalParts(t,zone);return p.year+'-'+p.month+'-'+p.day;}
function rj553Bin(t,zone){const p=rj553LocalParts(t,zone);return ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].indexOf(p.weekday)+1+':'+(Math.floor(Number(p.hour)/4)*4);}
function rj553Time(t,zone){return new Date(t).toLocaleString(undefined,{timeZone:zone,weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});}
function rj553Available(snapshot,intel,t){
 const idx=rj552Index(snapshot),day=rj553LocalDay(t,intel.zone),people=(snapshot.roster||[]).filter(m=>rj552Initial.has(rj552Effective(idx,m.user_id,t).status)).map(m=>({...m,roles:new Set()})),byId=new Map(people.map(m=>[m.user_id,m]));
 for(const c of intel.capabilities||[])if(byId.has(c.user_id)&&(!c.expires_on||c.expires_on>=day))byId.get(c.user_id).roles.add(c.capability);
 return people;
}
// RC578 — independent capability minimums; a cross-trained member can meet
// multiple qualification targets but counts once in headcount and each category.
function rj553Match(people,target){
 const unique=new Map();
 for(const p of people){if(!p.user_id)continue;if(!unique.has(p.user_id))unique.set(p.user_id,new Set());for(const role of p.roles||[])unique.get(p.user_id).add(role);}
 const requirements=[{key:'personnel',label:'Total responders',actual:unique.size,required:Number(target.personnel)}];
 for(const k of rj553RoleKeys){const required=Number(target[k]||0);if(required>0)requirements.push({key:k,label:rj553RoleNames[k],actual:[...unique.values()].filter(roles=>roles.has(k)).length,required});}
 const missing={};for(const r of requirements)if(r.actual<r.required)missing[r.key]=r.required-r.actual;
 const ratios=requirements.filter(r=>r.required>0).map(r=>Math.min(1,r.actual/r.required));
 // Lowest individual attainment is a conservative bottleneck, not a sum of people.
 const percent=ratios.length?Math.floor(100*Math.min(...ratios)):null;
 return {requirements,missing,percent,met:requirements.filter(r=>r.actual>=r.required).length,total:requirements.length};
}
function rj553Points(snapshot,intel,hours){
 const a=Date.parse(snapshot.as_of),b=a+hours*3600000,pts=new Set([a,b]);
 for(const w of [...snapshot.current,...snapshot.plans])for(const v of [w.starts_at,w.ends_at]){const t=Date.parse(v);if(t>a&&t<b)pts.add(t);}
 // Add four-hour demand boundaries and qualification expiry by checking local
 // day/bin changes each minute; no false precision for demand history.
 let prev=rj553LocalDay(a,intel.zone)+'/'+rj553Bin(a,intel.zone);
 for(let t=Math.ceil(a/60000)*60000;t<b;t+=60000){const k=rj553LocalDay(t,intel.zone)+'/'+rj553Bin(t,intel.zone);if(k!==prev){pts.add(t);prev=k;}}
 return [...pts].sort((x,y)=>x-y);
}
function rj553Score(snapshot,intel){
 const now=Date.parse(snapshot.as_of),people=rj553Available(snapshot,intel,now),goal=intel.targets.find(t=>t.kind==='general');
 const components=[['Initial staffing',goal?{good:Math.min(people.length,goal.personnel),total:goal.personnel}:null],['Recorded valid certifications',intel.certifications],['Apparatus in service',intel.apparatus],['Equipment without recorded condition/due-date issue',intel.equipment],['Verified training in last 90 days',intel.training],['Historical confirmed response (365 days; at least 5 classified calls)',intel.turnout?.total>=5?intel.turnout:null]];
 const result=components.map(([name,v])=>({name,good:v?.good,total:v?.total,score:v?.total>0?Math.round(100*Number(v.good)/Number(v.total)):null}));
 const complete=result.every(x=>x.score!==null);return {result,score:complete?Math.round(result.reduce((s,x)=>s+x.score,0)/result.length):null};
}
async function rj553Open(d=current){if(!rj553Allowed(d)||current!==d)return;page='intelligence';view();window.scrollTo(0,0);await rj553Load(d);}
function rj553RolePanel(parent,d,u){
 const box=el('details','',parent);el('summary','Operational readiness capabilities',box);const out=el('div','',box);
 let seq=0;
 async function load(){
  const token=++seq,actor=user?.id;out.replaceChildren();el('p','Loading approved capabilities…',out);
  const valid=()=>out.isConnected&&box.open&&current===d&&user?.id===actor&&token===seq&&can(d,'qualifications');
  try{
   const data=await query(db.rpc('rj553_role_list',{d,u}));if(!valid())return;out.replaceChildren();
   el('p','Confirm actual department authorization. Drivers come from existing apparatus signoffs. Training hours alone do not authorize a role. Current verified EMS provider credentials also count in qualification coverage, independently of manual role approvals.',out).className='muted';
   for(const k of rj553RoleKeys.filter(k=>k!=='driver')){
    const existing=data.roles.find(x=>x.capability===k),row=el('section','',out);el('strong',rj553RoleNames[k],row);
    el('p',existing?'Recorded department role approval'+(existing.expires_on?' · expires '+existing.expires_on:' · no role expiry'):'No manual department role approval',row);
    if(k==='ems'){
     if(!Array.isArray(data.automatic_ems))el('p','Automatic EMS certification coverage unavailable. Install RC579 SQL and reopen this section.',row).className='rj553-risk';
     else if(data.automatic_ems.length){for(const credential of data.automatic_ems)el('p','Counts automatically: '+credential.title+' · expires '+credential.expires_on,row).style.color='#9de7b3';el('small','No duplicate role approval is needed for qualification coverage. Document actual department authorization separately if required.',row);}
     else el('p','No recognized current EMS provider credential. A verified credential with an unknown or expired expiration date is not counted. Open Certifications > Edit / renew certification to enter the current date. Supporting documents are optional.',row).className='rj553-risk';
    }
    const exp=personnelField(row,k==='ems'?'Expiration (required)':'Expiration (optional)',existing?.expires_on||'','date');
    const cred=el('select','',el('label','Linked verified credential (optional)',row));el('option','Department signoff without link',cred).value='';
    for(const c of data.credentials)el('option',c.title+(c.expires_on?' · '+c.expires_on:''),cred).value=c.id;
    if(existing?.qualification_id&&!data.credentials.some(c=>c.id===existing.qualification_id))el('option','Previous linked credential (not currently valid)',cred).value=existing.qualification_id;
    cred.value=existing?.qualification_id||'';
    button(existing?'Update approval':'Approve capability',row,async()=>{if(!valid())return;if(k==='ems'&&!exp.value)throw Error('Enter EMS expiration date');if(!confirm('Confirm that this member is authorized for '+rj553RoleNames[k]+' under department policy.'))return;await query(db.rpc('rj553_role_set',{d,u,k,e:exp.value||null,qid:cred.value||null,enabled:true}));await load();});
    if(existing)button('Remove approval',row,async()=>{if(!valid()||!confirm('Remove this readiness capability?'))return;await query(db.rpc('rj553_role_set',{d,u,k,e:null,qid:null,enabled:false}));await load();}).className='secondary';
   }
  }catch(e){if(valid()){out.replaceChildren();el('p',e.message||String(e),out);}}
 }
 box.addEventListener('toggle',()=>{if(box.open)void load();else{seq++;out.replaceChildren();}});box.open=true;
}
// RC563 — observed weekly staffing patterns, never estimated availability.
const rj563Days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const rj563Hours=[0,4,8,12,16,20];
const rj563Bands=['12–4 AM','4–8 AM','8 AM–12 PM','12–4 PM','4–8 PM','8 PM–12 AM'];
const rj563Short=['12–4a','4–8a','8a–12p','12–4p','4–8p','8p–12a'];
function rj563HeatData(intel){
 const history=new Map((intel.history?.bins||[]).map(x=>[Number(x.day)+':'+Number(x.hour),x]));
 const demand=new Map((intel.demand||[]).map(x=>[Number(x.day)+':'+Number(x.hour),x]));
 const target=Number(intel.targets?.find(x=>x.kind==='general')?.personnel);
 const hasTarget=Number.isInteger(target)&&target>0;
 const callsKnown=Number(intel.turnout?.logged)>0||[...demand.values()].some(x=>Number(x.calls)>0);
 const finite=v=>v!==null&&v!==undefined&&Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null;
 const cells=[];
 for(let day=1;day<=7;day++)for(const hour of rj563Hours){
  const key=day+':'+hour,h=history.get(key),c=demand.get(key),n=finite(h?.n)||0;
  cells.push({day,hour,n,initial:n>0?finite(h?.initial):null,unknown:n>0?finite(h?.unknown):null,drivers:n>0?finite(h?.drivers):null,
   calls:callsKnown?(finite(c?.calls)??0):null,noResponse:callsKnown?(finite(c?.no_response)??0):null,
   fire:callsKnown?(finite(c?.fire)??0):null,ems:callsKnown?(finite(c?.ems)??0):null,
   turnoutN:finite(c?.turnout_n)||0,turnout:finite(c?.avg_turnout)});
 }
 return {cells,target:hasTarget?target:null,callsKnown,maxCalls:Math.max(0,...cells.map(x=>x.calls??0)),maxUnknown:Math.max(0,...cells.map(x=>x.unknown??0))};
}
function rj563HeatCell(c,mode,model){
 const v=mode==='staffing'?c.initial:mode==='unknown'?c.unknown:c.calls;
 if(v===null)return {text:'—',tone:'missing',limited:false};
 let tone='neutral';
 if(mode==='staffing'){
  if(model.target!==null)tone=v>=model.target?'good':v===0||v*2<model.target?'critical':'low';
 }else{
  const max=mode==='calls'?model.maxCalls:model.maxUnknown;
  tone=v===0?'zero':v/max<=1/3?'level1':v/max<=2/3?'level2':'level3';
 }
 return {text:mode==='calls'?String(v):v.toFixed(1),tone,limited:mode!=='calls'&&c.n<32};
}
function rj563Heatmap(host,intel){
 const panel=el('section','',host);panel.className='rj563-heatmap';
 el('h3','Weekly availability & demand heat map',panel);
 const model=rj563HeatData(intel);
 const picker=el('select','',el('label','Heat map metric',panel));picker.setAttribute('aria-label','Heat map metric');
 for(const [value,label] of [['staffing','Average initial responders'],['calls','Recorded incident demand'],['unknown','Average unknown availability']])el('option',label,picker).value=value;
 const summary=el('p','',panel);summary.className='muted';
 const legend=el('div','',panel);legend.className='rj563-legend';
 const viewport=el('div','',panel);viewport.className='rj563-heat-viewport';
 const detail=el('div','',panel);detail.className='rj563-heat-detail';detail.setAttribute('aria-live','polite');
 let selected=null;
 const format=v=>v===null?'Not recorded':v.toFixed(1);
 function showDetail(c){
  detail.replaceChildren();
  el('strong',rj563Days[c.day-1]+' · '+rj563Bands[rj563Hours.indexOf(c.hour)],detail);
  el('small',c.n?format(c.initial)+' average initial · '+format(c.unknown)+' average unknown · '+format(c.drivers)+' average qualified drivers ('+c.n+' availability readings)':'No availability observations for this time band.',detail);
  if(model.target!==null&&c.initial!==null)el('small','Current target '+model.target+' · '+(c.initial>=model.target?'average meets target':'average below target'),detail);
  if(c.calls!==null)el('small',c.calls+' recorded calls · '+c.fire+' fire · '+c.ems+' EMS (joint calls can appear in both service counts) · '+c.noResponse+' confirmed no-response',detail);
  else el('small','Recorded incident demand not available.',detail);
  if(c.turnoutN&&c.turnout!==null)el('small',c.turnout.toFixed(1)+' average recorded scene turnout across '+c.turnoutN+' calls',detail);
 }
 function paint(){
  const mode=picker.value||'staffing';panel.dataset.metric=mode;
  summary.textContent=mode==='calls'?'Recorded calls in the past 365 days, by local weekday and four-hour band. No recorded calls does not mean no risk.':
   (mode==='staffing'?'Average declared initial-response availability':'Average members with no current availability report')+' from up to 90 days of 15-minute observations. Striped cells have fewer than 32 readings; early patterns are provisional.';
  if(mode==='staffing'&&model.target===null)summary.textContent+=' Set a general staffing target to enable red/yellow/green comparisons.';
  legend.replaceChildren();
  const keys=mode==='staffing'?(model.target!==null?[['good','At/above target'],['low','Below target'],['critical','Below half / zero']]:[['neutral','Target not set']]):
   [['zero','Zero recorded'],['level1','Lower'],['level2','Medium'],['level3','Higher']];
  keys.push(['missing','No data']);if(mode!=='calls')keys.push(['limited','Limited readings']);
  for(const [tone,label] of keys){const key=el('span','',legend);key.className='rj563-key';const swatch=el('i','',key);swatch.dataset.tone=tone;swatch.setAttribute('aria-hidden','true');el('span',label,key);}
  viewport.replaceChildren();
  const table=el('table','',viewport);table.className='rj563-heat-table';table.setAttribute('aria-label','Weekly '+picker.options[picker.selectedIndex].textContent+' heat map, '+intel.zone);
  const head=el('thead','',table),tr=el('tr','',head);const dayHead=el('th','Day',tr);dayHead.scope='col';
  for(let i=0;i<6;i++){const th=el('th',rj563Short[i],tr);th.scope='col';th.title=rj563Bands[i];}
  const tbody=el('tbody','',table);
  for(let day=1;day<=7;day++){
   const row=el('tr','',tbody),name=el('th',rj563Days[day-1].slice(0,3),row);name.scope='row';
   for(const c of model.cells.filter(x=>x.day===day)){
    const td=el('td','',row),v=rj563HeatCell(c,mode,model);
    const b=button(v.text,td,()=>{selected=c;for(const x of table.querySelectorAll('button'))x.setAttribute('aria-pressed',String(x===b));showDetail(c);});
    b.className='rj563-cell';b.dataset.tone=v.tone;b.dataset.limited=String(v.limited);b.setAttribute('aria-pressed',String(selected===c));
    b.setAttribute('aria-label',rj563Days[day-1]+' '+rj563Bands[rj563Hours.indexOf(c.hour)]+': '+(v.text==='—'?'no data':v.text)+(v.limited?', limited observations':''));
   }
  }
  if(selected)showDetail(selected);else{detail.replaceChildren();el('small','Select a cell to compare staffing, unknown availability and incident demand for that time band.',detail);}
 }
 const bounds=el('small','Local time: '+intel.zone+(intel.history?.first?' · Availability records since '+rj553Time(intel.history.first,intel.zone):' · No availability samples yet'),panel);bounds.className='rj563-coverage-note';
 picker.onchange=paint;paint();
}
// RC581 — independent section menus with retained form and panel nodes.
// Navigation hides panels instead of removing their controls or unsaved drafts.
function rj581SectionMenu(parent,sections,backLabel='‹ Staffing analytics',onChange,scrollMode='page'){
 const shell=el('div','',parent);shell.className='rj581-section-shell';
 const nav=el('div','',shell);nav.className='rj-section-menu';nav.setAttribute('aria-label',scrollMode==='section'?'Choose response availability section':'Choose staffing analytics section');
 const back=button(backLabel,shell,()=>show(null));back.className='rj-section-back';back.hidden=true;
 const panels={},buttons={};let active=null;
 function show(key,move=true){
  if(key!==null&&(!panels[key]||buttons[key].hidden))return;
  active=key;nav.hidden=key!==null;back.hidden=key===null;
  for(const [id,panel] of Object.entries(panels))panel.hidden=id!==key;
  if(onChange)onChange(key);
  if(move){
   (key===null?Object.values(buttons).find(b=>!b.hidden):back)?.focus({preventScroll:true});
   if(scrollMode==='section'){
    // Keep the availability quick controls on the page; bring the selected
    // section into view below the variable-height sticky navigation.
    const top=shell.getBoundingClientRect().top,sticky=document.querySelector('.sticky-nav'),offset=Math.max(0,sticky?.getBoundingClientRect().bottom||0)+12;
    if(top<offset||top>window.innerHeight-80)window.scrollTo(0,Math.max(0,window.scrollY+top-offset));
   }else window.scrollTo(0,0);
  }
 }
 for(const [key,label,action] of sections){
  const b=button(label+' ›',nav,action||(()=>show(key)));b.dataset.rj581Section=key;buttons[key]=b;
  if(action)continue;
  const panel=el('div','',shell);panel.className='rj581-section-panel';panel.dataset.rj581Panel=key;panel.hidden=true;panels[key]=panel;
 }
 return {shell,panels,buttons,show,get active(){return active;},setAvailable(key,allowed){if(!buttons[key])return;buttons[key].hidden=!allowed;if(!allowed&&active===key)show(null,false);}};
}
function rj553RenderIntel(panels,snapshot,intel,d,incidentState){
 const now=Date.parse(snapshot.as_of),available=rj553Available(snapshot,intel,now),counts=rj552Counts(rj552Index(snapshot),snapshot.roster,now);
 const score=rj553Score(snapshot,intel),banner=el('section','',panels.index);el('h3','Documented readiness index',banner);
 el('strong',score.score===null?'Incomplete data':score.score+' / 100',banner).className='rj553-big';
 el('p','Equal-weight planning index of six recorded indicators; not a safety rating, regulatory standard or permission to respond. Unknown indicators are not treated as zero or omitted to inflate the score.',banner).className='muted';
 for(const x of score.result){const row=el('div','',banner);row.className='rj553-score-row';el('strong',x.name,row);
  el('span',x.score===null?'Not configured / no records':x.score+'% ('+x.good+'/'+x.total+')',row);
  if(x.score!==null){const bar=el('progress','',row);bar.max=100;bar.value=x.score;bar.setAttribute('aria-label',x.name);}
 }
 el('small',counts.unknown+' of '+snapshot.roster.length+' members have no current availability report. Certification score is among verified records, not all required credentials. Equipment score uses recorded condition and due dates; not a physical inspection. Turnout index is the confirmed response rate; true staffing needs remain department-specific.',banner);
 const cap=el('section','',panels.capabilities);el('h3','Declared initial-response capabilities',cap);const grid=el('div','',cap);grid.className='rj552-metrics';
 for(const k of rj553RoleKeys){const row=el('div','',grid);el('strong',String(available.filter(p=>p.roles.has(k)).length),row);el('small',rj553RoleNames[k],row);}
 el('p','Cross-trained members count once toward total staffing and once in each capability they hold. Capability counts are not crew assignments.',cap).className='muted';
 const peopleByCapability=el('details','',cap);el('summary','Who is counted by capability',peopleByCapability);
 for(const k of rj553RoleKeys){const names=[...new Map(available.filter(p=>p.roles.has(k)).map(p=>[p.user_id,p.name||'Member'])).values()].sort((a,b)=>a.localeCompare(b));el('p',rj553RoleNames[k]+': '+(names.length?names.join(', '):'No confirmed available members with this capability'),peopleByCapability);}
 el('small','EMS qualification coverage includes recognized current verified EMS credentials or approved department EMS roles. It does not establish operational clearance.',peopleByCapability);

 const units=new Map((intel.units||[]).map(u=>[u.id,{label:u.label,ids:new Set()}]));for(const c of intel.capabilities)if(c.unit_id){if(!units.has(c.unit_id))units.set(c.unit_id,{label:c.unit_label,ids:new Set()});if(available.some(p=>p.user_id===c.user_id))units.get(c.unit_id).ids.add(c.user_id);}
 if(units.size){const list=el('details','',cap);el('summary','Available drivers by in-service apparatus',list);for(const u of units.values()){const p=el('p',u.label+': '+u.ids.size+' declared available qualified driver(s)',list);if(!u.ids.size){p.className='rj553-risk';p.append(' — no confirmed driver');}}}
 const incident=el('section','',panels.incident);el('h3','Incident-type target coverage',incident);
 el('p','Minimum headcount and independent qualification requirements. Cross-trained responders can meet multiple capability minimums. This measures available qualifications, not simultaneous crew assignments or operational clearance. Each incident target is assessed independently.',incident).className='muted';
 const pts=rj553Points(snapshot,intel,24);
 const incidentMenu=rj581SectionMenu(incident,Object.entries(rj553Types),'‹ Incident types',key=>{incidentState.key=key;});
 for(const [k,label] of Object.entries(rj553Types)){
  const t=intel.targets.find(x=>x.kind===k),line=el('div','',incidentMenu.panels[k]);line.className='line';el('strong',label,line);if(!t){el('p','Target not configured',line);continue;}
  const match=rj553Match(available,t);let low=match.percent,first=null;
  for(const stamp of pts.slice(0,-1)){const m=rj553Match(rj553Available(snapshot,intel,stamp),t);if(m.percent<low)low=m.percent;if(first===null&&m.percent<100)first=stamp;}
  el('p',match.met===match.total?'All minimum requirements met':(match.total-match.met)+' of '+match.total+' minimum requirements below target',line).className=match.met===match.total?'':'rj553-risk';
  el('small','Next 24h: lowest individual target attainment '+low+'%',line);
  for(const r of match.requirements){const detail=el('small',r.label+': '+r.actual+' / '+r.required+' available',line);detail.style.display='block';if(r.actual<r.required)detail.className='rj553-risk';}
  const gaps=Object.entries(match.missing).map(([role,n])=>n+' '+(role==='personnel'?'additional distinct responder(s)':rj553RoleNames[role]));
  if(gaps.length)el('p','Below minimum: '+gaps.join(', '),line).className='rj553-risk';
  if(first!==null)el('small','Coverage watch: potential shortfall beginning '+rj553Time(first,intel.zone),line).className='rj553-risk';
 }
 if(incidentState.key)incidentMenu.show(incidentState.key,false);
 rj563Heatmap(panels.heatmap,intel);
 const forecast=el('section','',panels.forecast);el('h3','Historical demand vs upcoming coverage',forecast);
 const map=new Map((intel.demand||[]).map(x=>[x.day+':'+x.hour,x]));const hm=new Map((intel.history?.bins||[]).map(x=>[x.day+':'+x.hour,x]));
 const goal=intel.targets.find(x=>x.kind==='general');
 el('p','Past 365 days of recorded incidents, grouped by weekday and four-hour local-time band ('+intel.zone+'). Past volume is context, not a prediction that an incident will occur. Availability history begins when this update is installed; no past availability is inferred.',forecast).className='muted';
 const bands=new Map();
 for(const t of pts.slice(0,-1)){const key=rj553Bin(t,intel.zone),time=rj553LocalDay(t,intel.zone)+':'+key;const p=rj553Available(snapshot,intel,t),c=rj552Counts(rj552Index(snapshot),snapshot.roster,t),h=map.get(key);if(!bands.has(time))bands.set(time,{at:t,key,min:p.length,maxUnknown:c.unknown,h});const b=bands.get(time);b.min=Math.min(b.min,p.length);b.maxUnknown=Math.max(b.maxUnknown,c.unknown);}
 for(const b of bands.values()){
  const row=el('div','',forecast);row.className='line';el('strong',rj553Time(b.at,intel.zone)+' · local time band',row);
  el('p',b.min+' minimum confirmed initial · '+b.maxUnknown+' max unknown'+(goal?' · target '+goal.personnel:''),row);
  if(goal&&b.min<goal.personnel)el('small','Staffing risk — below recorded target',row).className='rj553-risk';
  el('small',b.h?b.h.calls+' historical calls · '+b.h.no_response+' confirmed no-response · '+(b.h.turnout_n?Number(b.h.avg_turnout).toFixed(1)+' average recorded scene turnout (n='+b.h.turnout_n+')':'No recorded scene turnout'):'No calls recorded in this historical band',row);
  const hist=hm.get(b.key);if(hist)el('small','Availability observations: '+hist.n+' · average confirmed initial '+Number(hist.initial).toFixed(1)+' · average unknown '+Number(hist.unknown).toFixed(1),row);
 }
 const trend=intel.turnout?.weekend;
 if(trend){const n=Number(trend.recent_n),prior=Number(trend.prior_n),recent=Number(trend.recent_avg),past=Number(trend.prior_avg);
  const row=el('div','',forecast);row.className='line';el('strong','Weekend scene turnout trend',row);
  if(n>=5&&prior>=5&&past>0){const change=Math.round((recent/past-1)*100);el('p',recent.toFixed(1)+' recent vs '+past.toFixed(1)+' prior average responders per call ('+n+' vs '+prior+' recorded calls)',row);el('p',(change>0?'+':'')+change+'% change over successive 90-day periods',row).className=change<=-20?'rj553-risk':'muted';}
  else el('p','Insufficient comparable records (at least 5 calls with scene attendance in each 90-day period).',row);
 }
 el('p',intel.history?.samples?intel.history.samples+' aggregate availability observations since '+rj552Time(intel.history.first)+' (last '+rj552Time(intel.history.last)+')':'No availability observations yet. Scheduled sampling starts after SQL installation.',forecast);
}
// RC577 — keep each staffing target's inputs, feedback and save state independent.
function rj553TargetEditor(host,d,targets,onChanged){
 const details=el('div','',host);details.className='rj577-targets';el('h3','Configure department staffing targets',details);
 el('p','Set the minimum number of individual responders and the minimum qualified people in each category. Cross-trained members may count in multiple categories, so the category totals can exceed the headcount. Enter 0 for a category not required. Each individual category must be no greater than the headcount target.',details);
 const actor=user?.id;
 const valid=()=>details.isConnected&&current===d&&user?.id===actor&&page==='intelligence'&&members.some(m=>m.department_id===d&&m.status==='active'&&m.role==='admin');
 const targetMenu=rj581SectionMenu(details,Object.entries(rj553Types),'‹ Staffing target types');
 for(const [k,label] of Object.entries(rj553Types)){
  const row=el('section','',targetMenu.panels[k]);row.className='rj577-target';row.dataset.targetKind=k;el('h4',label,row);
  let saved=targets.find(x=>x.kind===k)||null,busy=false;
  const inputs={};
  const status=el('p',saved?'Current saved target: '+saved.personnel+' initial responders.':'No target saved.',row);status.className='rj577-target-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const setStatus=(message,tone='neutral')=>{status.textContent=message;status.dataset.tone=tone;};
  for(const [key,name] of [['personnel','Minimum distinct initial responders'],...rj553RoleKeys.map(x=>[x,rj553RoleNames[x]+' (minimum)'])]){
   const i=personnelField(row,name,'','number');i.value=String(saved?.[key]??(key==='personnel'?'':0));i.min=key==='personnel'?1:0;i.max=100;i.step=1;i.inputMode='numeric';inputs[key]=i;
   i.addEventListener('input',()=>{if(!busy)setStatus('Unsaved changes.');});
  }
  const actions=el('div','',row);actions.className='rj577-target-actions';
  const save=button('Save '+label+' target',actions,async()=>{
   if(!valid()||busy)return;
   const p=Object.fromEntries(Object.entries(inputs).map(([key,i])=>[key,i.value.trim()===''&&key==='personnel'?NaN:Number(i.value)]));
   if(!Number.isInteger(p.personnel)||p.personnel<1||p.personnel>100){setStatus('Enter a total of 1–100 whole responders.','error');inputs.personnel.focus();return;}
   const bad=rj553RoleKeys.find(key=>!Number.isInteger(p[key])||p[key]<0||p[key]>100);
   if(bad){setStatus('Enter a whole number from 0–100 for '+rj553RoleNames[bad]+'.','error');inputs[bad].focus();return;}
   const above=rj553RoleKeys.find(key=>p[key]>p.personnel);
   if(above){setStatus(rj553RoleNames[above]+' minimum cannot exceed the '+p.personnel+' individual responder target. Cross-trained categories may overlap.','error');inputs[above].focus();return;}
   await persist(p);
  });
  const remove=button('Clear target',actions,async()=>{
   if(!valid()||busy||!saved||!confirm('Clear '+label+' planning target?'))return;
   await persist(null);
  });remove.className='secondary';remove.hidden=!saved;
  async function persist(p){
   busy=true;save.disabled=true;remove.disabled=true;for(const i of Object.values(inputs))i.disabled=true;setStatus(p?'Saving '+label+'…':'Clearing '+label+'…');
   try{
    await query(db.rpc('rj553_target_set',{d,k,p}));
    if(!valid())return;
    saved=p;remove.hidden=!saved;
    for(const [key,i] of Object.entries(inputs))i.value=String(p?.[key]??(key==='personnel'?'':0));
    setStatus(p?label+' target saved: '+p.personnel+' initial responders.':label+' target cleared.','success');
    if(k==='general')void rj552Fetch(true);
    // Refresh only the read-only summaries. Do not rebuild or close this editor.
    if(onChanged)void onChanged();
   }catch(e){if(valid())setStatus('Could not '+(p?'save':'clear')+' '+label+': '+(e.message||String(e)),'error');}
   finally{busy=false;save.disabled=false;remove.disabled=false;for(const i of Object.values(inputs))i.disabled=false;}
  }
 }
}
async function rj553Load(d){
 const host=clear('rj553Body'),actor=user?.id;
 const toolbar=el('div','',host);toolbar.className='rj552-toolbar';button('‹ Dashboard',toolbar,()=>{page='home';view();window.scrollTo(0,0);}).className='secondary';
 const refresh=button('Refresh',toolbar,()=>refreshResults());refresh.className='secondary';
 const status=el('small','Loading readiness intelligence…',host);status.setAttribute('role','status');
 const sections=[['index','Readiness index'],['capabilities','Response capabilities'],['incident','Incident-type coverage'],['heatmap','Weekly heat map'],['forecast','Historical demand & forecast']];
 if(can(d,'training'))sections.push(['development','Member development']);
 const admin=members.some(m=>m.department_id===d&&m.status==='active'&&m.role==='admin');if(admin)sections.push(['targets','Configure staffing targets']);
 const menu=rj581SectionMenu(host,sections);menu.shell.hidden=true;
 const panels=menu.panels,readOnly=['index','capabilities','incident','heatmap','forecast'],incidentState={key:null};
 if(panels.development)menu.setAvailable('development',false);
 const valid=()=>current===d&&user?.id===actor&&page==='intelligence'&&menu.shell.isConnected&&rj553Allowed(d);
 let editorBuilt=false,seq=0;
 async function refreshResults(){
  const token=++seq;refresh.disabled=true;status.textContent='Refreshing readiness intelligence…';
  try{
   const [snapshot,intel]=await Promise.all([query(db.rpc('rj552_snapshot',{d})),query(db.rpc('rj553_intel',{d}))]);
   if(!valid()||token!==seq)return;
   if(!editorBuilt&&panels.targets){rj553TargetEditor(panels.targets,d,intel.targets,refreshResults);editorBuilt=true;}
   for(const key of readOnly)panels[key].replaceChildren();
   rj553RenderIntel(panels,snapshot,intel,d,incidentState);
   status.textContent='Snapshot '+rj552Time(snapshot.as_of)+' · refresh for current data';menu.shell.hidden=false;
   if(panels.development){
    panels.development.replaceChildren();
    // The optional summary keeps its own existing module and officer checks.
    const development=el('div','',panels.development);
    void (async()=>{
     await rj576ReadinessSummary(development,d,()=>valid()&&token===seq);
     if(!valid()||token!==seq)return;
     menu.setAvailable('development',development.childElementCount>0);
     const detail=development.querySelector('details');if(detail)detail.open=true;
    })();
   }
  }catch(e){if(valid()&&token===seq){
   status.textContent='Readiness intelligence unavailable: '+(e.message||String(e));
   // Do not leave stale analytics displayed after a failed refresh.
   for(const key of readOnly){panels[key].replaceChildren();el('p','Readiness results unavailable. Select Refresh to retry.',panels[key]).className='rj553-risk';}
   if(panels.development){panels.development.replaceChildren();menu.setAvailable('development',false);}
   if(!editorBuilt&&panels.targets)menu.setAvailable('targets',false);
  }}finally{if(token===seq)refresh.disabled=false;}
  if(valid()&&editorBuilt&&panels.targets)menu.setAvailable('targets',true);
 }
 await refreshResults();
}

// RC552 — availability is a self-report, not dispatch authorization.
const rj552Labels={available:'Available',unavailable:'Unavailable',delayed:'Delayed response',work:'Responding from work',home:'Responding from home',standby:'On call / standby',unknown:'Unknown'};
const rj552Statuses=['available','home','work','delayed','standby','unavailable'];
const rj552Initial=new Set(['available','home','work']);
let rj552Request=0,rj552Pending=false,rj552Mutation=false,rj552Data=null;
function rj552Allowed(d){return !!user&&!!d&&members.some(m=>m.department_id===d&&rj520Active(m,depts));}
function rj552Key(){return (user?.id||'')+':'+(current||'');}
function rj552InScope(key){return !rj520Leaving&&rj552Allowed(current)&&rj552Key()===key;}
function rj552Time(t){return new Date(t).toLocaleString(undefined,{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});}
function rj552LocalInput(t){const d=new Date(t);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);}
function rj552Index(data){
 const current=new Map(),plans=new Map();
 for(const row of data.current||[])current.set(row.user_id,row);
 for(const row of data.plans||[]){if(!plans.has(row.user_id))plans.set(row.user_id,[]);plans.get(row.user_id).push(row);}
 return {current,plans};
}
function rj552Effective(index,u,t){
 const inside=w=>w&&Date.parse(w.starts_at)<=t&&t<Date.parse(w.ends_at);
 const live=index.current.get(u);if(inside(live))return {...live,source:'Updated now'};
 const plan=(index.plans.get(u)||[]).find(inside);if(plan)return {...plan,source:'Planned'};
 return {status:'unknown',source:'No current report'};
}
function rj552Counts(index,roster,t){
 const c={initial:0,available:0,home:0,work:0,delayed:0,standby:0,unavailable:0,unknown:0};
 for(const m of roster){const s=rj552Effective(index,m.user_id,t).status;c[s]++;if(rj552Initial.has(s))c.initial++;}
 return c;
}
function rj552Forecast(data,hours){
 const start=Date.parse(data.as_of),end=start+hours*3600000,index=rj552Index(data),points=new Set([start,end]);
 for(const w of [...(data.current||[]),...(data.plans||[])])for(const raw of [w.starts_at,w.ends_at]){const t=Date.parse(raw);if(t>start&&t<end)points.add(t);}
 const sorted=[...points].sort((a,b)=>a-b),rows=[];
 for(let i=0;i<sorted.length-1;i++){
  const a=sorted[i],b=sorted[i+1],c=rj552Counts(index,data.roster||[],a);
  const key=[c.initial,c.delayed,c.standby,c.unavailable,c.unknown].join(':');
  if(rows.at(-1)?.key===key)rows.at(-1).end=b;
  else rows.push({start:a,end:b,c,key});
 }
 return rows;
}
function rj552Quick(host,scope){
 const wrapBox=el('div','',host);wrapBox.className='rj552-quick';
 const own=el('p','Checking your status…',wrapBox);own.dataset.rj552Own='1';own.setAttribute('role','status');
 const row=el('div','',wrapBox);row.className='rj552-duration';
 const label=el('label','Set status for',row),dur=el('select','',label);dur.setAttribute('aria-label','Status duration');
 for(const n of [1,2,4,8,12,24])el('option',n+' '+(n===1?'hour':'hours'),dur).value=String(n);dur.value='4';
 const grid=el('div','',wrapBox);grid.className='rj552-choices';
 for(const s of rj552Statuses){const b=button(rj552Labels[s],grid,()=>rj552Mutate(scope,()=>query(db.rpc('rj552_set',{d:current,s,h:Number(dur.value)}))));b.dataset.rj552Status=s;b.setAttribute('aria-pressed','false');}
 const clearB=button('Clear current status',wrapBox,()=>rj552Mutate(scope,()=>query(db.rpc('rj552_clear',{d:current}))));clearB.className='secondary';clearB.dataset.rj552Clear='1';
 el('small','Standby is for backup, not initial response. Status expires automatically.',wrapBox);
}
function rj552Metrics(host,c,total){
 host.replaceChildren();
 const grid=el('div','',host);grid.className='rj552-metrics';
 const compact=host.hasAttribute('data-rj556-compact');
 for(const [k,label,short] of [['initial','Initial response','Initial'],['delayed','Delayed','Delayed'],['standby','Standby / backup','Standby'],['unavailable','Unavailable','Unavailable'],['unknown','Unknown','Unknown']]){
  const x=el('div','',grid);x.dataset.state=k;el('strong',c?String(c[k]):'—',x);el('small',compact?short:label,x);
 }
 if(!compact&&c)el('small',total+' active members · Initial response: '+c.available+' available, '+c.home+' home, '+c.work+' work.',host);
}
function rj552SetError(root,msg){
 rj554Unknown(root,msg.startsWith('Checking')?'Checking staffing…':'Staffing status unavailable');
 for(const n of root.querySelectorAll('[data-rj552-sync]'))n.textContent=msg;
 for(const n of root.querySelectorAll('[data-rj552-own]'))n.textContent='My status: unavailable — retry';
 for(const n of root.querySelectorAll('[data-rj552-metrics]'))rj552Metrics(n,null,0);
 for(const n of root.querySelectorAll('[data-rj552-roster]')){n.replaceChildren();el('p',msg,n).className='muted';}
 for(const n of root.querySelectorAll('[data-rj552-forecast],[data-rj552-plans]'))n.replaceChildren();
 for(const b of root.querySelectorAll('[data-rj552-status]'))b.setAttribute('aria-pressed','false');
}
// RC557: grouped, always-visible department roster; never infer availability.
function rj557RosterGroups(roster,index,t){
 const order=['available','home','work','delayed','standby','unavailable','unknown'];
 const buckets=new Map(order.map(k=>[k,[]]));
 for(const m of roster){const state=rj552Effective(index,m.user_id,t);(buckets.get(state.status)||buckets.get('unknown')).push({...m,state});}
 return order.map(k=>({status:k,members:buckets.get(k).sort((a,b)=>String(a.name||'Member').localeCompare(String(b.name||'Member')))})).filter(g=>g.members.length);
}
function rj557RenderRoster(list,roster,index,t,actor){
 list.replaceChildren();
 const groups=rj557RosterGroups(roster,index,t);
 for(const g of groups){
  const row=el('div','',list);row.className='rj557-roster-group';row.dataset.state=g.status;
  const label=el('strong',rj552Labels[g.status]+' ('+g.members.length+')',row);label.className='rj557-group-label';
  const names=el('div','',row);names.className='rj557-member-names';
  for(const m of g.members){const name=el('span',(m.name||'Member')+(m.user_id===actor?' (you)':'')+(m.state.source==='Planned'?' · planned':''),names);
   if(m.state.ends_at)name.title='Until '+rj552Time(m.state.ends_at);
  }
 }
 if(!groups.length)el('p','No active members.',list).className='muted';
}
function rj552Paint(data){
 const t=Date.parse(data.as_of),index=rj552Index(data),roster=data.roster||[],counts=rj552Counts(index,roster,t),own=rj552Effective(index,user.id,t);
 rj554Indicator($('goResponseAvailability').parentElement,counts,data);
 for(const root of [$('rj552Home'),$('rj552Page')]){
  if(root.hidden||root.dataset.scope!==rj552Key())continue;
  rj554Indicator(root,counts,data);
  for(const n of root.querySelectorAll('[data-rj552-sync]'))n.textContent=root.id==='rj552Home'?'Updated '+new Date(t).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})+' · 15s refresh':'Updated '+rj552Time(t)+' · refreshes every 15 seconds';
  for(const n of root.querySelectorAll('[data-rj552-own]'))n.textContent='My status: '+rj552Labels[own.status]+(own.ends_at?' · until '+rj552Time(own.ends_at)+' ('+own.source.toLowerCase()+')':'');
  for(const b of root.querySelectorAll('[data-rj552-status]'))b.setAttribute('aria-pressed',String(b.dataset.rj552Status===own.status));
  for(const n of root.querySelectorAll('[data-rj552-metrics]'))rj552Metrics(n,counts,roster.length);
  const list=root.querySelector('[data-rj552-roster]');
  if(list&&list.hasAttribute('data-rj557-grouped'))rj557RenderRoster(list,roster,index,t,user.id);
  else if(list){
   list.replaceChildren();
   const order=['available','home','work','delayed','standby','unavailable','unknown'];
   const rows=roster.map(m=>({...m,state:rj552Effective(index,m.user_id,t)})).sort((a,b)=>order.indexOf(a.state.status)-order.indexOf(b.state.status)||a.name.localeCompare(b.name));
   for(const x of rows){
    const line=el('div','',list);line.className='rj552-member';
    const name=el('div','',line);el('strong',x.name+(x.user_id===user.id?' (you)':''),name);
    if(x.state.ends_at)el('small',(x.state.source==='Planned'?'Planned · ':'')+'Until '+rj552Time(x.state.ends_at),name);
    const state=el('span',rj552Labels[x.state.status],line);state.className='rj552-pill';state.dataset.state=x.state.status;
   }
   if(!rows.length)el('p','No active members.',list);
  }
  if(root.querySelector('[data-rj552-forecast]'))rj552RenderForecast(root,data);
  const ownPlans=root.querySelector('[data-rj552-plans]');
  if(ownPlans){
   ownPlans.replaceChildren();
   const rows=(data.plans||[]).filter(p=>p.user_id===user.id);
   for(const p of rows){
    const line=el('div','',ownPlans);line.className='line';
    el('strong',rj552Labels[p.status],line);el('p',rj552Time(p.starts_at)+' – '+rj552Time(p.ends_at),line);
    button('Remove window',line,async()=>{if(!confirm('Remove this planned availability window?'))return;await rj552Mutate(root.dataset.scope,()=>query(db.rpc('rj552_delete_plan',{d:current,i:p.id})));}).className='secondary';
   }
   if(!rows.length)el('p','No upcoming windows.',ownPlans);
  }
 }
}
function rj552RenderForecast(root,data){
 const host=root.querySelector('[data-rj552-forecast]');if(!host)return;
 const hours=Number(root.querySelector('[data-rj552-horizon]').value)||24;
 const rows=rj552Forecast(data,hours);host.replaceChildren();
 for(const r of rows.slice(0,150)){
  const line=el('div','',host);line.className='rj552-forecast-row';
  el('strong',rj552Time(r.start)+' – '+rj552Time(r.end),line);
  const c=r.c;const bar=el('div','',line);bar.className='rj552-forecast-bar';bar.setAttribute('aria-label',c.initial+' initial, '+c.delayed+' delayed, '+c.standby+' standby, '+c.unavailable+' unavailable, '+c.unknown+' unknown');
  for(const k of ['initial','delayed','standby','unavailable','unknown'])if(c[k]){const seg=el('span','',bar);seg.dataset.state=k;seg.style.flex=String(c[k]);}
  el('small',c.initial+' initial · '+c.delayed+' delayed · '+c.standby+' standby · '+c.unavailable+' unavailable · '+c.unknown+' unknown',line);
 }
 if(rows.length>150)el('p','More forecast windows exist. Select a shorter time range to view all.',host);
 if(!rows.length)el('p','No forecast available.',host);
}
async function rj552Fetch(force=false){
 const key=rj552Key();if(!rj552InScope(key)||document.hidden)return;
 if(rj552Pending&&!force)return;const d=current,seq=++rj552Request;rj552Pending=true;
 try{
  let data;
  try{data=await query(db.rpc('rj554_snapshot',{d}));}
  catch(e){
   // During a staggered UI/SQL rollout, keep the established availability
   // screen usable, but never show a green or red state using guessed targets.
   data={...await query(db.rpc('rj552_snapshot',{d})),general_target_unavailable:true};
  }
  if(seq!==rj552Request||!rj552InScope(key))return;
  rj552Data={key,data,received_at:Date.now()};rj552Paint(data);
 }catch(e){
  if(seq===rj552Request&&rj552InScope(key)){
   rj552Data=null;rj554Unknown($('goResponseAvailability').parentElement,'Staffing unavailable');
   const code=typeof e?.code==='string'&&/^[A-Z0-9]{3,12}$/.test(e.code)?' ('+e.code+')':'';
   const message=/PGRST202|42883/.test(e?.code||'')?'Availability database function missing — check the RC552 SQL migration.':'Availability unavailable — refresh and check the database connection.';
   for(const root of [$('rj552Home'),$('rj552Page')])if(!root.hidden)rj552SetError(root,message+code);
   console.warn('Response availability update failed:',e);
  }
 }finally{if(seq===rj552Request)rj552Pending=false;}
}
async function rj552Mutate(key,fn){
 if(!rj552InScope(key)||rj552Mutation)return;
 rj552Mutation=true;
 const buttons=[...document.querySelectorAll('#rj552Home [data-rj552-status],#rj552Page [data-rj552-status],#rj552Home [data-rj552-clear],#rj552Page [data-rj552-clear]')];for(const b of buttons)b.disabled=true;
 try{await fn();if(rj552InScope(key)){notice('Availability saved.');await rj552Fetch(true);}}
 catch(e){if(rj552InScope(key))notice(e.message||String(e));}
 finally{rj552Mutation=false;for(const b of buttons)b.disabled=false;}
}
// RC554 — headline staffing status is a count of declared initial responders,
// not the full readiness index or a dispatch decision.
function rj554Staffing(count,target){
 const n=Number(count),g=Number(target);
 if(!Number.isInteger(n)||n<0)return {state:'unknown',label:'Status unavailable'};
 if(!Number.isInteger(g)||g<1)return {state:'unknown',label:n+' confirmed · target not set'};
 const state=n>=g?'good':n*2<g||n===0?'critical':'low';
 return {state,label:n+'/'+g+' confirmed · '+({good:'Good',low:'Low',critical:'Critical'})[state]};
}
function rj554Indicator(root,counts,data){
 const b=root.querySelector('[data-rj554-launch]');if(!b)return;
 const status=data.general_target_unavailable?{state:'unknown',label:counts.initial+' confirmed · target unavailable'}:rj554Staffing(counts.initial,data.general_target);
 b.dataset.staffing=status.state;
 const line=b.querySelector('[data-rj554-label]');
 // The top-menu label stays legible at small widths. Full staffing counts
 // are directly below it on the dashboard; station status wording is unchanged.
 let label=status.label;
 if(b.id==='goResponseAvailability'){
  const target=Number(data.general_target);
  if(data.general_target_unavailable)label=counts.initial+' initial · target unavailable';
  else if(!Number.isInteger(target)||target<1)label=counts.initial+' initial · no target';
  else label=counts.initial+'/'+target+' · '+({good:'Good',low:'Low',critical:'Critical',unknown:'Unknown'})[status.state];
 }
 if(line.textContent!==label)line.textContent=label;
}
function rj554Unknown(root,msg='Checking staffing…'){
 const b=root.querySelector('[data-rj554-launch]');if(!b)return;
 b.dataset.staffing='unknown';const line=b.querySelector('[data-rj554-label]');if(line.textContent!==msg)line.textContent=msg;
}
function rj552BuildHome(root,scope){
 root.replaceChildren();root.dataset.scope=scope;
 const strip=el('div','',root);strip.className='rj556-staffing-strip';
 const heading=el('h3','Department staffing',strip);heading.className='rj556-staffing-title';
 const metrics=el('div','',strip);metrics.dataset.rj552Metrics='1';metrics.dataset.rj556Compact='1';rj552Metrics(metrics,null,0);
 const headingRow=el('div','',strip);headingRow.className='rj557-roster-heading';
 el('h3','Member availability',headingRow);const sync=el('small','Checking staffing…',headingRow);sync.dataset.rj552Sync='1';
 const roster=el('div','',strip);roster.className='rj557-roster';roster.dataset.rj552Roster='1';roster.dataset.rj557Grouped='1';
 el('p','Checking member availability…',roster).className='muted';
 el('small','Declared availability only · not incident acknowledgments.',strip).className='rj557-roster-note';


}
// RC562 account-level reminder settings. Phone delivery always uses the
// member's existing opt-in Web Push registrations.
function rj562ReminderPanel(root,scope){
 const panel=el('details','',root);el('summary','Availability reminders',panel);
 const host=el('div','',panel);let seq=0;
 const valid=token=>host.isConnected&&panel.open&&scope===rj552Key()&&page==='availability'&&token===seq;
 async function load(){
  const token=++seq;host.replaceChildren();el('p','Checking reminder settings…',host);
  try{
   const prefs=await query(db.rpc('rj562_get'));if(!valid(token))return;
   host.replaceChildren();
   function check(label,value){const row=el('label','',host);const input=el('input','',row);input.type='checkbox';input.checked=!!value;row.append(document.createTextNode(' '+label));return input;}
   const daily=check('Daily push reminder',prefs.daily_enabled);
   const expiry=check('Remind me when my availability period ends',prefs.expiry_enabled);
   const t=personnelField(host,'Daily reminder time',prefs.daily_time,'time');t.required=true;
   const z=personnelField(host,'Time zone',prefs.zone);z.required=true;
   el('small','Applies to all your departments and registered notification devices.',host);
   el('p',Number(prefs.devices)>0?'Phone notifications registered on '+prefs.devices+' device(s). Delivery depends on device settings.':'No phone notification device registered. Enable push notifications to receive reminders.',host).className=Number(prefs.devices)>0?'muted':'rj553-risk';
   button('Save reminder settings',host,async()=>{
    if(!valid(token))return;if(!t.value||!z.value.trim())throw Error('Select a reminder time and time zone.');
    await query(db.rpc('rj562_set',{daily:daily.checked,expiry:expiry.checked,t:t.value,z:z.value.trim()}));
    if(valid(token)){notice('Availability reminder settings saved.');await load();}
   });
   button('Phone notification settings',host,rj549OpenPushSettings).className='secondary';
  }catch(e){if(valid(token)){host.replaceChildren();el('p','Reminder settings unavailable — check RC562 SQL or retry.',host);button('Retry',host,load).className='secondary';}}
 }
 panel.addEventListener('toggle',()=>{if(panel.open)void load();else{seq++;host.replaceChildren();}});
 return panel;
}
// RC582 — keep quick status controls visible, group the rest into separate screens.
const rj582AvailabilityMenus=new WeakMap();
function rj552BuildPage(root,scope){
 root.replaceChildren();root.dataset.scope=scope;
 const toolbar=el('div','',root);toolbar.className='rj558-page-toolbar';
 el('h2','Response Availability',toolbar);
 button('Refresh',toolbar,()=>rj552Fetch(true)).className='secondary';
 const quick=el('div','',root);quick.className='rj558-my-status';el('h3','Update my availability',quick);rj552Quick(quick,scope);
 const sync=el('small','Checking department availability…',root);sync.dataset.rj552Sync='1';sync.setAttribute('role','status');
 const sections=[['staff','Department staffing'],['roster','Live member availability'],['forecast','Coverage forecast'],['plan','Plan my availability'],['windows','My upcoming windows'],['reminders','Availability reminders']];
 if(rj553Allowed(current))sections.push(['analytics','Readiness Intelligence',()=>rj553Open(current)]);
 sections.push(['how','How availability is calculated']);
 let reminder=null;
 const menu=rj581SectionMenu(root,sections,'‹ Response availability sections',key=>{if(key==='reminders'&&reminder&&!reminder.open)reminder.open=true;},'section');
 menu.shell.classList.add('rj582-availability-menu');rj582AvailabilityMenus.set(root,menu);
 const panels=menu.panels;
 const staff=el('section','',panels.staff);staff.className='rj556-staffing-page';el('h3','Department staffing',staff);
 const metrics=el('div','',staff);metrics.dataset.rj552Metrics='1';rj552Metrics(metrics,null,0);
 el('small','Declared availability only · not incident acknowledgments.',staff);
 const roster=el('section','',panels.roster);roster.className='rj556-staffing-page';el('h3','Live member availability',roster);const list=el('div','',roster);list.dataset.rj552Roster='1';el('p','Checking staffing…',list).className='muted';
 const forecast=el('section','',panels.forecast);el('h3','Coverage forecast',forecast);
 el('p','Based only on current status until it expires and planned windows. A manual status takes priority until cleared or expired. Times shown in this device’s local time.',forecast).className='muted';
 const select=el('select','',el('label','Forecast range',forecast));select.dataset.rj552Horizon='1';for(const [h,l] of [[24,'Next 24 hours'],[72,'Next 3 days'],[168,'Next 7 days']])el('option',l,select).value=String(h);
 const fh=el('div','',forecast);fh.dataset.rj552Forecast='1';select.onchange=()=>{if(rj552Data?.key===scope&&Date.now()-Date.parse(rj552Data.data.as_of)<30000)rj552RenderForecast(root,rj552Data.data);else void rj552Fetch(true);};
 const plan=el('section','',panels.plan);el('h3','Plan my availability',plan);el('p','Add future windows up to 30 days ahead. Windows may not overlap. Unreported time remains unknown.',plan).className='muted';
 const state=el('select','',el('label','Planned status',plan));for(const k of rj552Statuses)el('option',rj552Labels[k],state).value=k;
 const now=new Date();const a=personnelField(plan,'Starts',rj552LocalInput(now.getTime()+3600000),'datetime-local'),b=personnelField(plan,'Ends',rj552LocalInput(now.getTime()+5*3600000),'datetime-local');
 button('Save availability window',plan,async()=>{
  const start=new Date(a.value),end=new Date(b.value);if(!Number.isFinite(+start)||!Number.isFinite(+end)||end<=start)throw Error('Enter a valid start and end time.');
  await rj552Mutate(scope,()=>query(db.rpc('rj552_add_plan',{d:current,s:state.value,a:start.toISOString(),b:end.toISOString()})));
 });
 const windows=el('section','',panels.windows);el('h3','My upcoming windows',windows);const ow=el('div','',windows);ow.dataset.rj552Plans='1';
 reminder=rj562ReminderPanel(panels.reminders,scope);
 const note=el('section','',panels.how);el('h3','How availability is calculated',note);
 el('p','Declared availability is not a dispatch assignment or guarantee of response. Unknown means no valid report. Standby is for additional calls, not initial response. Menu colors reflect the general staffing target: green at target, yellow below target, red below half or zero confirmed, and gray if the target or current data is unavailable.',note).className='muted';

}
function rj552View(){
 const allowed=rj552Allowed(current),home=$('rj552Home'),full=$('rj552Page'),scope=rj552Key(),nav=$('goResponseAvailability');
 nav.hidden=!allowed;if(!allowed||nav.dataset.scope!==scope){++rj552Request;rj552Pending=false;rj552Data=null;nav.dataset.scope=allowed?scope:'';rj554Unknown(nav.parentElement,'Checking staffing…');}
 home.hidden=!allowed||page!=='home';full.hidden=!allowed||page!=='availability';
 for(const root of [home,full])if(root.dataset.scope&&(!allowed||root.dataset.scope!==scope)){root.replaceChildren();delete root.dataset.scope;}
 if(!home.hidden&&home.dataset.scope!==scope)rj552BuildHome(home,scope);
 if(!full.hidden&&full.dataset.scope!==scope)rj552BuildPage(full,scope);
 if(!allowed){++rj552Request;rj552Pending=false;rj552Data=null;return;}
 if(rj552Data?.key===scope&&Date.now()-rj552Data.received_at<30000)rj552Paint(rj552Data.data);
 else{rj554Unknown(nav.parentElement,'Checking staffing…');for(const root of [home,full])if(!root.hidden)rj552SetError(root,'Checking availability…');}
 void rj552Fetch();
}
function rj552Open(){if(!rj552Allowed(current))return;page='availability';view();rj582AvailabilityMenus.get($('rj552Page'))?.show(null,false);window.scrollTo(0,0);}
$('goResponseAvailability').onclick=wrap(rj552Open);
if('serviceWorker' in navigator&&!location.hash.startsWith('#station='))navigator.serviceWorker.addEventListener('message',e=>{
 if(e.data?.type!=='rj562_availability_reminder'||!rj552Allowed(current)||rj520Leaving)return;
 if(['home','availability'].includes(page))rj552Open();
 else notice('Availability reminder — open Response Availability to update your status.');
});
setInterval(()=>{if(!document.hidden&&rj552Allowed(current))void rj552Fetch();},15000);
// If a request stalls or the network drops, a previous green count cannot
// remain on screen as though it were live.
function rj554CheckFreshness(){
 if(!rj552Allowed(current))return;
 if(rj552Data?.key===rj552Key()&&Date.now()-rj552Data.received_at>=30000){
  rj552Data=null;rj554Unknown($('goResponseAvailability').parentElement,'Staffing out of date');
  for(const root of [$('rj552Home'),$('rj552Page')])if(root&&!root.hidden){rj552SetError(root,'Staffing data out of date — refresh to retry.');rj554Unknown(root,'Staffing data out of date');}
 }
}
setInterval(rj554CheckFreshness,5000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&rj552Allowed(current)){rj554CheckFreshness();void rj552Fetch(true);}});

// RC551 — explicit My ReadyJake directory; private, required contact profile.
var rj551ContactComplete=false;
var rj551CheckSequence=0;
function rj551SetContactStatus(complete,unavailable=false){
 rj551ContactComplete=complete;
 $('rj551ContactReminder').hidden=complete;
 $('rj551ContactBadge').hidden=complete;
 $('rj551ContactReminderText').textContent=unavailable?'Contact profile status is unavailable. Open My profile to retry.':'Complete your required contact and emergency contact information.';
 if(page==='profile')renderMemberSetup();
}
async function rj551CheckContact(){
 if(!user||rj520Leaving)return;const actor=user.id,seq=++rj551CheckSequence;
 try{const data=await query(db.rpc('rj551_my_contact'));if(user?.id===actor&&seq===rj551CheckSequence&&!rj520Leaving)rj551SetContactStatus(!!data);}
 catch{if(user?.id===actor&&seq===rj551CheckSequence&&!rj520Leaving)rj551SetContactStatus(false,true);}
}
function rj551Select(key){
 if(!['','contact','training','push','account','departments','register'].includes(key))return;
 $('personal').dataset.rj551View=key;
 if(key==='training')void personalTraining();
 if(key==='contact')void rj551LoadContact();
 if(key==='push')void updatePushUI();
}
function rj551OpenContact(){
 page='profile';view();rj551Select('contact');$('personal').scrollIntoView({block:'start'});
}
function rj551BindDirectory(){
 for(const b of $('rj551Directory').querySelectorAll('[data-rj551-open]'))b.onclick=()=>{rj551Select(b.dataset.rj551Open);$('rj551Back').focus({preventScroll:true});$('personal').scrollIntoView({block:'start'});};
 $('rj551Back').onclick=()=>{rj551Select('');$('rj551Directory').querySelector('button')?.focus({preventScroll:true});$('personal').scrollIntoView({block:'start'});};
 $('rj551ContactJump').onclick=rj551OpenContact;
}
async function rj551LoadContact(){
 if(!user||rj520Leaving)return;
 const actor=user.id,box=clear('rj551ContactBody'),form=el('div','',box);
 const live=()=>form.isConnected&&!rj520Leaving&&user?.id===actor;
 el('p','Loading your contact profile…',form);
 try{
  const data=await query(db.rpc('rj551_my_contact'));if(!live())return;
  ++rj551CheckSequence;rj551SetContactStatus(!!data);form.replaceChildren();
  el('p','Required for membership setup. Your contact details and emergency contacts are visible only to you and active administrators of your own departments. They are not part of the public member directory.',form);
  const fields={};
  const field=(key,label,value='',type='text',limit=100,required=false,host=form,autocomplete='')=>{
   const i=personnelField(host,label,value,type);i.maxLength=limit;i.required=required;if(autocomplete)i.autocomplete=autocomplete;fields[key]=i;return i;
  };
  field('name','Full name (required)',profile?.display_name||user.user_metadata?.display_name||'','text',100,true,form,'name');
  field('address','Street / mailing address (required)',data?.address,'text',200,true,form,'address-line1');
  field('address2','Address line 2',data?.address2,'text',200,false,form,'address-line2');
  field('city','City / town (required)',data?.city,'text',100,true,form,'address-level2');
  field('region','State / province (required)',data?.region,'text',100,true,form,'address-level1');
  field('postal','ZIP / postal code (required)',data?.postal,'text',30,true,form,'postal-code');
  el('small','Enter at least one phone number.',form);
  field('home_phone','Home / other phone',data?.home_phone,'tel',80,false,form,'home tel');
  field('cell_phone','Cell phone',data?.cell_phone,'tel',80,false,form,'mobile tel');
  field('contact_email','Contact email (required)',data?.contact_email||user.email||'','email',254,true,form,'email');
  el('small','Contact email is for department use; changing it does not change your ReadyJake sign-in email.',form);
  for(let j=0;j<2;j++){
   const fs=el('fieldset','',form);el('legend',j===0?'Primary emergency contact (required)':'Secondary emergency contact (optional)',fs);
   const c=data?.emergency_contacts?.[j]||{};
   field('ec'+j+'name','Contact name',c.name,'text',100,j===0,fs);
   field('ec'+j+'relationship','Relationship',c.relationship,'text',100,j===0,fs);
   field('ec'+j+'phone','Contact phone',c.phone,'tel',80,j===0,fs);
  }
  const status=el('p','',form);status.setAttribute('role','status');
  const save=button('Save my profile',form,async()=>{
   if(!live())return;const v=Object.fromEntries(Object.entries(fields).map(([k,i])=>[k,i.value.trim()]));
   const phoneOk=x=>x.replace(/[^0-9]/g,'').length>=7;
   if(v.name.length<2||!v.address||!v.city||!v.region||!v.postal||!fields.contact_email.checkValidity()||!v.contact_email||(!v.home_phone&&!v.cell_phone)||(v.home_phone&&!phoneOk(v.home_phone))||(v.cell_phone&&!phoneOk(v.cell_phone))){status.textContent='Complete the required name, address, email and at least one valid phone number.';return;}
   const contacts=[{name:v.ec0name,relationship:v.ec0relationship,phone:v.ec0phone}];
   if(v.ec1name||v.ec1relationship||v.ec1phone)contacts.push({name:v.ec1name,relationship:v.ec1relationship,phone:v.ec1phone});
   if(contacts.some(c=>c.name.length<2||!c.relationship||!phoneOk(c.phone))){status.textContent='Complete the name, relationship and phone for each emergency contact.';return;}
   for(const k of Object.keys(v))if(k.startsWith('ec'))delete v[k];
   save.disabled=true;status.textContent='Saving…';
   try{
    await query(db.rpc('rj551_save_contact',{p:{...v,emergency_contacts:contacts}}));if(!live())return;
    ++rj551CheckSequence;
    profile=await query(db.from('profiles').select('*').eq('id',actor).single());if(!live())return;
    $('name').value=profile.display_name;rj551SetContactStatus(true);
    status.textContent='Profile saved.';notice('Contact profile saved.');
   }catch(e){if(live())status.textContent=e.message||String(e);}
   finally{if(live())save.disabled=false;}
  });
 }catch(e){if(live()){form.replaceChildren();el('p','Contact profile unavailable. Check the RC551 database update and try again.',form);button('Retry',form,rj551LoadContact);}}
}
function rj551OfficerContact(parent,d,u){
 const panel=el('details','',parent);el('summary','Private contact & emergency information',panel);
 const body=el('div','',panel),actor=user?.id;
 panel.addEventListener('toggle',async()=>{
  body.replaceChildren();if(!panel.open)return;
  el('p','Checking contact profile…',body);
  try{
   const data=await query(db.rpc('rj551_member_contact',{d,u}));
   if(!panel.open||!body.isConnected||current!==d||user?.id!==actor||rj520Leaving)return;
   body.replaceChildren();if(!data){el('p','Required contact profile not completed.',body);return;}
   el('p',[data.address,data.address2,data.city,data.region,data.postal].filter(Boolean).join(', '),body);
   el('p','Home / other: '+(data.home_phone||'Not entered'),body);el('p','Cell: '+(data.cell_phone||'Not entered'),body);el('p','Contact email: '+data.contact_email,body);
   for(const c of data.emergency_contacts||[]){el('strong',c.name+' · '+c.relationship,body);el('p',c.phone,body);}
  }catch{if(body.isConnected&&panel.open){body.replaceChildren();el('p','Contact profile unavailable.',body);}}
 });
}
rj551BindDirectory();

var rjSectionStates=new Map();
function rjSectionContext(){return [user?.id||'',current||'',page].join('|');}
function rjSectionLabel(n){return (n.matches('h2,h3,button')?n.textContent:n.querySelector(':scope > h2,:scope > h3,:scope > summary')?.textContent||'').trim();}
function rjClassify(root,n,previous){
 const label=rjSectionLabel(n);
 if(n.dataset.rjStart)return n.dataset.rjStart;
 switch(root.id){
 case 'admin':
  if(n.id==='moduleList'||n.id==='plannedNote')return 'Modules & settings';
  if(n.id==='setupAssistant')return 'Department setup';
  if(n.id==='stationControls')return 'Station displays';
  if(n.id==='deptCode'||label==='Department code')return 'Department code & lifecycle';
  if(n.id==='roster'||label==='Membership approvals')return 'Members & permissions';
  if(['ranks','newRank','addRank'].includes(n.id)||label==='Rank structure')return 'Rank structure';
  if(['types','newType','addType'].includes(n.id)||label==='EMS certification types')return 'EMS certification types';
  return previous;
 case 'personal':
  if(n.id==='memberSetup')return ''; // keep required onboarding visible
  if(n.id==='accountName')return 'Account & profile';
  if(n.id==='pushSettings')return 'Phone notifications';
  if(n.id==='portableHistory')return 'My training';
  if(n.id==='personalEquipment')return 'My equipment';
  if(n.id==='personalQualifications')return 'Qualifications';
  if(label==='Account & administration')return 'Account & profile';
  if(label==='Department access')return 'Department access';
  if(label==='Register a department')return 'Register department';
  return ''; // unknown/critical content stays visible
 case 'memberProfileBody':
  if(n.id==='personalQualifications')return 'Qualifications';
  if(['PPE sizes','Department assignments','Issued equipment'].includes(label)&&n.matches('h3'))return label;
  return previous||'Profile & edit';
 case 'inventoryBody':return previous;
 case 'reportsOutput':return n.matches('section')&&label?label:'';
 case 'attendanceBody':
  if(label.startsWith('+ Back-enter / schedule'))return 'Schedule or back-enter';
  return ''; // session cards and forms have explicit group tags
 case 'callsBody':
  if(label==='Add incident'||label==='Clear station displays'||label==='Import dispatch PDFs / backload'||n.classList.contains('call-form')||n.classList.contains('dispatch-import'))return 'Incident administration';
  return ''; // year controls and retrospective safety notice remain visible
 case 'apparatusBody':
  if(label==='+ Add apparatus'||n.classList.contains('apparatus-form'))return 'Add apparatus';
  return '';
 
 case 'maintenanceBody':
  if(label.startsWith('+ Report a deficiency'))return 'Report a deficiency';
  if(label==='Open work orders')return 'Open work orders';
  if(label.startsWith('Closed work orders'))return 'Closed work orders';
  if(label==='Preventive maintenance')return 'Preventive maintenance';
  return previous;
 case 'trainingBody':
  if(page!=='records')return '';
  if(label==='Annual training requirements')return 'Annual requirements';
  if(label==='Download my verified training CSV')return 'Training history';
  return previous;
 case 'applications':
  if(n.classList.contains('line'))return 'Department applications';
  if(n.matches('details')&&label)return label;
  if(label==='Platform overview')return 'Platform overview';
  return previous;
 default:return '';
 }
}
function rjRenderSections(state){
 const {root}=state;if(!root.isConnected)return;
 const ctx=rjSectionContext();if(ctx!==state.ctx){state.ctx=ctx;state.selected=null;}
 const nodes=[...root.children].filter(n=>n!==state.nav);let previous='';const groups=new Map();
 for(const n of nodes){const group=rjClassify(root,n,previous);previous=group;if(group){if(!groups.has(group))groups.set(group,[]);groups.get(group).push(n);} }
 // Native hidden state remains authoritative. A hidden-only group is not offered.
 const available=[...groups].filter(([,ns])=>ns.some(n=>!n.hidden)).map(([g])=>g);
 const active=available.length>1;
 // Preserve selection during asynchronous workspace rebuilds.
 const selected=active&&available.includes(state.selected)?state.selected:null;
 for(const n of nodes)n.classList.toggle('rj-section-hidden',active&&[...groups].some(([g,ns])=>g!==selected&&ns.includes(n)));
 const count=g=>{const id=root.id==='admin'&&g==='Members & permissions'?'goAdminApprovals':root.id==='applications'&&g==='Department applications'?'goFounderApprovals':root.id==='personal'&&g==='Account & profile'?'goFounderApprovals':null;const b=id&&$(id);return b&&!b.hidden?b.textContent.trim():'';};
 const signature=JSON.stringify([active,selected,available,available.map(count)]);
 if(!state.nav.isConnected)root.prepend(state.nav);
 if(signature===state.signature&&(!active||state.nav.childElementCount))return;
 state.signature=signature;state.nav.replaceChildren();state.nav.hidden=!active;if(!active)return;
 const title=state.title;
 const make=(label,fn,host,cls)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.className=cls||'';b.onclick=fn;host.append(b);return b;};
 const change=g=>{state.selected=g;state.selectedPending=false;if(g){const ns=groups.get(g)||[];if(ns.length===1&&ns[0].matches('details'))ns[0].open=true;}rjRenderSections(state);const focus=state.nav.querySelector('button');focus?.focus({preventScroll:true});root.scrollIntoView({block:'start'});};
 if(selected){make('‹ Back to '+title,()=>change(null),state.nav,'rj-section-back');const heading=document.createElement('h3');heading.className='rj-section-heading';heading.textContent=selected;state.nav.append(heading);}
 else{const grid=document.createElement('div');grid.className='rj-section-menu';grid.setAttribute('aria-label',title+' sections');state.nav.append(grid);for(const g of available){const b=make(g,()=>change(g),grid);const c=count(g);if(c){const badge=document.createElement('span');badge.className='approval-badge';badge.textContent=c;b.append(' ',badge);}}}
}
function rjRevealSection(node){
 const personalPanel=node?.closest('#personal > [data-rj551-panel]');if(personalPanel){rj551Select(personalPanel.dataset.rj551Panel);return;}
 for(const state of rjSectionStates.values())if(state.root.contains(node)){let previous='';for(const n of state.root.children){if(n===state.nav)continue;const g=rjClassify(state.root,n,previous);previous=g;if(n===node||n.contains(node)){if(g){state.selected=g;state.selectedPending=true;rjRenderSections(state);state.selectedPending=false;}break;}}}
}
function rjAttachSectionRoot(root,title){
 const old=rjSectionStates.get(root.id);if(old?.root===root)return;old?.observer?.disconnect();
 const nav=document.createElement('div');nav.className='rj-section-navigation';nav.hidden=true;const state={root,nav,title,selected:null,ctx:null,signature:null};rjSectionStates.set(root.id,state);
 const refresh=()=>rjRenderSections(state);state.observer=new MutationObserver(refresh);state.observer.observe(root,{childList:true,attributes:true,attributeFilter:['hidden'],subtree:true});refresh();
}
function rjInstallSections(){
 // Existing dashboard logic still owns moduleList.hidden and all authorization.
 const admin=$('admin');if(admin){admin.prepend($('moduleList'),$('plannedNote'));}
 for(const [id,title] of Object.entries({admin:'Department Admin',maintenanceBody:'Maintenance',trainingBody:'Training records',applications:'Founder dashboard',attendanceBody:'Attendance records',callsBody:'View incidents & attendance',apparatusBody:'Apparatus'})){
  const root=$(id);if(root)rjAttachSectionRoot(root,title);
 }
 for(const id of ['goAdminApprovals','goFounderApprovals']){const badge=$(id);if(badge)new MutationObserver(()=>{for(const st of rjSectionStates.values())rjRenderSections(st);}).observe(badge,{childList:true,attributes:true,attributeFilter:['hidden']});}
}
// Observer only watches hidden attributes and child changes. Menu DOM updates are
// idempotent; never mutate a native hidden flag unless the menu visibility changes.
rjInstallSections();rj571Header();

// RC4.6.9 Capital Dispatch historical import. PDFs processed in the browser.
async function dispatchImportForm(d,root,refresh){
 root.querySelector('.dispatch-import')?.remove();const f=el('section','',root);f.className='dispatch-import';el('h3','Import completed Capital Dispatch reports',f);el('p','Select one or multiple PDFs. Review extracted information before saving. No addresses or caller fields imported; review narrative for patient/private details. Existing attendance is not changed.',f);
 const agency=personnelField(f,'Department agency code','WORF');const zone=personnelField(f,'Dispatch time zone','America/New_York');const files=el('input','',f);files.type='file';files.accept='.pdf,application/pdf';files.multiple=true;const status=el('p','',f),preview=el('div','',f);let pending=[];
 const parse=button('Preview PDFs',f,async()=>{parse.disabled=true;pending=[];preview.replaceChildren();try{if(current!==d)throw Error('Department changed');if(!files.files.length||files.files.length>50)throw Error('Choose 1–50 PDFs');const pdf=await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.mjs');pdf.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.mjs';const lib=await import('./dispatch-parser.mjs?v=469');for(const file of files.files){const box=el('section','',preview);el('strong',file.name,box);let doc;try{if(file.size>10*1024*1024)throw Error('PDF exceeds 10 MB');doc=await pdf.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false}).promise;if(doc.numPages>20)throw Error('PDF exceeds 20 pages');let text='';for(let i=1;i<=doc.numPages;i++)text+=lib.layoutPage((await (await doc.getPage(i)).getTextContent()).items)+'\n';const p=lib.parseDispatch(text,agency.value,zone.value);el('p',p.incident_number+' · '+p.kind+' · '+new Date(p.ended_at).toLocaleString(),box);const ta=el('textarea','',box);ta.value=p.narrative;ta.rows=8;ta.maxLength=24000;const check=el('input','',el('label','Approve this report for import (review/redact narrative)',box));check.type='checkbox';pending.push({p,ta,check,box});}catch(e){el('p','Not imported: '+e.message,box)}finally{await doc?.destroy()}}status.textContent=pending.length+' report(s) ready for review.'}finally{parse.disabled=false}});
 const save=button('Import selected reports',f,async()=>{if(current!==d||!f.isConnected)throw Error('Department changed');const selected=pending.filter(x=>x.check.checked);if(!selected.length)throw Error('Select reviewed reports');save.disabled=true;let done=0;try{for(const x of selected){if(current!==d)break;try{const result=await query(db.rpc('rj_dispatch_import',{d,p:{...x.p,narrative:x.ta.value}}));el('p',result.status,x.box);x.check.checked=false;x.check.disabled=true;done++}catch(e){el('p','Import failed: '+e.message,x.box)}}status.textContent=done+' of '+selected.length+' imported or already present. Select reporting year to view older incidents.';}finally{save.disabled=false}});button('Return to incident list',f,async()=>{f.remove();await refresh()});rjRevealSection(f);
}
// RC541: one authoritative database match per member, including all callsign aliases.
function rj541RadioLabel(row){return [row.radio_id,...(Array.isArray(row.radio_aliases)?row.radio_aliases:[])].filter(Boolean).join(', ');}
async function rjSyncRadioAttendance(d,c){if(current!==d||c.cancelled||!can(d,'attendance'))return 0;return Number(await query(db.rpc('rj_sync_radio_attendance',{c:c.id})))||0;}
function rj541MatchedIds(row){return Array.isArray(row.radio_ids)?row.radio_ids:String(row.radio_id||'').split(',').map(x=>x.trim()).filter(Boolean);}
function rj541RenderRadioMatches(host,candidates,full=false){
 el('h3',full?'Possible personnel matches':'Identified personnel callsigns',host);
 el('p','Callsign matches are evidence for officer review, not proof of arrival.',host).className='muted';
 if(!candidates.length)el('p','No matching personnel radio callsigns.',host);
 for(const r of candidates){
  const line=el('div','',host);el('strong',r.name+' · '+rj541MatchedIds(r).join(', '),line);
  if(full){const evidence=el('pre',r.evidence||'',line);evidence.style.whiteSpace='pre-wrap';evidence.style.overflowWrap='anywhere';}
 }
}
async function dispatchDetails(d,c,card,render){
 card.querySelector('.dispatch-details')?.remove();const host=el('section','',card);host.className='dispatch-details';
 const report=await query(db.rpc('rj_dispatch_details',{c:c.id}));if(current!==d||!host.isConnected)return;
 if(!report){el('p','No dispatch report linked.',host);return;}
 el('h3','Dispatch narrative',host);el('p',report.incident_number,host);
 const pre=el('pre',report.narrative,host);pre.style.whiteSpace='pre-wrap';pre.style.overflowWrap='anywhere';
 const candidates=report.candidates||[];
 rj541RenderRadioMatches(host,candidates,true);
 const detected=[...new Set(Array.from(String(report.narrative||'').matchAll(/(?:^|[^A-Z0-9])([KFP][ \t-]*[0-9]+)(?![A-Z0-9])/gi),m=>m[1].toUpperCase().replace(/[ \t-]+/g,'')))];
 const matched=new Set(candidates.flatMap(r=>rj541MatchedIds(r)).map(v=>v.toUpperCase().replace(/[ \t-]+/g,'')));
 const unmatched=detected.filter(v=>!matched.has(v));
 if(unmatched.length)el('p','Unmatched K/F/P identifiers (some may be units rather than people): '+unmatched.join(', '),host).className='muted';
 if(!c.cancelled&&can(d,'attendance'))try{const result=await rjSyncRadioAttendance(d,c);if(current!==d||!host.isConnected)return;el('p',result+' new radio-matched attendance entries queued for officer review. Existing attendance is unchanged.',host);}catch(e){el('p','Automatic attendance sync unavailable: '+e.message,host);}
 if(!c.cancelled)button('Review / record attendance',host,()=>rjOpenIncidentWindow('Manage attendance',d,c,h=>callAttendance(d,c,h,render)));
 button('Close dispatch report',host,()=>rjCloseIncidentWindow());
}

// RC542: department-local incident timing; suggestions never silently change attendance.
function rj542Local(v,zone){
 if(!v||!Number.isFinite(Date.parse(v)))return '';
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(new Date(v)).map(x=>[x.type,x.value]));
 return p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute+':'+p.second;
}
function rj542WallInstant(value,zone){
 if(!value)return null;const wall=value.length===16?value+':00':value, naive=Date.parse(wall+'Z');if(!Number.isFinite(naive))return null;
 // Search offsets around the local date. A duplicate/missing clock time is unknown.
 const offsets=new Set();for(const h of [-36,-12,0,12,36]){const probe=naive+h*3600000;offsets.add(Date.parse(rj542Local(new Date(probe).toISOString(),zone)+'Z')-probe);}
 const matches=[...offsets].map(o=>naive-o).filter(t=>rj542Local(new Date(t).toISOString(),zone)===wall);
 return matches.length===1?matches[0]:null;
}
// RC543: radio timestamps are stored by the import parser, not entered by officers.
function rj543Clock(v,zone,day){
 const local=rj542Local(v,zone);if(!local)return '—';
 const time=local.slice(11,local.endsWith(':00')?16:19);
 return (day&&local.slice(0,10)!==day?local.slice(0,10)+' ':'')+time;
}
function rj543PendingMinutes(timing,userId){
 const rows=(timing.radio||[]).filter(x=>x.user_id===userId&&x.scene_at&&!['no_response','cancelled'].includes((timing.metrics||[]).find(m=>m.service===x.service)?.response_status));
 if(rows.length!==1)return null;const r=rows[0],clear=(timing.metrics||[]).find(m=>m.service===r.service)?.clear_at;
 const a=Date.parse(r.scene_at),b=Date.parse(r.departed_at||clear);
 if(!Number.isFinite(a)||!Number.isFinite(b)||b<a||b-a>7*86400000||(clear&&r.departed_at&&Date.parse(r.departed_at)>Date.parse(clear)))return null;
 return Math.round((b-a)/60000);
}
function rj543RadioList(host,radio,zone,day,combined=false){
 if(!radio.length)return;
 const section=el('section','',host);el('h3','Personnel radio timeline',section);
 for(const r of radio){
  el('strong',r.name+(combined?' · '+r.service.toUpperCase():''),section);
  el('p','Responding/sign-on '+rj543Clock(r.responding_at,zone,day)+' · On scene '+rj543Clock(r.scene_at,zone,day)+(r.departed_at?' · Clear '+rj543Clock(r.departed_at,zone,day):''),section);
 }
}
async function rj543TimingEditor(d,c,host,render,initialService){
 host.replaceChildren();const loading=el('p','Reading dispatch times…',host);
 const data=await query(db.rpc('rj543_timing_workspace',{c:c.id}));if(current!==d||!host.isConnected)return;
 loading.remove();const zone=data.timezone||'America/New_York',metrics=data.metrics||[],attendance=data.attendance||{},active=new Set((attendance.roster||[]).map(r=>r.user_id)),radio=data.radio||[];
 if(!metrics.length){el('p','Classify this incident as Fire or EMS before editing its times.',host);button('Return to incident',host,()=>rjOpenIncidentWindow('Incident record',d,c,h=>rjIncidentView(d,c,h,render)));return;}
 const service=metrics.length>1?maintenanceSelect(host,'Service',metrics.map(r=>[r.service,r.service==='ems'?'EMS':'Fire']),metrics.some(r=>r.service===initialService)?initialService:metrics[0].service):null;
 const panel=el('div','',host);let dirty=false;
 button('Manage individual clear times',host,()=>{if(dirty&&!confirm('Discard unsaved incident-time changes?'))return;return rjOpenIncidentWindow('Manage attendance',d,c,h=>callAttendance(d,c,h,render));});
 const draw=()=>{
  panel.replaceChildren();dirty=false;const r=metrics.find(x=>x.service===(service?.value||metrics[0].service));
  const local=v=>rj542Local(v,zone),day=local(r.dispatched_at||c.started_at).slice(0,10);
  const radioRows=radio.filter(x=>x.service===r.service);
  const byUser=new Map(radioRows.map(x=>[x.user_id,x]));
  const earliest=key=>radioRows.map(x=>x[key]).filter(Boolean).sort((a,b)=>Date.parse(a)-Date.parse(b))[0]||null;
  const mismatch=metrics.length===1&&(attendance.attendance||[]).some(x=>rj544Mismatch(c,x));
  const effective={dispatched_at:r.dispatched_at||c.started_at,signon_at:r.signon_at||earliest('responding_at'),apparatus_at:r.apparatus_at,scene_at:r.scene_at||(['no_response','cancelled'].includes(r.response_status)?null:earliest('scene_at')),clear_at:mismatch&&c.ended_at?c.ended_at:r.clear_at,available_at:r.available_at};
  el('h3','Incident times · '+r.service.toUpperCase(),panel);el('small',zone+' · dispatch and personnel times are read from the log when available.',panel);
  const summary=el('p','',panel);
  const fields={};
  const make=(parent,key,label)=>{const input=personnelField(parent,label,local(effective[key]),'datetime-local');input.step='1';fields[key]=input;return input;};
  make(panel,'clear_at','Last personnel / apparatus clear of scene');if(mismatch)el('small','Existing incident end is prefilled. Confirm it is the actual clear time.',panel);
  make(panel,'available_at',r.service==='fire'?'All apparatus back in quarters / available':'Available / back in service');
  const more=el('details','',panel);el('summary','Correct pulled times or response status (only if needed)',more);
  const status=maintenanceSelect(more,'Response status',[['undetermined','Undetermined'],['responded','Responded'],['no_response','No response'],['cancelled','Cancelled']],r.response_status);
  for(const [key,label] of [['dispatched_at','Dispatched'],['signon_at','First responding / sign-on'],['apparatus_at','First apparatus responding'],['scene_at','First on scene']])make(more,key,label);
  const reason=personnelField(more,'Correction note (optional)','');reason.maxLength=500;
  const preview=el('p','',panel);preview.setAttribute('role','status');
  el('h3','Responder times',panel);el('p','The reporting interval runs from the first arrival to the final department resource leaving the scene. Individual responders can clear earlier. Verified Scene entries with valid times are updated together; pending attendance still needs approval.',panel).className='muted';
  const people=[];
  const eligible=(attendance.attendance||[]).filter(x=>x.assignment==='Scene'&&active.has(x.user_id));
  const pending=(attendance.submissions||[]).filter(x=>x.status==='pending'&&!eligible.some(a=>a.user_id===x.user_id));
  const ids=new Set([...radioRows.map(x=>x.user_id),...eligible.map(x=>x.user_id),...pending.map(x=>x.user_id)]);
  for(const id of ids){
   const log=byUser.get(id),row=eligible.find(x=>x.user_id===id),sub=pending.find(x=>x.user_id===id);
   const label=log?.name||(attendance.roster||[]).find(x=>x.user_id===id)?.display_name||row?.identity_at_record||'Member';
   const block=el('section','',panel);el('strong',label,block);
   const oldService=row?.scene_time_service, saved=oldService===r.service&&!!row?.scene_arrived_at;
   const arrival=saved?local(row.scene_arrived_at):local(log?.scene_at);
   const oldDeparture=saved?local(row.scene_departed_at):'';
   // A previously stored shared clear follows the new shared clear; a genuine
   // earlier individual departure is retained. Explicit radio departure wins
   // over an unsaved shared default.
   const departure=saved?(oldDeparture===local(r.clear_at)?'':oldDeparture):local(log?.departed_at);
   const line=el('p','',block);
   if(row?.rj548_apparatus_label&&!row?.rj547_manual_clear){line.textContent=row.rj548_apparatus_label+' · '+(row.minutes??'Unknown')+' min';el('small','Inherits apparatus times. Edit the unit in Manage attendance.',block);continue;}
   if(row?.rj547_manual_clear){line.textContent='Individual clear saved · '+rj543Clock(row.scene_departed_at,zone,day)+' · '+(row.minutes??'Unknown')+' min';el('small','Edit this person in Manage attendance. Changing the incident all-clear will not overwrite this individual time.',block);continue;}
   if(!row){line.textContent='Responding/sign-on '+rj543Clock(log?.responding_at,zone,day)+' · On scene '+rj543Clock(log?.scene_at,zone,day)+(log?.departed_at?' · Clear '+rj543Clock(log.departed_at,zone,day):'')+' · '+(sub?'Pending approval':'Radio evidence');continue;}
   const details=el('details','',block);el('summary','Adjust individual arrival / clear (only if needed)',details);
   const a=personnelField(details,'Actual on scene',arrival,'datetime-local');a.step='1';
   const b=personnelField(details,'Individual departure (blank = all clear)',departure,'datetime-local');b.step='1';
   const choice=el('label','Keep this responder’s existing minutes',details);choice.className='rj-attendance-choice';
   const keep=el('input','',choice);keep.type='checkbox';keep.checked=!!oldService&&oldService!==r.service;
   if(log?.responding_line)el('small',log.responding_line,details);
   if(log?.scene_line)el('small',log.scene_line,details);
   if(log?.departed_line)el('small',log.departed_line,details);
   people.push({row,log,a,b,keep,line});
  }
  if(!ids.size)el('p','No radio matches or verified responders yet.',panel);
  const instant=v=>rj542WallInstant(v,zone);
  const duration=(a,b)=>{const x=instant(a),y=instant(b);return x===null||y===null||y<x?null:Math.round((y-x)/60000);};
  const fmtLocal=v=>{if(!v)return '—';return (v.slice(0,10)!==day?v.slice(0,10)+' ':'')+v.slice(11,v.endsWith(':00')?16:19);};
  const possible=x=>{
   if(x.keep.checked||['no_response','cancelled'].includes(status.value))return null;
   const arr=instant(x.a.value),dep=instant(x.b.value||fields.clear_at.value),disp=instant(fields.dispatched_at.value),first=instant(fields.scene_at.value),all=instant(fields.clear_at.value);
   if(arr===null||dep===null||disp===null||dep<arr||arr<disp||(first!==null&&arr<first)||(all!==null&&dep>all)||dep-disp>7*86400000)return null;
   return Math.round((dep-arr)/60000);
  };
  const update=()=>{
   summary.textContent='Dispatched '+fmtLocal(fields.dispatched_at.value)+' · First responding/sign-on '+fmtLocal(fields.signon_at.value)+' · First on scene '+fmtLocal(fields.scene_at.value)+(r.service==='fire'?' · First apparatus '+fmtLocal(fields.apparatus_at.value):'');
   let count=0;for(const x of people){const m=possible(x);if(m!==null)count++;
    x.line.textContent='Responding/sign-on '+rj543Clock(x.log?.responding_at,zone,day)+' · On scene '+fmtLocal(x.a.value)+' · Clear '+fmtLocal(x.b.value||fields.clear_at.value)+' · '+(m!==null?m+' min'+(x.row.minutes===m?'':' (was '+(x.row.minutes??'unknown')+')'):(x.keep.checked?'Keeping '+(x.row.minutes??'unknown')+' min':'Time incomplete / check') );
   }
   preview.textContent='Dispatch to clear: '+(duration(fields.dispatched_at.value,fields.clear_at.value)??'Unknown')+' min · First arrival to final clear: '+(duration(fields.scene_at.value,fields.clear_at.value)??'Unknown')+' min · '+count+' verified responder duration(s) with exact arrival.';
  };
  for(const field of [status,reason,...Object.values(fields),...people.flatMap(x=>[x.a,x.b,x.keep])])field.addEventListener('input',()=>{dirty=true;update()});
  update();const feedback=el('p','',panel);feedback.setAttribute('role','status');
  const save=button('Save actual times',panel,async()=>{
   if(current!==d||!host.isConnected)return;
   const p={timezone:zone,response_status:status.value,reason:reason.value.trim()||'Officer confirmed incident and responder times',keep_users:people.filter(x=>x.keep.checked).map(x=>x.row.user_id)};
   for(const [key,v] of Object.entries(fields))p[key]=v.value||null;
   if(!p.dispatched_at||Object.values(fields).some(v=>v.value&&instant(v.value)===null))throw Error('Check invalid or missing incident time');
   
   const changes=people.filter(x=>possible(x)!==null).map(x=>({user_id:x.row.user_id,expected_minutes:x.row.minutes??null,expected_recorded_at:x.row.recorded_at??null,arrived_at:x.a.value,departed_at:x.b.value||null}));
   if(!confirm('Confirm these actual '+r.service.toUpperCase()+' times and update '+changes.length+' verified responder duration(s) with known arrival? Stale overlong entries without arrival will be reconciled using the recorded responding time or a labeled incident-window estimate.'))return;
   let saved=false;save.disabled=true;feedback.textContent='Saving…';
   try{
    const n=await query(db.rpc('rj542_save_timing',{c:c.id,svc:r.service,expected:r.updated_at||null,p,people:changes}));
    saved=true;if(current!==d||!host.isConnected)return;dirty=false;notice('Incident times saved · '+n+' responder duration(s) updated');
    try{if(render)await render();if(current===d&&host.isConnected)await rj543TimingEditor(d,c,host,render,r.service);}
    catch(e){notice('Incident times saved. Reopen to refresh the values.');if(feedback.isConnected)feedback.textContent='Saved. Reopen to refresh.';}
   }catch(e){feedback.textContent=e.message||String(e);throw e;}finally{if(!saved)save.disabled=false;}
  });
  button('Return to incident record',panel,()=>{if(dirty&&!confirm('Discard unsaved changes?'))return;return rjOpenIncidentWindow('Incident record',d,c,h=>rjIncidentView(d,c,h,render));});
 };
 if(service){let prev=service.value;service.onchange=()=>{if(dirty&&!confirm('Discard unsaved changes?')){service.value=prev;return;}prev=service.value;draw();};}draw();
}

async function rjIncidentView(d,c,card,render){
 card.querySelector('.incident-view')?.remove();const host=el('section','',card);host.className='incident-view';el('h3','Incident record',host);el('p',c.incident_number+' · '+c.kind,host);el('p','Department run #: '+(c.run_number||'Not assigned')+' · '+rjCallCategoryLabel(c),host);el('p','Recorded incident window: '+new Date(c.started_at).toLocaleString()+(c.ended_at?' – '+new Date(c.ended_at).toLocaleString():''),host);
 if(!c.cancelled&&can(d,'attendance'))button('Actual times / all clear',host,()=>rjOpenIncidentWindow('Actual incident times',d,c,h=>rj543TimingEditor(d,c,h,render)));
 const [versions,timing]=await Promise.all([query(db.rpc('rj_incident_narrative_list',{c:c.id})),query(db.rpc('rj543_timing_workspace',{c:c.id}))]);if(current!==d||!host.isConnected)return;
 const rows=timing.attendance?.attendance||[],roster=timing.attendance?.roster||[];
 const elapsed=rj544Window(c);if(elapsed!==null)el('p',(c.rj544_clear_confirmed_at?'Incident dispatch-to-clear: ':'Recorded incident interval: ')+durationText(elapsed),host);
 if(!c.cancelled&&can(d,'attendance')&&(timing.metrics||[]).length===1&&rows.some(r=>rj544Mismatch(c,r)))button('Confirm clear / fix attendance time',host,()=>rj544Reconcile(d,c,render));
 if(timing.metrics?.length){
  const section=el('section','',host);el('h3','Response times',section);
  const fmt=v=>v?rj542Local(v,timing.timezone).replace('T',' '):'Unknown';
  for(const m of timing.metrics){el('strong',(m.service==='ems'?'EMS':'Fire')+' · '+(m.source==='officer'?'Officer corrected':m.source==='dispatch'?'Dispatch':'Not verified'),section);el('p','Dispatched: '+fmt(m.dispatched_at)+' · First responding/sign-on: '+fmt(m.signon_at)+' · First on scene: '+fmt(m.scene_at)+' · Last clear of scene: '+fmt(m.clear_at)+' · Available / back in quarters: '+fmt(m.available_at),section);
   if(m.dispatched_at&&m.clear_at&&Date.parse(m.clear_at)>=Date.parse(m.dispatched_at))el('p','Dispatch to clear: '+durationText(Math.round((Date.parse(m.clear_at)-Date.parse(m.dispatched_at))/60000)),section);
   if(m.scene_at&&m.clear_at&&Date.parse(m.clear_at)>=Date.parse(m.scene_at))el('p','First arrival to final clear: '+Math.round((Date.parse(m.clear_at)-Date.parse(m.scene_at))/60000)+' min',section);
  }
 }
 rj543RadioList(host,timing.radio||[],timing.timezone,rj542Local(c.started_at,timing.timezone).slice(0,10),(timing.metrics||[]).length>1);
 el('h3','Verified responders',host);for(const r of rows)el('p',(r.identity_at_record||roster.find(x=>x.user_id===r.user_id)?.display_name||'Former member')+' · '+(r.rj548_apparatus_label||r.assignment)+' · '+(r.minutes??'Unknown')+' min'+rj544Basis(r)+(r.rj547_manual_clear?' · Clear '+rj543Clock(r.scene_departed_at,timing.timezone,rj542Local(c.started_at,timing.timezone).slice(0,10)):''),host);if(!rows.length)el('p','No verified responders yet.',host);
 if(!c.cancelled)button('Manage / approve attendance',host,()=>rjOpenIncidentWindow('Manage attendance',d,c,h=>callAttendance(d,c,h,render)));
 if(!c.cancelled)button('Edit incident details',host,()=>rjOpenIncidentWindow('Edit incident',d,c,h=>callForm(d,c,h)));
 if(versions.length){const history=el('details','',host);el('summary','Historical incident notes (read-only)',history);for(const v of versions){el('p',v.author+' · '+new Date(v.created_at).toLocaleString(),history);const pre=el('pre',v.narrative||'',history);pre.style.whiteSpace='pre-wrap';pre.style.overflowWrap='anywhere';rjLawEnforcementView(history,v);}}
 // RC528w: customer report association; original dispatch content is untouched.
 if(rj528rEligible(c)&&can(d,'attendance')){
  const attach=el('section','',host);el('h3','Fire service report',attach);
  try{const linked=(await query(db.rpc('rj528w_list',{d}))).find(r=>r.call_id===c.id);if(current!==d||!attach.isConnected)return;
   el('p',linked?'Attached customer report · '+linked.status:'No customer report attached.',attach);
   button(linked?'Open attached report':'Create linked report',attach,()=>{const work=rjOpenIncidentWindow('Fire service report',d,null,h=>rj528rWorkspace(d,{...c,call_id:c.id,report_id:linked?.id},h),'calls');document.querySelector('dialog.rj-incident-window')?.addEventListener('close',()=>{if(current===d&&host.isConnected)void rjIncidentView(d,c,card,render).catch(e=>notice(e.message))},{once:true});return work;});
  }catch(e){if(attach.isConnected)el('p','Customer report unavailable: '+e.message,attach);}
 }
 // RC4.7.6: display the stored dispatch log inline, independently of the department report.
 const log=el('section','',host);log.className='rj-inline-dispatch-log';el('h3','Dispatch log',log);const state=el('p','Loading dispatch log…',log);state.setAttribute('role','status');
 try{
  const report=timing.dispatch;
  if(current!==d||!log.isConnected)return;
  if(!report){state.textContent='No dispatch report linked to this incident.';return;}
  state.remove();el('p',report.incident_number+(report.agency?' · '+report.agency:''),log);
  const pre=el('pre',report.narrative||'No dispatch log text recorded.',log);pre.style.whiteSpace='pre-wrap';pre.style.overflowWrap='anywhere';
  rj541RenderRadioMatches(log,report.candidates||[]);
  button('Review dispatch personnel matches / rescan attendance',log,()=>rjOpenIncidentWindow('Dispatch report',d,c,h=>dispatchDetails(d,c,h,render)));
 }catch(e){if(current===d&&log.isConnected)state.textContent='Unable to load dispatch log: '+(e.message||String(e));}
}
function rjLawEnforcementView(host,v){for(const [label,key] of [['Agency','law_enforcement_agency'],['Officer','law_enforcement_officer'],['Incident number','law_enforcement_incident_number']])el('p',label+': '+(v?.[key]||'Not recorded'),host);}

// RC4.7.2: independent modal workspace, outside section navigation and list rerenders.
function rjCloseIncidentWindow(){const w=document.querySelector('dialog.rj-incident-window');if(w){if(w.open)w.close();w.remove();}}
async function rjOpenIncidentWindow(title,d,c,build,workspace='calls'){
 if(current!==d||page!==workspace)throw Error('Incident workspace unavailable');
 rjCloseIncidentWindow();const w=el('dialog','',document.body);w.className='rj-incident-window';w.dataset.workspace=workspace;w.dataset.serviceAccent=c?rjCallCategory(c):'unclassified';w.setAttribute('aria-label',title);
 const bar=el('div','',w);bar.className='rj-window-bar';el('h2',title,bar);button('Close window',bar,()=>rjCloseIncidentWindow());
 if(c)el('p',c.incident_number+' · '+c.kind,w);const status=el('p','Loading…',w);status.className='rj-window-status';status.setAttribute('role','status');const h=el('div','',w);
 w.addEventListener('close',()=>w.remove());if(!/confidential|patient care/i.test(title))rj528kModalSupport(w,'incidents');w.showModal();try{await build(h);if(status.isConnected)status.textContent='';}catch(e){status.textContent=e.message||String(e);}
}
async function rjQRWindow(d,c,h){
 button('Show attendance QR',h,()=>callQR(c,h));button('Push / reopen / extend station QR',h,async()=>{const until=await query(db.rpc('rj_station_publish_multi',{d,c:c.id}));h.closest('dialog').querySelector('.rj-window-status').textContent='QR displayed until '+new Date(until).toLocaleString();});button('Dismiss from station only',h,async()=>{await query(db.rpc('rj_station_dismiss_incident',{d,c:c.id}));h.closest('dialog').querySelector('.rj-window-status').textContent='Removed from station displays; token remains valid until closed or expired';});button('Close QR',h,async()=>{await query(db.rpc('rj_call_close',{c:c.id}));await query(db.rpc('rj_station_dismiss_incident',{d,c:c.id}));h.querySelector('.call-qr')?.remove();h.closest('dialog').querySelector('.rj-window-status').textContent='QR closed';});
}

// RC514a: server-authorized, one-account beta exception. Never trust a client-side UUID.
async function rj514aSelfCert(d){
 if(!d||!user?.id||!can(d,'qualifications'))return false;
 const actor=user.id;
 try{const allowed=await query(db.rpc('rj514a_self_cert_review',{d}));return user?.id===actor&&allowed===true;}
 catch(e){console.warn('Certification self-review unavailable',e);return false;}
}
function rj514aReviewNote(own){
 if(own&&!confirm('Beta self-verification: confirm that you have reviewed the supporting certification evidence. Your self-review will be recorded in the audit log.'))return null;
 const note=prompt(own?'Review note / evidence checked (required for beta self-verification)':'Review note (optional)','');
 if(note===null)return null;
 if(own&&!note.trim())throw Error('Enter a review note for beta self-verification.');
 return note;
}

// RC480: pending qualification work queue; existing database RLS and review RPC remain authoritative.
async function refreshQualificationCount(){
 const d=current,u=user?.id,b=$('qualificationReviewCount'),seq=(refreshQualificationCount.seq||0)+1;refreshQualificationCount.seq=seq;
 if(!u||!d||$('app').hidden||!can(d,'qualifications')){b.hidden=true;return;}
 b.hidden=true;
 try{const own=await rj514aSelfCert(d);if(seq!==refreshQualificationCount.seq||current!==d||user?.id!==u)return;let request=db.from('rj_qualifications').select('id',{count:'exact',head:true}).eq('department_id',d).eq('status','pending');if(!own)request=request.neq('user_id',u);const result=await request;if(result.error)throw result.error;
 if(seq!==refreshQualificationCount.seq||current!==d||user?.id!==u)return;
 const n=result.count||0;b.textContent=n>99?'99+':String(n);b.hidden=!n;$('goQualificationReview').setAttribute('aria-label',`Certification review, ${n} pending for you`);
 }catch(e){if(seq===refreshQualificationCount.seq&&current===d&&user?.id===u){b.textContent='!';b.hidden=false;$('goQualificationReview').setAttribute('aria-label','Certification review, count unavailable');}console.warn('Qualification count unavailable',e);}
}
async function loadQualificationReview(){
 const d=current,u=user?.id,root=clear('qualificationReviewBody');if(!d||!u||!can(d,'qualifications'))return;
 const seq=(loadQualificationReview.seq||0)+1;loadQualificationReview.seq=seq;
 const valid=()=>seq===loadQualificationReview.seq&&current===d&&user?.id===u&&page==='qualificationReview'&&can(d,'qualifications');
 el('p','Pending certifications for '+(depts.find(x=>x.id===d)?.name||'this department')+'. Review supporting evidence before verification.',root);
 button('Refresh queue',root,loadQualificationReview);
 const host=el('div','',root);el('p','Loading pending certifications…',host);
 try{
 const rows=[];for(let start=0;;start+=100){const batch=await query(db.from('rj_qualifications').select('*').eq('department_id',d).eq('status','pending').order('entered_at',{ascending:true}).order('id').range(start,start+99));if(!valid())return;rows.push(...batch);if(batch.length<100)break;}
 let roster=[];try{roster=await officerRoster(d,'qualifications');}catch(e){console.warn('Reviewer roster unavailable',e);}
 const selfAllowed=await rj514aSelfCert(d);if(!valid())return;host.replaceChildren();el('p',`${rows.filter(q=>q.user_id!==u||selfAllowed).length} awaiting your review`,host);
 if(!rows.length)el('p','No certifications awaiting verification.',host);
 for(const q of rows){const section=el('section','',host);el('h3',roster.find(r=>r.user_id===q.user_id)?.display_name||roster.find(r=>r.user_id===q.user_id)?.profiles?.display_name||'Member '+q.user_id,section);const card=qualificationCard(q,section);
 const own=q.user_id===u;if(own&&!selfAllowed){el('p','Your own certification — another authorized reviewer must verify it.',card);continue;}
 if(own)el('p','Beta self-verification · your review is recorded in the audit log.',card);
 const controls=el('div','',card);for(const approve of (own?[true]:[true,false]))button(own?'Verify my certification (beta)':approve?'Verify certification':'Deny certification',controls,async()=>{if(!valid())return;const n=rj514aReviewNote(own);if(n===null)return;for(const b of controls.querySelectorAll('button'))b.disabled=true;try{await query(db.rpc('rj_review_qualification',{q:q.id,approve,n}));void refreshQualificationCount();if(valid())await loadQualificationReview();notice(approve?'Certification verified.':'Certification denied.');}catch(e){for(const b of controls.querySelectorAll('button'))b.disabled=false;throw e;}});
 }
 }catch(e){if(valid()){host.replaceChildren();el('p','Verification queue unavailable: '+(e.message||String(e)),host);}}
}
$('goQualificationReview').onclick=wrap(async()=>{if(!current||!can(current,'qualifications'))return;page='qualificationReview';view();window.scrollTo(0,0);await loadQualificationReview();});

async function rjListenerPanel(parent){
 const panel=el('details','',parent);el('summary','Email listener status',panel);const body=el('div','',panel);
 async function refreshStatus(){body.replaceChildren();try{const rows=await query(db.rpc('rj_listener_overview'));if(!rows.length)el('p','No listener heartbeat received yet.',body);for(const r of rows){const age=Date.now()-Date.parse(r.checked_at);el('strong',r.department+' · '+(age<180000?'Recent heartbeat':'Stale heartbeat'),body);el('p','Last check: '+new Date(r.checked_at).toLocaleString()+' · imports '+r.imported+' · duplicates '+r.duplicates+' · errors '+r.errors+' · QR failures '+r.qr_errors,body);}}catch(e){el('p','Listener status unavailable. Verify RC482 SQL is installed.',body);}}
 button('Refresh listener status',panel,refreshStatus);await refreshStatus();
}

// Gary: dedicated officer-only analytics workspace.
async function loadIncidentAnalytics(){
 const d=current,root=clear('analyticsBody');
 if(!d||!can(d,'attendance')||page!=='analytics')return;
 button('← Main screen',root,async()=>{page='home';view();window.scrollTo(0,0);await dashboard();});if(rj553Allowed(d))button('Staffing & readiness intelligence ›',root,()=>rj553Open(d));
 const year=personnelField(root,'Reporting year',String(new Date().getFullYear()),'number');
 const report=el('div','',root);
 const refresh=async()=>{const y=Number(year.value);if(!Number.isInteger(y)||y<1900||y>2200)throw Error('Invalid reporting year');if(current!==d||page!=='analytics'||!can(d,'attendance'))return;await rjResponseAnalytics(d,report,y);};
 const reload=button('Load reporting year',root,refresh);root.insertBefore(reload,report);
 await refresh();
}
// Gary: officer-only response analytics and CSV export.
async function rjResponseAnalytics(d,root,y){
 root.querySelector('.rj-response-analytics')?.remove();
 const host=el('section','',root);host.className='rj-response-analytics';
 el('h3','Response analytics — '+y,host);
 el('p','On-scene duration is first arrival to final service-wide clear. Individual apparatus or personnel releases do not end the interval; back in quarters is separate. Blank means unknown, never zero. Joint calls have separate service rows; attendance counts are incident-wide.',host);
 const rows=await query(db.rpc('rj_response_report',{d,y}));
 if(current!==d||page!=='analytics'||!can(d,'attendance')||!host.isConnected)return;
 const groups=new Map();for(const r of rows){if(!groups.has(r.call_id))groups.set(r.call_id,[]);groups.get(r.call_id).push(r)}
 const calls=[...groups.values()];const active=calls.filter(g=>!g[0].cancelled);
 const noResponse=active.filter(g=>g.every(r=>r.response_status==='no_response'||r.response_status==='cancelled')&&g.some(r=>r.response_status==='no_response'));
 el('p',`${calls.length} unique incidents · ${noResponse.length} confirmed no-response incidents · ${active.filter(g=>g.some(r=>r.response_status==='undetermined')).length} with undetermined service status · ${calls.length-active.length} administratively cancelled`,host);
 el('p','No-response incidents with verified station/standby personnel: '+noResponse.filter(g=>g[0].station_members>0).length,host);
 const select=maintenanceSelect(host,'Service filter',[['all','All services'],['fire','Fire'],['ems','EMS'],['unknown','Unclassified']],'all');
 const state=maintenanceSelect(host,'Response status',[['all','All statuses'],['no_response','No response'],['responded','Responded'],['cancelled','Cancelled'],['undetermined','Undetermined']],'all');
 const menu=el('div','',host);menu.className='gary-menu';const sections=[['overview','Overview'],['fire','Fire performance'],['ems','EMS performance'],['no','No response'],['staff','Staffing & attendance'],['reports','Reports & corrections']];let activeSection='';const nav=el('div','',host);const back=button('← Analytics menu',nav,()=>{activeSection='';redraw();host.scrollIntoView({block:'start'});});const sectionTitle=el('h4','',nav);for(const [key,label] of sections){const b=button(label,menu,()=>{activeSection=key;redraw();host.scrollIntoView({block:'start'});});b.classList.add('gary-menu-'+key);}const summary=el('p','',host);const visual=el('div','',host);visual.className='gary-dashboard';const listing=el('details','',host);el('summary','Individual incident records and corrections',listing);const body=el('div','',listing);
 const diff=(a,b)=>a&&b&&Date.parse(b)>=Date.parse(a)?(Date.parse(b)-Date.parse(a))/60000:null;
 const minutes=r=>[diff(r.dispatched_at,r.signon_at),diff(r.dispatched_at,r.apparatus_at),diff(r.apparatus_at,r.scene_at),diff(r.signon_at,r.scene_at),diff(r.dispatched_at,r.scene_at),diff(r.scene_at,r.clear_at),diff(r.dispatched_at,r.clear_at),diff(r.dispatched_at,r.available_at)];
 const visible=()=>rows.filter(r=>(select.value==='all'||(r.service||'unknown')===select.value)&&(state.value==='all'||(r.cancelled?'cancelled':r.response_status)===state.value));
 const fmt=v=>v==null?'Unknown':Number(v.toFixed(2))+' min';
 function redraw(){body.replaceChildren();const data=visible();const scoped=activeSection==='fire'||activeSection==='ems'?data.filter(r=>r.service===activeSection):data;menu.hidden=!!activeSection;nav.hidden=!activeSection;sectionTitle.textContent=sections.find(([k])=>k===activeSection)?.[1]||'';summary.hidden=!activeSection;visual.hidden=!activeSection||activeSection==='reports';listing.hidden=activeSection!=='reports';exportBtn.hidden=activeSection!=='reports';rjGaryCharts(visual,scoped,minutes,y,activeSection,select.value==='all'&&state.value==='all');const valid=data.filter(r=>!r.cancelled&&r.response_status==='responded').map(r=>minutes(r)[4]).filter(v=>v!==null).sort((a,b)=>a-b);const avg=valid.length?valid.reduce((a,b)=>a+b,0)/valid.length:null;const mid=valid.length?(valid[Math.floor((valid.length-1)/2)]+valid[Math.floor(valid.length/2)])/2:null;summary.textContent=`${data.length} service rows · ${data.filter(r=>!r.cancelled&&r.response_status==='no_response').length} confirmed no-response service rows · dispatch-to-scene average ${fmt(avg)}, median ${fmt(mid)}, P90 ${fmt(valid.length?valid[Math.ceil(valid.length*.9)-1]:null)} (n=${valid.length})`;
 for(const r of data){const card=el('section','',body);el('strong',r.incident_number+' · '+(r.service||'Unclassified')+' · '+(r.cancelled?'cancelled':r.response_status.replaceAll('_',' ')),card);const m=minutes(r);el('p','Sign-on '+fmt(m[0])+' · Apparatus '+fmt(m[1])+' · Arrival '+fmt(m[4])+' · First arrival to final clear '+fmt(m[5])+' · Clear '+fmt(m[6])+' · Available '+fmt(m[7]),card);el('p',`Verified scene: ${r.scene_members} · station/standby: ${r.station_members} · source: ${r.source||'not recorded'}`,card);button('Correct response metrics',card,()=>rjResponseCorrection(d,r,host,()=>rjResponseAnalytics(d,root,y)));}}
 select.onchange=redraw;state.onchange=redraw;
 const headers=['Incident','Type','Service','Response status','Dispatch (UTC)','First sign-on (UTC)','First apparatus responding (UTC)','First on scene (UTC)','Final service-wide clear (UTC)','Available (UTC)','Dispatch to sign-on min','Dispatch to apparatus min','Apparatus to scene min','Sign-on to scene min (not necessarily travel)','Dispatch to scene min','First arrival to final clear min','Dispatch to clear min','Dispatch to available min','Verified scene personnel (incident-wide)','Verified station/standby (incident-wide)','Source'];
 function exportCSV(){const escape=v=>{let x=String(v??'');if(/^[\s]*[=+@-]/.test(x))x="'"+x;return '"'+x.replaceAll('"','""')+'"'};const data=visible().map(r=>[r.incident_number,r.kind,r.service,r.cancelled?'cancelled':r.response_status,r.dispatched_at,r.signon_at,r.apparatus_at,r.scene_at,r.clear_at,r.available_at,...minutes(r),r.scene_members,r.station_members,r.source]);const csv=[headers,...data].map(r=>r.map(escape).join(',')).join('\r\n');const url=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));const a=el('a','',host);a.href=url;a.download='ReadyJake-response-'+y+'.csv';a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);}
 const exportBtn=button('Export filtered CSV (Excel compatible)',host,exportCSV);redraw();
}
function rjResponseCorrection(d,r,host,refresh){
 host.querySelector('.rj-response-correction')?.remove();const f=el('section','',host);f.className='rj-response-correction';host.prepend(f);el('h3','Correct '+r.incident_number,f);el('p','Enter ISO timestamps with explicit UTC offset (e.g. 2026-12-14T10:00:00-05:00). Leave unknown times blank. Do not guess.',f);
 const svc=maintenanceSelect(f,'Service',[['fire','Fire'],['ems','EMS']],r.service||'fire');const st=maintenanceSelect(f,'Response status',[['undetermined','Undetermined'],['responded','Responded'],['no_response','No response'],['cancelled','Cancelled']],r.response_status);const fields={};for(const [key,label] of [['dispatched_at','Dispatch'],['signon_at','First sign-on'],['apparatus_at','First apparatus responding'],['scene_at','First on scene'],['clear_at','Last personnel / apparatus clear of scene'],['available_at','Available']])fields[key]=personnelField(f,label,r[key]||(key==='dispatched_at'?r.started_at:''));const reason=personnelField(f,'Correction reason (required)','');button('Save verified correction',f,async()=>{if(current!==d)throw Error('Department changed');const p={response_status:st.value,reason:reason.value.trim()};for(const [k,v] of Object.entries(fields)){const x=v.value.trim();if(x&&(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(x)||!Number.isFinite(Date.parse(x))))throw Error('Use ISO timestamp with offset');p[k]=x?new Date(x).toISOString():null;}if(!p.dispatched_at||!p.reason)throw Error('Dispatch and reason required');await query(db.rpc('rj_response_edit',{c:r.call_id,svc:svc.value,p}));await refresh();notice('Response metrics saved');});button('Cancel',f,()=>f.remove());
}

// RC546: whole incident scene interval, not the sum of personal or service durations.
function rj546IncidentSceneMinutes(group){
 if(!group.length||group.some(r=>r.cancelled))return null;
 const responded=group.filter(r=>r.response_status==='responded');
 if(!responded.length||group.some(r=>!['responded','no_response','cancelled'].includes(r.response_status)))return null;
 const arrivals=responded.map(r=>r.scene_at?Date.parse(r.scene_at):NaN),clears=responded.map(r=>r.clear_at?Date.parse(r.clear_at):NaN);
 if(arrivals.some((a,i)=>!Number.isFinite(a)||!Number.isFinite(clears[i])||clears[i]<a))return null;
 return (Math.max(...clears)-Math.min(...arrivals))/60000;
}
// RC484: dependency-free charts, based on the filtered report, not demo data.
function rjGaryCharts(host,rows,minutes,year,section,wholeScope=false){
 host.replaceChildren();
 const groups=new Map();for(const r of rows){if(!groups.has(r.call_id))groups.set(r.call_id,[]);groups.get(r.call_id).push(r);}
 const calls=[...groups.values()];
 const status=g=>g[0].cancelled?'cancelled':g.some(r=>r.response_status==='responded')?'responded':g.some(r=>!r.response_status||r.response_status==='undetermined')?'undetermined':g.some(r=>r.response_status==='no_response')?'no_response':'cancelled';
 const counts={responded:0,no_response:0,cancelled:0,undetermined:0};calls.forEach(g=>counts[status(g)]++);
 const fire=rows.filter(r=>r.service==='fire').length,ems=rows.filter(r=>r.service==='ems').length;
 const pct=n=>calls.length?(100*n/calls.length).toFixed(1)+'%':'N/A';
 const tiles=el('div','',host);tiles.className='gary-tiles';tiles.dataset.analytics='overview';
 function tile(label,value,detail){const t=el('div','',tiles);t.className='gary-tile';el('small',label,t);el('strong',String(value),t);if(detail)el('small',detail,t);}
 tile('Unique calls',calls.length);tile('Fire calls',fire,'Joint calls included');tile('EMS calls',ems,'Joint calls included');tile('No scene response',counts.no_response,pct(counts.no_response)+' of filtered calls');tile('Responded',counts.responded,pct(counts.responded)+' of filtered calls');tile('Undetermined',counts.undetermined,'Requires review');if(wholeScope){const spans=calls.map(rj546IncidentSceneMinutes).filter(Number.isFinite);tile('Average incident on-scene time',spans.length?(spans.reduce((a,b)=>a+b,0)/spans.length).toFixed(1)+' min':'Unknown','First arrival to final clear · '+spans.length+' complete incident(s)');}
 function panel(title,caption){const p=el('div','',host);p.className='gary-panel';p.dataset.analytics=title==='Response performance'?'performance':title==='No-response staffing heatmap'||title==='Monthly no-response calls'?'no':title==='Personnel participation'?'staff':'overview';el('h4',title,p);if(caption)el('p',caption,p);return p;}
 function bar(parent,label,n,max,color){const line=el('div','',parent);line.className='gary-barline';el('span',label,line);const track=el('div','',line);track.className='gary-track';const fill=el('div','',track);fill.style.width=(max?100*n/max:0)+'%';fill.style.background=color;el('span',String(n),line);}
 const palette={responded:'#38a879',no_response:'#df6262',cancelled:'#d9a441',undetermined:'#87939e'};
 const breakdown=panel('Response breakdown','Unique incidents within current filters. Joint calls count once; any confirmed scene response takes precedence.');for(const [k,label] of [['responded','Responded'],['no_response','No response'],['cancelled','Cancelled'],['undetermined','Undetermined']])bar(breakdown,label,counts[k],calls.length,palette[k]);
 const local=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'numeric',weekday:'short',hour:'numeric',hourCycle:'h23'});
 function parts(r){const date=new Date(r.dispatched_at||r.started_at);if(!Number.isFinite(+date))return null;const p=Object.fromEntries(local.formatToParts(date).map(x=>[x.type,x.value]));return Number(p.year)===year?{month:Number(p.month)-1,day:['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].indexOf(p.weekday),hour:Number(p.hour)}:null;}
 const months=Array.from({length:12},()=>({fire:0,ems:0,no:0}));const heat=Array.from({length:6},()=>Array(7).fill(0));
 for(const r of rows){const p=parts(r);if(p&&(r.service==='fire'||r.service==='ems'))months[p.month][r.service]++;}
 for(const g of calls){if(status(g)!=='no_response')continue;const p=parts(g[0]);if(!p)continue;months[p.month].no++;if(p.day>=0&&p.hour>=0&&p.hour<24)heat[Math.floor(p.hour/4)][p.day]++;}
 const labels=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
 function monthly(title,caption,series){const p=panel(title,caption);const legend=el('div','',p);legend.className='gary-legend';for(const [key,label,color] of series){const t=el('span',label,legend);t.style.borderLeft='10px solid '+color;}const max=Math.max(1,...months.flatMap(m=>series.map(([k])=>m[k])));for(let i=0;i<12;i++){const line=el('div','',p);line.className='gary-month';el('strong',labels[i],line);const bars=el('div','',line);for(const [k,label,color] of series)bar(bars,label,months[i][k],max,color);}}
 monthly('Monthly call volume','Service counts; joint incidents appear in both services.',[['fire','Fire','#df6262'],['ems','EMS','#489be2']]);
 monthly('Monthly no-response calls','Unique incidents, grouped by local dispatch month.',[['no','No response','#df6262']]);
 const perf=panel('Response performance','Minutes · confirmed responded service rows only · n = valid timestamps. Unknown times excluded. P90 uses nearest rank.');
 const table=el('table','',perf);table.className='gary-table';const tr=el('tr','',el('thead','',table));for(const h of ['Metric','n','Avg','Median','P90'])el('th',h,tr);const tb=el('tbody','',table);
 for(const [svc,label] of [['fire','Fire'],['ems','EMS']]){if((section==='fire'||section==='ems')&&svc!==section)continue;for(const [i,name] of [[0,'Dispatch → sign-on'],[1,'Dispatch → apparatus'],[2,'Apparatus → scene'],[3,'Sign-on → scene'],[4,'Dispatch → scene'],[5,'First arrival → final clear'],[6,'Dispatch → clear'],[7,'Dispatch → available']]){if(svc==='ems'&&(i===1||i===2))continue;const v=rows.filter(r=>r.service===svc&&!r.cancelled&&r.response_status==='responded').map(r=>minutes(r)[i]).filter(Number.isFinite).sort((a,b)=>a-b);const n=v.length;const f=x=>n?x.toFixed(1):'—';const t=el('tr','',tb);for(const x of [label+' · '+name,n,f(v.reduce((a,b)=>a+b,0)/n),f((v[Math.floor((n-1)/2)]+v[Math.floor(n/2)])/2),f(v[Math.ceil(n*.9)-1])])el('td',String(x),t);}}
 const hp=panel('No-response staffing heatmap','Local dispatch time (Eastern). Counts, not rates; zero does not establish adequate coverage.');const grid=el('div','',hp);grid.className='gary-heat';el('span','',grid);for(const day of ['M','Tu','W','Th','F','Sa','Su'])el('strong',day,grid);const max=Math.max(1,...heat.flat());for(let i=0;i<6;i++){el('small',String(i*4).padStart(2,'0')+'–'+String((i+1)*4).padStart(2,'0'),grid);for(let j=0;j<7;j++){const n=heat[i][j];const cell=el('span',String(n),grid);cell.className='gary-cell';cell.style.background=n?'rgba(223,98,98,'+(.25+.75*n/max)+')':'rgba(56,168,121,.16)';cell.title=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'][j]+' '+i*4+':00–'+(i+1)*4+':00: '+n;}}
 const participation=panel('Personnel participation','Verified person-incidents, not unique firefighters. Joint calls counted once. Attendance does not establish scene response.');const scene=calls.reduce((n,g)=>n+Number(g[0].scene_members||0),0),station=calls.reduce((n,g)=>n+Number(g[0].station_members||0),0);bar(participation,'Scene',scene,Math.max(scene,station),'#489be2');bar(participation,'Station / standby',station,Math.max(scene,station),'#38a879');el('p',calls.filter(g=>status(g)==='no_response'&&Number(g[0].station_members)>0).length+' no-response calls with verified station/standby participation.',participation);
 if(section==='no'){const review=panel('Review coverage','Confirmed no-response only. Unknown dispatch status is not counted as zero response.');review.dataset.analytics='no';el('p',counts.undetermined+' incidents have undetermined response status. Use Reports & corrections to verify and classify them.',review);if(!counts.no_response)el('p','No confirmed no-response incidents in the selected filters. Review undetermined incidents before drawing staffing conclusions.',review);}
 if(section==='fire'||section==='ems'){const empty=rows.filter(r=>!r.cancelled&&r.response_status==='responded'&&minutes(r).some(Number.isFinite)).length;if(!empty){const p=panel('No usable response samples','Review imported dispatch logs or enter verified corrections. Unknown timestamps are not zero minutes.');p.dataset.analytics='performance';}}
 for(const p of host.querySelectorAll('[data-analytics]'))p.hidden=!(section==='overview'?p.dataset.analytics==='overview':section==='fire'||section==='ems'?p.dataset.analytics==='performance':p.dataset.analytics===section);
 if(!rows.length&&section)el('p','No incidents match these filters.',host);
}

// RC498: department-scoped burn permit registry. Calendar dates are inclusive local dates.
async function rjPermitRange(d,start,end){return await query(db.from('rj_burn_permits').select('*').eq('department_id',d).lte('starts_on',end).gte('ends_on',start).order('starts_on'));}
function rjPermitCard(p,host,edit){const box=el('section','',host);box.className='event-card';box.style.borderLeft='4px solid #f59e42';el('small','Burn permit · '+p.status,box);el('h3',p.permit_number+' · '+p.location,box);el('p',p.starts_on+' through '+p.ends_on+' (inclusive)',box);el('p','Permit holder: '+p.holder,box);el('p','Issued by: '+p.issued_by,box);if(p.conditions)el('p','Conditions: '+p.conditions,box);if(edit&&can(p.department_id,'events'))button('Edit / update status',box,()=>rjPermitForm(p.department_id,host,p));return box;}
async function openBurnPermits(){page='burnPermits';view();window.scrollTo(0,0);const d=current,host=clear('burnPermitsBody');el('p','Record permits already issued by the appropriate authority. A ReadyJake record does not authorize burning. Verify restrictions separately.',host);if(rj574State.config?.enabled)button('Weather & fire danger map',host,rj574Open);const controls=el('div','',host);if(can(d,'events'))button('+ Record issued permit',controls,()=>rjPermitForm(d,host));const filter=maintenanceSelect(controls,'Show permits',[['current','Current / upcoming'],['all','All records'],['past','Expired / closed']],'current');const list=el('div','',host);async function load(){list.replaceChildren();try{const records=await query(db.from('rj_burn_permits').select('*').eq('department_id',d).order('starts_on',{ascending:false}));if(current!==d||!list.isConnected)return;const today=dayKey(new Date());const shown=records.filter(p=>filter.value==='all'||(filter.value==='current'?p.status==='issued'&&p.ends_on>=today:p.status!=='issued'||p.ends_on<today));for(const p of shown)rjPermitCard(p,list,true);if(!shown.length)el('p','No matching permits.',list);}catch(e){el('p','Unable to load permits: '+e.message,list);}}filter.onchange=wrap(load);await load();}
function rjPermitForm(d,host,p=null){host.querySelector('.rj-permit-form')?.remove();const f=el('section','',host);f.className='rj-permit-form';host.prepend(f);el('h3',p?'Update burn permit':'Record issued burn permit',f);const no=personnelField(f,'Permit number',p?.permit_number||''),holder=personnelField(f,'Permit holder',p?.holder||''),loc=personnelField(f,'Burn location / address',p?.location||''),issuer=personnelField(f,'Issuing authority / officer',p?.issued_by||''),start=personnelField(f,'Valid from',p?.starts_on||dayKey(new Date()),'date'),end=personnelField(f,'Valid through (inclusive)',p?.ends_on||dayKey(new Date()),'date'),status=maintenanceSelect(f,'Status',[['issued','Issued'],['revoked','Revoked'],['closed','Closed']],p?.status||'issued'),conditions=el('textarea','',el('label','Conditions / restrictions',f));conditions.value=p?.conditions||'';const save=button('Save permit',f,async()=>{if(current!==d||!can(d,'events'))throw Error('Department changed or permission unavailable');const row={department_id:d,permit_number:no.value.trim(),holder:holder.value.trim(),location:loc.value.trim(),issued_by:issuer.value.trim(),starts_on:start.value,ends_on:end.value,status:status.value,conditions:conditions.value.trim()};if(!row.permit_number||!row.holder||!row.location||!row.issued_by||!row.starts_on||!row.ends_on||row.ends_on<row.starts_on)throw Error('Enter all required fields and a valid date range');save.disabled=true;try{await query(p?db.from('rj_burn_permits').update(Object.fromEntries(Object.entries(row).filter(([k])=>k!=='department_id'))).eq('id',p.id).eq('department_id',d):db.from('rj_burn_permits').insert(row));await openBurnPermits();notice('Burn permit saved');}finally{save.disabled=false}});button('Cancel',f,()=>f.remove());f.scrollIntoView({block:'nearest'});}

// RC499: test-only confidential PCR; no clinical data in general incident records or browser storage.
function rjCloseClinicalWindow(){const w=document.querySelector('dialog.rj-incident-window[data-clinical="true"]');if(w){w.replaceChildren();if(w.open)w.close();w.remove();}}
document.addEventListener('visibilitychange',()=>{if(document.hidden)rjCloseClinicalWindow();});
window.addEventListener('pagehide',rjCloseClinicalWindow);
async function rjPCRWorkspace(d,c,host){
 const w=host.closest('dialog');w.dataset.clinical='true';const uid=user?.id;
 const valid=()=>host.isConnected&&w.open&&current===d&&user?.id===uid&&!document.hidden;
 host.replaceChildren();el('p','TEST ONLY — use invented patients and fictional medical details. Do not enter real patient information. Closing or switching away discards unsaved entries.',host).className='muted';
 let data;try{data=await query(db.rpc('rj_pcr_workspace',{c:c.id}));}catch{throw Error('Clinical access unavailable. Contact your designated clinical lead.');}
 if(!valid())return;
 const refresh=async()=>{if(valid())await rjPCRWorkspace(d,c,host)};
 const safeAction=(label,parent,fn)=>{const b=button(label,parent,async()=>{if(!valid())return;b.disabled=true;try{await fn()}catch{if(valid())throw Error('Clinical action could not be completed. Verify access and required fields; retry without changing the submitted content.')}finally{if(b.isConnected)b.disabled=false}});return b};
 const date=v=>new Date(v).toLocaleString();
 if(data.lead){const section=el('details','',host);el('summary','Authorize verified on-scene responders',section);el('p','Only grant access after independently confirming actual on-scene participation. Pending, Station, Standby and Other do not qualify.',section);
 for(const person of data.scene||[]){const row=el('div','',section);el('p',(person.name||person.user_id)+(person.approved?' · Clinical access granted':' · Not granted'),row);safeAction(person.approved?'Revoke clinical access':'Grant clinical access',row,async()=>{if(!confirm(person.approved?'Revoke access for this responder?':'Confirm this responder was actually on scene and is authorized to view patient reports?'))return;await query(db.rpc('rj_pcr_scene_access',{c:c.id,u:person.user_id,allow_access:!person.approved}));await refresh()});}
 if(!data.scene?.length)el('p','No active verified on-scene responders.',section);}
 const fields=[['patient_name','Patient name (use Unknown if unidentified)'],['dob','Date of birth'],['chief_complaint','Chief complaint'],['history','Past medical history'],['medications','Medications'],['allergies','Allergies'],['findings','Assessment / findings'],['treatment','Treatment provided'],['disposition','Disposition / transfer']];
 const vitalFields=[['observed_at','Time obtained'],['bp','Blood pressure (mmHg)'],['pulse','Pulse (bpm)'],['spo2','Oxygen saturation (%)'],['respirations','Respirations (/min)'],['glucose','Blood glucose (mg/dL)'],['loc','Level of consciousness']];
 for(const r of data.reports||[]){const card=el('section','',host);el('h3','Signed patient report',card);el('p','Signed '+date(r.signed_at)+' · Author ID '+r.author_id,card);for(const [k,l] of fields){el('strong',l,card);const x=el('p',r.body[k]||'Not recorded',card);x.style.whiteSpace='pre-wrap';x.style.overflowWrap='anywhere'}el('h4','Vital signs',card);for(const v of r.body.vitals||[]){const x=el('div','',card);for(const [k,l] of vitalFields)el('p',l+': '+(k==='observed_at'&&v[k]?date(v[k]):v[k]||'Not recorded'),x)}
 el('h4','Addenda',card);for(const a of r.addenda||[]){el('p','Added '+date(a.signed_at)+' · Author ID '+a.author_id,card);const x=el('p',a.body,card);x.style.whiteSpace='pre-wrap';x.style.overflowWrap='anywhere'}
 const note=maintenanceNotes(card,'New addendum (original report remains unchanged)');note.maxLength=16000;note.autocomplete='off';const aid=crypto.randomUUID();safeAction('Sign addendum',card,async()=>{const n=note.value.trim();if(!n){alert('Enter addendum text.');return}if(!confirm('Permanently append this addendum with your identity and the current server time?'))return;await query(db.rpc('rj_pcr_addendum',{c:c.id,r:r.id,a:aid,n}));note.value='';await refresh()});}
 if(c.cancelled)return;
 const f=el('details','',host);el('summary','Create a new patient report',f);el('p','Complete and review all fields before signing. Separate reports may be created for different patients. Do not create a new report to correct an existing one.',f);
 const inputs={};for(const [k,l] of fields){const i=k==='dob'?personnelField(f,l,'','date'):k==='patient_name'?personnelField(f,l):maintenanceNotes(f,l);i.autocomplete='off';i.maxLength=k==='patient_name'?200:16000;inputs[k]=i;}
 const sets=[];const vitalsHost=el('div','',f);el('h4','Vital signs',vitalsHost);button('+ Add set of vitals',f,()=>{if(sets.length>=40)return;const box=el('section','',vitalsHost),v={};for(const [k,l] of vitalFields){const i=personnelField(box,l,'',k==='observed_at'?'datetime-local':'text');i.maxLength=200;i.autocomplete='off';v[k]=i;}sets.push(v);button('Remove unsigned set',box,()=>{sets.splice(sets.indexOf(v),1);box.remove()})});
 const rid=crypto.randomUUID();safeAction('Review and permanently sign report',f,async()=>{const p=Object.fromEntries(Object.entries(inputs).map(([k,i])=>[k,i.value.trim()]));if(!p.patient_name||!p.chief_complaint){alert('Enter a patient name (or Unknown) and chief complaint.');return}if(sets.some(v=>!v.observed_at.value)){alert('Enter observation time for each vital set.');return}p.vitals=sets.map(v=>Object.fromEntries(Object.entries(v).map(([k,i])=>[k,k==='observed_at'?new Date(i.value).toISOString():i.value.trim()])));if(!confirm('Sign and permanently lock this fictional patient report? Future corrections must be timestamped addenda.'))return;await query(db.rpc('rj_pcr_sign',{c:c.id,r:rid,p}));f.replaceChildren();await refresh()});
}

async function eventAutoSettings(d,root){
 const box=el('section','',root);el('h3','Automatic event attendance QR',box);
 try{const cfg=await query(db.rpc('rj_event_auto_config',{d,p:null}));const controls={};
 for(const [key,label] of [['enabled','Enable automatic attendance QR'],['training','Training'],['meetings','Meetings'],['work_sessions','Work sessions'],['calendar','Department-wide calendar events with QR attendance enabled'],['station','Show on station displays']]){const l=el('label','',box);const c=el('input','',l);c.type='checkbox';c.checked=cfg[key];l.append(document.createTextNode(' '+label));controls[key]=c;}
 const before=personnelField(box,'Minutes before start',String(cfg.before_minutes),'number');before.min='0';before.max='30';const after=personnelField(box,'Minutes after scheduled end',String(cfg.after_minutes),'number');after.min='0';after.max='240';
 button('Save automatic QR settings',box,async()=>{const p=Object.fromEntries(Object.entries(controls).map(([k,c])=>[k,c.checked]));p.before_minutes=Number(before.value);p.after_minutes=Number(after.value);if(!Number.isInteger(p.before_minutes)||p.before_minutes<0||p.before_minutes>30||!Number.isInteger(p.after_minutes)||p.after_minutes<0||p.after_minutes>240)throw Error('Choose valid minute intervals');await query(db.rpc('rj_event_auto_config',{d,p}));notice('Automatic QR settings saved. Changes apply on next scheduled run.');});
 el('p','Codes activate on the server every minute. Restricted calendar events are excluded. Attendance still requires an eligible signed-in member to scan and confirm.',box).className='muted';
 const list=el('div','',box);async function refresh(){list.replaceChildren();el('h4','Current attendance windows',list);const rows=await query(db.rpc('rj_event_auto_manage',{d,k:null,e:null,action:null}));if(!rows.length)el('p','No events currently in the automatic check-in window.',list);for(const r of rows){const line=el('div','',list);el('strong',r.title,line);el('p',(r.closed?'Closed':r.active?'Active':'Waiting for scheduler')+' · until '+new Date(r.expires_at).toLocaleString(),line);button(r.closed?'Reopen on next run':'Close check-in',line,async()=>{await query(db.rpc('rj_event_auto_manage',{d,k:r.kind,e:r.id,action:r.closed?'reopen':'close'}));await refresh();});}}await refresh();button('Refresh event status',box,refresh);
 }catch(e){el('p','Automatic QR settings unavailable: '+(e.message||e),box);}
}

async function eventAutoReminder(d,section){try{const rows=await query(db.rpc('rj_event_auto_reminders',{d}));if(current!==d||!section.isConnected||!rows?.length)return;const n=el('p','Attendance check-in open: '+rows.map(r=>r.title).join(' · ')+' — scan the event QR at the station or with your officer.',section);n.setAttribute('role','status');n.className='muted';}catch{ /* keep dashboard usable during SQL deployment */ }}

// RC502: authorized read-only member quick look; no client-side aggregation of restricted records.
async function rjQuickLook(d,u,parent,memberName=''){
 const box=el('section','',parent);box.className='rj-quicklook';el('h3','Member quick look',box);
 const picker=el('div','',box);picker.className='rj-quick-period';const out=el('div','',box);let seq=0;
 const today=new Date().toISOString().slice(0,10),year=today.slice(0,4);
 const range=el('div','',box);range.hidden=true;const from=personnelField(range,'From (UTC)',year+'-01-01','date'),to=personnelField(range,'Through (UTC)',today,'date');
 const controls=[];async function load(mode){const request=++seq;range.hidden=mode!=='custom';for(const [k,b] of controls){b.setAttribute('aria-pressed',String(k===mode));}const start=mode==='month'?today.slice(0,7)+'-01':mode==='all'?'1900-01-01':mode==='custom'?from.value:mode==='lastyear'?(Number(year)-1)+'-01-01':year+'-01-01';const end=mode==='custom'?to.value:mode==='lastyear'?(Number(year)-1)+'-12-31':today;out.replaceChildren();if(!start||!end||start>end){el('p','Choose a valid date range.',out);return;}el('p','Loading statistics…',out);
 try{const data=await query(db.rpc('rj537_quicklook',{d,u,from_day:start,to_day:end}));if(request!==seq||!box.isConnected||current!==d)return;out.replaceChildren();el('small',`${start} through ${end} · UTC · verified/recorded attendance`,out);const grid=el('div','',out);grid.className='rj-quick-grid';
 function metric(label,value,sub){const tile=el('div','',grid);tile.className='rj-quick-tile';el('small',label,tile);el('strong',String(value),tile);if(sub)el('small',sub,tile);}
 function ratio(label,n,total){metric(label,`${n} / ${total}`,total?`${Math.round(n/total*100)}%`:'No scheduled/logged events');}
 if(data.calls){ratio('Incident participation',data.calls.attended,data.calls.total);ratio('Fire participation',data.calls.fire_attended,data.calls.fire_total);ratio('EMS participation',data.calls.ems_attended,data.calls.ems_total);}
 if(data.training){ratio('Hosted training',data.training.attended,data.training.total);metric('Verified training hours',durationText(data.training.minutes),'Hosted + department-verified manual');}
 if(data.sessions){ratio('Meetings',data.sessions.meeting_attended,data.sessions.meeting_total);ratio('Work sessions',data.sessions.work_attended,data.sessions.work_total);if(data.sessions.work_minutes!=null)metric('Work session hours',durationText(data.sessions.work_minutes),'Individual recorded time');if(data.sessions.meeting_minutes!=null)metric('Meeting hours',durationText(data.sessions.meeting_minutes),'Individual recorded time');}
 if(data.qualifications){metric('Verified qualifications',data.qualifications.verified,'Current records');metric('Credential renewals',data.qualifications.due,`${data.qualifications.expired} expired · next 90 days`);}
 if(data.equipment){metric('Issued equipment',data.equipment.issued,'Currently assigned');metric('Equipment alerts',data.equipment.replacement_due,`${data.equipment.inspection_due} inspection(s) due · replacements within 90 days`);}
 if(!grid.childElementCount)el('p','No statistics available for your permissions or enabled modules.',out);
 el('small','Percentages use all logged non-cancelled incidents or started department events in the selected period, not membership eligibility or shift-adjusted totals. Joint calls count in both service categories; station/standby attendance counts. Meetings and work sessions include both attendance-only and department-wide attendance-enabled calendar events. Current credential and equipment counts ignore the date filter.',out);
 if(data.training){const history=el('details','',out);el('summary',`Verified training history (${data.training.history.length})`,history);for(const r of data.training.history){const line=el('div','',history);line.className='line';el('strong',r.title,line);el('p',r.completed.slice(0,10)+' · '+durationText(r.minutes)+' · '+r.source,line);}if(!data.training.history.length)el('p','No verified records in this period.',history);}
 rj526Export(d,u,out,data,start,end,memberName);
 if(u===user.id){const other=el('details','',out);el('summary','My portable training from other departments',other);button('View portable training',other,async()=>{const rows=await query(db.rpc('rj_my_training'));if(!other.isConnected||current!==d)return;other.querySelector('.rj-portable-quick')?.remove();const list=el('div','',other);list.className='rj-portable-quick';const filtered=rows.filter(r=>String(r.starts_at).slice(0,10)>=start&&String(r.starts_at).slice(0,10)<=end);el('p','All hosted verified training across accessible departments: '+durationText(filtered.reduce((n,r)=>n+Number(r.minutes||0),0)),list);for(const r of filtered)el('p',r.title+' · '+r.department+' · '+String(r.starts_at).slice(0,10)+' · '+durationText(r.minutes),list);el('small','This list includes local training too; do not add to the department total.',list);});}
 }catch(e){if(request===seq&&box.isConnected){out.replaceChildren();el('p',e?.code==='PGRST202'?'Quick look update required: run RC537.sql and reopen the member.':'Quick look unavailable: '+(e.message||e),out);}}}
 for(const [k,label] of [['month','This month'],['ytd','YTD'],['lastyear','Last year'],['all','Lifetime'],['custom','Custom']])controls.push([k,button(label,picker,()=>load(k))]);button('Apply dates',range,()=>load('custom'));await load('ytd');
}

// RC503: preserve original navigation buttons and their permission checks.
function rj503CompactDashboard(root,d,on,valid){
 const groups=[...root.querySelectorAll(':scope > .tile-group')];root.classList.add('rj504-compact');
 const menu=el('div','',root);menu.className='rj503-main-menu';
 const back=button('‹ All department menus',root,()=>show(null));back.className='rj503-menu-back';
 const scanRow=el('div','',root);scanRow.className='rj528n-scan-row';
 const addScan=(mode,title,subtitle,group)=>{const b=button('',scanRow,()=>openAttendanceScanner(null,mode));b.className='rj528n-scan group-'+group;b.dataset.group=group;b.dataset.mode=mode;el('strong',title,b);el('small',subtitle,b);return b;};
 addScan('scheduled','Scan QR','Meetings · Training · Work sessions','calendar');
 addScan('incident','Scan QR','Emergency incidents · Fire & EMS','operations');
 const attendanceGroup=groups.find(g=>g.dataset.rj572Group==='calendar');if(attendanceGroup&&!$('goCalendar').hidden){const b=button('Department calendar',attendanceGroup.querySelector('.tile-grid'),()=>$('goCalendar').click());b.className='group-calendar';b.dataset.group='calendar';}
 const show=selected=>{menu.hidden=!!selected;scanRow.hidden=!!selected;back.hidden=!selected;for(const group of groups){group.hidden=group!==selected;const grid=group.querySelector('.tile-grid');if(grid)grid.hidden=group!==selected;const heading=group.querySelector('h3');if(heading)heading.hidden=group!==selected;}if(selected){rj572Dashboard(selected,d,on,valid);selected.scrollIntoView({block:'nearest'});}};
 for(const group of groups){const title=group.querySelector('h3')?.textContent||'Department';const first=group.querySelector('.tile-grid button');if(!first)continue;const b=button(title+' ›',menu,()=>{if(valid()&&page==='home')show(group);});b.className=first.className;b.dataset.group=first.dataset.group||'';if(title==='Documents, reporting & analytics')b.textContent='Documents & reports ›';if(title==='Apparatus & operations')b.textContent='Apparatus & operations ›';}
 root.prepend(scanRow,menu,back);show(null);
}
function rj503BulkAttendance(host,event,roster,records,checkins,selfTraining=false){
 const section=el('section','',host);section.className='rj503-bulk';el('h3','Bulk training attendance',section);
 el('p','Select unverified attendees. QR arrivals are preselected. Existing verified records can be corrected individually below.',section);
 const duration=el('input','',el('label','Actual duration (hours:minutes)',section));duration.value=Math.floor(event.planned_minutes/60)+':'+String(event.planned_minutes%60).padStart(2,'0');duration.placeholder='2:00';
 const choices=[];const list=el('div','',section);for(const r of roster){if(records.some(x=>x.user_id===r.user_id))continue;const row=el('label','',list);const c=el('input','',row);c.type='checkbox';c.disabled=r.user_id===user.id&&!selfTraining;c.checked=!c.disabled&&checkins.some(x=>x.user_id===r.user_id);row.append(document.createTextNode((r.profiles?.display_name||r.user_id)+(c.disabled?' — independent review required':'')));if(!c.disabled)choices.push({c,id:r.user_id});}
 const select=button('Select all eligible',section,()=>{for(const {c} of choices)c.checked=true;});const clear=button('Clear selection',section,()=>{for(const {c} of choices)c.checked=false;});
 const status=el('p','',section);status.setAttribute('role','status');const actor=user.id,dept=current;
 const save=button('Verify selected attendance',section,async()=>{const match=/^(\d{1,2}):([0-5]\d)$/.exec(duration.value.trim());const m=match?Number(match[1])*60+Number(match[2]):0;const ids=choices.filter(x=>x.c.checked).map(x=>x.id);if(m<1||m>1440||!ids.length)throw Error('Enter valid duration and select attendees');if(!confirm('Verify '+ids.length+' training records?'))return;save.disabled=select.disabled=clear.disabled=duration.disabled=true;for(const {c} of choices)c.disabled=true;let done=0;const failures=[];try{for(const id of ids){if(user?.id!==actor||current!==dept){failures.push('Session or department changed; remaining records not attempted.');break;}try{await query(db.rpc('rj532_verify',{e:event.id,u:id,m}));done++;}catch(err){failures.push((roster.find(r=>r.user_id===id)?.profiles?.display_name||id)+': '+(err.message||String(err)));}}if(user?.id===actor&&current===dept){await loadTraining();notice('Verified '+done+' of '+ids.length+(failures.length?' | '+failures.join(' | '):' training records.'));if(failures.length)alert(failures.join('\n'));}}finally{save.disabled=select.disabled=clear.disabled=duration.disabled=false;for(const {c} of choices)c.disabled=false;}});save.disabled=!choices.length;
}

// RC505: persistent department readiness notices; no automatic clearance.

function rj505RenderAlerts(host,items){if(!Array.isArray(items)){el('p','Readiness alerts unavailable — confirm conditions directly.',host).className='rj505-warning';return;}if(!items.length)return;const box=el('div','',host);box.className='rj505-alerts';el('h3','Apparatus readiness alerts',box);for(const a of items){const row=el('div','',box);row.className='rj505-warning'+(a.kind==='out_of_service'?' rj505-red':'');el('strong',a.unit+' · '+a.name+' — '+(rj505Labels[a.kind]||a.kind),row);if(a.kind==='chains')el('p','Check actual road conditions. Remove chains before responding on dry pavement per department procedures.',row);if(a.note)el('p',a.note,row);if(a.changed_at)el('small','Recorded '+new Date(a.changed_at).toLocaleString(),row);}}
async function rj505DashboardAlerts(d,tiles){const actor=user?.id;const panel=el('div','',tiles);panel.className='rj505-dashboard';tiles.prepend(panel);const valid=()=>panel.isConnected&&current===d&&user?.id===actor;let busy=false;const refresh=async()=>{if(!valid()||busy)return;busy=true;try{const items=await query(db.rpc('rj_readiness_feed',{d}));if(!valid())return;panel.replaceChildren();panel.hidden=false;rj505RenderAlerts(panel,items);panel.hidden=Array.isArray(items)&&!items.length;}catch{if(valid()){panel.replaceChildren();panel.hidden=false;rj505RenderAlerts(panel,null);}}finally{busy=false;}};await refresh();if(!valid())return;const timer=setInterval(()=>{if(!valid()){clearInterval(timer);if(inScope())void rj513Load(d);return;}if(page==='home'&&!document.hidden)void refresh();},10000);}

function rj505UnitAlerts(card,a,d,items,manage){if(a.status==='Retired')return;const active=items.filter(x=>x.apparatus_id===a.id);rj505RenderAlerts(card,active);if(!manage)return;const panel=el('details','',card);el('summary','Readiness alerts / tire chains',panel);for(const k of ['chains','water','equipment','restricted']){const item=active.find(x=>x.kind===k);const b=button(item?'Clear: '+rj505Labels[k]:'Set: '+rj505Labels[k],panel,async()=>{if(current!==d)throw Error('Department changed');let n='';if(item){if(!confirm('Confirm this condition has been physically cleared?'))return;}else{n=prompt('Optional readiness note (500 characters maximum)','');if(n===null)return;}await query(db.rpc('rj_readiness_set',{d,a:a.id,k,enabled:!item,n}));await loadApparatus();});b.className=item?'rj505-active':'secondary';}}

// RC511: Department-managed members use existing profile and membership IDs,
// never an email/password or synthetic authentication account.
async function rj511ManagedMap(d){
 const rows=await query(db.rpc('rj511_managed_list',{d}));
 return new Map(rows.map(x=>[x.user_id,x]));
}
function rj511AddControl(parent,d,ranks){
 const host=el('div','',parent);host.className='rj511-member-admin';
 const form=el('div','',host);form.hidden=true;
 const toggle=button('+ Add department member',host,()=>{form.hidden=!form.hidden;toggle.setAttribute('aria-expanded',String(!form.hidden));if(!form.hidden)form.querySelector('input')?.focus();});
 host.prepend(toggle);toggle.setAttribute('aria-expanded','false');
 el('h3','Department-managed member',form);
 el('p','For members without a ReadyJake login. An email entered here is contact information only. To use the app, the member creates and confirms their own account, requests this department, then an administrator converts this profile.',form);
 const first=personnelField(form,'First name');first.maxLength=50;
 const last=personnelField(form,'Last name');last.maxLength=50;
 const rank=el('select','',el('label','Primary rank',form));el('option','No rank assigned',rank).value='';
 for(const r of ranks.filter(x=>!x.archived))el('option',r.name,rank).value=r.id;
 const radio=personnelField(form,'Radio identifier (optional)');radio.maxLength=24;
 const joined=personnelField(form,'Date joined (optional)','','date');joined.max=dayKey(new Date());
 const phone=personnelField(form,'Phone (optional)');phone.type='tel';phone.maxLength=80;
 const email=personnelField(form,'Email (optional)');email.type='email';email.maxLength=254;
 const status=el('p','',form);status.setAttribute('role','status');
 const save=button('Add member',form,async()=>{
  if(current!==d||!['admin','personnel'].includes(page))return;
  if(!first.value.trim()||!last.value.trim()){status.textContent='Enter first and last name.';return;}
  if(email.value&&!email.checkValidity()){status.textContent='Enter a valid email, or leave it blank.';return;}
  save.disabled=true;status.textContent='Saving…';
  try{await query(db.rpc('rj511_add_member',{d,n:(first.value.trim()+' '+last.value.trim()),rank:rank.value||null,radio:radio.value.trim(),joined:joined.value||null,phone:phone.value.trim(),email:email.value.trim()}));}
  catch(e){status.textContent=e.message||String(e);save.disabled=false;return;}
  status.textContent='Member added.';notice('Department-managed member added.');
  if(current===d){if(page==='personnel')await loadPersonnel();else if(page==='admin')await dashboard();}
 });
 button('Cancel',form,()=>{form.hidden=true;toggle.setAttribute('aria-expanded','false');}).className='secondary';
}
function rj511EditControl(parent,d,r,refresh){
 const details=el('details','',parent);el('summary','Department-managed profile',details);
 el('p','No app login. Attendance and records are entered by authorized officers. Use Convert to registered member when this person creates an account.',details);
 const name=personnelField(details,'Member name',r.display_name);name.maxLength=100;
 const joined=personnelField(details,'Date joined (optional)',r.managed.joined_on||'','date');joined.max=dayKey(new Date());
 const phone=personnelField(details,'Phone (optional)',r.managed.phone||'');phone.type='tel';phone.maxLength=80;
 const email=personnelField(details,'Email (optional)',r.managed.email||'');email.type='email';email.maxLength=254;
 const status=el('p','',details);status.setAttribute('role','status');
 const save=button('Save profile details',details,async()=>{
  if(current!==d)return;if(name.value.trim().length<2||email.value&&!email.checkValidity()){status.textContent='Check the name and optional email.';return;}
  save.disabled=true;try{await query(db.rpc('rj511_edit_member',{d,u:r.user_id,n:name.value.trim(),joined:joined.value||null,phone:phone.value.trim(),email:email.value.trim()}));}
  catch(e){status.textContent=e.message||String(e);save.disabled=false;return;}
  status.textContent='Saved.';notice('Member profile saved.');if(current===d)await refresh();
 });
 rj539ConvertControl(parent,d,r,refresh);
}


// RC512: scheduled in-app notifications; no email/SMS or critical paging.
function rj512Intervals(raw,min,max){
 if(!raw.trim())return [];
 const parts=raw.split(',').map(x=>x.trim());
 if(parts.length>10||parts.some(x=>!/^\d{1,4}$/.test(x)||Number(x)<min||Number(x)>max))
  throw Error('Enter up to 10 comma-separated whole numbers between '+min+' and '+max+'.');
 return [...new Set(parts.map(Number))].sort((a,b)=>b-a);
}
async function rj512Settings(d,parent){
 const old=parent.querySelector('.rj512-settings');if(old){old.remove();return;}
 const box=el('section','',parent);box.className='rj512-settings';
 el('h3','Automatic reminders',box);const status=el('p','Loading…',box);status.setAttribute('role','status');
 try{
 const cfg=await query(db.rpc('rj512_config',{d,p:null}));if(current!==d||!box.isConnected)return;
 status.textContent='Set reminder intervals, or leave a field blank to disable that category. Notifications appear in the member’s message center.';
 const checks={};for(const [k,label] of [['enabled','Enable automatic reminders'],['weekly_maintenance','Weekly open maintenance reminders'],['weekly_reviews','Weekly pending officer reviews']]){
  const l=el('label','',box),c=el('input','',l);c.type='checkbox';c.checked=cfg[k];l.append(document.createTextNode(' '+label));checks[k]=c;
 }
 const fields=[['training_hours','Training — hours before',1,168],['meeting_hours','Meetings, work sessions & department-wide events — hours before',1,168],['qualification_days','Qualifications — days before',0,365],['equipment_days','Equipment — days before',0,365],['inspection_days','Apparatus inspections — days before',0,90]];
 const inputs={};for(const [k,label] of fields)inputs[k]=personnelField(box,label,(cfg[k]||[]).join(', '));
 el('small','Use 0 for a due/overdue notice. Dates are evaluated in UTC; scheduled event times are displayed in your local time zone.',box).className='muted';
 const save=button('Save reminder settings',box,async()=>{
  if(current!==d||!box.isConnected)return;try{
   const p=Object.fromEntries(Object.entries(checks).map(([k,c])=>[k,c.checked]));for(const [k,,min,max] of fields)p[k]=rj512Intervals(inputs[k].value,min,max);
   save.disabled=true;await query(db.rpc('rj512_config',{d,p}));status.textContent='Saved. Changes apply on the next five-minute scheduled run.';notice('Reminder settings saved.');
  }catch(e){status.textContent=e.message||String(e);}finally{save.disabled=false;}
 });button('Close',box,()=>box.remove()).className='secondary';
 }catch(e){status.textContent='Reminder setup unavailable: '+(e.message||String(e));}
}
async function rj512Inbox(d,parent){
 const root=el('section','',parent);root.className='rj512-inbox';el('h3','Automatic reminders',root);
 const valid=()=>current===d&&page==='communications'&&root.isConnected;
 const result=el('div','',root);
 async function render(){
  result.replaceChildren();const data=await query(db.rpc('rj512_list',{d}));if(!valid())return;
  const rows=data.items||[];const count=Number(data.unread||0);el('p',count?count+' unread reminder'+(count===1?'':'s'):'No unread reminders.',result);
  if(count)button('Mark all reminders as read',result,async()=>{if(!valid())return;await query(db.rpc('rj512_read',{d,k:null}));await render();void refreshMessageBell();}).className='secondary';
  const history=el('details','',result);el('summary','Read current reminders',history);let old=0;
  for(const n of rows){
   const card=el('div','',n.read_at?history:result);card.className='line rj512-reminder';if(!n.read_at)card.classList.add('rj512-unread');else old++;
   el('strong',n.title,card);
   el('p',n.event_at?'Scheduled: '+new Date(n.event_at).toLocaleString():n.body,card);
   if(!n.read_at)button('Mark as read',card,async()=>{if(!valid())return;await query(db.rpc('rj512_read',{d,k:n.notice_key}));await render();void refreshMessageBell();});
  }
  history.hidden=!old;if(!rows.length)el('p','No current scheduled reminders.',result);
  if(count>rows.length)el('small','Showing up to 500 current notices. Mark all as read to clear the unread count.',result);
 }
 try{await render();}catch(e){if(valid())el('p','Reminders unavailable: '+(e.message||String(e)),result);}
}


// RC513: read-only, permission-scoped department command dashboard.
function rj513Officer(d){
 return !!d&&!!user&&members.some(m=>m.department_id===d&&rj520Active(m,depts)&&
  (m.role==='admin'||officerPermissions.some(p=>p.department_id===d)));
}
async function rj513Open(d){
 if(current!==d||!rj513Officer(d))return;
 page='command';view();window.scrollTo(0,0);await rj513Load(d);
}
// RC571 — filtered task queues retain the existing destination permissions.
async function rj571ReadAll(make){const out=[];for(let i=0;;i+=200){const batch=await query(make().range(i,i+199));out.push(...batch);if(batch.length<200)return out;}}
async function rj571Related(table,key,ids,columns='*',filter=q=>q){
 const out=[];for(let i=0;i<ids.length;i+=100){const group=ids.slice(i,i+100);out.push(...await rj571ReadAll(()=>filter(db.from(table).select(columns).in(key,group)).order(key).order('user_id')));}return out;
}
async function rj571OfficerQueue(d,kind,label,host,valid,go){
 const needed={manual:'training',hosted:'training',calls:'attendance',expired:'qualifications',overdue:'equipment',replacement:'equipment',equipmentInspection:'equipment',maintenance:'equipment',defects:'equipment',inspections:'equipment'}[kind];
 if(!valid()||(needed&&!can(d,needed)))return;
 host.replaceChildren();const panel=el('section','',host);panel.className='rj571-queue';
 const live=()=>valid()&&panel.isConnected&&(!needed||can(d,needed));
 const bar=el('div','',panel);bar.className='rj513-toolbar';el('h3',label,bar);button('Close',bar,()=>panel.remove()).className='secondary';
 const status=el('p','Loading outstanding records…',panel);status.setAttribute('role','status');
 const card=(title,sub,action,open)=>{const c=el('div','',panel);c.className='line';el('strong',title,c);if(sub)el('p',sub,c);if(action)button(action,c,()=>{if(live())return open();});return c;};
 const rows=(t)=>rj571ReadAll(()=>db.from(t).select('*').eq('department_id',d).order('id'));
 const origin={type:'command'},today=dayKey(new Date()),later=new Date();later.setDate(later.getDate()+90);const end=dayKey(later);
 try{
  let count=0;
  if(kind==='manual'){
   const [pending,roster,self]=await Promise.all([rj571ReadAll(()=>db.from('rj_manual_training').select('*').eq('department_id',d).eq('status','pending').order('id')),officerRoster(d,'training'),rj532SelfTraining(d)]);
   if(!live())return;
   for(const r of pending){count++;const c=card(r.title,[roster.find(x=>x.user_id===r.user_id)?.profiles?.display_name||'Former member',r.provider,r.completed_on,durationText(r.minutes)].filter(Boolean).join(' · '));if(r.description)el('p',r.description,c);evidencePanel('training',r,c);
    if(r.user_id===user.id&&!self){el('p','Another administrator must review your record.',c);continue;}
    for(const yes of [true,false])button(yes?'Verify':'Deny',c,async()=>{if(!live())return;const note=prompt('Review note (optional)','');if(note===null)return;await query(db.rpc('rj532_review',{x:r.id,decision:yes,note}));if(live())await rj513Load(d,'administrative');});
   }
  }else if(kind==='hosted'){
   const events=await rj571ReadAll(()=>db.from('rj_training_events').select('*').eq('department_id',d).eq('cancelled',false).order('id'));
   const ids=events.map(x=>x.id),[checkins,records]=await Promise.all([rj571Related('rj_training_checkins','event_id',ids,'event_id,user_id'),rj571Related('rj_training_records','event_id',ids,'event_id,user_id')]);
   if(!live())return;const verified=new Set(records.map(x=>x.event_id+'|'+x.user_id));
   for(const e of events.sort((a,b)=>new Date(b.starts_at)-new Date(a.starts_at))){const n=checkins.filter(x=>x.event_id===e.id&&!verified.has(x.event_id+'|'+x.user_id)).length;if(!n)continue;count+=n;card(e.title,new Date(e.starts_at).toLocaleString()+' · '+n+' awaiting verification','Verify attendance ›',()=>{rj571FocusTraining={scope:rj571Scope(d),id:e.id};return go('training',e);});}
  }else if(kind==='calls'){
   const calls=await rj571ReadAll(()=>db.from('rj_calls').select('*').eq('department_id',d).eq('cancelled',false).order('id'));
   const pending=await rj571Related('rj_call_submissions','call_id',calls.map(x=>x.id),'call_id,user_id,status',q=>q.eq('status','pending'));
   if(!live())return;for(const c of calls){const n=pending.filter(x=>x.call_id===c.id).length;if(!n)continue;count+=n;card(c.incident_number+' · '+c.kind,[new Date(c.started_at).toLocaleString(),n+' pending'].join(' · '),'Review incident attendance ›',async()=>{if(!live())return;page='calls';view();window.scrollTo(0,0);await loadCalls(new Date(c.started_at).getFullYear());if(current===d&&page==='calls'&&can(d,'attendance'))await rjOpenIncidentWindow('Incident attendance',d,c,h=>callAttendance(d,c,h,()=>loadCalls(new Date(c.started_at).getFullYear())));});}
  }else if(kind==='expired'){
   const [qs,roster]=await Promise.all([rj571ReadAll(()=>db.from('rj_qualifications').select('*').eq('department_id',d).eq('status','verified').lt('expires_on',today).order('id')),officerRoster(d,'qualifications')]);
   if(!live())return;for(const q of qs){count++;card(q.title,(roster.find(x=>x.user_id===q.user_id)?.profiles?.display_name||'Former member')+' · expired '+q.expires_on,'Open member certifications ›',()=>{rjDirectoryState.set(user.id+':personnel:'+d,{search:'',filter:'all',selected:q.user_id,account:'all'});rj571MemberTarget={scope:rj571Scope(d),id:q.user_id};return go('personnel');});}
  }else if(kind==='inspections'){
   const units=await rows('rj_apparatus');const checks=await rj571ReadAll(()=>db.from('rj_apparatus_inspections').select('*').eq('department_id',d).order('inspected_at',{ascending:false}).order('id'));
   if(!live())return;for(const a of units.filter(x=>x.status!=='Retired')){const last=checks.find(x=>x.apparatus_id===a.id);if(last&&last.result==='pass'&&Date.now()-new Date(last.inspected_at)<a.inspection_interval*86400000)continue;count++;card(a.unit_number+' · '+a.name,last?'Last inspection: '+new Date(last.inspected_at).toLocaleString()+' · '+last.result:'No inspection recorded','Open apparatus ›',()=>rj571AppOpen(d,a.id,'inspections'));}
  }else if(['overdue','replacement','equipmentInspection'].includes(kind)){
   const assets=await rows('rj_issued_equipment');if(!live())return;for(const x of assets.filter(x=>x.condition!=='Retired')){const date=kind==='equipmentInspection'?x.inspection_due:x.replacement_on;if(!date||!(kind==='overdue'?date<today:kind==='replacement'?date>=today&&date<=end:date<=today))continue;count++;card(x.item,[x.asset_number,x.condition,date].filter(Boolean).join(' · '),'Open equipment ›',()=>rj571OpenInventory(d,'assets',null,origin,x.id));}
  }else if(kind==='maintenance'){
   const orders=await rows('rj_maintenance_orders');if(!live())return;for(const o of orders.filter(x=>!['Resolved','Cancelled'].includes(x.status))){count++;card(o.title,[o.priority,o.status].filter(Boolean).join(' · '),'Open work order ›',()=>rj571OpenMaintenance(d,null,origin,o.id));}
  }else if(kind==='defects'){
   const data=await query(db.rpc('rj569_checks_list',{d}));if(!live())return;for(const x of (data.assets||[]).filter(rj571Issue)){count++;card(x.item,[x.asset_number,rj569Status(x).label,rj569bIssueNote(x)].filter(Boolean).join(' · '),'Open inventory check ›',()=>rj571OpenInventory(d,'checks',x.apparatus_id||'station',origin,x.id));}
  }
  if(live()){status.textContent=count?count+' outstanding '+(count===1?'record':'records'):'No outstanding records visible.';panel.scrollIntoView?.({block:'start'});}
 }catch(e){if(live())status.textContent='Unable to load this queue: '+(e.message||String(e));}
}

// RC584: a compact, read-only action center using existing role-scoped feeds.
function rj584Number(value){
 if(value===null||value===undefined||value===''||typeof value==='boolean')return null;
 const n=Number(value);return Number.isInteger(n)&&n>=0?n:null;
}
function rj584Tone(tones){return ['danger','warning','unknown','good'].find(t=>tones.includes(t))||'unknown';}
function rj584CountTone(n,severity='warning'){return n===null?'unknown':n>0?severity:'good';}
function rj584Response(snapshot,intel,hasIntel,now=Date.now()){
 const t=Date.parse(snapshot?.as_of);
 if(!Array.isArray(snapshot?.roster)||!Array.isArray(snapshot?.current)||!Array.isArray(snapshot?.plans)||!Number.isFinite(t)||now-t>45000||t-now>60000)return null;
 const counts=rj552Counts(rj552Index(snapshot),snapshot.roster,t);
 const targets=hasIntel&&Array.isArray(intel?.targets)&&Array.isArray(intel?.capabilities)&&intel.zone?intel.targets.filter(x=>rj584Number(x.personnel)>0):null;
 const general=targets?.find(x=>x.kind==='general');
 const head=general?.personnel??(!snapshot.general_target_unavailable?snapshot.general_target:null);
 const minimum=rj584Number(head),staffTone=minimum>0?(counts.initial<minimum?'danger':'good'):'unknown';
 const coverage=targets?targets.map(target=>({name:rj553Types[target.kind]||target.kind,match:rj553Match(rj553Available(snapshot,intel,t),target)})):[];
 const below=coverage.filter(x=>x.match.met<x.match.total).length;
 const tone=rj584Tone([staffTone,below?'danger':coverage.length?'good':'unknown',!general&&hasIntel?'unknown':'good',counts.unknown?'warning':'good',!snapshot.roster.length?'unknown':'good']);
 return {counts,minimum,coverage,below,tone,t,targetsKnown:!!targets};
}
async function rj513Load(d,selected=null){
 const actor=user?.id,root=$('commandPage'),host=clear('commandBody');
 if(current!==d||page!=='command'||!rj513Officer(d)||!rj552Allowed(d))return;
 root.dataset.department=d;root.dataset.actor=actor;
 el('h3',depts.find(x=>x.id===d)?.name||'Department',host);
 const toolbar=el('div','',host);toolbar.className='rj513-toolbar';
 const anchor=el('small','Checking enabled department modules…',host);anchor.setAttribute('role','status');
 const access=()=>[rj518IsAdmin(d),...['equipment','training','qualifications','attendance','network'].map(k=>can(d,k))].join('|');const permissions=access();
 const inScope=()=>!rj520Leaving&&current===d&&user?.id===actor&&page==='command'&&rj513Officer(d)&&rj552Allowed(d)&&anchor.isConnected;
 const valid=()=>inScope()&&access()===permissions;
 let menu=null;
 button('‹ Dashboard',toolbar,async()=>{if(!valid())return;page='home';view();window.scrollTo(0,0);await dashboard();}).className='secondary';
 button('Refresh action center',toolbar,()=>{if(inScope())return rj513Load(d,menu?.active||null);}).className='secondary';
 let mods;try{mods=await rj520Timed(()=>rj571Modules(d));}catch{if(valid())anchor.textContent='Department module settings unavailable. Select Refresh to retry.';return;}
 if(!valid())return;
 const on=k=>mods.has(k),equip=()=>can(d,'equipment'),training=()=>can(d,'training'),qual=()=>can(d,'qualifications'),attendance=()=>can(d,'attendance');
 const app=on('apparatus')||on('inspections'),inv=on('inventory'),maint=on('maintenance'),trainingOn=on('training_records'),calls=on('calls');
 const calendar=on('training_calendar')||on('district_calendar')||on('attendance');
 const sections=[['response','Response readiness']];
 if(app)sections.push(['apparatus','Apparatus readiness']);
 if(inv&&equip())sections.push(['equipment','Equipment readiness']);
 if(qual()||trainingOn&&training())sections.push(['personnel','Personnel readiness']);
 if(trainingOn&&training())sections.push(['development','Member development']);
 sections.push(['administrative','Administrative tasks'],['activity','Activity & events'],['tools','Department tools']);
 menu=rj581SectionMenu(host,sections,'‹ Action center');
 menu.shell.classList.add('rj584-menu');menu.shell.querySelector('.rj-section-menu').setAttribute('aria-label','Department readiness and action center sections');
 const panels=menu.panels,tiles={},groups={};
 for(const [k,label] of sections){
  const b=menu.buttons[k];b.replaceChildren();b.classList.add('rj584-tile');
  el('strong',label,b);const state=el('small','Checking…',b),summary=el('span','',b);summary.className='rj584-summary';b.dataset.tone='unknown';
  tiles[k]={b,state,summary,parts:new Map()};
  el('h3',label,panels[k]);const body=el('div','',panels[k]),queue=el('div','',panels[k]);groups[k]={body,queue};
 }
 anchor.textContent='Recorded administrative indicators · not a dispatch decision or operational clearance.';
 const labels={danger:'Action required',warning:'Review / upcoming',unknown:'Incomplete / unavailable',good:'No recorded flags',neutral:'Open section'};
 function setTile(key,part,tone,summary){
  if(!valid()||!tiles[key])return;
  const t=tiles[key];t.parts.set(part,{tone,summary});
  const parts=[...t.parts.values()],actual=rj584Tone(parts.filter(x=>x.tone!=='neutral').map(x=>x.tone));
  const overall=parts.every(x=>x.tone==='neutral')?'neutral':actual;
  t.b.dataset.tone=overall;t.state.textContent=labels[overall];t.summary.textContent=parts.map(x=>x.summary).filter(Boolean).slice(0,3).join(' · ');
 }
 function slot(key,part,loading='Checking records…'){
  if(!groups[key])return null;const x=el('div','',groups[key].body);x.className='rj584-source';el('p',loading,x);setTile(key,part,'unknown','Checking');return x;
 }
 const unavailable=(key,part,x,msg='Records unavailable — refresh to retry.')=>{if(!valid()||!x)return;x.replaceChildren();el('p',msg,x).className='muted';setTile(key,part,'unknown','Incomplete');};
 const action=(h,label,fn,allowed=()=>true)=>button(label,h,()=>{if(valid()&&allowed())return fn();});
 const go=async(target,event=null)=>{
  if(!valid())return;
  const gates={personnel:()=>on('personnel'),qualificationReview:qual,maintenance:()=>maint&&equip(),inventory:()=>inv&&equip(),calls:()=>calls&&attendance(),records:()=>trainingOn&&training(),training:()=>calendar||on('training_calendar'),attendance:()=>on('attendance')&&attendance(),apparatus:()=>app,inspections:()=>on('inspections')&&equip(),reports:()=>on('reports')&&rj518IsAdmin(d)};
  if(gates[target]&&!gates[target]())return;
  if(target==='apparatus'||target==='inspections')return rj571AppOpen(d,null,target);
  if(target==='inventory')return rj571OpenInventory(d,'departments',null,{type:'command'});
  if(target==='maintenance')return rj571OpenMaintenance(d,null,{type:'command'});
  if(event&&target==='training'){const dt=new Date(event.starts_at);calendarDay=dayKey(dt);calendarMonth=new Date(dt.getFullYear(),dt.getMonth(),1);calendarFilter='department';}
  page=target;view();window.scrollTo(0,0);
  if(target==='personnel')await loadPersonnel();else if(target==='calls')await loadCalls();
  else if(target==='qualificationReview')await loadQualificationReview();
  else if(target==='training'||target==='records')await loadTraining();
  else if(target==='attendance'){rj573AttendanceState.selected=null;await loadAttendance();}
  else if(target==='reports')await loadOfficeModule('reports');
 };
 function row(h,key,label,value,tone,kind=null,target=null){
  const open=kind?()=>rj571OfficerQueue(d,kind,label,groups[key].queue,()=>valid()&&menu.active===key,go):target?()=>go(target):null;
  const b=open?action(h,'',open):el('div','',h);b.className='rj513-task rj584-row';b.dataset.tone=tone;el('span',label,b);
  el('strong',value===null?'Unknown':String(value),b);if(open)el('span','›',b).setAttribute('aria-hidden','true');
 }
 function num(h,key,label,val,severity='warning',kind=null,target=null){const n=rj584Number(val),tone=rj584CountTone(n,severity);row(h,key,label,n,tone,kind,target);return {n,tone};}
 const allTone=rows=>rj584Tone(rows.map(r=>r.tone));
 const textCount=(n,s)=>n===null?'Unknown '+s:n+' '+s;
 const cmdSlots={};
 for(const key of ['apparatus','equipment','personnel','administrative','activity'])if(groups[key])cmdSlots[key]=slot(key,'command');

 // Response: refresh its own data without closing a section or disturbing queues.
 const response=slot('response','coverage');
 action(groups.response.body,'Open live availability & forecast ›',rj552Open);
 if(rj553Allowed(d))action(groups.response.body,'Open full staffing & readiness intelligence ›',()=>rj553Open(d),()=>rj553Allowed(d));
 let responseBusy=false,responseStamp=0;
 async function refreshResponse(){
  if(!valid()||responseBusy)return;
  if(document.hidden)return;responseBusy=true;
  try{
   const canIntel=rj553Allowed(d);
   const [s,i]=await Promise.allSettled([
    rj520Timed(signal=>query(rj520Signal(db.rpc('rj554_snapshot',{d}),signal))).catch(()=>rj520Timed(signal=>query(rj520Signal(db.rpc('rj552_snapshot',{d}),signal))).then(x=>({...x,general_target_unavailable:true}))),
    canIntel?rj520Timed(signal=>query(rj520Signal(db.rpc('rj553_intel',{d}),signal))):Promise.resolve(null)
   ]);
   if(!valid())return;
   const snapshot=s.status==='fulfilled'?s.value:null,intel=i.status==='fulfilled'?i.value:null;
   const data=navigator.onLine===false?null:rj584Response(snapshot,intel,canIntel);
   if(!data){responseStamp=0;unavailable('response','coverage',response,'Current staffing unavailable. Open Response Availability or refresh.');return;}
   responseStamp=data.t;response.replaceChildren();
   el('p',data.counts.initial+' confirmed initial responders · '+(data.minimum>0?data.minimum+' general staffing target':'no confirmed general target'),response);
   el('small','Snapshot '+rj552Time(data.t)+' · auto refreshes while open',response);
   row(response,'response','No current availability report',data.counts.unknown,rj584CountTone(data.counts.unknown));
   row(response,'response','Delayed / standby',data.counts.delayed+data.counts.standby,'neutral');
   for(const c of data.coverage){
    const box=el('section','',response);box.className='rj584-coverage';
    el('h4',c.name,box);el('p',c.match.met===c.match.total?'All configured minimums met':(c.match.total-c.match.met)+' of '+c.match.total+' minimums below target',box);
    for(const r of c.match.requirements)row(box,'response',r.label,r.actual+' / '+r.required,r.actual<r.required?'danger':'good');
   }
   if(!data.targetsKnown||!data.coverage.length)el('p','Qualification target coverage unavailable or not configured.',response).className='muted';
   el('small','Cross-trained people count once in headcount and once in each capability. These are qualification counts, not assigned crews.',response);
   setTile('response','coverage',data.tone,data.counts.initial+'/'+(data.minimum>0?data.minimum:'—')+' initial'+(data.coverage.length?' · '+data.below+'/'+data.coverage.length+' targets below':' · capability coverage incomplete'));
  }catch{if(valid()){responseStamp=0;unavailable('response','coverage',response);}}finally{responseBusy=false;}
 }
 void refreshResponse();
 const timer=setInterval(()=>{if(!valid()){clearInterval(timer);if(inScope())void rj513Load(d);return;}if(navigator.onLine===false||responseStamp&&Date.now()-responseStamp>45000){responseStamp=0;unavailable('response','coverage',response,'Staffing snapshot out of date — refresh when connected.');}if(!document.hidden&&!responseBusy&&navigator.onLine!==false)void refreshResponse();},15000);

 // Original command RPC supplies the existing counts and destination-specific queues.
 async function loadCommand(){
  try{
   const data=await rj520Timed(signal=>query(rj520Signal(db.rpc('rj513_command',{d}),signal)));
   if(!valid())return;if(!data||typeof data!=='object')throw Error('Command feed unavailable');
   if(Number.isFinite(Date.parse(data.as_of)))anchor.textContent='Recorded data: '+new Date(data.as_of).toLocaleString()+' · not operational clearance. Refresh for updated records.';
   const openWork=maint&&equip();
   const a=cmdSlots.apparatus;
   if(a){
    a.replaceChildren();const rows=[];let due=null,outCount=null,restrictionCount=null;
    if(Array.isArray(data.apparatus)){
     const units=data.apparatus.filter(x=>x.status!=='Retired');
     const alertsKnown=Array.isArray(data.alerts),allAlerts=alertsKnown?data.alerts:[];
     const out=units.filter(x=>x.status==='Out of service'||allAlerts.some(v=>v.apparatus_id===x.id&&v.kind==='out_of_service')).length;
     const restricted=units.filter(x=>x.status!=='Out of service'&&!allAlerts.some(v=>v.apparatus_id===x.id&&v.kind==='out_of_service')&&(x.status!=='In service'||allAlerts.some(v=>v.apparatus_id===x.id))).length;outCount=out;restrictionCount=restricted;if(!alertsKnown){rows.push({n:null,tone:'unknown'});el('p','Apparatus restriction feed unavailable.',a);}
     rows.push({n:out,tone:units.length?rj584CountTone(out,'danger'):'unknown'},{n:restricted,tone:units.length?rj584CountTone(restricted):'unknown'});
     el('p',units.length+' recorded non-retired units',a);if(!units.length)el('p','No apparatus recorded.',a);
     for(const u of units){const alerts=allAlerts.filter(x=>x.apparatus_id===u.id);const b=action(a,'',()=>rj571AppOpen(d,u.id,on('apparatus')?'apparatus':'inspections'),()=>on('apparatus')||on('inspections'));b.className='rj513-unit';b.dataset.tone=u.status==='Out of service'||alerts.some(x=>x.kind==='out_of_service')?'danger':u.status!=='In service'||alerts.length?'warning':alertsKnown?'good':'unknown';el('strong',(u.unit||u.unit_number||'Unit')+' · '+u.name,b);el('span',u.status,b).className='rj513-status';for(const v of alerts){el('small',rj505Labels[v.kind]||v.kind,b);if(v.note)el('small',v.note,b);}}
    }else{rows.push({n:null,tone:'unknown'});el('p','Apparatus service-status records unavailable.',a);}
    if(on('inspections')&&equip()){due=num(a,'apparatus','Inspections / follow-up due',data.inspections?.due,'warning','inspections');rows.push(due);}
    setTile('apparatus','command',allTone(rows),textCount(outCount,'out of service')+(restrictionCount?' · '+restrictionCount+' limited':'')+(due?' · '+textCount(due.n,'checks due'):''));
   }
   const e=cmdSlots.equipment;
   if(e){
    e.replaceChildren();const v=data.equipment;
    const rows=[num(e,'equipment','Replacement overdue',v?.overdue,'danger','overdue'),num(e,'equipment','Replacement due within 90 days',v?.replacement_due,'warning','replacement'),num(e,'equipment','Inspections due',v?.inspection_due,'warning','equipmentInspection')];
    setTile('equipment','command',allTone(rows),textCount(rows[0].n,'overdue')+' · '+textCount(rows[1].n,'replacement due')+' · '+textCount(rows[2].n,'checks due'));
   }
   const p=cmdSlots.personnel;
   if(p){
    p.replaceChildren();const q=data.qualifications;
    if(qual()){
     const expired=num(p,'personnel','Expired qualifications',q?.expired,'danger',on('personnel')?'expired':null,on('personnel')?null:'qualificationReview');
     const soon=num(p,'personnel','Expiring within 90 days',q?.expiring,'warning',null,on('personnel')?'personnel':'qualificationReview');
     setTile('personnel','command',allTone([expired,soon]),textCount(expired.n,'expired')+' · '+textCount(soon.n,'expiring'));
    }else{setTile('personnel','command','neutral','');}
   }
   const admin=cmdSlots.administrative;admin.replaceChildren();const reviews=[],work=[];
   if(trainingOn&&training())reviews.push(num(admin,'administrative','Manual training awaiting review',data.manual_training?.pending_manual,'warning','manual'));
   if(on('training_calendar')&&training())reviews.push(num(admin,'administrative','Training QR arrivals awaiting review',data.hosted_training?.pending_arrivals,'warning','hosted'));
   if(calls&&attendance())reviews.push(num(admin,'administrative','Incident attendance awaiting review',data.calls?.pending,'warning','calls'));
   if(qual())reviews.push(num(admin,'administrative','Pending qualifications',data.qualifications?.pending,'warning',null,'qualificationReview'));
   if(openWork){work.push(num(admin,'administrative','Open maintenance work orders',data.maintenance?.open,'warning','maintenance'));work.push(num(admin,'administrative','Urgent work orders',data.maintenance?.urgent,'danger','maintenance'));}
   const reviewTotal=reviews.length&&reviews.every(x=>x.n!==null)?reviews.reduce((sum,x)=>sum+x.n,0):null;
   const summary=[reviews.length?textCount(reviewTotal,'reviews'):null,work.length?textCount(work[0].n,'work orders'):null].filter(Boolean).join(' · ');
   if(!reviews.length&&!work.length)el('p','No review queues enabled for your current role.',admin);
   setTile('administrative','command',reviews.length||work.length?allTone([...reviews,...work]):'neutral',summary||'No enabled review queues');
   const activity=cmdSlots.activity;activity.replaceChildren();
   if(data.personnel)row(activity,'activity','Active personnel',rj584Number(data.personnel.active),'neutral',null,on('personnel')?'personnel':null);
   if(data.calls&&calls&&attendance())row(activity,'activity','Incidents YTD',rj584Number(data.calls.ytd),'neutral',null,'calls');
   if((data.manual_training||data.hosted_training)&&trainingOn&&training())row(activity,'activity','Verified recorded training YTD',((Number(data.manual_training?.minutes||0)+Number(data.hosted_training?.minutes||0))/60).toLocaleString(undefined,{maximumFractionDigits:1})+' h','neutral',null,'records');
   if(Array.isArray(data.events)){el('h4','Upcoming department events',activity);for(const e of data.events){const b=action(activity,'',()=>go(e.destination,e));b.className='rj513-event';el('strong',e.title,b);el('small',e.category+' · '+new Date(e.starts_at).toLocaleString(),b);}if(!data.events.length)el('p','No upcoming department-wide events recorded.',activity);}
   if(calendar)action(activity,'Open calendar ›',()=>go('training'));
   setTile('activity','command','neutral',Array.isArray(data.events)?data.events.length+' upcoming events':'Recorded activity');
  }catch{for(const [k,x] of Object.entries(cmdSlots))unavailable(k,'command',x);}
 }
 void loadCommand();
 if(groups.apparatus){action(groups.apparatus.body,'Open apparatus workspace ›',()=>go(on('apparatus')?'apparatus':'inspections'));if(on('inspections')&&equip())action(groups.apparatus.body,'Open apparatus inspections ›',()=>go('inspections'));}
 if(groups.equipment){
  const checks=slot('equipment','checks');
  void (async()=>{try{
   const result=await rj520Timed(signal=>query(rj520Signal(db.rpc('rj569_checks_list',{d}),signal)));
   if(!valid()||!equip())return;if(!Array.isArray(result?.assets))throw Error('Inventory checks unavailable');
   checks.replaceChildren();const count=result.assets.filter(rj571Issue).length;
   const unknown=result.assets.filter(x=>rj569Status(x).tone==='unknown').length;
   row(checks,'equipment','Inventory discrepancies',count,result.assets.length?rj584CountTone(count,'danger'):'unknown','defects');
   row(checks,'equipment','Missing / unknown current check',unknown,unknown?'unknown':'good');
   el('small',result.assets.length+' visible assets · check condition and location records.',checks);
   setTile('equipment','checks',count?'danger':unknown||!result.assets.length?'unknown':'good',result.assets.length?count+' discrepancies'+(unknown?' · '+unknown+' checks unknown':''):'No assets recorded');
  }catch{unavailable('equipment','checks',checks);}})();
  action(groups.equipment.body,'Open equipment inventory ›',()=>go('inventory'),equip);
  action(groups.equipment.body,'Open inventory checks ›',()=>rj571OpenInventory(d,'checks',null,{type:'command'}),equip);
 }
 if(groups.personnel){
  const details=slot('personnel','requirements');
  void (async()=>{try{
   const data=await rj520Timed(signal=>query(rj520Signal(db.rpc('rj535_readiness',{d}),signal)));
   if(!valid()||!rj514Allowed(d))return;if(!Array.isArray(data?.members))throw Error('Member readiness unavailable');
   details.replaceChildren();const rows=data.members,flags=[],notes=[];
   if(trainingOn&&training()){
    const has=rows.filter(x=>rj584Number(x.training?.requirements)>0), incomplete=has.filter(x=>rj584Number(x.training.complete)!==null&&x.training.complete<x.training.requirements).length;
    const unknown=!has.length||has.some(x=>rj584Number(x.training.complete)===null)||rows.some(x=>!x.training);
    row(details,'personnel','Members with unmet annual training targets',unknown&&!incomplete?null:incomplete,incomplete?'warning':unknown?'unknown':'good',null,'records');
    flags.push(incomplete?'warning':unknown?'unknown':'good');notes.push(incomplete?incomplete+' members below annual targets':unknown?'Annual targets incomplete':'Annual targets met');
    el('small','Annual targets in progress are not overdue by default.',details);
   }
   if(qual()){
    const q=rows.filter(x=>x.qualifications), verified=q.reduce((s,x)=>s+(rj584Number(x.qualifications.verified)||0),0), noDate=q.reduce((s,x)=>s+(rj584Number(x.qualifications.no_date)||0),0), unknown=!rows.length||q.length!==rows.length||q.some(x=>rj584Number(x.qualifications.no_date)===null||rj584Number(x.qualifications.verified)===null);
    row(details,'personnel','Verified credentials with unknown expiration',unknown&&!noDate?null:noDate,noDate?'warning':unknown||!verified?'unknown':'good',null,on('personnel')?'personnel':'qualificationReview');flags.push(noDate?'warning':unknown||!verified?'unknown':'good');if(noDate)notes.push(noDate+' dates unknown');
    const aq=rows.filter(x=>x.apparatus_qualifications),expired=aq.reduce((n,x)=>n+(rj584Number(x.apparatus_qualifications.expired)||0),0);
    if(aq.length){row(details,'personnel','Expired apparatus qualifications',expired,rj584CountTone(expired,'danger'),null,on('personnel')?'personnel':null);flags.push(rj584CountTone(expired,'danger'));if(expired)notes.push(expired+' apparatus quals expired');}
   }
   setTile('personnel','requirements',rj584Tone(flags),notes.join(' · ')||'Member record review');
  }catch{unavailable('personnel','requirements',details);}})();
  if(rj514Allowed(d))action(groups.personnel.body,'Open member readiness records ›',()=>rj514Open(d),()=>rj514Allowed(d));
  if(on('personnel'))action(groups.personnel.body,'Open member directory ›',()=>go('personnel'));
  if(qual())action(groups.personnel.body,'Open certification review ›',()=>go('qualificationReview'),qual);
  if(trainingOn&&training())action(groups.personnel.body,'Open training requirements ›',()=>go('records'),training);
 }
 if(groups.development){
  const dev=slot('development','progress');
  void (async()=>{try{
   const x=await rj520Timed(signal=>query(rj520Signal(db.rpc('rj576_list',{d}),signal)));
   if(!valid()||!training())return;if(!x?.officer||!Array.isArray(x.assignments))throw Error('Officer development records unavailable');
   dev.replaceChildren();const a=x.assignments.filter(v=>v.status==='active');if(a.some(v=>!Array.isArray(v.tasks)))throw Error('Incomplete development data');
   const awaiting=a.filter(v=>v.tasks.length>0&&rj576Signed(v)===v.tasks.length).length,overdue=a.filter(v=>v.due_on&&v.due_on<dayKey(new Date())).length;
   for(const service of ['fire','ems','shared']){const list=a.filter(v=>v.service===service);row(dev,'development',rj576Service(service)+' track · active',list.length,'neutral');}
   row(dev,'development','Awaiting officer approval',awaiting,rj584CountTone(awaiting));
   row(dev,'development','Past recorded target date',overdue,rj584CountTone(overdue));
   if(!a.length)el('small','No active development assignments recorded.',dev);
   el('small','Development progress does not grant operational qualification.',dev);
   setTile('development','progress',awaiting||overdue?'warning':a.length?'good':'unknown',a.length+' active · '+awaiting+' awaiting approval');
  }catch{unavailable('development','progress',dev);}})();
  action(groups.development.body,'Open Fire & EMS member development ›',()=>rj576Open(d),training);
 }
 if(maint&&equip())action(groups.administrative.body,'Open work orders ›',()=>go('maintenance'),equip);
 const tools=groups.tools.body;
 if(can(d,'network'))void rj524Directory(d,tools);
 rj527DuePanel(d,tools);
 if(rj518IsAdmin(d))action(tools,'Department setup & bulk imports ›',()=>rj518Open(d),()=>rj518IsAdmin(d));
 if(rj518IsAdmin(d)&&on('reports'))action(tools,'Department reports ›',()=>go('reports'),()=>rj518IsAdmin(d));
 setTile('tools','links','neutral','Reminders & department tools');
 if(selected&&panels[selected])menu.show(selected,false);
}

// RC514: department administrative readiness; not operational authorization.
function rj514Indicators(row){
 const checks=[];
 const add=(name,tone,description)=>checks.push({name,tone,description});
 const t=row.training,q=row.qualifications,e=row.equipment;
 if(t){
  const remaining=t.requirements-t.complete;
  add('Annual training',remaining>0||t.pending>0?'warning':t.requirements?'normal':'unknown',
   (t.requirements?t.complete+' / '+t.requirements+' targets complete':'No configured targets')+' · '+durationText(t.minutes)+(t.pending?' · '+t.pending+' awaiting review':''));
 }
 if(q){
  add('Certifications / credentials',q.expired?'danger':q.expiring||q.pending?'warning':q.verified?'normal':'unknown',
   q.verified+' verified · '+q.expired+' expired · '+q.expiring+' due within 90 days'+(q.pending?' · '+q.pending+' pending':''));
 }
 if(e){
  add('Issued equipment',e.overdue||e.condition_alerts?'danger':e.due||e.inspections?'warning':!e.issued||e.unknown_condition?'unknown':'normal',
   e.issued+' assigned · '+e.overdue+' overdue · '+e.due+' due within 90 days · '+e.inspections+' inspections due'+(e.condition_alerts?' · '+e.condition_alerts+' condition alerts':''));
 }
 const tone=['danger','warning','unknown'].find(x=>checks.some(c=>c.tone===x))||(checks.length?'normal':'unknown');
 return {checks,tone};
}
function rj514Trend(p){
 // Only describe a recorded comparison when both periods have enough logged opportunities.
 if(Number(p.recent_total)<3||Number(p.previous_total)<3)return null;
 const recent=100*p.recent/p.recent_total, previous=100*p.previous/p.previous_total;
 return Math.round(recent-previous);
}
function rj514Allowed(d){return rj513Officer(d)&&['training','attendance','qualifications','equipment'].some(k=>can(d,k))}
async function rj514Open(d){
 if(current!==d||!rj514Allowed(d))return;
 page='readiness';view();window.scrollTo(0,0);await rj514Load(d);
}
async function rj514Load(d){
 const actor=user?.id,root=$('readinessPage'),host=clear('readinessBody');
 if(current!==d||page!=='readiness'||!rj514Allowed(d))return;
 root.dataset.department=d;root.dataset.actor=actor;
 const valid=()=>current===d&&user?.id===actor&&page==='readiness'&&rj514Allowed(d)&&status.isConnected;
 const toolbar=el('div','',host);toolbar.className='rj514-toolbar';
 button('‹ Readiness & action center',toolbar,()=>rj513Open(d)).className='secondary';
 button('Refresh',toolbar,()=>rj514Load(d)).className='secondary';
 const status=el('p','Loading recorded readiness…',host);status.setAttribute('role','status');
 let data;try{data=await query(db.rpc('rj535_readiness',{d}));}catch(e){if(valid())status.textContent=e?.code==='PGRST202'?'Readiness update required: run RC535.sql, then select Refresh.':'Readiness unavailable: '+(e.message||String(e));return}
 if(!valid())return;
 status.textContent=depts.find(x=>x.id===d)?.name+' · '+data.year+' · refreshed '+new Date(data.as_of).toLocaleString();
 status.className='muted';
 el('p','Administrative records only. These indicators do not establish fitness for duty, operational qualification, or permission to respond.',host).className='rj514-caution';
 if(can(d,'training'))void rj576ReadinessSummary(host,d,valid);
 const all=(data.members||[]).map(r=>({...r,indicator:rj514Indicators(r)}));
 const labels={danger:'Action required',warning:'Review / upcoming',unknown:'Insufficient records',normal:'No flagged records'};
 const tones=['danger','warning','unknown','normal'];
 const filters=el('div','',host);filters.className='rj514-toolbar';
 const search=personnelField(filters,'Search members','');search.type='search';
 const account=el('select','',el('label','Account type',filters));
 for(const [v,t] of [['all','All members'],['managed','Department managed'],['registered','Registered']])el('option',t,account).value=v;
 const trend=el('select','',el('label','Participation view',filters));
 el('option','All participation',trend).value='all';el('option','Recorded rate declined (any category)',trend).value='declined';
 trend.disabled=!data.participation;
 const summaries=el('div','',host);summaries.className='rj514-summary';
 let selected='all';const summaryButtons=[];
 for(const k of ['all',...tones]){
  const b=button('',summaries,()=>{selected=k;draw()});b.className='rj514-summary-button';b.dataset.tone=k;
  el('strong',String(k==='all'?all.length:all.filter(x=>x.indicator.tone===k).length),b);
  el('span',k==='all'?'Active members':labels[k],b);summaryButtons.push([k,b]);
 }
 const links=el('div','',host);links.className='rj514-toolbar';
 async function go(target){
  if(!valid())return;page=target;view();window.scrollTo(0,0);
  if(target==='records')await loadTraining();else if(target==='inventory')await loadInventory();else if(target==='qualificationReview')await loadQualificationReview();else if(target==='personnel')await loadPersonnel();
 }
 if(data.training)button('Training requirements / reviews',links,()=>go('records'));
 if(data.qualifications)button('Qualification review',links,()=>go('qualificationReview'));
 if(data.equipment)button('Equipment inventory',links,()=>go('inventory'));
 if(data.personnel)button('Member directory',links,()=>go('personnel'));
 if(data.equipment)el('p',data.inventory_unassigned+' active inventory items not currently assigned to a member (may be spare stock or apparatus equipment; not classified as missing).',host);
 el('small','Annual targets use current department requirements, UTC calendar year and recorded department-verified training only. Unmet annual targets are shown in amber, not marked overdue. Qualification and replacement alerts use a 90-day horizon; no universal credential or PPE requirement is imposed.',host);
 const count=el('p','',host);count.setAttribute('role','status');
 const list=el('div','',host);list.className='rj514-members';
 function badge(parent,tone,label){const b=el('span',label||labels[tone],parent);b.className='rj514-badge';b.dataset.tone=tone;}
 function hasDecline(x){return (x.participation||[]).some(p=>{const n=rj514Trend(p);return n!==null&&n<0})}
 function draw(){
  if(!valid())return;
  for(const [k,b] of summaryButtons)b.setAttribute('aria-pressed',String(selected===k));
  const shown=all.filter(x=>(selected==='all'||x.indicator.tone===selected)
   &&(account.value==='all'||(account.value==='managed'?x.department_managed:!x.department_managed))
   &&(trend.value!=='declined'||hasDecline(x))
   &&String(x.display_name||'').toLowerCase().includes(search.value.trim().toLowerCase()))
   .sort((a,b)=>tones.indexOf(a.indicator.tone)-tones.indexOf(b.indicator.tone)||String(a.display_name).localeCompare(String(b.display_name)));
  count.textContent=shown.length+' of '+all.length+' active members';
  list.replaceChildren();
  for(const x of shown){
   const card=el('article','',list);card.className='rj514-person';card.dataset.tone=x.indicator.tone;
   const header=el('div','',card);header.className='rj514-person-head';
   const name=el('div','',header);el('h3',x.display_name||'Unnamed member',name);
   el('small',x.department_managed?'Department managed · no app account needed':'Registered member',name);
   badge(header,x.indicator.tone);
   if(data.personnel)button('View member ›',card,()=>{if(!valid())return;rjDirectoryState.set(actor+':personnel:'+d,{search:'',filter:'all',selected:x.user_id,account:'all'});return go('personnel')}).className='secondary rj514-member-link';
   for(const c of x.indicator.checks){const line=el('div','',card);line.className='rj514-check';badge(line,c.tone,c.name);el('small',c.description,line);}
   if(!x.indicator.checks.length)el('p','Only participation data is available with your current permissions.',card);
   const aq=x.apparatus_qualifications;
   if(aq){
    const line=el('div','',card);line.className='rj514-check';
    badge(line,aq.expired?'danger':aq.expiring?'warning':aq.qualified?'normal':'unknown','Apparatus qualifications');
    el('small',aq.qualified+' qualified · '+aq.expired+' expired · '+aq.expiring+' due within 90 days'+(aq.training?' · '+aq.training+' in training':'')+(aq.revoked?' · '+aq.revoked+' revoked':''),line);
    if(aq.items?.length){
     const details=el('details','',card);el('summary','Apparatus qualification details',details);
     for(const unit of aq.items){
      const r=el('div','',details);r.className='rj514-participation';
      el('strong',[unit.unit_number,unit.name].filter(Boolean).join(' · '),r);
      const state=({qualified:'Qualified',expired:'Expired',training:'In training',revoked:'Revoked'})[unit.status]||'Unknown';
      el('small',state+' · '+rj528yScope(unit.scope)+(unit.expires_on?' · Expires '+unit.expires_on:'')+(unit.service_status?' · '+unit.service_status:''),r);
     }
    }
   }
   if(x.participation?.length){
    const p=el('details','',card);el('summary','Recorded participation'+(hasDecline(x)?' · lower rate in recent period':''),p);
    for(const a of x.participation){const r=el('div','',p);r.className='rj514-participation';el('strong',a.kind==='Hosted training'?'Hosted training attendance (events)':a.kind,r);
     el('small','YTD: '+a.ytd+' / '+a.ytd_total+(a.ytd_total?' · '+Math.round(100*a.ytd/a.ytd_total)+'%':' · no logged events'),r);
     const n=rj514Trend(a);
     el('small','Last 90 days: '+a.recent+'/'+a.recent_total+' · previous 90: '+a.previous+'/'+a.previous_total+(n===null?' · insufficient events to compare':' · '+(n>0?'+':'')+n+' percentage points'),r);
    }
    if(x.training?.hosted_minutes!=null&&x.training?.manual_minutes!=null){
     const r=el('div','',p);r.className='rj514-participation';el('strong','Verified training hours (YTD)',r);
     el('small',durationText(x.training.minutes)+' total · '+durationText(x.training.hosted_minutes)+' hosted · '+durationText(x.training.manual_minutes)+' manually recorded',r);
     el('small','Department-verified manual training earns training hours, but not hosted event attendance. For scheduled training, record attendance against the existing event.',r);
    }
   }else if(x.training?.hosted_minutes!=null&&x.training?.manual_minutes!=null){
    const r=el('div','',card);r.className='rj514-participation';el('strong','Verified training hours (YTD)',r);
    el('small',durationText(x.training.minutes)+' total · '+durationText(x.training.hosted_minutes)+' hosted · '+durationText(x.training.manual_minutes)+' manually recorded',r);
   }
   if(x.training?.items?.length||x.qualifications?.items?.length||x.equipment?.items?.length||x.qualifications?.no_date||x.equipment?.no_date||x.equipment?.unknown_condition){
    const detail=el('details','',card);el('summary','Requirement and renewal details',detail);
    if(x.training?.items?.length){el('h4','Annual training targets',detail);for(const r of x.training.items){
     const line=el('div','',detail);line.className='rj514-participation';el('strong',r.label,line);
     el('small',durationText(r.credited)+' / '+durationText(r.target)+(r.credited>=r.target?' · Complete':' · '+durationText(r.target-r.credited)+' remaining'),line);
     if(r.target>0){let meter=el('progress','',line);meter.max=r.target;meter.value=Math.min(r.credited,r.target);meter.setAttribute('aria-label',r.label+' progress');}
    }}
    if(x.qualifications){el('h4','Qualification review / renewals',detail);for(const r of x.qualifications.items||[])el('p',r.title+' · '+r.status+(r.expires?' · '+r.expires:''),detail);
     if(x.qualifications.no_date)el('small',x.qualifications.no_date+' verified qualifications have no recorded expiry (may be non-expiring).',detail);}
    if(x.equipment){el('h4','Equipment follow-up',detail);for(const r of x.equipment.items||[])el('p',[r.item,r.condition,r.replacement?'Replacement '+r.replacement:'',r.inspection?'Inspection '+r.inspection:''].filter(Boolean).join(' · '),detail);
     if(x.equipment.no_date)el('small',x.equipment.no_date+' assigned items without a replacement date (may not require one).',detail);
     if(x.equipment.unknown_condition)el('small',x.equipment.unknown_condition+' assigned items with unknown recorded condition.',detail);}
   }
  }
  if(!shown.length)el('p','No members match your filters.',list);
 }
 search.oninput=draw;account.onchange=draw;trend.onchange=draw;draw();
 if(data.participation)el('small','Participation uses all logged, started, non-cancelled department events in each category (general calendar events must be department-wide and attendance-enabled). It does not account for hire dates, eligibility, leave, roles or shifts. A decrease is informational, not a finding of non-compliance.',host);
}

// RC515: persisted, administrator-reviewed department reports.
async function rj515Reports(d,host,legacy){
 const actor=user?.id,valid=()=>current===d&&user?.id===actor&&page==='reports'&&host.isConnected&&members.some(m=>m.department_id===d&&m.status==='active'&&m.role==='admin');
 const menu=el('div','',host);menu.className='rj515-menu';
 const modern=el('div','',host),old=el('div','',host);old.hidden=true;
 let oldLoaded=false,seq=0;
 button('Monthly / annual reports',menu,()=>{modern.hidden=false;old.hidden=true;});
 button('Detailed annual reports (existing)',menu,async()=>{modern.hidden=true;old.hidden=false;if(!oldLoaded){await legacy(old);oldLoaded=true;}});
 const controls=el('div','',modern);controls.className='rj515-controls';
 const mode=maintenanceSelect(controls,'Period',[['month','Monthly'],['year','Annual']],'month');
 const now=new Date(),previous=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-1,1));
 const month=personnelField(controls,'Month',previous.toISOString().slice(0,7),'month');
 const year=personnelField(controls,'Year',String(now.getUTCFullYear()-1),'number');year.min=1900;year.max=now.getUTCFullYear();year.parentElement.hidden=true;
 const feedback=el('p','',modern);feedback.setAttribute('role','status');
 const out=el('div','',modern);out.className='rj515-output';
 const pretty=k=>k.replaceAll('_',' ').replace(/^./,c=>c.toUpperCase());
 const flat=(sections)=>sections.flatMap(([title,data])=>Array.isArray(data)?data.flatMap(row=>Object.entries(row).filter(([k])=>!['service','status'].includes(k)).map(([k,v])=>({section:title,metric:[row.service||row.status,pretty(k)].filter(Boolean).join(' · '),value:v??''}))):Object.entries(data||{}).map(([k,v])=>({section:title,metric:pretty(k),value:v??''})));
 const period=()=>{const p=mode.value;const a=p==='month'?month.value+'-01':year.value+'-01-01';if(!/^\d{4}-\d{2}-01$/.test(a)||a<'1900-01-01'||a>new Date().toISOString().slice(0,10))throw Error('Select a valid period');return {p,a};};
 const tabs=()=>{month.parentElement.hidden=mode.value!=='month';year.parentElement.hidden=mode.value!=='year';seq++;out.replaceChildren();feedback.textContent='Choose Load report.';};
 mode.onchange=tabs;month.onchange=tabs;year.onchange=tabs;
 button('Load report',controls,()=>load('load'));
 async function load(action){
  if(!valid())return;const {p,a}=period(),request=++seq;feedback.textContent='Loading report…';out.replaceChildren();
  try{
   const r=await query(db.rpc('rj515_report',{d,p,a,action}));if(!valid()||request!==seq)return;
   if(!r?.payload)throw Error('Report payload unavailable');
   feedback.textContent='';draw(r,p,a);
  }catch(e){if(valid()&&request===seq)feedback.textContent='Report unavailable: '+e.message;}
 }
 function draw(r,p,a){
  const data=r.payload,stamp=r.generated_at,approved=!!r.approved_at,closed=data.end<new Date().toISOString().slice(0,10);
  const actions=el('div','',out);actions.className='rj515-actions';
  el('strong',approved?'Approved report':closed?'Draft · awaiting review':'Draft · period in progress',actions).className=approved?'rj515-approved':'rj515-draft';
  el('small','Generated '+new Date(stamp).toLocaleString()+(approved?' · Approved '+new Date(r.approved_at).toLocaleString():''),actions);
  if(approved)button('Reopen for corrections',actions,async()=>{if(valid()&&confirm('Reopen this approved report? Previously exported copies will not change.'))await load('reopen');});
  else {button('Refresh from records',actions,()=>load('refresh'));if(closed)button('Approve reviewed report',actions,async()=>{if(valid()&&confirm('Approve this saved snapshot? Review all sections and refresh if records have changed.'))await load('approve');});}
  const sections=[['Incidents',data.incidents],['Response performance (minutes)',data.response],['Training',data.training],['Meetings & events',data.administration],['Burn permits',data.burn_permits],['Apparatus inspections',data.inspections],['Maintenance',data.maintenance],['Current apparatus status',data.current_apparatus],['Current credentials',data.current_credentials]].filter(([,v])=>v!=null);
  const choices=el('div','',out);choices.className='rj515-actions';
  const internal=el('div','',out),pub=el('div','',out);internal.className='rj515-printarea';pub.className='rj515-printarea';pub.hidden=true;
  function print(target){if(!valid())return;document.querySelector('#rj515PrintCopy')?.remove();const clone=target.cloneNode(true);clone.id='rj515PrintCopy';for(const n of clone.querySelectorAll('button,input,select,.rj515-actions,.rj515-no-print,[hidden]'))n.remove();document.body.append(clone);document.body.classList.add('rj515-print');const cleanup=()=>{if(clone.isConnected)clone.remove();if(!document.querySelector('#rj515PrintCopy'))document.body.classList.remove('rj515-print');};window.addEventListener('afterprint',cleanup,{once:true});try{window.print();}catch(e){cleanup();throw e;}setTimeout(cleanup,120000);}
  const showPublic=()=>{internal.hidden=true;pub.hidden=false;};const showInternal=()=>{pub.hidden=true;internal.hidden=false;};
  button('Internal report',choices,showInternal);
  if(approved)button('Community summary',choices,showPublic);
  const included=el('div','',internal);included.className='rj515-actions';el('strong','Include sections',included);
  const printable=el('div','',internal);el('h2',depts.find(x=>x.id===d)?.name||'Department',printable);
  el('h3',(p==='year'?'Annual':'Monthly')+' department report',printable);
  el('p',data.start+' through '+data.end+' · UTC · '+(approved?'Approved':'DRAFT')+' · snapshot '+new Date(stamp).toLocaleString(),printable);
  el('small','Attendance percentages use all logged non-cancelled department incidents, not membership eligibility. Fire and EMS may overlap; missing response times are excluded, not treated as zero. Training hours are verified person-hours; incident hours use recorded attendance durations, not total volunteer labor. Mutual aid is counted only when the incident type contains “mutual aid”. Current status is as of generation, not the historical period end. Disabled modules are omitted.',printable);
  const selected=[];
  function add(title,rows,kind){
   const checkbox=el('input','',el('label','',included));checkbox.type='checkbox';checkbox.checked=true;checkbox.parentElement.append(document.createTextNode(title));
   const pane=el('div','',printable);reportTable(pane,title,rows,a);checkbox.onchange=()=>{pane.hidden=!checkbox.checked;};selected.push({checkbox,title,rows,kind,pane});
  }
  for(const [title,value] of sections){const rows=Array.isArray(value)?value:Object.entries(value).map(([metric,val])=>({metric:pretty(metric),value:val}));add(title,rows,'summary');}
  const memberKeys=new Set(['member','account','membership']);for(const row of data.members||[])for(const [k,v] of Object.entries(row))if(v!=null)memberKeys.add(k);const memberRows=(data.members||[]).map(row=>Object.fromEntries(Object.entries(row).filter(([k])=>memberKeys.has(k))));
  add('Member participation — confidential',memberRows,'member');
  button('Download selected summary CSV',included,()=>downloadReport('Department-summary',a,['section','metric','value'],flat(sections.filter(([t])=>selected.some(s=>s.title===t&&s.checkbox.checked)))));
  button('Print / save PDF',included,()=>print(internal));
  if(approved){
   el('h2',depts.find(x=>x.id===d)?.name||'Department',pub);el('h3',p==='year'?'Year in Review':'Monthly community summary',pub);
   el('p',data.start+' through '+data.end+' · UTC · Approved department summary',pub);
   const safe=[];
   function safeAdd(label,value){if(value!=null)safe.push({metric:label,value});}
   safeAdd('Incidents logged',data.incidents?.unique_incidents);safeAdd('Fire incidents (non-cancelled)',data.incidents?.fire_incidents);safeAdd('EMS incidents (non-cancelled)',data.incidents?.ems_incidents);
   safeAdd('Hosted training sessions',data.training?.hosted_sessions);safeAdd('Verified training person-hours',data.training?.verified_person_hours);
   safeAdd('Department meetings',data.administration?.meetings);safeAdd('Work sessions',data.administration?.work_sessions);safeAdd('Community / other department events',data.administration?.community_other_events);
   safeAdd('Burn permits recorded',data.burn_permits?.permits_recorded);safeAdd('Apparatus inspections',data.inspections?.inspections);
   el('small','Fire and EMS categories may overlap. Only aggregate operational activity is included. No member identities, incident details, clinical records or internal readiness information.',pub);
   reportTable(pub,'Community activity',safe,a);button('Print / save community PDF',pub,()=>print(pub));
   el('p','Review before distributing. ReadyJake does not automatically publish or send this report.',pub).className='rj515-no-print';
  }
 }
 await load('load');
}

// RC518: guided onboarding and atomic CSV imports for department administrators.
const rj518Types={
 personnel:{label:'Personnel — department-managed members',headers:'name,rank,radio_id,joined_on,phone,email',required:'name',refs:['ranks'],help:'Creates active, ordinary department-managed members only. No login or email required. Configure ranks first; use exact rank name. Existing members are not changed.'},
 certifications:{label:'Certifications & qualifications',headers:'member,category,title,issuer,credential_number,earned_on,expiry_kind,expires_on,notes',required:'member,category,title,issuer',refs:['members'],module:'personnel',help:'All imported certifications enter the normal pending verification queue. Category: Fire, EMS, Rescue, Driver/Operator, Instructor or Other. Expiry kind: unknown, none or date.'},
 training:{label:'Historical training',headers:'member,title,provider,completed_on,minutes,description',required:'member,title,provider,completed_on,minutes',refs:['members'],module:'training_records',help:'Duration is total minutes (1–1440). Existing historical training review and self-review rules apply.'},
 apparatus:{label:'Apparatus',headers:'unit_number,name,kind,model_year,manufacturer,model,vin,plate,station,inspection_interval,notes,status',required:'unit_number,name,kind',refs:[],module:'apparatus',help:'Defaults: Unknown service status, 7-day inspection interval. Status: Unknown, In service, Limited service, Out of service or Retired. Only enter statuses independently confirmed by an officer.'},
 equipment:{label:'Individual equipment / inventory',headers:'asset_number,item,barcode_value,serial_number,category,manufacturer,model,size,location,replacement_on,inspection_due,condition,service_section,notes',required:'asset_number,item',refs:[],module:'inventory',help:'Creates unassigned, individual assets; assign them after import. Condition defaults to Unknown; alternatives: Serviceable, Needs repair, Out of service, Retired. Section: fire, ems, shared, unclassified.'},
 incidents:{label:'Historical incidents',headers:'incident_number,run_number,kind,call_category,started_at,ended_at,cancelled',required:'incident_number,kind,started_at',refs:[],module:'calls',help:'Calls must be at least 24 hours old. Timestamps: 2026-01-15T18:30:00-05:00 or UTC Z. Class: fire, ems, both, unclassified. Cancelled: true or false. No patient details or narratives. Response metrics remain unknown unless recorded separately.'},
 incident_attendance:{label:'Incident attendance',headers:'member,incident_number,assignment,minutes',required:'member,incident_number,assignment',refs:['members','incidents'],module:'calls',help:'Import the incidents first. Assignment: Scene, Station, Standby, Other. Minutes may be blank if unknown. Existing attendance is never changed; confirm all entries including your own against reliable records.'},
 sessions:{label:'Historical meetings / work sessions',headers:'title,kind,starts_at,minutes,description',required:'title,kind,starts_at,minutes',refs:[],module:'attendance',help:'Kind: meeting or work. Use ISO timestamp with timezone offset or Z (at least 24 hours old); minutes 1–1440. Import before session attendance.'},
 session_attendance:{label:'Meeting / work session attendance',headers:'member,session_id',required:'member,session_id',refs:['members','sessions'],module:'attendance',help:'Create the historical meetings and work sessions first, then download session IDs. Must be a started, non-cancelled department session.'}
};
function rj518IsAdmin(d){return !!user&&members.some(m=>m.department_id===d&&m.status==='active'&&m.role==='admin');}
function rj518Parse(source,type){
 const spec=rj518Types[type],headers=spec.headers.split(','),required=spec.required.split(',');
 if(new Blob([source]).size>2000000)throw Error('CSV must be under 2 MB.');
 const rows=parseTrainingCSV(source);
 const incoming=rows.shift()?.map(s=>s.trim())||[];
 if(incoming.length!==headers.length||new Set(incoming).size!==headers.length||headers.some(h=>!incoming.includes(h)))throw Error('Headers must match the template. Column order can differ.');
 if(rows.length<1||rows.length>250)throw Error('Import 1–250 data rows per batch.');
 return rows.map((cells,index)=>{
  if(cells.length!==incoming.length)throw Error('Data row '+(index+1)+': expected '+incoming.length+' columns.');
  const row=Object.fromEntries(incoming.map((h,i)=>[h,cells[i].trim()]));
  for(const h of required)if(!row[h])throw Error('Data row '+(index+1)+': '+h+' is required.');
  for(const [h,v] of Object.entries(row)){if(v.length>4000)throw Error('Data row '+(index+1)+': '+h+' exceeds 4000 characters.');if(v&&['joined_on','earned_on','expires_on','completed_on','replacement_on','inspection_due'].includes(h)&&!/^\d{4}-\d{2}-\d{2}$/.test(v))throw Error('Data row '+(index+1)+': '+h+' requires YYYY-MM-DD.');}
  return row;
 });
}
async function rj518Open(d){
 if(current!==d||!rj518IsAdmin(d))return;
 $('importsBody').replaceChildren();$('importsPage').dataset.department=d;$('importsPage').dataset.actor=user?.id;page='imports';view();window.scrollTo(0,0);await rj518Load(d);
}
async function rj518Load(d){
 const actor=user?.id,root=$('importsPage'),host=clear('importsBody');
 if(current!==d||page!=='imports'||!rj518IsAdmin(d))return;
 root.dataset.department=d;root.dataset.actor=actor;
 const valid=()=>current===d&&page==='imports'&&user?.id===actor&&rj518IsAdmin(d)&&panel.isConnected;
 const panel=el('div','',host);panel.className='rj518-panel';
 const top=el('div','',panel);top.className='rj518-actions';
 button('‹ Department admin',top,async()=>{if(!valid())return;page='admin';await dashboard();$('setupAssistant').open=true;setupJump('setupAssistant');}).className='secondary';
 button('Readiness & action center',top,()=>rj513Open(d)).className='secondary';
 el('h3',depts.find(x=>x.id===d)?.name||'Department',panel);
 el('p','Import in order: personnel first, then qualifications, training and assets. Import historical incidents and meetings before attendance. No records are overwritten.',panel);
 const modes=el('div','',panel);modes.className='rj518-actions';
 const importer=el('section','',panel),history=el('section','',panel);history.hidden=true;
 let seq=0,ready=null,busy=false;
 const showImport=()=>{history.hidden=true;importer.hidden=false;};
 button('Import CSV',modes,showImport);
 button('Import history',modes,async()=>{
  if(!valid())return;history.hidden=false;importer.hidden=true;history.replaceChildren();el('p','Loading import history…',history);
  try{const rows=await query(db.rpc('rj518_history',{d}));if(!valid())return;history.replaceChildren();reportTable(history,'Completed batches',rows.map(r=>({...r,category:rj518Types[r.category]?.label||r.category})),new Date().getFullYear());}catch(e){if(valid()){history.replaceChildren();el('p',e.message,history);}}
 });
 let mods;
 try{mods=await query(db.from('modules').select('module,enabled').eq('department_id',d));}catch(e){el('p','Unable to check enabled modules: '+e.message,importer);return;}
 if(!valid())return;
 const kind=el('select','',el('label','Import category',importer));
 for(const [key,spec] of Object.entries(rj518Types)){const on=!spec.module||mods.some(m=>m.module===spec.module&&m.enabled);const option=el('option',spec.label+(on?'':' (module disabled)'),kind);option.value=key;option.disabled=!on;}
 const instructions=el('div','',importer),refs=el('div','',importer);refs.className='rj518-actions';
 const file=el('input','',el('label','CSV file',importer));file.type='file';file.accept='.csv,text/csv';
 const paste=el('textarea','',el('label','Or paste CSV text (including headers)',importer));paste.rows=5;paste.placeholder='Paste comma-separated data here';
 const feedback=el('p','',importer);feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');
 const controls=el('div','',importer);controls.className='rj518-actions';
 const preview=el('div','',importer);
 function invalidate(){seq++;ready=null;preview.replaceChildren();feedback.textContent='';}
 const config=()=>rj518Types[kind.value];
 function categoryChanged(){invalidate();file.value='';paste.value='';instructions.replaceChildren();refs.replaceChildren();const spec=config();el('p',spec.help,instructions);el('small','Required columns: '+spec.required.replaceAll(',',', ')+'. Dates must be YYYY-MM-DD. Up to 250 rows.',instructions);
  button('Download CSV template',refs,()=>downloadReport('Template-'+kind.value,'RC518',spec.headers.split(','),[]));
  for(const k of spec.refs)button('Download '+({members:'member IDs',sessions:'session IDs',incidents:'incident numbers',ranks:'rank names'}[k]),refs,async()=>{
   const rows=await query(db.rpc('rj518_references',{d,k}));if(!valid())return;const headers=({members:['member','display_name','radio_id'],sessions:['session_id','title','starts_at','kind'],incidents:['incident_number','started_at','kind'],ranks:['rank']})[k];downloadReport('Reference-'+k,'RC518',headers,rows);
  });
 }
 kind.onchange=categoryChanged;file.onchange=()=>{paste.value='';invalidate();};paste.oninput=()=>{file.value='';invalidate();};
 button('Preview & validate',controls,async()=>{
  if(!valid()||busy)return;
  invalidate();const token=seq,k=kind.value;
  feedback.textContent='Validating…';
  try{
   let source=paste.value;
   if(file.files?.[0]){if(file.files[0].size>2000000)throw Error('CSV must be under 2 MB.');source=await file.files[0].text();}
   const rows=rj518Parse(source,k);
   const result=await query(db.rpc('rj518_import',{d,k,rows,apply_changes:false}));
   if(!valid()||seq!==token)return;preview.replaceChildren();
   if(result.rows?.length!==rows.length)throw Error('Incomplete preview returned; retry.');
   feedback.textContent=result.ready+' ready · '+result.skipped+' existing duplicates · '+result.errors+' errors. No records written.';
   const list=el('div','',preview);list.className='rj518-preview';
   for(let i=0;i<rows.length;i++){const r=rows[i],check=result.rows[i],line=el('div','',list);line.className='rj518-row';line.dataset.state=check.status;
    el('strong','Data row '+(i+1)+' · '+(check.status==='ready'?'Ready':check.status==='duplicate'?'Existing — skip':'Error'),line);
    // Display the relevant identifier and title; never print contact details.
    el('p',[r.member,r.name||r.title||r.item||r.kind,r.unit_number||r.incident_number||r.asset_number||r.session_id,r.completed_on].filter(Boolean).join(' · '),line);
    if(check.message)el('small',check.message,line);
   }
   if(result.errors||!result.ready){el('p',result.errors?'Fix the errors and preview again.':'Nothing new to import.',preview);return;}
   ready={rows,k,token};
   if(result.skipped)el('p','Existing records will be skipped, not updated. Review any conflicting records manually.',preview);
   const save=button('Confirm import of '+result.ready+' new records',preview,async()=>{
    if(!valid()||busy||!ready||ready.token!==seq)return;
    if(!confirm('Import these records into '+(depts.find(x=>x.id===d)?.name||'this department')+'? Confirm the data and any attendance or apparatus status against reliable records. Existing records will not be overwritten.'))return;
    const batch=ready;busy=true;kind.disabled=file.disabled=paste.disabled=save.disabled=true;feedback.textContent='Importing…';
    try{
     const response=await query(db.rpc('rj518_import',{d,k:batch.k,rows:batch.rows,apply_changes:true}));
     if(!valid())return;
     ready=null;file.value='';paste.value='';preview.replaceChildren();feedback.textContent='Imported '+response.ready+' · skipped '+response.skipped+' existing records. Batch saved in import history.';
     notice('Import complete. Existing records were not changed.');
    }catch(e){if(valid()){feedback.textContent='Import did not complete: '+(e.message||String(e))+' Check Import history before retrying, then preview again.';ready=null;preview.replaceChildren();}}
    finally{busy=false;kind.disabled=file.disabled=paste.disabled=save.disabled=false;}
   });
  }catch(e){if(valid()&&seq===token)feedback.textContent='Preview failed: '+(e.message||String(e));}
 });
 categoryChanged();
}
async function rj518Contact(d,parent){
 const actor=user?.id,valid=()=>rj518IsAdmin(d)&&current===d&&user?.id===actor&&page==='admin'&&parent.isConnected;
 parent.replaceChildren();
 try{
  const data=await query(db.rpc('rj518_contact',{d,n:'',e:'',p:'',save:false}));if(!valid())return;
  const n=personnelField(parent,'Department administrative contact',data.name||'');
  const e=personnelField(parent,'Contact email',data.email||'','email');e.maxLength=254;
  const p=personnelField(parent,'Contact phone',data.phone||'','tel');p.maxLength=80;
  el('small','Private to department administrators. Does not change your verified department identity or send mail.',parent);
  button('Save contact',parent,async()=>{if(!valid())return;if(e.value&&!e.checkValidity())throw Error('Enter a valid email');await query(db.rpc('rj518_contact',{d,n:n.value,e:e.value,p:p.value,save:true}));if(valid())notice('Department contact saved.');});
 }catch(e){if(valid())el('p','Setup contact unavailable: '+e.message,parent);}
}

// RC528r: customer-facing FIRE service report. Never copy patient, attendance,
// internal narrative, law enforcement, or dispatch-log content into this workspace.
const rj528rFields=[
 ['customer_name','Customer / property representative',254],['customer_email','Customer email (optional; not printed)',254,'email'],['reply_to','Department contact email (optional; included on PDF)',254,'email'],['location','Service location (optional)',300],
 ['summary','Reason for service',4000,'textarea'],['findings','Findings',4000,'textarea'],['actions','Actions taken',4000,'textarea'],['recommendations','Recommendations / next steps',4000,'textarea']
];
// RC528v: customer-facing fields, each explicitly reviewed before release.
const rj528vTypes=['Fire','Medical emergency','Rescue','Hazardous material response','Alarm / investigation','Service call','Motor vehicle incident','Mutual aid','Other'];
const rj528vGroups=[
 ['Incident information',[
  ['incident_type','Incident type',80,'select'],['incident_detail','Incident type / detail (optional)',254],['location','Incident location (include apartment, access or building specifics)',600],['weather','Weather conditions (optional)',600]]],
 ['Reporting station and recipient',[
  ['station','Station name / number',254],['officer_in_charge','Officer in charge',254],['customer_name','Customer / property representative',254],['customer_email','Customer email (optional; not printed)',254,'email'],['reply_to','Department contact email (optional; printed)',254,'email']]],
 ['Incident description and response',[
  ['summary','Detailed incident narrative',6000,'textarea'],['timeline','Timeline (one event per line, time | event)',6000,'textarea'],['actions','Response and actions taken',6000,'textarea']]],
 ['Resources, damages and investigation',[
  ['personnel_resources','Personnel count / resource summary',600,'textarea'],['vehicles_resources','Vehicles / apparatus used',600,'textarea'],['equipment_resources','Equipment used',600,'textarea'],['other_agencies','Other responding agencies',600,'textarea'],['casualties','Injuries / fatalities (non-identifying summary only)',600,'textarea'],['damage_estimate','Estimated property damage / not assessed',600,'textarea'],['preliminary_cause','Preliminary cause / undetermined',600,'textarea'],['findings','Investigation findings / observations',6000,'textarea']]],
 ['Evidence, witnesses and follow-up',[
  ['evidence_summary','Approved evidence references / descriptions (no private links)',2000,'textarea'],['witness_summary','Release-approved witness / involved-party summary (no third-party names or contacts)',4000,'textarea'],['recommendations','Follow-up actions and prevention recommendations',6000,'textarea'],['higher_approval','Higher-authority approval reference, if separately obtained (optional)',600]]]
];
const rj528vFields=rj528vGroups.flatMap(x=>x[1]);
function rj528xDeviceZone(){try{return Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'}catch{return 'UTC'}}
function rj528vDate(v,tz=rj528xDeviceZone()){
 if(!v)return 'Not recorded';
 const dt=new Date(v);if(!Number.isFinite(dt.getTime()))return 'Not recorded';
 try{return new Intl.DateTimeFormat('en-US',{timeZone:tz||rj528xDeviceZone(),year:'numeric',month:'long',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(dt)}
 catch{return new Intl.DateTimeFormat('en-US',{year:'numeric',month:'long',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(dt)}
}
function rj528xUTC(z){return !z||['UTC','Etc/UTC','Etc/GMT','GMT'].includes(z)}
// Only convert explicit UTC date/time strings produced by the recorded-response-timeline tool.
// Manually entered times without an explicit zone and freeform narrative are not reinterpreted.
function rj528xTimelineTime(time,event,tz){
 if(rj528xUTC(tz)||!/^(?:Incident recorded \/ dispatch reference|(?:Fire|EMS) — (?:Dispatched|First sign-on|First apparatus responding|First on scene|Last clear scene|Available))$/.test(event))return time;
 const m=/^([A-Za-z]+) (\d{1,2}), (\d{4})(?: at|,)? (\d{1,2}):(\d{2}) ([AP]M) UTC$/.exec(time);
 if(!m)return time;
 const month=['January','February','March','April','May','June','July','August','September','October','November','December'].indexOf(m[1]);
 const day=Number(m[2]),year=Number(m[3]),hour=Number(m[4]),minute=Number(m[5]);
 if(month<0||year<1900||year>2200||day<1||day>31||hour<1||hour>12||minute>59)return time;
 const t=Date.UTC(year,month,day,hour%12+(m[6]==='PM'?12:0),minute);
 if(new Date(t).getUTCMonth()!==month)return time;
 return rj528vDate(t,tz);
}
function rj528vTimeline(v,tz){
 return String(v||'').split(/\r?\n/).filter(x=>x.trim()).map(x=>{const i=x.indexOf('|');if(i<0)return ['',x.trim()];const t=x.slice(0,i).trim(),e=x.slice(i+1).trim();return [rj528xTimelineTime(t,e,tz),e]});
}
function rj528xDisplayReport(report,zone){
 if(!report?.snapshot)return report;
 const old=report.snapshot.timezone;
 if(!rj528xUTC(old)||rj528xUTC(zone))return report;
 return {...report,snapshot:{...report.snapshot,timezone:zone,timezone_display_adjusted:true}};
}
function rj528vType(c){
 const kind=String(c.kind||'').toLowerCase();
 if(/hazmat|hazardous|chemical/.test(kind))return 'Hazardous material response';
 if(/rescue|extrication/.test(kind))return 'Rescue';
 if(/motor vehicle|collision|crash|mva/.test(kind))return 'Motor vehicle incident';
 if(/alarm|odor|investigat/.test(kind))return 'Alarm / investigation';
 if(/fire/.test(kind))return 'Fire';
 if(/medical|ems/.test(kind))return 'Medical emergency';
 if(/mutual aid/.test(kind))return 'Mutual aid';
 return '';
}
function rj528vRecordedTimeline(ctx){
 const events=[];if(ctx.incident_at)events.push([ctx.incident_at,'Incident recorded / dispatch reference']);
 for(const m of ctx.metrics||[]){const service=m.service==='ems'?'EMS':'Fire';for(const [key,label] of [['dispatched_at','Dispatched'],['signon_at','First sign-on'],['apparatus_at','First apparatus responding'],['scene_at','First on scene'],['clear_at','Last personnel / apparatus clear of scene'],['available_at','Available']])if(m[key])events.push([m[key],service+' — '+label]);}
 return events.sort((a,b)=>Date.parse(a[0])-Date.parse(b[0])).map(([at,title])=>rj528vDate(at,ctx.timezone)+' | '+title).join('\n').slice(0,6000);
}
function rj528vMeta(ctx){return {department:ctx.department,incident_number:ctx.incident_number??null,run_number:ctx.run_number??null,incident_at:ctx.incident_at,timezone:ctx.timezone,association:ctx.association}}
function rj528vContent(p,s,approvedAt,revision){
 const none=v=>String(v||'').trim()||'Not recorded';
 const groups1=[
  ['Incident information',[[['Dispatch incident number',s.incident_number||(s.association==='pending'?'Dispatch log pending':'Not dispatched')],['Department run number',s.run_number||'Not assigned']],[[s.association&&s.association!=='linked'?'Service date and time':'Incident date and time',rj528vDate(s.incident_at,s.timezone)],['Incident type',[p.incident_type,p.incident_detail].filter(Boolean).join(' / ')]],[['Incident location',p.location],['Weather conditions',none(p.weather)]]]],
  ['Reporting station and recipient',[[['Station / unit',none(p.station)],['Officer in charge',none(p.officer_in_charge)]],[['Prepared for',p.customer_name],['Department contact',none(p.reply_to)]]]],
  ['Incident description',none(p.summary)],['Incident timeline',rj528vTimeline(p.timeline,s.timezone),'timeline'],['Response and actions taken',none(p.actions)]
 ];
 const groups2=[
  ['Equipment and resource usage',[[['Personnel',none(p.personnel_resources)],['Vehicles',none(p.vehicles_resources)]],[['Equipment',none(p.equipment_resources)],['Other agencies',none(p.other_agencies)]]]],
  ['Casualties and property damage',[[['Injuries / fatalities',none(p.casualties)],['Estimated damage',none(p.damage_estimate)]]]],
  ['Investigation findings','Preliminary cause: '+none(p.preliminary_cause)+'\n\n'+none(p.findings)],
  ['Supporting evidence',none(p.evidence_summary)],
  ['Witness and involved-party information',none(p.witness_summary)],
  ['Follow-up and recommendations',none(p.recommendations)],
  ['Officer signature and approval',[[['Officer in charge (as reported)',none(p.officer_in_charge)],['Electronically approved by',approvedAt?none(s.approved_by_name):'Pending approval']],[['Approval date and time',approvedAt?rj528vDate(approvedAt,s.timezone):'Pending approval'],['Report revision',revision?String(revision):'Preview']],[['Higher authority reference',none(p.higher_approval)],['Approval status',approvedAt?'Approved customer copy':'Draft preview']]]]
 ];
 return [groups1,groups2];
}
function rj528vCard(parent,p,s,approvedAt,revision){
 const box=el('article','',parent);box.className='rj528r-report rj528v-report';
 const pages=rj528vContent(p,s,approvedAt,revision);
 for(let i=0;i<pages.length;i++){
  const part=el('div','',box);part.className='rj528v-part';
  el('h2',i===0?s.department:'Incident findings & disposition',part);
  el('p',i===0?'Customer incident report':'Customer incident report · '+(s.run_number||s.incident_number||'Independent service'),part);
  for(const [title,value,kind] of pages[i]){
   el('h4',title,part);
   if(kind==='timeline'){
    if(!value.length){el('p','Not recorded',part);continue;}
    const table=el('table','',part);table.className='rj528v-table';const head=el('tr','',table);el('th','Time',head);el('th','Event',head);for(const [time,event] of value){const tr=el('tr','',table);el('td',time||'—',tr);el('td',event,tr);}
   }else if(Array.isArray(value)){
    const grid=el('div','',part);grid.className='rj528v-grid';for(const row of value)for(const [label,text] of row){const cell=el('div','',grid);el('small',label,cell);el('p',text||'Not recorded',cell);}
   }else{el('p',value,part).className='rj528r-narrative';}
  }
 }
 if(s.timezone_display_adjusted)el('p','Local-time display ('+s.timezone+'); original approval and recorded timestamps unchanged.',box).className='rj528v-note';
 el('p','This report summarizes the service provided and is not a medical patient care record. Third-party confidential information and restricted evidence are not included.',box).className='rj528v-note';
 return box;
}

function rj528rEligible(c){return !c.cancelled&&['fire','both'].includes(rjCallCategory(c))}
function rj528rDate(v){return new Date(v).toISOString().replace('T',' ').slice(0,16)+' UTC'}
function rj528rReportCard(parent,p,s,approvedAt){
 const box=el('article','',parent);box.className='rj528r-report';
 el('h2',s.department,box);el('h3','Customer Incident Report',box);
 el('p','Dispatch incident #: '+s.incident_number+' · '+rj528vDate(s.incident_at,s.timezone||'UTC'),box);el('p','Department run #: '+(s.run_number||'Not assigned'),box);
 el('p','Prepared for: '+p.customer_name,box);if(p.location)el('p','Service location: '+p.location,box);if(p.reply_to)el('p','Department contact: '+p.reply_to,box);
 for(const [k,label] of rj528rFields.slice(4)){el('h4',label,box);const text=el('p',p[k],box);text.className='rj528r-narrative'}
 if(approvedAt){el('p','Approved by: '+s.approved_by_name,box);el('p','Approved: '+rj528vDate(approvedAt,s.timezone||'UTC'),box)}else el('p','PREVIEW — not yet approved',box);
 if(s.timezone_display_adjusted)el('p','Local-time display ('+s.timezone+'); original approval and recorded timestamps unchanged.',box);
 el('p','This report summarizes the service provided and is not a medical patient care record.',box);
 el('p','ReadyJake — Ready for Every Call',box);return box;
}
function rj528rPrint(card){
 if(!card?.isConnected)return;
 document.getElementById('rj528rPrintCopy')?.remove();
 const clone=card.cloneNode(true);clone.id='rj528rPrintCopy';document.body.append(clone);
 document.body.classList.add('rj528r-print');
 const done=()=>{clone.remove();document.body.classList.remove('rj528r-print')};window.addEventListener('afterprint',done,{once:true});
 try{window.print()}finally{setTimeout(done,60000)}
}
async function rj528rWorkspace(d,c,host){
 const actor=user?.id, workspace=page;host.closest('dialog')?.setAttribute('data-service-report-owner',actor+'|'+d+'|'+workspace);
 const valid=()=>!rj520Leaving&&current===d&&user?.id===actor&&page===workspace&&host.isConnected&&can(d,'attendance');
 if(!valid())throw Error('Fire service report requires authorized officer access.');
 let rid=c?.report_id||crypto.randomUUID(),callId=c?.call_id||null;
 const get=()=>query(db.rpc('rj528w_get',{d,rid}));
 let report=await get();
 if(report)callId=report.call_id;
 let mode=report?.association||(callId?'linked':'pending'),serviceAt=report?.service_at||new Date().toISOString();
 const contextFor=(m=mode,at=serviceAt)=>query(db.rpc('rj528x_context',{d,c:callId,at_time:at,mode:m,device_zone:rj528xDeviceZone()}));
 let context=await contextFor();
 if(!valid())return;
 const section=el('div','',host);section.className='rj528r-workspace';
 const state=el('p','',section);state.setAttribute('role','status');
 const content=el('div','',section);
 const refresh=async()=>{report=await get();callId=report.call_id;mode=report.association;serviceAt=report.service_at||serviceAt;context=await contextFor();if(valid())draw()};
 function draw(){
  if(!valid())return;
  content.replaceChildren();
  const status=report?.status||'draft';state.textContent=status==='draft'?'Draft — approval required for PDF':'Approved — ready to download';
  el('p',({linked:'Linked to incident',pending:'Awaiting dispatch log',standalone:'Non-dispatched service'})[mode],content);
  if(report&& !callId){
   const link=el('details','',content);el('summary','Attach to a dispatch incident later',link);
   el('p','Save any draft edits before linking. Confirm the incident yourself; no automatic links are made.',link);
   const matchDate=el('input','',el('label','Search near date (adjust if needed)',link));matchDate.type='date';matchDate.value=new Date(report.service_at||serviceAt).toISOString().slice(0,10);const results=el('div','',link);
   button('Find matching incidents',link,async()=>{
    if(!valid())return;
    results.replaceChildren();const t=Date.parse(matchDate.value+'T12:00:00');if(!Number.isFinite(t))throw Error('Choose a search date');
    const options=await query(db.from('rj_calls').select('*').eq('department_id',d).eq('cancelled',false).gte('started_at',new Date(t-7*86400000).toISOString()).lte('started_at',new Date(t+7*86400000).toISOString()).order('started_at',{ascending:false}).limit(500));
    if(!valid())return;
    const available=options.filter(rj528rEligible).sort((a,b)=>Math.abs(Date.parse(a.started_at)-t)-Math.abs(Date.parse(b.started_at)-t));
    if(!available.length)el('p','No eligible calls within seven days of the search date. Adjust the date and try again.',results);
    for(const x of available){const row=el('div','',results);el('p',x.incident_number+' · '+x.kind+' · '+rj528vDate(x.started_at,context.timezone)+' · Run '+(x.run_number||'Not assigned'),row);
     button('Link this incident',row,async()=>{if(!valid()||!confirm('Attach this saved report to '+x.incident_number+'? Unsaved edits will be discarded. An approved PDF remains unchanged.'))return;
      report=await query(db.rpc('rj528w_link',{d,rid,c:x.id,expected:report.revision}));await refresh();});
    }
   });
  }
  if(status==='draft'){
   el('p','Customer-release information only. Do not include patient details, third-party contact information, confidential witness statements, restricted evidence or private links. Enter unknown or not applicable rather than guessing.',content);
   const info=el('div','',content);el('p','Report time zone: '+context.timezone,info);let modeInput,dateInput;
   if(callId){el('p','Dispatch incident #: '+context.incident_number,info);el('p','Department run #: '+(context.run_number||'Not assigned'),info);el('p','Incident date / time: '+rj528vDate(context.incident_at,context.timezone),info);}
   else{
    modeInput=el('select','',el('label','Service / dispatch association',info));
    el('option','Dispatch log pending — link later',modeInput).value='pending';el('option','Non-dispatched service — standalone',modeInput).value='standalone';modeInput.value=mode;
    dateInput=el('input','',el('label','Service date and time (device: '+rj528xDeviceZone()+')',info));dateInput.type='datetime-local';dateInput.required=true;
    const dt=new Date(serviceAt);dateInput.value=new Date(dt.getTime()-dt.getTimezoneOffset()*60000).toISOString().slice(0,16);
   }
   const association=()=>modeInput?.value||'linked';
   const timeValue=()=>{if(callId)return null;const dt=new Date(dateInput.value);if(!Number.isFinite(dt.getTime()))throw Error('Enter the service date and time');return dt.toISOString();};
   const signature=()=>JSON.stringify([payload(),association(),timeValue()]);
   const freshContext=()=>contextFor(association(),timeValue());
   const save=(p,approval,review)=>query(db.rpc('rj528x_save',{d,rid,c:callId,at_time:timeValue(),mode:association(),expected:report?.revision||0,p,approve:approval,reviewed_context:review,device_zone:rj528xDeviceZone()}));
   const fields={},form=el('div','',content);
   for(const [group,defs] of rj528vGroups){
    const panel=el('details','',form);panel.className='rj528v-fields';el('summary',group,panel);panel.open=group==='Incident information'||group==='Reporting station and recipient';
    for(const [k,label,max,type] of defs){
     const l=el('label',label,panel);let input;
     if(type==='select'){input=el('select','',l);el('option','Choose incident type',input).value='';for(const t of rj528vTypes)el('option',t,input).value=t;}
     else{input=el(type==='textarea'?'textarea':'input','',l);if(type==='textarea')input.rows=4;else input.type=type||'text';input.maxLength=max;}
     input.value=report?.payload?.[k]??(k==='incident_type'?rj528vType(c||{}):'');fields[k]=input;
     if(k==='timeline'&&callId)button('Use recorded response times',panel,async()=>{if(!valid())return;if(input.value.trim()&&!confirm('Replace the current timeline with recorded incident response times?'))return;try{context=await freshContext();if(valid()){input.value=rj528vRecordedTimeline(context);input.dispatchEvent(new Event('input'));}}catch(e){throw Error('Unable to load recorded response times: '+e.message);}});
    }
   }
   const payload=()=>({report_format:'expanded_v1',...Object.fromEntries(rj528vFields.map(([k])=>[k,fields[k].value.trim()]))});
   const validEmail=v=>/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(v);
   function check(p,approval){if((p.customer_email&&!validEmail(p.customer_email))||(p.reply_to&&!validEmail(p.reply_to)))throw Error('Enter a single valid email address in each email field.');if(approval){const required=['incident_type','location','station','officer_in_charge','customer_name','summary','findings','actions','recommendations'];const missing=required.filter(k=>!p[k]);if(missing.length){for(const k of missing)fields[k].closest('details').open=true;throw Error('Complete: '+missing.map(k=>rj528vFields.find(f=>f[0]===k)[1]).join(', '));}}}
   const preview=el('div','',content);let reviewed=null,reviewedContext=null;let approve;
   const invalidate=()=>{reviewed=null;reviewedContext=null;preview.replaceChildren();if(approve)approve.disabled=true;};
   for(const f of [...Object.values(fields),modeInput,dateInput].filter(Boolean))f.addEventListener('input',invalidate);
   const actions=el('div','',content);actions.className='rj528r-actions';
   let busy=false;
   const execute=async(fn)=>{if(busy||!valid())return;busy=true;for(const b of actions.querySelectorAll('button'))b.disabled=true;try{await fn()}finally{busy=false;if(actions.isConnected){for(const b of actions.querySelectorAll('button'))b.disabled=false;approve.disabled=!reviewed;}}};
   button('Save draft',actions,()=>execute(async()=>{const p=payload();check(p,false);report=await save(p,false,null);await refresh();if(valid())state.textContent='Draft saved — approval required for PDF';}));
   button('Preview customer report',actions,()=>execute(async()=>{const p=payload();check(p,true);const sig=signature();const fresh=await freshContext();if(!valid())return;if(signature()!==sig)throw Error('Report changed during preview. Preview it again.');
    context=fresh;reviewedContext=rj528vMeta(fresh);reviewed=sig;preview.replaceChildren();el('h3','Review before approval',preview);if(p.customer_email)el('p','Optional customer email (not printed): '+p.customer_email,preview);
    rj528vCard(preview,p,reviewedContext,null,null);approve.disabled=false;}));
   approve=button('Approve report',actions,()=>execute(async()=>{const p=payload();check(p,true);if(reviewed!==signature()||!reviewedContext)throw Error('Preview the current report before approval.');if(!confirm('Electronically approve this report under your own signed-in officer account for '+p.customer_name+'? Confirm the recipient is authorized, the incident information is accurate and there is no confidential or patient information.'))return;report=await save(p,true,reviewedContext);await refresh();}));approve.disabled=true;
   return;
  }
  const displayed=rj528xDisplayReport(report,context.timezone);const p=displayed.payload,s=displayed.snapshot;
  if(!p||!s)throw Error('Approved report content unavailable');
  if(p.customer_email)el('p','Optional customer email (not printed): '+p.customer_email,content);
  const expanded=s.format==='expanded_v1';const card=expanded?rj528vCard(content,p,s,report.approved_at,report.revision):rj528rReportCard(content,p,s,report.approved_at);
  if(!expanded)el('p','Report revision: '+report.revision,card);
  if(report.first_attempt_at)el('p','Previous email attempt recorded. This release does not send email or verify delivery.',content);
  if(s.timezone_display_adjusted)el('p','This older UTC report is displayed and exported in '+s.timezone+'. Its stored approval and timestamps are unchanged.',content);
  el('p','Download the approved customer copy and share it manually using your department’s approved process.',content);
  const action=el('div','',content);action.className='rj528r-actions';
  button('Download PDF',action,async()=>{if(!valid())return;const revision=report.revision;const latest=await get();if(!valid())return;if(latest?.revision!==revision||latest?.status==='draft'){report=latest;draw();throw Error('The report changed. Review the current approved copy before downloading.');}rj528sDownload(rj528xDisplayReport(latest,context.timezone))});
  button('Print / save as PDF',action,async()=>{if(!valid())return;const revision=report.revision;const latest=await get();if(!valid())return;if(latest?.revision!==revision||latest?.status==='draft'){report=latest;draw();throw Error('The report changed. Review the current approved copy before printing.');}rj528rPrint(card)});
  if(report.association==='linked'&&s.association&&s.association!=='linked')el('p','Linked after approval. This PDF preserves the original approved copy; select Edit / make changes and reapprove if you want dispatch identifiers printed.',content);
  if(status==='approved'&&!report.first_attempt_at)button('Edit / make changes',action,async()=>{if(!valid()||!confirm('Edit this approved report? It will be returned to draft and must be approved again after your changes. Previously downloaded copies cannot be recalled.'))return;await query(db.rpc('rj528w_unapprove',{d,rid,expected:report.revision}));await refresh()});
 }
 draw();
}

const RJ528S_PDF_WIDTHS=[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,0,556,0,222,556,333,1000,556,556,333,1000,667,333,1000,0,611,0,0,222,222,333,333,350,556,1000,333,1000,500,333,944,0,500,500,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,333,400,584,333,333,333,556,537,278,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,584,611,556,556,556,556,500,556,500],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,0,556,0,278,556,500,1000,556,556,333,1000,667,333,1000,0,611,0,0,278,278,500,500,350,556,1000,333,1000,556,333,944,0,500,556,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,333,400,584,333,333,333,611,556,278,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,584,611,611,611,611,611,556,611,556]];
// RC528s: self-contained PDF 1.4 writer, US Letter, standard Helvetica fonts.
// Use WinAnsi with exact encoding and explicit fallback for unsupported text.
function rj528sPDF(report){
 const p=report.payload,s=report.snapshot;
 if(report.status==='draft'||!report.approved_at||!p||!s)throw Error('Approve the customer report before downloading.');
 const cp='€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';
 const byte=ch=>{const n=ch.codePointAt(0);if(n>=32&&n<=126||n>=160&&n<=255)return n;const i=cp.indexOf(ch);if(i>=0&&n>=160)return 128+i;throw Error('The report contains a character not supported by the downloadable PDF font. Use Print / save as PDF instead to preserve the original text.');};
 const clean=v=>String(v??'').normalize('NFC').replace(/\r\n?/g,'\n').replace(/\t/g,'    ');
 const encode=v=>[...v].map(ch=>'\\'+byte(ch).toString(8).padStart(3,'0')).join('');
 const widths=RJ528S_PDF_WIDTHS;
 const measure=(v,size,bold=false)=>[...v].reduce((a,ch)=>a+(widths[bold?1:0][byte(ch)]||1000)*size/1000,0);
 const wrap=(v,size,bold=false,limit=504)=>{
  const output=[];
  for(const para of clean(v).split('\n')){
   let line='';
   for(const word of para.split(/ +/)){
    if(!word)continue;
    const candidate=line?line+' '+word:word;
    if(measure(candidate,size,bold)<=limit){line=candidate;continue;}
    if(line){output.push(line);line='';}
    for(const ch of word){if(line&&measure(line+ch,size,bold)>limit){output.push(line);line='';}line+=ch;}
   }
   output.push(line);
  }
  return output;
 };
 const pages=[];let commands=[],y=0;
 const text=(v,x,yy,size=11,bold=false,color='0.14 0.16 0.19')=>commands.push('BT /'+(bold?'F2':'F1')+' '+size+' Tf '+color+' rg 1 0 0 1 '+x+' '+yy+' Tm ('+encode(v)+') Tj ET');
 const rule=(yy)=>commands.push('0.75 0.63 0.43 RG 1 w 54 '+yy+' m 558 '+yy+' l S');
 const start=()=>{commands=[];pages.push(commands);text('CUSTOMER INCIDENT REPORT',54,744,12,true,'0.51 0.13 0.16');rule(732);y=710;};
 const room=h=>{if(y-h<72)start();};
 const lines=(v,size=11,bold=false,leading=15,color)=>{for(const line of wrap(v,size,bold)){room(leading);text(line,54,y,size,bold,color);y-=leading;}};
 const field=(label,value)=>{if(value){lines(label+': '+value);}};
 const section=(label,value)=>{room(44);y-=8;lines(label,12,true,17,'0.51 0.13 0.16');lines(value);y-=5;};
 if(s.format==='expanded_v1'){
  const dark='0.14 0.16 0.19',red='0.51 0.13 0.16',muted='0.35 0.38 0.42';
  const rect=(x,top,w,h)=>commands.push('0.973 0.957 0.926 rg 0.85 0.83 0.79 RG 0.5 w '+x+' '+(top-h)+' '+w+' '+h+' re B');
  const h4=label=>{y-=10;text(label,54,y,12,true,red);y-=16;};
  const gridRow=(row,draw=true)=>{
   const cols=row.map(([label,val])=>({label:wrap(label,8.5,true,234),value:wrap(val||'Not recorded',10.5,false,234)}));
   const h=Math.max(...cols.map(x=>x.label.length*11+x.value.length*14+14));
   if(!draw)return h;
   room(h);for(let j=0;j<cols.length;j++){const x=54+j*252,col=cols[j];rect(x,y,252,h);let yy=y-12;for(const l of col.label){text(l,x+8,yy,8.5,true,muted);yy-=11;}for(const v of col.value){text(v,x+8,yy-2,10.5,false,dark);yy-=14;}}y-=h;return h;
  };
  const timelineHead=()=>{rect(54,y,158,19);rect(212,y,346,19);text('Time',62,y-13,9,true,muted);text('Event',220,y-13,9,true,muted);y-=19;};
  const timeline=(rows)=>{
   if(!rows.length){lines('Not recorded',10.5,false,14);return;}
   room(36);timelineHead();
   for(const [time,event] of rows){
    const left=wrap(time||'—',10,false,142),right=wrap(event||'—',10,false,330),count=Math.max(left.length,right.length);
    let at=0;while(at<count){
     if(y-25<72){start();timelineHead();}
     const take=Math.min(count-at,Math.max(1,Math.floor((y-72-10)/14))),h=take*14+10;
     for(let i=0;i<take;i++){if(left[at+i]!==undefined)text(left[at+i],62,y-13-i*14,10);if(right[at+i]!==undefined)text(right[at+i],220,y-13-i*14,10);}
     y-=h;commands.push('0.85 0.83 0.79 RG 0.5 w 54 '+y+' m 558 '+y+' l S');at+=take;
    }
   }
  };
  const groups=rj528vContent(p,s,report.approved_at,report.revision);
  start();
  for(let i=0;i<groups.length;i++){
   if(i)start();
   lines(i===0?s.department:'Incident findings & disposition',21,true,26);
   lines(i===0?'Customer incident report':'Customer incident report · '+(s.run_number||s.incident_number||'Independent service'),12,true,17,red);y-=4;
   for(const [title,value,kind] of groups[i]){
    const needed=Array.isArray(value)&&kind!=='timeline'&&value.length?gridRow(value[0],false)+32:48;
    room(needed);h4(title);
    if(kind==='timeline')timeline(value);
    else if(Array.isArray(value))for(const row of value)gridRow(row);
    else lines(value,10.5,false,14);
    y-=5;
   }
  }
  y-=14;if(s.timezone_display_adjusted)lines('Local-time display ('+s.timezone+'); original approval and recorded timestamps unchanged.',9,false,12,muted);lines('This report summarizes the service provided and is not a medical patient care record. Third-party confidential information and restricted evidence are not included.',9,false,12,muted);
 }else{
 start();
 lines(s.department,21,true,26);
 y-=6;
 field('Dispatch incident #',s.incident_number);
 field('Department run #',s.run_number||'Not assigned');
 field('Incident date / time',rj528vDate(s.incident_at,s.timezone||'UTC'));
 field('Prepared for',p.customer_name);
 field('Service location',p.location);
 field('Department contact',p.reply_to);
 y-=5;
 section('Reason for service',p.summary);
 section('Findings',p.findings);
 section('Actions taken',p.actions);
 section('Recommendations / next steps',p.recommendations);
 room(70);y-=8;rule(y);y-=20;
 field('Approved by',s.approved_by_name);
 field('Approved on',rj528vDate(report.approved_at,s.timezone||'UTC'));
 field('Report revision',String(report.revision));
 y-=8;if(s.timezone_display_adjusted)lines('Local-time display ('+s.timezone+'); original approval and recorded timestamps unchanged.',9,false,12);lines('This report summarizes the service provided and is not a medical patient care record.',9,false,12);
 }
 const objs=['','<< /Type /Catalog /Pages 2 0 R >>','','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
 const kids=[];
 for(let i=0;i<pages.length;i++){
  commands=pages[i];rule(52);text('ReadyJake | Customer copy',54,36,9);text('Page '+(i+1)+' of '+pages.length,470,36,9);
  const n=objs.length,body=commands.join('\n')+'\n';kids.push(n+' 0 R');
  objs.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents '+(n+1)+' 0 R >>');
  objs.push('<< /Length '+body.length+' >>\nstream\n'+body+'endstream');
 }
 objs[2]='<< /Type /Pages /Count '+kids.length+' /Kids ['+kids.join(' ')+'] >>';
 let file='%PDF-1.4\n',offsets=[0];
 for(let i=1;i<objs.length;i++){offsets.push(file.length);file+=i+' 0 obj\n'+objs[i]+'\nendobj\n';}
 const xref=file.length;file+='xref\n0 '+objs.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(v=>String(v).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+objs.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 return new Uint8Array([...file].map(ch=>ch.charCodeAt(0)));
}
function rj528sDownload(report){
 const bytes=rj528sPDF(report),s=report.snapshot;
 const safe=v=>String(v||'').replace(/[^A-Za-z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,80);
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
 a.download='ReadyJake-'+(safe(s.incident_number)||'service-'+safe(report.id).slice(0,8))+'-customer-report-r'+report.revision+'.pdf';
 const url=a.href;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}


// RC528t: a dedicated Field Operations menu for customer-facing incident PDFs.
function rj528tScope(){
 const reportWindow=document.querySelector('dialog[data-service-report-owner]');if(reportWindow&&reportWindow.dataset.serviceReportOwner!==user?.id+'|'+current+'|'+page){reportWindow.replaceChildren();if(reportWindow.open)reportWindow.close();reportWindow.remove();}
 const panel=$('customerReportsPage'),body=$('customerReportsBody');
 if(!panel||!body)return;
 const allowed=page==='customerReports'&&current&&user?.id&&can(current,'attendance')&&!rj520Leaving;
 const same=panel.dataset.department===current&&panel.dataset.actor===user?.id;
 if(!allowed||!same){
  body.replaceChildren();
  const modal=document.querySelector('dialog.rj-incident-window[data-workspace="customerReports"]');
  if(modal){if(modal.open)modal.close();modal.remove();}
  if(page==='customerReports')page='home';
 }
 panel.hidden=!(allowed&&same);
}
async function rj528tOpen(d){
 if(rj520Leaving||current!==d||!user?.id||!can(d,'attendance'))return;
 const actor=user.id,panel=$('customerReportsPage'),root=$('customerReportsBody');
 panel.dataset.department=d;panel.dataset.actor=actor;
 root.replaceChildren();page='customerReports';view();window.scrollTo(0,0);
 const container=el('div','',root);
 const valid=()=>!rj520Leaving&&current===d&&user?.id===actor&&page==='customerReports'&&can(d,'attendance')&&container.isConnected;
 el('h3',depts.find(x=>x.id===d)?.name||'Active department',container);
 el('p','Create a service report on scene, even before dispatch paperwork arrives, or for a non-dispatched service.',container);
 const open=(opts,title='Fire service report')=>{const result=rjOpenIncidentWindow(title,d,null,h=>rj528rWorkspace(d,opts,h),'customerReports');const dialog=document.querySelector('dialog.rj-incident-window');dialog?.addEventListener('close',()=>{if(valid())void load().catch(e=>{status.textContent=e.message})},{once:true});return result;};
 let zoneInfo=await query(db.rpc('rj528x_zone',{d,device_zone:rj528xDeviceZone()}));if(!valid())return;
 let reportZone=zoneInfo.timezone;
 button('＋ New service report',container,()=>open({}));
 const zoneBox=el('div','',container);
 const zoneText=el('p','Report time zone: '+reportZone+' ('+({report:'department report setting',numbering:'department numbering setting',device:'device time zone',fallback:'UTC fallback'})[zoneInfo.source]+')',zoneBox);
 if(rj518IsAdmin(d)){
  const settings=el('details','',zoneBox);el('summary','Change report time zone',settings);
  const zoneInput=personnelField(settings,'Department time zone (IANA name)',reportZone);
  const common=el('select','',el('label','Common US time zones',settings));el('option','Choose or enter another time zone',common).value='';
  for(const [label,z] of [['Eastern (Vermont)','America/New_York'],['Central','America/Chicago'],['Mountain','America/Denver'],['Pacific','America/Los_Angeles'],['Arizona','America/Phoenix'],['Alaska','America/Anchorage'],['Hawaii','Pacific/Honolulu'],['UTC','UTC']])el('option',label,common).value=z;
  common.onchange=()=>{if(common.value)zoneInput.value=common.value};
  button('Save report time zone',settings,async()=>{if(!valid())return;const z=zoneInput.value.trim();try{new Intl.DateTimeFormat('en-US',{timeZone:z}).format(new Date())}catch{throw Error('Enter a valid time zone')};zoneInfo=await query(db.rpc('rj528x_set_zone',{d,z}));if(!valid())return;reportZone=zoneInfo.timezone;zoneText.textContent='Report time zone: '+reportZone+' (department report setting)';await load();notice('Report time zone saved.');});
 }
 const year=personnelField(container,'Incident year',String(new Date().getFullYear()),'number');year.min='1900';year.max='2200';year.step='1';
 const search=personnelField(container,'Search incident / run number, service location, type or status','');
 const status=el('p','',container);status.setAttribute('role','status');
 const cards=el('div','',container);
 let rows=[],saved=[],seq=0,loadedYear=null,shownLimit=50;
 const draw=()=>{
  if(!valid())return;
  const needle=search.value.trim().toLowerCase();
  const found=rows.filter(c=>!saved.some(r=>r.call_id===c.id)).filter(c=>[c.incident_number,c.run_number,c.kind,rjCallCategoryLabel(c)].join(' ').toLowerCase().includes(needle));
  cards.replaceChildren();
  const reports=saved.filter(r=>[r.incident_number,r.run_number,r.location,r.kind,r.association,r.status].join(' ').toLowerCase().includes(needle));
  status.textContent=reports.length+' saved report(s) · '+reports.filter(r=>r.association==='pending').length+' awaiting dispatch · '+reports.filter(r=>r.association==='standalone').length+' non-dispatched · '+found.length+' other eligible incident(s)';
  el('h3','Saved service reports (all years)',cards);
  for(const r of reports){const card=el('section','',cards);el('h3',(r.kind||'Service report')+' · '+(r.location||'Location not recorded'),card);
   el('p',({linked:'Linked: '+r.incident_number,pending:'Awaiting dispatch log',standalone:'Non-dispatched service'})[r.association]+' · '+r.status+' · '+rj528vDate(r.service_at,reportZone),card);
   button('Open saved report',card,()=>open({report_id:r.id,call_id:r.call_id}));
  }
  if(!reports.length)el('p','No saved reports match.',cards);
  el('h3','Existing incidents without a report',cards);
  for(const c of found.slice(0,shownLimit)){
   const card=el('section','',cards);card.dataset.category=rjCallCategory(c);
   el('h3',c.incident_number+' · '+c.kind,card);
   el('p','Department run #: '+(c.run_number||'Not assigned')+' · '+rjCallCategoryLabel(c),card);
   el('p',rj528vDate(c.started_at,reportZone),card);
   button('Open customer report',card,()=>{if(!valid())return;return open({...c,call_id:c.id},'Customer incident report')});
  }
  if(!found.length)el('p','No eligible incidents match this search.',cards);
  if(found.length>shownLimit)button('Show more incidents',cards,()=>{shownLimit+=50;draw()});
 };
 async function load(){
  if(!valid())return;
  const y=Number(year.value);if(!Number.isInteger(y)||y<1900||y>2200)throw Error('Enter a valid incident year.');
  const request=++seq;rows=[];loadedYear=null;cards.replaceChildren();status.textContent='Loading incidents…';
  search.disabled=true;
  try{
   const mods=await query(db.from('modules').select('module,enabled').eq('department_id',d).eq('module','calls'));
   if(!valid()||seq!==request)return;
   if(!mods.some(m=>m.enabled)){status.textContent='Incidents module is disabled for this department.';return;}
   const start=new Date(y,0,1).toISOString(),end=new Date(y+1,0,1).toISOString(),all=[];
   // Fetch bounded pages to avoid silently truncating departments with more than 1,000 annual calls.
   for(let offset=0;;offset+=500){
    const batch=await query(db.from('rj_calls').select('*').eq('department_id',d).eq('cancelled',false).gte('started_at',start).lt('started_at',end).order('started_at',{ascending:false}).order('id',{ascending:true}).range(offset,offset+499));
    if(!valid()||seq!==request)return;
    all.push(...batch.filter(rj528rEligible));if(batch.length<500)break;
   }
   saved=await query(db.rpc('rj528w_list',{d}));if(!valid()||seq!==request)return;rows=all;loadedYear=y;shownLimit=50;draw();
  }catch(e){if(valid()&&seq===request){status.textContent='Unable to load incidents: '+(e.message||String(e));cards.replaceChildren();}}
  finally{if(valid()&&seq===request)search.disabled=false;}
 }
 search.oninput=()=>{shownLimit=50;if(loadedYear!==null)draw()};
 year.onchange=()=>{void load().catch(e=>{if(valid())status.textContent=e.message})};
 button('Apply year / refresh',container,load);
 // Move refresh above the results.
 container.insertBefore(container.lastElementChild,status);
 await load();
}


// RC528u: each department independently elects and configures its numbering policy.
function rj528uLocalDate(value,tz){
 if(!value||!Number.isFinite(value.getTime()))return null;
 try{const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(value).map(x=>[x.type,x.value]));return parts.year+'-'+parts.month+'-'+parts.day;}catch{return null;}
}
function rj528uExample(p){
 const y=Number(String(p.start_date).slice(0,4)),n=Number(p.first_number);
 if(!Number.isInteger(y)||y<1900||!Number.isInteger(n)||n<1)return '—';
 return p.prefix+(p.format==='YYYY-NNNN'?y+'-':p.format==='YY-NNNN'?String(y).slice(-2)+'-':'')+String(n).padStart(4,'0');
}
function rj528uAdminPanel(parent,d){
 const actor=user?.id,details=el('details','',parent);el('summary','Department run numbering',details);const body=el('div','',details);
 const valid=()=>!rj520Leaving&&current===d&&user?.id===actor&&page==='admin'&&rj518IsAdmin(d)&&body.isConnected;
 let loading=false;
 async function render(){
  if(!valid()||loading)return;loading=true;body.replaceChildren();el('p','Loading numbering policy…',body);
  try{
   const old=await query(db.rpc('rj528u_settings',{d,p:null}));if(!valid())return;body.replaceChildren();
   el('p',old?(old.locked?'Automatic numbering configured and locked to preserve issued numbers.':'Automatic numbering configured. Settings can be changed only before the first number is issued.'):'Automatic numbering is off. Configure this department independently; historical incident numbers are preserved.',body);
   const tz=personnelField(body,'Department time zone (IANA)',old?.timezone||Intl.DateTimeFormat().resolvedOptions().timeZone||'America/New_York');
   const start=personnelField(body,'Activation date (local midnight)',old?.start_date||'2027-01-01','date');
   const reset=maintenanceSelect(body,'Sequence reset',[['calendar_year','Every January 1'],['continuous','Never — continuous sequence']],old?.reset_mode||'calendar_year');
   const format=maintenanceSelect(body,'Run number format',[['YYYY-NNNN','2027-0001'],['YY-NNNN','27-0001'],['NNNN','0001']],old?.format||'YYYY-NNNN');
   const prefix=personnelField(body,'Optional prefix (e.g. FD-) ',old?.prefix||'');prefix.maxLength=12;
   const first=personnelField(body,'First number',String(old?.first_number||1),'number');first.min='1';first.max='999999999';first.step='1';
   const eligible=maintenanceSelect(body,'Assign a run number to',[['confirmed_response','Confirmed response only (Fire and EMS share one sequence)'],['all_non_cancelled','All non-cancelled incident records']],old?.eligibility||'confirmed_response');
   const example=el('p','',body);const status=el('p','',body);status.setAttribute('role','status');
   const payload=()=>({timezone:tz.value.trim(),start_date:start.value,reset_mode:reset.value,format:format.value,prefix:prefix.value.trim(),first_number:Number(first.value),eligibility:eligible.value});
   const preview=()=>example.textContent='First run number: '+rj528uExample(payload());
   for(const item of [start,format,prefix,first])item.addEventListener('input',preview);preview();
   el('p','Numbered records retain their original reservation if voided; numbers are never reassigned to a different incident. Activation does not renumber prior incidents.',body);
   const savePolicy=button('Save department numbering policy',body,async()=>{if(!valid())return;const p=payload();if(!p.start_date||!rj528uLocalDate(new Date(),p.timezone)||!Number.isInteger(p.first_number)||p.first_number<1||p.first_number>999999999||!/^[A-Za-z0-9-]{0,12}$/.test(p.prefix))throw Error('Check the start date, time zone, prefix and first number.');if(!confirm('Activate numbering for '+(depts.find(x=>x.id===d)?.name||'this department')+' starting '+p.start_date+' at local midnight? Existing incidents are preserved, and settings lock after the first run number is issued.'))return;try{await query(db.rpc('rj528u_settings',{d,p}));if(valid())status.textContent='Numbering policy saved.';}catch(e){if(valid())status.textContent=e.message||String(e);throw e;}});
   if(old?.locked){for(const input of [tz,start,reset,format,prefix,first,eligible])input.disabled=true;savePolicy.disabled=true;}
   const registerYear=personnelField(body,'Numbering register year',String(new Date().getFullYear()),'number');
   const register=el('div','',body);
   button('View numbering register',body,async()=>{if(!valid())return;const y=Number(registerYear.value);if(!Number.isInteger(y)||y<1900||y>2200)throw Error('Enter a valid year.');const data=await query(db.rpc('rj528u_register',{d,y}));if(!valid())return;register.replaceChildren();el('p',data.count+' reserved · '+data.voided+' voided'+(data.count>200?' · Showing latest 200':''),register);for(const row of data.rows){el('p',row.run_number+' · '+(row.active?'Issued':'VOID')+' · '+(row.incident_number||'Incident removed')+' · '+row.source,register);}});
  }catch(e){if(valid()){body.replaceChildren();el('p','Numbering settings unavailable: '+(e.message||String(e)),body);}}
  finally{loading=false;}
 }
 details.addEventListener('toggle',()=>{if(details.open)void render()});
}


// RC528y: actual unit-linked operator qualifications, independent of general credentials.
function rj528yStatus(q,today){
 if(!q)return 'Not recorded';
 if(q.status==='training')return 'In training';
 if(q.status==='revoked')return 'Revoked';
 if(q.expires_on&&q.expires_on<today)return 'Expired';
 return 'Qualified';
}
function rj528yScope(k){return ({drive:'Drive only',operate:'Operate equipment only',both:'Drive and operate'})[k]||'Scope not specified';}
async function rj528yPanel(d,u,parent,departmentName=''){
 const actor=user?.id,activeDepartment=current,activePage=page;
 const valid=()=>!rj520Leaving&&user?.id===actor&&current===activeDepartment&&page===activePage&&parent.isConnected;
 if(!valid())return;
 let mods;
 try{mods=await query(db.from('modules').select('module,enabled').eq('department_id',d));}
 catch(e){if(valid())el('p','Apparatus qualifications unavailable: '+(e.message||e),parent);return;}
 if(!valid()||!['personnel','apparatus'].every(k=>mods.some(m=>m.module===k&&m.enabled)))return;
 const box=el('section','',parent);box.className='rj528y-qualification';
 el('h3','Apparatus qualifications'+(departmentName?' — '+departmentName:''),box);
 const out=el('div','',box);let seq=0;
 const live=()=>valid()&&box.isConnected;
 async function load(){
  const ticket=++seq;out.replaceChildren();el('p','Loading apparatus qualifications…',out);
  try{
   const data=await query(db.rpc('rj528y_list',{d,u}));
   if(!live()||ticket!==seq)return;
   out.replaceChildren();
   const today=dayKey(new Date()),units=data.units||[],canEdit=data.can_edit===true;
   const count=units.filter(a=>a.service_status!=='Retired'&&rj528yStatus(a.qualification,today)==='Qualified').length;
   el('p',count+' qualified apparatus unit'+(count===1?'':'s'),out);
   if(!canEdit)el('small','Only qualifications officers can record or change authorizations. Own records require independent review except for the authorized beta exception.',out);
   else el('small','Record the approved scope for each unit. Record existing qualified operators without entering historical training hours or an unknown qualification date. Qualifications do not transfer to replacement apparatus.',out);
   const shown=units.filter(a=>canEdit||a.qualification);
   if(!shown.length)el('p',units.length?'No apparatus qualifications recorded.':'No apparatus entered in this department.',out);
   const editHost=el('div','',out);
   for(const a of shown){
    const q=a.qualification,row=el('div','',out);row.className='line';
    el('strong',[a.unit_number,a.name].filter(Boolean).join(' · '),row);
    const state=rj528yStatus(q,today);
    el('p',[state,q?rj528yScope(q.scope):'',a.service_status==='Retired'?'Retired apparatus':a.service_status].filter(Boolean).join(' · '),row);
    if(q){
     el('small','Qualification date: '+(q.qualified_on||'Not recorded')+' · Expiration: '+(q.expires_on||'None recorded'),row);
     if(q.recognized_on)el('small','Previously recorded authorization recognition: '+q.recognized_on,row);
     if(q.notes)el('p',q.notes,row);
     el('small','Last updated by '+q.updated_by_name+' · '+new Date(q.updated_at).toLocaleDateString(),row);
    }
    if(canEdit&&a.service_status!=='Retired')button(q?'Edit qualification':'Record qualification',row,()=>{
     editHost.replaceChildren();const f=el('section','',editHost);
     el('h3','Qualification — '+a.unit_number+' '+a.name,f);
     const status=el('select','',el('label','Status',f));
     for(const [v,l] of [['','Choose status'],['training','In training'],['qualified','Qualified'],['revoked','Revoked / not authorized']])el('option',l,status).value=v;
     status.value=q?.status==='grandfathered'?'qualified':q?.status||'';
     const scope=el('select','',el('label','Authorized scope',f));
     for(const [v,l] of [['','Choose scope'],['drive','Drive only'],['operate','Operate equipment only'],['both','Drive and operate']])el('option',l,scope).value=v;
     scope.value=q?.scope||'';
     const earned=personnelField(f,'Qualification date (optional)',q?.status==='grandfathered'?'':q?.qualified_on||'','date');earned.max=today;
     el('small','If the original course completion date or training hours are unknown, leave them unrecorded. Qualified is sufficient after officer confirmation.',f);
     const expires=personnelField(f,'Expiration / renewal date (optional)',q?.expires_on||'','date');
     const notes=el('textarea','',el('label','Notes / limitations / evidence (optional)',f));notes.maxLength=2000;notes.value=q?.notes||'';
     if(u===actor)el('small','Beta self-authorization is enabled for your account. Saving your own qualification is recorded in the audit log; notes are optional.',f);
     const msg=el('p','',f);msg.setAttribute('role','status');
     const save=button('Save qualification',f,async()=>{
      if(!live()||!f.isConnected)return;
      const effectiveDate=earned.value;
      if(!status.value||!scope.value||effectiveDate>today||(expires.value&&effectiveDate&&expires.value<effectiveDate)){msg.textContent='Choose status and scope, and check qualification and expiration dates.';return;}
      const own=u===actor;
      const confirmation=own
       ? (status.value==='qualified'
          ? 'Self-authorize this apparatus qualification? Confirm that you have already completed the required training and are qualified for the selected scope. Your self-authorization will be recorded in the audit log.'
          : 'Save this change to your own apparatus qualification? Your self-review will be recorded in the audit log.')
       : 'Save this apparatus qualification for the selected member?';
      if(!confirm(confirmation))return;
      save.disabled=true;try{
       await query(db.rpc('rj528y_save',{d,u,a:a.id,s:status.value,k:scope.value,earned:effectiveDate||null,expires:expires.value||null,n:notes.value.trim(),expected:q?.updated_at||null}));
       if(live()){notice('Apparatus qualification saved.');await load();}
      }catch(e){if(live())msg.textContent=e.message||String(e);}
      finally{save.disabled=false;}
     });
     button('Cancel',f,()=>editHost.replaceChildren());f.scrollIntoView({block:'nearest'});
    });
   }
  }catch(e){if(live()&&ticket===seq){out.replaceChildren();el('p',rj529aMissingRPC(e)?'Database setup required: run RC529c.sql in Supabase, wait for the schema to reload, then select Retry.':'Apparatus qualifications unavailable: '+(e.message||e),out);button('Retry',out,load);}}
 }
 await load();
}

// RC528z: categorized supplemental operator training, not additional general attendance credit.
function rj528zCategories(){return [['driving','Driving'],['pump','Pump operations'],['hydraulic','Hydraulic rescue tools (Jaws of Life)'],['aerial','Aerial / ladder operations'],['saws','Power saws / cutting tools'],['portable_pump','Portable pump operations'],['rope_rescue','Rope / technical rescue equipment'],['scba','SCBA / breathing apparatus'],['other','Other equipment']];}
function rj528zLabel(k){return rj528zCategories().find(x=>x[0]===k)?.[1]||'Other equipment';}
function rj528zHours(n){return Math.floor(n/60)+'h'+(n%60?' '+String(n%60)+'m':'');}
function rj528zTotals(entries,year){
 const rows=entries.filter(x=>!x.voided_at&&(!year||x.training_on.slice(0,4)===year));
 const categories=new Map(),units=new Map(),equipmentDetails=new Map();let driving=0,equipment=0;
 for(const x of rows){const n=Number(x.minutes),key=x.category==='other'?'Other: '+x.equipment_detail:rj528zLabel(x.category);
  categories.set(key,(categories.get(key)||0)+n);
  if(x.category==='driving')driving+=n;else equipment+=n;
  const unitKey=x.apparatus_id||'portable';let a=units.get(unitKey);if(!a){a={name:x.apparatus_label||'Portable / no specific apparatus',driving:0,equipment:0,activities:new Map()};units.set(unitKey,a);}a[x.category==='driving'?'driving':'equipment']+=n;a.activities.set(key,(a.activities.get(key)||0)+n);
  if(x.category!=='driving'&&x.equipment_detail?.trim()){const detail=rj528zLabel(x.category)+' · '+x.equipment_detail.trim();equipmentDetails.set(detail,(equipmentDetails.get(detail)||0)+n);}
 }
 return {driving,equipment,categories,units,equipmentDetails};
}
async function rj528zPanel(d,u,parent,departmentName=''){
 const actor=user?.id,activeDepartment=current,activePage=page;
 const valid=()=>!rj520Leaving&&user?.id===actor&&current===activeDepartment&&page===activePage&&parent.isConnected;
 if(!valid())return;
 try{const mods=await query(db.from('modules').select('module,enabled').eq('department_id',d));
 if(!valid()||!['personnel','apparatus'].every(k=>mods.some(m=>m.module===k&&m.enabled)))return;}
 catch(e){if(valid())el('p','Operator training unavailable: '+(e.message||e),parent);return;}
 const box=el('section','',parent);box.className='rj528z-training';
 el('h3','Driving & equipment training'+(departmentName?' — '+departmentName:''),box);
 const controls=el('div','',box),out=el('div','',box);let selectedYear=dayKey(new Date()).slice(0,4),seq=0;
 const live=()=>valid()&&box.isConnected;
 async function load(){
  const ticket=++seq;controls.replaceChildren();out.replaceChildren();el('p','Loading training hours…',out);
  try{
   const data=await query(db.rpc('rj528z_list',{d,u}));if(!live()||ticket!==seq)return;
   const rows=data.entries||[],units=data.units||[],today=dayKey(new Date()),canEdit=data.can_edit===true;
   out.replaceChildren();
   const filter=el('select','',el('label','Training period',controls));
   el('option','Lifetime',filter).value='';
   for(const year of [...new Set([today.slice(0,4),...rows.map(r=>r.training_on.slice(0,4))])].sort().reverse())el('option',year===today.slice(0,4)?year+' · Year to date':year,filter).value=year;
   filter.value=selectedYear;
   const formHost=el('div','',controls);
   if(canEdit)button('+ Record training hours',controls,()=>{
    formHost.replaceChildren();const f=el('section','',formHost);el('h4','Record completed operator training',f);
    const category=el('select','',el('label','Training category',f));
    el('option','Select category',category).value='';for(const [k,l] of rj528zCategories())el('option',l,category).value=k;
    const unit=el('select','',el('label','Apparatus (required for driving)',f));
    el('option','No specific apparatus / portable equipment',unit).value='';
    for(const a of units)el('option',[a.unit_number,a.name,a.service_status==='Retired'?'Retired (historical)':''].filter(Boolean).join(' · '),unit).value=a.id;
    const detail=personnelField(f,'Equipment / activity details (required for Other)');detail.maxLength=200;
    const date=personnelField(f,'Training date',today,'date');date.min='1900-01-01';date.max=today;
    const hours=personnelField(f,'Hours','0','number'),minutes=personnelField(f,'Additional minutes','0','number');hours.min='0';hours.max='24';minutes.min='0';minutes.max='59';hours.step=minutes.step='1';
    const instructor=personnelField(f,'Instructor / evaluator (optional)');instructor.maxLength=200;
    const notes=el('textarea','',el('label','Notes / evidence (optional; required for beta self-review)',f));notes.maxLength=2000;
    const msg=el('p','',f);msg.setAttribute('role','status');let rid=crypto.randomUUID();
    const save=button('Save training hours',f,async()=>{
     if(!live()||!f.isConnected)return;
     const h=Number(hours.value),m=Number(minutes.value),total=h*60+m;
     if(!category.value||(category.value==='driving'&&!unit.value)||(category.value==='other'&&!detail.value.trim())||!date.value||date.value<'1900-01-01'||date.value>today||hours.value===''||minutes.value===''||!Number.isInteger(h)||!Number.isInteger(m)||h<0||m<0||m>59||total<1||total>1440){msg.textContent='Choose category, unit for driving, date and a duration of 1 minute to 24 hours. Other equipment requires details.';return;}
     if(u===actor&&!notes.value.trim()){msg.textContent='Document the evidence reviewed for beta self-entry.';return;}
     save.disabled=true;try{
      await query(db.rpc('rj528z_add',{d,u,rid,a:unit.value||null,k:category.value,detail:detail.value.trim(),day:date.value,mins:total,trainer:instructor.value.trim(),n:notes.value.trim()}));
      if(live()){if(selectedYear)selectedYear=date.value.slice(0,4);notice('Operator training hours saved.');await load();}
     }catch(e){if(live())msg.textContent=e.message||String(e);}finally{save.disabled=false;}
    });button('Cancel',f,()=>formHost.replaceChildren());f.scrollIntoView({block:'nearest'});
   });
   function render(){
    selectedYear=filter.value;out.replaceChildren();
    const totals=rj528zTotals(rows,selectedYear);
    const grid=el('div','',out);grid.className='rj-quick-grid';
    for(const [label,value] of [['Driving',totals.driving],['Equipment operations',totals.equipment],['Total operator training',totals.driving+totals.equipment]]){const tile=el('div','',grid);tile.className='rj-quick-tile';el('small',label,tile);el('strong',rj528zHours(value),tile);}
    el('small','Specialized hours only. Allocate actual time to each activity; do not count the same minutes twice. These are not added to general training attendance totals or automatic qualifications.',out);
    if(totals.categories.size){const list=el('div','',out);el('h4','Training by activity',list);for(const [label,n] of totals.categories)el('p',label+' — '+rj528zHours(n),list);}
    if(totals.units.size){const list=el('div','',out);el('h4','Training by apparatus',list);for(const [,a] of totals.units){const unit=el('details','',list);el('summary',a.name+' — Driving '+rj528zHours(a.driving)+' · Equipment '+rj528zHours(a.equipment),unit);for(const [activity,n] of a.activities)el('p',activity+' — '+rj528zHours(n),unit);}}
    if(totals.equipmentDetails.size){const list=el('details','',out);el('summary','Specific equipment / activity details',list);for(const [name,n] of totals.equipmentDetails)el('p',name+' — '+rj528zHours(n),list);}
    const visible=rows.filter(x=>!selectedYear||x.training_on.slice(0,4)===selectedYear);
    const activeRows=visible.filter(x=>!x.voided_at);
    if(activeRows.length)button('Download operator training CSV',out,()=>{if(live())downloadReport('Operator-training',selectedYear||'lifetime',['department','member_id','date','apparatus','activity','equipment_detail','minutes','instructor','notes'],activeRows.map(x=>({department:departmentName||depts.find(z=>z.id===d)?.name||d,member_id:u,date:x.training_on,apparatus:x.apparatus_label,activity:rj528zLabel(x.category),equipment_detail:x.equipment_detail,minutes:x.minutes,instructor:x.instructor,notes:x.notes})));});
    const history=el('details','',out);el('summary','Training log ('+visible.filter(x=>!x.voided_at).length+' active records)',history);
    if(!visible.length)el('p','No training hours logged for this period.',history);
    for(const x of visible){const row=el('div','',history);row.className='line';el('strong',x.training_on+' · '+rj528zLabel(x.category)+' · '+rj528zHours(Number(x.minutes)),row);
     if(x.apparatus_label||x.equipment_detail)el('p',[x.apparatus_label,x.equipment_detail].filter(Boolean).join(' · '),row);
     if(x.instructor)el('p','Instructor: '+x.instructor,row);if(x.notes)el('p',x.notes,row);
     el('small','Recorded by '+x.recorded_by_name,row);
     if(x.voided_at)el('p','Voided — '+x.void_reason+' · '+(x.voided_by_name||'Former officer'),row);
     else if(canEdit)button('Void incorrect entry',row,async()=>{
      if(!live())return;const reason=prompt('Reason for correction. Voided hours are removed from totals but retained in the log.');if(reason===null||!reason.trim())return;
      try{await query(db.rpc('rj528z_void',{d,u,rid:x.id,reason:reason.trim()}));if(live()){notice('Entry voided. Record the corrected hours as a new entry.');await load();}}catch(e){if(live())el('p',e.message||String(e),row);}
     }).className='secondary';
    }
   }
   filter.onchange=render;render();
  }catch(e){if(live()&&ticket===seq){out.replaceChildren();el('p',rj529aMissingRPC(e)?'Database setup required: run RC529c.sql in Supabase, wait for the schema to reload, then select Retry.':'Operator training unavailable: '+(e.message||e),out);button('Retry',out,load);}}
 }
 await load();
}

// RC529: expose the same operator ledger in Training records, never a second copy.
async function rj529TrainingBreakdown(parent,d){
 const actor=user?.id,activePage=page;
 const valid=()=>!rj520Leaving&&user?.id===actor&&current===d&&page===activePage&&parent.isConnected;
 const candidates=members.filter(m=>rj520Active(m,depts));
 const checks=await Promise.allSettled(candidates.map(async m=>{
  const mods=await query(db.from('modules').select('module,enabled').eq('department_id',m.department_id));
  return ['personnel','apparatus'].every(k=>mods.some(x=>x.module===k&&x.enabled))?m.department_id:null;
 }));
 if(!valid())return;
 const ids=checks.filter(x=>x.status==='fulfilled'&&x.value).map(x=>x.value);
 if(!ids.length&&checks.every(x=>x.status==='fulfilled'))return;
 const section=el('section','',parent);section.dataset.rjStart='Apparatus & equipment training breakdown';section.className='rj529-training-breakdown';
 el('h3','Apparatus & equipment training breakdown',section);
 if(checks.some(x=>x.status==='rejected'))el('small','Some department training modules could not be checked. Refresh to retry.',section);
 if(!ids.length)return;
 const dept=el('select','',el('label','Department',section));
 for(const id of ids)el('option',depts.find(x=>x.id===id)?.name||id,dept).value=id;
 dept.value=ids.includes(d)?d:ids[0];
 const memberHost=el('div','',section),result=el('div','',section);let serial=0;
 const live=()=>valid()&&section.isConnected;
 async function chooseDepartment(){
  const ticket=++serial,target=dept.value;
  memberHost.replaceChildren();result.replaceChildren();
  if(!live()||!ids.includes(target))return;
  const departmentName=depts.find(x=>x.id===target)?.name||target;
  if(can(target,'training')||can(target,'qualifications')){
   el('p','Loading members…',memberHost);
   try{
    const roster=await officerRoster(target,can(target,'training')?'training':'qualifications');
    if(!live()||ticket!==serial)return;
    memberHost.replaceChildren();
    const member=el('select','',el('label','Member',memberHost));
    el('option','My training',member).value=actor;
    for(const r of [...roster].sort((a,b)=>(a.profiles?.display_name||a.display_name||'').localeCompare(b.profiles?.display_name||b.display_name||''))){if(r.user_id===actor||(r.status&&r.status!=='active'))continue;el('option',r.profiles?.display_name||r.display_name||r.user_id,member).value=r.user_id;}
    const change=async()=>{if(!live()||ticket!==serial)return;result.replaceChildren();const host=el('div','',result);await rj528zPanel(target,member.value,host,departmentName);};
    member.onchange=wrap(change);await change();return;
   }catch(e){if(!live()||ticket!==serial)return;memberHost.replaceChildren();el('small','Member list unavailable; displaying your training only.',memberHost);}
  }
  if(!live()||ticket!==serial)return;const host=el('div','',result);await rj528zPanel(target,actor,host,departmentName);
 }
 dept.onchange=wrap(chooseDepartment);await chooseDepartment();
}

function rj529aMissingRPC(e){return e?.code==='PGRST202'||e?.code==='42883'||/could not find the function.*rj528[yz]_/i.test(e?.message||'');}

// RC530: allocate existing verified general training minutes into distinct activities.
// These allocations never create attendance or increase training totals.
const rj530Categories=['Fire','EMS','Rescue','Safety','Equipment','Administration','Other'];
const rj530Fields=['title','category','minutes','instructor','objectives','equipment'];
function rj530Normalize(x){return {title:String(x.title||'').trim(),category:x.category||'Other',minutes:Number(x.minutes),instructor:String(x.instructor||'').trim(),objectives:String(x.objectives||'').trim(),equipment:String(x.equipment||'').trim()};}
function rj530Key(r){return r.source_id+':'+r.user_id;}
function rj530Duration(rows){return rows.reduce((sum,x)=>sum+Number(x.minutes),0);}
function rj530Group(rows){
 const groups=new Map();
 for(const r of rows.filter(x=>x.editable)){
  const counts=new Map();
  for(const value of r.evolutions||[]){
   const ev=rj530Normalize(value),signature=JSON.stringify(ev),n=(counts.get(signature)||0)+1;counts.set(signature,n);
   const key=signature+':'+n;
   if(!groups.has(key))groups.set(key,{...ev,people:new Set()});
   groups.get(key).people.add(rj530Key(r));
  }
 }
 return [...groups.values()];
}
function rj530Changes(rows,activities){
 const editable=rows.filter(r=>r.editable),allowed=new Set(editable.map(rj530Key));
 const allocations=new Map(editable.map(r=>[rj530Key(r),[]]));
 for(const a of activities){
  const ev=rj530Normalize(a);
  if(!ev.title||ev.title.length>160||!rj530Categories.includes(ev.category)||!Number.isInteger(ev.minutes)||ev.minutes<1||ev.minutes>1440||ev.instructor.length>160||ev.objectives.length>2000||ev.equipment.length>250)throw Error('Complete the title, category and valid duration for every evolution.');
  if(!a.people.size)throw Error('Select at least one participant for each evolution.');
  for(const key of a.people){if(!allowed.has(key))throw Error('Participant is no longer editable. Reopen the session.');allocations.get(key).push(ev);}
 }
 const changes=[];
 for(const r of editable){
  const ev=allocations.get(rj530Key(r));
  if(ev.length>50)throw Error('Maximum 50 evolutions per attendance record.');
  if(rj530Duration(ev)>r.minutes)throw Error(r.name+': allocated time exceeds verified attendance ('+durationText(r.minutes)+').');
  const original=(r.evolutions||[]).map(rj530Normalize);
  if(JSON.stringify(original)!==JSON.stringify(ev))changes.push({source_id:r.source_id,user_id:r.user_id,expected:r.revision,evolutions:ev});
 }
 return changes;
}
function rj530Error(e){return e?.code==='PGRST202'||e?.code==='42883'?'Training evolution database setup required. Run RC530.sql in Supabase and retry.':(e?.message||String(e));}
async function rj530Editor(host,d,k,s,valid=()=>true,memberOnly=null){
 host.replaceChildren();el('p','Loading verified attendance…',host);
 try{
 const data=await query(db.rpc('rj530_load',{d,k,s}));
 if(!valid()||!host.isConnected)return;
 host.replaceChildren();
 el('h3',data.title+' — Training evolutions',host);
 el('p',data.completed_on+' · '+data.provider,host);
 el('small','Allocate time within existing verified attendance. This does not add training hours. Verify any missing attendance before editing.',host);
 if(k==='manual')el('small','Historical records are grouped by matching title, provider and date. Each named attendance record is independently selectable.',host);
 const rows=(data.rows||[]).filter(x=>!memberOnly||x.user_id===memberOnly),editable=rows.filter(x=>x.editable);
 const counts=new Map();for(const r of rows)counts.set(r.name,(counts.get(r.name)||0)+1);
 const positions=new Map();for(const r of rows){const i=(positions.get(r.name)||0)+1;positions.set(r.name,i);r.label=r.name+(counts.get(r.name)>1?' (record '+i+')':'');}
 const locked=rows.filter(r=>!r.editable);
 if(locked.length){const restricted=el('details','',host);el('summary','Independent review required ('+locked.length+')',restricted);for(const r of locked)el('p',r.label+' · '+durationText(r.minutes)+' verified · '+durationText(rj530Duration(r.evolutions||[]))+' allocated',restricted);}
 if(!editable.length){el('p','No editable verified attendees. An independent training officer must edit these records.',host);return;}
 const activities=rj530Group(rows),summary=el('section','',host),list=el('div','',host),message=el('p','',host);message.setAttribute('role','status');
 function update(){
  summary.replaceChildren();el('strong','Attendance allocation',summary);
  for(const r of editable){
   const total=activities.reduce((n,a)=>n+(a.people.has(rj530Key(r))?(Number(a.minutes)||0):0),0),remaining=r.minutes-total;
   const p=el('p',r.label+' · '+durationText(total)+' of '+durationText(r.minutes)+' allocated'+(remaining>0?' · '+durationText(remaining)+' unallocated':remaining<0?' · '+durationText(-remaining)+' OVER':' · Complete'),summary);
   if(remaining<0)p.style.color='#ff9696';
  }
 }
 function render(){
  list.replaceChildren();
  if(!activities.length)el('p','No evolutions recorded. Select Add evolution to begin.',list);
  for(const [i,a] of activities.entries()){
   const card=el('section','',list);card.className='line rj530-evolution';el('h3','Evolution '+(i+1),card);
   const field=(label,key,max,tag='input')=>{const n=el(tag,'',el('label',label,card));n.maxLength=max;n.value=a[key]||'';n.oninput=()=>{a[key]=n.value;};return n;};
   field('Activity / skill covered','title',160);
   const category=el('select','',el('label','Category',card));for(const c of rj530Categories)el('option',c,category).value=c;category.value=a.category;category.onchange=()=>a.category=category.value;
   const times=el('div','',card);times.className='rj530-time';
   const hours=el('input','',el('label','Hours',times)),mins=el('input','',el('label','Minutes',times));
   hours.type=mins.type='number';hours.min=mins.min='0';hours.max='24';mins.max='59';hours.step=mins.step='1';
   hours.value=String(Math.floor((Number(a.minutes)||0)/60));mins.value=String((Number(a.minutes)||0)%60);
   const duration=()=>{const h=Number(hours.value),m=Number(mins.value);a.minutes=hours.value!==''&&mins.value!==''&&Number.isInteger(h)&&Number.isInteger(m)&&h>=0&&h<=24&&m>=0&&m<=59?h*60+m:NaN;update();};hours.oninput=mins.oninput=duration;
   field('Instructor (optional)','instructor',160);field('Objectives / skills / results (optional)','objectives',2000,'textarea');field('Apparatus / equipment used (optional)','equipment',250);
   const participants=el('details','',card);participants.open=true;const heading=el('summary','Participants ('+a.people.size+')',participants);
   const checks=[];
   const setCount=()=>{heading.textContent='Participants ('+a.people.size+')';update();};
   button('Select all',participants,()=>{for(const [c,r] of checks){c.checked=true;a.people.add(rj530Key(r));}setCount();});
   button('Clear selection',participants,()=>{for(const [c,r] of checks){c.checked=false;a.people.delete(rj530Key(r));}setCount();});
   for(const r of editable){const l=el('label','',participants),c=el('input','',l);c.type='checkbox';c.checked=a.people.has(rj530Key(r));l.append(document.createTextNode(' '+r.label+' · '+durationText(r.minutes)));checks.push([c,r]);c.onchange=()=>{const key=rj530Key(r);if(c.checked)a.people.add(key);else a.people.delete(key);setCount();};}
   button('Remove evolution',card,()=>{activities.splice(i,1);render();});
  }
  update();
 }
 button('+ Add evolution',host,()=>{activities.push({title:'',category:'Other',minutes:60,instructor:'',objectives:'',equipment:'',people:new Set(editable.map(rj530Key))});render();list.lastElementChild?.scrollIntoView({block:'nearest'});});
 const save=button('Save evolution breakdown',host,async()=>{
  message.textContent='';
  if(!valid()||!host.isConnected)return;
  try{
   const changes=rj530Changes(rows,activities);
   if(!changes.length){message.textContent='No changes to save.';return;}
   if(!confirm('Save activity breakdown for '+changes.length+' verified attendance records? No training hours will be added.'))return;
   save.disabled=true;await query(db.rpc('rj530_save',{d,k,s,changes}));
   if(valid()&&host.isConnected){notice('Training evolution breakdown saved.');await rj530Editor(host,d,k,s,valid,memberOnly);}
  }catch(e){message.textContent=rj530Error(e);}finally{save.disabled=false;}
 });
 render();
 }catch(e){if(valid()&&host.isConnected){host.replaceChildren();el('p',rj530Error(e),host);button('Retry',host,()=>rj530Editor(host,d,k,s,valid,memberOnly));}}
}
async function rj530Workspace(parent,d){
 const actor=user?.id,activePage=page;
 const valid=()=>!rj520Leaving&&user?.id===actor&&current===d&&page===activePage&&parent.isConnected;
 if(!valid())return;
 if(can(d,'training')){
  const panel=el('section','',parent);panel.dataset.rjStart='Record training evolutions';el('h2','Record training evolutions',panel);
  el('p','Open a completed, verified training session to document each activity and who participated, without adding hours.',panel);
  const year=el('input','',el('label','Training year',panel));year.type='number';year.min='1900';year.max='2100';year.value=String(new Date().getFullYear());
  const result=el('div','',panel),editor=el('div','',panel);let seq=0;
  async function load(){
   const ticket=++seq;result.replaceChildren();editor.replaceChildren();
   try{
    const y=Number(year.value);if(!Number.isInteger(y)||y<1900||y>2100)throw Error('Enter a year from 1900 to 2100');
    const rows=await query(db.rpc('rj530_sessions',{d,y}));if(!valid()||ticket!==seq||!panel.isConnected)return;
    const search=el('input','',el('label','Search completed training',result));search.placeholder='Title, provider, or date';
    const sessions=el('div','',result);
    function show(){sessions.replaceChildren();const term=search.value.trim().toLowerCase(),filtered=rows.filter(r=>[r.title,r.provider,r.completed_on].some(v=>String(v||'').toLowerCase().includes(term)));if(!filtered.length)el('p','No matching verified training sessions.',sessions);
     for(const r of filtered){const item=el('div','',sessions);item.className='line';el('strong',r.title,item);el('p',r.completed_on+' · '+r.provider+' · '+r.attendance_count+' verified record(s) · up to '+durationText(r.max_minutes),item);button('Record / edit evolutions',item,async()=>{const local=++seq;await rj530Editor(editor,d,r.kind,r.source_id,()=>valid()&&local===seq&&panel.isConnected);if(valid()&&local===seq)editor.scrollIntoView({block:'start'});});if(r.kind==='event')button('Generate / manage certificates',item,()=>rj575EventOpen(d,r.source_id));}}
    search.oninput=show;show();
   }catch(e){if(valid()&&ticket===seq)el('p',rj530Error(e),result);}
  }
  button('Find completed training',panel,load);year.onchange=wrap(load);await load();
 }
 if(!valid())return;
 const report=el('section','',parent);report.dataset.rjStart='Training evolution history';el('h2','Training evolution history',report);
 const year=el('input','',el('label','Reporting year',report));year.type='number';year.min='1900';year.max='2100';year.value=String(new Date().getFullYear());
 const person=el('select','',el('label','Member / scope',report));el('option','My training — all departments',person).value='own';
 if(can(d,'training')){try{const roster=await officerRoster(d,'training');if(!valid())return;for(const r of roster)el('option',(r.profiles?.display_name||r.user_id)+' — '+(depts.find(x=>x.id===d)?.name||'department'),person).value=r.user_id;}catch(e){el('small','Department roster unavailable; showing your training only.',report);}}
 const result=el('div','',report);let seq=0;
 async function refresh(){
  const ticket=++seq;result.replaceChildren();
  try{
   const y=Number(year.value);if(!Number.isInteger(y)||y<1900||y>2100)throw Error('Enter a year from 1900 to 2100');
   const own=person.value==='own',records=await query(db.rpc('rj530_report',{d:own?null:d,u:own?actor:person.value,y}));
   if(!valid()||ticket!==seq||!report.isConnected)return;
   const totals=new Map(),csv=[];let total=0;
   for(const r of records){
    const section=el('section','',result);el('strong',r.title+' · '+r.completed_on,section);el('small',r.provider+' · '+durationText(r.minutes)+' verified attendance',section);
    if(!r.allocation_valid){el('p','Attendance duration changed. Officer correction required; excluded from categorized totals.',section);continue;}
    for(const e of r.evolutions){total+=e.minutes;totals.set(e.category,(totals.get(e.category)||0)+e.minutes);el('p',e.title+' · '+e.category+' · '+durationText(e.minutes),section);if(e.instructor)el('small','Instructor: '+e.instructor,section);if(e.objectives)el('p',e.objectives,section);if(e.equipment)el('small','Equipment: '+e.equipment,section);csv.push({session:r.title,date:r.completed_on,provider:r.provider,activity:e.title,category:e.category,minutes:e.minutes,instructor:e.instructor,objectives:e.objectives,equipment:e.equipment});}
   }
   const summary=el('section','',null);el('h3','Categorized training: '+durationText(total),summary);el('small','Allocation of existing verified hours; not additional training credit.',summary);for(const [k,v] of totals)el('p',k+' · '+durationText(v),summary);
   if(!records.length)el('p','No training evolution breakdowns for this year.',summary);
   if(csv.length)button('Download evolution breakdown CSV',summary,()=>downloadReport('Training-evolutions',y,['session','date','provider','activity','category','minutes','instructor','objectives','equipment'],csv));result.prepend(summary);
  }catch(e){if(valid()&&ticket===seq)el('p',rj530Error(e),result);}
 }
 year.onchange=person.onchange=wrap(refresh);button('Refresh evolution history',report,refresh);await refresh();
}

// RC531: selected member quick entry. Existing attendance/training ledgers remain authoritative.
function rj531Error(e){return e?.code==='PGRST202'||e?.code==='42883'?'Member activity setup required. Run RC537.sql in Supabase, then retry.':e?.message||String(e);}
function rj531Minutes(h,m){const a=Number(h),b=Number(m);if(h===''||m===''||!Number.isInteger(a)||!Number.isInteger(b)||a<0||a>24||b<0||b>59||a*60+b<1||a*60+b>1440)throw Error('Enter a duration of 1 minute to 24 hours.');return a*60+b;}
function rj531LocalDateTime(){const n=new Date();return dayKey(n)+'T'+String(n.getHours()).padStart(2,'0')+':'+String(n.getMinutes()).padStart(2,'0');}
async function rj531Panel(d,u,parent,memberName=''){
 const actor=user?.id,activePage=page,activeDepartment=current;
 const valid=()=>!rj520Leaving&&user?.id===actor&&page===activePage&&current===activeDepartment&&parent.isConnected;
 if(!valid()||parent.querySelector(':scope > .rj531-member-entry'))return;
 if(u!==actor&&!['training','attendance','events'].some(k=>can(d,k)))return;
 let mods;try{mods=await query(db.from('modules').select('module,enabled').eq('department_id',d));}catch(e){if(valid())el('p','Training & activities unavailable: '+rj531Error(e),parent);return;}
 if(!valid()||parent.querySelector(':scope > .rj531-member-entry'))return;
 const enabled=k=>mods.some(m=>m.module===k&&m.enabled);
 const training=can(d,'training')&&enabled('training_records'),attendance=can(d,'attendance')&&enabled('attendance'),events=can(d,'events')&&enabled('training_calendar');
 const selfTraining=training&&await rj532SelfTraining(d);if(!valid())return;
 if(!training&&!attendance&&!events&&!(u===actor&&['training_records','attendance','training_calendar'].some(enabled)))return;
 const box=el('section','',parent);box.className='rj531-member-entry';if(parent.id==='memberProfileBody')box.dataset.rjStart='Training & activities';
 el('h3','Training & activities',box);el('p',(memberName||'Selected member')+' · '+(depts.find(x=>x.id===d)?.name||'Department'),box);
 const controls=el('div','',box),form=el('div','',box),status=el('p','',box);status.setAttribute('role','status');
 const detail=el('details','',box);el('summary','Training & activity history',detail);
 const year=personnelField(detail,'Year',String(new Date().getFullYear()),'number');year.min='1900';year.max='2100';
 const history=el('div','',detail);let sequence=0,historySequence=0,busy=false;
 const live=()=>valid()&&box.isConnected;
 const reset=()=>{sequence++;form.replaceChildren();status.textContent='';};
 const makeField=(host,label,value='',type='text',max=160)=>{const f=personnelField(host,label,value,type);if(type==='text')f.maxLength=max;return f;};
 function duration(host,minutes=60){const row=el('div','',host);row.className='rj531-duration';const h=makeField(row,'Hours',String(Math.floor(minutes/60)),'number'),m=makeField(row,'Minutes',String(minutes%60),'number');h.min=m.min='0';h.max='24';m.max='59';h.step=m.step='1';return ()=>rj531Minutes(h.value,m.value);}
 async function loadHistory(){
  const ticket=++historySequence;history.replaceChildren();el('p','Loading records…',history);
  try{
   const y=Number(year.value);if(!Number.isInteger(y)||y<1900||y>2100)throw Error('Choose a valid year.');
   const rows=await query(db.rpc('rj534_history',{d,u,y}));if(!live()||ticket!==historySequence)return;
   history.replaceChildren();
   if(!rows.length)el('p','No training or activity records for this year.',history);
   for(const r of rows){
    const item=el('div','',history);item.className='line';el('strong',r.title,item);
    el('p',r.day+' · '+r.category+' · '+durationText(r.minutes)+' · '+r.status,item);if(r.description)el('p',r.description,item);
    if(training&&r.status==='verified'&&['training','manual'].includes(r.kind)){
     let host;button('Record / edit evolutions',item,()=>rj530Editor(host,d,r.kind==='training'?'event':'manual',r.source_id,()=>live()&&item.isConnected,u));host=el('div','',item);
    }
    if(r.kind==='manual'&&r.status==='pending'){
     el('small','Pending review; not yet included in verified hours.',item);
     if(training&&(u!==actor||selfTraining))button('Verify training',item,async()=>{await query(db.rpc('rj532_review',{x:r.source_id,decision:true,note:'Reviewed from member activity history'}));await loadHistory();notice('Training verified.');});
    }
    if(r.status==='recorded'&&((r.kind==='session'&&attendance)||(r.kind==='calendar'&&events&&['Work session','Department meeting'].includes(r.category))))rj537TimeButton(item,d,u,r.kind,r.source_id,r.minutes,loadHistory);
    if(r.can_delete===true)rj533RemoveButton(item,d,u,r.kind,r.source_id,r.title,r.status,r.minutes,loadHistory);
    else el('small',u===actor?'Another authorized officer is required to delete this entry.':'Officer permission is required to delete this entry.',item);
    if(training&&attendance&&['manual','training'].includes(r.kind)&&['pending','verified'].includes(r.status)&&(u!==actor||selfTraining))rj532ConvertButton(item,d,r.kind,r.source_id,u,r.title,r.day,loadHistory);
   }
  }catch(e){if(live()&&ticket===historySequence){history.replaceChildren();el('p',e?.code==='PGRST202'||e?.code==='42883'?'Member activity update required. Run RC534.sql in Supabase, then retry.':rj531Error(e),history);}}
 }
 button('Refresh history',detail,loadHistory);year.onchange=wrap(loadHistory);detail.addEventListener('toggle',()=>{if(detail.open)void loadHistory();});
 async function saved(msg,date,ticket){
  if(!live()||sequence!==ticket)return;form.replaceChildren();status.textContent=msg;notice(msg);if(date)year.value=String(date).slice(0,4);detail.open=true;await loadHistory();
 }
 function saveButton(host,label,fn){const ticket=sequence;const save=button(label,host,async()=>{
  if(!live()||ticket!==sequence||busy)return;busy=true;save.disabled=true;status.textContent='';
  try{await fn(ticket);}catch(e){if(live()&&ticket===sequence)status.textContent=rj531Error(e);}finally{busy=false;save.disabled=false;}
 });return save;}
 if(training||attendance)button('+ Record activity',controls,async()=>{
  if(busy)return;reset();const ticket=sequence;el('h3','Record completed activity',form);el('small','For meetings and work sessions already on the calendar, use Add to existing event. Enter actual participation time for the member, not a separate event.',form);
  const kind=el('select','',el('label','Activity type',form));if(training)el('option','Training',kind).value='training';if(attendance){el('option','Work session',kind).value='work';el('option','Meeting',kind).value='meeting';}
  const title=makeField(form,'Title'),provider=makeField(form,'Training provider',depts.find(x=>x.id===d)?.name||''),date=makeField(form,'Actual date & time',rj531LocalDateTime(),'datetime-local');date.step='60';
  const mins=duration(form,60),notes=el('textarea','',el('label','Description / notes (optional)',form));notes.maxLength=4000;
  const selection=el('details','',form);el('summary','Add other attendees (optional)',selection);const rosterHost=el('div','',selection);let roster=[],checklist=[],expanded=false;
  const refreshRoster=async()=>{const localKind=kind.value;provider.parentElement.hidden=localKind!=='training';rosterHost.replaceChildren();checklist=[];if(!expanded)return;el('p','Loading roster…',rosterHost);const list=await officerRoster(d,localKind==='training'?'training':'attendance');if(!live()||ticket!==sequence||kind.value!==localKind)return;rosterHost.replaceChildren();roster=list;
    for(const r of roster){if(r.user_id===u)continue;const row=el('label','',rosterHost),c=el('input','',row);c.type='checkbox';row.append(document.createTextNode(r.profiles?.display_name||r.user_id));checklist.push({c,id:r.user_id});}
    if(checklist.length){button('Select all',rosterHost,()=>checklist.forEach(x=>x.c.checked=true));button('Clear',rosterHost,()=>checklist.forEach(x=>x.c.checked=false));}
  };
  selection.addEventListener('toggle',()=>{if(selection.open&&!expanded){expanded=true;void refreshRoster().catch(e=>{rosterHost.textContent=rj531Error(e);});}});kind.onchange=wrap(refreshRoster);await refreshRoster();
  if(u===actor&&selfTraining)el('small','Your training will be verified under your authorized officer account.',form);
  saveButton(form,'Save activity',async local=>{
   const m=mins(),dt=new Date(date.value),k=kind.value,people=[u,...checklist.filter(x=>x.c.checked).map(x=>x.id)];
   if(!title.value.trim()||!Number.isFinite(dt.getTime())||dt.getTime()>Date.now()||(k==='training'&&!provider.value.trim()))throw Error('Enter a title, completed date/time and training provider when applicable.');
   const result=await query(db.rpc('rj532_entry',{d,people,k,t:title.value.trim(),p:provider.value.trim(),dt:dt.toISOString(),day:date.value.slice(0,10),m,notes:notes.value}));
   await saved('Saved '+result.count+' member record(s)'+(result.pending?' · '+result.pending+' awaiting review.':'.'),date.value,local);
  });button('Cancel',form,()=>{if(!busy)reset();});
 });
 if(training||attendance||events)button('+ Add to existing event',controls,()=>{
  if(busy)return;reset();el('h3','Add attendance to an existing event',form);
  const date=makeField(form,'Event date',dayKey(new Date()),'date');date.max=dayKey(new Date());
  const choices=el('div','',form);let fetchSequence=0;
  async function find(){
   const request=++fetchSequence,ticket=sequence;choices.replaceChildren();
   if(!date.value||date.value>date.max){el('p','Choose a completed event date.',choices);return;}
   const first=new Date(date.value+'T00:00:00'),last=new Date(first);last.setDate(last.getDate()+1);
   const sources=[];
   const rows=(table,columns)=>query(db.from(table).select(columns).eq('department_id',d).eq('cancelled',false).gte('starts_at',first.toISOString()).lt('starts_at',last.toISOString()).order('starts_at'));
   if(training)sources.push(['training',rows('rj_training_events','id,title,starts_at,planned_minutes')]);
   if(attendance)sources.push(['session',rows('rj_sessions','id,title,starts_at,minutes,kind')]);
   if(events)sources.push(['calendar',rows('rj_calendar_events','id,title,starts_at,minutes,category,attendance_enabled,audience')]);
   el('p','Finding events…',choices);
   const results=await Promise.allSettled(sources.map(([,p])=>p));
   if(!live()||ticket!==sequence||request!==fetchSequence)return;
   choices.replaceChildren();const all=[];
   results.forEach((r,i)=>{if(r.status==='fulfilled')for(const x of r.value||[]){const k=sources[i][0];if((k!=='calendar'||x.attendance_enabled)&&new Date(x.starts_at)<=new Date())all.push({...x,k});}else el('p','One event list was unavailable: '+rj531Error(r.reason),choices);});
   all.sort((a,b)=>new Date(a.starts_at)-new Date(b.starts_at));
   if(!all.length)el('p','No completed attendance-enabled events on this date.',choices);
   for(const e of all){
    const row=el('div','',choices);row.className='line';const m=e.planned_minutes||e.minutes;el('strong',e.title,row);
    el('p',timeText(new Date(e.starts_at))+' · '+durationText(m)+' · '+(e.k==='training'?'Training':e.k==='session'?e.kind==='meeting'?'Meeting':'Work session':e.category),row);
    if(e.k==='training'&&u===actor&&!selfTraining){el('small','Existing hosted training requires another officer to verify your attendance.',row);continue;}
    const timed=e.k==='session'||(e.k==='calendar'&&['Work session','Department meeting'].includes(e.category)&&(e.audience==='all'||u===actor));
    if(timed)el('small','Actual time for this member (can differ from scheduled duration).',row);
    const getMinutes=e.k==='training'||timed?duration(row,m):()=>null;
    saveButton(row,e.k==='training'?'Verify training attendance':'Record attendance',async local=>{
     const actual=getMinutes();if(!confirm('Record attendance for '+(memberName||'this member')+' at '+e.title+'?'))return;
     const answer=e.k==='training'&&u===actor?(await query(db.rpc('rj532_verify',{e:e.id,u,m:actual})),'verified'):await query(db.rpc(timed?'rj537_time':'rj531_existing',{d,u,k:e.k,s:e.id,m:actual}));await saved('Attendance '+answer+'.',date.value,local);
    });
   }
  }
  button('Find completed events',form,find);date.onchange=wrap(find);button('Cancel',form,()=>{if(!busy)reset();});void find();
 });
}


// RC532: authorization capability is returned by the backend, not trusted to the client.
async function rj532SelfTraining(d){
 const actor=user?.id;if(!actor||!d)return false;
 try{return (await query(db.rpc('rj532_self_training',{d})))===true&&user?.id===actor;}catch(e){console.warn('Training self-review capability unavailable',e);return false;}
}
function rj532ConvertButton(host,d,k,s,u,title,day,refresh=loadTraining){
 button('Change to work session / meeting',host,()=>{
  if(host.querySelector(':scope > .rj532-conversion'))return;
  const f=el('section','',host);f.className='rj532-conversion';const active=user?.id,dept=current;
  el('p',k==='training'?'All recorded attendance and QR arrivals will move to the new activity. The old training will no longer count for credit. RSVP responses remain on the original event.':'This member’s training will become an activity instead of training credit. The original record and evidence are retained.',f);
  const type=el('select','',el('label','New activity type',f));el('option','Work session',type).value='work';el('option','Meeting',type).value='meeting';
  let date=null;if(k==='manual'){date=personnelField(f,'Actual start date & time',day+'T18:00','datetime-local');}
  const feedback=el('p','',f);feedback.setAttribute('role','status');
  const save=button('Save change',f,async()=>{
   if(user?.id!==active||current!==dept||!f.isConnected)return;
   if(!confirm('Reclassify '+title+'? Training credit will be removed for '+(k==='training'?'the entire event':'this member')+'.'))return;
   save.disabled=true;
   try{const dt=date?new Date(date.value):null;if(date&&(!Number.isFinite(dt.getTime())||date.value.slice(0,10)!==day))throw Error('Select the actual start time on '+day+'.');
    await query(db.rpc('rj532_reclassify',{d,k,s,u,target:type.value,dt:dt?dt.toISOString():null}));if(user?.id===active&&current===dept){f.remove();await refresh();notice('Activity reclassified.');}
   }catch(e){feedback.textContent=rj531Error(e);}finally{save.disabled=false;}
  });button('Cancel',f,()=>{if(!save.disabled)f.remove();});
 });
}


// RC533: removal of incorrect training credit. The RPC independently checks
// officer permission, single-account self-review authorization and stale data.
function rj533RemoveButton(host,d,u,k,s,title,status,minutes,refresh){
 const actor=user?.id,dept=current,activePage=page;
 const live=()=>user?.id===actor&&current===dept&&page===activePage&&host.isConnected;
 const b=button('Delete entry',host,async()=>{
  if(!live()||b.disabled)return;
  const scope=status==='reclassified'?'This removes only the original reclassified training record from history. To remove the resulting work session, delete that separate entry.':k==='session'||k==='calendar'?'Only this member’s attendance is removed. The shared event and other attendees will remain.':k==='training'?'Only this member’s training credit is removed. The shared event and QR arrival will remain.':'The training will no longer appear in the member history or count toward verified hours.';
  const reason=prompt('Delete “'+title+'”? '+scope+' The correction is audited.\n\nReason:','Entered in error');
  if(reason===null)return;
  if(!reason.trim()||reason.trim().length>500){notice('Enter a correction reason of up to 500 characters.');return;}
  if(!live())return;
  b.disabled=true;
  let feedback=host.querySelector(':scope > .rj533-feedback');
  if(!feedback){feedback=el('p','',host);feedback.className='rj533-feedback';feedback.setAttribute('role','status');}
  feedback.textContent='Removing entry…';
  try{
   await query(db.rpc('rj534_remove_entry',{d,u,k,s,expected_status:status,expected_minutes:minutes==null?null:Number(minutes),reason:reason.trim()}));
   if(live()){notice('Incorrect entry removed.');await refresh();}
  }catch(e){if(live())feedback.textContent=e?.code==='PGRST202'?'Database update required. Run RC534.sql, then retry.':(e.message||String(e));}
  finally{b.disabled=false;}
 });b.className='secondary event-cancel';
 return b;
}

// RC537: participation time is independent from the scheduled event duration.
function rj537TimeButton(host,d,u,k,s,credited,refresh){
 const actor=user?.id,activePage=page,dept=current;
 const valid=()=>user?.id===actor&&page===activePage&&current===dept&&host.isConnected;
 button('Edit participation time',host,()=>{
  if(!valid()||host.querySelector(':scope > .rj537-time'))return;
  const form=el('div','',host);form.className='rj537-time';
  const mins=Number(credited)||60;
  const h=personnelField(form,'Actual hours',String(Math.floor(mins/60)),'number');
  const m=personnelField(form,'Actual minutes',String(mins%60),'number');
  h.min='0';h.max='24';m.min='0';m.max='59';h.step=m.step='1';
  const feedback=el('p','',form);feedback.setAttribute('role','status');
  const save=button('Save time',form,async()=>{
   if(!valid()||save.disabled)return;save.disabled=true;
   try{await query(db.rpc('rj537_time',{d,u,k,s,m:rj531Minutes(h.value,m.value)}));if(valid()){notice('Participation time saved.');await refresh();}}
   catch(e){if(valid())feedback.textContent=rj531Error(e);}finally{save.disabled=false;}
  });button('Cancel',form,()=>{if(!save.disabled)form.remove();});
 });
}
function rj537MergePanel(host,d){
 const actor=user?.id,dept=current,activePage=page;
 const details=el('details','',host);el('summary','Merge duplicate work sessions / meetings',details);
 const body=el('div','',details);
 const live=()=>user?.id===actor&&current===dept&&page===activePage&&details.isConnected;
 let busy=false,seq=0;
 async function load(){
  const ticket=++seq;body.replaceChildren();el('p','Loading completed department events…',body);
  try{
   const rows=await query(db.rpc('rj537_merge_list',{d}));if(!live()||ticket!==seq)return;
   body.replaceChildren();
   el('small','Choose the event to keep and one duplicate to merge. Original duplicate attendance is retained in its cancelled record. If a member appears in both, the longer time is retained, not added.',body);
   const keep=el('select','',el('label','Keep this event',body));
   const drop=el('select','',el('label','Merge this duplicate into it',body));
   const label=x=>x.title+' · '+new Date(x.starts_at).toLocaleString()+' · '+durationText(x.minutes)+' · '+x.attendees+' attendee(s) · '+(x.ledger==='session'?'Attendance':'Calendar');
   const key=x=>x.ledger+':'+x.id;
   el('option','Choose event to keep',keep).value='';
   for(const x of rows||[])el('option',label(x),keep).value=key(x);
   const status=el('p','',body);status.setAttribute('role','status');
   const save=button('Merge selected duplicate',body,async()=>{
    const k=rows.find(x=>key(x)===keep.value),r=rows.find(x=>key(x)===drop.value);
    if(!k||!r||!live()||busy)return;
    if(!confirm('Keep “'+label(k)+'” and merge “'+label(r)+'”? The duplicate will stop counting; original records are retained and overlapping attendance uses the longer duration.'))return;
    busy=true;save.disabled=true;keep.disabled=drop.disabled=true;
    try{const n=await query(db.rpc('rj537_merge',{d,keep_kind:k.ledger,keep_id:k.id,drop_kind:r.ledger,drop_id:r.id}));if(live()){notice('Duplicate merged · '+n+' attendance record(s) processed.');await loadAttendance();}}
    catch(e){if(live())status.textContent=rj531Error(e);}finally{busy=false;keep.disabled=drop.disabled=false;save.disabled=!drop.value;}
   });
   function options(){drop.replaceChildren();el('option','Choose duplicate',drop).value='';const k=rows.find(x=>key(x)===keep.value);if(k)for(const x of rows){if(key(x)!==key(k)&&x.kind===k.kind&&Math.abs(new Date(x.starts_at)-new Date(k.starts_at))<86400000)el('option',label(x),drop).value=key(x);}save.disabled=true;}
   keep.onchange=options;drop.onchange=()=>save.disabled=!drop.value;options();
  }catch(e){if(live()&&ticket===seq){body.replaceChildren();el('p',rj531Error(e),body);}}
 }
 details.addEventListener('toggle',()=>{if(details.open&&!busy)void load();});
}

function rj537Backfill(host,d,k,event,roster,existing,refresh){
 if(host.querySelector(':scope > .rj537-backfill'))return;
 const actor=user?.id,dept=current,activePage=page,form=el('div','',host);form.className='rj537-backfill';
 const valid=()=>user?.id===actor&&current===dept&&page===activePage&&form.isConnected;
 el('h3','Record participants and actual time',form);
 const choices=[];
 for(const r of roster.filter(x=>!existing.some(y=>y.user_id===x.user_id))){
  const line=el('div','',form);line.className='line';
  const label=el('label','',line),check=el('input','',label);check.type='checkbox';label.append(document.createTextNode(r.profiles?.display_name||r.display_name||r.user_id));
  const duration=el('div','',line);duration.className='rj531-duration';duration.hidden=true;
  const h=personnelField(duration,'Actual hours',String(Math.floor(event.minutes/60)),'number'),m=personnelField(duration,'Actual minutes',String(event.minutes%60),'number');
  h.min=m.min='0';h.max='24';m.max='59';h.step=m.step='1';check.onchange=()=>duration.hidden=!check.checked;
  choices.push({check,h,m,id:r.user_id});
 }
 if(!choices.length)el('p','All available members already have attendance. Edit their participation times above.',form);
 const feedback=el('p','',form);feedback.setAttribute('role','status');
 const save=button('Save attendance and times',form,async()=>{
  if(!valid()||save.disabled)return;save.disabled=true;
  try{const people=choices.filter(x=>x.check.checked).map(x=>({user_id:x.id,minutes:rj531Minutes(x.h.value,x.m.value)}));if(!people.length)throw Error('Select at least one attendee.');await query(db.rpc('rj537_batch_time',{d,k,s:event.id,people}));if(valid()){notice('Attendance and individual times recorded.');await refresh();}}
  catch(e){if(valid())feedback.textContent=rj531Error(e);}finally{save.disabled=false;}
 });save.disabled=!choices.length;button('Close',form,()=>{if(!save.disabled||!choices.length)form.remove();});
}


// RC539: account conversion is a department administrator action only.
function rj539ConvertControl(parent,d,r,refresh){
 if(r.status!=='active')return;
 const panel=el('details','',parent);el('summary','Convert to registered member',panel);
 el('p','Keep this member’s existing records and replace the roster-only entry with their confirmed ReadyJake account.',panel);
 el('p','1. Verify and save the member’s email under Department-managed profile. 2. Have them create their own account, confirm their email and request membership in this department. 3. Find and link their account below.',panel);
 const invitation=personnelField(panel,'Registration link',rj523InviteLink(d));invitation.readOnly=true;invitation.addEventListener('focus',()=>invitation.select());
 button('Copy registration link',panel,async()=>{try{await navigator.clipboard.writeText(invitation.value);notice('Registration link copied.');}catch{invitation.focus();invitation.select();notice('Copy the selected registration link.');}}).className='secondary';
 const output=el('div','',panel);const status=el('p','',panel);status.setAttribute('role','status');
 const live=()=>current===d&&panel.isConnected&&members.some(m=>m.department_id===d&&m.status==='active'&&m.role==='admin');
 const find=button('Find confirmed account',panel,async()=>{
  if(!live())return;output.replaceChildren();status.textContent='Checking…';find.disabled=true;
  try{
   const rows=await query(db.rpc('rj539_candidate',{d,u:r.user_id}));if(!live())return;
   if(rows.length!==1){status.textContent='No unique eligible account found. Confirm the saved email matches their verified login, that they requested this department, and that no other managed profile uses that email.';return;}
   const candidate=rows[0];status.textContent='Matching account found.';
   el('strong',candidate.display_name,output);el('p',candidate.email+' · '+(candidate.status==='pending'?'Pending membership request':'Active registered membership'),output);
   const label=el('label','',output);const check=el('input','',label);check.type='checkbox';label.append(document.createTextNode(' I verified this registered account belongs to '+r.display_name+'.'));
   const apply=button('Link account & preserve records',output,async()=>{
    if(!live()||!check.checked)return;
    if(!confirm('Convert '+r.display_name+' to '+candidate.email+'? Existing records will move to this verified account and the old roster-only entry will be retired. If records conflict, nothing will change.'))return;
    apply.disabled=true;find.disabled=true;status.textContent='Converting member…';
    try{const result=await query(db.rpc('rj539_convert',{d,u:r.user_id,v:candidate.user_id}));if(!live())return;notice('Registered account linked. '+result.moved+' record references transferred.');await refresh();}
    catch(e){if(live()){status.textContent=e.message||String(e);apply.disabled=!check.checked;find.disabled=false;}}
   });apply.disabled=true;check.onchange=()=>{apply.disabled=!check.checked;};
  }catch(e){if(live())status.textContent=e.message||String(e);}
  finally{if(live())find.disabled=false;}
 });
}
function rj539RegisteredContact(parent,d,r){
 if(r.status!=='active')return;
 const details=el('details','',parent);el('summary','Prior department-managed record',details);
 const body=el('div','',details);details.addEventListener('toggle',async()=>{
  if(!details.open||details.dataset.loaded)return;
  try{const rows=await query(db.rpc('rj539_contact',{d,u:r.user_id}));if(current!==d||!details.isConnected)return;body.replaceChildren();const data=rows[0];
   if(!data)el('p','No converted department-managed record.',body);
   else{el('p','Original joining date: '+(data.joined_on||'Not recorded'),body);el('p','Original contact phone: '+(data.phone||'Not recorded'),body);el('p','Original contact email: '+(data.email||'Not recorded'),body);}
   details.dataset.loaded='1';
  }catch(e){body.textContent=e.message||String(e);}
 });
}

// RC572 — category dashboards, read-only and scoped to the current member/department.
function rj572Dashboard(group,d,on,valid){
 const actor=user?.id,grid=group.querySelector('.tile-grid'),key=group.dataset.rj572Group;
 group.querySelector('.rj572-summary')?.remove();group.querySelector('.rj572-trends')?.remove();
 const summary=el('div','',group);summary.className='rj572-summary';group.insertBefore(summary,grid);
 const metrics=el('div','',summary);metrics.className='rj572-metrics';
 const status=el('small','Loading recorded data…',summary);status.setAttribute('role','status');
 const trend=el('div','',group);trend.className='rj572-trends';
 const live=()=>valid()&&page==='home'&&current===d&&user?.id===actor&&!group.hidden&&summary.isConnected;
 const action=label=>[...grid.querySelectorAll('button')].find(b=>b.textContent.trim()===label||b.dataset.icon===label);
 const refresh=button('Refresh overview',summary,()=>rj572Dashboard(group,d,on,valid));refresh.className='secondary rj572-refresh';
 const metric=(label,value,target,tone='normal',detail='')=>{
  if(!live()||value===null||value===undefined)return;
  const destination=action(target);const node=destination?button('',metrics,()=>{if(live())destination.click();}):el('div','',metrics);
  node.className='rj572-metric';node.dataset.tone=tone;el('small',label,node);el('strong',String(value),node);if(detail)el('small',detail,node);
 };
 const warn=n=>Number(n)>0?'warning':'normal',critical=n=>Number(n)>0?'danger':'normal';
 const count=(table,filter=q=>q)=>rj572Count(table,d,filter);
 const rows=(table,columns,filter=q=>q)=>rj571ReadAll(()=>filter(db.from(table).select(columns).eq('department_id',d)).order('id'));
 const jobs=[];let failed=0;
 const job=fn=>jobs.push(Promise.resolve().then(fn).catch(e=>{failed++;console.warn('Section overview source unavailable',e);}));
 const curYear=new Date().getFullYear(),today=dayKey(new Date()),start=curYear+'-01-01',end=(curYear+1)+'-01-01';
 const officer=rj513Officer(d),admin=members.some(m=>m.department_id===d&&rj520Active(m,depts)&&m.role==='admin');
 if(key==='comms'&&on('communications'))job(async()=>{
  const unread=await query(db.rpc('rj_unread_items',{d}));metric('New department messages',unread.filter(x=>x.kind==='message').length,'communications',warn(unread.length));
  metric('Unread department items',unread.length,'communications',warn(unread.length));
 });
 if(key==='calendar'&&on('attendance'))job(async()=>{
  const [a,b]=await Promise.all([rows('rj_sessions','id,kind,starts_at,cancelled',q=>q.gte('starts_at',start)),rows('rj_calendar_events','id,category,starts_at,cancelled,attendance_enabled',q=>q.gte('starts_at',start).eq('attendance_enabled',true))]);
  const events=rj570AttendanceEvents(a,b).filter(x=>x.starts_at&&dayKey(new Date(x.starts_at))<end);
  const past=events.filter(x=>Date.parse(x.starts_at)<=Date.now()),future=events.filter(x=>Date.parse(x.starts_at)>Date.now());
  metric('Recorded meetings YTD',past.filter(x=>x.category==='Meeting').length,'attendance');metric('Recorded work sessions YTD',past.filter(x=>x.category==='Work session').length,'attendance');metric('Upcoming this year',future.length,'attendance');
 });
 if(key==='personnel'){
  if(on('training_records'))job(async()=>{const x=await query(db.rpc('rj576_list',{d}));const a=x.assignments||[];const active=a.filter(v=>v.status==='active');metric(x.officer?'Active development records':'Visible active development records',active.length,'development');metric('Awaiting development approval',active.filter(v=>rj576Signed(v)===v.tasks.length).length,'development',warn(active.filter(v=>rj576Signed(v)===v.tasks.length).length));});
  job(async()=>{
   const data=await query(db.rpc('rj552_snapshot',{d}));if(!Array.isArray(data?.roster)||!Number.isFinite(Date.parse(data.as_of)))throw Error('Availability snapshot unavailable');const c=rj552Counts(rj552Index(data),data.roster||[],Date.parse(data.as_of));
   metric('Active roster',data.roster?.length??0,'personnel');metric('Reported initial availability',c.initial,'', 'normal');metric('Delayed / standby',c.delayed+c.standby,'');metric('No current report',c.unknown,'',warn(c.unknown));
   if(live())button('Response availability ›',trend,()=>{if(live())rj552Open();});
  });
  if(on('training_records')&&!can(d,'training'))job(async()=>{
   const personal=await query(db.from('rj_manual_training').select('status,minutes,completed_on').eq('department_id',d).eq('user_id',actor).gte('completed_on',start).lt('completed_on',end));
   metric('My independent training verified',durationText(personal.filter(x=>x.status==='verified').reduce((n,x)=>n+Number(x.minutes||0),0)),'training_records');
   metric('My training awaiting review',personal.filter(x=>x.status==='pending').length,'training_records',warn(personal.filter(x=>x.status==='pending').length));
  });
 }
 if(['equipment','operations','checks'].includes(key)){
  if(on('inventory'))job(async()=>{
   const data=await query(db.rpc('rj569_checks_list',{d})),assets=data.assets||[];
   const checked=assets.filter(x=>rj571CheckedToday(x)).length,issues=assets.filter(rj571Issue).length;
   metric('Inventory assets visible',assets.length,key==='checks'?'Inventory check':'inventory');
   metric('Checked today',checked+' / '+assets.length,key==='checks'?'Inventory check':'inventory');
   metric('Inventory discrepancies',issues,key==='checks'?'Inventory check':'inventory',critical(issues));
   if(live()&&assets.length){const chart=el('div','',trend);chart.className='rj572-progress';el('span','Inventory checks today · '+checked+' of '+assets.length,chart);const p=el('progress','',chart);p.max=assets.length;p.value=checked;}
  });
  if((on('apparatus')||on('inspections'))&&key!=='equipment')job(async()=>{
   const a=await rows('rj_apparatus','id,status',q=>q.neq('status','Retired'));const inService=a.filter(x=>x.status==='In service').length,out=a.filter(x=>x.status==='Out of service').length;
   const target=key==='checks'?(on('inspections')?'Apparatus inspection':'Apparatus workspace'):(on('apparatus')?'apparatus':'inspections');
   metric('Recorded in service',inService+' / '+a.length,target);metric('Out of service',out,target,critical(out));metric('Limited / unknown',a.length-inService-out,target,warn(a.length-inService-out));
  });
  if(on('maintenance')&&key!=='equipment')job(async()=>{
   const orders=await rows('rj_maintenance_orders','id,status,priority',q=>q.not('status','in','("Resolved","Cancelled")'));
   const urgent=orders.filter(x=>x.priority==='Urgent').length,target=key==='checks'?'Report deficiency':'maintenance';
   metric('Visible open work orders',orders.length,target,warn(orders.length));metric('Urgent work orders',urgent,target,critical(urgent));
  });
 }
 if(key==='field')job(async()=>{
  const n=await count('rj_burn_permits',q=>q.eq('status','issued').lte('starts_on',today).gte('ends_on',today));metric('Recorded permits valid today',n,'Burn Permits','normal','Verify local restrictions separately');
 });
 if(key==='operations'&&on('maintenance')&&can(d,'equipment'))job(async()=>{
  const [plans,service]=await Promise.all([count('rj_maintenance_plans',q=>q.eq('active',true).lte('next_due',today)),rows('rj_maintenance_service','id,completed_on,cost',q=>q.gte('completed_on',start).lt('completed_on',end))]);
  metric('Preventive services due',plans,'maintenance',warn(plans));
  const recorded=service.filter(x=>x.cost!==null&&x.cost!==undefined&&Number.isFinite(Number(x.cost)));
  if(recorded.length)metric('Recorded preventive service cost YTD',recorded.reduce((a,x)=>a+Number(x.cost),0).toLocaleString(undefined,{style:'currency',currency:'USD'}),'maintenance','normal',recorded.length+' of '+service.length+' services with recorded costs');
 });
 if(key==='field'&&on('calls')&&can(d,'attendance'))job(async()=>{
  const data=await query(db.rpc('rj_response_report',{d,y:curYear}));const groups=new Map();
  for(const r of data){if(!groups.has(r.call_id))groups.set(r.call_id,[]);groups.get(r.call_id).push(r);}
  const active=[...groups.values()].filter(g=>!g[0].cancelled);
  const no=active.filter(g=>g.every(x=>['no_response','cancelled'].includes(x.response_status))&&g.some(x=>x.response_status==='no_response')).length;
  const unknown=active.filter(g=>g.some(x=>x.response_status==='undetermined')).length;
  metric('Incidents YTD',active.length,'calls');metric('Confirmed no response',no,'calls',critical(no));metric('Undetermined response',unknown,'calls',warn(unknown));
  const fire=active.filter(g=>g.some(x=>x.service==='fire')).length,ems=active.filter(g=>g.some(x=>x.service==='ems')).length;
  metric('Fire / EMS incidents',fire+' / '+ems,'calls','normal','Joint calls can count in both');
  if(!live())return;
  const chart=el('div','',trend);chart.className='rj572-progress';el('strong','Recorded service activity YTD',chart);
  for(const [label,n] of [['Fire',fire],['EMS',ems]]){el('span',label+' · '+n,chart);const p=el('progress','',chart);p.max=Math.max(1,active.length);p.value=n;}
  for(const [svc,name] of [['fire','Fire'],['ems','EMS']]){
   const times=data.filter(x=>!x.cancelled&&x.service===svc&&x.response_status==='responded').map(x=>x.dispatched_at&&x.scene_at?(Date.parse(x.scene_at)-Date.parse(x.dispatched_at))/60000:NaN).filter(x=>Number.isFinite(x)&&x>=0).sort((a,b)=>a-b);
   if(times.length)metric(name+' dispatch → scene P90',times[Math.ceil(times.length*.9)-1].toFixed(1)+' min','calls','normal',times.length+' timed service responses');
  }
  button('Full incident analytics ›',trend,async()=>{if(!live()||!can(d,'attendance'))return;page='analytics';view();window.scrollTo(0,0);await loadIncidentAnalytics();});
 });
 if(key==='field'&&on('calls')&&!can(d,'attendance'))job(async()=>{
  metric('Visible incident records YTD',await count('rj_calls',q=>q.eq('cancelled',false).gte('started_at',start).lt('started_at',end)),'calls');
 });
 if(key==='admin'&&on('treasurer'))job(async()=>{
  const ledger=await rows('rj_treasurer_reports','id,period_end,published,closing',q=>can(d,'treasurer')?q:q.eq('published',true));
  const pub=ledger.filter(x=>x.published).sort((a,b)=>b.period_end.localeCompare(a.period_end));
  metric('Published treasurer reports',pub.length,'treasurer');
  if(pub.length)metric('Last reported closing balance',Number(pub[0].closing).toLocaleString(undefined,{style:'currency',currency:'USD'}),'treasurer','normal','Period ending '+pub[0].period_end);
  if(can(d,'treasurer'))metric('Treasurer drafts',ledger.filter(x=>!x.published).length,'treasurer',warn(ledger.filter(x=>!x.published).length));
 });
 if(key==='admin')for(const [mod,bucket,label] of [['documents','rj-documents','Department documents'],['minutes','rj-minutes','Meeting minutes']])if(on(mod))job(async()=>{
  let n=0;for(let i=0;;i+=100){const batch=await query(db.storage.from(bucket).list(d,{limit:100,offset:i,sortBy:{column:'name',order:'asc'}}));n+=batch.filter(x=>x.id).length;if(batch.length<100)break;if(!live())return;}metric(label,n,mod);
 });
 if(officer&&['personnel','equipment','operations','checks','admin','field'].includes(key))job(async()=>{
  const x=await query(db.rpc('rj513_command',{d}));
  if(key==='personnel'){
   if(on('training_records')&&can(d,'training')&&(x.manual_training||x.hosted_training)){const n=Number(x.manual_training?.minutes||0)+Number(x.hosted_training?.minutes||0);metric('Verified department training YTD',Math.round(n/6)/10+' h','training_records');const pending=Number(x.manual_training?.pending_manual||0)+Number(x.hosted_training?.pending_arrivals||0);metric('Training awaiting review',pending,'training_records',warn(pending));}
   if(can(d,'qualifications')&&x.qualifications){metric('Expired qualifications',x.qualifications.expired,'personnel',critical(x.qualifications.expired));metric('Expiring within 90 days',x.qualifications.expiring,'personnel',warn(x.qualifications.expiring));}
  }
  if(key==='equipment'&&on('inventory')&&can(d,'equipment')&&x.equipment){metric('Replacement overdue',x.equipment.overdue,'inventory',critical(x.equipment.overdue));metric('Replacement due within 90 days',x.equipment.replacement_due,'inventory',warn(x.equipment.replacement_due));metric('Equipment inspections due',x.equipment.inspection_due,'inventory',warn(x.equipment.inspection_due));}
  if(['operations','checks'].includes(key)&&on('inspections')&&can(d,'equipment')&&x.inspections)metric('Inspections / follow-up due',x.inspections.due,key==='checks'?'Apparatus inspection':'inspections',warn(x.inspections.due));
  if(key==='field'&&on('calls')&&can(d,'attendance')&&x.calls)metric('Incident attendance awaiting review',x.calls.pending,'calls',warn(x.calls.pending));
  if(key==='admin'&&admin&&on('reports')&&live()){
   button('Download grant & budget summary (CSV)',trend,()=>{if(live()&&members.some(m=>m.department_id===d&&m.role==='admin'&&rj520Active(m,depts)))rj572GrantCSV(x,on);});
   el('small','Aggregate recorded metrics only. Review and supplement before grant submission.',trend);
  }
 });
 void Promise.all(jobs).then(()=>{if(!live())return;status.textContent=(failed?'Some data sources unavailable. Missing metrics are not zero. · ':'')+'Recorded data as of '+new Date().toLocaleTimeString([], {hour:'numeric',minute:'2-digit'});if(!metrics.children.length)status.textContent=failed?'Overview unavailable for your account or current database. Use the section actions below.':'No overview metrics available for the enabled modules and your role.';if(!trend.children.length)trend.hidden=true;});
}
async function rj572Count(table,d,filter){const {count,error}=await filter(db.from(table).select('id',{count:'exact',head:true}).eq('department_id',d));if(error)throw error;return count;}
function rj572GrantCSV(x,on){
 const entries=[];const add=(metric,value)=>{if(value!==null&&value!==undefined)entries.push({metric,value,as_of:x.as_of,year:x.year});};
 if(on('personnel')&&x.personnel)add('Active personnel',x.personnel.active);
 if(on('calls')&&x.calls){add('Incidents YTD (non-cancelled)',x.calls.ytd);add('Incident attendance pending',x.calls.pending);}
 if(on('training_records')){if(x.manual_training)add('Verified independent training minutes YTD',x.manual_training.minutes);if(x.hosted_training)add('Verified hosted training minutes YTD',x.hosted_training.minutes);}
 if(on('apparatus')&&Array.isArray(x.apparatus)){add('Non-retired apparatus',x.apparatus.length);add('Out of service apparatus',x.apparatus.filter(a=>a.status==='Out of service').length);}
 if(on('inventory')&&x.equipment){add('Replacement overdue',x.equipment.overdue);add('Replacement due within 90 days',x.equipment.replacement_due);add('Equipment inspections due',x.equipment.inspection_due);}
 if(on('maintenance')&&x.maintenance){add('Open maintenance orders',x.maintenance.open);add('Urgent maintenance orders',x.maintenance.urgent);}
 if(on('inspections')&&x.inspections)add('Apparatus inspections / follow-up due',x.inspections.due);
 if(!entries.length){notice('No authorized aggregate metrics available for export.');return;}
 downloadReport('Grant-budget-summary',x.year||'current',['metric','value','as_of','year'],entries);
}

// RC572 — permanent apparatus workspace QR, distinct from attendance tokens.
function rj572ApparatusURL(d,a){const u=new URL(location.origin+location.pathname);u.searchParams.set('rj_apparatus_department',d);u.searchParams.set('rj_apparatus',a);return u.href;}
function rj572QRControl(d,a,host,valid){
 const box=el('details','',host);box.className='rj572-qr';el('summary','Permanent apparatus QR label',box);
 el('p','Scan with your phone camera to open this apparatus workspace in ReadyJake. Sign-in and active department membership are required. This code does not record attendance or authorize an inspection.',box);
 const link=rj572ApparatusURL(d,a.id),field=personnelField(box,'Workspace link',link);field.readOnly=true;
 button('Copy workspace link',box,async()=>{if(!valid())return;try{await navigator.clipboard.writeText(link);notice('Apparatus link copied.');}catch{field.focus();field.select();notice('Copy the selected link.');}});
 const output=el('div','',box);
 button('Generate printable QR label',box,async()=>{
  if(!valid())return;output.replaceChildren();const s=el('p','Generating label…',output);
  try{const lib=await import('https://esm.sh/qrcode@1.5.4');const src=await (lib.default||lib).toDataURL(link,{width:500,margin:4,errorCorrectionLevel:'M'});if(!valid()||!output.isConnected)return;
   s.remove();const label=el('div','',output);label.className='rj572-qr-label';el('strong','ReadyJake · '+a.unit_number,label);
   const img=el('img','',label);img.src=src;img.alt='QR code for '+a.unit_number+' apparatus workspace';
   const download=el('a','Download QR image (PNG)',output);download.href=src;download.download='ReadyJake-'+String(a.unit_number).replace(/[^a-z0-9_-]/gi,'-')+'-workspace-QR.png';
   el('small','Print the image with the unit number on the label; test the installed QR before use.',output);
  }catch(e){if(valid()&&output.isConnected)s.textContent='Could not generate QR image. The workspace link remains usable.';}
 });
}
async function rj572OfferApparatus(){
 const u=new URL(location.href),d=u.searchParams.get('rj_apparatus_department'),a=u.searchParams.get('rj_apparatus'),section=u.searchParams.get('rj585_section'),cabinet=u.searchParams.get('rj585_cabinet');
 if(!d&&!a)return false;
 const actor=user?.id,uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
 const consume=()=>{u.searchParams.delete('rj_apparatus_department');u.searchParams.delete('rj_apparatus');u.searchParams.delete('rj585_section');u.searchParams.delete('rj585_cabinet');history.replaceState(null,'',u.href);};
 if(!actor)return false;
 if(!uuid.test(d||'')||!uuid.test(a||'')||(section!==null&&!uuid.test(section))||(cabinet!==null&&cabinet.length>300)||!members.some(m=>m.department_id===d&&rj520Active(m,depts))){consume();notice('Apparatus workspace unavailable for your active memberships.');return true;}
 if(current!==d){
  if(confirm('Switch to '+(depts.find(x=>x.id===d)?.name||'the apparatus department')+' to open this apparatus?')){try{rj520Switch(d);}catch(e){consume();notice(e.message||'Unable to switch departments.');}return true;}
  consume();return true;
 }
 consume();
 try{
  const mods=await rj571Modules(d);
  if(current!==d||user?.id!==actor||rj520Leaving)return true;
  const target=mods.has('apparatus')?'apparatus':mods.has('inspections')?'inspections':null;
  if(!target&&cabinet===null){notice('Apparatus workspace is disabled for this department.');return true;}
  const unit=await query(db.from('rj_apparatus').select('id,status,unit_number,name').eq('department_id',d).eq('id',a).maybeSingle());
  if(current!==d||user?.id!==actor||rj520Leaving)return true;
  if(!unit||unit.status==='Retired'){notice('Apparatus workspace not available.');return true;}
  if(cabinet!==null){if(!mods.has('inventory')){notice('Inventory module is disabled.');return true;}await rj571OpenInventory(d,'checks',a,target?{type:'apparatus',unit:a,label:unit.unit_number+' workspace',page:target}:null,null,rj585CabinetKey(cabinet));}
  else{await rj571AppOpen(d,a,target);if(section&&mods.has('inspections')&&current===d&&user?.id===actor)rj585Open(d,unit,section);}
 }catch(e){if(current===d&&user?.id===actor&&!rj520Leaving)notice('Unable to open apparatus workspace. Open Apparatus & operations to retry.');}
 return true;
}
// Suggested starter templates are examples, not prescribed safety inspections.
const rj572CheckTemplates={
 'General apparatus':['Fuel level','Tires and wheels','Exterior damage / visible leaks','Warning lights and audible warning devices','Brakes and steering','Fluid levels','Seat belts and cab security','Radios and communications','Equipment secure and accounted for'],
 'Engine / pumper':['Pump controls and indicators','Water tank level','Hose and nozzle inventory','Intake and discharge caps','Portable water supply equipment','Pump test per department procedure'],
 'Tanker / tender':['Water tank level','Tank and plumbing visible condition','Dump valve controls','Portable tank and related equipment','Water transfer equipment'],
 'Rescue / extrication':['Rescue tool inventory and condition','Power unit / battery status','Stabilization equipment','Scene lighting','Hand tools and cribbing'],
 'EMS / medical response':['Medical kit inventory','AED status and supplies','Oxygen supply and equipment status','PPE and infection-control supplies','Expiring medical supplies'],
 'Wildland / brush':['Water supply level','Portable pump and hose inventory','Hand tools','Wildland PPE','Communications equipment']
};
function rj572TemplateControl(panel,d,a,currentChecks,valid){
 const box=el('details','',panel);el('summary','Add checks from starter templates',box);
 el('p','Select a template, review each suggested item and customize it for your apparatus, manufacturer instructions and department procedures. These templates are not a complete inspection standard.',box);
 const select=maintenanceSelect(box,'Template',Object.keys(rj572CheckTemplates).map(v=>[v,v]),'General apparatus');
 const out=el('div','',box),existing=new Set(currentChecks.map(x=>x.label.trim().toLowerCase()));let choices=[];
 function render(){out.replaceChildren();choices=[];for(const label of rj572CheckTemplates[select.value]||[]){
  const row=el('label','',out),c=el('input','',row);c.type='checkbox';c.disabled=existing.has(label.toLowerCase());c.checked=!c.disabled;row.append(document.createTextNode(' '+label+(c.disabled?' (already exists, including archived)':'')));choices.push({label,c});
 }}
 select.onchange=render;render();
 button('Add selected checklist items',box,async()=>{
  if(!valid()||!box.isConnected||!can(d,'equipment'))return;
  const selected=choices.filter(x=>x.c.checked&&!x.c.disabled).map(x=>x.label);if(!selected.length)throw Error('Select at least one new checklist item.');
  const latest=await query(db.from('rj_apparatus_checks').select('label,sort_order').eq('department_id',d).eq('apparatus_id',a.id));
  if(!valid()||!can(d,'equipment'))return;
  const seen=new Set(latest.map(x=>x.label.trim().toLowerCase())),newLabels=selected.filter(x=>!seen.has(x.toLowerCase()));
  if(!newLabels.length){notice('All selected checks already exist.');return;}
  if(!confirm('Add '+newLabels.length+' checklist items to '+a.unit_number+'? Existing checks will be retained.'))return;
  const offset=Math.max(0,...latest.map(c=>Number(c.sort_order)||0));
  await query(db.from('rj_apparatus_checks').insert(newLabels.map((label,i)=>({department_id:d,apparatus_id:a.id,label,sort_order:offset+i+1}))));
  if(valid())await loadApparatus();
 });
}


// RC576 — member development. Templates are versioned; assignments snapshot the
// competencies and require independent sign-offs and final training-officer review.
function rj576Starters(){
 return [
  ['fire','Probationary firefighter','Department orientation and supervised foundational skills.',[
   ['Department orientation','Review department policies, expectations and reporting procedures.'],
   ['PPE and safety','Instructor verifies appropriate PPE, inspection and department safety practices.'],
   ['Incident command & accountability','Demonstrate department accountability and communications procedures.'],
   ['Apparatus familiarization','Identify assigned apparatus, equipment and compartment locations.'],
   ['Hose and nozzle skills','Demonstrate department-approved foundational skills under supervision.'],
   ['Ground ladders','Demonstrate assigned ground-ladder competencies under supervision.'],
   ['Water supply awareness','Demonstrate familiarity with local water supply and department procedures.'],
   ['Final practical evaluation','Instructor documents completion of department-specific probationary requirements.']]],
  ['fire','Interior firefighter','Local competency review; does not replace certification or medical clearance.',[
   ['Prerequisite verification','Officer confirms department-required formal training, medical clearance and prerequisites separately.'],
   ['SCBA and PPE','Instructor verifies approved practical skills and equipment familiarity.'],
   ['Crew accountability and communications','Demonstrate department-approved teamwork and accountability.'],
   ['Department practical evaluations','Complete supervised evolutions and document instructor assessment.'],
   ['Officer review','Review documented evidence and remaining prerequisites.']]],
  ['fire','Exterior firefighter','Department-defined exterior assignment readiness.',[
   ['PPE and scene safety','Instructor documents approved safety and PPE competencies.'],
   ['Apparatus and equipment familiarization','Demonstrate familiarity with assigned exterior equipment.'],
   ['Water supply & support','Instructor verifies department-approved support competencies.'],
   ['Communications and accountability','Demonstrate assigned radio and accountability procedures.']]],
  ['fire','Driver / pump operator','Vehicle-specific qualification remains in Apparatus Qualifications.',[
   ['Prerequisites and vehicle familiarization','Verify department requirements and identify applicable apparatus.'],
   ['Inspection and documentation','Demonstrate completion of approved apparatus checks.'],
   ['Supervised driving evaluation','Qualified evaluator records department-required supervised assessment.'],
   ['Supervised pump evaluation','Qualified evaluator documents approved operator assessment.'],
   ['Apparatus authorization review','Officer reviews evidence before separately granting apparatus authorization.']]],
  ['ems','EMS responder orientation','Local EMS orientation, separate from licensure and scope of practice.',[
   ['EMS service orientation','Review department policies, agency roles, scope and medical direction.'],
   ['Credential and prerequisite review','Officer verifies applicable credentials, requirements and renewal dates separately.'],
   ['Infection prevention and PPE','Instructor documents approved infection prevention competencies.'],
   ['EMS equipment familiarization','Identify equipment and supplies on assigned response units.'],
   ['Patient assessment competency','Qualified evaluator documents supervised assessment within approved scope.'],
   ['Communications and documentation','Review department dispatch, handoff and documentation workflow; no patient identifiers in this track.'],
   ['Supervised response orientation','Mentor records de-identified completion of department-approved orientation.'],
   ['Final EMS officer review','Review local prerequisites and documented practical evaluations.']]],
  ['ems','EMS skills maintenance','Department-approved supervised skills review.',[
   ['Current credentials','Verify active applicable credentials and authorized scope separately.'],
   ['Equipment readiness','Demonstrate approved equipment checks and supply readiness.'],
   ['Assigned clinical competencies','Qualified instructor documents approved recertification or skills assessment evidence.'],
   ['Documentation and confidentiality','Review local requirements without entering patient information.'],
   ['Review and follow-up','Record instructor review and remaining requirements.']]],
  ['ems','EMS driver / response unit','Department-specific response-unit orientation.',[
   ['Driver prerequisites','Verify local license, driver training and prerequisites separately.'],
   ['Vehicle and equipment check','Demonstrate approved check and supply procedures.'],
   ['Supervised vehicle evaluation','Authorized evaluator records department-required assessment.'],
   ['Crew communication','Review department protocols for safe response and crew coordination.']]],
  ['shared','New member orientation','Shared Fire and EMS department onboarding.',[
   ['Department structure','Review chain of command, duties and member expectations.'],
   ['Safety and accountability','Review department safety and accountability policies.'],
   ['ReadyJake orientation','Demonstrate calendar, availability, attendance and communication workflows.'],
   ['Equipment and station orientation','Identify station facilities and assigned equipment.'],
   ['Policy review','Document required department policy acknowledgment separately.']]],
  ['shared','Officer development','Department-defined leadership development.',[
   ['Department administration','Review applicable department policies and officer responsibilities.'],
   ['Personnel and training records','Demonstrate accurate authorized records and review practices.'],
   ['Readiness and compliance','Review department readiness, maintenance and training documentation.'],
   ['Leadership assessment','Mentor documents department-approved leadership development.']]]
 ].map(([service,title,description,tasks])=>({service,title,description,tasks:tasks.map(([title,criteria])=>({title,criteria}))}));
}
function rj576Service(s){return {fire:'Fire',ems:'EMS',shared:'Shared'}[s]||s;}
function rj576Status(a){if(a.status==='completed')return 'Completed';if(a.status==='cancelled')return 'Cancelled';const n=a.tasks.length,signed=a.tasks.filter((_,i)=>a.progress?.[i]?.state==='signed').length;return signed===n?'Awaiting officer approval':'In progress';}
function rj576Signed(a){return a.tasks.filter((_,i)=>a.progress?.[i]?.state==='signed').length;}
function rj576Error(e){return ['PGRST202','42883','42P01'].includes(e?.code)?'Member development setup required. Run RC576.sql in Supabase and reopen.':e?.message||String(e);}
function rj576Open(d,target=null){
 const actor=user?.id,originalPage=page;
 if(!actor||current!==d||rj520Leaving)return;
 const ui=rj575Dialog('Member development',()=>!rj520Leaving&&user?.id===actor&&current===d&&page===originalPage);
 ui.dlg.classList.add('rj576-dialog');const root=ui.body,status=el('p','',root);status.className='rj-window-status';status.setAttribute('role','status');
 const body=el('div','',root);let data=null,selected=null,tab='assignments',filter='all',scope=target?'member':'visible',state='active',search='',offset=0,ticket=0;
 const valid=ui.valid, label=(h,s)=>el('label',s,h);
 const ctl=(h,s,fn)=>button(s,h,async()=>{if(!valid())return;try{status.textContent='';await fn();}catch(e){if(valid())status.textContent=rj576Error(e);}});
 const rpc=async(name,args)=>{if(!valid())throw Error('Department changed; reopen member development.');return await query(db.rpc('rj576_'+name,{d,...args}));};
 const noteField=(h,l,v='')=>{const x=el('textarea','',label(h,l));x.maxLength=2000;x.value=v;return x;};
 const requireNote=x=>{if(!x.value.trim())throw Error('Enter a review or evidence note.');return x.value.trim();};
 const select=(h,l,opts,v)=>{const i=el('select','',label(h,l));for(const [value,name] of opts)el('option',name,i).value=value;i.value=v;return i;};
 const dateField=(h,l,v)=>personnelField(h,l,v||'','date');
 const mentorOptions=(uid)=>[['','No assigned mentor'],...(data.roster||[]).filter(x=>x.user_id!==uid).map(x=>[x.user_id,x.name])];
 const serviceTag=(h,service)=>{const tag=el('span',rj576Service(service),h);tag.className='rj576-service';tag.dataset.service=service;};
 const titleRow=(h,title,service)=>{const r=el('div','',h);r.className='rj576-row-title';el('strong',title,r);serviceTag(r,service);};
 function metricRow(h,a){const n=rj576Signed(a),total=a.tasks.length;const row=el('div','',h);row.className='rj576-progress';el('span',n+' / '+total+' signed · '+Math.round(n/total*100)+'%',row);const p=el('progress','',row);p.max=total;p.value=n;el('small',rj576Status(a)+(a.due_on?' · Due '+a.due_on:''),row);}
 function renderTop(){
  const controls=el('div','',body);controls.className='rj576-toolbar';
  for(const [k,l] of [['assignments','Development records'],...(data.officer?[['tracks','Track library']]:[])]){const b=ctl(controls,l,()=>{tab=k;selected=null;offset=0;if(k==='tracks')scope='visible';draw();});b.setAttribute('aria-pressed',String(tab===k));}
  if(data.officer&&tab==='assignments')ctl(controls,'+ Assign track',()=>assignForm(body));
  if(data.officer&&tab==='tracks')ctl(controls,'+ Create track',()=>trackForm(body));
  ctl(controls,'Refresh',()=>load());
  const bar=el('div','',body);bar.className='rj576-toolbar';
  for(const [k,l] of [['all','All'],['fire','Fire'],['ems','EMS'],['shared','Shared']]){const b=ctl(bar,l,()=>{filter=k;offset=0;draw();});b.dataset.service=k;b.setAttribute('aria-pressed',String(filter===k));}
 }
 function draw(){
  if(!valid()||!data)return;body.replaceChildren();
  if(selected){const a=data.assignments.find(x=>x.id===selected);if(a){showAssignment(a);return;}selected=null;}
  renderTop();
  if(tab==='tracks'&&data.officer){renderTracks();return;}
  renderAssignments();
 }
 function renderAssignments(){
  const filters=el('div','',body);filters.className='rj576-filters';
  const scopeOpts=[['visible',data.officer?'All department records':'My records & mentoring'],['mine','My development'],['mentor','My mentees']];
  if(target)scopeOpts.unshift(['member','Selected member']);
  const si=select(filters,'Show',scopeOpts,scope);si.onchange=()=>{scope=si.value;offset=0;list();};
  const st=select(filters,'Status',[['active','Active'],['completed','Completed'],['cancelled','Cancelled'],['all','All statuses']],state);st.onchange=()=>{state=st.value;offset=0;list();};
  const q=personnelField(filters,'Search member or track',search);q.type='search';q.oninput=()=>{search=q.value;offset=0;list();};
  const out=el('div','',body);
  function list(){
   out.replaceChildren();
   const visible=data.assignments.filter(a=>(filter==='all'||a.service===filter)&&(scope==='visible'||scope==='mine'&&a.user_id===actor||scope==='mentor'&&a.mentor_id===actor||scope==='member'&&a.user_id===target)&&(state==='all'||a.status===state)&&[a.title,a.member_name,a.mentor_name].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
   const active=visible.filter(a=>a.status==='active'),waiting=active.filter(a=>rj576Signed(a)===a.tasks.length).length;
   const stats=el('div','',out);stats.className='rj576-metrics';for(const [n,l] of [[visible.length,'Records'],[active.length,'Active'],[waiting,'Awaiting approval']]){const t=el('div','',stats);el('strong',String(n),t);el('small',l,t);}
   if(!visible.length){el('p','No matching development records. '+(data.officer?'Assign a track from the track library.':'An officer can assign a development track.'),out);return;}
   offset=Math.min(offset,Math.max(0,Math.floor((visible.length-1)/15)*15));
   for(const a of visible.slice(offset,offset+15)){const card=el('section','',out);card.className='rj576-card';titleRow(card,a.title,a.service);el('p',a.member_name+(a.mentor_name?' · Mentor: '+a.mentor_name:''),card);metricRow(card,a);ctl(card,'View competencies ›',()=>{selected=a.id;draw();});}
   if(visible.length>15){const nav=el('div','',out);nav.className='rj576-toolbar';const prev=ctl(nav,'Previous',()=>{offset-=15;list();});prev.disabled=offset===0;el('span',(offset+1)+'–'+Math.min(offset+15,visible.length)+' of '+visible.length,nav);const next=ctl(nav,'Next',()=>{offset+=15;list();});next.disabled=offset+15>=visible.length;}
  }
  // Preserve filter controls while updating only list results.
  list();
 }
 function renderTracks(){
  el('p','Choose a department track or create your own. Edits apply to new assignments only; existing records retain their original competency list.',body);
  const arch=el('details','',body);el('summary','Archived tracks',arch);const live=el('div','',body);
  const tracks=data.tracks.filter(t=>filter==='all'||t.service===filter);
  for(const t of tracks){
   const card=el('section','',t.archived?arch:live);card.className='rj576-card';titleRow(card,t.title,t.service);el('small',t.tasks.length+' competencies · Version '+t.revision,card);if(t.description)el('p',t.description,card);
   const actions=el('div','',card);actions.className='rj576-toolbar';
   if(!t.archived)ctl(actions,'Assign',()=>assignForm(body,t));
   ctl(actions,'Edit',()=>trackForm(body,t));
   ctl(actions,t.archived?'Restore':'Archive',async()=>{if(!confirm((t.archived?'Restore':'Archive')+' this template? Existing assignments are preserved.'))return;await rpc('archive',{t:t.id,rev:t.revision,hide:!t.archived});await load();});
  }
  if(!tracks.some(t=>!t.archived))el('p','No active tracks in this category. Create a custom track or start from an editable example.',live);
  if(!tracks.some(t=>t.archived))el('p','No archived tracks.',arch);
  ctl(live,'+ Create track from example',()=>trackForm(body));
 }
 function formArea(h,title){
  h.querySelector('.rj576-form')?.remove();const f=el('section','',h);f.className='rj576-form';el('h3',title,f);ctl(f,'Close form',()=>f.remove());f.scrollIntoView?.({block:'nearest'});return f;
 }
 function trackForm(h,t=null){
  const f=formArea(h,t?'Edit track':'Create a development track');
  const examples=rj576Starters();
  const starter=select(f,'Starting point',[['','Blank / custom'],...examples.map((x,i)=>[String(i),rj576Service(x.service)+' — '+x.title])],'');
  const svc=select(f,'Service',[['fire','Fire'],['ems','EMS'],['shared','Shared Fire & EMS']],t?.service||(filter==='all'?'fire':filter));
  const name=personnelField(f,'Track name',t?.title||'');name.maxLength=120;const descr=noteField(f,'Track description',t?.description||'');
  el('small','One competency per row; add criteria describing how your department evaluates completion. Examples are editable local templates, not official standards or certifications.',f);
  const taskHost=el('div','',f);let tasks=(t?.tasks||[]).map(x=>({...x}));
  const saveInputs=()=>{tasks=[...taskHost.querySelectorAll('.rj576-task-edit')].map(row=>({title:row.querySelector('input').value,criteria:row.querySelector('textarea').value}));};
  function taskRows(){taskHost.replaceChildren();tasks.forEach((x,i)=>{
   const row=el('div','',taskHost);row.className='rj576-task-edit';const title=personnelField(row,'Competency '+(i+1),x.title);title.maxLength=160;
   noteField(row,'Evaluation criteria',x.criteria||'');const actions=el('div','',row);actions.className='rj576-toolbar';
   const move=(j)=>{saveInputs();[tasks[i],tasks[j]]=[tasks[j],tasks[i]];taskRows();};const up=ctl(actions,'Move up',()=>move(i-1));up.disabled=i===0;const down=ctl(actions,'Move down',()=>move(i+1));down.disabled=i===tasks.length-1;
   ctl(actions,'Remove',()=>{saveInputs();tasks.splice(i,1);taskRows();});
  });}
  starter.onchange=()=>{if(starter.value==='')return;if((name.value.trim()||tasks.length)&&!confirm('Replace the form contents with this editable example?')){starter.value='';return;}const x=examples[Number(starter.value)];svc.value=x.service;name.value=x.title;descr.value=x.description;tasks=x.tasks.map(y=>({...y}));taskRows();};
  ctl(f,'+ Add competency',()=>{saveInputs();if(tasks.length>=100)throw Error('Maximum 100 competencies.');tasks.push({title:'',criteria:''});taskRows();});taskRows();
  ctl(f,'Save track',async()=>{saveInputs();if(!name.value.trim()||!tasks.length||tasks.some(x=>!x.title.trim()))throw Error('Enter a track name and every competency title.');await rpc('save_track',{t:t?.id||null,rev:t?.revision||null,svc:svc.value,n:name.value.trim(),descr:descr.value.trim(),items:tasks.map(x=>({title:x.title.trim(),criteria:x.criteria.trim()}))});tab='tracks';filter=svc.value;await load();});
 }
 function assignForm(h,t=null){
  const tracks=data.tracks.filter(x=>!x.archived);
  if(!tracks.length){tab='tracks';draw();status.textContent='Create an active track first.';return;}
  const f=formArea(h,'Assign development track');const ts=select(f,'Track',tracks.map(x=>[x.id,rj576Service(x.service)+' — '+x.title]),t?.id||tracks[0].id);
  const member=select(f,'Member',[['','Choose member'],...data.roster.map(x=>[x.user_id,x.name])],target&&data.roster.some(x=>x.user_id===target)?target:'');
  const mentor=select(f,'Assigned mentor',mentorOptions(member.value),'');
  member.onchange=()=>{const prev=mentor.value;mentor.replaceChildren();for(const [v,n] of mentorOptions(member.value))el('option',n,mentor).value=v;mentor.value=prev===member.value?'':prev;if(mentor.selectedIndex<0)mentor.value='';};
  const due=dateField(f,'Target completion date (optional)','');el('small','Mentors may sign competencies for assigned members. A training officer independently approves final completion.',f);
  ctl(f,'Assign',async()=>{if(!member.value)throw Error('Choose a member.');const tr=tracks.find(x=>x.id===ts.value);const a=await rpc('assign',{t:tr.id,rev:tr.revision,u:member.value,mentor:mentor.value||null,due:due.value||null});selected=a;tab='assignments';await load();});
 }
 function showAssignment(a){
  const back=el('div','',body);back.className='rj576-toolbar';ctl(back,'‹ Development records',()=>{selected=null;tab='assignments';draw();});ctl(back,'Refresh',()=>load());
  titleRow(body,a.title,a.service);el('p',a.member_name+(a.mentor_name?' · Mentor: '+a.mentor_name:''),body);if(a.description)el('p',a.description,body);metricRow(body,a);
  el('small','Assigned '+new Date(a.assigned_at).toLocaleDateString()+' · Track version '+a.track_revision,body);
  el('p','Development evidence only. Completion does not automatically grant operational authorization, certification, medical clearance or EMS scope of practice. Do not enter patient identifiers.',body).className='muted';
  const self=a.user_id===actor,review=!self&&(data.officer||a.mentor_id===actor),active=a.status==='active';
  if(active&&data.officer){
   const admin=el('details','',body);el('summary','Assignment administration',admin);
   const m=select(admin,'Mentor',mentorOptions(a.user_id),a.mentor_id||'');if(m.selectedIndex<0)m.value='';
   const due=dateField(admin,'Target completion date',a.due_on);
   ctl(admin,'Update mentor / due date',async()=>{await rpc('reassign',{a:a.id,rev:a.revision,mentor:m.value||null,due:due.value||null});await load();});
   const cancel=noteField(admin,'Cancellation reason (if cancelling)');
   ctl(admin,'Cancel assignment',async()=>{const n=requireNote(cancel);if(!confirm('Cancel this assignment? Its history is retained.'))return;await rpc('finalize',{a:a.id,rev:a.revision,decision:'cancel',note:n});await load();});
  }
  const taskFilter=select(body,'Competencies',[['all','All competencies'],['open','Not yet signed'],['signed','Signed']], 'all');
  const list=el('div','',body);
  function drawTasks(){
   list.replaceChildren();
   const labels={not_started:'Not started',submitted:'Awaiting sign-off',signed:'Signed',returned:'Needs follow-up'};
   a.tasks.forEach((task,i)=>{
    const p=a.progress?.[i]||{},st=p.state||'not_started';
    if(taskFilter.value==='open'&&st==='signed'||taskFilter.value==='signed'&&st!=='signed')return;
    const detail=el('details','',list);detail.className='rj576-competency';detail.dataset.state=st;const s=el('summary','',detail);el('strong',(i+1)+'. '+task.title,s);el('small',labels[st],s);
    if(task.criteria)el('p',task.criteria,detail);
    if(p.evidence){el('strong','Member evidence',detail);el('p',p.evidence,detail);if(p.submitted_at)el('small',new Date(p.submitted_at).toLocaleString(),detail);}
    if(p.review_note){el('strong',st==='signed'?'Sign-off':'Last review',detail);el('p',p.review_note,detail);el('small',[p.reviewer_name,p.reviewed_at&&new Date(p.reviewed_at).toLocaleString()].filter(Boolean).join(' · '),detail);}
    if(active&&self&&st!=='signed'){const n=noteField(detail,'Evidence / completion note',p.evidence||'');ctl(detail,st==='submitted'?'Update submission':'Submit for sign-off',async()=>{await rpc('task',{a:a.id,rev:a.revision,idx:i,decision:'submit',note:requireNote(n)});await load();});}
    if(active&&review){const n=noteField(detail,st==='signed'?'Reason to return this competency':'Evaluator note / demonstrated evidence');if(st!=='signed')ctl(detail,'Sign competency',async()=>{const msg=requireNote(n);if(!confirm('Independently verify and sign this competency?'))return;await rpc('task',{a:a.id,rev:a.revision,idx:i,decision:'sign',note:msg});await load();});if(['submitted','signed'].includes(st))ctl(detail,'Return for follow-up',async()=>{await rpc('task',{a:a.id,rev:a.revision,idx:i,decision:'return',note:requireNote(n)});await load();});}
   });
   if(!list.children.length)el('p','No matching competencies.',list);
  }
  taskFilter.onchange=drawTasks;drawTasks();
  if(active&&data.officer&&!self&&rj576Signed(a)===a.tasks.length){const final=el('section','',body);final.className='rj576-card';el('h3','Final officer approval',final);const n=noteField(final,'Final assessment note');ctl(final,'Approve completed track',async()=>{const msg=requireNote(n);if(!confirm('Approve this department development record? This does not issue a certification or apparatus authorization.'))return;await rpc('finalize',{a:a.id,rev:a.revision,decision:'complete',note:msg});await load();});}
  else if(active&&rj576Signed(a)===a.tasks.length)el('p','All competencies signed. Awaiting independent training officer approval.',body);
  if(!active){el('h3',a.status==='completed'?'Completed development record':'Cancelled record',body);el('p',a.final_note||'',body);el('small',[a.finalizer_name,a.finalized_at&&new Date(a.finalized_at).toLocaleString()].filter(Boolean).join(' · '),body);}
 }
 async function load(){
  const n=++ticket;status.textContent='Loading development records…';
  try{const x=await rpc('list',{});if(!valid()||n!==ticket)return;data=x;status.textContent='';draw();}
  catch(e){if(valid()&&n===ticket){status.textContent=rj576Error(e);if(!data){body.replaceChildren();ctl(body,'Retry',()=>load());}}}
 }
 void load();
}
function rj576MemberButton(host,d,u){const b=button('Open member development ›',host,()=>rj576Open(d,u));b.className='group-personnel';return b;}

async function rj576ReadinessSummary(host,d,valid){
 try{
  const mods=await rj571Modules(d);if(!valid()||!mods.has('training_records'))return;
  const x=await query(db.rpc('rj576_list',{d}));if(!valid()||!x.officer)return;
  const rows=x.assignments||[],panel=el('details','',host);el('summary','Member development · administrative progress',panel);
  for(const service of ['fire','ems','shared']){
   const a=rows.filter(r=>r.service===service),active=a.filter(r=>r.status==='active');
   el('p',rj576Service(service)+': '+active.length+' active · '+active.filter(v=>rj576Signed(v)===v.tasks.length).length+' awaiting officer approval · '+a.filter(r=>r.status==='completed').length+' completed',panel);
  }
  el('small','Development records are evidence only and do not change response-capability roles, credentials or apparatus qualification.',panel);
  button('Open member development ›',panel,()=>{if(valid())rj576Open(d);});
 }catch{/* Optional administrative module must not break readiness metrics. */}
}

// RC585 — shared section claims, cabinet selection and permanent optional QR links.
function rj585CabinetKey(x){return String(x??'').trim().toLowerCase();}
function rj585Cabinets(rows){
 const m=new Map();for(const x of rows){const key=rj585CabinetKey(x.location);if(!m.has(key))m.set(key,{key,label:String(x.location||'').trim()||'Location not assigned',count:0});m.get(key).count++;}
 return [...m.values()].sort((a,b)=>a.label.localeCompare(b.label,undefined,{numeric:true}));
}
function rj585QR(host,d,a,param,value,label,valid){
 const url=new URL(rj572ApparatusURL(d,a.id));url.searchParams.set(param,value);
 const field=personnelField(host,'Permanent link',url.href);field.readOnly=true;
 button('Copy link',host,async()=>{if(!valid())return;try{await navigator.clipboard.writeText(url.href);notice('Cabinet link copied.');}catch{field.focus();field.select();}});
 const out=el('div','',host);
 button('Generate printable QR',host,async()=>{if(!valid())return;out.replaceChildren();const status=el('p','Generating…',out);
  try{const lib=await import('https://esm.sh/qrcode@1.5.4');const src=await (lib.default||lib).toDataURL(url.href,{width:500,margin:4,errorCorrectionLevel:'M'});if(!valid()||!out.isConnected)return;
   out.replaceChildren();const box=el('div','',out);box.className='rj572-qr-label';el('strong',a.unit_number+' · '+label,box);const img=el('img','',box);img.src=src;img.alt='QR for '+label;const link=el('a','Download QR image',out);link.href=src;link.download='ReadyJake-'+(a.unit_number+'-'+label).replace(/[^a-z0-9_-]/gi,'-')+'-QR.png';
  }catch{if(out.isConnected)status.textContent='QR generation unavailable; the direct link remains usable.';}
 });
}
function rj585Open(d,a,preferred=null){
 const actor=user?.id,originalPage=page;if(!actor||current!==d||rj520Leaving)return;
 const ui=rj575Dialog('Shared inspection · '+(a.unit_number||a.name||'Apparatus'),()=>!rj520Leaving&&current===d&&user?.id===actor&&page===originalPage&&rj552Allowed(d));
 ui.dlg.classList.add('rj585-dialog');const root=ui.body,status=el('p','Loading shared inspection…',root);status.setAttribute('role','status');
 const body=el('div','',root);let data=null,tab='menu',selected=preferred,historyId=null,busy=false,ticket=0,inventory=false;
 const valid=ui.valid, rpc=(name,args={})=>query(db.rpc('rj585_'+name,{d,a:a.id,...args}));
 const ctl=(host,label,fn)=>button(label,host,async()=>{if(!valid()||busy)return;status.textContent='';try{await fn();}catch(e){if(valid())status.textContent=e?.code==='PGRST202'?'Shared inspection setup required. Apply RC585.sql first.':e.message||String(e);}});
 const choose=(name,key=null)=>{tab=name;selected=key;render();};
 const back=()=>{historyId=null;tab='menu';selected=null;void load(true);};
 async function load(draw=true){
  if(!valid()||busy)return;const n=++ticket;busy=true;
  try{const x=await rpc('read',{i:historyId});if(!valid()||ticket!==n)return;data=x;status.textContent='';
   if(preferred){const match=(x.runs||[]).find(r=>r.section_id===preferred);if(match){tab='section';selected=preferred;}else status.textContent='No open shared inspection for this section. Select a section after an officer starts one.';preferred=null;}
   if(draw)render();
  }catch(e){if(valid()){status.textContent=e?.code==='PGRST202'?'Shared inspections are not installed. Run RC585.sql and reopen.':e.message||String(e);if(tab==='menu')body.replaceChildren();ctl(body,'Retry',()=>load(true));}}
  finally{busy=false;}
 }
 async function mutate(name,args,next='menu',key=null){if(!valid()||busy)return;busy=true;try{await rpc(name,args);}finally{busy=false;}if(!valid())return;tab=next;selected=key;historyId=null;await load(true);}
 function statusText(r){return r.state==='submitted'?'Submitted':r.state==='claimed'?(r.claimed_by===actor?'Claimed by you':'Claimed by '+r.member_name):'Available';}
 function results(host,r){for(const c of r.checks||[]){const ans=r.answers?.[c.id];const row=el('div','',host);row.className='line';el('strong',c.label,row);el('small',ans?({pass:'Pass',fail:'Deficiency',na:'N/A'}[ans.status]||'Unknown'):'Not submitted',row);if(ans?.note)el('p',ans.note,row);}}
 function sectionAction(r,op,answer=null,reason=null,next='section'){return mutate('section_action',{i:data.session.id,s:r.section_id,op,expected:r.revision,answers:answer,reason},next,next==='section'?r.section_id:null);}
 function cabinet(host,r){
  if(!inventory)return;
  ctl(host,'Open matching cabinet inventory ›',async()=>{
   if(!confirm('Open the inventory recorded at location “'+r.label+'”? Unsaved checklist entries are not kept. Individual inventory observations are recorded separately.'))return;
   const origin={type:'team',unit:a.id,label:'Shared inspection',page:originalPage,section:r.section_id,apparatus:{id:a.id,unit_number:a.unit_number,name:a.name}};
   ui.close();await rj571OpenInventory(d,'checks',a.id,origin,null,rj585CabinetKey(r.label));
  });
 }
 function render(){
  if(!valid()||!data)return;body.replaceChildren();const session=data.session,runs=data.runs||[],manage=data.manage&&can(d,'equipment');
  if(tab!=='menu')ctl(body,'‹ Shared inspection menu',back).className='rj-section-back';
  if(tab==='menu'){
   if(session?.state==='open'){
    const submitted=runs.filter(r=>r.state==='submitted').length;el('h3',submitted+' of '+runs.length+' sections submitted',body);
    const p=el('progress','',body);p.max=runs.length||1;p.value=submitted;el('small','Started '+new Date(session.started_at).toLocaleString()+' · select a cabinet or section; QR is optional.',body);
    const grid=el('div','',body);grid.className='rj-section-menu';
    for(const r of runs){const b=ctl(grid,'',()=>choose('section',r.section_id));b.className='rj585-section';b.dataset.tone=r.state==='submitted'?'good':r.state==='claimed'?'warning':'unknown';el('strong',r.label,b);el('small',statusText(r),b);el('small',r.checks.length+' checks',b);}
    if(manage){const b=ctl(body,'Review & final sign-off ›',()=>choose('finish'));b.disabled=!runs.length||submitted!==runs.length;ctl(body,'Cancel shared inspection',async()=>{const why=prompt('Reason for cancelling this inspection (history will be kept)');if(why?.trim()&&confirm('Cancel this shared inspection without recording a completed inspection?'))await mutate('finish',{i:session.id,op:'cancel',n:why.trim()});});}
   }else{el('p','No shared inspection currently open.',body);if(manage)ctl(body,'Start shared inspection',()=>mutate('start',{}));else el('small','An equipment officer starts the inspection. Refresh to join when it opens.',body);}
   if(inventory)ctl(body,'Select cabinet for inventory checks ›',async()=>{ui.close();await rj571OpenInventory(d,'checks',a.id,{type:'apparatus',unit:a.id,label:a.unit_number+' workspace',page:originalPage});});
   const grid=el('div','',body);grid.className='rj-section-menu';
   if(manage&&!session)ctl(grid,'Configure cabinets / sections',async()=>{if(!data.sections.length)await mutate('config',{op:'initialize'},'configure');else choose('configure');});
   if(data.sections.length)ctl(grid,'Optional section QR labels',()=>choose('qr'));
   ctl(grid,'Shared inspection history',()=>choose('history'));ctl(grid,'Refresh',()=>load(true));return;
  }
  if(tab==='configure'){
   if(!manage||session){el('p','Section configuration requires equipment permission and no open inspection.',body);return;}
   el('h3','Configure cabinet and inspection sections',body);
   el('small','Every active apparatus checklist item belongs to one section. Unassigned items stay in General inspection. Existing equipment locations are used independently for cabinet inventory.',body);
   const name=personnelField(body,'New cabinet / section');name.maxLength=100;
   ctl(body,'Add section',()=>{if(!name.value.trim())throw Error('Enter a section name');return mutate('config',{op:'add',label:name.value.trim()},'configure');});
   for(const s of data.sections){const box=el('div','',body);box.className='line';el('strong',s.label,box);el('small',data.checks.filter(c=>c.section_id===s.id).length+' checklist items',box);
    if(!s.is_general){ctl(box,'Rename',()=>{const v=prompt('Section name',s.label);if(v?.trim())return mutate('config',{op:'rename',s:s.id,label:v.trim()},'configure');});ctl(box,'Archive',()=>{if(confirm('Archive '+s.label+'? Its checks return to General inspection; existing history remains.'))return mutate('config',{op:'archive',s:s.id},'configure');});}
   }
   el('h3','Assign checklist items',body);
   for(const c of data.checks){const box=el('div','',body);box.className='line';el('strong',c.label,box);const select=maintenanceSelect(box,'Cabinet / section',data.sections.map(s=>[s.id,s.label]),c.section_id||data.sections.find(s=>s.is_general)?.id);ctl(box,'Save assignment',()=>mutate('config',{op:'assign',c:c.id,s:select.value},'configure'));}
   if(!data.checks.length)el('p','Create active checklist items under Apparatus Admin first.',body);return;
  }
  if(tab==='qr'){
   el('h3','Optional permanent section labels',body);el('small','Scanning opens the same section as choosing its button. Sign-in is always required.',body);
   for(const s of data.sections){const box=el('details','',body);el('summary',s.label,box);rj585QR(box,d,a,'rj585_section',s.id,s.label,valid);}return;
  }
  if(tab==='history'){
   el('h3','Shared inspection history',body);for(const h of data.history||[]){ctl(body,h.state+' · '+new Date(h.started_at).toLocaleString(),async()=>{historyId=h.id;tab='record';await load(true);});}if(!data.history?.length)el('p','No previous shared inspections.',body);return;
  }
  if(tab==='record'){
   el('h3',session?.state==='completed'?'Completed inspection':'Cancelled inspection',body);if(session?.close_note)el('p',session.close_note,body);
   if(session?.inspection_id)el('small','Consolidated inspection record '+session.inspection_id,body);
   for(const r of runs){const box=el('details','',body);el('summary',r.label+' · '+statusText(r),box);results(box,r);}return;
  }
  if(tab==='section'){
   const r=runs.find(v=>v.section_id===selected);if(!r||session?.state!=='open'){el('p','Section no longer open. Return to the menu and refresh.',body);return;}
   el('h3',r.label,body);el('p',statusText(r),body);
   if(r.state==='pending'){cabinet(body,r);ctl(body,'Claim this section',()=>sectionAction(r,'claim'));return;}
   if(r.state==='submitted'){results(body,r);if(manage)ctl(body,'Reopen section',()=>{const reason=prompt('Reason for reopening (previous results are retained in audit history)');if(reason?.trim())return sectionAction(r,'reset',null,reason.trim());});return;}
   if(r.claimed_by!==actor){el('p','Another member is working on this section. Select another section.',body);if(manage)ctl(body,'Release member’s claim',()=>{const reason=prompt('Reason for releasing this claim');if(reason?.trim())return sectionAction(r,'reset',null,reason.trim());});return;}
   cabinet(body,r);
   el('small','Complete every item. Your results are saved on submission; unsaved entries exist only on this device.',body);
   const fields=[];for(const c of r.checks){const box=el('section','',body);box.className='rj585-check';el('strong',c.label,box);const sel=maintenanceSelect(box,'Result',[['','Select result'],['pass','Pass'],['fail','Deficiency'],['na','N/A']],'');const notes=maintenanceNotes(box,'Notes (required for deficiency / N/A)');notes.maxLength=1000;fields.push({c,sel,notes});}
   ctl(body,'Submit section',async()=>{const answers={};for(const f of fields){if(!f.sel.value||(['fail','na'].includes(f.sel.value)&&!f.notes.value.trim()))throw Error('Complete every check and explain deficiencies / N/A');answers[f.c.id]={status:f.sel.value,note:f.notes.value.trim()};}if(confirm('Submit '+r.label+' for officer review?'))await sectionAction(r,'submit',answers,null,'menu');});
   ctl(body,'Release claim',()=>{if(confirm('Release this section? Unsaved answers will be discarded.'))return sectionAction(r,'release',null,null,'menu');});return;
  }
  if(tab==='finish'){
   if(!manage||session?.state!=='open'||!runs.length||runs.some(r=>r.state!=='submitted')){el('p','Every section must be submitted before final sign-off.',body);return;}
   const faults=runs.reduce((n,r)=>n+Object.values(r.answers||{}).filter(x=>x.status==='fail').length,0);
   el('h3',faults+' recorded deficiencies · '+runs.length+' submitted sections',body);
   for(const r of runs){const box=el('details','',body);el('summary',r.label+' · '+r.member_name,box);results(box,r);if(Object.values(r.answers||{}).some(x=>x.status!=='pass'))box.open=true;}
   el('small','Review all sections. This records one completed historical inspection; it does not automatically release apparatus for service. Report urgent deficiencies according to procedure.',body);
   const mi=personnelField(body,'Mileage (optional)','','number'),hrs=personnelField(body,'Engine hours (optional)','','number');mi.min=hrs.min='0';mi.step='1';hrs.step='0.1';const n=maintenanceNotes(body,'Officer notes');n.maxLength=2000;
   const check=el('label','',body),ack=el('input','',check);ack.type='checkbox';check.append(document.createTextNode(' I reviewed the submitted sections and confirm the consolidated inspection record.'));
   ctl(body,'Finalize one inspection',async()=>{if(!ack.checked)throw Error('Confirm officer review');if(!mi.checkValidity()||!hrs.checkValidity())throw Error('Enter valid mileage and hours');if(!confirm('Finalize this shared inspection?'))return;await mutate('finish',{i:session.id,op:'finalize',mi:mi.value===''?null:Number(mi.value),hrs:hrs.value===''?null:Number(hrs.value),n:n.value});if(valid()){notice('Consolidated inspection recorded.');void loadApparatus();}});return;
  }
 }
 void rj571Modules(d).then(mods=>{if(valid()){inventory=mods.has('inventory');return load(true);}}).catch(()=>{if(valid())void load(true);});
 const timer=setInterval(()=>{if(!valid()){clearInterval(timer);return;}if(tab==='menu'&&!busy&&!document.hidden)void load(true);},10000);
}
