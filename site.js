// International digits only, e.g. 256 followed by your number (omit leading 0).
const WHATSAPP_NUMBER = '';
const menu=document.querySelector('#menu'), toggle=document.querySelector('#toggle');
toggle.onclick=()=>{menu.hidden=!menu.hidden;toggle.setAttribute('aria-expanded',String(!menu.hidden))};
document.addEventListener('click',e=>{if(!menu.contains(e.target)&&!toggle.contains(e.target)){menu.hidden=true;toggle.setAttribute('aria-expanded','false')}});
function contact(msg){if(!WHATSAPP_NUMBER){alert('Contact number not configured. Set WHATSAPP_NUMBER in site.js.');return;}location.href='https://wa.me/'+WHATSAPP_NUMBER+'?text='+encodeURIComponent(msg)}
document.querySelectorAll('[data-contact]').forEach(a=>a.onclick=e=>{e.preventDefault();contact('Hello AdMob Giants, I am interested in '+a.dataset.contact+'. Please share payment details.')});
const pay=document.querySelector('#pay');if(pay)pay.onclick=()=>contact('Hello, please send payment instructions for '+document.querySelector('#package').value);

const auth=document.querySelector('#auth');if(auth){auth.onsubmit=async e=>{e.preventDefault();const mode=document.querySelector('#submit')?.value||e.submitter?.value||'login';const status=document.querySelector('#status');try{const r=await fetch('/api/'+mode,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone:document.querySelector('#phone').value,password:document.querySelector('#password').value})});const d=await r.json();if(!r.ok)throw Error(d.error);if(mode==='login')location.href='/member';else status.textContent='Registration received. Your account needs administrator approval before login.'}catch(err){status.textContent=err.message||'Unable to connect.'}}}
