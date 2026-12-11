/** Lê números digitados no formato brasileiro ("82,5", "1.250", " 90 "). */
export function lerNumeroBR(texto: string): number | undefined {
  const limpo = texto.trim().replace(/\s/g, '')
  if (!limpo) return undefined
  let normalizado = limpo
  if (limpo.includes(',')) {
    normalizado = limpo.replace(/\./g, '').replace(',', '.')
  } else if (/^\d{1,3}(\.\d{3})+$/.test(limpo)) {
    normalizado = limpo.replace(/\./g, '')
  }
  const n = Number(normalizado)
  return Number.isFinite(n) ? n : undefined
}

const fmt = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

/** 82.5 → "82,5"; 2850 → "2.850" */
export function formatarNumero(n: number): string {
  return fmt.format(n)
}

const fmtLitros = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })

/** Mililitros em litros, com até 2 casas: 250 → "0,25". */
export function formatarLitros(ml: number): string {
  return fmtLitros.format(ml / 1000)
}
