
import { useState } from "react"
import {
  ImageOff,
  MapPin,
  CalendarDays,
  UserRound,
  Trash2,
} from "lucide-react"

export type FeedPost = {
  post_id: number
  user_id: number
  username?: string
  caption: string
  media_url: string | null
  location: {
    name: string
    latitude: number
    longitude: number
  } | null
  created_at: string
}

type PostCardProps = {
  post: FeedPost
  currentUserId?: number | null
  currentUsername?: string
  onDelete?: (postId: number) => Promise<void>
}

function readableDate(value: string): string {
  const date = new Date(value)

  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(date)
}

export default function PostCard({
  post,
  currentUserId,
  currentUsername,
  onDelete,
}: PostCardProps) {
  const [imageFailed, setImageFailed] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState("")

  const showImage =
    Boolean(post.media_url) && !imageFailed

  const isOwner =
    currentUserId != null &&
    currentUserId === post.user_id

  const authorName =
    post.username?.trim() ||
    (isOwner ? currentUsername?.trim() : undefined) ||
    `Traveler #${post.user_id}`

  async function handleDelete() {
    if (!isOwner || !onDelete || isDeleting) {
      return
    }

    const confirmed = window.confirm(
      "Are you sure you want to delete this travel post? This action cannot be undone."
    )

    if (!confirmed) {
      return
    }

    setIsDeleting(true)
    setDeleteError("")

    try {
      await onDelete(post.post_id)
    } catch (error) {
      setDeleteError(
        error instanceof Error
          ? error.message
          : "Unable to delete this post. Please try again."
      )
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <article className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
      {/* Post header */}
      <header className="flex flex-wrap items-center gap-3 px-5 py-4">
        <div
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-50 text-[#0D3B66]"
          aria-hidden="true"
        >
          <UserRound size={22} />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-sm font-semibold text-gray-900">
              {authorName}
            </p>

            {isOwner && (
              <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-[#0D3B66]">
                Your post
              </span>
            )}
          </div>

          <p className="flex flex-wrap items-center gap-1 text-xs text-gray-500">
            <MapPin size={13} aria-hidden="true" />

            {post.location?.name ||
              "Location unavailable"}
          </p>
        </div>

        <p className="flex shrink-0 items-center gap-1 text-xs text-gray-500">
          <CalendarDays
            size={13}
            aria-hidden="true"
          />

          <time dateTime={post.created_at}>
            {readableDate(post.created_at)}
          </time>
        </p>
      </header>

      {/* Travel photo */}
      {showImage && (
        <div className="flex items-center justify-center bg-slate-100">
          <img
            src={post.media_url!}
            alt={`Travel photo for ${
              post.location?.name || "this post"
            }`}
            className="max-h-[480px] w-full object-contain"
            loading="lazy"
            onError={() => setImageFailed(true)}
          />
        </div>
      )}

      {/* Display a small message for unavailable images */}
      {post.media_url && imageFailed && (
        <div className="flex items-center justify-center gap-2 bg-slate-50 px-5 py-4 text-sm text-gray-500">
          <ImageOff
            size={18}
            aria-hidden="true"
          />

          Photo could not be loaded.
        </div>
      )}

      {/* Post caption */}
      <div className="space-y-4 px-5 py-4">
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-gray-800">
          {post.caption}
        </p>

        {!post.media_url && (
          <p className="text-xs text-gray-500">
            No photo available for this post
          </p>
        )}

        {/* Delete error message */}
        {deleteError && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          >
            {deleteError}
          </div>
        )}

        {/* Post footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-3">
          <span className="flex items-center gap-1 text-xs font-medium text-[#0D3B66]">
            <MapPin
              size={14}
              aria-hidden="true"
            />

            {post.location?.name ||
              "Unspecified destination"}
          </span>

          {/* Only the post owner can see the delete button */}
          {isOwner && onDelete && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={isDeleting}
              aria-label="Delete post"
              className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Trash2
                size={15}
                aria-hidden="true"
              />

              {isDeleting
                ? "Deleting..."
                : "Delete post"}
            </button>
          )}
        </div>
      </div>
    </article>
  )
}
