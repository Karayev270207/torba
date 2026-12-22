import { memo } from 'react'
import { StyleSheet, View } from 'react-native'
import { ExternalLink, Pause, Play, RotateCcw, Share2, Square, Trash2 } from 'lucide-react-native'
import { formatBytes, formatEta, formatSpeed, qualityLabel } from '../core/format'
import type { DownloadTask } from '../core/types'
import { Engine } from '../engine/native'
import { tk } from '../i18n/tk'
import { queue } from '../runtime'
import { errorMessage, toast } from '../store/toastStore'
import { useTheme } from '../theme/theme'
import { Thumbnail } from './Thumbnail'
import { Badge, Button, Card, ProgressBar, StatusBadge, T } from './ui'

const MIME = { mp3: 'audio/mpeg', mp4: 'video/mp4' } as const

async function act(fn: () => unknown | Promise<unknown>): Promise<void> {
  try {
    await fn()
  } catch (err) {
    toast.error(tk.toast.actionFailed, errorMessage(err))
  }
}

export const DownloadCard = memo(function DownloadCardView({
  task,
  compact,
}: {
  task: DownloadTask
  compact?: boolean
}) {
  const { c } = useTheme()
  const { request: r, status } = task
  const active = status === 'downloading' || status === 'processing'
  const pct = task.progress != null ? Math.round(task.progress * 100) : null
  const finished = status === 'completed' || status === 'failed' || status === 'canceled'

  return (
    <Card style={styles.card}>
      <View style={styles.row}>
        <Thumbnail uri={r.thumbnail} type={r.format} style={compact ? styles.thumbSm : styles.thumb} />
        <View style={{ flex: 1 }}>
          <T variant="label" numberOfLines={2}>
            {r.title}
          </T>
          <View style={styles.meta}>
            <Badge tone={r.format === 'mp3' ? 'primary' : 'neutral'}>{r.format}</Badge>
            <T variant="small" tone="muted">
              {qualityLabel(r.format, r.quality).replace(/^MP[34] · /, '')} · {r.source.name}
            </T>
          </View>
        </View>
      </View>

      <View style={{ marginTop: 10 }}>
        <View style={styles.statusRow}>
          <StatusBadge status={status} />
          {active && pct != null ? (
            <T variant="label" style={{ fontVariant: ['tabular-nums'] }}>
              {pct}%
            </T>
          ) : null}
        </View>

        {!finished ? (
          <View style={{ marginTop: 8 }}>
            <ProgressBar value={active ? task.progress : task.progress ?? 0} />
            <T variant="small" tone="muted" numberOfLines={1} style={{ marginTop: 6 }}>
              {task.stage}
            </T>
            {active ? (
              <T variant="small" tone="subtle" style={{ marginTop: 2, fontVariant: ['tabular-nums'] }}>
                {formatBytes(task.downloadedBytes)}
                {task.totalBytes ? ` / ${formatBytes(task.totalBytes)}` : ''} · {formatSpeed(task.speed)} ·{' '}
                {formatEta(task.eta)}
              </T>
            ) : null}
          </View>
        ) : null}

        {status === 'failed' && task.error ? (
          <View style={[styles.error, { backgroundColor: c.dangerBg }]}>
            <T variant="small" tone="danger" numberOfLines={4} selectable>
              {task.error}
            </T>
          </View>
        ) : null}
        {status === 'completed' ? (
          <T variant="small" tone="muted" numberOfLines={1} style={{ marginTop: 6 }}>
            {formatBytes(task.fileSize)} · {task.fileName}
          </T>
        ) : null}
      </View>

      <View style={styles.actions}>
        {status === 'downloading' ? (
          <Button
            size="sm"
            variant="secondary"
            icon={Pause}
            title={tk.actions.pause}
            onPress={() => void act(() => queue.pause(task.id))}
          />
        ) : null}
        {status === 'paused' ? (
          <Button
            size="sm"
            icon={Play}
            title={tk.actions.resume}
            onPress={() => void act(() => queue.resume(task.id))}
          />
        ) : null}
        {status === 'failed' || status === 'canceled' ? (
          <Button
            size="sm"
            icon={RotateCcw}
            title={tk.actions.retry}
            onPress={() => void act(() => queue.retry(task.id))}
          />
        ) : null}
        {active || status === 'queued' || status === 'paused' ? (
          <Button
            size="sm"
            variant="ghost"
            icon={Square}
            title={tk.actions.cancel}
            onPress={() => void act(() => queue.cancel(task.id))}
          />
        ) : null}
        {status === 'completed' && task.fileUri ? (
          <>
            <Button
              size="sm"
              variant="secondary"
              icon={ExternalLink}
              title={tk.actions.open}
              onPress={() => void act(() => Engine.openFile(task.fileUri!, MIME[r.format]))}
            />
            <Button
              size="sm"
              variant="ghost"
              icon={Share2}
              title={tk.actions.share}
              onPress={() => void act(() => Engine.shareFile(task.fileUri!, MIME[r.format]))}
            />
          </>
        ) : null}
        {finished ? (
          <Button
            size="sm"
            variant="ghost"
            icon={Trash2}
            accessibilityLabel={tk.actions.remove}
            onPress={() => void act(() => queue.remove(task.id))}
          />
        ) : null}
      </View>
    </Card>
  )
})

const styles = StyleSheet.create({
  card: { padding: 14 },
  row: { flexDirection: 'row', gap: 12 },
  thumb: { width: 96, height: 58 },
  thumbSm: { width: 76, height: 46 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 5, flexWrap: 'wrap' },
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  error: { padding: 10, borderRadius: 10, marginTop: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
})
