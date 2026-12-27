const express=require('express'),fs=require('fs'),crypto=require('crypto'),path=require('path'),{DatabaseSync}=require('node:sqlite');
const app=express(),tls=process.env.SSL_KEY;
const server=tls?require('https').createServer({key:fs.readFileSync(tls),cert:fs.readFileSync(process.env.SSL_CERT)},app):require('http').createServer(app);
const db=new DatabaseSync(path.join(__dirname,'data.db'));
db.exec('CREATE TABLE IF NOT EXISTS users(name TEXT PRIMARY KEY,salt BLOB,hash BLOB,bio TEXT DEFAULT "");CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,name TEXT,expires INTEGER)'.replace('""',"''"));
const all=(s,...a)=>db.prepare(s).all(...a),get=(s,...a)=>db.prepare(s).get(...a),run=(s,...a)=>db.prepare(s).run(...a);
app.use(express.json({limit:'100kb'}));
app.use(express.static(path.join(__dirname,'public')));
const hash=(p,s)=>crypto.scryptSync(p,s,32),tries=new Map();
app.post('/api/:mode(register|login)',(q,r)=>{
  const now=Date.now();let t=tries.get(q.ip);if(!t||now>t.until)tries.set(q.ip,t={n:0,until:now+6e4});
  if(++t.n>20)return r.status(429).json({error:'Too many attempts. Wait a minute.'});
  const name=String(q.body.name||'').trim().toLowerCase(),pass=String(q.body.pass||'');
  if(!/^[a-z0-9_]{3,20}$/.test(name)||pass.length<6)return r.status(400).json({error:'Name: 3-20 letters or numbers. Password: 6+ characters.'});
  const u=get('SELECT * FROM users WHERE name=?',name);
  if(q.params.mode==='register'){
    if(u)return r.status(409).json({error:'That name is taken.'});
    const salt=crypto.randomBytes(16);run('INSERT INTO users(name,salt,hash) VALUES(?,?,?)',name,salt,hash(pass,salt));
  }else if(!u||!crypto.timingSafeEqual(u.hash,hash(pass,u.salt)))return r.status(401).json({error:'Wrong name or password.'});
  const token=crypto.randomUUID();run('INSERT INTO sessions VALUES(?,?,?)',token,name,now+864e5);r.json({token,name});
});
const who=t=>get('SELECT name FROM sessions WHERE token=? AND expires>?',String(t),Date.now())?.name;
const auth=(q,r,next)=>{q.user=who(q.headers.authorization);q.user?next():r.status(401).json({error:'Please log in.'})};
const text=(v,max=500)=>String(v||'').trim().slice(0,max);
const fail=(r,error,code=400)=>r.status(code).json({error});
const start=()=>server.listen(process.env.PORT||3000,()=>console.log((tls?'https':'http')+'://localhost:'+(process.env.PORT||3000)));
module.exports={app,server,db,all,get,run,who,auth,text,fail,start};
