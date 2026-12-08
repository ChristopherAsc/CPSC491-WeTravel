
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"

import { MemoryRouter } from "react-router-dom"
import CreatePost from "./CreatePost"

const { useAuthMock, createPostMock, fetchMock } =
  vi.hoisted(() => {
    // Use fake Cloudinary settings for automated tests.
    vi.stubEnv(
      "VITE_CLOUDINARY_CLOUD_NAME",
      "test-cloud"
    )

    vi.stubEnv(
      "VITE_CLOUDINARY_UPLOAD_PRESET",
      "test-upload-preset"
    )

    return {
      useAuthMock: vi.fn(),
      createPostMock: vi.fn(),
      fetchMock: vi.fn(),
    }
  })

vi.mock("@/auth/useAuth", () => ({
  useAuth: useAuthMock,
}))

vi.mock("@/api_configs", () => ({
  API_BASE_URL: "http://localhost:8000",
  createPost: createPostMock,
}))

const savedLocations = [
  {
    location_id: 1,
    name: "Yosemite",
    latitude: 37.7456,
    longitude: -119.5936,
  },
  {
    location_id: 2,
    name: "San Diego",
    latitude: 32.7157,
    longitude: -117.1611,
  },
]

const uploadedImageUrl =
  "https://res.cloudinary.com/test-cloud/image/upload/vacation.png"

const uploadEndpoint =
  "https://api.cloudinary.com/v1_1/test-cloud/image/upload"

function renderPage() {
  return render(
    <MemoryRouter>
      <CreatePost />
    </MemoryRouter>
  )
}

function fillRequiredFields(
  caption = "Wonderful views in Yosemite",
  location = "Yosemite"
) {
  fireEvent.change(
    screen.getByLabelText(/caption/i),
    {
      target: { value: caption },
    }
  )

  fireEvent.change(
    screen.getByLabelText(/place name/i),
    {
      target: { value: location },
    }
  )
}

async function waitForLocations() {
  await waitFor(() => {
    expect(
      screen.getByRole("button", {
        name: /publish post/i,
      })
    ).toBeEnabled()
  })
}

function mockPhotoPreview() {
  vi.stubGlobal(
    "URL",
    class extends URL {
      static createObjectURL = vi.fn(
        () => "blob:mock-photo"
      )

      static revokeObjectURL = vi.fn()
    }
  )
}

function attachPhoto() {
  const image = new File(
    ["sample image"],
    "vacation.png",
    { type: "image/png" }
  )

  fireEvent.change(
    screen.getByLabelText("Upload travel photo"),
    {
      target: { files: [image] },
    }
  )

  return image
}

function publishPost() {
  fireEvent.click(
    screen.getByRole("button", {
      name: /publish post/i,
    })
  )
}

beforeEach(() => {
  vi.resetAllMocks()

  useAuthMock.mockReturnValue({
    token: "test-auth-token",
    isAuthenticated: true,
    isLoading: false,
  })

  fetchMock.mockResolvedValue({
    ok: true,
    json: async () => savedLocations,
  })

  createPostMock.mockResolvedValue({
    post_id: 100,
    user_id: 1,
    caption: "Wonderful views in Yosemite",
    media_url: null,
    location: {
      name: "Yosemite",
      latitude: 37.7456,
      longitude: -119.5936,
    },
    created_at: "2026-12-01T12:00:00Z",
  })

  vi.stubGlobal("fetch", fetchMock)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

afterAll(() => {
  vi.unstubAllEnvs()
})

describe("Create Post - Sprint 6", () => {
  // TEST 1: Display the Create Post form
  it("displays the Create Post form", async () => {
    renderPage()

    expect(
      screen.getByRole("heading", {
        name: "Create a travel post",
      })
    ).toBeInTheDocument()

    expect(
      screen.getByLabelText(/caption/i)
    ).toBeInTheDocument()

    expect(
      screen.getByLabelText(/place name/i)
    ).toBeInTheDocument()

    await waitForLocations()
  })

  // TEST 2: Load saved destinations
  it("loads saved locations from the backend", async () => {
    renderPage()

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "http://localhost:8000/api/locations?limit=200",
        expect.objectContaining({
          signal: expect.any(AbortSignal),
        })
      )
    })

    await waitForLocations()

    expect(
      screen.getByText(
        /select one of the destinations/i
      )
    ).toBeInTheDocument()
  })

  // TEST 3: Require authentication
  it("requires login before publishing", async () => {
    useAuthMock.mockReturnValue({
      token: null,
      isAuthenticated: false,
      isLoading: false,
    })

    renderPage()

    expect(
      screen.getByText(
        /you must be signed in to publish a post/i
      )
    ).toBeInTheDocument()

    expect(
      screen.getByRole("button", {
        name: /publish post/i,
      })
    ).toBeDisabled()

    expect(
      createPostMock
    ).not.toHaveBeenCalled()
  })

  // TEST 4: Validate required fields
  it("validates empty required fields", async () => {
    renderPage()
    await waitForLocations()

    publishPost()

    expect(
      await screen.findByText(
        "Caption is required"
      )
    ).toBeInTheDocument()

    expect(
      screen.getByText(
        "Location name is required"
      )
    ).toBeInTheDocument()

    expect(
      createPostMock
    ).not.toHaveBeenCalled()
  })

  // TEST 5: Publish a text-only post
  it("successfully creates a location-tagged post", async () => {
    renderPage()
    await waitForLocations()

    fillRequiredFields()
    publishPost()

    await waitFor(() => {
      expect(createPostMock).toHaveBeenCalledWith(
        {
          caption: "Wonderful views in Yosemite",
          media_url: null,
          location: {
            name: "Yosemite",
            latitude: 37.7456,
            longitude: -119.5936,
          },
        },
        "test-auth-token"
      )
    })

    expect(
      await screen.findByText(
        /your post was published successfully/i
      )
    ).toBeInTheDocument()

    expect(
      screen.getByRole("link", {
        name: /view feed/i,
      })
    ).toHaveAttribute("href", "/feed")

    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  // TEST 6: Reject unknown destinations
  it("prevents publishing an unknown location", async () => {
    renderPage()
    await waitForLocations()

    fillRequiredFields(
      "Visiting a new destination",
      "Unknown Destination"
    )

    publishPost()

    expect(
      await screen.findByText(
        /choose a destination from the saved locations/i
      )
    ).toBeInTheDocument()

    expect(
      createPostMock
    ).not.toHaveBeenCalled()
  })

  // TEST 7: Handle backend submission errors
  it("shows an error if post submission fails", async () => {
    createPostMock.mockRejectedValueOnce(
      new Error("Backend unavailable")
    )

    renderPage()
    await waitForLocations()

    fillRequiredFields()
    publishPost()

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent("Backend unavailable")
  })

  // TEST 8: Handle destination loading errors
  it("shows an error if locations cannot load", async () => {
    fetchMock.mockRejectedValueOnce(
      new Error("Network error")
    )

    renderPage()

    expect(
      await screen.findByText(
        /could not load destinations/i
      )
    ).toBeInTheDocument()
  })

  // TEST 9: Prevent publishing without saved locations
  it("prevents publishing when no saved locations exist", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => [],
    })

    renderPage()
    await waitForLocations()

    expect(
      await screen.findByText(
        /no saved locations found/i
      )
    ).toBeInTheDocument()

    fillRequiredFields()
    publishPost()

    expect(
      await screen.findByText(
        /choose a destination from the saved locations/i
      )
    ).toBeInTheDocument()

    expect(
      createPostMock
    ).not.toHaveBeenCalled()
  })

  // TEST 10: Upload and publish a travel photo
  it("successfully uploads a photo and publishes the post", async () => {
    mockPhotoPreview()

    renderPage()
    await waitForLocations()

    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        secure_url: uploadedImageUrl,
      }),
    })

    const image = attachPhoto()

    expect(
      await screen.findByAltText(
        "Selected travel photo preview"
      )
    ).toBeInTheDocument()

    fillRequiredFields()
    publishPost()

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        uploadEndpoint,
        expect.objectContaining({
          method: "POST",
          body: expect.any(FormData),
        })
      )
    })

    const uploadRequest =
      fetchMock.mock.calls.find(
        ([url]) => url === uploadEndpoint
      )

    expect(uploadRequest).toBeDefined()

    const formData =
      uploadRequest?.[1]?.body as FormData

    expect(
      formData.get("upload_preset")
    ).toBe("test-upload-preset")

    expect(
      formData.get("file")
    ).toEqual(image)

    await waitFor(() => {
      expect(createPostMock).toHaveBeenCalledWith(
        {
          caption: "Wonderful views in Yosemite",
          media_url: uploadedImageUrl,
          location: {
            name: "Yosemite",
            latitude: 37.7456,
            longitude: -119.5936,
          },
        },
        "test-auth-token"
      )
    })

    expect(
      await screen.findByText(
        /your post was published successfully/i
      )
    ).toBeInTheDocument()

    expect(
      screen.queryByAltText(
        "Selected travel photo preview"
      )
    ).not.toBeInTheDocument()
  })

  // TEST 11: Handle Cloudinary upload failure
  it("prevents publishing when the photo upload fails", async () => {
    mockPhotoPreview()

    renderPage()
    await waitForLocations()

    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: async () => ({
        error: {
          message: "Upload preset not found",
        },
      }),
    })

    attachPhoto()
    fillRequiredFields()
    publishPost()

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent(
      "Photo upload failed: Upload preset not found"
    )

    expect(
      createPostMock
    ).not.toHaveBeenCalled()

    expect(
      screen.getByAltText(
        "Selected travel photo preview"
      )
    ).toBeInTheDocument()
  })

  // TEST 12: Reject missing image URLs
  it("prevents publishing when the upload response has no image URL", async () => {
    mockPhotoPreview()

    renderPage()
    await waitForLocations()

    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        public_id: "vacation",
      }),
    })

    attachPhoto()
    fillRequiredFields()
    publishPost()

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent(
      /did not return an image URL/i
    )

    expect(
      createPostMock
    ).not.toHaveBeenCalled()
  })

  // TEST 13: Retry without uploading the photo twice
  it("reuses the uploaded photo when post creation is retried", async () => {
    mockPhotoPreview()

    renderPage()
    await waitForLocations()

    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        secure_url: uploadedImageUrl,
      }),
    })

    createPostMock.mockRejectedValueOnce(
      new Error("Backend temporarily unavailable")
    )

    attachPhoto()
    fillRequiredFields()
    publishPost()

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent(
      "Backend temporarily unavailable"
    )

    await waitForLocations()

    publishPost()

    expect(
      await screen.findByText(
        /your post was published successfully/i
      )
    ).toBeInTheDocument()

    expect(
      createPostMock
    ).toHaveBeenCalledTimes(2)

    const uploadRequests =
      fetchMock.mock.calls.filter(
        ([url]) => url === uploadEndpoint
      )

    expect(uploadRequests).toHaveLength(1)

    expect(
      createPostMock
    ).toHaveBeenLastCalledWith(
      expect.objectContaining({
        media_url: uploadedImageUrl,
      }),
      "test-auth-token"
    )
  })

  // TEST 14: Reject unsupported file types
  it("rejects unsupported photo file types", async () => {
    mockPhotoPreview()

    renderPage()
    await waitForLocations()

    const invalidFile = new File(
      ["invalid photo"],
      "document.pdf",
      { type: "application/pdf" }
    )

    fireEvent.change(
      screen.getByLabelText(
        "Upload travel photo"
      ),
      {
        target: {
          files: [invalidFile],
        },
      }
    )

    expect(
      await screen.findByText(
        "Choose a JPG, PNG, or WebP image."
      )
    ).toBeInTheDocument()

    expect(
      screen.queryByAltText(
        "Selected travel photo preview"
      )
    ).not.toBeInTheDocument()

    expect(
      createPostMock
    ).not.toHaveBeenCalled()

    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
