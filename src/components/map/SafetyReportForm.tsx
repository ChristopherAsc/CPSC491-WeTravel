import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"

import {
  safetyReportSchema,
  type SafetyReportFormData,
} from "@/schemas/safetyReportSchema"

import {
  createSafetyReport,
  retrieveLocation,
  suggestLocations,
  type LocationCoordinates,
  type MapboxSuggestion,
} from "@/services/safetyReports"

export function SafetyReportForm() {
  const [suggestions, setSuggestions] = useState<MapboxSuggestion[]>([])
  const [selectedLocation, setSelectedLocation] =
    useState<LocationCoordinates | null>(null)

  const [sessionToken] = useState(() => crypto.randomUUID())

  const [submitError, setSubmitError] = useState("")
  const [successMessage, setSuccessMessage] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<SafetyReportFormData>({
    resolver: zodResolver(safetyReportSchema),
  })

  async function handleLocationChange(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const value = event.target.value

    setValue("location", value)
    setSelectedLocation(null)
    setSubmitError("")
    setSuccessMessage("")

    if (value.trim().length < 2) {
      setSuggestions([])
      return
    }

    try {
      const results = await suggestLocations(
        value,
        sessionToken
      )

      setSuggestions(results)
    } catch {
      setSuggestions([])
    }
  }

  async function handleSelectLocation(
    suggestion: MapboxSuggestion
  ) {
    try {
      setSubmitError("")

      const location = await retrieveLocation(
        suggestion.mapbox_id,
        sessionToken
      )

      setSelectedLocation(location)

      setValue("location", location.name, {
        shouldValidate: true,
      })

      setSuggestions([])
    } catch {
      setSubmitError(
        "Unable to retrieve the selected location."
      )
    }
  }

  function getSuggestionLabel(
    suggestion: MapboxSuggestion
  ) {
    if (suggestion.full_address) {
      return suggestion.full_address
    }

    if (
      suggestion.name &&
      suggestion.place_formatted
    ) {
      return `${suggestion.name}, ${suggestion.place_formatted}`
    }

    return (
      suggestion.place_formatted ??
      suggestion.name ??
      "Location"
    )
  }

  async function onSubmit(
    data: SafetyReportFormData
  ) {
    setSubmitError("")
    setSuccessMessage("")
    setIsSubmitting(true)

    try {
      let resolvedLocation = selectedLocation

      /*
       * If the user typed a location but did not click
       * a dropdown result, automatically use Mapbox's
       * best matching result.
       */
      if (!resolvedLocation) {
        const results = await suggestLocations(
          data.location,
          sessionToken
        )

        if (results.length === 0) {
          setSubmitError(
            "We couldn't find that location. Try entering a city, state, street, or address."
          )
          return
        }

        resolvedLocation = await retrieveLocation(
          results[0].mapbox_id,
          sessionToken
        )

        setValue(
          "location",
          resolvedLocation.name,
          {
            shouldValidate: true,
          }
        )
      }

      await createSafetyReport({
        report_type: data.reportType,
        location: resolvedLocation,
        description: data.description,
      })

      setSuccessMessage(
        `Safety report submitted successfully for ${resolvedLocation.name}.`
      )

      setSelectedLocation(null)
      setSuggestions([])
      reset()
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : "Unable to submit safety report."
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="space-y-4 rounded-lg border p-4"
    >
      <div>
        <h2 className="text-xl font-semibold">
          Report a Safety Issue
        </h2>
      </div>

      <div className="space-y-1">
        <label
          htmlFor="reportType"
          className="text-sm font-medium"
        >
          Report Type
        </label>

        <select
          id="reportType"
          {...register("reportType")}
          className="w-full rounded-md border bg-background p-2"
        >
          <option value="">
            Select a report type
          </option>

          <option value="theft">
            Theft
          </option>

          <option value="harassment">
            Harassment
          </option>

          <option value="unsafe-area">
            Unsafe Area
          </option>

          <option value="other">
            Other
          </option>
        </select>

        {errors.reportType && (
          <p className="text-sm text-destructive">
            {errors.reportType.message}
          </p>
        )}
      </div>

      <div className="space-y-1">
        <label
          htmlFor="location"
          className="text-sm font-medium"
        >
          Location
        </label>

        <input
          id="location"
          type="text"
          placeholder="Search for a city, street, address, or place"
          {...register("location")}
          onChange={handleLocationChange}
          autoComplete="off"
          className="w-full rounded-md border bg-background p-2"
        />

        {suggestions.length > 0 && (
          <div className="max-h-64 overflow-y-auto rounded-md border bg-background">
            {suggestions.map((suggestion) => (
              <button
                key={suggestion.mapbox_id}
                type="button"
                onClick={() =>
                  handleSelectLocation(suggestion)
                }
                className="block w-full border-b px-3 py-2 text-left text-sm last:border-b-0 hover:bg-muted"
              >
                {getSuggestionLabel(suggestion)}
              </button>
            ))}
          </div>
        )}

        {errors.location && (
          <p className="text-sm text-destructive">
            {errors.location.message}
          </p>
        )}
      </div>

      <div className="space-y-1">
        <label
          htmlFor="description"
          className="text-sm font-medium"
        >
          Description
        </label>

        <textarea
          id="description"
          rows={4}
          placeholder="Describe the safety issue..."
          {...register("description")}
          className="w-full resize-none rounded-md border bg-background p-2"
        />

        {errors.description && (
          <p className="text-sm text-destructive">
            {errors.description.message}
          </p>
        )}
      </div>

      {submitError && (
        <p className="text-sm text-destructive">
          {submitError}
        </p>
      )}

      {successMessage && (
        <p className="text-sm">
          {successMessage}
        </p>
      )}

      <button
        type="submit"
        disabled={isSubmitting}
        className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
      >
        {isSubmitting
          ? "Submitting..."
          : "Submit Report"}
      </button>
    </form>
  )
}