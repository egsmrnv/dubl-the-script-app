import {heading, type Project} from './model.ts'
import {rendered, type Analysis} from './resources.ts'

export function screenplay(p:Project){
  return [p.intro,...p.scenes.map(s=>{
    const lines=[heading(s,p)]
    for(const b of s.blocks){
      const k=b.attrs.kind
      if(k!=='dialogue'&&k!=='aside')lines.push('')
      lines.push(rendered(b,p))
    }
    return lines.join('\n')
  })].filter(Boolean).join('\n\n')
}
function field(value:string){
  const safe=/^\s*[=+@-]|^[\t\r\n]/.test(value)?"'"+value:value
  return '"'+safe.replaceAll('"','""')+'"'
}
export function csv(a:Analysis){
  const rows=[['Категория','Ресурс','Сцена','Локация','Время','Основание']]
  for(const r of a.records)for(const s of r.scenes){
    const evidence=r.cat==='Локации'?s.raw||s.location:a.byScene.get(s.id)?.find(i=>i.cat===r.cat&&i.name.toLowerCase()===r.name.toLowerCase())?.evidence
    rows.push([r.cat,r.name,s.number,s.location,s.time,evidence||''])
  }
  return '\ufeff'+rows.map(row=>row.map(field).join(';')).join('\r\n')
}

