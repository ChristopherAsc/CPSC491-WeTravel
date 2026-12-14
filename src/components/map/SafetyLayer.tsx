import { useEffect } from "react"
import mapboxgl from "mapbox-gl"

import { API_BASE_URL } from "@/api_configs"

type SafetyReport = {
  report_id: number
  report_type: string
  description?: string | null
  location: {
    name: string
    latitude: number
    longitude: number
  }
}

type SafetyLayerProps = {
  map: mapboxgl.Map
}

export function SafetyLayer({ map }: SafetyLayerProps) {
  useEffect(() => {
    let isActive = true
    const markers: mapboxgl.Marker[] = []

    async function loadSafetyReports() {
      try {
        const response = await fetch(
          `${API_BASE_URL}/api/safety-reports`
        )

        if (!response.ok) {
          throw new Error(
            `Failed to load safety reports (${response.status})`
          )
        }

        const reports: SafetyReport[] = await response.json()

        if (!isActive) {
          return
        }

        reports.forEach((report) => {
          const popup = new mapboxgl.Popup({
            offset: 24,
          }).setHTML(
            `<strong>${report.report_type}</strong><br />` +
              `${report.location.name}<br />` +
              `${report.description ?? "No description provided"}`
          )

          const element = document.createElement("div")

          element.className =
            "h-4 w-4 rounded-full border-2 border-white bg-red-500 shadow"

          const marker = new mapboxgl.Marker({
            element,
          })
            .setLngLat([
              report.location.longitude,
              report.location.latitude,
            ])
            .setPopup(popup)
            .addTo(map)

          markers.push(marker)
        })
      } catch (error) {
        console.error(
          "Unable to load safety reports:",
          error
        )
      }
    }

    void loadSafetyReports()

    return () => {
      isActive = false

      markers.forEach((marker) => {
        marker.remove()
      })
    }
  }, [map])

  return null
}