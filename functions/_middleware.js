const enc=new TextEncoder();
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const rand=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const hash=async s=>hex(await crypto.subtle.digest('SHA-256',enc.encode(s)));
async function pw(p,s){const k=await crypto.subtle.importKey('raw',enc.encode(p),'PBKDF2',false,['deriveBits']);return hex(await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode(s),iterations:100000,hash:'SHA-256'},k,256))}
const json=(v,status=200,headers={})=>Response.json(v,{status,headers:{'Cache-Control':'no-store',...headers}});
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export async function onRequest(ctx){const {request:r,env,next}=ctx;const u=new URL(r.url),path=u.pathname;const db=env.DB;
if(path==='/style.css'||path==='/site.js')return next();
if(!db){if(path==='/'||path.endsWith('.html')||path.endsWith('.css')||path.endsWith('.js')||['/login','/starter','/master','/launch','/payment','/about','/day1','/day2','/day3','/index'].includes(path))return next();return json({error:'Configure the DB binding and schema first.'},503)}
const token=(r.headers.get('Cookie')||'').match(/(?:^|; )session=([a-f0-9]{64})/);let user=null;if(token){user=await db.prepare('SELECT u.* FROM users u JOIN sessions s ON s.phone=u.phone WHERE s.token=? AND s.expires>? AND u.approved=1').bind(await hash(token[1]),Date.now()).first()}
if(path==='/api/nardo-webhook'){
if(r.method!=='POST'||!env.NARDOPAY_WEBHOOK_SECRET)return json({error:'Unavailable'},503);
const raw=await r.arrayBuffer();if(raw.byteLength>65536)return json({error:'Too large'},413);
const sig=r.headers.get('X-NardoPay-Signature')||'';if(!/^[a-f0-9]{64}$/i.test(sig))return json({error:'Invalid signature'},403);
const key=await crypto.subtle.importKey('raw',enc.encode(env.NARDOPAY_WEBHOOK_SECRET),{name:'HMAC',hash:'SHA-256'},false,['verify']);
if(!await crypto.subtle.verify('HMAC',key,Uint8Array.from(sig.match(/../g),x=>parseInt(x,16)),raw))return json({error:'Invalid signature'},403);
let e;try{e=JSON.parse(new TextDecoder().decode(raw))}catch{return json({error:'Invalid JSON'},400)}
if(e.event!=='payment.completed'||e.status!=='completed')return json({ok:true});
if(e.livemode!==true||!e.transaction_id)return json({error:'Not a live payment'},400);
const o=await db.prepare('SELECT * FROM orders WHERE id=?').bind(e.client_reference_id||'').first();
if(!o||e.customer_id!==o.phone||e.checkout_session_id!==o.session_id||Number(e.amount)!==o.amount||e.currency!=='UGX')return json({error:'Order mismatch'},400);
if(o.status==='paid')return json({ok:true});
if(!['master','launch'].includes(o.package))return json({error:'Invalid package'},400);
await db.batch([db.prepare("UPDATE orders SET status='paid',transaction_id=? WHERE id=? AND status='pending'").bind(e.transaction_id,o.id),db.prepare('UPDATE users SET '+o.package+'=1 WHERE phone=? AND EXISTS (SELECT 1 FROM orders WHERE id=? AND status=\'paid\' AND transaction_id=?)').bind(o.phone,o.id,e.transaction_id)]);return json({ok:true});
}
if(path.startsWith('/api/')){if(r.method!=='POST')return json({error:'POST required'},405);if(r.headers.get('Origin')!==u.origin)return json({error:'Invalid origin'},403);let b;try{b=await r.json()}catch{return json({error:'Invalid request'},400)}
if(path==='/api/admin'){if(!env.ADMIN_KEY||r.headers.get('Authorization')!=='Bearer '+env.ADMIN_KEY)return json({error:'Forbidden'},403);if(!(/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(b.phone||'')||/^\d{9,15}$/.test(b.phone||'')))return json({error:'Invalid phone'},400);if(b.action==='approve')await db.prepare('UPDATE users SET approved=1 WHERE phone=?').bind(b.phone).run();else if(['master','launch'].includes(b.action))await db.prepare('UPDATE users SET '+b.action+'=1 WHERE phone=? AND approved=1').bind(b.phone).run();else return json({error:'Invalid action'},400);return json({ok:true})}
if(path==='/api/checkout'){
if(!user)return json({error:'Sign in first.'},401);
const plan=b.package;if(!['master','launch'].includes(plan))return json({error:'Invalid package'},400);
if(user[plan])return json({error:'You already have this package.'},409);
const code=plan==='master'?env.NARDO_MASTER_CODE:env.NARDO_LAUNCH_CODE;
if(!user.phone.includes('@'))return json({error:'Please sign in with an email account for checkout.'},400);
if(!env.NARDOPAY_API_KEY||!env.NARDOPAY_WEBHOOK_SECRET||!code)return json({error:'Payment setup is not complete.'},503);
const amount=plan==='master'?15000:150000;const id=rand();
await db.prepare('INSERT INTO orders(id,phone,package,amount,status) VALUES(?,?,?,?,?)').bind(id,user.phone,plan,amount,'pending').run();
const res=await fetch('https://mczqwqsvumfsneoknlep.supabase.co/functions/v1/create-checkout-session',{method:'POST',headers:{Authorization:'Bearer '+env.NARDOPAY_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({link_code:code,customer:{email:user.phone},client_reference_id:id,customer_id:user.phone,metadata:{order_id:id},success_url:u.origin+'/member',cancel_url:u.origin+'/payment?package='+plan})});
if(!res.ok)return json({error:'Could not start checkout. Please try later.'},502);
const session=await res.json();if(!session.id||!session.url||new URL(session.url).origin!=='https://nardopay.com')return json({error:'Invalid checkout response'},502);
await db.prepare('UPDATE orders SET session_id=? WHERE id=?').bind(session.id,id).run();return json({url:session.url});
}
if(path==='/api/logout'){if(token)await db.prepare('DELETE FROM sessions WHERE token=?').bind(await hash(token[1])).run();return json({ok:true},200,{'Set-Cookie':'session=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Strict'})}
const phone=String(b.phone||'').trim().toLowerCase().replace(/^\+?[\d\s-]+$/,v=>v.replace(/[+\s-]/g,'')),pass=String(b.password||'');if(!(/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(phone)||/^\d{9,15}$/.test(phone))||pass.length<8||pass.length>128)return json({error:'Enter a valid email or international number and a password of 8–128 characters.'},400);
if(path==='/api/register'){const salt=rand();try{await db.prepare('INSERT INTO users(phone,salt,pass,approved) VALUES(?,?,?,1)').bind(phone,salt,await pw(pass,salt)).run()}catch{return json({error:'Number already registered or registration unavailable.'},409)}return json({ok:true})}
if(path==='/api/login'){const a=await db.prepare('SELECT * FROM users WHERE phone=?').bind(phone).first();if(!a||await pw(pass,a.salt)!==a.pass)return json({error:'Incorrect email, number or password.'},401);if(!a.approved)return json({error:'Your account is awaiting approval.'},403);const t=rand();await db.prepare('INSERT INTO sessions(token,phone,expires) VALUES(?,?,?)').bind(await hash(t),phone,Date.now()+86400000*7).run();return json({ok:true},200,{'Set-Cookie':`session=${t}; Path=/; Max-Age=604800; Secure; HttpOnly; SameSite=Strict`})}return json({error:'Not found'},404)}
if(path==='/'||path.endsWith('.html')||['/login','/starter','/master','/launch','/payment','/about','/day1','/day2','/day3','/index'].includes(path)||path.endsWith('.js'))return next();if(!user)return Response.redirect(u.origin+'/login.html',302);
if(path==='/member'){const html=`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"><main><a class="button" href="/index.html">Home</a><h1>My course</h1>${user.master?'<h2>Master Course</h2><p>Your lifetime access is active. Contact your coach for your ebook and WhatsApp class.</p>':'<p>Master access is not active. <a href="/payment.html">Payment options</a></p>'}${user.launch?'<h2>App Launch</h2><p>Your package is active. Contact your coach to arrange setup.</p>':''}<p><a href="/starter.html">Free lessons</a></p><button id="logout">Log out</button></main><script>document.getElementById('logout').onclick=async()=>{await fetch('/api/logout',{method:'POST'});location.href='/login.html'}</script>`;return new Response(html,{headers:{'Content-Type':'text/html','Cache-Control':'no-store'}})}return next()}
