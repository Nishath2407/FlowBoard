const {app,server,db,all,get,run,who,auth,text,fail,start}=require('./core');
db.exec(`CREATE TABLE IF NOT EXISTS projects(id INTEGER PRIMARY KEY,name TEXT);
CREATE TABLE IF NOT EXISTS members(project INTEGER,user TEXT,PRIMARY KEY(project,user));
CREATE TABLE IF NOT EXISTS tasks(id INTEGER PRIMARY KEY,project INTEGER,title TEXT,who TEXT,status INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS comments(id INTEGER PRIMARY KEY,task INTEGER,user TEXT,body TEXT)`);
for(const c of ['due TEXT','priority INTEGER DEFAULT 1','done_at INTEGER','done_by TEXT'])try{db.exec('ALTER TABLE tasks ADD COLUMN '+c)}catch{}
db.exec('CREATE TABLE IF NOT EXISTS activity(id INTEGER PRIMARY KEY,project INTEGER,user TEXT,text TEXT,at INTEGER)');
const log=(p,u,t)=>run('INSERT INTO activity(project,user,text,at) VALUES(?,?,?,?)',p,u,t,Date.now());
const day=v=>/^\d{4}-\d\d-\d\d$/.test(v)?v:null;
app.get('/api/activity',auth,(q,r)=>r.json({
  recent:all('SELECT a.user,a.text,a.at FROM activity a JOIN members m ON m.project=a.project WHERE m.user=? ORDER BY a.id DESC LIMIT 12',q.user),
  mine:all('SELECT at FROM activity WHERE user=?',q.user).map(a=>a.at),
  team:!!get('SELECT 1 FROM activity a WHERE a.user=? AND (SELECT COUNT(*) FROM members WHERE project=a.project)>1',q.user)}));
const io=new (require('socket.io').Server)(server);
io.use((s,next)=>{s.user=who(s.handshake.auth.token);next(s.user?undefined:Error('auth'))});
io.on('connection',s=>s.join('u:'+s.user));
const members=p=>all('SELECT user FROM members WHERE project=?',p).map(m=>m.user);
const sync=p=>members(p).forEach(m=>io.to('u:'+m).emit('changed'));
const note=(to,by,msg)=>to&&to!==by&&io.to('u:'+to).emit('note',msg);
const access=(q,r,next)=>{q.pid=Number(q.params.pid);members(q.pid).includes(q.user)?next():fail(r,'Project not found.',404)};
const task=(q,r,next)=>{q.t=get('SELECT * FROM tasks WHERE id=? AND project=?',Number(q.params.tid),q.pid);q.t?next():fail(r,'Task not found.',404)};
app.get('/api/projects',auth,(q,r)=>r.json(all('SELECT p.* FROM projects p JOIN members m ON m.project=p.id WHERE m.user=?',q.user).map(p=>({...p,members:members(p.id),tasks:all('SELECT * FROM tasks WHERE project=?',p.id).map(t=>({...t,comments:all('SELECT user,body FROM comments WHERE task=?',t.id)}))}))));
app.post('/api/projects',auth,(q,r)=>{const name=text(q.body.name,60);if(!name)return fail(r,'Name the project.');const id=Number(run('INSERT INTO projects(name) VALUES(?)',name).lastInsertRowid);run('INSERT INTO members VALUES(?,?)',id,q.user);sync(id);r.json({id})});
app.post('/api/projects/:pid/members',auth,access,(q,r)=>{const m=text(q.body.name,20).toLowerCase();if(!get('SELECT 1 FROM users WHERE name=?',m))return fail(r,'No user with that name.',404);run('INSERT OR IGNORE INTO members VALUES(?,?)',q.pid,m);note(m,q.user,q.user+' added you to a project');sync(q.pid);r.json({})});
app.post('/api/projects/:pid/tasks',auth,access,(q,r)=>{const title=text(q.body.title,120),to=members(q.pid).includes(q.body.who)?q.body.who:'';if(!title)return fail(r,'Name the task.');run('INSERT INTO tasks(project,title,who,due,priority) VALUES(?,?,?,?,?)',q.pid,title,to,day(q.body.due),[0,1,2].includes(q.body.priority)?q.body.priority:1);log(q.pid,q.user,'added '+title);note(to,q.user,q.user+' assigned you: '+title);sync(q.pid);r.json({})});
app.patch('/api/projects/:pid/tasks/:tid',auth,access,task,(q,r)=>{const b=q.body,id=q.t.id;
if([0,1,2].includes(b.status)&&b.status!==q.t.status){const d=b.status===2;run('UPDATE tasks SET status=?,done_at=?,done_by=? WHERE id=?',b.status,d?Date.now():null,d?q.user:null,id);log(q.pid,q.user,(d?'completed ':'moved ')+q.t.title)}
if([0,1,2].includes(b.priority))run('UPDATE tasks SET priority=? WHERE id=?',b.priority,id);
if(b.due!==undefined)run('UPDATE tasks SET due=? WHERE id=?',day(b.due),id);sync(q.pid);r.json({})});
app.post('/api/projects/:pid/tasks/:tid/comments',auth,access,task,(q,r)=>{const body=text(q.body.body);if(body){run('INSERT INTO comments(task,user,body) VALUES(?,?,?)',q.t.id,q.user,body);log(q.pid,q.user,'commented on '+q.t.title);note(q.t.who,q.user,q.user+' commented on: '+q.t.title)}sync(q.pid);r.json({})});
start();
