import { useLayoutEffect, useRef } from 'react'
import gsap from 'gsap'
import { useAppSettings } from '../context/AppSettingsContext'

/**
 * Runs a scoped entrance animation for elements marked with data-gsap="reveal".
 * The hook is intentionally driven only by global motion preferences so page
 * components do not need to know GSAP lifecycle details.
 */
export function useGsapPageMotion() {
  const root = useRef<HTMLDivElement>(null)
  const { motionEnabled, settings } = useAppSettings()

  useLayoutEffect(() => {
    if (!root.current || !motionEnabled) return

    const subtle = settings.appearance.animationIntensity === 'subtle'
    const context = gsap.context(() => {
      gsap.fromTo(
        '[data-gsap="reveal"]',
        { autoAlpha: 0, y: subtle ? 7 : 13 },
        {
          autoAlpha: 1,
          y: 0,
          duration: subtle ? 0.2 : 0.34,
          ease: 'power2.out',
          stagger: subtle ? 0.022 : 0.04,
          clearProps: 'transform,opacity,visibility',
        },
      )
    }, root)

    return () => context.revert()
  }, [motionEnabled, settings.appearance.animationIntensity])

  return root
}
