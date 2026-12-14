import { API_BASE_URL } from "@/api_configs"
import { authFetch } from "@/auth/authFetch"

export type MapboxSuggestion = {
  mapbox_id: string
  name?: string
  address?: string
  full_address?: string
  place_formatted?: string
  feature_type?: string
}

export type LocationCoordinates = {
  name: string
  latitude: number
  longitude: number
}

export type SafetyReportPayload = {
  report_type: string
  location: LocationCoordinates
  description?: string
}

export async function suggestLocations(
  query: string,
  sessionToken: string
): Promise<MapboxSuggestion[]> {
  const params = new URLSearchParams({
    q: query.trim(),
    session_token: sessionToken,
    limit: "10",
    country: "US",
    types: "place,city,locality,neighborhood,street,address,poi",
  })

  const response = await fetch(
    `${API_BASE_URL}/api/locations/search/suggest?${params.toString()}`
  )

  if (!response.ok) {
    throw new Error("Unable to search locations")
  }

  const data = await response.json()

  return Array.isArray(data.suggestions)
    ? data.suggestions
    : []
}

export async function retrieveLocation(
  mapboxId: string,
  sessionToken: string
): Promise<LocationCoordinates> {
  const params = new URLSearchParams({
    session_token: sessionToken,
  })

  const response = await fetch(
    `${API_BASE_URL}/api/locations/search/retrieve/${encodeURIComponent(
      mapboxId
    )}?${params.toString()}`
  )

  if (!response.ok) {
    throw new Error("Unable to retrieve location details")
  }

  const data = await response.json()
  const feature = data.features?.[0]

  if (!feature) {
    throw new Error("Location details were not returned")
  }

  const coordinates = feature.geometry?.coordinates

  if (
    !Array.isArray(coordinates) ||
    coordinates.length < 2 ||
    typeof coordinates[0] !== "number" ||
    typeof coordinates[1] !== "number"
  ) {
    throw new Error("Location coordinates are unavailable")
  }

  return {
    name:
      feature.properties?.full_address ??
      feature.properties?.place_formatted ??
      feature.properties?.name ??
      "Selected location",
    longitude: coordinates[0],
    latitude: coordinates[1],
  }
}

export async function createSafetyReport(
  payload: SafetyReportPayload
) {
  const response = await authFetch("/api/safety-reports", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  })

  if (!response.ok) {
    let message = `Safety report submission failed (${response.status})`

    try {
      const body = await response.json()

      if (typeof body.detail === "string") {
        message = body.detail
      }
    } catch {
      // Keep fallback message
    }

    throw new Error(message)
  }

  return response.json()
}