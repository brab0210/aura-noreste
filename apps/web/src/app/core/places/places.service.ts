import { Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';

export interface PlaceSuggestion {
  placeId: string;
  text: string;
}

export interface PlaceAddress {
  street: string;
  number: string;
  apartment: string;
  city: string;
  province: string;
  postalCode: string;
}

interface AddressComponent {
  longText: string;
  types: string[];
}

const BASE = 'https://places.googleapis.com/v1';

/**
 * Autocompletado de direcciones con Places API (New) por REST: no carga el SDK de Maps JS.
 * La key es pública en el bundle; se protege con restricción por referrer y por API en Google Cloud.
 */
@Injectable({ providedIn: 'root' })
export class PlacesService {
  private sessionToken = crypto.randomUUID();

  get enabled(): boolean {
    return Boolean(environment.GOOGLE_MAPS_API_KEY);
  }

  async suggest(input: string, signal?: AbortSignal): Promise<PlaceSuggestion[]> {
    const res = await fetch(`${BASE}/places:autocomplete`, {
      method: 'POST',
      signal,
      headers: this.headers(),
      body: JSON.stringify({
        input,
        sessionToken: this.sessionToken,
        includedRegionCodes: ['ar'],
        languageCode: 'es',
        includedPrimaryTypes: ['street_address', 'premise', 'subpremise', 'route'],
      }),
    });
    if (!res.ok) throw new Error(`Places autocomplete ${res.status}`);
    const data = (await res.json()) as {
      suggestions?: { placePrediction?: { placeId: string; text: { text: string } } }[];
    };
    return (data.suggestions ?? [])
      .map((s) => s.placePrediction)
      .filter((p): p is NonNullable<typeof p> => Boolean(p))
      .map((p) => ({ placeId: p.placeId, text: p.text.text }));
  }

  /** Resuelve el lugar elegido y cierra la sesión de facturación. */
  async resolve(placeId: string): Promise<PlaceAddress> {
    const res = await fetch(
      `${BASE}/places/${encodeURIComponent(placeId)}?sessionToken=${this.sessionToken}&languageCode=es`,
      { headers: { ...this.headers(), 'X-Goog-FieldMask': 'addressComponents' } },
    );
    this.sessionToken = crypto.randomUUID();
    if (!res.ok) throw new Error(`Places details ${res.status}`);
    const data = (await res.json()) as { addressComponents?: AddressComponent[] };
    return parseComponents(data.addressComponents ?? []);
  }

  private headers(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': environment.GOOGLE_MAPS_API_KEY,
    };
  }
}

export function parseComponents(components: AddressComponent[]): PlaceAddress {
  const pick = (...types: string[]): string => {
    for (const type of types) {
      const found = components.find((c) => c.types.includes(type));
      if (found) return found.longText;
    }
    return '';
  };
  return {
    street: pick('route'),
    number: pick('street_number'),
    apartment: pick('subpremise'),
    city: pick('locality', 'administrative_area_level_2', 'sublocality'),
    province: pick('administrative_area_level_1'),
    postalCode: pick('postal_code'),
  };
}
