interface AccentHeadingProps {
  text: string
  accent: string
  dark?: boolean
  size?: string
}

/** Heading with a single accent-colored word. Text + accent always come from data. */
export function AccentHeading({
  text,
  accent,
  dark = false,
  size = 'text-3xl md:text-4xl',
}: AccentHeadingProps) {
  const [before, after] = text.split(accent)
  return (
    <h2 className={`${size} font-extrabold leading-[1.05] tracking-tight ${dark ? 'text-white' : ''}`}>
      {before}
      <span className="text-blue-400">{accent}</span>
      {after}
    </h2>
  )
}
