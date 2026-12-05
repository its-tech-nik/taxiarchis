"use client";

type StartScreenProps = {
  busy: boolean;
  error: string | null;
  demo?: boolean;
  onStart: () => void;
};

export function StartScreen({ busy, error, demo, onStart }: StartScreenProps) {
  return (
    <section className="start-screen" aria-labelledby="brand">
      <div className="start-screen__media" aria-hidden="true" />
      <div className="start-screen__veil" aria-hidden="true" />

      <div className="start-screen__copy">
        <h1 id="brand" className="start-screen__brand">
          Taxiarchis
        </h1>
        <p className="start-screen__line">
          {demo
            ? "Demo mode: fake Athens GPS, real mic. Tap once to ride."
            : "Your cocky Greek co-driver. Tap once — mic, location, map."}
        </p>
        <button
          type="button"
          className="start-screen__cta"
          onClick={onStart}
          disabled={busy}
        >
          {busy ? "Starting…" : "Start drive"}
        </button>
        {error ? (
          <p className="start-screen__error" role="alert">
            {error}
          </p>
        ) : null}
        {!demo ? (
          <p className="start-screen__hint">
            Desk demo? Open with <code>?demo=1</code>
          </p>
        ) : null}
      </div>
    </section>
  );
}
