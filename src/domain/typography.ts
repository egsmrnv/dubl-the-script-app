export function remark(value: string) {
  let t = value
    .trim()
    .replace(/^\(\s*|\s*\)$/g, '')
    .trim()
  if (/^(?:з\.?\s*\/?\s*к\.?|за кадром|v\.?\s*o\.?|o\.?\s*[sc]\.?)$/iu.test(t)) t = 'за кадром'
  return '(' + t.slice(0, 1).toLowerCase() + t.slice(1) + ')'
}
export const unwrap = (s: string) =>
  s.replace(/^(?:«([^«»]*)»|"([^"]*)"|“([^“”]*)”|„([^„“]*)“)$/u, '$1$2$3$4')
