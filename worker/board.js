const chart = document.querySelector('#chart');
const summary = document.querySelector('#summary');
const query = document.querySelector('#query');
const refresh = document.querySelector('#refresh');
const details = document.querySelector('#details');
const taskList = document.querySelector('#task-list');
const taskGroups = [
  {id:'iu',label:'重要 · 紧急',i:75,u:75},
  {id:'i',label:'重要 · 不紧急',i:75,u:25},
  {id:'u',label:'低重要 · 紧急',i:25,u:75},
  {id:'low',label:'低重要 · 不紧急',i:25,u:25},
];
for(const [id,from,to] of [['importance-swatch',priorityColor(0,100),priorityColor(100,100)],['urgency-swatch',priorityColor(75,0),priorityColor(75,100)]]){
  const swatch=document.querySelector('#'+id); swatch.style.setProperty('--legend-from',from);swatch.style.setProperty('--legend-to',to);
}
let tasks = null;
let total = 0;
let popup = null;
let closeTimer;

function make(tag, label = '', className) {
  const node = document.createElement(tag);
  node.textContent = label;
  if (className) node.className = className;
  return node;
}
function dateLabel(date) {
  return Number(date.slice(5,7)) + '/' + Number(date.slice(8,10));
}
function matchingTasks() {
  const tokens = query.value.toLowerCase().trim().split(/\s+/u).filter(Boolean);
  return (tasks || []).filter(item => {
    const text = [item.title,item.project,item.notes,item.blocker,item.confirmed_date,item.suggested_date].join(' ').toLowerCase();
    return tokens.every(term => text.includes(term));
  });
}

function pointFor(item, compact = false) {
  const button = make('button', '', 'point');
  button.type = 'button';
  button.dataset.id = item.id;
  button.dataset.waiting = item.status === 'waiting';
  const p = priorityOf(item);
  button.dataset.priority = priorityGroup(p.importance,p.urgency);
  button.style.setProperty('--accent',priorityColor(p.importance,p.urgency));
  button.dataset.importance = String(p.importance);
  button.dataset.urgency = String(p.urgency);
  button.setAttribute('aria-label',item.title+'，重要度 '+p.importance+'，紧急度 '+p.urgency);
  button.setAttribute('aria-expanded','false');
  const dot = make('span', '', 'dot');
  dot.setAttribute('aria-hidden','true');
  const mark = make('span', '', 'mark');
  mark.append(make('span', compact ? compactTaskLabel(item) : item.title, 'mark-name'));
  if (!compact) {
  const dates = make('span', '', 'mark-dates');
  dates.append(make('span','I '+p.importance+' · U '+p.urgency,'priority-score'));
  if (item.suggested_date) dates.append(make('span', '建议 ' + dateLabel(item.suggested_date), 'suggested'));
  if (item.confirmed_date) dates.append(make('span', '截止 ' + dateLabel(item.confirmed_date)));
  if (dates.childElementCount) mark.append(dates);
  }
  button.append(dot,mark);
  button.addEventListener('pointerenter', event => {
    clearTimeout(closeTimer);
    if (event.pointerType !== 'touch' && !popup?.pinned) showDetails(item,button,false);
  });
  button.addEventListener('pointerleave', deferClose);
  button.addEventListener('focus', () => {
    if (!popup?.pinned) showDetails(item,button,false);
  });
  button.addEventListener('blur', deferClose);
  button.addEventListener('click', event => {
    if (popup?.pinned && popup.id === item.id) {
      hideDetails();
      return;
    }
    showDetails(item,button,true);
    if (event.detail === 0) details.querySelector('.close')?.focus();
  });
  return button;
}
function render(focusId) {
  const previouslyPinned = popup?.pinned ? popup.id : null;
  hideDetails();
  const visible = matchingTasks();
  if (tasks) {
    summary.textContent = !query.value.trim() && total > tasks.length
      ? '显示 ' + tasks.length + ' / ' + total + ' 项'
      : visible.length + ' 项待办';
  }
  const plot = make('div','','plot');
  plot.style.setProperty('--palette-important',colorCss(priorityPalette.high));
  plot.style.setProperty('--palette-low',colorCss(priorityPalette.low));
  plot.style.setProperty('--palette-neutral',priorityPalette.neutral.join(', '));
  plot.style.setProperty('--palette-muted',String(1-priorityPalette.minimumSaturation));
  for (const value of [0,25,50,75,100]) {
    const x = make('span',String(value),'tick x'); x.style.left=value+'%';
    const y = make('span',String(value),'tick y'); y.style.top=(100-value)+'%';
    plot.append(x,y);
  }
  const corners = [['重要 · 不紧急','8px','8px'],['重要 · 紧急','8px',null],['低重要 · 不紧急',null,'8px'],['低重要 · 紧急',null,null]];
  for (const [label,top,left] of corners) {
    const corner = make('span',label,'corner');
    if(top) corner.style.top=top; else corner.style.bottom='8px';
    if(left) corner.style.left=left; else corner.style.right='8px';
    plot.append(corner);
  }
  let selected;
  let focusTarget;
  const ordered = visible.slice().sort((a,b)=>{const x=priorityOf(a),y=priorityOf(b);return y.importance+y.urgency-x.importance-x.urgency;});
  const groups=Object.fromEntries(taskGroups.map(g=>[g.id,[]]));
  for (const item of ordered) {
    const p = priorityOf(item);
    const point = pointFor(item,true);
    point.style.left = p.urgency+'%'; point.style.top = (100-p.importance)+'%';
    plot.append(point);
    const row=pointFor(item); groups[priorityGroup(p.importance,p.urgency)].push(row);
    if (item.id === previouslyPinned) selected = {item,point:row};
    if (item.id === focusId) focusTarget = row;
  }
  chart.replaceChildren(plot);
  taskList.replaceChildren(...taskGroups.map(g=>{
    const section=make('section','','task-group');section.dataset.priority=g.id;
    section.style.setProperty('--group-accent',priorityColor(g.i,g.u));
    const heading=make('h3',g.label);heading.append(make('span',String(groups[g.id].length),'group-count'));
    const items=make('div','','group-items');items.append(...(groups[g.id].length?groups[g.id]:[make('p','暂无待办','group-empty')]));
    section.append(heading,items);return section;
  }));
  syncAxes();
  if (selected) showDetails(selected.item,selected.point,true);
  if (focusId) (focusTarget || refresh).focus();
}
function syncAxes() {
  const plot=chart.querySelector('.plot'); if (!plot) return;
  const W=plot.clientWidth,H=plot.clientHeight;
  if(W<40||H<40)return;
  const points=[...plot.querySelectorAll('.point')];
  const index=document.querySelector('#plot-index');
  const dots=points.map(p=>[p.offsetLeft,p.offsetTop]);
  const overlaps=(a,b,pad=2)=>a[0]<b[0]+b[2]+pad&&a[0]+a[2]+pad>b[0]&&a[1]<b[1]+b[3]+pad&&a[1]+a[3]+pad>b[1];
  const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
  const maxDistance=W<500?28:36;
  const entries=points.map((point,i)=>{
    point.dataset.labelHidden='false';
    point.dataset.labelMode='direct';
    point.querySelector('.leader')?.remove();
    const dot=point.querySelector('.dot');
    dot.textContent='';
    const mark=point.querySelector('.mark'),name=mark.querySelector('.mark-name');
    point.dataset.shortLabel ||= name.textContent;
    name.textContent=point.dataset.shortLabel;
    const w=mark.offsetWidth,h=mark.offsetHeight,[x,y]=dots[i];
    const candidates=[],seen=new Set();
    if(w<=W-4&&h<=H-4){
      for(const gap of [10,14,19,24,28]){
        for(const off of [0,-h/2,h/2,-h,h,-h*1.5,h*1.5]){
          candidates.push([x+gap,y-h/2+off],[x-w-gap,y-h/2+off]);
        }
        for(const off of [0,-w/4,w/4,-w/2,w/2]){
          candidates.push([x-w/2+off,y+gap],[x-w/2+off,y-h-gap]);
        }
      }
    }
    const options=candidates.map(([l,t])=>[Math.round(clamp(l,2,W-w-2)),Math.round(clamp(t,2,H-h-2)),w,h]).map(box=>{
      const dx=clamp(x,box[0],box[0]+w)-x,dy=clamp(y,box[1],box[1]+h)-y;
      const distance=Math.hypot(dx,dy);
      return {box,dx,dy,distance,cost:distance+Math.abs(box[1]+h/2-y)*.07};
    }).filter(o=>{
      const key=o.box.slice(0,2).join(',');
      if(seen.has(key))return false;seen.add(key);
      return o.distance>=8&&o.distance<=maxDistance&&!dots.some(([dx,dy])=>overlaps(o.box,[dx-7,dy-7,14,14],1));
    }).sort((a,b)=>a.cost-b.cost).slice(0,72);
    return {point,i,x,y,options,w};
  });
  // Place the most constrained labels first. A bounded beam keeps earlier
  // choices flexible rather than sending later labels far across the plot.
  const ordered=entries.slice().sort((a,b)=>a.options.length-b.options.length||b.w-a.w||a.i-b.i);
  let beam=[{boxes:[],choices:[],cost:0,placed:0}];
  const beamWidth=entries.length<=30?48:entries.length<=70?8:1;
  for(const entry of ordered){
    const next=[];
    for(const state of beam){
      let alternatives=0;
      for(const opt of entry.options){
        if(state.boxes.some(box=>overlaps(box,opt.box)))continue;
        next.push({boxes:[...state.boxes,opt.box],choices:[...state.choices,[entry,opt]],cost:state.cost+opt.cost,placed:state.placed+1});
        if(++alternatives>=8)break;
      }
      next.push({boxes:state.boxes,choices:[...state.choices,[entry,null]],cost:state.cost,placed:state.placed});
    }
    next.sort((a,b)=>b.placed-a.placed||a.cost-b.cost);
    beam=next.slice(0,beamWidth);
  }
  const choices=new Map((beam[0]?.choices||[]).map(([e,o])=>[e.i,o]));
  const indexItems=[];
  const byId=new Map((tasks||[]).map(item=>[item.id,item]));
  for(const entry of entries){
    const {point,x,y,i}=entry,opt=choices.get(i);
    if(!opt){
      // The coordinate stays exact. A numbered marker and a short-name key
      // directly beneath the chart replace labels that cannot fit locally.
      const n=indexItems.length+1;
      point.dataset.labelHidden='true';
      point.dataset.labelMode='index';
      point.querySelector('.dot').textContent=String(n);
      const item=byId.get(point.dataset.id);
      if(item){
        const chip=pointFor(item,true);
        chip.classList.add('index-chip');
        chip.querySelector('.dot').remove();
        chip.prepend(make('span',String(n),'index-number'));
        indexItems.push(chip);
      }
      continue;
    }
    const {box,dx,dy,distance}=opt;
    point.style.setProperty('--label-x',(box[0]-x+9)+'px');
    point.style.setProperty('--label-y',(box[1]-y+9)+'px');
    if(distance>10){
      const line=make('span','','leader');
      const start=6;
      line.style.left=(9+dx/distance*start)+'px';
      line.style.top=(9+dy/distance*start)+'px';
      line.style.width=Math.max(0,distance-start)+'px';
      line.style.transform='rotate('+Math.atan2(dy,dx)+'rad)';
      point.prepend(line);
    }
  }
  if(index){
    if(popup&&index.contains(popup.anchor))hideDetails();
    index.hidden=indexItems.length===0;
    index.replaceChildren(...(indexItems.length?[make('p','密集位置 · 点击编号或短名查看任务','index-title'),...indexItems]:[]));
  }
}

function addField(list, label, value, className) {
  if (!value) return;
  list.append(make('dt',label),make('dd',value,className));
}
function positionDetails() {
  if (!popup) return;
  const bounds = popup.anchor.getBoundingClientRect();
  const margin = 8;
  const gap = 6;
  const viewWidth = document.documentElement.clientWidth;
  const viewHeight = document.documentElement.clientHeight;
  if (bounds.bottom < 0 || bounds.top > viewHeight) {
    if (!popup.pinned) hideDetails();
    return;
  }
  const totalHeight = details.offsetHeight;
  const left = Math.max(margin,Math.min(bounds.left,viewWidth - details.offsetWidth - margin));
  const bottomFit = bounds.bottom + gap + totalHeight <= viewHeight - margin;
  const naturalTop = bottomFit ? bounds.bottom + gap : bounds.top - totalHeight - gap;
  const top = Math.max(margin,Math.min(naturalTop,viewHeight - totalHeight - margin));
  details.style.left = left + 'px';
  details.style.top = top + 'px';
}
function deferClose() {
  clearTimeout(closeTimer);
  closeTimer = setTimeout(() => {
    if (popup && !popup.pinned && !popup.anchor.matches(':hover,:focus-visible') && !details.matches(':hover')) hideDetails();
  },120);
}
function hideDetails() {
  clearTimeout(closeTimer);
  if (popup) {
    popup.anchor.setAttribute('aria-expanded','false');
    popup.anchor.removeAttribute('aria-describedby');
  }
  popup = null;
  details.hidden = true;
}
function showDetails(item, anchor, pinned) {
  hideDetails();
  popup = { id:item.id, anchor, pinned };
  anchor.setAttribute('aria-expanded',String(pinned));
  if (!pinned) anchor.setAttribute('aria-describedby','details');
  details.setAttribute('role',pinned ? 'dialog' : 'tooltip');
  details.setAttribute('aria-labelledby','detail-title');
  const heading = make('div');
  if (item.project) heading.append(make('p',item.project,'project'));
  const title = make('h2',item.title);
  title.id = 'detail-title';
  heading.append(title);
  const topline = make('div','','topline');
  topline.append(heading);
  if (pinned) {
    const close = make('button','×','control close');
    close.type = 'button';
    close.setAttribute('aria-label','关闭任务详情');
    close.addEventListener('click',() => closeAndFocus(anchor));
    topline.append(close);
  }
  const fields = make('dl');
  const p=priorityOf(item);
  addField(fields,'重要度',p.importance+' / 100'+(p.evaluated?'':' · 暂按旧分类估算'));
  addField(fields,'紧急度',p.urgency+' / 100');
  addField(fields,'时间压力',p.explanation);
  addField(fields,'评估依据',item.priority_reason);
  addField(fields,'状态',item.status === 'waiting' ? '等待中' : '可推进');
  addField(fields,'建议截止日期',item.suggested_date || '待定','suggested');
  addField(fields,'已定截止日期',item.confirmed_date);
  addField(fields,'卡点',item.blocker);
  addField(fields,'备注',item.notes);
  details.replaceChildren(topline,fields);
  if (pinned && primaryReady) {
    const actions = make('div','','actions');
    const done = make('button','标为完成','control');
    done.type = 'button';
    done.addEventListener('click',() => complete(item,done));
    const edit = make('button','编辑','control');
    edit.type = 'button';
    edit.addEventListener('click',() => editTask(item));
    actions.append(edit,done);
    details.append(actions);
  }
  details.hidden = false;
  positionDetails();
}
function closeAndFocus(anchor) {
  hideDetails();
  anchor.focus();
  hideDetails();
}
const editor = document.querySelector('#editor');
const entryForm = document.querySelector('#entry-form');
const add = document.querySelector('#add-task');
const formError = document.querySelector('#form-error');
let primaryReady = false;
let editing = null;

async function writeTask(entry) {
  const response = await fetch('/api/tasks',{
    method:'POST', credentials:'same-origin', headers:{'Content-Type':'application/json'},
    body:JSON.stringify({entries:[entry]}),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || '暂时无法保存');
  }
}

function editTask(item) {
  editing = item;
  hideDetails();
  formError.textContent = '';
  document.querySelector('#edit-title').textContent = item ? '编辑待办' : '新建待办';
  entryForm.reset();
  for (const [key,value] of Object.entries(item || {})) {
    const field = entryForm.elements.namedItem(key);
    if (!field) continue;
    if (field.type === 'checkbox') field.checked = value === true;
    else field.value = value ?? '';
  }
  editor.showModal();
}

add.addEventListener('click',() => editTask(null));
document.querySelector('#cancel-edit').addEventListener('click',() => editor.close());
entryForm.addEventListener('submit',async event => {
  event.preventDefault();
  const data = new FormData(entryForm);
  const entry = Object.fromEntries(data);
  for (const key of ['confirmed_date','suggested_date']) entry[key] ||= null;
  for (const key of ['importance_score','urgency_floor']) entry[key] = entry[key] === '' ? null : Number(entry[key]);
  if (editing) entry.id = editing.id;
  const save = document.querySelector('#save-task');
  save.disabled = true;
  formError.textContent = '';
  try {
    await writeTask(entry);
    editor.close();
    await load();
  } catch (error) {
    formError.textContent = error.message;
  } finally {
    save.disabled = false;
  }
});

async function complete(item, button) {
  button.disabled = true;
  try {
    await writeTask({id:item.id,status:'done'});
    await load();
  } catch (error) {
    summary.textContent = '更新失败 · ' + error.message;
    button.disabled = false;
  }
}

async function load() {
  refresh.disabled = true;
  try {
    const response = await fetch('/api/tasks',{cache:'no-store',credentials:'same-origin'});
    if (!response.ok) throw new Error('暂时无法读取待办');
    const data = await response.json();
    if (!Array.isArray(data.items)) throw new Error('待办数据格式有误');
    primaryReady = data.ready === true;
    add.disabled = !primaryReady;
    hideDetails();
    tasks = data.items.map((item,index) => ({...item,id:item.id || String(index)}));
    total = tasks.length;
    render();
    if (!primaryReady) summary.textContent = '云端主库正在准备中';
  } catch (error) {
    summary.textContent = error.message;
  } finally {
    refresh.disabled = false;
  }
}
details.addEventListener('pointerenter',()=>clearTimeout(closeTimer));
details.addEventListener('pointerleave',deferClose);
document.addEventListener('pointerdown', event => {
  if (popup && !details.contains(event.target) && !event.target.closest('.point')) hideDetails();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && popup) {
    const {anchor,pinned} = popup;
    if (pinned) closeAndFocus(anchor); else hideDetails();
    event.stopPropagation();
  }
});
for (const event of ['resize']) {
  window.addEventListener(event,() => { syncAxes();positionDetails(); },{passive:true});
}
window.addEventListener('scroll',positionDetails,{passive:true});
document.fonts?.ready.then(syncAxes);
refresh.addEventListener('click',load);
query.addEventListener('input',() => render());
let chartDay=beijingDay();
function updateDay(){const next=beijingDay();if(next!==chartDay){chartDay=next;render();}}
window.addEventListener('focus',updateDay);
document.addEventListener('visibilitychange',updateDay);
setInterval(updateDay,60000);
render();
load();
