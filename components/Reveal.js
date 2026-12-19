// Content remains visible even if scripts are blocked or an observer never runs.
export default function Reveal({children, className = ""}) {
  return <div className={`reveal inView ${className}`}>{children}</div>;
}
