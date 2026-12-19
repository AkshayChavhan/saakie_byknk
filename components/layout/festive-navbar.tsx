'use client'

import { useEffect, useRef, useSyncExternalStore, type CSSProperties } from 'react'
import Image from 'next/image'
import { isChristmasSeason } from '@/lib/festive-season'
import styles from './festive-navbar.module.css'

// Worked out from the index, not Math.random(), so the server and the browser
// render the same flakes. The negative delay means snow is already mid-air.
const FLAKES = Array.from({ length: 28 }, (_, i) => ({
  left: `${(i * 37 + 3) % 100}%`,
  '--size': `${2 + (i % 3)}px`,
  '--drift': `${((i % 5) - 2) * 6}px`,
  '--alpha': 0.45 + (i % 4) * 0.15,
  animationDuration: `${5 + (i % 5)}s`,
  animationDelay: `-${(i * 13) % 9}s`,
}))

// The header mounts once per page. Remembering when the first flight began lets
// the sleigh carry on across navigations instead of jumping back to the right.
let flightStart: CSSNumberish | null = null

// The date does not change under an open page often enough to watch for.
const subscribe = () => () => {}
// Never on the server: a statically built page would freeze the answer at the
// date it was built.
const serverSnapshot = () => false

/** Christmas scenery drawn behind the navbar: Santa's sleigh crossing right to
 *  left, falling snow, and a drift along the bottom edge. Purely decorative,
 *  and only there from 20 to 27 December (lib/festive-season.ts). */
export function FestiveNavbar() {
  const flightRef = useRef<HTMLDivElement>(null)
  const inSeason = useSyncExternalStore(subscribe, isChristmasSeason, serverSnapshot)

  useEffect(() => {
    if (!inSeason) return
    if (flightStart === null) {
      flightStart = document.timeline?.currentTime ?? null
      return
    }
    flightRef.current?.getAnimations?.().forEach((animation) => {
      animation.startTime = flightStart
    })
  }, [inSeason])

  if (!inSeason) return null

  return (
    <div className={styles.scene} aria-hidden="true">
      {FLAKES.map((style, i) => (
        <span key={i} className={styles.flake} style={style as CSSProperties} />
      ))}
      <div ref={flightRef} className={styles.flight}>
        {/* Animated WebP: `unoptimized` keeps the loader from re-encoding it. */}
        <Image
          src="/images/festive/santa-sleigh.webp"
          alt=""
          width={254}
          height={144}
          className={styles.sleigh}
          loading="eager"
          fetchPriority="low"
          unoptimized
        />
      </div>
      <div className={styles.drift} />
    </div>
  )
}
