'use client'

import { SkeletonRows } from './uno-motion'
// Si Uno, ang Japanese Chin mascot ng app. Humihinga, kumikilos ang ulo at tenga, kumukurap, at tumatahol.
import { useEffect, useRef, useState, type PointerEvent } from 'react'

type Mood = 'normal' | 'happy'

export function UnoFace({ size = 38 }: { size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/mascot/uno-face.webp" alt="Uno, the tracker’s dog mascot" width={size} height={size} loading="eager" decoding="async" className="block rounded-[inherit] object-cover" />
}

// Hinahati ang iisang drawing sa katawan, ulo, at tenga (clip-path) para magkakahiwalay silang gumalaw.
// Ang mga punto ay naka-pixel sa 480x564 na artwork.
const clip = (points: string) => `polygon(${points.split(' ').map((point) => {
  const [x, y] = point.split(',').map(Number)
  return `${(x / 4.8).toFixed(2)}% ${(y / 5.64).toFixed(2)}%`
}).join(', ')})`
const BODY = clip('140,350 340,345 355,385 410,470 410,564 70,564 80,470 130,390')
const HEAD = clip('0,0 480,0 480,100 372,118 352,140 368,175 378,215 376,260 385,285 392,320 376,346 340,362 318,380 280,394 230,402 188,394 160,376 140,362 100,364 78,350 85,300 92,285 96,250 95,210 100,175 110,150 96,112 0,100')
const LEFT_EAR = clip('0,100 96,112 118,148 108,178 103,215 104,252 99,290 78,312 45,310 0,260')
const RIGHT_EAR = clip('374,112 402,122 480,190 480,270 432,326 402,322 378,290 368,260 370,215 360,175 344,140')

// Maikling "aw! aw!" gamit ang Web Audio, kaya walang audio file. Tumutunog lang kapag pinindot si Uno.
let audio: AudioContext | undefined
function playBark() {
  try {
    const context = (audio ??= new AudioContext())
    void context.resume()
    for (const delay of [0, 0.26]) {
      const start = context.currentTime + delay
      const voice = context.createOscillator()
      const filter = context.createBiquadFilter()
      const volume = context.createGain()
      voice.type = 'sawtooth'
      voice.frequency.setValueAtTime(520, start)
      voice.frequency.exponentialRampToValueAtTime(820, start + 0.04)
      voice.frequency.exponentialRampToValueAtTime(330, start + 0.15)
      filter.type = 'bandpass'
      filter.frequency.value = 1100
      filter.Q.value = 1.4
      volume.gain.setValueAtTime(0.0001, start)
      volume.gain.exponentialRampToValueAtTime(0.35, start + 0.02)
      volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.17)
      voice.connect(filter).connect(volume).connect(context.destination)
      voice.start(start)
      voice.stop(start + 0.18)
    }
  } catch {
    // Walang audio sa browser na ito; tuloy pa rin ang animation.
  }
}

// Nasa labas ng component para hindi ma-reset kapag lumipat ng tab (nagre-remount si Uno).
let nextBarkAt = 0
let awakeUntil = 0
let cheerAt = 0
let peeked = false

// Tawagin pagkatapos mag-save ng bagong transaction. Kung wala si Uno sa screen, tatalon siya pagbalik (hanggang 1 minuto).
export function cheerUno() {
  cheerAt = Date.now()
  window.dispatchEvent(new Event('uno-cheer'))
}

const isNight = (time: number) => {
  const hour = new Date(time).getHours()
  return hour >= 22 || hour < 6
}

export function UnoMascot({ size = 120, bob = false, mood = 'normal', alt = 'Uno, the tracker’s dog mascot', interactive = false }: { size?: number; bob?: boolean; mood?: Mood; alt?: string; interactive?: boolean }) {
  const height = Math.round(size * 564 / 480)
  const image = 'absolute inset-0 size-full max-w-none select-none object-contain'
  const art = '/mascot/uno.webp'
  const [barking, setBarking] = useState(false)
  const [cheering, setCheering] = useState(false)
  const [petting, setPetting] = useState(false)
  const [peek] = useState(() => interactive && !peeked)
  const [now, setNow] = useState(() => Date.now())
  const [grin, setGrin] = useState(false)
  const hold = useRef<ReturnType<typeof setTimeout>>(undefined)
  const petted = useRef(false)
  const asleep = interactive && isNight(now) && now >= awakeUntil && !barking && !cheering && !petting

  const wake = () => {
    awakeUntil = Date.now() + 60_000
    setNow(Date.now())
  }

  useEffect(() => {
    if (!interactive) return
    peeked = true
    const clock = setInterval(() => setNow(Date.now()), 15_000)
    return () => { clearInterval(clock); clearTimeout(hold.current) }
  }, [interactive])

  useEffect(() => {
    if (!barking) return
    const done = setTimeout(() => setBarking(false), 900)
    return () => clearTimeout(done)
  }, [barking])

  // Tahimik na tahol: isang beses pagbukas, tapos 1 minuto ang pagitan. Hindi tumatahol habang tulog.
  useEffect(() => {
    if (!interactive || barking || asleep) return
    const next = setTimeout(() => { nextBarkAt = Date.now() + 60_000; setBarking(true) }, Math.max(nextBarkAt - Date.now(), 1500))
    return () => clearTimeout(next)
  }, [interactive, barking, asleep])

  useEffect(() => {
    if (!interactive) return
    let start: ReturnType<typeof setTimeout>
    const cheer = () => {
      if (Date.now() - cheerAt > 60_000) return
      clearTimeout(start)
      start = setTimeout(() => { cheerAt = 0; wake(); setCheering(true) }, 350)
    }
    cheer()
    window.addEventListener('uno-cheer', cheer)
    return () => { clearTimeout(start); window.removeEventListener('uno-cheer', cheer) }
  }, [interactive])

  useEffect(() => {
    if (!cheering) return
    const done = setTimeout(() => setCheering(false), 1600)
    return () => clearTimeout(done)
  }, [cheering])

  // Kapag masaya ang mood, dilat pa rin siya at paminsan-minsan lang ngumingiting nakapikit.
  useEffect(() => {
    if (mood !== 'happy') return
    let close: ReturnType<typeof setTimeout>
    const repeat = setInterval(() => {
      setGrin(true)
      close = setTimeout(() => setGrin(false), 1500)
    }, 10_000)
    return () => { clearInterval(repeat); clearTimeout(close); setGrin(false) }
  }, [mood])

  // Himas: hawakan nang matagal ang ulo.
  const press = (event: PointerEvent<HTMLButtonElement>) => {
    petted.current = false
    const box = event.currentTarget.getBoundingClientRect()
    if (event.clientY - box.top > box.height * 0.65) return
    clearTimeout(hold.current)
    hold.current = setTimeout(() => { petted.current = true; wake(); setPetting(true) }, 400)
  }
  const release = () => {
    clearTimeout(hold.current)
    setPetting(false)
  }
  const tap = () => {
    if (petted.current) { petted.current = false; return }
    wake()
    nextBarkAt = Date.now() + 60_000
    playBark()
    setBarking(true)
  }

  const smiling = petting || cheering || grin

  const layer = (src: string, clipPath: string, className = '') =>
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" aria-hidden="true" width={480} height={564} loading="eager" decoding="async" draggable={false} className={`${image} ${className}`} style={{ clipPath }} />

  const dog = <span role={interactive ? undefined : 'img'} aria-label={interactive ? undefined : alt} className={`relative block ${bob ? 'uno-bob' : ''} ${barking ? 'uno-barking' : ''} ${petting ? 'uno-petting' : ''} ${asleep ? 'uno-asleep' : ''}`} style={{ width: size, height }}>
    <span className="uno-breathe absolute inset-0">{layer(art, BODY)}</span>
    <span className="uno-jolt absolute inset-0">
      <span className="uno-head absolute inset-0">
        <span className="uno-ear-left absolute inset-0">{layer(art, LEFT_EAR)}</span>
        <span className="uno-ear-right absolute inset-0">{layer(art, RIGHT_EAR)}</span>
        {layer(art, HEAD)}
        {smiling && layer('/mascot/uno-happy.webp', HEAD)}
        {asleep && layer('/mascot/uno-blink.webp', HEAD)}
        {!smiling && !asleep && layer('/mascot/uno-blink.webp', HEAD, 'uno-blink opacity-0')}
        <svg aria-hidden="true" viewBox="0 0 480 564" className="uno-mouth absolute inset-0 size-full opacity-0">
          <path d="M184 340 Q197 322 216 319 Q237 322 254 342 Q248 378 219 380 Q190 376 184 340Z" fill="#4a211c" stroke="#35201a" strokeWidth="5" strokeLinejoin="round" />
          <path d="M197 362 Q218 342 241 363 Q232 376 219 376 Q205 375 197 362Z" fill="#e8838a" />
        </svg>
      </span>
    </span>
  </span>

  if (!interactive) return dog

  return <button type="button" aria-label="Make Uno bark" title="Tap to make Uno bark, hold his head to pet him" onClick={tap} onPointerDown={press} onPointerUp={release} onPointerLeave={release} onPointerCancel={release} onContextMenu={(event) => event.preventDefault()} className="relative block cursor-pointer touch-manipulation select-none [-webkit-touch-callout:none]">
    <span className={`block ${peek ? 'uno-peek' : ''}`}>
      <span className={`block ${cheering ? 'uno-hop' : ''}`}>{dog}</span>
    </span>
    {barking && <span aria-hidden="true" className="uno-woof absolute -top-3 right-0 rounded-full border border-line bg-[var(--uno-panel,white)] px-2 py-0.5 text-xs font-extrabold whitespace-nowrap">Aw! Aw!</span>}
    {asleep && <span aria-hidden="true" className="absolute -top-2 right-0 flex items-end gap-0.5 font-extrabold text-[#5a9a62]">
      <span className="uno-z text-xs">z</span>
      <span className="uno-z text-xs [animation-delay:.6s]">z</span>
      <span className="uno-z text-sm [animation-delay:1.2s]">z</span>
    </span>}
  </button>
}

export function Splash() {
  return <div role="status" aria-label="Loading" className="grid min-h-screen place-items-center bg-paper px-6 text-ink">
    <div className="flex flex-col items-center gap-2">
      <UnoMascot size={190} bob />
      <p className="text-[40px] font-extrabold leading-none tracking-[-.085em]">uno<span className="text-[#655cc1]">.</span></p>
      <SkeletonRows />
    </div>
  </div>
}

export function UnoTip({ message, mood = 'normal' }: { message: string; mood?: Mood }) {
  return <section aria-label="Uno says" className="relative mb-4 pt-6 sm:mb-5">
    <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[78px] rounded-[24px] bg-[#6aa874]/25" />
    <div className="relative flex items-end gap-2">
      <div className="-mb-0.5 shrink-0"><UnoMascot size={112} mood={mood} interactive /></div>
      <div className="relative mb-2 min-w-0 flex-1 rounded-[22px] border border-line bg-[var(--uno-panel,white)] px-4 py-3 shadow-[0_3px_12px_#25224106]">
        <span aria-hidden="true" className="absolute top-1/2 -left-1.5 size-3 -translate-y-1/2 rotate-45 border-b border-l border-line bg-[var(--uno-panel,white)]" />
        <p className="text-sm font-extrabold text-[#5a9a62]">Uno</p>
        <p className="mt-0.5 text-[15px] leading-snug font-semibold">{message}</p>
      </div>
    </div>
  </section>
}
