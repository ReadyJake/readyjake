import {execFileSync} from 'node:child_process';
import {parseDispatch} from '../dispatch-parser.mjs';
const [file,agency,zone]=process.argv.slice(2);
try{const text=execFileSync('pdftotext',['-layout',file,'-'],{encoding:'utf8',timeout:20000,maxBuffer:2*1024*1024});console.log(JSON.stringify(parseDispatch(text,agency,zone)));}catch(e){console.error('PDF parsing failed');process.exitCode=1;}
