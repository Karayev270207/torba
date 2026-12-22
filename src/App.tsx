import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react'
import { StatusBar } from 'expo-status-bar'
import { Appearance, AppState, BackHandler, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context'
import { QualitySheet } from './components/QualitySheet'
import { TabBar, type TabKey } from './components/TabBar'
import { Toaster } from './components/Toaster'
import { extractUrl } from './core/url'
import { Engine, engineAvailable } from './engine/native'
import { tk } from './i18n/tk'
import { analyze, bootstrap } from './runtime'
import { AboutScreen } from './screens/AboutScreen'
import { DownloadsScreen } from './screens/DownloadsScreen'
import { HistoryScreen } from './screens/HistoryScreen'
import { HomeScreen } from './screens/HomeScreen'
import { LibraryScreen, useLibraryRefresh } from './screens/LibraryScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { useAnalyzeStore } from './store/analyzeStore'
import { useEngineStore } from './store/engineStore'
import { useSettingsStore } from './store/settingsStore'
import { toast } from './store/toastStore'
import { useTheme } from './theme/theme'

function Shell() {
  const { c, dark } = useTheme()
  const insets = useSafeAreaInsets()
  const [tab, setTab] = useState<TabKey>('home')
  const [about, setAbout] = useState(false)
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null)
  const appearance = useSettingsStore(s => s.settings.appearance)
  const engineReady = useEngineStore(s => s.status === 'ready')
  const library = useLibraryRefresh()

  // Native dialogs (Alert, pickers) follow the chosen theme.
  useEffect(() => {
    Appearance.setColorScheme(appearance === 'system' ? 'unspecified' : appearance)
  }, [appearance])

  useEffect(() => {
    void bootstrap()
  }, [])

  const go = useCallback((t: TabKey) => {
    setTab(t)
    setAbout(false)
    scrollRef.current?.scrollTo({ y: 0, animated: false })
  }, [])

  // Links shared from other apps ("Share → MediaFlow"): open Home and analyse automatically.
  const pendingShared = useRef<string | null>(null)
  const takeShared = useCallback(async () => {
    const text = await Engine.consumeSharedText().catch(() => null)
    const link = text ? extractUrl(text) ?? text : null
    if (!link) return
    pendingShared.current = link
    go('home')
    useAnalyzeStore.getState().setUrl(link)
    toast.info(tk.home.sharedReceived, link)
  }, [go])

  useEffect(() => {
    void takeShared()
    const sub = Engine.onShare(() => void takeShared())
    const appSub = AppState.addEventListener('change', s => s === 'active' && void takeShared())
    return () => {
      sub.remove()
      appSub.remove()
    }
  }, [takeShared])

  useEffect(() => {
    if (engineReady && pendingShared.current) {
      pendingShared.current = null
      void useAnalyzeStore.getState().analyze(analyze)
    }
  })

  // Android back button: close sheet → leave About → go Home → exit.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (useAnalyzeStore.getState().sheetOpen) {
        useAnalyzeStore.getState().closeSheet()
        return true
      }
      if (about) {
        setAbout(false)
        return true
      }
      if (tab !== 'home') {
        go('home')
        return true
      }
      return false
    })
    return () => sub.remove()
  }, [about, tab, go])

  return (
    <View style={[styles.root, { backgroundColor: c.bg }]}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 16, paddingBottom: 110 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={tab === 'library' ? library.control : undefined}>
        {tab === 'home' ? <HomeScreen onOpenTab={go} /> : null}
        {tab === 'downloads' ? <DownloadsScreen /> : null}
        {tab === 'history' ? <HistoryScreen /> : null}
        {tab === 'library' ? <LibraryScreen reloadKey={library.reloadKey} /> : null}
        {tab === 'settings' && !about ? <SettingsScreen onOpenAbout={() => setAbout(true)} /> : null}
        {tab === 'settings' && about ? <AboutScreen onBack={() => setAbout(false)} /> : null}
      </ScrollView>
      <TabBar tab={tab} onChange={go} />
      <Toaster />
      <QualitySheet />
    </View>
  )
}

/** Shown instead of crashing when the native engine is missing (e.g. opened in Expo Go). */
function NoEngine() {
  const { c, dark } = useTheme()
  return (
    <View style={[styles.root, styles.center, { backgroundColor: c.bg }]}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Text style={[styles.title, { color: c.text }]}>{tk.noEngine.title}</Text>
      <Text style={[styles.body, { color: c.text }]}>{tk.noEngine.text}</Text>
      <Text style={[styles.body, { color: c.muted }]}>{tk.noEngine.hint}</Text>
    </View>
  )
}

export default function App() {
  return <SafeAreaProvider>{engineAvailable ? <Shell /> : <NoEngine />}</SafeAreaProvider>
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { justifyContent: 'center', padding: 24, gap: 12 },
  title: { fontSize: 20, fontWeight: '700', textAlign: 'center' },
  body: { fontSize: 15, lineHeight: 22, textAlign: 'center' },
})
