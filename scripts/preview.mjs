import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
const port = Number(process.env.PI_PREVIEW_PORT ?? 4318);
const bridge = `
const light = new URLSearchParams(location.search).get('theme') === 'light';
document.body.className = light ? 'vscode-light' : 'vscode-dark';
if(light) document.documentElement.style.cssText = '--vscode-sideBar-background:#f6f5f2;--vscode-foreground:#353532;--vscode-descriptionForeground:#77766f;--vscode-widget-border:#dedcd5;--vscode-input-background:#ffffff;--vscode-list-hoverBackground:#eeede7;--vscode-textCodeBlock-background:#f5f4f0;--vscode-errorForeground:#bd4f42;--vscode-gitDecoration-addedResourceForeground:#477e43;--accent:#b97961;--accent-strong:#a5654e';
window.__messages=[];
window.__state={lang:'${process.env.PI_PREVIEW_LANG ?? 'zh'}',connection:'ready',workspace:'pi-for-code',workspacePath:'C:/workspace/pi',running:false,activity:'',mode:'ask',defaultMode:'ask',thinkingLevel:'medium',thinkingLevels:['off','low','medium','high'],model:{id:'test-model',name:'Pi Test Model',provider:'test',reasoning:true,contextWindow:200000},models:[{id:'test-model',name:'Pi Test Model',provider:'test',reasoning:true,contextWindow:200000},{id:'other-model',name:'Other Model',provider:'other',reasoning:true,contextWindow:128000}],items:[],attachments:[],changes:[],sessions:[],commands:[],queue:[],tokens:0,cost:0,statuses:[],sessionId:'preview-session',sessionName:'预览会话',sessionFile:'C:/workspace/pi/.pi/session.jsonl',activeFile:{label:'src/extension.ts',path:'C:/workspace/pi/src/extension.ts',selection:false}};
window.__dispatch=message=>window.dispatchEvent(new MessageEvent('message',{data:message}));
window.__snapshot=patch=>{window.__state={...window.__state,...patch};window.__dispatch({type:'snapshot',state:structuredClone(window.__state)});};
window.__tree=null;
const treeRows=()=>window.__tree??window.__state.items.filter(i=>i.role==='user'||(i.role==='assistant'&&i.text)).map((i,index,all)=>({id:i.id,kind:i.role,text:i.text,time:Date.now(),depth:0,active:true,current:index===all.length-1,leaf:index===all.length-1}));
const rewind=(id,ifEmpty)=>{const index=window.__state.items.findIndex(i=>i.id===id);if(index<0)return;const item=window.__state.items[index];window.__snapshot({items:window.__state.items.slice(0,item.role==='user'?index:index+1)});if(item.role==='user')window.__dispatch({type:'draft',text:item.text,ifEmpty});};
window.acquireVsCodeApi=()=>({
 getState:()=>JSON.parse(localStorage.getItem('pi-preview-draft')||'{}'),
 setState:state=>localStorage.setItem('pi-preview-draft',JSON.stringify(state)),
 postMessage:message=>{window.__messages.push(message);
  if(message.type==='ready') window.__snapshot({});
  if(message.type==='files') window.__dispatch({type:'files',requestId:message.requestId,files:[{path:'C:/workspace/pi/src/extension.ts',label:'src/extension.ts'},{path:'C:/workspace/pi/src/rpc.ts',label:'src/rpc.ts'}].filter(f=>f.label.includes(message.query))});
  if(message.type==='attach'||message.type==='attachActive') window.__snapshot({attachments:[...window.__state.attachments,{id:'attachment-'+Date.now(),label:'src/extension.ts',path:'C:/workspace/pi/src/extension.ts'}]});
  if(message.type==='removeAttachment') window.__snapshot({attachments:window.__state.attachments.filter(a=>a.id!==message.id)});
  if(message.type==='newSession') window.__snapshot({items:[],changes:[],tokens:0,sessionName:undefined,mode:window.__state.defaultMode});
  if(message.type==='deleteSession'){const current=window.__state.sessions.find(s=>s.path===message.path);window.__snapshot({sessions:window.__state.sessions.filter(s=>s.path!==message.path),...(current?.id===window.__state.sessionId?{sessionId:undefined,sessionName:undefined,items:[],changes:[],tokens:0}:{})});window.__dispatch({type:'sessionDeleted',path:message.path});}
  if(message.type==='setMode') window.__snapshot({mode:message.mode});
  if(message.type==='setThinking') window.__snapshot({thinkingLevel:message.level});
  if(message.type==='setModel') window.__snapshot({model:window.__state.models.find(m=>m.id===message.modelId&&m.provider===message.provider)});
  if(message.type==='dialog') window.__snapshot({dialog:undefined});
  if(message.type==='stop') window.__snapshot({running:false,activity:''});
  if(message.type==='compact') { window.__snapshot({running:true,activity:'正在压缩上下文'}); setTimeout(()=>window.__snapshot({running:false,activity:'',tokens:Math.round(window.__state.tokens*0.45)}),500); }
  if(message.type==='tree') window.__dispatch({type:'tree',rows:treeRows()});
  if(message.type==='navigate') rewind(message.id??message.entryId,true);
  if(message.type==='fork') rewind(message.id??message.entryId,false);
  const opened=message.type==='send'&&['/resume','/history','/tree','/fork','/model'].includes(message.text.trim())&&message.text.trim().slice(1);
  if(opened){window.__dispatch({type:'sent'});window.__dispatch({type:'open',target:opened==='history'?'resume':opened});return;}
  if(message.type==='send'){
   const user={id:'user-'+Date.now(),role:'user',text:message.text,timestamp:Date.now()};
   window.__snapshot({items:[...window.__state.items,user],running:true,activity:'正在思考',attachments:[]});window.__dispatch({type:'sent'});
   setTimeout(()=>{window.__snapshot({running:false,activity:'',items:[...window.__state.items,{id:'assistant-'+Date.now(),role:'assistant',text:'这是一条界面预览回复。实际扩展会连接本机 Pi agent。',status:'done'}]});},650);
  }
 }
});`;
const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost');
  if (url.pathname === '/') {
    response.setHeader('Content-Type', 'text/html; charset=utf-8');
    response.end(`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/webview.css"><title>Pi · UI Preview</title></head><body><div id="root"></div><script>${bridge}</script><script src="/webview.js"></script></body></html>`); return;
  }
  const names = { '/webview.js': ['webview.js', 'application/javascript'], '/webview.css': ['webview.css', 'text/css'] };
  const item = names[url.pathname]; if (!item) { response.writeHead(404); response.end(); return; }
  try { response.setHeader('Content-Type', item[1]); response.end(await readFile(path.resolve('dist', item[0]))); } catch { response.writeHead(404); response.end('Run npm run build first.'); }
});
server.listen(port, '127.0.0.1', () => console.log(`Pi UI preview: http://127.0.0.1:${port}`));
