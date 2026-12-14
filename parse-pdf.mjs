import {execFileSync} from 'node:child_process';
import {parseDispatch} from '../dispatch-parser.mjs';
const [file,agency,zone]=process.argv.slice(2);
try {
 const text=execFileSync('pdftotext',['-layout',file,'-'],{encoding:'utf8',timeout:20000,maxBuffer:2*1024*1024});
 const allowed=agency.split(',').map(x=>x.trim().toUpperCase());
 if(!allowed.length||allowed.some(x=>! /^[A-Z0-9]{2,12}$/.test(x)))throw Error('Invalid agency allowlist');
 const present=allowed.filter(a=>new RegExp('\\b'+a+'\\s+20\\d{2}-\\d{2}-\\d{2}\\s*//\\s*\\d{2}:\\d{2}\\b').test(text));
 if(!present.length)throw Error('No allowed agency');
 // On joint reports prefer the agency with the latest in-service time.
 const reports=present.map(a=>parseDispatch(text,a,zone));
 reports.sort((a,b)=>Date.parse(b.ended_at)-Date.parse(a.ended_at));
 console.log(JSON.stringify(reports[0]));
} catch(e){console.error('PDF parsing failed');process.exitCode=1;}
