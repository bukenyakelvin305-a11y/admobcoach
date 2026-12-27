const WHATSAPP_NUMBER = '256741169506';
const menu=document.querySelector('#menu'),toggle=document.querySelector('#toggle');
if(toggle&&menu){toggle.onclick=()=>{menu.hidden=!menu.hidden;toggle.setAttribute('aria-expanded',String(!menu.hidden))};document.addEventListener('click',e=>{if(!menu.contains(e.target)&&!toggle.contains(e.target)){menu.hidden=true;toggle.setAttribute('aria-expanded','false')}})}
function contact(msg){if(!WHATSAPP_NUMBER){alert('Contact number not configured.');return;}location.href='https://wa.me/'+WHATSAPP_NUMBER+'?text='+encodeURIComponent(msg)}
document.querySelectorAll('[data-contact]').forEach(a=>a.onclick=e=>{e.preventDefault();contact('Hello AdMob Giants, I am interested in '+a.dataset.contact+'. Please share more details.')});
const auth=document.querySelector('#auth');
if(auth){
 let mode='login';
 const title=document.querySelector('#authTitle'),intro=document.querySelector('#authIntro'),fields=document.querySelector('#registerFields'),submit=document.querySelector('#submitAuth'),switchText=document.querySelector('#switchText'),switchButton=document.querySelector('#switchMode'),status=document.querySelector('#status');
 function setMode(next){mode=next;const registering=mode==='register';title.textContent=registering?'Create your account':'Welcome back';intro.textContent=registering?'Register once to access your learning account and purchases.':'Sign in to access your account and purchases.';fields.hidden=!registering;document.querySelector('#name').required=registering;document.querySelector('#email').required=registering;document.querySelector('#password').autocomplete=registering?'new-password':'current-password';submit.textContent=registering?'Create account':'Sign in';switchText.textContent=registering?'Already registered?':'New here?';switchButton.textContent=registering?'Sign in':'Create an account';status.textContent=''}
 switchButton?.addEventListener('click',()=>setMode(mode==='login'?'register':'login'));
 auth.addEventListener('submit',async e=>{
  e.preventDefault();submit.disabled=true;status.textContent=mode==='register'?'Creating your account…':'Signing in…';
  const body={phone:document.querySelector('#phone').value,password:document.querySelector('#password').value};
  if(mode==='register'){body.name=document.querySelector('#name').value;body.email=document.querySelector('#email').value}
  try{
   const response=await fetch('/api/'+(mode==='register'?'register':'login'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
   const data=await response.json();if(!response.ok)throw new Error(data.error||'Unable to continue.');
   const next=new URLSearchParams(location.search).get('next');
   location.href=next&&next.startsWith('/')&&!next.startsWith('//')?next:'/member';
  }catch(error){status.textContent=error.message||'Unable to connect. Please try again.';submit.disabled=false}
 });
 const next=new URLSearchParams(location.search).get('next');
 if(next&&next.startsWith('/payment.html'))setMode('register');
}

// Add a consistent customer-support route without exposing payment credentials.
document.querySelectorAll('footer').forEach(footer=>{if(!footer.querySelector('[data-whatsapp-support]')){const link=document.createElement('a');link.href='https://wa.me/'+WHATSAPP_NUMBER+'?text='+encodeURIComponent('Hello AdMob Giants, I need assistance.');link.target='_blank';link.rel='noopener';link.textContent='WhatsApp support';link.dataset.whatsappSupport='true';link.style.marginLeft='10px';footer.append(' · ',link)}});
