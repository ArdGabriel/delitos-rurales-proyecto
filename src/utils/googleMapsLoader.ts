declare global {
  interface Window {
    google?: any;
    gm_authFailure?: () => void;
  }
}

let loadedKey: string | null = null;
let loadingPromise: Promise<void> | null = null;
const authFailureListeners = new Set<() => void>();

export function onGoogleAuthFailure(cb: () => void): () => void {
  authFailureListeners.add(cb);
  return () => authFailureListeners.delete(cb);
}

export function loadGoogleMapsSdk(apiKey: string): Promise<void> {
  const cleanKey = (apiKey || '').trim();
  if (!cleanKey) {
    return Promise.reject(new Error('No hay API Key de Google Maps configurada.'));
  }

  if (window.google?.maps && loadedKey === cleanKey) {
    return Promise.resolve();
  }

  if (loadingPromise && loadedKey === cleanKey) {
    return loadingPromise;
  }

  const prevScript = document.getElementById('dgdrya-gmaps-sdk');
  if (prevScript) prevScript.remove();
  if (loadedKey && loadedKey !== cleanKey) {
    try {
      delete window.google;
    } catch {
      window.google = undefined;
    }
  }

  loadedKey = cleanKey;

  loadingPromise = new Promise<void>((resolve, reject) => {
    window.gm_authFailure = () => {
      loadedKey = null;
      loadingPromise = null;
      authFailureListeners.forEach((fn) => fn());
      reject(new Error('Google Maps rechazó la API Key (verifique clave, facturación y Maps JavaScript API).'));
    };

    const script = document.createElement('script');
    script.id = 'dgdrya-gmaps-sdk';
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      cleanKey
    )}&libraries=visualization,places&language=es&region=AR`;
    script.async = true;
    script.defer = true;

    script.onload = () => {
      if (window.google?.maps) {
        resolve();
      } else {
        loadedKey = null;
        loadingPromise = null;
        reject(new Error('El SDK de Google Maps no inicializó correctamente.'));
      }
    };

    script.onerror = () => {
      loadedKey = null;
      loadingPromise = null;
      reject(new Error('No se pudo conectar con los servidores de Google Maps.'));
    };

    document.head.appendChild(script);
  });

  return loadingPromise;
}

export function reverseGeocodeGoogle(lat: number, lng: number): Promise<string | null> {
  return new Promise((resolve) => {
    if (!window.google?.maps?.Geocoder) {
      resolve(null);
      return;
    }
    const geocoder = new window.google.maps.Geocoder();
    geocoder.geocode({ location: { lat, lng } }, (results: any[], status: string) => {
      if (status === 'OK' && Array.isArray(results) && results.length > 0) {
        const formatted = String(results[0].formatted_address || '').replace(/,\s*Argentina$/i, '');
        resolve(formatted || null);
      } else {
        resolve(null);
      }
    });
  });
}

export function geocodeAddressGoogle(
  query: string
): Promise<{ lat: number; lng: number; direccion: string } | null> {
  return new Promise((resolve) => {
    if (!window.google?.maps?.Geocoder || !query.trim()) {
      resolve(null);
      return;
    }
    const geocoder = new window.google.maps.Geocoder();
    const textoConContexto = /tucum[aá]n|argentina/i.test(query)
      ? query.trim()
      : `${query.trim()}, Tucumán, Argentina`;

    geocoder.geocode(
      {
        address: textoConContexto,
        region: 'AR',
        bounds: {
          south: -28.05,
          west: -66.2,
          north: -26.05,
          east: -64.4,
        },
      },
      (results: any[], status: string) => {
        if (status === 'OK' && Array.isArray(results) && results.length > 0) {
          const loc = results[0].geometry?.location;
          if (loc) {
            const direccion = String(results[0].formatted_address || query).replace(
              /,\s*Argentina$/i,
              ''
            );
            resolve({
              lat: Number(loc.lat().toFixed(6)),
              lng: Number(loc.lng().toFixed(6)),
              direccion,
            });
            return;
          }
        }
        resolve(null);
      }
    );
  });
}
