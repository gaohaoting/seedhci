"use client"

import type { Ref } from "react"

export function HeroCopy({ ref, visible }: { ref?: Ref<HTMLDivElement>; visible: boolean }) {
  return (
    <section
      aria-labelledby="hero-title"
      className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-col px-6 pt-20 transition-opacity delay-300 duration-1000 landscape:inset-y-0 landscape:justify-center landscape:pt-0 md:px-12 lg:px-16"
      style={{ opacity: visible ? 1 : 0 }}
    >
      <div ref={ref} className="pointer-events-auto flex w-fit max-w-full flex-col gap-4 landscape:gap-6">
        <h1 id="hero-title" className="sr-only">
          Hopes, ideas and reflections about HCI, planted by visitors
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground md:text-base">
          When the wind rises, seeds drift from the tree.
          <br />
          Tap one to read what someone left behind.
        </p>
      </div>
    </section>
  )
}
