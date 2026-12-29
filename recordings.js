import {localRecordings,formatDuration} from './camera-recordings.js?v=record1';
const $=id=>document.getElementById(id),player=$('player'),download=$('download'),remove=$('remove');
let entries=[],selected=null,url=null,seq=0;
const date=t=>new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short'}).format(t);
const size=n=>n<1024*1024?(n/1024).toFixed(0)+' KB':(n/(1024*1024)).toFixed(1).replace('.',',')+' MB';
const live=m=>m.state==='recording'&&Date.now()-m.updatedAt<10000;
const status=m=>m.state==='complete'?'Salva':live(m)?'Em gravação':'Gravação interrompida';
function report(t=''){$('error').hidden=!t;$('error').textContent=t}
function release(){
 player.pause();player.removeAttribute('src');player.load();
 if(url)URL.revokeObjectURL(url);url=null;download.hidden=true;download.removeAttribute('href');
}
function renderList(){
 const list=$('clips');list.replaceChildren();
 for(const m of entries){
  const b=document.createElement('button');b.type='button';b.className='clip'+(m.id===selected?' selected':'');b.setAttribute('aria-pressed',String(m.id===selected));
  const title=document.createElement('strong');title.textContent=date(m.startedAt);
  const desc=document.createElement('span');desc.textContent=formatDuration(m.duration)+' · '+size(m.bytes||0)+' · '+status(m);if(m.state!=='complete')desc.className='warning';
  b.append(title,desc);b.addEventListener('click',()=>select(m.id));list.append(b);
 }
 $('count').textContent=entries.length+' '+(entries.length===1?'vídeo':'vídeos');
 $('empty').hidden=entries.length!==0;$('layout').hidden=entries.length===0;
 const total=entries.reduce((a,m)=>a+(m.bytes||0),0);$('storage').textContent=entries.length?'Armazenamento usado pela galeria: '+size(total):'';
}
async function select(id){
 const token=++seq;selected=id;release();renderList();report();
 const m=entries.find(x=>x.id===id);if(!m)return;
 $('title').textContent=date(m.startedAt);$('detail').textContent=formatDuration(m.duration)+' · '+size(m.bytes||0)+' · '+status(m);remove.disabled=live(m);
 try{
  const data=await localRecordings.blob(id);if(token!==seq)return;
  if(!data){$('detail').textContent+=' · Ainda não há vídeo disponível';return}
  url=URL.createObjectURL(data.blob);player.src=url;download.href=url;download.download='forma-'+new Date(m.startedAt).toISOString().replace(/[:.]/g,'-')+(data.blob.type.includes('mp4')?'.mp4':'.webm');download.hidden=false;
 }catch{if(token===seq)report('Não foi possível abrir esta gravação.')}
}
async function refresh(){
 $('refresh').disabled=true;report();
 try{entries=(await localRecordings.list()).filter(m=>m.bytes>0||live(m));renderList();if(entries.length)await select(entries.some(m=>m.id===selected)?selected:entries[0].id);else{selected=null;release();remove.disabled=true}}
 catch{report('Não foi possível acessar as gravações deste navegador. Verifique se o armazenamento do site está permitido.')}
 finally{$('refresh').disabled=false}
}
$('refresh').addEventListener('click',refresh);
remove.addEventListener('click',async()=>{
 const id=selected,m=entries.find(x=>x.id===id);if(!m||live(m)||!confirm('Excluir este vídeo do aparelho? Esta ação não pode ser desfeita.'))return;
 remove.disabled=true;
 try{await localRecordings.remove(id);selected=null;await refresh()}catch{report('Não foi possível excluir o vídeo.');remove.disabled=false}
});
player.addEventListener('error',()=>{if(url)report('O navegador não conseguiu reproduzir este arquivo. Se estiver disponível, tente baixá-lo.')});
window.addEventListener('pagehide',()=>{seq++;release()});
window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
refresh();
