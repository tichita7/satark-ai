export default function HomePage() {
  return (
    <section className="border-b border-outline-variant bg-gradient-to-br from-hero-mint to-info-bg dark:from-hero-mint dark:to-surface">
      <div className="max-w-[1200px] mx-auto px-4 md:px-6 py-12 md:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-7 flex flex-col gap-4">
          <span className="inline-flex items-center self-start px-4 py-1 rounded-full bg-surface-card/90 dark:bg-surface-container border border-outline-variant text-primary font-label text-label-sm">
            Phase 1 · Application Shell
          </span>

          <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-on-surface text-balance">
            Think before you trust.
          </h1>

          <p className="font-body text-body-md md:text-body-lg text-on-surface-variant max-w-prose text-pretty">
            Satark AI is an India-first digital scam analysis and fraud awareness assistant. This
            temporary shell verifies design tokens, typography, custom branding, responsive
            navigation, and light/dark theme switching.
          </p>

          <p className="font-hindi text-hindi-md text-on-surface-variant">
            भरोसा करने से पहले सोचें। (Devanagari typography active)
          </p>
        </div>

        <div className="lg:col-span-5">
          <div className="rounded-lg border border-outline-variant bg-surface-card dark:bg-surface-container-low p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-label-md text-on-surface-variant">
                Foundation Status
              </span>
              <span className="inline-flex items-center px-2 py-1 rounded-full bg-safe-container text-on-safe-container font-label text-label-sm">
                Shell Verified
              </span>
            </div>

            <div className="rounded-md border border-outline-variant bg-surface-container-low dark:bg-surface-container p-4 flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Advisory &amp; Emergency Standard
              </span>
              <p className="font-body text-body-sm text-on-surface">
                AI assessments are advisory and cannot guarantee safety. National Cybercrime
                Helpline: <span className="font-mono text-mono-md text-primary">1930</span> ·{" "}
                <span className="font-mono text-mono-md text-primary">cybercrime.gov.in</span>
              </p>
            </div>

            <p className="font-body text-body-sm text-on-surface-variant">
              Full scam analysis workspace, RAG advisories, awareness guides, and settings pages
              will be implemented in upcoming phases.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
