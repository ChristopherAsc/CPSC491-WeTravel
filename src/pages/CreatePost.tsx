
import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm, useWatch } from "react-hook-form"
import { ImagePlus, MapPin, Send, X } from "lucide-react"

import { API_BASE_URL, createPost } from "@/api_configs"
import { useAuth } from "@/auth/useAuth"
import {
  createPostSchema,
  type CreatePostFormData,
} from "@/schemas/createPostSchema"

type SavedLocation = {
  location_id: number
  name: string
  latitude: number
  longitude: number
}

const initialValues: CreatePostFormData = {
  caption: "",
  locationName: "",
}

const inputStyles =
  "mt-1 block w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-[#0D3B66] focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:opacity-60"

const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME?.trim()
const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET?.trim()

const photoUploadsConfigured = Boolean(
  cloudName &&
    uploadPreset &&
    !cloudName.startsWith("your_") &&
    !uploadPreset.startsWith("your_")
)

async function uploadTravelPhoto(file: File): Promise<string> {
  if (!photoUploadsConfigured || !cloudName || !uploadPreset) {
    throw new Error(
      "Photo uploads are not configured. Add your Cloudinary cloud name and unsigned upload preset to .env.local, then restart the frontend."
    )
  }

  const data = new FormData()
  data.append("file", file)
  data.append("upload_preset", uploadPreset)

  let response: Response

  try {
    response = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
      {
        method: "POST",
        body: data,
      }
    )
  } catch {
    throw new Error(
      "Could not reach the photo upload service. Check your internet connection and try again."
    )
  }

  const result: unknown = await response.json().catch(() => null)

  if (!response.ok) {
    let detail =
      "Check the Cloudinary cloud name and unsigned upload preset."

    if (
      result &&
      typeof result === "object" &&
      "error" in result
    ) {
      const error = (
        result as { error?: { message?: string } }
      ).error

      if (typeof error?.message === "string") {
        detail = error.message
      }
    }

    throw new Error(`Photo upload failed: ${detail}`)
  }

  if (
    !result ||
    typeof result !== "object" ||
    !("secure_url" in result)
  ) {
    throw new Error(
      "The photo upload succeeded but did not return an image URL."
    )
  }

  const imageUrl = result.secure_url

  if (
    typeof imageUrl !== "string" ||
    !imageUrl.startsWith("https://") ||
    imageUrl.length > 2048
  ) {
    throw new Error(
      "The photo upload returned an invalid image URL."
    )
  }

  return imageUrl
}

function CreatePost() {
  const {
    token,
    isAuthenticated,
    isLoading: isAuthLoading,
  } = useAuth()

  const [locations, setLocations] = useState<SavedLocation[]>([])
  const [locationsLoading, setLocationsLoading] = useState(true)
  const [locationsError, setLocationsError] = useState("")

  const [submitError, setSubmitError] = useState("")
  const [successMessage, setSuccessMessage] = useState("")

  const [selectedImage, setSelectedImage] = useState<File | null>(
    null
  )
  const [imageError, setImageError] = useState("")
  const [previewUrl, setPreviewUrl] = useState<string | null>(
    null
  )
  const [isUploading, setIsUploading] = useState(false)

  const [uploadedPhoto, setUploadedPhoto] = useState<{
    file: File
    url: string
  } | null>(null)

  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreatePostFormData>({
    resolver: zodResolver(createPostSchema),
    defaultValues: initialValues,
    mode: "onBlur",
  })

  const captionLength =
    useWatch({ control, name: "caption" })?.length ?? 0

  // Load existing destinations from the backend.
  useEffect(() => {
    const controller = new AbortController()

    async function loadLocations() {
      try {
        const response = await fetch(
          `${API_BASE_URL}/api/locations?limit=200`,
          { signal: controller.signal }
        )

        if (!response.ok) {
          throw new Error("Failed to load locations")
        }

        const data: unknown = await response.json()

        if (!Array.isArray(data)) {
          throw new Error("Invalid locations response")
        }

        const validLocations = data.filter(
          (value): value is SavedLocation => {
            if (!value || typeof value !== "object") {
              return false
            }

            const location = value as Partial<SavedLocation>

            return (
              typeof location.location_id === "number" &&
              typeof location.name === "string" &&
              typeof location.latitude === "number" &&
              typeof location.longitude === "number"
            )
          }
        )

        if (!controller.signal.aborted) {
          setLocations(validLocations)
        }
      } catch {
        if (!controller.signal.aborted) {
          setLocationsError(
            "Could not load destinations. Check that the backend and database are running."
          )
        }
      } finally {
        if (!controller.signal.aborted) {
          setLocationsLoading(false)
        }
      }
    }

    void loadLocations()

    return () => controller.abort()
  }, [])

  // Clean up temporary preview URLs.
  useEffect(() => {
    if (!previewUrl) {
      return
    }

    return () => URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  function clearImage() {
    setSelectedImage(null)
    setPreviewUrl(null)
    setImageError("")
    setUploadedPhoto(null)
  }

  function selectImage(file: File | undefined) {
    setImageError("")

    if (!file) {
      return
    }

    if (
      !["image/jpeg", "image/png", "image/webp"].includes(
        file.type
      )
    ) {
      clearImage()
      setImageError("Choose a JPG, PNG, or WebP image.")
      return
    }

    if (file.size > 10 * 1024 * 1024) {
      clearImage()
      setImageError("Image must be 10 MB or smaller.")
      return
    }

    setSelectedImage(file)
    setUploadedPhoto(null)
    setPreviewUrl(URL.createObjectURL(file))
  }

  // Upload the photo first, then create the travel post.
  async function onSubmit(values: CreatePostFormData) {
    setSubmitError("")
    setSuccessMessage("")

    if (!isAuthenticated || !token) {
      setSubmitError(
        "Please log in before creating a post."
      )
      return
    }

    const selectedLocation = locations.find(
      (location) =>
        location.name.toLowerCase() ===
        values.locationName.trim().toLowerCase()
    )

    if (!selectedLocation) {
      setSubmitError(
        "Choose a destination from the saved locations list before publishing."
      )
      return
    }

    try {
      let mediaUrl: string | null = null

      if (selectedImage) {
        if (uploadedPhoto?.file === selectedImage) {
          // Reuse the uploaded photo when retrying.
          mediaUrl = uploadedPhoto.url
        } else {
          setIsUploading(true)

          try {
            mediaUrl = await uploadTravelPhoto(
              selectedImage
            )

            setUploadedPhoto({
              file: selectedImage,
              url: mediaUrl,
            })
          } finally {
            setIsUploading(false)
          }
        }
      }

      await createPost(
        {
          caption: values.caption.trim(),
          media_url: mediaUrl,
          location: {
            name: selectedLocation.name,
            latitude: selectedLocation.latitude,
            longitude: selectedLocation.longitude,
          },
        },
        token
      )

      reset(initialValues)
      clearImage()

      setSuccessMessage(
        "Your post was published successfully!"
      )
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : "Unable to publish post. Please try again."
      )
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5 pb-20 md:pb-8">
      <div>
        <h1 className="text-3xl font-bold text-[#0D3B66]">
          Create a travel post
        </h1>

        <p className="mt-2 text-sm text-gray-600">
          Share a place you visited with the WeTravel
          community.
        </p>
      </div>

      {!isAuthLoading && !isAuthenticated && (
        <div
          role="status"
          className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
        >
          You must be signed in to publish a post.{" "}
          <Link
            to="/login"
            className="font-semibold underline"
          >
            Go to Login
          </Link>
          .
        </div>
      )}

      <form
        noValidate
        onSubmit={handleSubmit(onSubmit)}
        className="space-y-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm sm:p-7"
      >
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-[#0D3B66]">
            <ImagePlus
              size={20}
              aria-hidden="true"
            />

            <h2 className="text-lg font-semibold">
              Your experience
            </h2>
          </div>

          <div>
            <label
              htmlFor="caption"
              className="block text-sm font-medium"
            >
              Caption{" "}
              <span className="text-red-600">*</span>
            </label>

            <textarea
              id="caption"
              rows={5}
              maxLength={2200}
              placeholder="Tell us about your trip..."
              aria-invalid={Boolean(errors.caption)}
              aria-describedby={
                errors.caption
                  ? "caption-error"
                  : undefined
              }
              className={`${inputStyles} resize-y`}
              {...register("caption")}
            />

            <div className="mt-1 flex justify-between gap-3">
              {errors.caption ? (
                <p
                  id="caption-error"
                  role="alert"
                  className="text-sm text-red-600"
                >
                  {errors.caption.message}
                </p>
              ) : (
                <span />
              )}

              <span className="text-xs text-gray-500">
                {captionLength} / 2200
              </span>
            </div>
          </div>

          <div>
            <label
              htmlFor="postImage"
              className="block text-sm font-medium"
            >
              Add a photo{" "}
              <span className="font-normal text-gray-500">
                (optional)
              </span>
            </label>

            <div className="mt-2 rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 p-5 text-center">
              {previewUrl && selectedImage ? (
                <div className="space-y-3">
                  <img
                    src={previewUrl}
                    alt="Selected travel photo preview"
                    className="mx-auto max-h-80 w-full rounded-lg object-contain"
                  />

                  <div className="flex flex-wrap items-center justify-center gap-3 text-sm">
                    <span className="max-w-xs truncate text-gray-700">
                      {selectedImage.name}
                    </span>

                    <button
                      type="button"
                      onClick={clearImage}
                      className="inline-flex items-center gap-1 font-medium text-red-700 hover:underline"
                    >
                      <X
                        size={16}
                        aria-hidden="true"
                      />
                      Remove photo
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <ImagePlus
                    className="mx-auto text-[#0D3B66]"
                    size={32}
                    aria-hidden="true"
                  />

                  <p className="text-sm font-medium text-gray-800">
                    Choose a photo from your device
                  </p>

                  <p className="text-xs text-gray-500">
                    JPG, PNG or WebP, up to 10 MB
                  </p>

                  <label
                    htmlFor="postImage"
                    className="inline-block cursor-pointer rounded-lg bg-[#0D3B66] px-4 py-2 text-sm font-semibold text-white hover:bg-[#15558b]"
                  >
                    Browse photos
                  </label>
                </div>
              )}

              <input
                id="postImage"
                aria-label="Upload travel photo"
                aria-describedby="photo-upload-hint"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(event) => {
                  selectImage(event.target.files?.[0])
                  event.target.value = ""
                }}
              />
            </div>

            {imageError && (
              <p
                role="alert"
                className="mt-1 text-sm text-red-600"
              >
                {imageError}
              </p>
            )}

            <p
              id="photo-upload-hint"
              className="mt-2 text-xs text-gray-600"
            >
              Photos upload when you publish your post.
              You can also publish without a photo.
            </p>

            {!photoUploadsConfigured && (
              <p className="mt-1 text-xs text-amber-800">
                Photo uploads need a Cloudinary cloud name
                and unsigned upload preset in .env.local.
                Text-only posts still work.
              </p>
            )}
          </div>
        </section>

        <section className="space-y-4 border-t border-gray-200 pt-5">
          <div className="flex items-center gap-2 text-[#0D3B66]">
            <MapPin
              size={20}
              aria-hidden="true"
            />

            <h2 className="text-lg font-semibold">
              Location
            </h2>
          </div>

          <p className="text-xs text-gray-500">
            Select one of the destinations already saved
            in WeTravel.
          </p>

          <div>
            <label
              htmlFor="locationName"
              className="block text-sm font-medium"
            >
              Place name{" "}
              <span className="text-red-600">*</span>
            </label>

            <input
              id="locationName"
              type="text"
              list="saved-destinations"
              placeholder="Choose a saved destination"
              aria-invalid={Boolean(
                errors.locationName
              )}
              aria-describedby={
                errors.locationName
                  ? "location-error"
                  : undefined
              }
              className={inputStyles}
              {...register("locationName")}
            />

            <datalist id="saved-destinations">
              {locations.map((location) => (
                <option
                  key={location.location_id}
                  value={location.name}
                />
              ))}
            </datalist>

            {errors.locationName && (
              <p
                id="location-error"
                role="alert"
                className="mt-1 text-sm text-red-600"
              >
                {errors.locationName.message}
              </p>
            )}

            {locationsLoading && (
              <p
                role="status"
                className="mt-1 text-xs text-gray-600"
              >
                Loading saved destinations...
              </p>
            )}

            {locationsError && (
              <p
                role="alert"
                className="mt-1 text-sm text-red-600"
              >
                {locationsError}
              </p>
            )}

            {!locationsLoading &&
              !locationsError &&
              locations.length === 0 && (
                <p
                  role="status"
                  className="mt-1 text-sm text-amber-800"
                >
                  No saved locations found. Ask your team
                  to load the demonstration location data.
                </p>
              )}
          </div>
        </section>

        {submitError && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
          >
            {submitError}
          </div>
        )}

        {successMessage && (
          <div
            role="status"
            className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-900"
          >
            {successMessage}{" "}
            <Link
              to="/feed"
              className="font-semibold underline"
            >
              View Feed
            </Link>
          </div>
        )}

        <button
          type="submit"
          disabled={
            isSubmitting ||
            isAuthLoading ||
            !isAuthenticated ||
            locationsLoading
          }
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0D3B66] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#15558b] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Send
            size={17}
            aria-hidden="true"
          />

          {isUploading
            ? "Uploading photo..."
            : isSubmitting
              ? "Publishing..."
              : "Publish post"}
        </button>
      </form>
    </div>
  )
}

export default CreatePost
