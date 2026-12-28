'use client'

import NumberFlow from '@number-flow/react'
import { motion, useReducedMotionConfig } from 'framer-motion'

export const spring = { type: 'spring', stiffness: 400, damping: 32 } as const

// Rolling digits for peso amounts (input is in cents).
export function Money({ cents, decimals }: { cents: number; decimals: boolean }) {
  const reduced = useReducedMotionConfig()
  const digits = decimals ? 2 : 0
  return <NumberFlow className="tabular-nums" animated={!reduced} locales="en-PH" prefix={`${cents < 0 ? '−' : ''}₱`} value={Math.abs(cents) / 100}
    format={{ minimumFractionDigits: digits, maximumFractionDigits: digits }} />
}

// Sliding highlight behind the selected tab. The parent button must be relative and isolate.
export function Pill({ id, className = 'bg-[var(--uno-action,#22233c)]' }: { id: string; className?: string }) {
  return <motion.span aria-hidden="true" layoutId={id} transition={spring} className={`absolute inset-0 -z-10 rounded-[inherit] ${className}`} />
}

export function SkeletonRows({ count = 3 }: { count?: number }) {
  return <div aria-hidden="true" className="mt-5 w-64 space-y-2">
    {Array.from({ length: count }, (_, index) => <div key={index} className="h-12 rounded-2xl bg-line motion-safe:animate-pulse" />)}
  </div>
}
