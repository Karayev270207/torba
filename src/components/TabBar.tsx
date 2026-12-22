import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Download, History, House, Library, Settings, type LucideIcon } from 'lucide-react-native'
import { tk } from '../i18n/tk'
import { useDownloadStore } from '../store/downloadStore'
import { useTheme } from '../theme/theme'

export type TabKey = 'home' | 'downloads' | 'history' | 'library' | 'settings'

const TABS: { key: TabKey; icon: LucideIcon }[] = [
  { key: 'home', icon: House },
  { key: 'downloads', icon: Download },
  { key: 'history', icon: History },
  { key: 'library', icon: Library },
  { key: 'settings', icon: Settings },
]

export function TabBar({ tab, onChange }: { tab: TabKey; onChange: (t: TabKey) => void }) {
  const { c } = useTheme()
  const insets = useSafeAreaInsets()
  const active = useDownloadStore(
    s =>
      Object.values(s.tasks).filter(
        t => t.status === 'downloading' || t.status === 'processing' || t.status === 'queued',
      ).length,
  )
  return (
    <View
      style={[
        styles.bar,
        { backgroundColor: c.surface, borderTopColor: c.border, paddingBottom: Math.max(insets.bottom, 6) },
      ]}>
      {TABS.map(({ key, icon: Icon }) => {
        const selected = key === tab
        return (
          <Pressable
            key={key}
            onPress={() => onChange(key)}
            style={styles.item}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={tk.tabs[key]}
            android_ripple={{ color: 'rgba(150,113,246,0.15)', borderless: true }}>
            <View style={[styles.pill, selected && { backgroundColor: c.infoBg }]}>
              <Icon size={21} color={selected ? c.primary : c.subtle} />
              {key === 'downloads' && active > 0 ? (
                <View style={[styles.dot, { backgroundColor: c.primary, borderColor: c.surface }]}>
                  <Text style={styles.dotText}>{active}</Text>
                </View>
              ) : null}
            </View>
            <Text
              style={[styles.label, { color: selected ? c.text : c.subtle, fontWeight: selected ? '700' : '500' }]}
              numberOfLines={1}>
              {tk.tabs[key]}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 6 },
  item: { flex: 1, alignItems: 'center', gap: 3 },
  pill: { width: 56, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 10.5 },
  dot: {
    position: 'absolute',
    top: -2,
    right: 8,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  dotText: { color: '#fff', fontSize: 9.5, fontWeight: '800' },
})
