const $=id=>document.getElementById(id);
const pkg=$('package');
const queryPackage=new URLSearchParams(location.search).get('package');
if(queryPackage==='launch')pkg.value='launch';
function update(){const launch=pkg.value==='launch';$('item').textContent=launch?'App setup':'Mentorship';$('desc').textContent=launch?'App package with one-on-one AdMob account setup, app addition, ad unit configuration and ad integration guidance.':'Lifetime course access, ebook and personal coaching.';$('total').textContent=launch?'$50 (UGX 191,400)':'$9.99 (UGX 38,200)';}
update();pkg.addEventListener('change',update);
$('continue').addEventListener('click',async()=>{
 const button=$('continue'),status=$('checkoutStatus');status.textContent='';
 const name=$('customerName').value.trim(),phone=$('customerPhone').value.trim(),email=$('customerEmail').value.trim();
 if(name.length<2){status.textContent='Please enter your name.';$('customerName').focus();return;}
 if(!/^\+?[0-9\s()-]{9,18}$/.test(phone)){status.textContent='Please enter a valid WhatsApp phone number.';$('customerPhone').focus();return;}
 if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){status.textContent='Please enter a valid email address.';$('customerEmail').focus();return;}
 button.disabled=true;button.textContent='Preparing secure checkout…';
 try{const response=await fetch('/api/checkout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({package:pkg.value,name,phone,email})});const data=await response.json();if(!response.ok)throw new Error(data.error||'Unable to start checkout.');if(!data.link||!['https://nardopay.com','https://www.nardopay.com'].includes(new URL(data.link).origin))throw new Error('The payment provider returned an invalid checkout link.');location.href=data.link;}catch(error){status.textContent=error.message||'Something went wrong. Please try again.';button.disabled=false;button.textContent='Try again';}
});
