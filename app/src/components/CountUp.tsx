import { animate, useReducedMotion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { formatMoney } from '../lib/formatMoney'
import { WEIGHTY_EASE } from '../lib/motion'

// Shows a rupee amount that counts up from 0 when it first appears.
export function CountUp({ value, delay = 0 }: { value: number; delay?: number }) {
  const reduce = useReducedMotion()
  const [shown, setShown] = useState(0)

  useEffect(() => {
    if (reduce) return // reduced motion: we show the final value directly below
    const controls = animate(0, value, {
      duration: 1.3,
      delay,
      ease: WEIGHTY_EASE,
      onUpdate: (v) => setShown(v),
    })
    return () => controls.stop()
  }, [value, delay, reduce])

  return <span className="money">{formatMoney(reduce ? value : shown)}</span>
}
