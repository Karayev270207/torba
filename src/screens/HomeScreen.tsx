import { useMemo } from 'react'
import { ActivityIndicator, Image, Pressable, StyleSheet, TextInput, View } from 'react-native'
import {
  AlertCircle,
  Camera,
  ClipboardPaste,
  Download,
  Film,
  Globe,
  Link2,
  Music2,
  Sparkles,
  SquarePlay,
  X,
  type LucideIcon,
} from 'lucide-react-native'
import { formatBytes, formatDate } from '../core/format'
import { SOURCES, detectSource } from '../core/sources'
import type { SourceId } from '../core/types'
import { validateMediaUrl } from '../core/url'
import { DownloadCard } from '../components/DownloadCard'
import { Thumbnail } from '../components/Thumbnail'
import { BrandGradient, Button, Card, EmptyState, Segmented, StatusBadge, T } from '../components/ui'
import { Engine } from '../engine/native'
import { tk } from '../i18n/tk'
import { analyze } from '../runtime'
import { useAnalyzeStore } from '../store/analyzeStore'
import { taskList, useDownloadStore } from '../store/downloadStore'
import { useEngineStore } from '../store/engineStore'
import { useHistoryStore } from '../store/historyStore'
import { useSettingsStore } from '../store/settingsStore'
import { toast } from '../store/toastStore'
import { useTheme } from '../theme/theme'

const SOURCE_ICONS: Record<SourceId, LucideIcon> = {
  youtube: SquarePlay,
  instagram: Camera,
  tiktok: Music2,
  direct: Link2,
  generic: Globe,
}

function greeting(): string {
  const h = new Date().getHours()
  return h < 12 ? tk.greeting.morning : h < 18 ? tk.greeting.day : tk.greeting.evening
}

export function HomeScreen({ onOpenTab }: { onOpenTab: (t: 'downloads' | 'history') => void }) {
  const { c } = useTheme()
  const { url, status, error, preferredFormat, setUrl, setPreferredFormat } = useAnalyzeStore()
  const runAnalyze = useAnalyzeStore(s => s.analyze)
  const defaultFormat = useSettingsStore(s => s.settings.defaultFormat)
  const engine = useEngineStore()
  const tasks = useDownloadStore(s => s.tasks)
  const history = useHistoryStore(s => s.entries)
  const format = preferredFormat ?? defaultFormat

  const detected = useMemo(() => {
    const v = validateMediaUrl(url)
    return v.ok ? detectSource(v.url) : null
  }, [url])

  const list = useMemo(() => taskList(tasks), [tasks])
  const active = list.filter(t => t.status === 'downloading' || t.status === 'processing' || t.status === 'queued')
  const completed = history.filter(h => h.status === 'completed')
  const saved = completed.reduce((s, h) => s + (h.fileSize ?? 0), 0)

  const onPaste = async () => {
    const text = (await Engine.readClipboard().catch(() => '')).trim()
    if (!text) {
      toast.info(tk.home.clipboardEmpty, tk.home.clipboardEmptyHint)
      return
    }
    setUrl(text)
  }

  const canAnalyze = !!url.trim() && status !== 'analyzing' && engine.status === 'ready'

  return (
    <View style={{ gap: 18 }}>
      <View style={styles.brandRow}>
        <Image source={require('../assets/logo.png')} style={styles.logo} />
        <View style={{ flex: 1 }}>
          <T variant="small" tone="muted">
            {greeting()} 👋
          </T>
          <T style={{ fontSize: 22, fontWeight: '800', letterSpacing: -0.3 }}>{tk.home.welcome}</T>
        </View>
      </View>

      <Card style={{ padding: 16, overflow: 'hidden' }}>
        <View style={[styles.glow, { backgroundColor: c.accent }]} />
        <T variant="small" tone="muted" style={{ marginBottom: 12 }}>
          {tk.home.intro}
        </T>

        <View
          style={[styles.inputRow, { backgroundColor: c.surface2, borderColor: error ? c.danger : c.borderStrong }]}>
          <Link2 size={18} color={c.info} />
          <TextInput
            value={url}
            onChangeText={setUrl}
            placeholder={tk.home.placeholder}
            placeholderTextColor={c.subtle}
            style={[styles.input, { color: c.text }]}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            returnKeyType="go"
            onSubmitEditing={() => canAnalyze && void runAnalyze(analyze)}
            maxLength={4096}
            accessibilityLabel={tk.home.placeholder}
          />
          {url ? (
            <Pressable onPress={() => setUrl('')} hitSlop={10} accessibilityLabel={tk.actions.close}>
              <X size={18} color={c.subtle} />
            </Pressable>
          ) : null}
        </View>
        {detected ? (
          <T variant="small" tone="subtle" style={{ marginTop: 6 }}>
            {detected.name}
          </T>
        ) : null}

        <View style={styles.buttons}>
          <Button title={tk.home.paste} variant="secondary" icon={ClipboardPaste} onPress={() => void onPaste()} />
          <Button
            title={status === 'analyzing' ? tk.home.analyzing : tk.home.analyze}
            icon={Sparkles}
            size="lg"
            loading={status === 'analyzing'}
            disabled={!canAnalyze}
            onPress={() => void runAnalyze(analyze)}
            style={{ flex: 1 }}
          />
        </View>

        <View style={styles.formatRow}>
          <T variant="small" tone="subtle">
            {tk.home.output}
          </T>
          <Segmented
            value={format}
            onChange={setPreferredFormat}
            options={[
              { value: 'mp4', label: tk.home.mp4, icon: Film },
              { value: 'mp3', label: tk.home.mp3, icon: Music2 },
            ]}
          />
        </View>

        {error ? (
          <View style={[styles.errorBox, { backgroundColor: c.dangerBg }]} accessibilityRole="alert">
            <AlertCircle size={16} color={c.danger} />
            <T variant="small" tone="danger" style={{ flex: 1 }}>
              {error}
            </T>
          </View>
        ) : null}

        {engine.status !== 'ready' ? (
          <View style={[styles.errorBox, { backgroundColor: engine.status === 'error' ? c.dangerBg : c.infoBg }]}>
            {engine.status === 'starting' ? (
              <ActivityIndicator size="small" color={c.info} />
            ) : (
              <AlertCircle size={16} color={c.danger} />
            )}
            <T variant="small" tone={engine.status === 'error' ? 'danger' : 'info'} style={{ flex: 1 }}>
              {engine.status === 'starting' ? tk.home.engineStarting : `${tk.home.engineFailed}: ${engine.error ?? ''}`}
            </T>
          </View>
        ) : null}
      </Card>

      <View style={styles.stats}>
        {[
          { label: tk.home.statsCompleted, value: String(completed.length) },
          { label: tk.home.statsActive, value: String(active.length) },
          { label: tk.home.statsSaved, value: formatBytes(saved) },
        ].map(s => (
          <Card key={s.label} style={styles.stat}>
            <T variant="small" tone="muted">
              {s.label}
            </T>
            <T style={{ fontSize: 20, fontWeight: '800', marginTop: 4 }} numberOfLines={1} adjustsFontSizeToFit>
              {s.value}
            </T>
          </Card>
        ))}
      </View>

      <View>
        <SectionTitle title={tk.home.active} action={tk.home.seeAll} onAction={() => onOpenTab('downloads')} />
        {active.length ? (
          <View style={{ gap: 10 }}>
            {active.slice(0, 3).map(t => (
              <DownloadCard key={t.id} task={t} compact />
            ))}
          </View>
        ) : (
          <Card>
            <EmptyState icon={Download} title={tk.home.nothingActive} hint={tk.home.nothingActiveHint} />
          </Card>
        )}
      </View>

      <View>
        <SectionTitle title={tk.home.recent} action={tk.home.seeAll} onAction={() => onOpenTab('history')} />
        <Card>
          {history.length === 0 ? <EmptyState icon={Film} title={tk.home.noRecent} /> : null}
          {history.slice(0, 5).map((h, i) => (
            <View
              key={h.id}
              style={[styles.recent, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }]}>
              <Thumbnail uri={h.thumbnail} type={h.format} style={styles.recentThumb} />
              <View style={{ flex: 1 }}>
                <T variant="label" numberOfLines={1} style={{ fontSize: 13.5 }}>
                  {h.title}
                </T>
                <T variant="small" tone="subtle">
                  {h.qualityLabel} · {formatDate(h.date)}
                </T>
              </View>
              <StatusBadge status={h.status} />
            </View>
          ))}
        </Card>
      </View>

      <View>
        <SectionTitle title={tk.sources.title} />
        <View style={{ gap: 8 }}>
          {SOURCES.map(s => {
            const Icon = SOURCE_ICONS[s.id]
            return (
              <Card key={s.id} style={styles.source}>
                <BrandGradient style={styles.sourceIcon}>
                  <Icon size={16} color="#fff" />
                </BrandGradient>
                <View style={{ flex: 1 }}>
                  <T variant="label">{s.name}</T>
                  <T variant="small" tone="muted">
                    {s.description}
                  </T>
                </View>
              </Card>
            )
          })}
        </View>
        <T variant="small" tone="subtle" style={{ marginTop: 12 }}>
          {tk.home.shareHint}
        </T>
      </View>
    </View>
  )
}

function SectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.section}>
      <T variant="h2">{title}</T>
      {action && onAction ? (
        <Pressable onPress={onAction} hitSlop={8}>
          <T variant="small" tone="primary" style={{ fontWeight: '700' }}>
            {action} →
          </T>
        </Pressable>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  logo: { width: 48, height: 48, borderRadius: 13 },
  glow: { position: 'absolute', top: -90, right: -70, width: 180, height: 180, borderRadius: 90, opacity: 0.07 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 52,
  },
  input: { flex: 1, fontSize: 15, paddingVertical: 0 },
  buttons: { flexDirection: 'row', gap: 8, marginTop: 12, alignItems: 'center' },
  formatRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, gap: 8 },
  errorBox: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', padding: 12, borderRadius: 12, marginTop: 12 },
  stats: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, padding: 13 },
  section: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  recent: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 },
  recentThumb: { width: 60, height: 38, borderRadius: 9 },
  source: { flexDirection: 'row', gap: 12, padding: 13, alignItems: 'flex-start' },
  sourceIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
})
