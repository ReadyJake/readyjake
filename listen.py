#!/usr/bin/env python3
"""Run once per minute on an approved always-on host. No service-role key required."""
import os, ssl, imaplib, email, email.policy, email.utils, json, urllib.request, urllib.error, subprocess, tempfile, pathlib, sys

def env(k):
    v=os.environ.get(k)
    if not v: raise RuntimeError('Missing '+k)
    return v

def run():
    if env('APPROVED_MAILBOX_AND_DATA')!='yes': raise RuntimeError('Review mailbox authentication, privacy and data handling before enabling')
    base=env('SUPABASE_URL').rstrip('/')
    if not base.startswith('https://'): raise RuntimeError('HTTPS required')
    key=env('SUPABASE_PUBLIC_KEY')
    def post(path, payload, token=None):
        headers={'apikey':key,'Content-Type':'application/json'}
        if token: headers['Authorization']='Bearer '+token
        req=urllib.request.Request(base+path,json.dumps(payload).encode(),headers,method='POST')
        with urllib.request.urlopen(req,timeout=30) as r:
            raw=r.read()
            return json.loads(raw) if raw.strip() else None
    token=post('/auth/v1/token?grant_type=password',{'email':env('RJ_LOGIN_EMAIL'),'password':env('RJ_LOGIN_PASSWORD')})['access_token']
    department=env('RJ_DEPARTMENT_ID');agency=env('RJ_AGENCIES');zone=os.getenv('RJ_TIME_ZONE','America/New_York')
    senders={s.strip().lower() for s in env('DISPATCH_SENDERS').split(',')}
    if not senders or '' in senders: raise RuntimeError('Invalid senders')
    script=pathlib.Path(__file__).with_name('parse-pdf.mjs')
    counts={'i':0,'b':0,'e':0,'q':0}
    with imaplib.IMAP4_SSL(env('IMAP_HOST'),int(os.getenv('IMAP_PORT','993')),ssl_context=ssl.create_default_context(),timeout=30) as im:
        im.login(env('IMAP_USER'),env('IMAP_PASSWORD'))
        if im.select(env('IMAP_FOLDER'))[0]!='OK':raise RuntimeError('Cannot open approved dispatch folder')
        # Gmail label search is independent of the user's read/unread state.
        label='ReadyJake-Processed'
        im.create(label)  # harmless if it already exists; STORE below must succeed
        if any(not __import__('re').fullmatch(r'[A-Za-z0-9_.+%-]+@[A-Za-z0-9.-]+',a) for a in senders):raise RuntimeError('Invalid sender address')
        search='has:attachment filename:pdf -label:ReadyJake-Processed {'+' '.join('from:'+a for a in sorted(senders))+'}'
        status, data=im.uid('search',None,'X-GM-RAW', '"'+search+'"')
        if status!='OK':raise RuntimeError('Mailbox search failed')
        for uid in data[0].split()[:100]:
            try:
                status, meta=im.uid('fetch',uid,'(RFC822.SIZE)')
                if status!='OK':raise RuntimeError('Fetch failed')
                import re
                match=re.search(rb'RFC822.SIZE (\d+)',b' '.join(x for x in meta if isinstance(x,bytes)))
                if not match or int(match[1])>30*1024*1024:raise RuntimeError('Message too large')
                status, parts=im.uid('fetch',uid,'(BODY.PEEK[])')
                if status!='OK':raise RuntimeError('Fetch failed')
                raw=next(x[1] for x in parts if isinstance(x,tuple))
                msg=email.message_from_bytes(raw,policy=email.policy.default)
                if email.utils.parseaddr(str(msg.get('From','')))[1].lower() not in senders:raise RuntimeError('Unapproved sender')
                pdfs=[p for p in msg.walk() if p.get_content_type()=='application/pdf' or (p.get_filename() or '').lower().endswith('.pdf')]
                if not pdfs or len(pdfs)>20:raise RuntimeError('Missing or excessive PDF attachments')
                for part in pdfs:
                    content=part.get_payload(decode=True) or b''
                    if not content.startswith(b'%PDF-') or len(content)>10*1024*1024:raise RuntimeError('Invalid or oversized PDF')
                    with tempfile.TemporaryDirectory() as tmp:
                        f=pathlib.Path(tmp)/'report.pdf';f.write_bytes(content)
                        p=json.loads(subprocess.check_output(['node',str(script),str(f),agency,zone],timeout=25,stderr=subprocess.DEVNULL))
                    result=post('/rest/v1/rpc/rj_listener_import',{'d':department,'p':p},token)
                    counts['b' if result['status']=='already imported' else 'i']+=1
                    if result.get('qr')=='failed':counts['q']+=1
                    print('UID',uid.decode(),result['status'],'QR',result.get('qr'),flush=True)
                if im.uid('store',uid,'+X-GM-LABELS','(ReadyJake-Processed)')[0]!='OK':raise RuntimeError('Could not acknowledge mail')
            except Exception as ex:
                counts['e']+=1
                # Never log attachment contents, credentials or API response bodies.
                print('UID',uid.decode(),'requires review:',type(ex).__name__,getattr(ex,'code',''),file=sys.stderr,flush=True)
    post('/rest/v1/rpc/rj_listener_heartbeat',{'d':department,**counts},token)
if __name__=='__main__':
    try:run()
    except Exception as ex:print('Listener failed:',type(ex).__name__,getattr(ex,'code',''),file=sys.stderr);sys.exit(1)
