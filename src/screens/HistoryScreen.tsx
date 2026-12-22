import { useMemo, useState } from 'react'
import { Alert, StyleSheet, View } from 'react-native'
import { ExternalLink, History as HistoryIcon, Link2, Share2, Trash2 } from 'lucide-react-native'
import { formatBytes, formatDateTime } from '../core/format'
import type { HistoryEntry } from '../core/types'
import { Thumbnail } from '../components/Thumbnail'
import { Button, Card, EmptyState, ScreenHeader, SearchBox, Segmented, StatusBadge, T } from '../components/ui'
import { Engine } from '../engine/native'
import { tk } from '../i18n/tk'
import { useHistoryStore } from '../store/historyStore'
import { errorMessage, toast } from '../store/toastStore'
import { useTheme } from '../theme/theme'

const MIME = { mp3: 'audio/mpeg', mp4: 'video/mp4' } as const

async function act(fn: () => Promise<unknown>): Promise<void> {
  try {
    await fn()
  } catch (err) {
    toast.error(tk.toast.actionFailed, errorMessage(err))
  }
}

export function HistoryScreen() {
  const entries = useHistoryStore(s => s.entries)
  const [q, setQ] = useState('')
  const [fmt, setFmt] = useState<'all' | 'mp4' | 'mp3'>('all')
  const [status, setStatus] = useState<'all' | 'completed' | 'failed'>('all')

  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase()
    return entries.filter(
      e =>
        (fmt === 'all' || e.format === fmt) &&
        (status === 'all' || e.status === status) &&
        (!n || e.title.toLowerCase().includes(n) || e.sourceName.toLowerCase().includes(n)),
    )
  }, [entries, q, fmt, status])

  const confirmClear = () =>
    Alert.alert(tk.history.clear, tk.history.clearConfirm, [
      { text: tk.actions.cancel, style: 'cancel' },
      {
        text: tk.history.clear,
        style: 'destructive',
        onPress: () => {
          useHistoryStore.getState().clear()
          toast.success(tk.toast.historyCleared)
        },
      },
    ])

  return (
    <View>
      <ScreenHeader
        title={tk.history.title}
        subtitle={tk.history.count(entries.length)}
        right={
          <Button
            size="sm"
            variant="outline"
            icon={Trash2}
            accessibilityLabel={tk.history.clear}
            disabled={!entries.length}
            onPress={confirmClear}
          />
        }
      />
      <SearchBox value={q} onChange={setQ} placeholder={tk.history.search} />
      <View style={styles.filters}>
        <Segmented
          value={fmt}
          onChange={setFmt}
          options={[
            { value: 'all', label: tk.downloads.filters.all },
            { value: 'mp4', label: 'MP4' },
            { value: 'mp3', label: 'MP3' },
          ]}
        />
        <Segmented
          value={status}
          onChange={setStatus}
          options={[
            { value: 'all', label: tk.history.any },
            { value: 'completed', label: '✓' },
            { value: 'failed', label: '✕' },
          ]}
        />
      </View>
      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={HistoryIcon}
            title={entries.length ? tk.history.noMatch : tk.history.empty}
            hint={entries.length ? tk.history.noMatchHint : tk.history.emptyHint}
          />
        </Card>
      ) : (
        <View style={{ gap: 10 }}>
          {filtered.map(e => (
            <HistoryRow key={e.id} e={e} />
          ))}
        </View>
      )}
    </View>
  )
}

function HistoryRow({ e }: { e: HistoryEntry }) {
  const { c } = useTheme()
  return (
    <Card style={{ padding: 12 }}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Thumbnail uri={e.thumbnail} type={e.format} style={{ width: 84, height: 50 }} />
        <View style={{ flex: 1 }}>
          <T variant="label" numberOfLines={2} style={{ fontSize: 13.5 }}>
            {e.title}
          </T>
          <T variant="small" tone={e.status === 'failed' ? 'danger' : 'subtle'} numberOfLines={2}>
            {e.status === 'failed' && e.error
              ? e.error
              : `${e.qualityLabel} · ${formatBytes(e.fileSize)} · ${e.sourceName}`}
          </T>
        </View>
      </View>
      <View style={[styles.footer, { borderTopColor: c.border }]}>
        <StatusBadge status={e.status} />
        <T variant="small" tone="subtle" style={{ flex: 1 }}>
          {formatDateTime(e.date)}
        </T>
        {e.fileUri && e.status === 'completed' ? (
          <>
            <Button
              size="sm"
              variant="ghost"
              icon={ExternalLink}
              accessibilityLabel={tk.actions.open}
              onPress={() => void act(() => Engine.openFile(e.fileUri!, MIME[e.format]))}
            />
            <Button
              size="sm"
              variant="ghost"
              icon={Share2}
              accessibilityLabel={tk.actions.share}
              onPress={() => void act(() => Engine.shareFile(e.fileUri!, MIME[e.format]))}
            />
          </>
        ) : null}
        <Button
          size="sm"
          variant="ghost"
          icon={Link2}
          accessibilityLabel={tk.history.openSource}
          onPress={() => void act(() => Engine.openUrl(e.sourceUrl))}
        />
        <Button
          size="sm"
          variant="ghost"
          icon={Trash2}
          accessibilityLabel={tk.history.removeEntry}
          onPress={() => useHistoryStore.getState().remove(e.id)}
        />
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  filters: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginVertical: 12 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
})
