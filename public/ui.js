const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
let token='',me='';
function toast(m){const t=document.createElement('div');t.className='toast';t.textContent=m;document.body.append(t);setTimeout(()=>t.remove(),3000)}
async function api(url,body,method){
  const r=await fetch('/api/'+url,{method:method||(body?'POST':'GET'),headers:{'Content-Type':'application/json',Authorization:token},body:body&&JSON.stringify(body)});
  const d=await r.json();if(!r.ok){toast(d.error);throw Error(d.error)}return d}
function login(done){
  const d=document.createElement('dialog');d.oncancel=e=>e.preventDefault();
  d.innerHTML='<h2>Welcome</h2><input id=un placeholder="Username"><input id=pw type=password placeholder="Password"><button value=login>Log in</button> <button class=ghost value=register>Create account</button>';
  d.querySelectorAll('button').forEach(b=>b.onclick=async()=>{const x=await api(b.value,{name:$('#un').value,pass:$('#pw').value});token=x.token;me=x.name;d.remove();done()});
  document.body.append(d);d.showModal()}
