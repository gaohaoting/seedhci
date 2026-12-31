export function SiteHeader() {
  return (
    <header className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center px-6 py-5 md:px-12 lg:px-16">
      <div className="pointer-events-auto flex items-center gap-2 text-sm font-semibold tracking-[0.2em] text-foreground">
        <span aria-hidden className="size-1.5 rounded-full bg-seed shadow-[0_0_10px_var(--seed)]" />
        SEEDHCI
      </div>
    </header>
  )
}
