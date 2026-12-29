import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

export type GameType = {
  gameId: string
  new: boolean
}

export const InfiniteScroll = ({
  setGameId,
  games,
  refreshGames,
  title,
  showNewBadge = true,
}: {
  setGameId: React.Dispatch<React.SetStateAction<string>>
  games: GameType[]
  refreshGames: () => Promise<void>
  title: string
  showNewBadge?: boolean
}) => {
  const [items, setItems] = useState<GameType[]>([])
  const [hasMore, setHasMore] = useState(true)
  const [loading, setLoading] = useState(false)
  const scrollContainerRef = useRef<HTMLDivElement | null>(null)
  const contractsPerPage = 12
  const navigate = useNavigate()

  const fetchMoreItems = useCallback(
    async (offset: number): Promise<GameType[]> => {
      return games ? games.slice(offset, offset + contractsPerPage) : []
    },
    [contractsPerPage, games],
  )

  const loadMoreItems = useCallback(async () => {
    if (loading || !hasMore) return

    setLoading(true)
    const newItems = await fetchMoreItems(items.length)

    setItems((prev) => [...prev, ...newItems])
    if (newItems.length < contractsPerPage) setHasMore(false) // Stop fetching when no more items are available
    setLoading(false)
  }, [loading, hasMore, items, fetchMoreItems])

  const handleScroll = () => {
    const container = scrollContainerRef.current
    if (container) {
      const bottomReached = container.scrollTop + container.clientHeight >= container.scrollHeight
      if (bottomReached) {
        loadMoreItems()
      }
    }
  }

  useEffect(() => {
    // Initial fetch without relying on scroll
    const initialFetch = async () => {
      setLoading(true)
      const initialItems = await fetchMoreItems(0)
      setItems(initialItems)
      if (initialItems.length < contractsPerPage) setHasMore(false)
      setLoading(false)
    }

    initialFetch()
  }, [fetchMoreItems])

  return (
    <Card className="h-full gap-0 overflow-hidden py-0">
      <div className="flex items-center justify-center gap-1 border-b border-border px-4 py-3">
        <h3 className="text-base font-bold text-muted-foreground">{title}</h3>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Refresh ${title}`}
          onClick={() => {
            void refreshGames()
          }}
        >
          <RefreshCw />
        </Button>
      </div>
      <div
        ref={scrollContainerRef}
        className="max-h-[calc(100vh-9rem)] flex-1 overflow-auto"
        onScroll={handleScroll}
      >
        <ul className="space-y-2 p-4">
          {items.map((item, index) => (
            <li
              key={index}
              className="relative cursor-pointer rounded-md bg-muted p-2 text-sm text-foreground shadow-sm hover:bg-accent"
              title={item.gameId}
              onClick={() => {
                navigate(`/game/${item.gameId}`)
                setGameId(item.gameId)
              }}
            >
              <span className="block truncate">{item.gameId}</span>
              {showNewBadge && item.new && (
                <div className="absolute -top-1 -right-1 z-10 inline-flex size-3 rounded-full bg-[var(--bc-danger-500)]"></div>
              )}
            </li>
          ))}
        </ul>
        {loading && <div className="p-4 text-center text-muted-foreground">Loading...</div>}
      </div>
    </Card>
  )
}
