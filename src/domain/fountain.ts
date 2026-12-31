// Fountain markup is input only. Literary output still follows the Smirnova format.
// Keep line breaks so issue line numbers stay aligned with the imported source.
export function prepareImport(source: string) {
  const withoutBlocks = source
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n\r]/g, ''))
    .replace(/\[\[[\s\S]*?\]\]/g, (block) => (block.includes('\n') ? block.replace(/[^\n\r]/g, '') : ''))
  return withoutBlocks
    .split(/(\r\n|\n|\r)/)
    .map((part, i) => (i % 2 ? part : prepareLine(part)))
    .join('')
}

function prepareLine(line: string) {
  const trimmed = line.trim()
  if (/^={3,}$/.test(trimmed)) return ''
  const centered = /^>(.*)<$/.exec(trimmed)
  if (centered) return centered[1].trim()
  if (/^~/.test(trimmed)) return line.replace(/^(\s*)~/, '$1')
  if (/\S\s*\^\s*$/.test(trimmed)) return line.replace(/\s*\^\s*$/, '')
  return line
}
