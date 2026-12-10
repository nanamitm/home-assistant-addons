const $ = id => document.getElementById(id)
const dateInput=$('date'), guide=$('guide'), loading=$('loading'), status=$('status')
let schedule=null
let scrollToNowRequested=true
let searchQuery=''
let viewMode='guide'
const genreStorageKey='jk-epg-selected-genres'
let savedGenres=[]
try{const value=localStorage.getItem(genreStorageKey);if(value!==null){const parsed=JSON.parse(value);if(Array.isArray(parsed))savedGenres=parsed}}catch{}
const selectedGenres=new Set(savedGenres)
const channelStorageKey='jk-epg-selected-channels'
let savedChannels=null
try{const value=localStorage.getItem(channelStorageKey);if(value!==null){const parsed=JSON.parse(value);if(Array.isArray(parsed))savedChannels=parsed}}catch{}
const selectedChannels=new Set(savedChannels||[])
let channelSelectionInitialized=savedChannels!==null
const favoriteStorageKey='jk-epg-favorite-channels',orderStorageKey='jk-epg-channel-order',favoriteOnlyStorageKey='jk-epg-favorite-only'
let savedFavorites=[],channelOrder=[]
try{const parsed=JSON.parse(localStorage.getItem(favoriteStorageKey)||'[]');if(Array.isArray(parsed))savedFavorites=parsed}catch{}
try{const parsed=JSON.parse(localStorage.getItem(orderStorageKey)||'[]');if(Array.isArray(parsed))channelOrder=parsed}catch{}
const favoriteChannels=new Set(savedFavorites)
let favoriteOnly=false
try{favoriteOnly=localStorage.getItem(favoriteOnlyStorageKey)==='true'}catch{}
const genreMeta={
  '0':{name:'ニュース／報道',className:'genre-0'},
  '1':{name:'スポーツ',className:'genre-1'},
  '2':{name:'情報／ワイドショー',className:'genre-2'},
  '3':{name:'ドラマ',className:'genre-3'},
  '4':{name:'音楽',className:'genre-4'},
  '5':{name:'バラエティ',className:'genre-5'},
  '6':{name:'映画',className:'genre-6'},
  '7':{name:'アニメ／特撮',className:'genre-7'},
  '8':{name:'ドキュメンタリー／教養',className:'genre-8'},
  '9':{name:'劇場／公演',className:'genre-9'},
  'a':{name:'趣味／教育',className:'genre-a'},
  'b':{name:'福祉',className:'genre-b'},
  'f':{name:'その他',className:'genre-f'},
  unknown:{name:'ジャンル不明',className:'genre-unknown'},
}
const api = path => new URL(path, document.baseURI)
const {pad,localDate,variableTimeline}=window.JkEpgUi
const genreKey=code=>window.JkEpgUi.genreKey(code,genreMeta)
let loadAbort=null
function broadcastToday(){const d=new Date();if(d.getHours()<5)d.setDate(d.getDate()-1);return localDate(d)}
function shift(days){
  const baseText=/^\d{4}-\d{2}-\d{2}$/.test(dateInput.value)?dateInput.value:(schedule?.date||broadcastToday())
  const [y,m,d]=baseText.split('-').map(Number), value=new Date(y,m-1,d)
  value.setDate(value.getDate()+days);dateInput.value=localDate(value);load(dateInput.value)
}
function showCurrentTime(){
  scrollToNowRequested=true
  const now=Date.now()
  if(schedule&&now>=new Date(schedule.startAt).getTime()&&now<new Date(schedule.endAt).getTime()){
    dateInput.value=schedule.date;render()
  }else{
    load(null)
  }
}
function showProgramDetails(program,channel){
  const start=new Date(program.startAt),end=new Date(program.endAt),minutes=Math.max(0,Math.round((end-start)/60000))
  $('dialog-channel').textContent=`${channel.name} (${channel.video})`
  $('dialog-title').textContent=program.title
  $('dialog-time').textContent=`${start.toLocaleDateString('ja-JP')} ${pad(start.getHours())}:${pad(start.getMinutes())}–${pad(end.getHours())}:${pad(end.getMinutes())}`
  $('dialog-duration').textContent=`${minutes}分`
  $('dialog-genre').textContent=program.genreName||genreMeta[genreKey(program.genreCode)].name
  $('dialog-source').textContent=program.source||'不明'
  $('program-dialog').showModal()
}

async function load(requestedDate=dateInput.value){
  if(loadAbort)loadAbort.abort()
  const controller=typeof AbortController!=='undefined'?new AbortController():null
  loadAbort=controller
  loading.textContent='番組表を読み込んでいます…'
  loading.hidden=false;guide.hidden=true;$('now-next').hidden=true;status.textContent='取得中…'
  try{
    const query=requestedDate?`api/programs/schedule?date=${encodeURIComponent(requestedDate)}`:'api/programs/schedule'
    const response=await fetch(api(query),{cache:'no-store',signal:controller?.signal})
    if(!response.ok)throw new Error(`${response.status} ${response.statusText}`)
    const data=await response.json()
    if(loadAbort!==controller)return
    schedule=data
    if(schedule.date)dateInput.value=schedule.date
    buildChannels(); buildGenres(); render(); fetchEpgStatus()
    status.textContent=schedule.loaded?`更新 ${schedule.updatedAt?new Date(schedule.updatedAt).toLocaleTimeString('ja-JP'):'キャッシュ'}`:'データなし'
  }catch(error){
    if(error?.name==='AbortError')return
    loading.textContent=`取得失敗: ${error.message}`;status.textContent='エラー';return
  }finally{
    if(loadAbort===controller)loadAbort=null
  }
  loading.hidden=true
}
const statusTime=value=>value?new Date(value).toLocaleString('ja-JP'):'—'
async function fetchEpgStatus(){
  try{
    const response=await fetch(api('api/programs/status'),{cache:'no-store'});if(!response.ok)throw new Error(`${response.status}`)
    const data=await response.json();const recovery=data.cacheRecovery?` / キャッシュ復旧: ${statusTime(data.cacheRecovery.recoveredAt)}`:'';$('epg-status-summary').textContent=`最終成功: ${statusTime(data.lastSuccessAt)} / 次回予定: ${statusTime(data.nextScheduledAt)} / ${data.cachedChannels}局 ${data.cachedPrograms}番組${recovery}`
    const sources=$('epg-source-status');sources.innerHTML=''
    for(const source of data.sources){const row=document.createElement('div');row.className=`source-state ${source.state}`;const stateLabel=source.state==='disabled'?'無効':source.state==='ok'?'正常':source.state==='error'?'異常':'待機中';const details=source.lastAttemptAt?`${source.itemCount}件 / ${source.durationMs??'—'}ms${source.consecutiveFailures?` / 連続失敗${source.consecutiveFailures}回`:''}`:statusTime(source.lastSuccessAt);row.title=source.error||'';row.innerHTML=`<span>${escapeHtml(source.name)}</span><strong>${stateLabel}</strong><time>${escapeHtml(details)}</time>`;sources.append(row)}
    $('epg-refresh').disabled=data.refreshing
  }catch(error){$('epg-status-summary').textContent=`状態取得失敗: ${error.message}`}
}
async function refreshEpg(){
  const button=$('epg-refresh'),result=$('epg-refresh-result');button.disabled=true;result.textContent='外部EPGを取得しています…'
  try{const response=await fetch(api('api/programs/refresh'),{method:'POST'});if(!response.ok)throw new Error(`${response.status} ${await response.text()}`);result.textContent='外部EPGを更新しました';await load()}
  catch(error){result.textContent=`更新失敗: ${error.message}`;await fetchEpgStatus()}
  finally{button.disabled=false}
}
function saveChannelSelection(){
  try{localStorage.setItem(channelStorageKey,JSON.stringify([...selectedChannels]))}catch{}
}
function saveChannelPreferences(){
  try{localStorage.setItem(favoriteStorageKey,JSON.stringify([...favoriteChannels]));localStorage.setItem(orderStorageKey,JSON.stringify(channelOrder));localStorage.setItem(favoriteOnlyStorageKey,String(favoriteOnly))}catch{}
}
function orderedChannels(){
  const positions=new Map(channelOrder.map((video,index)=>[video,index]))
  return [...schedule.channels].sort((a,b)=>Number(favoriteChannels.has(b.video))-Number(favoriteChannels.has(a.video))||(positions.get(a.video)??9999)-(positions.get(b.video)??9999))
}
function buildChannels(){
  if(!schedule)return
  const available=new Set(schedule.channels.map(channel=>channel.video))
  if(!channelSelectionInitialized){for(const video of available)selectedChannels.add(video);channelSelectionInitialized=true;saveChannelSelection()}
  else{let changed=false;for(const video of [...selectedChannels])if(!available.has(video)){selectedChannels.delete(video);changed=true}if(changed)saveChannelSelection()}
  let preferencesChanged=false
  for(const video of [...favoriteChannels])if(!available.has(video)){favoriteChannels.delete(video);preferencesChanged=true}
  const normalizedOrder=[...channelOrder.filter(video=>available.has(video)),...schedule.channels.map(channel=>channel.video).filter(video=>!channelOrder.includes(video))]
  if(JSON.stringify(normalizedOrder)!==JSON.stringify(channelOrder)){channelOrder=normalizedOrder;preferencesChanged=true}
  if(preferencesChanged)saveChannelPreferences()
  $('favorite-only').checked=favoriteOnly
  const options=$('channel-filter-options');options.innerHTML=''
  for(const channel of orderedChannels()){
    const label=document.createElement('div');label.className='channel-filter-option'
    const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.id=`channel-${channel.video}`;checkbox.value=channel.video;checkbox.checked=selectedChannels.has(channel.video)
    checkbox.addEventListener('change',()=>{checkbox.checked?selectedChannels.add(channel.video):selectedChannels.delete(channel.video);saveChannelSelection();updateChannelFilterSummary();render()})
    const favorite=document.createElement('button');favorite.type='button';favorite.className='channel-favorite';favorite.textContent=favoriteChannels.has(channel.video)?'★':'☆';favorite.title=favoriteChannels.has(channel.video)?'お気に入り解除':'お気に入りに追加';favorite.setAttribute('aria-label',`${channel.name}を${favorite.title}`);favorite.onclick=()=>{favoriteChannels.has(channel.video)?favoriteChannels.delete(channel.video):favoriteChannels.add(channel.video);saveChannelPreferences();buildChannels();render()}
    const name=document.createElement('label');name.htmlFor=checkbox.id;name.textContent=channel.name
    const video=document.createElement('small');video.textContent=channel.video
    const up=document.createElement('button');up.type='button';up.className='channel-order';up.textContent='↑';up.title='前へ移動';up.setAttribute('aria-label',`${channel.name}を前へ移動`);up.onclick=()=>moveChannel(channel.video,-1)
    const down=document.createElement('button');down.type='button';down.className='channel-order';down.textContent='↓';down.title='後ろへ移動';down.setAttribute('aria-label',`${channel.name}を後ろへ移動`);down.onclick=()=>moveChannel(channel.video,1)
    label.append(checkbox,favorite,name,video,up,down);options.append(label)
  }
  updateChannelFilterSummary()
}
function updateChannelFilterSummary(){
  const total=schedule.channels.length,count=schedule.channels.filter(channel=>selectedChannels.has(channel.video)).length
  $('channel-filter-summary').textContent=count===total?`全${total}局`:`表示 ${count}/${total}局`
}
function selectChannelGroup(group){
  if(!schedule)return
  selectedChannels.clear()
  for(const channel of schedule.channels){
    if(group==='all'||(group==='terrestrial'&&!channel.bs)||(group==='bs'&&channel.bs))selectedChannels.add(channel.video)
  }
  $('band').value='all';saveChannelSelection();buildChannels();render()
}
function moveChannel(video,delta){
  if(!schedule)return
  const favorite=favoriteChannels.has(video),group=channelOrder.filter(item=>favoriteChannels.has(item)===favorite)
  const index=group.indexOf(video),target=index+delta
  if(index<0||target<0||target>=group.length)return
  const currentIndex=channelOrder.indexOf(video),targetIndex=channelOrder.indexOf(group[target])
  ;[channelOrder[currentIndex],channelOrder[targetIndex]]=[channelOrder[targetIndex],channelOrder[currentIndex]]
  saveChannelPreferences();buildChannels();render()
}
function buildGenres(){
  if(!schedule)return
  const genres=new Map()
  schedule.channels.forEach(c=>c.programs.forEach(p=>{const value=p.genreCode||'__unknown__',meta=genreMeta[genreKey(p.genreCode)];genres.set(value,p.genreName||meta.name)}))
  for(const value of selectedGenres){if(!genres.has(value)){const meta=genreMeta[genreKey(value==='__unknown__'?null:value)];genres.set(value,meta.name)}}
  const options=$('genre-filter-options');options.innerHTML=''
  for(const [value,name] of [...genres].sort((a,b)=>genreKey(a[0]).localeCompare(genreKey(b[0])))){
    const meta=genreMeta[genreKey(value)],label=document.createElement('label');label.className=`genre-filter-option ${meta.className}`
    const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.value=value;checkbox.checked=selectedGenres.has(value)
    checkbox.addEventListener('change',()=>{checkbox.checked?selectedGenres.add(value):selectedGenres.delete(value);saveGenreSelection();updateGenreFilterSummary(genres);render()})
    label.innerHTML='<i></i>';label.append(checkbox,document.createTextNode(name));options.append(label)
  }
  updateGenreFilterSummary(genres)
  const keys=new Set([...genres.keys()].map(genreKey))
  $('legend-items').innerHTML=[...keys].sort().map(key=>`<span class="legend-item ${genreMeta[key].className}"><i></i>${escapeHtml(genreMeta[key].name)}</span>`).join('')
}
function saveGenreSelection(){
  try{localStorage.setItem(genreStorageKey,JSON.stringify([...selectedGenres]))}catch{}
}
function updateGenreFilterSummary(genres){
  const names=[...selectedGenres].map(value=>genres.get(value)).filter(Boolean)
  $('genre-filter-summary').textContent=names.length===0?'全ジャンル':names.length===1?names[0]:`ジャンル ${names.length}件`
  $('genre-filter-clear').disabled=names.length===0
}
function render(){
  if(!schedule)return
  const band=$('band').value
  const channels=orderedChannels()
    .filter(c=>selectedChannels.has(c.video)&&(!favoriteOnly||favoriteChannels.has(c.video))&&(band==='all'||(band==='bs')===c.bs))
    .filter(c=>c.programs.length>0)
  const matchesProgram=p=>window.JkEpgUi.matchesProgram(p,selectedGenres,searchQuery)
  $('search-count').textContent=searchQuery?`一致 ${channels.reduce((count,c)=>count+c.programs.filter(matchesProgram).length,0)}件`:''
  if(viewMode==='now-next'){renderNowNext(channels,matchesProgram);return}
  guide.hidden=false;$('now-next').hidden=true
  guide.style.setProperty('--count',Math.max(1,channels.length)); guide.innerHTML='<div class="corner">時刻</div>'+channels.map(c=>`<div class="channel">${escapeHtml(c.name)}</div>`).join('')
  const start=new Date(schedule.startAt).getTime(), end=new Date(schedule.endAt).getTime()
  // jkcnsl-cacheと同じEDCB方式の可変ピクセル密度。
  const {totalMinutes,cumulativePixels}=variableTimeline(channels,start,end)
  const bodyHeight=cumulativePixels[totalMinutes]
  guide.style.setProperty('--body-height',`${bodyHeight}px`)

  const times=document.createElement('div');times.className='times'
  for(let minute=0;minute<=totalMinutes;minute+=60){
    const tick=document.createElement('div');tick.className='time';tick.style.top=`${cumulativePixels[minute]}px`
    const t=new Date(start+minute*60000);tick.textContent=`${pad(t.getHours())}:00`;times.append(tick)
    const line=document.createElement('div');line.className='grid-line';line.style.top=`${48+cumulativePixels[minute]}px`;guide.append(line)
  }
  guide.append(times)
  for(const channel of channels){
    const col=document.createElement('div');col.className='column'
    for(const p of channel.programs){const a=Math.max(start,new Date(p.startAt).getTime()),b=Math.min(end,new Date(p.endAt).getTime());if(b<=a)continue
      const first=Math.max(0,Math.floor((a-start)/60000)),last=Math.min(totalMinutes,Math.ceil((b-start)/60000))
      const height=Math.max(2,cumulativePixels[last]-cumulativePixels[first]-2),meta=genreMeta[genreKey(p.genreCode)]
      const sizeClass=height>=52?'with-badge':height<36?'tiny':'compact'
      const dimmed=!matchesProgram(p)
      const box=document.createElement('article');box.className=`program ${meta.className} ${sizeClass}${dimmed?' dimmed':''}`;box.style.top=`${cumulativePixels[first]}px`;box.style.height=`${height}px`;box.title=`${p.genreName||meta.name}: ${p.title}`
      box.tabIndex=0;box.setAttribute('role','button');box.setAttribute('aria-label',`${channel.name} ${p.title}の詳細`)
      box.addEventListener('click',()=>showProgramDetails(p,channel));box.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();showProgramDetails(p,channel)}})
      const badge=height>=52?`<span class="genre-badge">${escapeHtml(p.genreName||meta.name)}</span>`:''
      box.innerHTML=`<div class="program-meta"><time>${pad(new Date(p.startAt).getHours())}:${pad(new Date(p.startAt).getMinutes())}–${pad(new Date(p.endAt).getHours())}:${pad(new Date(p.endAt).getMinutes())}</time>${badge}</div><strong>${escapeHtml(p.title)}</strong>`;col.append(box)} guide.append(col)
  }
  if(!channels.length)guide.innerHTML+='<div class="message">該当する番組がありません</div>'
  const now=Date.now();if(now>=start&&now<end){const minute=Math.min(totalMinutes,Math.max(0,Math.floor((now-start)/60000))),top=48+cumulativePixels[minute];const line=document.createElement('div');line.className='now';line.style.top=`${top}px`;guide.append(line);if(scrollToNowRequested){requestAnimationFrame(()=>{$('viewport').scrollTop=Math.max(0,top-$('viewport').clientHeight*.3)});scrollToNowRequested=false}}
  else scrollToNowRequested=false
}
function renderNowNext(channels,matchesProgram){
  guide.hidden=true;const container=$('now-next');container.hidden=false;container.innerHTML=''
  const now=Date.now()
  for(const channel of channels){
    const programs=[...channel.programs].sort((a,b)=>new Date(a.startAt)-new Date(b.startAt))
    const current=programs.find(program=>new Date(program.startAt).getTime()<=now&&now<new Date(program.endAt).getTime())
    const next=programs.find(program=>new Date(program.startAt).getTime()>now)
    const row=document.createElement('section');row.className='now-next-row'
    const heading=document.createElement('h3');heading.textContent=channel.name;row.append(heading)
    for(const [label,program] of [['現在',current],['次',next]]){
      const card=document.createElement('button');card.type='button';card.className='now-next-program'
      if(program){const start=new Date(program.startAt);card.classList.toggle('dimmed',!matchesProgram(program));card.innerHTML=`<span>${label} ${pad(start.getHours())}:${pad(start.getMinutes())}</span><strong>${escapeHtml(program.title)}</strong>`;card.onclick=()=>showProgramDetails(program,channel)}
      else{card.disabled=true;card.innerHTML=`<span>${label}</span><strong>番組情報なし</strong>`}
      row.append(card)
    }
    container.append(row)
  }
  if(!channels.length)container.innerHTML='<div class="message">表示するチャンネルがありません</div>'
}
function setViewMode(mode){
  viewMode=mode;$('view-guide').classList.toggle('active',mode==='guide');$('view-now-next').classList.toggle('active',mode==='now-next')
  if(mode==='now-next'){
    const now=Date.now()
    if(!schedule||now<new Date(schedule.startAt).getTime()||now>=new Date(schedule.endAt).getTime()){showCurrentTime();return}
  }
  render()
}
function escapeHtml(s){const e=document.createElement('span');e.textContent=s;return e.innerHTML}
dateInput.value=broadcastToday();$('prev').onclick=()=>shift(-1);$('next').onclick=()=>shift(1);$('today').onclick=showCurrentTime;$('now').onclick=showCurrentTime;$('reload').onclick=()=>load(dateInput.value);$('epg-refresh').onclick=refreshEpg;$('view-guide').onclick=()=>setViewMode('guide');$('view-now-next').onclick=()=>setViewMode('now-next');dateInput.onchange=()=>load(dateInput.value);$('band').onchange=render;$('program-search').oninput=event=>{searchQuery=event.target.value.trim().toLocaleLowerCase('ja');render()};$('favorite-only').onchange=event=>{favoriteOnly=event.target.checked;saveChannelPreferences();render()};$('genre-filter-clear').onclick=()=>{selectedGenres.clear();saveGenreSelection();buildGenres();render()};$('dialog-close').onclick=()=>$('program-dialog').close();$('program-dialog').onclick=event=>{if(event.target===$('program-dialog'))$('program-dialog').close()};document.querySelectorAll('[data-channel-selection]').forEach(button=>button.onclick=()=>selectChannelGroup(button.dataset.channelSelection));load(null)
