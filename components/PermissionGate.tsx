"use client";

import { useEffect, useState } from "react";
import {
  canUseMicrophone,
  insecureOriginHint,
  isInsecureLanOrigin,
  queryDrivePermissionStatus,
  type BrowserPermissionState,
  type DrivePermissionSnapshot,
} from "@/lib/permissions";

type PermissionGateProps = {
  demo: boolean;
  busy: boolean;
  error: string | null;
  onAllow: () => void;
  onBack: () => void;
};

export function PermissionGate({
  demo,
  busy,
  error,
  onAllow,
  onBack,
}: PermissionGateProps) {
  const [insecureLan, setInsecureLan] = useState(false);
  const [micOk, setMicOk] = useState(true);
  const [snapshot, setSnapshot] = useState<DrivePermissionSnapshot | null>(
    null,
  );

  useEffect(() => {
    setInsecureLan(isInsecureLanOrigin());
    setMicOk(canUseMicrophone());
    let cancelled = false;
    void queryDrivePermissionStatus({ demo }).then((next) => {
      if (!cancelled) setSnapshot(next);
    });
    return () => {
      cancelled = true;
    };
  }, [demo]);

  const demoWithoutMic = demo && !micOk;
  const ready = snapshot?.ready ?? false;

  return (
    <section className="permission-gate" aria-labelledby="permission-title">
      <div className="permission-gate__media" aria-hidden="true" />
      <div className="permission-gate__veil" aria-hidden="true" />

      <div className="permission-gate__panel">
        <p className="permission-gate__brand">Taxiarchis</p>
        <h2 id="permission-title" className="permission-gate__title">
          Before we roll
        </h2>
        <p className="permission-gate__line">
          {demoWithoutMic
            ? "Demo GPS will run, but this HTTP LAN URL blocks the microphone. Continue for map-only, or open via localhost / HTTPS for voice."
            : ready
              ? demo
                ? "Mic already allowed — Demo GPS is ready."
                : "Mic and location already allowed — you’re set."
              : demo
                ? "Demo GPS is on — only the mic is needed so he can hear you."
                : "One tap here, then confirm mic and location when your browser asks."}
        </p>

        <ul className="permission-gate__list">
          <li className="permission-gate__item">
            <span className="permission-gate__icon" aria-hidden="true">
              <MicIcon />
            </span>
            <span>
              <strong>Microphone</strong>
              <span className="permission-gate__detail">
                {demoWithoutMic
                  ? "Unavailable on this HTTP LAN URL"
                  : permissionDetail(
                      snapshot?.microphone,
                      "Always listening while he is not talking",
                    )}
              </span>
            </span>
          </li>
          {!demo ? (
            <li className="permission-gate__item">
              <span className="permission-gate__icon" aria-hidden="true">
                <PinIcon />
              </span>
              <span>
                <strong>Location</strong>
                <span className="permission-gate__detail">
                  {permissionDetail(
                    snapshot?.geolocation,
                    "Draws this drive’s trail and nearby stories",
                  )}
                </span>
              </span>
            </li>
          ) : (
            <li className="permission-gate__item is-demo">
              <span className="permission-gate__icon" aria-hidden="true">
                <PinIcon />
              </span>
              <span>
                <strong>Demo GPS</strong>
                <span className="permission-gate__detail">
                  Fake Athens path — no live location prompt
                </span>
              </span>
            </li>
          )}
        </ul>

        <div className="permission-gate__actions">
          <button
            type="button"
            className="permission-gate__allow"
            onClick={onAllow}
            disabled={busy || (!demo && !micOk)}
          >
            {busy
              ? "Waiting for browser…"
              : demoWithoutMic
                ? "Continue without mic"
                : ready
                  ? "Start drive"
                  : "Allow access"}
          </button>
          <button
            type="button"
            className="permission-gate__back"
            onClick={onBack}
            disabled={busy}
          >
            Back
          </button>
        </div>

        {error ? (
          <p className="permission-gate__error" role="alert">
            {error}
          </p>
        ) : insecureLan ? (
          <p className="permission-gate__error" role="status">
            {insecureOriginHint()}
          </p>
        ) : ready ? (
          <p className="permission-gate__note">
            Permissions already granted — no browser prompt this time.
          </p>
        ) : (
          <p className="permission-gate__note">
            Your browser still shows its own confirm dialog — that part is
            required by the OS.
          </p>
        )}
      </div>
    </section>
  );
}

function permissionDetail(
  state: BrowserPermissionState | undefined,
  fallback: string,
): string {
  if (state === "granted") return "Already allowed";
  if (state === "denied") return "Blocked — enable it in browser settings";
  if (state === "prompt") return fallback;
  return fallback;
}

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" aria-hidden="true">
      <path
        d="M12 3a3 3 0 0 0-3 3v6a3 3 0 1 0 6 0V6a3 3 0 0 0-3-3Z"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="M7 11a5 5 0 0 0 10 0M12 16v4M9 20h6"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function PinIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" aria-hidden="true">
      <path
        d="M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10Z"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <circle cx="12" cy="11" r="2.2" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}
