import { useEffect, useRef } from 'react'

// A textarea that grows with its content, so a long instruction isn't read
// through a four-line slot.
export function AutoTextarea({ value, onChange, readOnly, ...rest }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight + 2}px`
  }, [value])
  return <textarea ref={ref} value={value} onChange={onChange} readOnly={readOnly} {...rest} />
}
