import { strToU8, zipSync } from 'fflate'
import {
  page,
  indents,
  keepsNext,
  coverParagraphs,
  paragraphs,
  type Paragraph,
  type Style,
} from './layout.ts'
import type { Project } from './model.ts'

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const mm = (n: number) => Math.round((n * 1440) / 25.4)
const escape = (s: string) =>
  s
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
const runStyle = `<w:rPr><w:rFonts w:ascii="${page.font}" w:hAnsi="${page.font}" w:cs="${page.font}" w:eastAsia="${page.font}"/><w:sz w:val="${page.pt * 2}"/><w:szCs w:val="${page.pt * 2}"/><w:lang w:val="ru-RU"/></w:rPr>`
const spacing = `<w:spacing w:before="0" w:after="0" w:line="${page.linePt * 20}" w:lineRule="exact"/>`
function style(k: Style) {
  const [left, right] = indents[k]
  const align = ['title', 'author', 'basis'].includes(k) ? 'center' : 'left'
  return `<w:style w:type="paragraph" w:styleId="${k}"><w:name w:val="Dubl ${k}"/><w:basedOn w:val="Normal"/><w:pPr>${keepsNext(k) ? '<w:keepNext/>' : ''}<w:keepLines/><w:widowControl/><w:suppressAutoHyphens/>${spacing}<w:ind w:left="${mm(left)}" w:right="${mm(right)}" w:firstLine="0"/><w:jc w:val="${align}"/></w:pPr>${runStyle}</w:style>`
}
function section(body: boolean) {
  const info = body ? '<w:headerReference w:type="default" r:id="header"/>' : ''
  return `<w:sectPr>${info}<w:type w:val="nextPage"/><w:pgSz w:w="${mm(page.width)}" w:h="${mm(page.height)}"/><w:pgMar w:top="${mm(page.top)}" w:right="${mm(page.right)}" w:bottom="${mm(page.bottom)}" w:left="${mm(page.left)}" w:header="${mm(page.header)}" w:footer="0" w:gutter="0"/>${body ? '<w:pgNumType w:fmt="decimal" w:start="1"/>' : ''}</w:sectPr>`
}
function paragraph(b: Paragraph, endCover = false, hold = false) {
  const spaces = '<w:p><w:pPr><w:keepNext/></w:pPr></w:p>'.repeat(b.gap)
  return (
    spaces +
    `<w:p><w:pPr><w:pStyle w:val="${b.kind}"/>${hold ? '<w:keepNext/>' : ''}${endCover ? section(false) : ''}</w:pPr><w:r><w:t xml:space="preserve">${escape(b.text)}</w:t></w:r></w:p>`
  )
}
function links(entries: Record<string, string>) {
  return `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${Object.entries(
    entries,
  )
    .map(([rel, target]) => `<Relationship Id="${rel}" Type="${R}/${rel}" Target="${target}"/>`)
    .join('')}</Relationships>`
}
export function word(p: Project, working = false) {
  const cover = coverParagraphs(p)
  const script = paragraphs(p, working)
  const body =
    cover.map((b, i) => paragraph(b, i === cover.length - 1)).join('') +
    script
      .map((b, i) =>
        paragraph(b, false, b.kind === 'dialogue' && ['aside', 'dialogue'].includes(script[i + 1]?.kind)),
      )
      .join('')
  const files: Record<string, string> = {
    '[Content_Types].xml': `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/></Types>`,
    '_rels/.rels': links({ officeDocument: 'word/document.xml' }),
    'word/_rels/document.xml.rels': links({ header: 'header1.xml', styles: 'styles.xml' }),
    'word/document.xml': `<w:document xmlns:w="${W}" xmlns:r="${R}"><w:body>${body}${section(true)}</w:body></w:document>`,
    'word/header1.xml': `<w:hdr xmlns:w="${W}"><w:p><w:pPr>${spacing}<w:jc w:val="right"/></w:pPr><w:fldSimple w:instr="PAGE"><w:r>${runStyle}<w:t>1</w:t></w:r></w:fldSimple></w:p></w:hdr>`,
    'word/styles.xml': `<w:styles xmlns:w="${W}"><w:style w:default="1" w:type="paragraph" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:suppressAutoHyphens/>${spacing}</w:pPr>${runStyle}</w:style>${(Object.keys(indents) as Style[]).map(style).join('')}</w:styles>`,
  }
  return zipSync(
    Object.fromEntries(Object.entries(files).map(([name, content]) => [name, strToU8(xml + content)])),
  )
}
