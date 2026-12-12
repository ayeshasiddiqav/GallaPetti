import { Mic, Square } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type Audio, type Recording, canRecord, startRecording, stopSpeaking } from '../lib/voice'

// Tap once to start recording, tap again to stop (also stops by itself after maxMs).
// The parent gets the recorded audio, or an error code ('chotu_mic' / 'chotu_empty').
export function MicButton({
  big = false,
  label,
  maxMs = 15_000,
  disabled = false,
  onAudio,
  onError,
}: {
  big?: boolean
  label: string
  maxMs?: number
  disabled?: boolean
  onAudio: (audio: Audio) => void
  onError: (code: string) => void
}) {
  const { t } = useTranslation()
  const [recording, setRecording] = useState(false)
  const rec = useRef<Recording | null>(null)
  const timer = useRef<number | undefined>(undefined)

  // Leaving the screen while recording: stop the microphone.
  useEffect(() => () => {
    clearTimeout(timer.current)
    rec.current?.cancel()
  }, [])

  async function finish() {
    clearTimeout(timer.current)
    const r = rec.current
    rec.current = null
    setRecording(false)
    if (!r) return
    const audio = await r.stop()
    if (audio) onAudio(audio)
    else onError('chotu_empty')
  }

  async function toggle() {
    if (recording) return void finish()
    stopSpeaking() // don't record Chotu's own voice
    try {
      rec.current = await startRecording()
      setRecording(true)
      timer.current = window.setTimeout(() => void finish(), maxMs)
    } catch {
      onError('chotu_mic')
    }
  }

  if (!canRecord()) return null
  const text = recording ? t('chotu.listening') : label
  return big ? (
    <button
      type="button"
      onClick={() => void toggle()}
      disabled={disabled}
      aria-pressed={recording}
      className="flex flex-col items-center gap-2 disabled:opacity-50"
    >
      <span
        className={`flex h-24 w-24 items-center justify-center rounded-full text-parchment shadow-[0_4px_0_#5a2318] transition-colors ${recording ? 'animate-pulse bg-peacock' : 'bg-kumkum'}`}
      >
        {recording ? <Square size={36} fill="currentColor" aria-hidden="true" /> : <Mic size={44} aria-hidden="true" />}
      </span>
      <span className="text-lg font-bold">{text}</span>
    </button>
  ) : (
    <button
      type="button"
      onClick={() => void toggle()}
      disabled={disabled}
      aria-pressed={recording}
      aria-label={text}
      title={text}
      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl disabled:opacity-50 ${recording ? 'animate-pulse bg-peacock text-parchment' : 'text-rosewood-700 hover:bg-parchment-dark/60'}`}
    >
      {recording ? <Square size={22} fill="currentColor" aria-hidden="true" /> : <Mic size={26} aria-hidden="true" />}
    </button>
  )
}
