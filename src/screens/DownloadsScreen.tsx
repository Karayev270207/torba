import { useMemo, useState } from 'react'
import { ScrollView, View } from 'react-native'
import { Download, Eraser } from 'lucide-react-native'
import { formatSpeed } from '../core/format'
import type { DownloadTask } from '../core/types'
import { DownloadCard } from '../components/DownloadCard'
import { Button, Card, EmptyState, ScreenHeader, Segmented } from '../components/ui'
import { tk } from '../i18n/tk'
import { queue } from '../runtime'
import { taskList, useDownloadStore } from '../store/downloadStore'

type Filter = 'all' | 'downloading' | 'completed' | 'failed' | 'paused'

const match: Record<Filter, (t: DownloadTask) => boolean> = {
  all: () => true,
  downloading: t => t.status === 'downloading' || t.status === 'processing' || t.status === 'queued',
  completed: t => t.status === 'completed',
  failed: t => t.status === 'failed' || t.status === 'canceled',
  paused: t => t.status === 'paused',
}

export function DownloadsScreen() {
  const tasks = useDownloadStore(s => s.tasks)
  const [filter, setFilter] = useState<Filter>('all')
  const list = useMemo(() => taskList(tasks), [tasks])
  const filtered = list.filter(match[filter])
  const count = (f: Filter) => list.filter(match[f]).length
  const speed = list.filter(t => t.status === 'downloading').reduce((s, t) => s + (t.speed ?? 0), 0)
  const hasFinished = list.some(t => t.status === 'completed' || t.status === 'failed' || t.status === 'canceled')

  return (
    <View>
      <ScreenHeader
        title={tk.downloads.title}
        subtitle={
          count('downloading')
            ? tk.downloads.subtitleActive(count('downloading'), formatSpeed(speed))
            : tk.downloads.subtitleIdle
        }
        right={
          <Button
            size="sm"
            variant="outline"
            icon={Eraser}
            accessibilityLabel={tk.actions.clearFinished}
            disabled={!hasFinished}
            onPress={() => queue.clearFinished()}
          />
        }
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
        <Segmented
          value={filter}
          onChange={setFilter}
          options={(['all', 'downloading', 'completed', 'failed', 'paused'] as Filter[]).map(f => ({
            value: f,
            label: tk.downloads.filters[f],
            count: count(f),
          }))}
        />
      </ScrollView>
      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={Download}
            title={filter === 'all' ? tk.downloads.empty : tk.downloads.emptyFilter}
            hint={filter === 'all' ? tk.downloads.emptyHint : undefined}
          />
        </Card>
      ) : (
        <View style={{ gap: 10 }}>
          {filtered.map(t => (
            <DownloadCard key={t.id} task={t} />
          ))}
        </View>
      )}
    </View>
  )
}
