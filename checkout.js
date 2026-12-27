const $=id=>document.getElementById(id);
const pkg=$('package');
const queryPackage=new URLSearchParams(location.search).get('package');
if(queryPackage==='launch')pkg.value='launch';
function update(){
 const launch=pkg.value==='launch';
 $('item').textContent=launch?'App Launch Package':'Master Course';
 $('desc').textContent=launch?'App setup and launch support package.':'Lifetime course access, ebook and personal coaching.';
 $('total').textContent=launch?'UGX 150,000':'UGX 15,000';
}
update();pkg.addEventListener('change',update);
$('continue').addEventListener('click',async()=>{
 const button=$('continue'),status=$('checkoutStatus');
 button.disabled=true;button.textContent='Preparing secure checkout…';status.textContent='';
 try{
  const response=await fetch('/api/checkout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({package:pkg.value})});
  const data=await response.json();
  if(!response.ok)throw new Error(data.error||'Unable to start checkout.');
  if(!data.link||!new URL(data.link).origin==='https://nardopay.com' || new URL(data.link).origin==='https://www.nardopay.com')throw new Error('The payment provider returned an invalid checkout link.');
  location.href=data.link;
 }catch(error){
  status.textContent=error.message||'Something went wrong. Please try again.';
  if(responseNeedsLogin(status.textContent))setTimeout(()=>location.href='/login.html?next='+encodeURIComponent('/payment.html?package='+pkg.value),1300);
  button.disabled=false;button.textContent='Try again';
 }
});
function responseNeedsLogin(message){return /sign in|log in/i.test(message)}
