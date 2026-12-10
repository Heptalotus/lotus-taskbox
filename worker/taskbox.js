const cloudKinds = ['task', 'idea'];
const cloudStatuses = ['open', 'waiting', 'done', 'archived'];
const liveStatuses = ['open', 'waiting'];
const cloudTextFields = {title:140, project:80, notes:600, blocker:240, priority_reason:400, short_label:10};
const cloudFlags = ['important', 'urgent'];
const cloudScores = ['importance_score','urgency_floor'];
const cloudId = {type:'string', minLength:1, maxLength:80};
const cloudFields = {
  id:cloudId, kind:{enum:cloudKinds}, status:{enum:cloudStatuses},
  ...Object.fromEntries(Object.entries(cloudTextFields).map(([key,maxLength]) => [key,{type:'string',maxLength}])),
  ...Object.fromEntries(cloudFlags.map(key => [key,{type:'boolean'}])),
  importance_score:{type:['integer','null'],minimum:0,maximum:100,description:'独立于时间压力的实际重要性。0–24琐事，25–49低影响，50–74有价值，75–89高影响，90–100核心目标或关键路径。null表示尚未评估。'},
  urgency_floor:{type:['integer','null'],minimum:0,maximum:100,description:'仅在延误有实际影响时评估基础紧急度；日期压力由系统每天自动计算，取两者最大值。null表示自动。'},
  ...Object.fromEntries(dateFields.map(key => [key,{type:['string','null'],pattern:'^[0-9]{4}-[0-9]{2}-[0-9]{2}$'}])),
};
const cloudSchema = (properties, required = []) => ({type:'object',properties,required,additionalProperties:false});
const cloudTools = [
  {
    name:'lookup', title:'查询 Taskbox 待办',
    description:'查询个人私有待办、科研点子和历史。默认显示未完成事项，可用项目、备注或阻塞原因里的词检索。',
    inputSchema:cloudSchema({
      kind:cloudFields.kind, status:cloudFields.status, query:{type:'string',maxLength:140},
      limit:{type:'integer',minimum:1,maximum:200},
    }),
    annotations:{readOnlyHint:true,openWorldHint:false},
  },
  {
    name:'record', title:'更新 Taskbox 待办',
    description:'保存明确的待办或科研点子。更新已有事项前先用 lookup 找回原 ID。已定日期和建议日期分开。新待办及改名时生成 short_label：语义清楚、尽量 4–8 个字、最多 10 字的简短图上标签，不要机械截断标题。新待办或实质改变时评估 importance_score（0–100）并用 priority_reason 简述对用户目标、阻塞依赖、延期后果的影响；不要把紧急性混入重要性。根据延误影响可提供 urgency_floor，日期紧急度自动计算。更新无关字段时保留已有评分。',
    inputSchema:cloudSchema({entries:{type:'array',minItems:1,maxItems:12,items:cloudSchema(cloudFields)}},['entries']),
    annotations:{destructiveHint:false,idempotentHint:false,openWorldHint:false},
  },
];
const cloudBase = {
  kind:'task',title:'',project:'',notes:'',status:'open',
  confirmed_date:null,suggested_date:null,important:false,urgent:false,blocker:'',importance_score:null,urgency_floor:null,priority_reason:'',short_label:'',
};

class TaskboxError extends Error {
  constructor(message, status = 422) {
    super(message);
    this.status = status;
  }
}

function cloudNormalize(value) {
  return value.normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\s]+/gu,'');
}

function cloudKey(item) {
  return JSON.stringify([item.kind, cloudNormalize(item.project), cloudNormalize(item.title)]);
}

function cloudObject(input) {
  return input && typeof input === 'object' && !Array.isArray(input);
}

function cloudFieldsValid(input) {
  if (!cloudObject(input) || Object.keys(input).some(key => !Object.hasOwn(cloudFields,key))) return false;
  if (input.id !== undefined && (typeof input.id !== 'string' || input.id.length < 1 || input.id.length > 80)) return false;
  if (input.kind !== undefined && !cloudKinds.includes(input.kind)) return false;
  if (input.status !== undefined && !cloudStatuses.includes(input.status)) return false;
  return Object.entries(cloudTextFields).every(([key,max]) => input[key] === undefined || (typeof input[key] === 'string' && input[key].length <= max)) &&
    cloudFlags.every(key => input[key] === undefined || typeof input[key] === 'boolean') &&
    cloudScores.every(key => input[key] == null || scoreNumber(input[key])) &&
    dateFields.every(key => input[key] === undefined || calendarDate(input[key]));
}

async function cloudHash(text) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)));
  return Array.from(bytes,value => value.toString(16).padStart(2,'0')).join('');
}

async function readPrimary(env) {
  const row = await env.DB.prepare('SELECT revision, digest, data FROM taskbox_primary WHERE id=1').first();
  return row ? {revision:row.revision, digest:row.digest, entries:JSON.parse(row.data)} : null;
}

function cloudLookup(entries, args = {}) {
  if (!cloudObject(args)) throw new TaskboxError('查询参数无效。');
  const {kind = 'task',status,query = '',limit = 80} = args;
  if (!cloudKinds.includes(kind) || (status !== undefined && !cloudStatuses.includes(status)) ||
      typeof query !== 'string' || query.length > 140 || !Number.isInteger(limit) || limit < 1 || limit > 200) {
    throw new TaskboxError('查询参数无效。');
  }
  const words = query.trim().split(/\s+/u).map(cloudNormalize).filter(Boolean);
  const result = entries.filter(item => {
    if (item.kind !== kind || (status ? item.status !== status : !liveStatuses.includes(item.status))) return false;
    const searchable = cloudNormalize([item.title,item.project,item.notes,item.blocker].join(' '));
    return words.every(word => searchable.includes(word));
  });
  const rank = item => { const p=priorityOf(item); return p.importance + p.urgency; };
  const due = item => item.confirmed_date || item.suggested_date || '9999-12-31';
  result.sort((a,b) => (kind === 'task' ? rank(b) - rank(a) || due(a).localeCompare(due(b)) : 0) ||
    b.updated.localeCompare(a.updated));
  return {entries:result.slice(0,limit),total:result.length};
}

async function cloudRecord(env, inputs) {
  if (!Array.isArray(inputs) || !inputs.length || inputs.length > 12 || !inputs.every(cloudFieldsValid)) {
    throw new TaskboxError('每次请保存 1–12 条有效条目。');
  }
  const candidates = inputs.map(() => crypto.randomUUID());
  for (let attempt = 0; attempt < 4; attempt++) {
    const current = await readPrimary(env);
    if (!current) throw new TaskboxError('云端主库正在准备中。',503);
    const entries = new Map(current.entries.map(item => [item.id,item]));
    const keyIds = new Map(current.entries.map(item => [cloudKey(item),item.id]));
    const now = new Date().toISOString();
    const results = inputs.map((input,index) => {
      const id = input.id || keyIds.get(cloudKey({...cloudBase,...input}));
      const previous = entries.get(id);
      if (input.id && !previous) throw new TaskboxError('找不到该事项，请重新查询。',404);
      if (previous && input.kind !== undefined && input.kind !== previous.kind) {
        throw new TaskboxError('请为推进科研点子另建一项待办。');
      }
      if (previous && !input.id && !liveStatuses.includes(previous.status)) return previous;
      const next = {...cloudBase,...previous,...input,id:id || candidates[index],created:previous?.created || now,updated:now};
      if (input.title !== undefined && previous && input.title.trim() !== previous.title && input.short_label === undefined) next.short_label = '';
      if (scoreNumber(next.importance_score)) next.important = next.importance_score >= 50;
      for (const field of Object.keys(cloudTextFields)) next[field] = next[field].trim();
      if (!cloudNormalize(next.title)) throw new TaskboxError('请填写标题。');
      if (!previous && !liveStatuses.includes(next.status)) throw new TaskboxError('请用原 ID 更新已有事项。');
      if (next.kind === 'idea') {
        Object.assign(next,{confirmed_date:null,suggested_date:null,important:false,urgent:false,blocker:'',importance_score:null,urgency_floor:null,priority_reason:''});
      }
      const key = cloudKey(next);
      if (keyIds.has(key) && keyIds.get(key) !== next.id) throw new TaskboxError('已有同名事项，请先查询。',409);
      if (previous) keyIds.delete(cloudKey(previous));
      keyIds.set(key,next.id);
      entries.set(next.id,next);
      return next;
    });
    const data = JSON.stringify([...entries.values()]);
    if (entries.size > 1000 || new TextEncoder().encode(data).length > 1572864) {
      throw new TaskboxError('待办记录已达到容量上限。',413);
    }
    const digest = await cloudHash(data);
    const saved = await env.DB.prepare('UPDATE taskbox_primary SET revision=revision+1,digest=?,data=? WHERE id=1 AND revision=?')
      .bind(digest,data,current.revision).run();
    if (saved.meta.changes === 1) return {entries:results};
  }
  throw new TaskboxError('有其他更新正在进行，请重试。',409);
}

async function cloudRequestBody(request, cap) {
  if (!request.body || Number(request.headers.get('Content-Length')) > cap) {
    throw new TaskboxError('请求数据超出限制。',413);
  }
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8',{fatal:true});
  let size = 0;
  let text = '';
  try {
    while (true) {
      const {done,value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > cap) {
        await reader.cancel();
        throw new TaskboxError('请求数据超出限制。',413);
      }
      text += decoder.decode(value,{stream:true});
    }
    return JSON.parse(text + decoder.decode());
  } catch (error) {
    if (error instanceof TaskboxError) throw error;
    throw new TaskboxError('请求数据格式有误。',400);
  } finally {
    reader.releaseLock();
  }
}

async function cloudMcp(request, env, signedIn) {
  const input = await cloudRequestBody(request,32768);
  const reply = result => json({jsonrpc:'2.0',id:input?.id ?? null,result});
  const rpcError = (code,message) => json({jsonrpc:'2.0',id:input?.id ?? null,error:{code,message}});
  if (!cloudObject(input) || input.jsonrpc !== '2.0') return rpcError(-32600,'Invalid request');
  if (input.method === 'server/discover') return reply({supportedVersions:['2026-07-28'],capabilities:{tools:{}}});
  if (input.method === 'initialize') {
    return reply({protocolVersion:input.params?.protocolVersion || '2026-07-28',capabilities:{tools:{}},serverInfo:{name:'lotus-taskbox',version:'1.0.0'}});
  }
  if (input.method === 'notifications/initialized' && input.id === undefined) return new Response(null,{status:202});
  if (input.method === 'tools/list') return reply({tools:cloudTools});
  if (input.method !== 'tools/call') return rpcError(-32601,'Method not found');
  if (!signedIn) return json({error:'sign_in_required'},401);
  try {
    const args = input.params?.arguments ?? {};
    let payload;
    if (input.params?.name === 'lookup') {
      const primary = await readPrimary(env);
      if (!primary) throw new TaskboxError('云端主库正在准备中。',503);
      payload = cloudLookup(primary.entries,args);
    } else if (input.params?.name === 'record') {
      payload = await cloudRecord(env,args.entries);
    } else {
      throw new TaskboxError('未知操作。');
    }
    return reply({content:[{type:'text',text:JSON.stringify(payload)}],structuredContent:payload});
  } catch (error) {
    if (!(error instanceof TaskboxError)) throw error;
    return reply({isError:true,content:[{type:'text',text:error.message}]});
  }
}
