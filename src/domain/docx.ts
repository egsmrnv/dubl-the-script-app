const decode = (value: string) =>
  value
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")

export function documentXmlText(xml: string) {
  if (/<!DOCTYPE/i.test(xml)) throw Error('Неподдерживаемая структура документа.')
  const paragraphs: string[] = []
  const blocks = xml.match(/<w:p\b[^>]*\/>|<w:p\b[^>]*>[\s\S]*?<\/w:p>/g) || []
  for (const block of blocks) {
    let text = ''
    const tokens = block.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>|<w:(?:br|cr)\b[^>]*\/?>|<w:tab\b[^>]*\/?>/g)
    for (const token of tokens) {
      if (token[1] !== undefined) text += decode(token[1])
      else if (token[0].startsWith('<w:tab')) text += '\t'
      else text += '\n'
    }
    paragraphs.push(text)
  }
  return paragraphs.join('\n')
}
