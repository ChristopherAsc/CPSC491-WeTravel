
import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import {
  AlertCircle,
  Compass,
  LoaderCircle,
  Plus,
  RefreshCw,
  CheckCircle,
} from "lucide-react"

import { API_BASE_URL, getPosts } from "@/api_configs"
import { useAuth } from "@/auth/useAuth"
import PostCard, {
  type FeedPost,
} from "@/components/feed/PostCard"

function isFeedPost(value: unknown): value is FeedPost {
  if (!value || typeof value !== "object") {
    return false
  }

  const post = value as Record<string, unknown>

  return (
    typeof post.post_id === "number" &&
    typeof post.user_id === "number" &&
    typeof post.caption === "string" &&
    typeof post.created_at === "string" &&
    (post.media_url === null ||
      typeof post.media_url === "string") &&
    (post.username === undefined ||
      typeof post.username === "string")
  )
}

export default function Feed() {
  const {
    user,
    token,
    isAuthenticated,
  } = useAuth()

  const account = user as {
    user_id?: number
    id?: number
    username?: string
  } | null | undefined

  const currentUserId =
    account?.user_id ?? account?.id ?? null

  const currentUsername = account?.username

  const [posts, setPosts] = useState<FeedPost[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [retryCount, setRetryCount] = useState(0)
  const [successMessage, setSuccessMessage] = useState("")

  useEffect(() => {
    const controller = new AbortController()

    const fetchPosts = async () => {
      try {
        const response: unknown = await getPosts()

        if (
          !Array.isArray(response) ||
          !response.every(isFeedPost)
        ) {
          throw new Error("Unexpected response format")
        }

        if (!controller.signal.aborted) {
          setPosts(response)
          setError(null)
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          console.error("Failed to load posts:", err)

          setError(
            "Couldn't load travel posts right now. Please try again."
          )
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }

    void fetchPosts()

    return () => controller.abort()
  }, [retryCount])

  useEffect(() => {
    if (!successMessage) {
      return
    }

    const timeout = window.setTimeout(() => {
      setSuccessMessage("")
    }, 5000)

    return () => window.clearTimeout(timeout)
  }, [successMessage])

  const handleRetry = () => {
    setLoading(true)
    setError(null)
    setSuccessMessage("")
    setRetryCount((count) => count + 1)
  }

  async function handleDelete(postId: number) {
    setSuccessMessage("")

    if (!isAuthenticated || !token) {
      throw new Error(
        "Please log in before deleting a post."
      )
    }

    const selectedPost = posts.find(
      (post) => post.post_id === postId
    )

    if (!selectedPost) {
      throw new Error("Post not found.")
    }

    if (
      currentUserId === null ||
      selectedPost.user_id !== currentUserId
    ) {
      throw new Error(
        "You can only delete your own posts."
      )
    }

    const response = await fetch(
      `${API_BASE_URL}/api/posts/${postId}`,
      {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    )

    if (response.status === 401) {
      throw new Error(
        "Your session has expired. Please log in again."
      )
    }

    if (response.status === 403) {
      throw new Error(
        "You do not have permission to delete this post."
      )
    }

    if (response.status === 404) {
      throw new Error(
        "This post no longer exists. Refresh the feed."
      )
    }

    if (!response.ok) {
      throw new Error(
        "Unable to delete this post. Please try again."
      )
    }

    setPosts((currentPosts) =>
      currentPosts.filter(
        (post) => post.post_id !== postId
      )
    )

    setSuccessMessage(
      "Your travel post was deleted successfully!"
    )
  }

  return (
    <main className="mx-auto max-w-3xl space-y-7 pb-20 md:pb-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-700">
            WeTravel community
          </p>

          <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#0D3B66]">
            Explore travel
          </h1>

          <p className="mt-1 text-sm text-gray-600">
            Discover places and experiences shared by travelers.
          </p>
        </div>

        <Link
          to="/create-post"
          className="inline-flex items-center gap-2 rounded-lg bg-[#0D3B66] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#15558b]"
        >
          <Plus size={17} aria-hidden="true" />
          Create post
        </Link>
      </div>

      {successMessage && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-xl border border-green-200 bg-green-50 p-4 text-sm font-medium text-green-800"
        >
          <CheckCircle size={20} aria-hidden="true" />
          {successMessage}
        </div>
      )}

      {loading ? (
        <div
          role="status"
          className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-gray-200 bg-white px-6 py-20 text-gray-600"
        >
          <LoaderCircle
            className="animate-spin text-[#0D3B66]"
            size={30}
            aria-hidden="true"
          />

          <p>Loading travel posts...</p>
        </div>
      ) : error ? (
        <div
          role="alert"
          className="flex flex-col items-center gap-4 rounded-2xl border border-red-200 bg-red-50 px-6 py-16 text-center"
        >
          <AlertCircle
            className="text-red-600"
            size={28}
            aria-hidden="true"
          />

          <p className="font-medium text-red-800">
            {error}
          </p>

          <button
            type="button"
            onClick={handleRetry}
            className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-red-800 ring-1 ring-red-200 hover:bg-red-100"
          >
            <RefreshCw size={16} aria-hidden="true" />
            Try again
          </button>
        </div>
      ) : posts.length === 0 ? (
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-gray-200 bg-white px-6 py-20 text-center">
          <Compass
            className="text-[#0D3B66]"
            size={35}
            aria-hidden="true"
          />

          <h2 className="text-lg font-semibold text-gray-900">
            No travel posts yet
          </h2>

          <p className="max-w-sm text-sm text-gray-600">
            Be the first traveler to share a destination
            with the community.
          </p>

          <Link
            to="/create-post"
            className="rounded-lg bg-[#0D3B66] px-4 py-2 text-sm font-semibold text-white hover:bg-[#15558b]"
          >
            Create a post
          </Link>
        </div>
      ) : (
        <section
          aria-label="Travel posts"
          className="space-y-6"
        >
          {posts.map((post) => (
            <PostCard
              key={post.post_id}
              post={post}
              currentUserId={
                isAuthenticated
                  ? currentUserId
                  : null
              }
              currentUsername={
                isAuthenticated
                  ? currentUsername
                  : undefined
              }
              onDelete={
                isAuthenticated
                  ? handleDelete
                  : undefined
              }
            />
          ))}
        </section>
      )}
    </main>
  )
}
