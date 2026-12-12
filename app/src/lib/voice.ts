// Voice helpers using only browser features:
// - MediaRecorder records the microphone (sent to our server, which asks Gemini).
// - speechSynthesis reads Chotu's reply aloud, if the phone has a voice for the language.

export const canRecord = () =>
  typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined'

// First type the browser supports wins (Chrome/Edge: webm, iPhone Safari: mp4).
const TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']

export type Audio = { data: string; mimeType: string }
export type Recording = { stop: () => Promise<Audio | null>; cancel: () => void }

/** Starts recording. Throws if the microphone is not allowed. */
export async function startRecording(): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  const mimeType = TYPES.find((t) => MediaRecorder.isTypeSupported(t))
  const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
  const chunks: Blob[] = []
  rec.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data)
  }
  const done = new Promise<Blob>((resolve) => {
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop()) // turn the mic light off
      resolve(new Blob(chunks, { type: rec.mimeType || mimeType || 'audio/webm' }))
    }
  })
  rec.start()
  return {
    async stop() {
      if (rec.state === 'recording') rec.stop()
      const blob = await done
      if (blob.size < 1000) return null // a quick tap with no speech
      return { data: await toBase64(blob), mimeType: blob.type }
    },
    cancel() {
      if (rec.state === 'recording') rec.stop()
    },
  }
}

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '') // drop "data:audio/webm;base64,"
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
}

/** Reads text aloud in 'en' | 'kn' | 'hi'. Does nothing if the phone has no voice for it. */
export function speak(text: string, lang: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
  const synth = window.speechSynthesis
  const voices = synth.getVoices()
  const want = `${lang}-in`
  const voice =
    voices.find((v) => v.lang.replace('_', '-').toLowerCase() === want) ?? voices.find((v) => v.lang.toLowerCase().startsWith(lang))
  // Voices list known and no Kannada/Hindi voice: stay quiet rather than read it wrongly in English.
  if (voices.length > 0 && !voice) return
  synth.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = `${lang}-IN`
  if (voice) u.voice = voice
  synth.speak(u)
}

export function stopSpeaking() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel()
}
