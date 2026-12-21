type GoogleMapsApiGuard<T> = (value: unknown) => value is T;

let googleMapsRequest: Promise<unknown> | null = null;

function getGoogleMapsApi(): unknown {
  const google = Reflect.get(window, "google");
  return typeof google === "object" && google !== null ? Reflect.get(google, "maps") : undefined;
}

export function loadGoogleMapsApi<T>(apiKey: string, isApi: GoogleMapsApiGuard<T>): Promise<T> {
  const existingApi = getGoogleMapsApi();
  if (existingApi !== undefined && isApi(existingApi)) {
    return Promise.resolve(existingApi);
  }
  if (existingApi !== undefined && !googleMapsRequest) {
    return Promise.reject(new Error("Google Maps loaded without its API."));
  }

  if (!googleMapsRequest) {
    googleMapsRequest = new Promise<unknown>((resolve, reject) => {
      const script = document.createElement("script");
      const callbackName = `__evkapGoogleMapsReady_${Date.now()}_${Math.random().toString(36).slice(2)}`;
      let callbackCalled = false;
      const callbackTimeout = window.setTimeout(() => {
        if (callbackCalled) return;
        callbackCalled = true;
        Reflect.deleteProperty(window, callbackName);
        reject(new Error("Google Maps could not be loaded."));
      }, 15000);
      Reflect.set(window, callbackName, () => {
        callbackCalled = true;
        window.clearTimeout(callbackTimeout);
        Reflect.deleteProperty(window, callbackName);
        resolve(getGoogleMapsApi());
      });
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&v=weekly&loading=async&callback=${callbackName}`;
      script.async = true;
      script.defer = true;
      script.dataset.evkapGoogleMaps = "true";
      script.onerror = () => {
        callbackCalled = true;
        window.clearTimeout(callbackTimeout);
        Reflect.deleteProperty(window, callbackName);
        reject(new Error("Google Maps could not be loaded."));
      };
      document.head.appendChild(script);
    }).catch((error: unknown) => {
      googleMapsRequest = null;
      throw error;
    });
  }

  return googleMapsRequest.then((api) => {
    if (!isApi(api)) {
      googleMapsRequest = null;
      throw new Error("Google Maps loaded without its API.");
    }
    return api;
  });
}
