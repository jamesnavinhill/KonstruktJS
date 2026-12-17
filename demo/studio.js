import {axisLimits} from '../src/index.js'
import {attachIcons} from './icons.js'
import {makeViewer} from './viewer.js'
import {bridgeGround,catalog,example,modelOptions,visible} from './catalog.js'
import {presets} from './presets.js'
import {pathEditor} from './editor.js'
import {exportGlb} from './export.js'

attachIcons()
const $=id=>document.getElementById(id)
const params=new URLSearchParams(location.search)
const plate=params.has('plate')
const selected=kind=>catalog.find(c=>c.kind===kind)??catalog[0]
const title=s=>s[0].toUpperCase()+s.slice(1).replaceAll('-',' ')
const status=(text,error=false)=>{
  $('status').classList.toggle('error',error)
  $('status').textContent=text
}
const comma=n=>n.toLocaleString('en-US')
function listParts(plan) {
  const counts=new Map()
  for(const p of plan.parts)counts.set(p.role,(counts.get(p.role)??0)+1)
  const rows=[]
  for(const [role,count] of counts) {
    const term=document.createElement('span')
    const value=document.createElement('b')
    term.textContent=title(role)
    value.textContent=comma(count)
    rows.push(term,value)
  }
  $('parts').replaceChildren(...rows)
}
function metrics(m) {
  $('stats').textContent=m.pathLength.toFixed(2)+' m  ·  '+comma(m.members)+(m.members===1?' part':' parts')+'  ·  '+comma(m.triangles)+' tris'
  $('report').textContent=[
    'Structure · '+m.batches+(m.batches===1?' batch':' batches'),
    comma(m.vertices)+' vertices · '+m.buildMs.toFixed(1)+' ms CPU build',
    'Last frame · '+m.calls+' scene draws',
    comma(m.sceneTriangles)+' scene triangles',
    'Frame '+m.frames+' · '+m.frameMs.toFixed(1)+' ms CPU submit',
    'WebGL 2 · 30 fps limit · idle on rest'
  ].join('\n')
  if(plate)window.metrics=m
  document.body.dataset.frames=m.frames
}

const finishes={natural:'Natural',honey:'Honey',smoked:'Smoked',wire:'Wireframe'}
const slopeField={key:'slope',label:'Terrain slope',min:-14,max:18,step:.5,unit:'%'}
function recover() {
  const state=example(params.get('kind'),params.get('preset'))
  if(!params.has('recipe'))return state
  const data=JSON.parse(params.get('recipe'))
  if(!Array.isArray(data.points)||data.points.length>1200||data.points.length<2)
    throw new Error('Invalid path.')
  state.points=data.points.map(p=>{
    if(!Number.isFinite(p.x)||!Number.isFinite(p.z))throw new Error('Invalid path point.')
    return {x:p.x,z:p.z}
  })
  for(const field of [...selected(state.kind).fields,slopeField]) {
    const key=field.key,value=key==='slope'?data.slope:data.options?.[key]
    if(value===undefined)continue
    if(field.values?!field.values.includes(value):field.min!==undefined?
      !Number.isFinite(value)||value<field.min||value>field.max:typeof value!=='boolean')throw new Error('Invalid '+field.label)
    if(key==='slope')state.slope=value
    else state.options[key]=value
  }
  return state
}
function matchPreset(recipe) {
  const json=JSON.stringify(recipe)
  for(const [id] of presets[recipe.kind]??[['original']]) {
    if(json===JSON.stringify(example(recipe.kind,id)))return id
  }
  return 'custom'
}
function asLink(recipe,viewer) {
  const url=new URL(location.pathname,location.href)
  url.searchParams.set('kind',recipe.kind)
  const id=matchPreset(recipe)
  if(id==='custom')url.searchParams.set('recipe',JSON.stringify(recipe))
  else if(id!=='original')url.searchParams.set('preset',id)
  if(viewer.style!=='natural')url.searchParams.set('style',viewer.style)
  if(!viewer.garden)url.searchParams.set('garden','off')
  return url.href
}
function snippet({kind,points,options,slope},style,progress) {
  options=modelOptions({kind,points,options})
  const survey=kind==='timberBridge'?'const {soil:heightAt} = ('+bridgeGround.toString()+')(points, '+slope+')':
    'const heightAt = (x, z) => '+(slope?'x * '+slope+' / 100':'0')+(kind==='courtWall'?' + z * 0.25':kind==='hillside'?' + Math.min(1.3, Math.max(0, (x + 1.4) * .43))':'')
  const tint=style==='smoked'?'0x836452, stone: 0x9ca5b3':style==='honey'?'0xffd69a, stone: 0xffdfa8':
    ['stairs','boardwalk','shoreRamp','revetment'].includes(kind)?'0xc0ad99':'0xffffff'
  const animated=progress!==null
  const placement=animated?`const assembly = createAssemblyRig(model, { progress: ${+progress.toFixed(3)} })
scene.add(assembly.group)

// Call once per update with the frame interval in seconds.
function advanceAssembly(dt) {
  if (assembly.progress === 1) return
  assembly.setProgress(Math.min(1, assembly.progress + dt / 4))
  if (assembly.progress === 1) {
    assembly.dispose()
    scene.add(model.group)
  }
}

// On removal, stop calling advanceAssembly and dispose both.
// assembly.dispose()
// model.dispose()`:`scene.add(model.group)

// On removal: model.dispose()`
  return `import { buildStructure, createFinishes${animated?', createAssemblyRig':''} } from 'konstruktjs'

const points = [
  ${points.map(p=>'{ x: '+p.x+', z: '+p.z+' }').join(',\n  ')}
]
const options = ${JSON.stringify(options,null,2)}
${survey}
const model = buildStructure('${kind}', points, options, heightAt)
const finishes = createFinishes()
finishes.apply(model.group, { wood: ${tint} })
${placement}
// After the last model: finishes.dispose()`
}

async function start() {
  const viewer=await makeViewer($('view'),metrics)
  $('view').addEventListener('status',e=>status(e.detail))
  let recipe,timeout,started=false
  function syncLink() {
    if(started && !plate)history.replaceState(null,'',asLink(recipe,viewer))
  }
  function commit(next,refit=false) {
    clearTimeout(timeout)
    try {
      const model=viewer.build(next,refit)
      const {plan}=model
      if(!plate)listParts(plan)
      let summary=''
      if(plan.rotunda)summary=plan.columns.length+' columns · '+plan.connectors[0].width.toFixed(2)+' m clear at entrance'
      if(plan.arches)summary=plan.arches.length+(plan.arches.length===1?' arch':' arches')+' · '+(plan.sill?'Raised sill':'Open at ground level')
      if(plan.stair)summary=plan.stair.steps+' steps · '+(plan.stair.riser*100).toFixed(1)+' cm per rise'
      if(plan.niches&&!plan.portal)summary=plan.sections.length+(plan.sections.length===1?' bay':' bays')+' · '+(plan.buttresses.length||'no')+(plan.buttresses.length===1?' buttress':' buttresses')
      if(plan.portal)summary=plan.portal.width.toFixed(2)+' m span · '+(plan.portal.crownY-plan.portal.sillY).toFixed(2)+' m at crown'
      if(plan.arch)summary=plan.arch.clearSpan.toFixed(2)+' m clear · '+plan.arch.clearRise.toFixed(2)+' m rise'
      if(plan.road)summary=plan.road.overallWidth.toFixed(2)+' m overall · '+plan.road.width.toFixed(2)+' m lane'
      if(plan.junction)summary=(plan.junction.grade*100).toFixed(1)+'% grade · '+plan.junction.branchAngle+'° branch'
      if(plan.roundabout)summary=plan.roundabout.arms+' approaches · '+(2*plan.roundabout.islandRadius).toFixed(2)+' m island'
      if(plan.driveway)summary=(plan.driveway.trackSpacing-plan.driveway.trackWidth).toFixed(2)+' m open centre · '+plan.parts.length+' slabs'
      if(plan.drain)summary=(plan.drain.fall*100).toFixed(1)+' cm fall · outlet at '+plan.drain.outlet
      if(plan.basin)summary=plan.basin.volume.toFixed(2)+' m³ · '+plan.basin.area.toFixed(2)+' m² clear area'
      if(plan.stonePath)summary=plan.stonePath.width.toFixed(2)+' m clear · '+plan.length.toFixed(2)+' m along path'
      if(plan.vault)summary=plan.vault.passages.length+' × '+plan.vault.passages[0].clearSpan.toFixed(2)+' m clear · '+plan.vault.clearHeight.toFixed(2)+' m crown'
      if(plan.labyrinth)summary=plan.labyrinth.circuits+' circuits · '+plan.labyrinth.length.toFixed(1)+' m walk'
      if(plan.bond)summary=plan.bond.courses.length+' courses · '+plan.bond.finish
      if(plan.gazebo)summary=plan.gazebo.sides+' posts · '+plan.gazebo.steps.length+' approach steps'
      if(plan.plaza)summary=plan.parts.length+' pieces · '+plan.width.toFixed(2)+' m wide'
      if(plan.playFrame)summary=plan.playFrame.mode==='swing'?plan.playFrame.seats.length+' suspended · '+plan.playFrame.ropeLength.toFixed(2)+' m drop':plan.playFrame.mode+' · '+plan.width.toFixed(2)+' m wide'
      if(plan.shelter)summary=plan.shelter.bayCount+' bays · '+(plan.shelter.racks.length?plan.shelter.racks.length+' cycle stands':plan.shelter.roof.shape+' roof')
      if(plan.radialSteps)summary=plan.radialSteps.steps+' steps · '+(plan.radialSteps.riser*100).toFixed(1)+' cm per rise'
      if(plan.greenhouse)summary=plan.greenhouse.bayCount+' bays · '+plan.greenhouse.skin+' covering'
      if(plan.timberBridge)summary=plan.timberBridge.bayCount+' bays · '+plan.width.toFixed(2)+' m deck'
      if(plan.culvert)summary=plan.culvert.clearSpan.toFixed(2)+' m span · '+plan.culvert.clearHeight.toFixed(2)+' m headroom'
      if(next.kind==='revetment')summary=plan.footings.length+' driven piles · water on the '+plan.profile.waterSide
      if(next.kind==='shoreRamp')summary=(plan.profile.grade*100).toFixed(1)+'% grade · '+plan.surfaces.length+' planks'
      if(next.kind==='dryStone'&&next.options.coping==='flat')summary=plan.crowns.length+' slabs · '+plan.crowns[0].width.toFixed(2)+' m wide'
      if(plan.pool)summary=plan.pool.volume.toFixed(1)+' m³ · '+plan.pool.area.toFixed(1)+' m² water surface'
      if(plan.gates?.[0]?.leaves?.length) {
        const gate=plan.gates[0]
        summary=gate.width.toFixed(2)+' m between jambs · '+(gate.clearWidth<.001?'Closed':gate.clearWidth.toFixed(2)+' m clear')
      }
      if(next.kind==='courtWall')summary=plan.sections.length+(plan.sections.length===1?' panel':' panels')+' · two ground profiles'
      if(next.kind==='wireTrellis'&&next.options.mount==='wall')summary='The display wall is excluded from the GLB.'
      if(next.kind==='hillside')summary=plan.sections.map(s=>s.profileId==='stairs'?s.steps+' steps':title(s.profileId)).join(' → ')
      if(next.kind==='wall'&&next.options.openingWidth>0&&!plan.opening)summary='The wall is too low or too short for an arch.'
      if(plan.opening && Math.abs(plan.opening.width-next.options.openingWidth)>.001)summary='Arch fitted to '+plan.opening.width.toFixed(2)+' m.'
      if(plan.rows && next.options.rows>plan.rows)summary='Fitted '+plan.rows+' rows across the available width.'
      $('summary').hidden=!summary
      $('summary').textContent=summary
      recipe=structuredClone(next)
      if($('preset'))$('preset').value=matchPreset(recipe)
      status('')
      document.body.dataset.kind=recipe.kind
      syncLink()
      return true
    } catch(error) {
      status(error.message,true)
      return false
    }
  }
  function select(kind,mode='design',preset) {
    if(!commit(example(kind,preset),true))return false
    if(mode!=='design')viewer.frame(mode)
    if(!plate)show()
    return true
  }
  if(plate) {
    window.viewer=viewer
    window.select=(kind,mode,preset)=>{if(!select(kind,mode,preset))throw new Error($('status').textContent)}
    window.select(params.get('kind'),params.get('view')??'design',params.get('preset'))
    return
  }
  const toggleGarden=()=>{
    viewer.setGarden(!viewer.garden)
    $('garden').setAttribute('aria-pressed',String(viewer.garden))
    syncLink()
  }
  const aliases={
    deadHedge:'brush fence brushwood benjeshecke totholz reisig prunings',wattle:'flechtzaun willow woven',
    livingWillow:'weiden weide willow living',hurdle:'hazel haselnuss',fascine:'faschine brush bundle',
    estateFence:'wrought iron villa gate masonry ironwork zaun hoftor schmiedeeisen eisentor gartenzaun schmiedezaun sockel gründerzeit',
    rotunda:'monopteros temple lookout belvedere rundtempel tempel säulen kolonnade pavillon',
    arcade:'arcades laubengang arkaden rundbogen torbogen spitzbogen ruin ruine ruinenmauer gothic arch arches',
    gardenPortal:'dresden loschwitz torbogen pforte gartentor arch door gate wicket ironwork',
    vineyardWall:'hangmauer stützmauer stuetzmauer weinberg elberadweg dresden terrace sandstone retaining arch buttress',
    balustrade:'baluster parapet stone terrace railing brüstung sandstein geländer',
    terraceStairs:'freitreppe treppe sandstein aufgang wing walls steps stairs terrace stairway retaining',
    terraceRail:'lattenzaun kreuzzaun jägerzaun jaegerzaun lattice iron pipe metal railing geländer ufer handrail',
    yardFence:'paddock round pen koppel pferdezaun roundpen pferdekoppel picket garden gate zaun hoftor gartenpforte lattenzaun staketenzaun',picket:'garden gate garden fence',
    courtWall:'mauer plaster sandstone retaining brick ziegel ziegelmauer backstein dachziegel klinker tile',dryStone:'trockenmauer drystone',boulders:'rock stones felsen',
    ropeRail:'geländer railing net',archBridge:'brücke bridge holzbrücke steinbrücke masonry canal',suspensionBridge:'hängebrücke rope bridge',
    shoreRamp:'uferrampe steg anleger gangway landing pier dock',boardwalk:'steg anleger pier dock',
    drain:'entwässerung rinne schlitzrinne drainage gully channel grate rost regenwasser kies kiesdrainage gravel trench',
    culvert:'durchlass unterführung straße brücke bach graben flügelmauer culvert skew bridge creek stream',
    revetment:'ufer uferverbau bohlwand spundwand kai quay timber retaining wall piles creek',
    road:'straße strasse weg fahrbahn kies gravel asphalt bankett bordstein rinne shoulder gutter curb',
    roadJunction:'t kreuzung einmündung abzweig abzweigung straße weg street road crossing path branch junction kerb',
    roundabout:'kreisverkehr kreisel insel mittelinsel zebrastreifen street junction crossing rotary traffic circle',
    driveway:'einfahrt spurweg radspur zweispurig betonplatten driveway wheel tracks farm access',
    stonePath:'plattenweg bruchstein natursteinplatten trockenmauer gartenweg wasserlauf bachlauf feldstein pflastersteine cobbles flagstones stone stream rill alley',
    vault:'schleuse schleusenbrücke tonnengewölbe gewölbegang tunnel sluice floodgate gates stone barrel underpass',
    labyrinth:'steinlabyrinth labyrinth circles maze irrgarten kreise begehbar',
    bondedWall:'eckverband mauerecke hochbeet steinbeet bruchstein putz kalkputz gartenmauer brick repairs patched lime raised bed corner planting rubble',
    gazebo:'pavillon sockel stufen holzpavillon gartenlaube achteck hexagon octagon timber pavilion steps',
    plaza:'platz pflaster mosaik baumscheibe baumrost insel rechteck dreieck rund medallion diamond square tree grate paving mosaic planting island',
    playFrame:'swing climbing net arch holzschaukel schaukel seil kletterbogen seilklettergerüst spielplatz',
    shelter:'wartehalle unterstand holzunterstand fahrrad markthalle pavilion cycling shelter bus stop shed racks market',
    greenhouse:'gewächshaus folientunnel glashaus bogenhaus polytunnel hothouse glasshouse canopy',
    radialSteps:'gartentreppe fächertreppe gebogen amphitheater arena curved stairs amphitheatre fan seating',
    arborGate:'gartenpforte holztor tor zaun pergolapforte rankbogen gate arch trellis wicket door',
    timberBridge:'holzbrücke gedeckt überdacht fachwerksteg holzsteg truss timber arcade covered footbridge',
    basin:'becken brunnen wandbrunnen steinbecken springbrunnen trog wasserstelle wasser spiegelbecken kneipp fountain tap jet water trough reflecting pool wading',
    playTower:'spielplatz tower playground',slide:'rutsche playground',ladder:'leiter playground',climbingNet:'netz playground',
    roseArch:'rosenbogen',vineArbor:'laubengang weinreben',wireTrellis:'spalier rankhilfe',raisedBed:'hochbeet',
    bench:'bank garden seat',lounge:'sofa couch',parasol:'umbrella sonnenschirm',shadeSail:'sonnensegel',
    rainBarrel:'regentonne water butt',clothesline:'wäscheleine',compostBin:'kompost',poolCoping:'pool edge beckenrand',
    pool:'schwimmbecken schwimmbad pool wasser lamellen abdeckung roll cover swimming stairs'
  }
  function cards(target,filter,query='') {
    target.replaceChildren()
    for(const entry of catalog) {
      if(filter&&entry.family!==filter)continue
      const haystack=[entry.name,entry.kind,entry.family,aliases[entry.kind]??'',...(presets[entry.kind]??[]).map(row=>row[1])].join(' ').toLowerCase()
      if(!query.trim().toLowerCase().split(/\s+/).every(word=>haystack.includes(word)))continue
      const btn=document.createElement('button')
      btn.className='card'
      btn.dataset.kind=entry.kind
      btn.setAttribute('aria-pressed',String(entry.kind===recipe.kind))
      const img=new Image()
      img.alt=''
      img.src='./docs/media/'+entry.kind+'.webp'
      btn.append(img,entry.name)
      btn.onclick=()=>{
        if(select(entry.kind))$('library').close()
      }
      target.append(btn)
    }
    if(target===$('cards'))$('empty').hidden=target.childElementCount>0
  }
  function show() {
    const entry=selected(recipe.kind)
    $('name').textContent=entry.name
    $('family').textContent=entry.family
    document.title=entry.name+' · KonstruktJS'
    document.querySelectorAll('.card').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.kind===entry.kind)))
    const active=$('strip').querySelector('[aria-pressed=true]')
    active?.scrollIntoView({block:'nearest',inline:'center'})
    document.querySelector('aside').scrollTop=0
    settings(false)
  }
  function settings(advanced) {
    const fields=[...selected(recipe.kind).fields]
    const axis=axisLimits(recipe.kind,recipe.options)
    if(axis&&!['rotunda','gazebo','labyrinth','radialSteps'].includes(recipe.kind))fields.unshift({key:'axis',label:recipe.kind==='roundabout'?'Arm reach':['parasol','rainBarrel'].includes(recipe.kind)?'Diameter':'Length',min:axis[0],max:axis[1],step:.01,unit:'m'})
    const box=$('settings')
    const details=document.createElement('details')
    details.open=advanced
    details.innerHTML='<summary>Construction details</summary>'
    box.replaceChildren()
    const variants=presets[recipe.kind]
    if(variants) {
      const row=document.createElement('label')
      row.className='row preset'
      const menu=document.createElement('select')
      menu.id='preset'
      menu.setAttribute('aria-label','Preset')
      for(const [key,name] of variants)menu.add(new Option(name,key))
      const custom=new Option('Custom','custom')
      custom.disabled=true
      menu.add(custom)
      menu.value=matchPreset(recipe)
      menu.onchange=()=>{
        if(commit(example(recipe.kind,menu.value),true))show()
        else menu.value=matchPreset(recipe)
      }
      row.append('Preset',menu)
      box.append(row)
    }
    const draft=structuredClone(recipe)
    function add(field,target) {
      const {key,label,values,min,max,step,unit}=field
      const [a,b]=draft.points
      const length=Math.hypot(b.x-a.x,b.z-a.z)
      const valuesFor=key==='axis'?{axis:length}:key==='slope'?draft:draft.options
      const row=document.createElement('label')
      row.className='row'
      row.append(label)
      target.append(row)
      row.dataset.key=key
      const input=document.createElement(values?'select':'input')
      input.setAttribute('aria-label',label)
      const update=(value,final)=>{
        valuesFor[key]=value
        if(key==='axis'){
          draft.points=draft.kind==='roundabout'?[a,{x:a.x+(b.x-a.x)*value/length,z:a.z+(b.z-a.z)*value/length}]:
            [-1,1].map(s=>({x:(a.x+b.x+(b.x-a.x)*s*value/length)/2,z:(a.z+b.z+(b.z-a.z)*s*value/length)/2}))
        }
        clearTimeout(timeout)
        const rebuild=()=>{
          if(!commit(draft,['axis','width','wings','rise','height','radius','roof','steps','parapet','profile','clearRise','capOverhang'].includes(key))) {
            if(final)settings(details.open)
          } else if(key==='mode'&&draft.kind==='playFrame'){
            settings(details.open)
          } else {
            for(const f of fields)box.querySelector('[data-key="'+f.key+'"]').hidden=!visible(f,draft.options)
          }
        }
        // The narrowest split-rail contacts need an expensive terrain solve.
        if(final)rebuild()
        else timeout=setTimeout(rebuild,selected(recipe.kind).family==='Split rail'?200:75)
      }
      if(values) {
        for(const [i,v] of values.entries())input.add(new Option(field.labels?.[i]??
          (key==='plinth'&&recipe.kind==='trellis'&&v==='left'?'On':title(v)),v))
        input.value=valuesFor[key]
        input.onchange=()=>update(values[input.selectedIndex],true)
      } else if(min!==undefined) {
        row.classList.add('slider')
        const out=document.createElement('output')
        row.append(out)
        input.type='range'
        Object.assign(input,{min,max,step,value:valuesFor[key]})
        const write=()=>{
          // A short return wall needs room for at least one post and cap.
          // Keep zero directly reachable by keyboard from the minimum length.
          if(field.minimumOn && input.valueAsNumber>0 && input.valueAsNumber<field.minimumOn)
            input.value=input.valueAsNumber<valuesFor[key]?0:field.minimumOn
          const v=input.valueAsNumber
          out.value=['crossfall','minFall','grade'].includes(key)?(v*100).toFixed(1)+'%':key==='progress'?Math.round(v*100)+'%':v.toFixed(step>=1?0:step===.5?1:step<.01||step===.025?3:2)+(unit?' '+unit:'')
          input.style.setProperty('--progress',((v-min)/(max-min)*100)+'%')
        }
        write()
        input.oninput=()=>{write();update(input.valueAsNumber,false)}
        input.onchange=()=>{write();update(input.valueAsNumber,true)}
      } else {
        input.type='checkbox'
        input.checked=valuesFor[key]
        input.onchange=()=>update(input.checked,true)
      }
      row.hidden=!visible(field,draft.options)
      row.append(input)
    }
    // Keep gutter width next to the inlet controls when changing profiles.
    const primaryCount=recipe.kind==='road'?7:6
    fields.forEach((f,i)=>add(f,i<primaryCount?box:details))
    const row=document.createElement('label')
    row.className='row'
    const finish=document.createElement('select')
    for(const [key,name] of Object.entries(finishes))finish.add(new Option(name,key))
    finish.value=viewer.style
    finish.onchange=()=>{viewer.setStyle(finish.value);syncLink()}
    row.append('Finish',finish)
    box.append(row)
    add(slopeField,box)
    if(fields.length>primaryCount)box.append(details)
  }
  try {
    if(!commit(recover(),true))throw new Error('Could not build that link.')
  } catch {
    if(!commit(example(params.get('kind')),true))throw new Error($('status').textContent)
    status('Invalid recipe. Showing the original example.',true)
  }
  if(params.get('garden')==='off')toggleGarden()
  if(Object.hasOwn(finishes,params.get('style')))viewer.setStyle(params.get('style'))
  if(['detail','top','side','end','far'].includes(params.get('view')))viewer.frame(params.get('view'))
  started=true
  cards($('strip'))
  show()
  $('browse').querySelector('small').textContent=catalog.length+' designs'
  $('browse').onclick=()=>{
    $('filters').replaceChildren()
    $('find').value=''
    let family
    const refresh=()=>cards($('cards'),family,$('find').value)
    $('find').oninput=refresh
    for(const filter of ['All',...new Set(catalog.map(c=>c.family))]){
      const btn=document.createElement('button')
      btn.textContent=filter
      btn.onclick=()=>{
        for(const other of $('filters').children)other.setAttribute('aria-pressed',String(btn===other))
        family=filter==='All'?null:filter
        refresh()
      }
      $('filters').append(btn)
    }
    $('filters').firstChild.click()
    $('library').showModal()
    $('library').scrollTop=0
  }
  if(params.has('catalog'))$('browse').click()
  for(const btn of document.querySelectorAll('[data-close]'))btn.onclick=()=>btn.closest('dialog').close()
  for(const dialog of document.querySelectorAll('dialog'))dialog.onclick=e=>{
    if(e.target===dialog&&!dialog.matches(':hover'))dialog.close()
  }
  const scroll=direction=>$('strip').scrollBy({left:direction*$('strip').clientWidth*.8,behavior:'smooth'})
  $('next').onclick=()=>scroll(1)
  $('prev').onclick=()=>scroll(-1)
  $('garden').onclick=toggleGarden
  $('stats').onclick=()=>{
    $('metrics').hidden=!$('metrics').hidden
    $('stats').setAttribute('aria-expanded',String(!$('metrics').hidden))
  }
  $('fit').onclick=()=>viewer.frame()
  $('top').onclick=()=>viewer.frame('top')
  $('detail').onclick=()=>viewer.frame('detail')
  $('reset').onclick=()=>{
    viewer.setStyle('natural')
    select(recipe.kind)
    if(!viewer.garden)toggleGarden()
  }
  const edit=pathEditor(points=>{
    const ok=commit({...recipe,points},true)
    if(ok)show()
    return ok
  },status,points=>{
    try {
      viewer.build(points?{...recipe,points}:recipe,true)
      status('')
    } catch (e) {status(e.message,true)}
  })
  $('edit').onclick=()=>{clearTimeout(timeout);viewer.stop();edit(recipe,viewer.current.plan)}
  $('code').onclick=()=>{
    const progress=viewer.assemblyProgress
    viewer.stop();viewer.invalidate(true)
    const input=$('includeAssembly')
    input.checked=progress!==null
    const refresh=()=>{
      $('snippet').textContent=snippet(recipe,viewer.style,input.checked?progress??0:null)
    }
    input.onchange=refresh
    refresh()
    $('source').showModal()
  }
  async function copy(btn,text) {
    const original=btn.lastChild.textContent
    try {
      await navigator.clipboard.writeText(text)
      btn.lastChild.textContent='Copied'
      btn.disabled=true
      setTimeout(()=>{btn.lastChild.textContent=original;btn.disabled=false},1300)
    } catch {window.prompt('Copy the text below',text)}
  }
  $('copy').onclick=()=>copy($('copy'),$('snippet').textContent)
  $('copyLink').onclick=()=>copy($('copyLink'),asLink(recipe,viewer))
  $('export').onclick=async()=>{
    viewer.stop();viewer.invalidate(true)
    $('export').disabled=true
    status('Preparing the model…')
    try {await exportGlb(viewer.current);status('')}
    catch(e){status(e.message,true)}
    finally{$('export').disabled=false}
  }
}
start().catch(e=>{status(e.message,true);console.error(e)})
