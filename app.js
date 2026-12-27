import {initializeApp} from 'https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js';
import {getAuth,GoogleAuthProvider,signInWithPopup,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js';
import {initializeFirestore,persistentLocalCache,persistentMultipleTabManager,collection,doc,setDoc,deleteDoc,updateDoc,onSnapshot} from 'https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js';
import {firebaseConfig} from './config.js';

const app=initializeApp(firebaseConfig), auth=getAuth(app);
const db=initializeFirestore(app,{localCache:persistentLocalCache({tabManager:persistentMultipleTabManager()})});
const $=id=>document.getElementById(id);
const DEF=[['super','Supermercato'],['frutta','Fruttivendolo'],['macellaio','Macellaio'],['generico','Generico']];
let items=[],stores=[],names=[],filter='',shopping=false,editing=null,timer,started=false;

const el=(tag,text,onclick,cls)=>{const e=document.createElement(tag);e.textContent=text;if(onclick)e.onclick=onclick;if(cls)e.className=cls;return e};
const fail=e=>alert('Errore: '+(e.code||e.message));
const save=(c,id,data)=>setDoc(doc(db,c,id),data).catch(fail);
const remove=(c,id)=>deleteDoc(doc(db,c,id)).catch(fail);
const list=s=>s.docs.map(d=>({id:d.id,...d.data()}));
const shopOf=i=>stores.some(s=>s.id===i.store)?i.store:'generico';

function listen(){
  onSnapshot(collection(db,'stores'),{includeMetadataChanges:true},s=>{
    if(s.empty&&!s.metadata.fromCache)DEF.forEach(([id,name],order)=>save('stores',id,{name,order}));
    stores=list(s).sort((a,b)=>a.order-b.order);render();
  },fail);
  onSnapshot(collection(db,'items'),s=>{items=list(s).sort((a,b)=>a.name.localeCompare(b.name,'it'));render()},fail);
  onSnapshot(collection(db,'names'),s=>{names=list(s);$('sug').replaceChildren(...names.map(n=>new Option(n.name,n.name)))},fail);
}

const COL={super:'#1f5f8b',frutta:'#1f6f4a',macellaio:'#9b3d2e',generico:'#4d5752'};
const EXTRA=['#6b4a8c','#8a5a00','#23646b','#7a3b5e'];
const color=id=>COL[id]||EXTRA[Math.max(0,stores.filter(s=>!COL[s.id]).findIndex(s=>s.id===id))%EXTRA.length];
let lastStore='super',pending=new URLSearchParams(location.search).get('a');

function render(){
  if(filter&&!stores.some(s=>s.id===filter))filter='';
  $('tiles').replaceChildren(...stores.map(s=>{
    const b=el('button','',()=>{filter=filter===s.id?'':s.id;render()},filter&&filter!==s.id?'off':'');
    b.style.setProperty('--c',color(s.id));b.ariaPressed=filter===s.id;
    b.append(el('b',items.filter(i=>!i.done&&shopOf(i)===s.id).length),s.name);return b;
  }));
  $('all').hidden=!filter;
  const sel=$('store'),v=sel.value;
  sel.replaceChildren(...stores.map(s=>new Option(s.name,s.id)));
  sel.value=stores.some(s=>s.id===v)?v:'generico';
  const order=i=>stores.findIndex(s=>s.id===shopOf(i));
  const mine=items.filter(i=>!filter||shopOf(i)===filter).sort((a,b)=>order(a)-order(b));
  $('list').replaceChildren(...(mine.length?mine.map(row):[el('p',shopping?'Niente da comprare qui.':'Lista vuota. Tocca «+ Aggiungi».')]));
  const k=items.filter(i=>i.done).length;
  $('finish').textContent='Spesa finita ('+k+')';$('finish').hidden=!shopping||!k;
  renderShops();
  // avvio da scorciatoia: eseguita quando i negozi sono caricati
  if(pending&&stores.length){const a=pending;pending=null;history.replaceState(null,'',location.pathname);if(a==='spesa')mode(true);else if(a==='add')openSheet()}
}

function row(i){
  const b=el('button','',()=>shopping?tick(i):openSheet(i),'item'+(i.done?' done':''));
  const shop=stores.find(s=>s.id===shopOf(i))?.name;
  b.style.setProperty('--c',color(shopOf(i)));
  b.append(el('i',''),el('b',i.name),el('small',i.qty));
  b.ariaLabel=[i.name,i.qty,shop].filter(Boolean).join(', ');
  if(shopping)b.ariaPressed=!!i.done;
  return b;
}

const tick=i=>updateDoc(doc(db,'items',i.id),{done:!i.done}).catch(e=>e.code==='not-found'||fail(e));

function take(i){
  const {id,...data}=i;remove('items',id);
  $('what').textContent=i.name+': tolto';$('toast').hidden=false;
  $('undo').onclick=()=>{save('items',id,data);$('toast').hidden=true};
  clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,5000);
}

function openSheet(i){
  editing=i?.id||null;$('add').reset();$('added').textContent='';
  $('name').value=i?.name||'';$('qty').value=i?.qty||'';
  $('store').value=i?shopOf(i):filter||lastStore;
  if(!$('store').value)$('store').value='generico';
  $('ok').textContent=i?'Salva':'Aggiungi';$('del').hidden=!i;
  $('sheet').showModal();
}

function renderShops(){
  $('rows').replaceChildren(...stores.map(s=>{
    const d=el('div','',null,'row');
    d.append(el('span',s.name),el('button','Rinomina',()=>{const n=prompt('Nuovo nome',s.name)?.trim();if(n)save('stores',s.id,{name:n,order:s.order})}));
    if(s.id!=='generico')d.append(el('button','Elimina',()=>{
      if(items.some(i=>i.store===s.id))alert('Ci sono ancora voci in questo negozio.');
      else if(confirm('Eliminare '+s.name+'?'))remove('stores',s.id);
    }));
    return d;
  }));
}

function mode(v){
  shopping=v;document.body.classList.toggle('shop',v);$('plus').hidden=v;$('toast').hidden=true;
  $('tabList').className=v?'':'on';$('tabShop').className=v?'on':'';render();
}

$('add').onsubmit=e=>{
  e.preventDefault();const name=$('name').value.trim();if(!name)return;
  const store=$('store').value;lastStore=store;
  save('items',editing||crypto.randomUUID(),{name,qty:$('qty').value.trim(),store,done:!!items.find(i=>i.id===editing)?.done});
  save('names',encodeURIComponent(name.toLowerCase()),{name,store});
  if(editing)return $('sheet').close();
  $('name').value='';$('qty').value='';$('added').textContent='Aggiunto: '+name;$('name').focus();
};
$('name').oninput=()=>{const n=names.find(n=>n.name===$('name').value);if(n&&stores.some(s=>s.id===n.store))$('store').value=n.store};
$('plus').onclick=()=>openSheet();
$('del').onclick=()=>{const i=items.find(i=>i.id===editing);$('sheet').close();if(i)take(i)};
$('cancel').onclick=()=>$('sheet').close();
$('all').onclick=()=>{filter='';render()};
$('tabList').onclick=()=>mode(false);
$('tabShop').onclick=()=>mode(true);
$('finish').onclick=()=>{
  const t=items.filter(i=>i.done);
  if(confirm('Eliminare le voci spuntate ('+t.length+')?'))t.forEach(i=>remove('items',i.id));
};
$('manage').onclick=()=>$('shops').showModal();
$('close').onclick=()=>$('shops').close();
$('new').onclick=()=>{const name=prompt('Nome del negozio')?.trim();if(name)save('stores',crypto.randomUUID(),{name,order:Date.now()})};
$('login').onclick=()=>signInWithPopup(auth,new GoogleAuthProvider()).catch(fail);
onAuthStateChanged(auth,u=>{$('gate').hidden=!!u;if(u&&!started){started=true;listen()}});
