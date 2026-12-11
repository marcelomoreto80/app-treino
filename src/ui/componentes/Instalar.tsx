import { useEffect, useState } from 'react'
import { Botao, Cartao, Titulo } from './base'

interface EventoInstalar extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

function estaInstalado() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches
}

/** Cartão para instalar o app na tela inicial do Android. */
export function Instalar() {
  const [evento, setEvento] = useState<EventoInstalar>()
  const [instalado, setInstalado] = useState(estaInstalado)

  useEffect(() => {
    const aoOferecer = (e: Event) => {
      e.preventDefault()
      setEvento(e as EventoInstalar)
    }
    const aoInstalar = () => setInstalado(true)
    window.addEventListener('beforeinstallprompt', aoOferecer)
    window.addEventListener('appinstalled', aoInstalar)
    return () => {
      window.removeEventListener('beforeinstallprompt', aoOferecer)
      window.removeEventListener('appinstalled', aoInstalar)
    }
  }, [])

  async function instalar() {
    if (!evento) return
    await evento.prompt()
    const { outcome } = await evento.userChoice
    if (outcome === 'accepted') setInstalado(true)
    setEvento(undefined)
  }

  return (
    <Cartao>
      <Titulo>App no celular</Titulo>
      {instalado ? (
        <p className="text-energia">O app está instalado. Ele abre pelo ícone e funciona sem internet.</p>
      ) : evento ? (
        <>
          <p className="mb-3 text-zinc-300">Instale para abrir pelo ícone, em tela cheia, mesmo sem internet.</p>
          <Botao onClick={() => void instalar()}>Instalar o app</Botao>
        </>
      ) : (
        <p className="text-zinc-300">
          No Chrome do Android, toque no menu ⋮ e em "Instalar app" ou "Adicionar à tela inicial". Essa opção só aparece com o
          app aberto num endereço publicado (https).
        </p>
      )}
    </Cartao>
  )
}
