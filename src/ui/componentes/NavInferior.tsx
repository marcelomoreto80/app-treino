import { NavLink } from 'react-router-dom'

const ITENS = [
  { para: '/', rotulo: 'Hoje', icone: '🏠' },
  { para: '/treino', rotulo: 'Treino', icone: '🏋️' },
  { para: '/comida', rotulo: 'Comida', icone: '🍳' },
  { para: '/evolucao', rotulo: 'Evolução', icone: '📈' },
  { para: '/mais', rotulo: 'Mais', icone: '⚙️' },
]

export function NavInferior() {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-white/5 bg-zinc-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <ul className="mx-auto flex max-w-lg">
        {ITENS.map((i) => (
          <li key={i.para} className="flex-1">
            <NavLink
              to={i.para}
              end={i.para === '/'}
              className={({ isActive }) =>
                `flex min-h-16 flex-col items-center justify-center text-xs font-semibold ${
                  isActive ? 'text-energia' : 'text-zinc-500'
                }`
              }
            >
              <span className="text-2xl leading-none">{i.icone}</span>
              {i.rotulo}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
