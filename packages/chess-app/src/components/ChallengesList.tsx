import { User } from '@bitcoin-computer/chess-contracts'
import { Modal } from '@bitcoin-computer/components'
import { useCallback, useEffect, useRef, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { creaetUserModal } from './CreateUser'
import { startGameModal } from './StartGame'

export type ChallengeType = {
  challengeId: string
  new: boolean
}

export const ChallengeList = ({
  challenges,
  setChallengeId,
  user,
  refreshList,
}: {
  challenges: ChallengeType[]
  setChallengeId: React.Dispatch<React.SetStateAction<string>>
  user: User | null
  refreshList: () => Promise<void>
}) => {
  const [items, setItems] = useState<ChallengeType[]>([])
  const [hasMore, setHasMore] = useState(true)
  const [loading, setLoading] = useState(false)
  const scrollContainerRef = useRef<HTMLDivElement | null>(null)
  const itemsPerPage = 12

  const fetchMoreItems = useCallback(
    async (offset: number): Promise<ChallengeType[]> => {
      return challenges ? challenges.slice(offset, offset + itemsPerPage) : []
    },
    [itemsPerPage, challenges],
  )

  const loadMoreItems = useCallback(async () => {
    if (loading || !hasMore) return

    setLoading(true)
    const newItems = await fetchMoreItems(items.length)

    setItems((prev) => [...prev, ...newItems])
    if (newItems.length < itemsPerPage) setHasMore(false) // Stop fetching when no more items are available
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
      if (initialItems.length < itemsPerPage) setHasMore(false)
      setLoading(false)
    }

    initialFetch()
  }, [fetchMoreItems])

  const openModal = (item: string) => {
    if (!user) {
      window.setTimeout(() => Modal.showModal(creaetUserModal), 0)
      return
    }
    setChallengeId(item)
    window.setTimeout(() => Modal.showModal(startGameModal), 0)
  }

  return (
    <Card className="h-full gap-0 overflow-hidden py-0">
      <div className="flex items-center justify-center gap-1 border-b border-border px-4 py-3">
        <h3 className="text-base font-bold text-muted-foreground">My Challenges</h3>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Refresh My Challenges"
          onClick={() => {
            void refreshList()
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
              title={item.challengeId}
              onClick={() => openModal(item.challengeId)}
            >
              <span className="block truncate">{item.challengeId}</span>
              {item.new && (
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
