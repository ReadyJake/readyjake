// Capital Dispatch text-layout parser, shared by browser and listener.
export function parseDispatch(text, agency='WORF', zone='America/New_York') {
 agency=agency.trim().toUpperCase(); if(!/^[A-Z0-9]{2,12}$/.test(agency))throw Error('Invalid agency code');
 const lines=text.replace(/\r/g,'').split('\n');
 const ids=[...new Set([...text.matchAll(/\b([A-Z][A-Z0-9]{1,11})\s+(20\d{2}-\d{2}-\d{2})\s*\/\/\s*(\d{2}:\d{2})\b/g)].map(m=>`${m[1]} ${m[2]}//${m[3]}`))];
 const num=ids.find(s=>s.startsWith(agency+' '));if(!num)throw Error('Report does not list selected agency '+agency);
 if(!/\bCapital Dispatch\b/i.test(text)||!/\bCompleted\b/i.test(text))throw Error('Not a completed Capital Dispatch report');
 const [,date,clock]=num.match(/ (\d{4}-\d{2}-\d{2})\/\/(\d{2}:\d{2})/);
 const h=lines.findIndex(l=>l.replace(/\s/g,'').includes('FIREINCIDENTREPORT'));if(h<0)throw Error('Report header missing');
 const kind=[];for(const line of lines.slice(h+1)){if(/^\s*DATE\b/i.test(line))break;if(!line.trim())continue;const left=line.trimEnd().replace(/^ {0,8}/,'').split(/\s{2,}/)[0].trim();if(left&&!/^\s{10,}/.test(line)&&!ids.some(id=>left.includes(id)))kind.push(left)}
 const title=kind.join(' ').trim();if(!title||title.length>150)throw Error('Could not identify incident type');
 const n=lines.findIndex(l=>l.replace(/\s/g,'').toUpperCase()==='NARRATIVE');if(n<0)throw Error('Narrative missing');
 const events=[];for(const l of lines.slice(n+1)){if(/Capital Dispatch/i.test(l))break;const m=l.match(/^\s*(\d{2}:\d{2})\s+(.+?)\s*$/);if(m)events.push({time:m[1],text:m[2].replace(/^[•●]\s*/, '')});else if(l.trim()&&events.length)events[events.length-1].text+=' '+l.trim();}
 if(!events.length||events.length>500)throw Error('Narrative could not be parsed');
 const utc=(day,t)=>{const [y,m,d]=day.split('-').map(Number),[hh,mm]=t.split(':').map(Number);if(hh>23||mm>59)throw Error('Invalid time');const target=Date.UTC(y,m-1,d,hh,mm);if(new Date(target).toISOString().slice(0,10)!==day)throw Error('Invalid date');const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});let val=target;for(let i=0;i<3;i++){const p=Object.fromEntries(fmt.formatToParts(new Date(val)).map(x=>[x.type,x.value]));val+=target-Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute)}const p=Object.fromEntries(fmt.formatToParts(new Date(val)).map(x=>[x.type,x.value]));if(`${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`!==`${day} ${t}`)throw Error('Ambiguous or invalid local time');const alt=val+3600000,alt2=val-3600000;if(fmt.format(new Date(alt))===fmt.format(new Date(val))||fmt.format(new Date(alt2))===fmt.format(new Date(val)))throw Error('Ambiguous daylight-saving time; enter manually');return new Date(val).toISOString()};
 const start=utc(date,clock);const esc=agency.replace(/[^A-Z0-9]/g,'');const endEvent=[...events].reverse().find(e=>new RegExp('^'+esc+'\\s+In Service\\s*/\\s*In Qtrs','i').test(e.text));if(!endEvent)throw Error('Selected agency has no in-service time');let endDate=date;if(endEvent.time<clock)endDate=new Date(Date.parse(date+'T00:00:00Z')+86400000).toISOString().slice(0,10);const end=utc(endDate,endEvent.time);
 const narrative=events.map(e=>e.time+' '+e.text).join('\n');if(narrative.length>24000)throw Error('Narrative too long');
 return {incident_number:num,kind:title,started_at:start,ended_at:end,agency,aliases:ids.filter(x=>x!==num),narrative};
}
// Reconstruct left-to-right lines from PDF.js positioned text, with wide column gaps.
export function layoutPage(items){const rows=[];const base=Math.min(...items.filter(i=>i.str?.trim()).map(i=>i.transform[4]));for(const i of items){if(!i.str?.trim())continue;const x=i.transform[4]-base,y=i.transform[5];let r=rows.find(r=>Math.abs(r.y-y)<2);if(!r){r={y,items:[]};rows.push(r)}r.items.push({x,w:i.width||0,s:i.str.trim()})}return rows.sort((a,b)=>b.y-a.y).map(r=>{let last=0,out='';for(const i of r.items.sort((a,b)=>a.x-b.x)){const gap=i.x-last;out+=' '.repeat(out?gap>12?Math.max(2,Math.min(80,Math.round(gap/5))):1:Math.max(0,Math.round(gap/5)-4))+i.s;last=i.x+i.w}return out}).join('\n')}
