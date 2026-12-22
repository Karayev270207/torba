import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react'
import { Alert, Pressable, RefreshControl, StyleSheet, View } from 'react-native'
import { ExternalLink, LayoutGrid, Library, List, Share2, Trash2 } from 'lucide-react-native'
import { formatBytes, formatDate } from '../core/format'
import type { LibraryItem } from '../core/types'
import { Thumbnail } from '../components/Thumbnail'
import { Badge, Button, Card, EmptyState, ScreenHeader, SearchBox, Segmented, T } from '../components/ui'
import { Engine, nativeErrorCode, nativeErrorMessage } from '../engine/native'
import { tk } from '../i18n/tk'
import { useHistoryStore } from '../store/historyStore'
import { toast } from '../store/toastStore'

/** Exposes a pull-to-refresh control for the parent ScrollView. */
export function useLibraryRefresh(): { control: ReactElement; reloadKey: number } {
  const [reloadKey, setKey] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const control = (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true)
        setKey(k => k + 1)
        setTimeout(() => setRefreshing(false), 600)
      }}
    />
  )
  return { control, reloadKey }
}

export function LibraryScreen({ reloadKey }: { reloadKey: number }) {
  const history = useHistoryStore(s => s.entries)
  const [items, setItems] = useState<LibraryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [type, setType] = useState<'all' | 'mp4' | 'mp3'>('all')
  const [q, setQ] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const raw = await Engine.listLibrary()
      const meta = new Map(history.filter(h => h.fileUri).map(h => [h.fileUri!, h]))
      setItems(
        raw.map(r => {
          const h = meta.get(r.uri)
          return {
            ...r,
            type: r.mime.startsWith('audio/') ? 'mp3' : 'mp4',
            title: h?.title ?? null,
            thumbnail: h?.thumbnail ?? null,
            sourceUrl: h?.sourceUrl ?? null,
          } as LibraryItem
        }),
      )
    } catch (err) {
      toast.error(tk.toast.actionFailed, nativeErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [history])

  useEffect(() => {
    void load()
  }, [load, reloadKey])

  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase()
    return items.filter(
      i => (type === 'all' || i.type === type) && (!n || (i.title ?? i.name).toLowerCase().includes(n)),
    )
  }, [items, q, type])
  const total = filtered.reduce((s, i) => s + i.size, 0)

  const open = (i: LibraryItem) =>
    Engine.openFile(i.uri, i.mime).catch(err =>
      toast.error(
        tk.toast.actionFailed,
        nativeErrorCode(err) === 'NO_APP' ? tk.library.noApp : nativeErrorMessage(err),
      ),
    )
  const share = (i: LibraryItem) =>
    Engine.shareFile(i.uri, i.mime).catch(err => toast.error(tk.toast.actionFailed, nativeErrorMessage(err)))
  const remove = (i: LibraryItem) =>
    Alert.alert(tk.library.deleteTitle, tk.library.deleteBody(i.name), [
      { text: tk.actions.cancel, style: 'cancel' },
      {
        text: tk.actions.delete,
        style: 'destructive',
        onPress: async () => {
          try {
            await Engine.deleteFile(i.uri)
            useHistoryStore.getState().forgetUri(i.uri)
            toast.success(tk.library.deleted, i.name)
            void load()
          } catch (err) {
            toast.error(
              tk.toast.actionFailed,
              /NOT_OWNER/.test(nativeErrorMessage(err)) ? tk.library.notOwner : nativeErrorMessage(err),
            )
          }
        },
      },
    ])

  return (
    <View>
      <ScreenHeader title={tk.library.title} subtitle={tk.library.subtitle(filtered.length, formatBytes(total))} />
      <SearchBox value={q} onChange={setQ} placeholder={tk.library.search} />
      <View style={styles.filters}>
        <Segmented
          value={type}
          onChange={setType}
          options={[
            { value: 'all', label: tk.downloads.filters.all, count: items.length },
            { value: 'mp4', label: tk.library.videos, count: items.filter(i => i.type === 'mp4').length },
            { value: 'mp3', label: tk.library.audio, count: items.filter(i => i.type === 'mp3').length },
          ]}
        />
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: 'grid', label: '', icon: LayoutGrid },
            { value: 'list', label: '', icon: List },
          ]}
        />
      </View>

      {!loading && filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={Library}
            title={items.length ? tk.history.noMatch : tk.library.empty}
            hint={items.length ? tk.history.noMatchHint : tk.library.emptyHint}
          />
        </Card>
      ) : view === 'grid' ? (
        <View style={styles.grid}>
          {filtered.map(i => (
            <Card key={i.uri} style={styles.tile}>
              <Pressable onPress={() => void open(i)} accessibilityLabel={tk.actions.open}>
                <Thumbnail uri={i.thumbnail} type={i.type} style={styles.tileThumb} />
              </Pressable>
              <View style={{ padding: 10 }}>
                <T variant="label" numberOfLines={2} style={{ fontSize: 13 }}>
                  {i.title ?? i.name}
                </T>
                <View style={styles.tileMeta}>
                  <Badge tone={i.type === 'mp3' ? 'primary' : 'neutral'}>{i.type}</Badge>
                  <T variant="small" tone="subtle">
                    {formatBytes(i.size)}
                  </T>
                </View>
                <View style={styles.tileActions}>
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={ExternalLink}
                    accessibilityLabel={tk.actions.open}
                    onPress={() => void open(i)}
                  />
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={Share2}
                    accessibilityLabel={tk.actions.share}
                    onPress={() => void share(i)}
                  />
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={Trash2}
                    accessibilityLabel={tk.actions.delete}
                    onPress={() => remove(i)}
                  />
                </View>
              </View>
            </Card>
          ))}
        </View>
      ) : (
        <Card>
          {filtered.map(i => (
            <Pressable key={i.uri} onPress={() => void open(i)} style={styles.listRow}>
              <Thumbnail uri={i.thumbnail} type={i.type} style={{ width: 64, height: 40, borderRadius: 9 }} />
              <View style={{ flex: 1 }}>
                <T variant="label" numberOfLines={1} style={{ fontSize: 13.5 }}>
                  {i.title ?? i.name}
                </T>
                <T variant="small" tone="subtle" numberOfLines={1}>
                  {formatBytes(i.size)} · {formatDate(i.modifiedAt)} · {i.folder.replace(/\/$/, '')}
                </T>
              </View>
              <Button
                size="sm"
                variant="ghost"
                icon={Share2}
                accessibilityLabel={tk.actions.share}
                onPress={() => void share(i)}
              />
              <Button
                size="sm"
                variant="ghost"
                icon={Trash2}
                accessibilityLabel={tk.actions.delete}
                onPress={() => remove(i)}
              />
            </Pressable>
          ))}
        </Card>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  filters: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginVertical: 12, flexWrap: 'wrap' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  tile: { width: '48.5%', overflow: 'hidden' },
  tileThumb: { width: '100%', aspectRatio: 16 / 9, borderRadius: 0 },
  tileMeta: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  tileActions: { flexDirection: 'row', gap: 2, marginTop: 8 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10 },
})
