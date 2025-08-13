
// ===== Storage & State =====
const storage={key:'gol_skin_state_v1',get(){try{return JSON.parse(localStorage.getItem(this.key))||null}catch{return null}},set(v){localStorage.setItem(this.key,JSON.stringify(v))}};
const todayStr=()=>new Date().toISOString().slice(0,10);
const addDays=(d,off)=>{const x=new Date(d);x.setDate(x.getDate()+off);return x.toISOString().slice(0,10)};

const initial=()=>({date:todayStr(),period:'all',
user:{xp:0,level:1,tokens:0},levels:[{level:1,req:200},{level:2,req:300},{level:3,req:400},{level:4,req:500}],
tasks:[
  {id:'eat',name:'Eat a healthy meal',type:'times',target:1,base:50,mandatory:false,times:['morning']},
  {id:'deep',name:'Deep Work',type:'minutes',target:60,base:100,mandatory:true,times:['afternoon']},
  {id:'train',name:'Workout',type:'minutes',target:30,base:80,mandatory:true,times:['evening']},
],
log:{},settings:{rDaily:0.2,autoWeek:false,autoMonth:false}});
let state=storage.get()||initial();

// ===== UI helpers =====
const $=q=>document.querySelector(q);const $$=q=>Array.from(document.querySelectorAll(q));
function setHero(period){
  const hero=$('.hero'); const cap=$('#heroCaption');
  cap.textContent=period==='all'?'All Day':period[0].toUpperCase()+period.slice(1);
  hero.style.backgroundImage= period==='morning' ? 'linear-gradient(0deg,#1a1f26,#f5d27a)'
    : period==='afternoon' ? 'linear-gradient(0deg,#1a1f26,#ffc04d)'
    : period==='evening' ? 'linear-gradient(0deg,#1a1f26,#6a7cff)'
    : 'linear-gradient(0deg,#1a1f26,#272d36)';
}
function weekBar(){
  const wrap=$('#weekBar');wrap.innerHTML='';
  // show current day centered with +-3 days
  const base=new Date(state.date);for(let i=-3;i<=3;i++){const d=new Date(base);d.setDate(d.getDate()+i);const ds=d.toISOString().slice(5,10);
    const div=document.createElement('div');div.className='day'+(d.toDateString()===new Date(state.date).toDateString()?' active':'');
    div.textContent=ds.replace('-', '/');div.addEventListener('click',()=>{state.date=d.toISOString().slice(0,10);render();save()});wrap.appendChild(div);
  }
}

// ===== Points =====
function computePoints(task,progress){ // simple: if reached target -> base, else proportional
  if(task.type==='times'){ return progress>=task.target ? task.base : 0; }
  const ratio=Math.min(1, (progress||0)/(task.target||1)); return Math.round(task.base*ratio);
}

// ===== Render Today =====
function renderTasks(){
  const list=$('#taskList');list.innerHTML='';
  const p=state.period; const date=state.date;
  const day=state.log[date]||{};
  const filtered=state.tasks.filter(t=> p==='all' || (t.times||[]).includes(p));
  filtered.forEach(t=>{
    const rec=day[t.id]||{progress:0,status:'pending'};
    const card=document.createElement('div');card.className='card';card.dataset.id=t.id;
    const meta= t.type==='times' ? `${rec.progress||0}/${t.target} times`
            : t.type==='minutes' ? `${rec.progress||0}/${t.target} min`
            : `${rec.progress||0}/${t.target} h`;
    card.innerHTML=`
      <div class="taskRow">
        <div>
          <div class="taskTitle">${t.name}</div>
          <div class="taskMeta">${(t.times||[]).join(' / ')||'anytime'} • <span class="badge">${t.type}</span></div>
        </div>
        <div class="progress">${meta}</div>
      </div>
      <div class="taskActions">
        <div class="pill done">Done</div>
        <div class="pill skip">Skip</div>
      </div>
    `;
    // Swipe logic
    let startX=0, dx=0; card.style.transition='transform .15s ease';
    card.addEventListener('touchstart',e=>{startX=e.touches[0].clientX; card.style.transition='none'});
    card.addEventListener('touchmove',e=>{dx=e.touches[0].clientX-startX; card.style.transform=`translateX(${dx}px)`});
    card.addEventListener('touchend',()=>{
      card.style.transition='transform .15s ease';
      if(dx>80){ markTask(t.id,'done'); } else if(dx<-80){ markTask(t.id,'skip'); } else { card.style.transform='translateX(0)' }
      dx=0;
    });
    // Tap increments progress
    card.addEventListener('click',()=>{
      const d=state.log[date]||{}; const r=d[t.id]||{progress:0,status:'pending'};
      if(r.status==='done'){ // undo to pending
        r.status='pending'; r.progress=0;
      }else{
        if(t.type==='times'){r.progress=(r.progress||0)+1;}
        else if(t.type==='minutes'){r.progress=(r.progress||0)+5;}
        else {r.progress=+( (r.progress||0)+0.5 ).toFixed(1);}
        if(computePoints(t,r.progress)>=t.base){r.status='done'}
      }
      d[t.id]=r; state.log[date]=d; save(); render();
    });
    // long press for edit
    let pressTimer; card.addEventListener('touchstart',()=>{pressTimer=setTimeout(()=>openTaskModal(t),450)});
    card.addEventListener('touchend',()=>clearTimeout(pressTimer));
    list.appendChild(card);
  });
}

function markTask(id, action){
  const date=state.date;const d=state.log[date]||{};const t=state.tasks.find(x=>x.id===id);const r=d[id]||{progress:0,status:'pending'};
  if(action==='done'){ r.status='done'; r.progress=t.target; state.user.xp += computePoints(t,r.progress); state.user.tokens+=1; }
  else if(action==='skip'){ r.status='skip'; }
  d[id]=r; state.log[date]=d; save(); render();
}

// ===== Modal Add/Edit =====
let editingId=null;
function openTaskModal(task){
  editingId=task?.id||null;
  $('#taskModalTitle').textContent=editingId?'Edit Task':'Add Task';
  $('#tName').value=task?.name||''; $('#tType').value=task?.type||'times'; $('#tTarget').value=task?.target||1;
  $('#tBase').value=task?.base||50; $('#tMandatory').checked=!!task?.mandatory;
  $('#timeMorning').checked=(task?.times||[]).includes('morning');
  $('#timeAfternoon').checked=(task?.times||[]).includes('afternoon');
  $('#timeEvening').checked=(task?.times||[]).includes('evening');
  $('#taskModal').style.display='flex';
}
$('#addBtn').addEventListener('click',()=>openTaskModal(null));
$('#cancelTaskBtn').addEventListener('click',()=>$('#taskModal').style.display='none');
$('#saveTaskBtn').addEventListener('click',()=>{
  const t={
    id: editingId || ('t_'+Date.now()),
    name: $('#tName').value.trim()||'Untitled',
    type: $('#tType').value,
    target: parseFloat($('#tTarget').value||1),
    base: parseInt($('#tBase').value||50,10),
    mandatory: $('#tMandatory').checked,
    times: ['morning','afternoon','evening'].filter(x=>$('#time'+x[0].toUpperCase()+x.slice(1)).checked)
  };
  if(editingId){
    const i=state.tasks.findIndex(x=>x.id===editingId); if(i>=0) state.tasks[i]=t;
  }else state.tasks.push(t);
  $('#taskModal').style.display='none'; save(); render();
});

// ===== Tabs & Drawer =====
$('#openMenu').addEventListener('click',()=>$('#drawer').style.display='block');
$('#closeDrawer').addEventListener('click',()=>$('#drawer').style.display='none');
$$('.menuItem[data-open]').forEach(m=>m.addEventListener('click',()=>{alert(m.dataset.open+' opened!');}));
$$('.bottomTabs .tab').forEach(t=>t.addEventListener('click',()=>{
  $$('.bottomTabs .tab').forEach(x=>x.classList.remove('active')); t.classList.add('active');
  alert('Switched to '+t.dataset.view+' (demo — Today is fully functional)');
}));
$('#openSettings').addEventListener('click',()=>alert('Settings opened (demo switchers in Profile soon).'));

// ===== Period filter =====
$$('.segment .seg').forEach(seg=>seg.addEventListener('click',()=>{
  $$('.segment .seg').forEach(x=>x.classList.remove('active')); seg.classList.add('active');
  state.period=seg.dataset.period; setHero(state.period); renderTasks(); storage.set(state);
}));

// ===== Render =====
function render(){weekBar(); setHero(state.period); renderTasks();}
function save(){storage.set(state)}
render();
