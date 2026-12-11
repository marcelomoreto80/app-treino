import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatarNumero } from '../../domain/numeros'

const diaMes = (data: string) => `${data.slice(8)}/${data.slice(5, 7)}`

export interface SerieGrafico {
  chave: string
  nome: string
  cor: string
  /** Só pontos, sem linha (ex.: pesagens do dia). */
  soPontos?: boolean
}

/** Gráfico de linha simples por data, no tema escuro do app. */
export function GraficoLinha({
  dados, series, unidade, altura = 220,
}: { dados: object[]; series: SerieGrafico[]; unidade: string; altura?: number }) {
  if (dados.length < 2) {
    return <p className="py-6 text-center text-sm text-zinc-500">Registre pelo menos duas vezes para ver o gráfico.</p>
  }
  return (
    <div style={{ height: altura }} className="-ml-3">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={dados} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="#27272a" vertical={false} />
          <XAxis dataKey="data" tickFormatter={diaMes} stroke="#71717a" fontSize={12} tickMargin={6} minTickGap={24} />
          <YAxis
            stroke="#71717a"
            fontSize={12}
            width={44}
            domain={[(min: number) => Math.floor(min - 1), (max: number) => Math.ceil(max + 1)]}
            tickFormatter={(v: number) => formatarNumero(v)}
          />
          <Tooltip
            contentStyle={{ background: '#18181b', border: '1px solid #3f3f46', borderRadius: 12 }}
            labelFormatter={(l) => diaMes(String(l))}
            formatter={(v, nome) => [`${formatarNumero(Number(v))} ${unidade}`, nome]}
          />
          {series.map((s) => (
            <Line
              key={s.chave}
              type="monotone"
              dataKey={s.chave}
              name={s.nome}
              stroke={s.soPontos ? 'transparent' : s.cor}
              strokeWidth={3}
              dot={s.soPontos ? { r: 3, fill: s.cor, stroke: 'none' } : false}
              activeDot={{ r: 5 }}
              connectNulls
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
