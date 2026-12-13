import { useEffect, useId, useRef, useState } from 'react'

type MermaidApi = typeof import('mermaid').default
type MermaidTheme = 'light' | 'dark'

let mermaidPromise: Promise<MermaidApi> | null = null
let initializedTheme: MermaidTheme | null = null
let renderChain: Promise<void> = Promise.resolve()

function enqueue(task: () => Promise<void>): Promise<void> {
  const run = renderChain.then(task, task)
  renderChain = run.then(
    () => undefined,
    () => undefined
  )
  return run
}

export function MermaidDiagram({
  source,
  theme,
}: {
  source: string
  theme: MermaidTheme
}) {
  const svgRef = useRef<HTMLDivElement>(null)
  const rawId = useId()
  const [rendered, setRendered] = useState(false)

  useEffect(() => {
    let cancelled = false
    setRendered(false)
    if (svgRef.current) svgRef.current.innerHTML = ''

    const run = async () => {
      try {
        mermaidPromise ??= import('mermaid').then((mod) => mod.default)
        const mermaid = await mermaidPromise
        await enqueue(async () => {
          if (cancelled) return
          if (initializedTheme !== theme) {
            mermaid.initialize({
              startOnLoad: false,
              theme: theme === 'dark' ? 'dark' : 'default',
              securityLevel: 'strict',
              suppressErrorRendering: true,
            })
            initializedTheme = theme
          }
          const id = `md-mermaid-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`
          const { svg } = await mermaid.render(id, source)
          if (cancelled || !svgRef.current) return
          svgRef.current.innerHTML = svg
          setRendered(true)
        })
      } catch {
        if (!cancelled) setRendered(false)
      }
    }

    void run()
    return () => {
      cancelled = true
    }
  }, [source, theme, rawId])

  return (
    <div className='mermaid-block' data-mermaid-block=''>
      <div ref={svgRef} />
      {rendered ? null : (
        <pre>
          <code>{source}</code>
        </pre>
      )}
    </div>
  )
}
