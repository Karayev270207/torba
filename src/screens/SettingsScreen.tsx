import { useEffect, useState, type ReactNode } from 'react'
import { Alert, Pressable, StyleSheet, View } from 'react-native'
import {
  Bell,
  ChevronRight,
  Cpu,
  Download,
  HardDrive,
  Info,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  Sun,
  type LucideIcon,
} from 'lucide-react-native'
import { formatBytes } from '../core/format'
import { AUDIO_BITRATES, VIDEO_HEIGHTS, type AppSettings } from '../core/types'
import { Button, Card, ScreenHeader, Segmented, Switch, T } from '../components/ui'
import { Engine } from '../engine/native'
import { tk } from '../i18n/tk'
import { queue, updateYtDlp } from '../runtime'
import { useEngineStore } from '../store/engineStore'
import { useHistoryStore } from '../store/historyStore'
import { useSettingsStore } from '../store/settingsStore'
import { toast } from '../store/toastStore'
import { useTheme } from '../theme/theme'

function Section({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  const { c } = useTheme()
  return (
    <Card style={{ padding: 16 }}>
      <View style={styles.sectionHead}>
        <View style={[styles.sectionIcon, { backgroundColor: c.infoBg }]}>
          <Icon size={16} color={c.info} />
        </View>
        <T variant="h2">{title}</T>
      </View>
      <View style={{ gap: 14 }}>{children}</View>
    </Card>
  )
}

function Row({
  label,
  hint,
  children,
  vertical,
}: {
  label: string
  hint?: string
  children: ReactNode
  vertical?: boolean
}) {
  return (
    <View style={vertical ? { gap: 8 } : styles.row}>
      <View style={{ flex: vertical ? undefined : 1 }}>
        <T variant="label">{label}</T>
        {hint ? (
          <T variant="small" tone="muted" style={{ marginTop: 2 }}>
            {hint}
          </T>
        ) : null}
      </View>
      {children}
    </View>
  )
}

/** Horizontal chip picker (works well for 4–6 numeric choices on phones). */
function Chips<V extends number | string>({
  value,
  options,
  onChange,
  format,
}: {
  value: V
  options: readonly V[]
  onChange: (v: V) => void
  format: (v: V) => string
}) {
  const { c } = useTheme()
  return (
    <View style={styles.chips}>
      {options.map(o => {
        const active = o === value
        return (
          <Pressable
            key={String(o)}
            onPress={() => onChange(o)}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            style={[
              styles.chip,
              { backgroundColor: active ? c.primary : c.surface2, borderColor: active ? c.primary : c.border },
            ]}>
            <T variant="small" style={{ color: active ? c.primaryFg : c.text, fontWeight: '600' }}>
              {format(o)}
            </T>
          </Pressable>
        )
      })}
    </View>
  )
}

export function SettingsScreen({ onOpenAbout }: { onOpenAbout: () => void }) {
  const { c } = useTheme()
  const s = useSettingsStore(st => st.settings)
  const update = useSettingsStore(st => st.update)
  const engine = useEngineStore()
  const historyCount = useHistoryStore(st => st.entries.length)
  const [temp, setTemp] = useState<number | null>(null)
  const [version, setVersion] = useState('')

  useEffect(() => {
    void Engine.tempUsage().then(setTemp, () => setTemp(null))
    void Engine.appVersion().then(setVersion, () => undefined)
  }, [])

  const save = (patch: Partial<AppSettings>) => update(patch)

  return (
    <View>
      <ScreenHeader title={tk.settings.title} subtitle={tk.settings.subtitle} />
      <View style={{ gap: 14 }}>
        <Section icon={Palette} title={tk.settings.appearance}>
          <Row label={tk.settings.theme} hint={tk.settings.themeHint} vertical>
            <Segmented
              value={s.appearance}
              onChange={v => save({ appearance: v })}
              options={[
                { value: 'system', label: tk.settings.system, icon: Monitor },
                { value: 'light', label: tk.settings.light, icon: Sun },
                { value: 'dark', label: tk.settings.dark, icon: Moon },
              ]}
            />
          </Row>
        </Section>

        <Section icon={Download} title={tk.settings.downloads}>
          <Row label={tk.settings.saveLocation} hint={tk.settings.saveLocationHint} vertical>
            <Segmented
              value={s.saveLocation}
              onChange={v => save({ saveLocation: v })}
              options={[
                { value: 'media', label: tk.settings.saveLocationMedia },
                { value: 'download', label: tk.settings.saveLocationDownload },
              ]}
            />
          </Row>
          <Row label={tk.settings.defaultFormat} vertical>
            <Segmented
              value={s.defaultFormat}
              onChange={v => save({ defaultFormat: v })}
              options={[
                { value: 'mp4', label: tk.home.mp4 },
                { value: 'mp3', label: tk.home.mp3 },
              ]}
            />
          </Row>
          <Row label={tk.settings.defaultResolution} hint={tk.settings.defaultResolutionHint} vertical>
            <Chips
              value={s.defaultVideoQuality}
              options={VIDEO_HEIGHTS}
              onChange={v => save({ defaultVideoQuality: v })}
              format={v => `${v}p`}
            />
          </Row>
          <Row label={tk.settings.defaultBitrate} vertical>
            <Chips
              value={s.defaultAudioBitrate}
              options={AUDIO_BITRATES}
              onChange={v => save({ defaultAudioBitrate: v })}
              format={v => `${v} kbps`}
            />
          </Row>
          <Row label={tk.settings.maxConcurrent} vertical>
            <Chips
              value={s.maxConcurrent}
              options={[1, 2, 3, 4] as const}
              onChange={v => save({ maxConcurrent: v })}
              format={v => String(v)}
            />
          </Row>
        </Section>

        <Section icon={Bell} title={tk.settings.notifications}>
          <Row label={tk.settings.notifications} hint={tk.settings.notificationsHint}>
            <Switch value={s.notifications} onValueChange={v => save({ notifications: v })} />
          </Row>
        </Section>

        <Section icon={Cpu} title={tk.settings.engine}>
          <Row label={tk.settings.engineVersion} hint={engine.ytdlpVersion || '—'}>
            <Button
              size="sm"
              variant="outline"
              icon={RefreshCw}
              title={tk.settings.updateNow}
              loading={engine.updating}
              disabled={engine.status !== 'ready'}
              onPress={() => void updateYtDlp(true)}
            />
          </Row>
          <Row label={tk.settings.autoUpdate} hint={tk.settings.autoUpdateHint}>
            <Switch value={s.autoUpdateYtDlp} onValueChange={v => save({ autoUpdateYtDlp: v })} />
          </Row>
        </Section>

        <Section icon={HardDrive} title={tk.settings.storage}>
          <Row label={tk.settings.historyRow} hint={tk.settings.historyRowHint(historyCount)}>
            <Button
              size="sm"
              variant="outline"
              title={tk.actions.delete}
              disabled={!historyCount}
              onPress={() =>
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
              }
            />
          </Row>
          <Row label={tk.settings.tempRow} hint={tk.settings.tempRowHint(formatBytes(temp ?? 0))}>
            <Button
              size="sm"
              variant="outline"
              title={tk.settings.clearTemp}
              onPress={() =>
                Alert.alert(tk.settings.tempRow, tk.settings.clearTempConfirm, [
                  { text: tk.actions.cancel, style: 'cancel' },
                  {
                    text: tk.settings.clearTemp,
                    onPress: async () => {
                      const left = await Engine.clearTemp([...queue.activeIds()]).catch(() => null)
                      setTemp(left)
                      toast.success(tk.settings.tempCleared)
                    },
                  },
                ])
              }
            />
          </Row>
        </Section>

        <Pressable onPress={onOpenAbout} accessibilityRole="button">
          <Card style={[styles.aboutRow]}>
            <View style={[styles.sectionIcon, { backgroundColor: c.infoBg }]}>
              <Info size={16} color={c.info} />
            </View>
            <View style={{ flex: 1 }}>
              <T variant="label">{tk.settings.about}</T>
              <T variant="small" tone="muted">
                {tk.settings.version} {version || '—'}
              </T>
            </View>
            <ChevronRight size={18} color={c.subtle} />
          </Card>
        </Pressable>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  sectionIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 10, borderWidth: 1 },
  aboutRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
})
