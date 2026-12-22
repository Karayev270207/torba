import { useEffect, useMemo, useState } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AlertTriangle, Check, Clock, Download, Film, FolderOpen, Info, Music2, User, X } from 'lucide-react-native'
import { formatBytes, formatDuration } from '../core/format'
import type { AudioOption, MediaInfo, OutputFormat, VideoOption } from '../core/types'
import { tk } from '../i18n/tk'
import { startDownload } from '../runtime'
import { useAnalyzeStore } from '../store/analyzeStore'
import { useSettingsStore } from '../store/settingsStore'
import { errorMessage, toast } from '../store/toastStore'
import { useTheme } from '../theme/theme'
import { Thumbnail } from './Thumbnail'
import { Badge, Button, Segmented, T } from './ui'

type Option = VideoOption | AudioOption
const keyOf = (o: Option): string => (o.kind === 'video' ? `v${o.height ?? 'best'}` : `a${o.bitrate}`)

export function pickDefault(
  media: MediaInfo,
  format: OutputFormat,
  prefHeight: number,
  prefBitrate: number,
): Option | null {
  if (format === 'mp4') {
    const opts = media.videoOptions
    if (!opts.length) return null
    const within = opts.filter(o => o.height != null && o.height <= prefHeight)
    return within[within.length - 1] ?? opts[0] ?? null
  }
  const opts = media.audioOptions
  return opts.find(o => o.bitrate === prefBitrate) ?? opts.find(o => !o.exceedsSource) ?? opts[0] ?? null
}

/** Bottom sheet shown after analysis: MP4/MP3, available qualities, size, destination. */
export function QualitySheet() {
  const { c } = useTheme()
  const insets = useSafeAreaInsets()
  const { media, sheetOpen, closeSheet, preferredFormat, reset } = useAnalyzeStore()
  const settings = useSettingsStore(s => s.settings)
  const canVideo = !!media?.videoOptions.length
  const canAudio = !!media?.audioOptions.length
  const [format, setFormat] = useState<OutputFormat>('mp4')
  const [selected, setSelected] = useState<string | null>(null)

  useEffect(() => {
    if (!media || !sheetOpen) return
    const wanted = preferredFormat ?? settings.defaultFormat
    const f: OutputFormat = wanted === 'mp4' && canVideo ? 'mp4' : canAudio ? 'mp3' : 'mp4'
    setFormat(f)
    const d = pickDefault(media, f, settings.defaultVideoQuality, settings.defaultAudioBitrate)
    setSelected(d ? keyOf(d) : null)
  }, [
    media,
    sheetOpen,
    preferredFormat,
    settings.defaultFormat,
    settings.defaultVideoQuality,
    settings.defaultAudioBitrate,
    canVideo,
    canAudio,
  ])

  const options: Option[] = useMemo(
    () => (!media ? [] : format === 'mp4' ? media.videoOptions : media.audioOptions),
    [media, format],
  )
  const chosen = options.find(o => keyOf(o) === selected) ?? null

  const switchFormat = (f: OutputFormat) => {
    if (!media) return
    setFormat(f)
    const d = pickDefault(media, f, settings.defaultVideoQuality, settings.defaultAudioBitrate)
    setSelected(d ? keyOf(d) : null)
  }

  const destination =
    settings.saveLocation === 'download'
      ? 'Download/MediaFlow'
      : format === 'mp3'
      ? 'Music/MediaFlow'
      : 'Movies/MediaFlow'

  const onDownload = () => {
    if (!media || !chosen) return
    try {
      startDownload({
        url: media.url,
        title: media.title,
        thumbnail: media.thumbnail,
        durationSec: media.durationSec,
        source: media.source,
        format,
        quality: chosen.kind === 'video' ? chosen.height : chosen.bitrate,
        saveLocation: settings.saveLocation,
        estimatedSize: chosen.estimatedSize,
      })
      toast.success(tk.toast.started, media.title)
      closeSheet()
      reset()
    } catch (err) {
      toast.error(tk.toast.couldNotStart, errorMessage(err))
    }
  }

  const formatOptions = [
    ...(canVideo ? [{ value: 'mp4' as const, label: tk.quality.video, icon: Film }] : []),
    ...(canAudio ? [{ value: 'mp3' as const, label: tk.quality.audio, icon: Music2 }] : []),
  ]

  return (
    <Modal
      visible={sheetOpen && !!media}
      transparent
      animationType="slide"
      onRequestClose={closeSheet}
      statusBarTranslucent>
      <Pressable
        style={[StyleSheet.absoluteFill, { backgroundColor: c.overlay }]}
        onPress={closeSheet}
        accessibilityLabel={tk.actions.close}
      />
      {media ? (
        <View style={[styles.sheet, { backgroundColor: c.surface, paddingBottom: insets.bottom + 12 }]}>
          <View style={[styles.grabber, { backgroundColor: c.borderStrong }]} />

          <View style={styles.headerRow}>
            <Thumbnail uri={media.thumbnail} type={format} style={styles.thumb} />
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', gap: 6, marginBottom: 4 }}>
                <Badge tone="primary">{media.source.name}</Badge>
                {!media.hasAudio ? <Badge tone="warning">{tk.quality.noAudio}</Badge> : null}
              </View>
              <T variant="label" numberOfLines={2} selectable>
                {media.title}
              </T>
              <View style={styles.meta}>
                {media.uploader ? (
                  <View style={styles.metaItem}>
                    <User size={12} color={c.muted} />
                    <T variant="small" tone="muted" numberOfLines={1} style={{ maxWidth: 140 }}>
                      {media.uploader}
                    </T>
                  </View>
                ) : null}
                <View style={styles.metaItem}>
                  <Clock size={12} color={c.muted} />
                  <T variant="small" tone="muted">
                    {formatDuration(media.durationSec)}
                  </T>
                </View>
              </View>
            </View>
            <Button variant="ghost" size="sm" icon={X} onPress={closeSheet} accessibilityLabel={tk.actions.close} />
          </View>

          <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={{ paddingBottom: 8 }}>
            <Segmented value={format} onChange={switchFormat} options={formatOptions} style={{ marginBottom: 6 }} />
            <T variant="small" tone="subtle" style={{ marginBottom: 12 }}>
              {format === 'mp4' ? tk.quality.onlyAvailable : tk.quality.convertedNote}
            </T>

            <View style={styles.grid}>
              {options.map(o => {
                const k = keyOf(o)
                const active = k === selected
                return (
                  <Pressable
                    key={k}
                    onPress={() => setSelected(k)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    style={[
                      styles.option,
                      { backgroundColor: active ? c.infoBg : c.surface2, borderColor: active ? c.primary : c.border },
                    ]}>
                    {active ? (
                      <View style={[styles.check, { backgroundColor: c.primary }]}>
                        <Check size={11} color="#fff" />
                      </View>
                    ) : null}
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <T style={{ fontSize: 19, fontWeight: '700' }}>{o.label}</T>
                      {o.kind === 'video' && o.badge ? <Badge tone="primary">{o.badge}</Badge> : null}
                    </View>
                    <T variant="small" tone="muted" numberOfLines={1} style={{ marginTop: 3 }}>
                      {o.kind === 'video'
                        ? [o.vcodec, o.fps ? `${Math.round(o.fps)} fps` : null, o.acodec].filter(Boolean).join(' · ') ||
                          'MP4'
                        : o.sourceBitrate
                        ? `${tk.quality.source} ~${o.sourceBitrate} kbps`
                        : 'MP3 CBR'}
                    </T>
                    <T variant="label" style={{ marginTop: 8, fontSize: 13 }}>
                      {o.estimatedSize != null
                        ? `${o.kind === 'audio' || o.sizeIsApproximate ? '≈ ' : ''}${formatBytes(o.estimatedSize)}`
                        : tk.quality.sizeUnknown}
                    </T>
                    {o.kind === 'audio' && o.exceedsSource ? (
                      <View style={[styles.metaItem, { marginTop: 4 }]}>
                        <AlertTriangle size={11} color={c.warning} />
                        <T variant="small" tone="warning" style={{ fontSize: 11 }}>
                          {tk.quality.aboveSource}
                        </T>
                      </View>
                    ) : null}
                  </Pressable>
                )
              })}
            </View>

            {options.length === 0 ? (
              <View style={[styles.note, { backgroundColor: c.warningBg }]}>
                <T variant="small" tone="warning">
                  {tk.quality.noFormats}
                </T>
              </View>
            ) : null}

            {chosen?.note ? (
              <View style={[styles.note, { backgroundColor: c.surface3 }]}>
                <Info size={15} color={c.info} />
                <T variant="small" tone="muted" style={{ flex: 1 }}>
                  {chosen.note}
                </T>
              </View>
            ) : null}

            <View style={[styles.dest, { backgroundColor: c.surface2, borderColor: c.border }]}>
              <FolderOpen size={18} color={c.info} />
              <View style={{ flex: 1 }}>
                <T variant="tiny" tone="subtle">
                  {tk.quality.saveTo.toUpperCase()}
                </T>
                <T variant="body">{destination}</T>
              </View>
            </View>
            <T variant="small" tone="subtle" style={{ marginTop: 10 }}>
              {tk.quality.legal}
            </T>
          </ScrollView>

          <View style={styles.footer}>
            <Button title={tk.quality.cancel} variant="ghost" onPress={closeSheet} />
            <Button
              title={tk.quality.downloadNow}
              icon={Download}
              size="lg"
              onPress={onDownload}
              disabled={!chosen}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      ) : null}
    </Modal>
  )
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 18,
    paddingTop: 8,
  },
  grabber: { alignSelf: 'center', width: 42, height: 5, borderRadius: 3, marginBottom: 12 },
  headerRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', marginBottom: 14 },
  thumb: { width: 104, height: 62 },
  meta: { flexDirection: 'row', gap: 12, marginTop: 4 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  option: { width: '48.5%', borderWidth: 1.5, borderRadius: 16, padding: 13 },
  check: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 19,
    height: 19,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  note: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', padding: 12, borderRadius: 12, marginTop: 12 },
  dest: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 12,
  },
  footer: { flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 10 },
})
