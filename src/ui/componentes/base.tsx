import type { ReactNode } from 'react'

export function Cartao({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-3xl bg-zinc-900 p-5 ring-1 ring-white/5 ${className}`}>{children}</section>
}

export function Titulo({ children }: { children: ReactNode }) {
  return <h2 className="mb-3 text-xs font-semibold uppercase tracking-widest text-zinc-400">{children}</h2>
}

export function Botao({
  children, onClick, desativado, variante = 'principal', tipo = 'button', className = '',
}: {
  children: ReactNode
  onClick?: () => void
  desativado?: boolean
  variante?: 'principal' | 'secundario'
  tipo?: 'button' | 'submit'
  className?: string
}) {
  const estilo =
    variante === 'principal'
      ? 'bg-energia text-zinc-950 active:scale-[0.98]'
      : 'bg-zinc-800 text-zinc-100 active:bg-zinc-700'
  return (
    <button
      type={tipo}
      onClick={onClick}
      disabled={desativado}
      className={`min-h-14 w-full rounded-2xl px-5 text-lg font-bold transition disabled:opacity-40 ${estilo} ${className}`}
    >
      {children}
    </button>
  )
}

export function Chip({
  ativo, onClick, children,
}: { ativo: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={ativo}
      className={`min-h-12 rounded-2xl px-4 text-base font-semibold ring-1 transition ${
        ativo ? 'bg-energia text-zinc-950 ring-energia' : 'bg-zinc-900 text-zinc-200 ring-white/10'
      }`}
    >
      {children}
    </button>
  )
}

export function CampoTexto({
  rotulo, valor, onChange, sufixo, tipo = 'decimal', placeholder,
}: {
  rotulo: string
  valor: string
  onChange: (v: string) => void
  sufixo?: string
  tipo?: 'decimal' | 'numeric' | 'text' | 'time' | 'date'
  placeholder?: string
}) {
  const htmlType = tipo === 'time' || tipo === 'date' ? tipo : 'text'
  return (
    <label className="block">
      <span className="mb-1 block text-sm text-zinc-400">{rotulo}</span>
      <span className="flex items-center rounded-2xl bg-zinc-800 px-4 ring-1 ring-white/5 focus-within:ring-energia">
        <input
          type={htmlType}
          aria-label={rotulo}
          inputMode={tipo === 'decimal' || tipo === 'numeric' ? tipo : undefined}
          value={valor}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          className="min-h-14 w-full bg-transparent text-2xl font-bold text-zinc-50 outline-none [color-scheme:dark]"
        />
        {sufixo && <span className="ml-2 text-lg text-zinc-400">{sufixo}</span>}
      </span>
    </label>
  )
}

export function Interruptor({
  rotulo, ligado, onChange, detalhe,
}: { rotulo: string; ligado: boolean; onChange: (v: boolean) => void; detalhe?: string }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!ligado)}
      aria-pressed={ligado}
      className="flex min-h-14 w-full items-center justify-between gap-4 text-left"
    >
      <span>
        <span className="block text-base font-semibold">{rotulo}</span>
        {detalhe && <span className="block text-sm text-zinc-400">{detalhe}</span>}
      </span>
      <span className={`relative h-8 w-14 shrink-0 rounded-full transition ${ligado ? 'bg-energia' : 'bg-zinc-700'}`}>
        <span className={`absolute top-1 h-6 w-6 rounded-full bg-white transition-all ${ligado ? 'left-7' : 'left-1'}`} />
      </span>
    </button>
  )
}

export function EmBreve({ fase, oQue }: { fase: number; oQue: string }) {
  return (
    <Cartao className="text-center">
      <p className="text-4xl">🚧</p>
      <p className="mt-2 text-lg font-semibold">{oQue}</p>
      <p className="text-zinc-400">Chega na fase {fase}.</p>
    </Cartao>
  )
}
