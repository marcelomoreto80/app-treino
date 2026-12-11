import { useEffect, useMemo, type ReactNode } from 'react'

const CORES = ['#a3e635', '#38bdf8', '#f472b6', '#facc15', '#fb923c']

export function Confete() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-50 overflow-hidden motion-reduce:hidden">
      <style>{`@keyframes cair{0%{transform:translateY(-10vh) rotate(0)}100%{transform:translateY(110vh) rotate(720deg)}}`}</style>
      {Array.from({ length: 40 }, (_, i) => (
        <span
          key={i}
          className="absolute top-0 block h-3 w-2 rounded-sm"
          style={{
            left: `${(i * 37) % 100}%`,
            background: CORES[i % CORES.length],
            animation: `cair ${2 + ((i * 7) % 15) / 10}s ${((i * 3) % 10) / 10}s ease-in forwards`,
          }}
        />
      ))}
    </div>
  )
}

/** Copo que enche conforme a fração (0 a 1+). */
export function Copo({ fracao }: { fracao: number }) {
  const nivel = Math.min(1, Math.max(0, fracao))
  return (
    <div className="relative h-28 w-20 shrink-0 overflow-hidden rounded-b-3xl rounded-t-lg border-4 border-agua/60 bg-zinc-800">
      <div
        className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-sky-600 to-agua transition-all duration-700"
        style={{ height: `${nivel * 100}%` }}
      />
      {nivel >= 1 && <span className="absolute inset-0 grid place-items-center text-2xl">✓</span>}
    </div>
  )
}

export function Barra({ fracao, cor = 'bg-energia' }: { fracao: number; cor?: string }) {
  return (
    <div className="h-4 overflow-hidden rounded-full bg-zinc-800">
      <div className={`h-full rounded-full ${cor} transition-all duration-700`} style={{ width: `${Math.min(1, fracao) * 100}%` }} />
    </div>
  )
}

/** Painel que sobe da parte de baixo da tela. */
export function Folha({ titulo, onFechar, children }: { titulo: string; onFechar: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex items-end bg-black/60" onClick={onFechar} role="dialog" aria-label={titulo}>
      <div
        className="mx-auto max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-zinc-900 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-2xl font-black">{titulo}</h2>
          <button type="button" onClick={onFechar} className="h-12 w-12 rounded-full bg-zinc-800 text-xl" aria-label="Fechar">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

/** Mostra uma imagem guardada no aparelho (Blob), liberando a memória ao sair. */
export function ImagemBlob({ blob, alt, className }: { blob: Blob; alt: string; className?: string }) {
  const url = useMemo(() => URL.createObjectURL(blob), [blob])
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  return <img src={url} alt={alt} className={className} />
}
