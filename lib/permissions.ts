export type DrivePermissions = {
  stream: MediaStream;
  position: GeolocationPosition;
};

/**
 * Request microphone + location together in one user gesture.
 * Call from the in-app PermissionGate confirm action (browser dialogs still appear).
 */
export async function requestDrivePermissions(): Promise<DrivePermissions> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Microphone is not available in this browser.");
  }
  if (!navigator.geolocation) {
    throw new Error("Location is not available in this browser.");
  }

  const micPromise = navigator.mediaDevices.getUserMedia({
    audio: true,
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

function isGeolocationError(
  error: unknown,
): error is { code: number; PERMISSION_DENIED: number; POSITION_UNAVAILABLE: number; TIMEOUT: number } {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof (error as { code: unknown }).code === "number"
  );
}

export function permissionErrorMessage(error: unknown): string {
  if (isGeolocationError(error)) {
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
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return "Could not start the drive. Check mic and location permissions.";
}
