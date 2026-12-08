
import {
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
  within,
} from "@testing-library/react"

import { MemoryRouter } from "react-router-dom"
import Feed from "./Feed"

const {
  getPostsMock,
  useAuthMock,
  fetchMock,
} = vi.hoisted(() => ({
  getPostsMock: vi.fn(),
  useAuthMock: vi.fn(),
  fetchMock: vi.fn(),
}))

vi.mock("@/api_configs", () => ({
  API_BASE_URL: "http://127.0.0.1:8000",
  getPosts: getPostsMock,
}))

vi.mock("@/auth/useAuth", () => ({
  useAuth: useAuthMock,
}))

const samplePost = {
  post_id: 1,
  user_id: 1,
  caption: "Exploring Los Angeles!",
  media_url: "https://example.com/los-angeles.jpg",
  location: {
    name: "Los Angeles, California",
    latitude: 34.0522,
    longitude: -118.2437,
  },
  created_at: "2026-12-02T12:00:00Z",
}

const otherUserPost = {
  post_id: 2,
  user_id: 9,
  caption: "Visiting Tokyo, Japan!",
  media_url: null,
  location: {
    name: "Tokyo, Japan",
    latitude: 35.6762,
    longitude: 139.6503,
  },
  created_at: "2026-12-02T12:00:00Z",
}

function renderFeed() {
  return render(
    <MemoryRouter>
      <Feed />
    </MemoryRouter>
  )
}

describe("Feed - Sprint 6", () => {
  beforeEach(() => {
    vi.resetAllMocks()

    useAuthMock.mockReturnValue({
      user: {
        user_id: 1,
        username: "derrickdemo",
      },
      token: "mock-auth-token",
      isAuthenticated: true,
      isLoading: false,
    })

    getPostsMock.mockResolvedValue([
      samplePost,
    ])

    vi.stubGlobal("fetch", fetchMock)

    vi.spyOn(window, "confirm")
      .mockReturnValue(true)
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  // TEST 1: Display posts and metadata
  it("shows posts and their metadata from the API", async () => {
    renderFeed()

    expect(
      await screen.findByText(
        "Exploring Los Angeles!"
      )
    ).toBeInTheDocument()

    expect(
      screen.getAllByText(
        "Los Angeles, California"
      ).length
    ).toBeGreaterThan(0)

    expect(
      screen.getByRole("img", {
        name: /travel photo for los angeles/i,
      })
    ).toHaveAttribute(
      "src",
      samplePost.media_url
    )
  })

  // TEST 2: Empty feed
  it("shows an empty state", async () => {
    getPostsMock.mockResolvedValue([])

    renderFeed()

    expect(
      await screen.findByText(
        /no travel posts yet/i
      )
    ).toBeInTheDocument()
  })

  // TEST 3: API failure
  it("shows an error if the API fails", async () => {
    getPostsMock.mockRejectedValue(
      new Error("API unavailable")
    )

    renderFeed()

    expect(
      await screen.findByText(
        /couldn't load travel posts/i
      )
    ).toBeInTheDocument()
  })

  // TEST 4: Retry after API failure
  it("allows retrying after a failure", async () => {
    getPostsMock
      .mockRejectedValueOnce(
        new Error("Network error")
      )
      .mockResolvedValueOnce([
        samplePost,
      ])

    renderFeed()

    const retryButton =
      await screen.findByRole("button", {
        name: /try again/i,
      })

    fireEvent.click(retryButton)

    expect(
      await screen.findByText(
        "Exploring Los Angeles!"
      )
    ).toBeInTheDocument()

    expect(getPostsMock)
      .toHaveBeenCalledTimes(2)
  })

  // TEST 5: Display actual username
  it("displays the logged-in user's username on their post", async () => {
    renderFeed()

    expect(
      await screen.findByText("derrickdemo")
    ).toBeInTheDocument()

    expect(
      screen.getByText("Your post")
    ).toBeInTheDocument()
  })

  // TEST 6: Text-only posts
  it("displays a text-only post without an image", async () => {
    getPostsMock.mockResolvedValue([
      otherUserPost,
    ])

    renderFeed()

    expect(
      await screen.findByText(
        "Visiting Tokyo, Japan!"
      )
    ).toBeInTheDocument()

    expect(
      screen.getByText(
        /no photo available for this post/i
      )
    ).toBeInTheDocument()

    expect(
      screen.queryByRole("img")
    ).not.toBeInTheDocument()
  })

  // TEST 7: Ownership controls
  it("only displays the delete button on the user's own posts", async () => {
    getPostsMock.mockResolvedValue([
      samplePost,
      otherUserPost,
    ])

    renderFeed()

    await screen.findByText(
      "Exploring Los Angeles!"
    )

    const cards =
      screen.getAllByRole("article")

    expect(cards).toHaveLength(2)

    expect(
      within(cards[0]).getByRole(
        "button",
        { name: /delete post/i }
      )
    ).toBeInTheDocument()

    expect(
      within(cards[1]).queryByRole(
        "button",
        { name: /delete post/i }
      )
    ).not.toBeInTheDocument()
  })

  // TEST 8: Successful deletion
  it("deletes an owned post after confirmation", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 204,
    })

    renderFeed()

    const deleteButton =
      await screen.findByRole("button", {
        name: /delete post/i,
      })

    fireEvent.click(deleteButton)

    expect(window.confirm)
      .toHaveBeenCalledTimes(1)

    await waitFor(() => {
      expect(fetchMock)
        .toHaveBeenCalledWith(
          "http://127.0.0.1:8000/api/posts/1",
          {
            method: "DELETE",
            headers: {
              Authorization:
                "Bearer mock-auth-token",
            },
          }
        )
    })

    expect(
      await screen.findByText(
        /your travel post was deleted successfully/i
      )
    ).toBeInTheDocument()

    expect(
      screen.queryByText(
        "Exploring Los Angeles!"
      )
    ).not.toBeInTheDocument()

    expect(
      screen.getByText(
        /no travel posts yet/i
      )
    ).toBeInTheDocument()
  })

  // TEST 9: Cancel deletion
  it("keeps the post when deletion is canceled", async () => {
    vi.mocked(window.confirm)
      .mockReturnValue(false)

    renderFeed()

    const deleteButton =
      await screen.findByRole("button", {
        name: /delete post/i,
      })

    fireEvent.click(deleteButton)

    expect(window.confirm)
      .toHaveBeenCalledTimes(1)

    expect(fetchMock)
      .not.toHaveBeenCalled()

    expect(
      screen.getByText(
        "Exploring Los Angeles!"
      )
    ).toBeInTheDocument()
  })

  // TEST 10: Failed deletion
  it("shows an error and keeps the post if deletion fails", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 500,
    })

    renderFeed()

    const deleteButton =
      await screen.findByRole("button", {
        name: /delete post/i,
      })

    fireEvent.click(deleteButton)

    expect(
      await screen.findByText(
        /unable to delete this post/i
      )
    ).toBeInTheDocument()

    expect(
      screen.getByText(
        "Exploring Los Angeles!"
      )
    ).toBeInTheDocument()
  })

  // TEST 11: Forbidden deletion
  it("handles a forbidden deletion response", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 403,
    })

    renderFeed()

    const deleteButton =
      await screen.findByRole("button", {
        name: /delete post/i,
      })

    fireEvent.click(deleteButton)

    expect(
      await screen.findByText(
        /you do not have permission to delete this post/i
      )
    ).toBeInTheDocument()

    expect(
      screen.getByText(
        "Exploring Los Angeles!"
      )
    ).toBeInTheDocument()
  })

  // TEST 12: Unauthenticated users
  it("hides deletion controls from unauthenticated users", async () => {
    useAuthMock.mockReturnValue({
      user: null,
      token: null,
      isAuthenticated: false,
      isLoading: false,
    })

    renderFeed()

    expect(
      await screen.findByText(
        "Exploring Los Angeles!"
      )
    ).toBeInTheDocument()

    expect(
      screen.queryByRole("button", {
        name: /delete post/i,
      })
    ).not.toBeInTheDocument()
  })
})
