// Si Uno, ang Japanese Chin mascot ng app. Kumikislap ang mata niya, at umuugoy siya sa loading screen.
type Mood = 'normal' | 'happy'

export function UnoFace({ size = 38 }: { size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/mascot/uno-face.webp" alt="Uno, the tracker’s dog mascot" width={size} height={size} loading="eager" decoding="async" className="block rounded-[inherit] object-cover" />
}

export function UnoMascot({ size = 120, bob = false, mood = 'normal', alt = 'Uno, the tracker’s dog mascot' }: { size?: number; bob?: boolean; mood?: Mood; alt?: string }) {
  const height = Math.round(size * 564 / 480)
  const image = 'absolute inset-0 size-full select-none object-contain'
  return <span className={`relative inline-block ${bob ? 'uno-bob' : ''}`} style={{ width: size, height }}>
    {/* eslint-disable @next/next/no-img-element */}
    <img src={mood === 'happy' ? '/mascot/uno-happy.webp' : '/mascot/uno.webp'} alt={alt} width={480} height={564} loading="eager" decoding="async" draggable={false} className={image} />
    {mood === 'normal' && <img src="/mascot/uno-blink.webp" alt="" aria-hidden="true" width={480} height={564} loading="eager" decoding="async" draggable={false} className={`${image} uno-blink opacity-0`} />}
    {/* eslint-enable @next/next/no-img-element */}
  </span>
}

export function Splash() {
  return <div role="status" aria-label="Loading" className="grid min-h-screen place-items-center bg-paper px-6 text-ink">
    <div className="flex flex-col items-center gap-2">
      <UnoMascot size={190} bob />
      <p className="text-[40px] font-extrabold leading-none tracking-[-.085em]">uno<span className="text-[#655cc1]">.</span></p>
    </div>
  </div>
}

export function UnoTip({ message, mood = 'normal' }: { message: string; mood?: Mood }) {
  return <section aria-label="Uno says" className="relative mb-4 pt-6 sm:mb-5">
    <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[78px] rounded-[24px] bg-[#6aa874]/25" />
    <div className="relative flex items-end gap-2">
      <div className="-mb-0.5 shrink-0"><UnoMascot size={112} mood={mood} /></div>
      <div className="relative mb-2 min-w-0 flex-1 rounded-[22px] border border-line bg-[var(--uno-panel,white)] px-4 py-3 shadow-[0_3px_12px_#25224106]">
        <span aria-hidden="true" className="absolute top-1/2 -left-1.5 size-3 -translate-y-1/2 rotate-45 border-b border-l border-line bg-[var(--uno-panel,white)]" />
        <p className="text-sm font-extrabold text-[#5a9a62]">Uno</p>
        <p className="mt-0.5 text-[15px] leading-snug font-semibold">{message}</p>
      </div>
    </div>
  </section>
}
