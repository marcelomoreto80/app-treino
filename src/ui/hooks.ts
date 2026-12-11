import { useEffect, useState } from 'react'

/** Relógio que atualiza a tela; o tempo real vem sempre de Date.now(). */
export function useAgora(intervaloMs = 250): number {
  const [agora, setAgora] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), intervaloMs)
    return () => clearInterval(t)
  }, [intervaloMs])
  return agora
}

/** Mantém a tela ligada enquanto `ativo` for verdadeiro (Wake Lock API). */
export function useTelaLigada(ativo: boolean) {
  useEffect(() => {
    if (!ativo || !('wakeLock' in navigator)) return
    let trava: WakeLockSentinel | undefined
    let cancelado = false
    const pedir = async () => {
      try {
        trava = await navigator.wakeLock.request('screen')
        if (cancelado) await trava.release()
      } catch {
        // sem permissão ou bateria fraca: segue sem travar a tela
      }
    }
    const aoVoltar = () => {
      if (document.visibilityState === 'visible') void pedir()
    }
    void pedir()
    document.addEventListener('visibilitychange', aoVoltar)
    return () => {
      cancelado = true
      document.removeEventListener('visibilitychange', aoVoltar)
      void trava?.release()
    }
  }, [ativo])
}

let audio: AudioContext | undefined

/** Chame num toque do usuário para liberar o som no celular. */
export function prepararSom() {
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume()
  } catch {
    // sem áudio disponível
  }
}

/** Bipe + vibração (fim do descanso, troca de etapa). */
export function alertar(bipes = 2) {
  navigator.vibrate?.(Array.from({ length: bipes * 2 - 1 }, (_, i) => (i % 2 ? 120 : 250)))
  if (!audio) return
  for (let i = 0; i < bipes; i++) {
    const osc = audio.createOscillator()
    const vol = audio.createGain()
    const inicio = audio.currentTime + i * 0.3
    osc.frequency.value = 880
    vol.gain.setValueAtTime(0.0001, inicio)
    vol.gain.exponentialRampToValueAtTime(0.4, inicio + 0.02)
    vol.gain.exponentialRampToValueAtTime(0.0001, inicio + 0.22)
    osc.connect(vol).connect(audio.destination)
    osc.start(inicio)
    osc.stop(inicio + 0.25)
  }
}
