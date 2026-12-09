'use client'

import { useEffect } from 'react'

export function ScrollEffects() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const elements = document.querySelectorAll('.section-heading, .landing-section-head, .compare-card, .workbench, .output-card, .pack, .step-card, .cap-card, .early-access, .calc-card')
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        entry.target.classList.toggle('in-view', entry.isIntersecting)
      })
    }, { threshold: 0.08 })
    elements.forEach((element, idx) => {
      element.classList.add('scroll-reveal')
      ;(element as HTMLElement).style.transitionDelay = `${(idx % 3) * 45}ms`
      observer.observe(element)
    })
    return () => observer.disconnect()
  }, [])
  return null
}
