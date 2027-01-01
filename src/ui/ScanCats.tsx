import { cats, type Category } from '../domain/model'

export function ScanCats({
  value,
  onChange,
}: {
  value: Category[]
  onChange: (next: Category[]) => void
}) {
  const enabled = new Set(value?.length ? value : cats)
  return (
    <fieldset className="scan-cats">
      <legend>Автоматический разбор</legend>
      {cats.map((cat) => (
        <label key={cat} className="check">
          <input
            type="checkbox"
            checked={enabled.has(cat)}
            onChange={() =>
              onChange(
                enabled.has(cat)
                  ? value.filter((item) => item !== cat)
                  : cats.filter((item) => item === cat || enabled.has(item)),
              )
            }
          />
          {cat}
        </label>
      ))}
    </fieldset>
  )
}
