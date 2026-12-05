export type DrivePermissions = {
  stream: MediaStream;
  position: GeolocationPosition;
};

export type BrowserPermissionState =
  | "granted"
  | "denied"
  | "prompt"
  | "unknown";

export type DrivePermissionSnapshot = {
  microphone: BrowserPermissionState;
  geolocation: BrowserPermissionState;
  /** True when we can start without showing an Allow access prompt. */
  ready: boolean;
  /** True when at least one required permission still needs a browser prompt. */
  needsAllow: boolean;
};

/** Mic/camera APIs only exist on HTTPS or localhost — not bare LAN IPs. */
export function canUseMicrophone(): boolean {
  return Boolean(navigator.mediaDevices?.getUserMedia);
}

async function queryPermission(
  name: "microphone" | "geolocation",
): Promise<BrowserPermissionState> {
  const permissions = navigator.permissions;
  if (!permissions?.query) return "unknown";
  try {
    const status = await permissions.query({
      name,
    } as PermissionDescriptor);
    if (
      status.state === "granted" ||
      status.state === "denied" ||
      status.state === "prompt"
    ) {
      return status.state;
    }
    return "unknown";
  } catch {
    // Safari / some Chromium builds reject unknown PermissionName values.
    return "unknown";
  }
}

/**
 * Read current mic/location permission state without triggering prompts.
 * Demo rides only need the mic (and can proceed without it on insecure LAN).
 */
export async function queryDrivePermissionStatus(options: {
  demo: boolean;
}): Promise<DrivePermissionSnapshot> {
  const microphone = await queryPermission("microphone");
  const geolocation = options.demo
    ? ("granted" as const)
    : await queryPermission("geolocation");

  if (options.demo) {
    if (!canUseMicrophone()) {
      return {
        microphone: "denied",
        geolocation,
        ready: true,
        needsAllow: false,
      };
    }
    const ready = microphone === "granted";
    return {
      microphone,
      geolocation,
      ready,
      needsAllow: !ready && microphone !== "denied",
    };
  }

  const ready = microphone === "granted" && geolocation === "granted";
  const needsAllow =
    !ready &&
    microphone !== "denied" &&
    geolocation !== "denied" &&
    (microphone === "prompt" ||
      microphone === "unknown" ||
      geolocation === "prompt" ||
      geolocation === "unknown");

  return { microphone, geolocation, ready, needsAllow };
}

export function isInsecureLanOrigin(): boolean {
  if (typeof window === "undefined") return false;
  if (window.isSecureContext) return false;
  const host = window.location.hostname;
  return host !== "localhost" && host !== "127.0.0.1" && host !== "[::1]";
}

export function insecureOriginHint(): string {
  return (
    "This page is on a plain HTTP LAN address, so the browser blocks the microphone. " +
    "On a phone, run `pnpm dev:https` on the PC and open https://<lan-ip>:3000 (install the mkcert CA once). " +
    "On this machine, http://localhost:3000 also works."
  );
}

/**
 * Request microphone + location together in one user gesture.
 * Call from the in-app PermissionGate confirm action (browser dialogs still appear).
 */
export async function requestDrivePermissions(): Promise<DrivePermissions> {
  if (!canUseMicrophone()) {
    throw new Error(insecureOriginHint());
  }
  if (!navigator.geolocation) {
    throw new Error("Location is not available in this browser.");
  }

  const micPromise = navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
    },
    video: false,
  });

  const locationPromise = new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 20_000,
      maximumAge: 0,
    });
  });

  const [stream, position] = await Promise.all([micPromise, locationPromise]);
  return { stream, position };
}

/** Demo path: mic when available; null on insecure LAN so the map trail still runs. */
export async function requestMicrophoneOptional(): Promise<MediaStream | null> {
  if (!canUseMicrophone()) return null;
  return navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
    },
    video: false,
  });
}

function isGeolocationError(
  error: unknown,
): error is {
  code: number;
  PERMISSION_DENIED: number;
  POSITION_UNAVAILABLE: number;
  TIMEOUT: number;
} {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof (error as { code: unknown }).code === "number"
  );
}

export function permissionErrorMessage(error: unknown): string {
  if (isGeolocationError(error)) {
    if (isInsecureLanOrigin()) {
      return (
        "Browsers block reliable GPS on plain HTTP LAN addresses. " +
        "Use ?demo=1 for fake Athens GPS, or open https://<lan-ip>:3000 via `pnpm dev:https` for real location."
      );
    }
    if (error.code === 1) {
      return "Location permission was denied. Allow location and try again.";
    }
    if (error.code === 2) {
      return "Could not read your location. Check GPS and try again.";
    }
    if (error.code === 3) {
      return "Location timed out. Try again outdoors or with a better signal.";
    }
  }
  if (error instanceof DOMException && error.name === "NotAllowedError") {
    return "Microphone permission was denied. Allow the mic and try again.";
  }
  if (
    error instanceof TypeError &&
    /mediaDevices|getUserMedia/i.test(String(error.message))
  ) {
    return insecureOriginHint();
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return "Could not start the drive. Check mic and location permissions.";
}
