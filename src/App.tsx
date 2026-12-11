import { lazy, Suspense, useEffect } from 'react'
import { HashRouter, Route, Routes, useLocation } from 'react-router-dom'
import { pedirArmazenamentoPersistente } from './db/db'
import { NavInferior } from './ui/componentes/NavInferior'
import { useDadosBase, type DadosBase } from './ui/dados'
import { TelaSessao } from './ui/sessao/TelaSessao'
import { BotaoMais } from './ui/componentes/BotaoMais'
import { Calendario } from './ui/telas/Calendario'
import { Comida } from './ui/telas/Comida'
import { Conquistas } from './ui/telas/Conquistas'
import { Dia } from './ui/telas/Dia'
import { FormRefeicao } from './ui/telas/FormRefeicao'
import { Hoje } from './ui/telas/Hoje'
import { Onboarding } from './ui/telas/Onboarding'
import { Treino } from './ui/telas/Treino'

// os gráficos são pesados: a tela Evolução só carrega quando for aberta
const Evolucao = lazy(() => import('./ui/telas/Evolucao').then((m) => ({ default: m.Evolucao })))
const Historico = lazy(() => import('./ui/telas/Historico').then((m) => ({ default: m.Historico })))
const HistoricoExercicio = lazy(() => import('./ui/telas/Historico').then((m) => ({ default: m.HistoricoExercicio })))
const EditarTreino = lazy(() => import('./ui/telas/EditarTreino').then((m) => ({ default: m.EditarTreino })))
const Mais = lazy(() => import('./ui/telas/Mais').then((m) => ({ default: m.Mais })))
const carregando = <p className="text-zinc-500">Carregando…</p>

export default function App() {
  const dados = useDadosBase()

  useEffect(() => {
    if (dados) void pedirArmazenamentoPersistente()
  }, [dados])

  if (dados === undefined) {
    return <div className="grid min-h-dvh place-items-center text-zinc-500">Carregando…</div>
  }
  if (dados === null) return <Onboarding />

  return (
    <HashRouter>
      <Layout dados={dados} />
    </HashRouter>
  )
}

function Layout({ dados }: { dados: DadosBase }) {
  const caminho = useLocation().pathname
  const emTreino = caminho.startsWith('/sessao')
  const emFormulario = caminho.startsWith('/comida/') || caminho.startsWith('/treino/editar')
  return (
    <>
      <main className={`mx-auto max-w-lg px-4 pt-[max(1.25rem,env(safe-area-inset-top))] ${emTreino ? 'pb-8' : 'pb-28'}`}>
        <Routes>
          <Route path="/sessao/:id" element={<TelaSessao dados={dados} />} />
          <Route path="/" element={<Hoje dados={dados} />} />
          <Route path="/treino" element={<Treino dados={dados} />} />
          <Route
            path="/treino/editar/:id"
            element={
              <Suspense fallback={carregando}>
                <EditarTreino key={caminho} dados={dados} />
              </Suspense>
            }
          />
          <Route
            path="/historico"
            element={
              <Suspense fallback={carregando}>
                <Historico dados={dados} />
              </Suspense>
            }
          />
          <Route
            path="/historico/exercicio/:id"
            element={
              <Suspense fallback={carregando}>
                <HistoricoExercicio dados={dados} />
              </Suspense>
            }
          />
          <Route path="/calendario" element={<Calendario dados={dados} />} />
          <Route path="/conquistas" element={<Conquistas dados={dados} />} />
          <Route path="/dia/:data" element={<Dia dados={dados} />} />
          <Route path="/comida" element={<Comida dados={dados} />} />
          <Route path="/comida/nova" element={<FormRefeicao dados={dados} />} />
          <Route path="/comida/:id" element={<FormRefeicao dados={dados} />} />
          <Route
            path="/evolucao"
            element={
              <Suspense fallback={carregando}>
                <Evolucao dados={dados} />
              </Suspense>
            }
          />
          <Route
            path="/mais"
            element={
              <Suspense fallback={carregando}>
                <Mais dados={dados} />
              </Suspense>
            }
          />
        </Routes>
      </main>
      {!emTreino && !emFormulario && <BotaoMais dados={dados} />}
      {!emTreino && <NavInferior />}
    </>
  )
}
