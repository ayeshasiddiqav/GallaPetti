import { Loader2, Send, UserPlus, Volume2, VolumeX, WifiOff } from 'lucide-react'
import { type FormEvent, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type CardStatus, ChotuCard } from '../components/ChotuCard'
import { MicButton } from '../components/MicButton'
import { NewCustomerSheet } from '../components/NewCustomerSheet'
import { Button, Card, Input } from '../components/plain'
import { useLedger } from '../db/useLedger'
import { type ChotuAction, chotuContext } from '../lib/chotu'
import { ChotuError, askChotu, chotuErrorKey } from '../lib/chotuApi'
import { type LiteIntent, liteAction, parseCommand } from '../lib/chotuLite'
import { formatMoney } from '../lib/formatMoney'
import { allSpellings } from '../lib/names'
import { getAllBalances } from '../lib/ledger'
import type { Nav } from '../lib/routes'
import { useDisplayName } from '../lib/useDisplayName'
import { type Audio, speak, stopSpeaking } from '../lib/voice'
import { recheckServer } from '../sync/syncEngine'
import { isOffline, setSyncState, useSyncState } from '../sync/syncStore'

// One question and Chotu's answer. Newest is shown first, right under the mic.
type Turn = {
  id: number
  heard: string // what the shopkeeper said or typed
  reply: string | null // Chotu's words (from Gemini)
  errorKey: string | null // or a friendly error (translated here)
  liteKey: string | null // or an offline-mode (Chotu Lite) sentence (translated here)
  liteName: string // {{name}} for liteKey
  examples: boolean // show the 3 example commands under this answer
  pick: { intent: LiteIntent; ids: string[] } | null // several customers match: show a button for each
  addNew: { intent: LiteIntent; name: string } | null // nobody matches: offer "Add new customer"
  action: ChotuAction | null
  status: CardStatus
}
type NewTurn = Partial<Omit<Turn, 'id' | 'status' | 'heard'>> & { heard: string }

// Answers that mean "Chotu online can't help right now" -> answer typed text with Chotu Lite.
const FALLBACK = ['chotu_offline', 'chotu_no_key', 'chotu_quota', 'chotu_busy', 'chotu_slow', 'chotu_failed', 'chotu_bad_model']
// Only these mean the AI itself is unavailable, so the screen switches to offline mode, for 60 s at most.
// (A network blip or one slow answer must not leave Chotu stuck in offline mode while the server is fine.)
const AI_DOWN = ['chotu_no_key', 'chotu_quota', 'chotu_busy', 'chotu_bad_model']
const AI_DOWN_MS = 60_000

// Kept outside the component so the chat survives switching tabs (not saved to disk).
const memory: { turns: Turn[]; voiceOn: boolean; nextId: number; serverDown: boolean } = { turns: [], voiceOn: true, nextId: 1, serverDown: false }

export function ChotuScreen({ nav }: { nav: Nav }) {
  const { t, i18n } = useTranslation()
  const data = useLedger()
  const dn = useDisplayName()
  const offline = isOffline(useSyncState())
  // While this screen shows offline mode, check every 5 s if the server is back (then the mic returns).
  useEffect(() => {
    if (!offline) return
    void recheckServer()
    const id = setInterval(() => void recheckServer(), 5000)
    return () => clearInterval(id)
  }, [offline])
  const [turns, setTurnsState] = useState(memory.turns)
  const [voiceOn, setVoiceOnState] = useState(memory.voiceOn)
  const [serverDown, setServerDownState] = useState(memory.serverDown)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState<false | 'text' | 'voice'>(false)
  const [adding, setAdding] = useState<{ turnId: number; intent: LiteIntent; name: string } | null>(null)
  const lang = i18n.language
  const lite = offline || serverDown // "Offline mode": no AI, simple typed commands only

  const setTurns = (f: (old: Turn[]) => Turn[]) => {
    memory.turns = f(memory.turns)
    setTurnsState(memory.turns)
  }
  const updateTurn = (id: number, change: Partial<Turn>) => setTurns((old) => old.map((x) => (x.id === id ? { ...x, ...change } : x)))
  const setVoiceOn = (on: boolean) => {
    memory.voiceOn = on
    setVoiceOnState(on)
    if (!on) stopSpeaking()
  }
  const setServerDown = (down: boolean) => {
    memory.serverDown = down
    setServerDownState(down)
    if (down)
      setTimeout(() => {
        memory.serverDown = false
        setServerDownState(false)
      }, AI_DOWN_MS)
  }

  function addTurn(turn: NewTurn) {
    const full: Turn = {
      reply: null, errorKey: null, liteKey: null, liteName: '', examples: false, pick: null, addNew: null, action: null,
      ...turn, id: memory.nextId++, status: 'open',
    }
    setTurns((old) => [full, ...old].slice(0, 30))
    const say = sayText(full)
    if (say && memory.voiceOn) speak(say, lang)
  }

  function sayText(turn: Turn): string {
    if (turn.reply) return turn.reply
    if (turn.errorKey) return t(turn.errorKey)
    if (turn.liteKey) return t(turn.liteKey, { name: turn.liteName })
    return ''
  }

  // Chotu Lite: understand the typed text on this phone, with no internet.
  function askLite(q: string) {
    if (!data) return
    // Every spelling of every customer (English, Kannada, Hindi) is searched, so any script finds them.
    const r = parseCommand(q, data.customers.flatMap((c) => allSpellings(c).map((name) => ({ id: c.id, name }))))
    if (r.kind === 'unclear') return addTurn({ heard: q, liteKey: 'chotu.lite_unclear', examples: true })
    const { intent, customerIds: ids, name } = r
    if (ids.length === 1) return addTurn({ heard: q, liteKey: intent.type === 'balance' ? 'chotu.lite_balance' : 'chotu.lite_check', action: liteAction(intent, ids[0]) })
    if (ids.length > 1) return addTurn({ heard: q, liteKey: 'chotu.lite_pick', pick: { intent, ids } })
    addTurn({ heard: q, liteKey: 'chotu.lite_none', liteName: name, addNew: { intent, name } })
  }

  async function ask(input: { text?: string; audio?: Audio }) {
    if (!data || busy) return
    // No internet: answer typed text on the phone. (If only the server failed last time, try it again first.)
    if (offline && input.text) return askLite(input.text)
    setBusy(input.audio ? 'voice' : 'text')
    // The last 3 questions and answers (oldest first), so follow-ups like "Naik" make sense.
    const history = memory.turns
      .slice(0, 3)
      .reverse()
      .flatMap((x) => [
        { role: 'user' as const, text: x.heard },
        { role: 'model' as const, text: x.reply ?? '…' },
      ])
      .filter((h) => h.text.trim())
    try {
      const res = await askChotu({
        ...input,
        language: lang,
        history,
        ...chotuContext(data.customers, data.products, data.entries, lang),
      })
      setServerDown(false)
      setSyncState({ serverReachable: true }) // Chotu answered, so the server is clearly reachable
      addTurn({
        heard: res.transcript || input.text || '',
        reply: res.error ? null : res.reply,
        errorKey: res.error ? chotuErrorKey(res.error) : null,
        action: res.action,
      })
    } catch (e) {
      const code = e instanceof ChotuError ? e.code : 'chotu_failed'
      if (input.text && FALLBACK.includes(code)) {
        // Server or Gemini can't help: the typed text still works in offline mode.
        if (AI_DOWN.includes(code)) setServerDown(true)
        askLite(input.text)
      } else {
        addTurn({ heard: input.text ?? '', errorKey: chotuErrorKey(code) })
      }
    } finally {
      setBusy(false)
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    const q = text.trim()
    if (!q) return
    setText('')
    void ask({ text: q })
  }

  const exampleKeys = lite ? (['lite_ex1', 'lite_ex2', 'lite_ex3'] as const) : (['ex1', 'ex2', 'ex3'] as const)
  const balances = data ? getAllBalances(data.entries) : new Map<string, number>()

  function examples() {
    return (
      <div className="flex flex-col gap-2">
        {exampleKeys.map((k) => (
          <button
            key={k}
            type="button"
            disabled={!!busy || !data}
            onClick={() => void ask({ text: t(`chotu.${k}`) })}
            className="min-h-12 rounded-xl border-2 border-dashed border-brass bg-cream px-4 py-2 text-left text-lg"
          >
            “{t(`chotu.${k}`)}”
          </button>
        ))}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="font-poster text-3xl">{t('chotu.title')}</h2>
            {lite && (
              <span className="flex items-center gap-1 rounded-full bg-ink/10 px-3 py-1 text-sm font-bold text-ink/70">
                <WifiOff size={16} aria-hidden="true" /> {t('chotu.offline_mode')}
              </span>
            )}
          </div>
          <p className="text-ink/70">{lite ? t('chotu.lite_intro') : t('chotu.intro')}</p>
        </div>
        <button
          type="button"
          onClick={() => setVoiceOn(!voiceOn)}
          aria-pressed={voiceOn}
          aria-label={voiceOn ? t('chotu.voice_on') : t('chotu.voice_off')}
          title={voiceOn ? t('chotu.voice_on') : t('chotu.voice_off')}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-parchment-dark bg-cream text-rosewood-700"
        >
          {voiceOn ? <Volume2 size={24} aria-hidden="true" /> : <VolumeX size={24} aria-hidden="true" />}
        </button>
      </div>

      <Card className="flex flex-col items-center gap-4 p-5">
        {/* The mic needs the AI (internet), so it is hidden in offline mode. */}
        {!lite && (
          <MicButton
            big
            label={t('chotu.mic')}
            disabled={!!busy || !data}
            onAudio={(audio) => void ask({ audio })}
            onError={(code) => addTurn({ heard: '', errorKey: chotuErrorKey(code) })}
          />
        )}
        <form onSubmit={onSubmit} className="flex w-full gap-2">
          <Input value={text} onChange={(e) => setText(e.target.value)} placeholder={t('chotu.placeholder')} aria-label={t('chotu.placeholder')} maxLength={300} disabled={!!busy} />
          <Button type="submit" tone="brass" disabled={!!busy || !text.trim()} aria-label={t('chotu.send')} className="shrink-0 px-4">
            <Send size={22} aria-hidden="true" />
          </Button>
        </form>
      </Card>

      {busy && (
        <p className="flex items-center gap-2 text-lg font-bold text-ink/70" role="status">
          <Loader2 size={24} className="shrink-0 animate-spin" aria-hidden="true" /> {busy === 'voice' ? t('chotu.thinking_voice') : t('chotu.thinking')}
        </p>
      )}

      {turns.length === 0 && (
        <section>
          <h3 className="mb-2 font-bold text-ink/70">{t('chotu.try')}</h3>
          {examples()}
        </section>
      )}

      <ul className="flex flex-col gap-4">
        {turns.map((turn) => (
          <li key={turn.id} className="flex flex-col gap-2">
            {turn.heard && (
              <p className="max-w-[85%] self-end rounded-2xl rounded-br-sm bg-rosewood-700 px-4 py-2 text-lg text-parchment">
                <span className="sr-only">{t('chotu.you')}: </span>
                {turn.heard}
              </p>
            )}
            <p className={`max-w-[90%] rounded-2xl rounded-bl-sm px-4 py-2 text-lg ${turn.errorKey || turn.examples ? 'bg-marigold/25' : 'bg-cream'}`}>
              <span className="font-bold text-rosewood-700">{t('chotu.title')}: </span>
              {sayText(turn)}
            </p>
            {turn.examples && turn.id === turns[0]?.id && examples()}

            {/* Several customers have this name: the shopkeeper picks one. */}
            {turn.pick && data && (
              <div className="flex flex-col gap-2">
                {turn.pick.ids.map((id) => {
                  const c = data.customers.find((x) => x.id === id)
                  if (!c) return null
                  const pick = turn.pick
                  return (
                    <Button key={id} tone="outline" className="justify-between text-lg" onClick={() => pick && updateTurn(turn.id, { pick: null, liteKey: pick.intent.type === 'balance' ? 'chotu.lite_balance' : 'chotu.lite_check', action: liteAction(pick.intent, id) })}>
                      <span className="min-w-0 truncate">{dn(c)}</span>
                      <span className="money shrink-0 text-ink/60">{formatMoney(balances.get(id) ?? 0)}</span>
                    </Button>
                  )
                })}
              </div>
            )}

            {/* Nobody has this name: add them (the normal New customer form, name filled in). */}
            {turn.addNew && (
              <Button tone="brass" className="self-start text-lg" onClick={() => turn.addNew && setAdding({ turnId: turn.id, ...turn.addNew })}>
                <UserPlus size={22} aria-hidden="true" /> {t('chotu.lite_add')}
              </Button>
            )}

            {turn.action && data && (
              <ChotuCard action={turn.action} status={turn.status} data={data} nav={nav} onStatus={(s) => updateTurn(turn.id, { status: s })} />
            )}
          </li>
        ))}
      </ul>

      <NewCustomerSheet
        open={!!adding}
        initial={adding?.name ?? ''}
        onClose={() => setAdding(null)}
        onSaved={(c) => {
          // Customer saved (entry + sync_queue + audit_log, same as Home). Then show the card for what was asked.
          if (adding) updateTurn(adding.turnId, { addNew: null, liteKey: 'chotu.lite_check', action: liteAction(adding.intent, c.id) })
          setAdding(null)
        }}
      />
    </div>
  )
}
