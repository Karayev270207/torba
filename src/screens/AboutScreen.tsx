import { useEffect, useState } from 'react'
import { Image, Pressable, StyleSheet, View } from 'react-native'
import { ChevronLeft, Cpu, Scale, ShieldCheck } from 'lucide-react-native'
import { Badge, Card, T } from '../components/ui'
import { Engine } from '../engine/native'
import { tk } from '../i18n/tk'
import { useEngineStore } from '../store/engineStore'
import { useTheme } from '../theme/theme'

const LICENSES = [
  { name: 'yt-dlp', license: 'Unlicense', url: 'https://github.com/yt-dlp/yt-dlp' },
  { name: 'youtubedl-android', license: 'GPL-3.0', url: 'https://github.com/JunkFood02/youtubedl-android' },
  { name: 'FFmpeg', license: 'LGPL / GPL', url: 'https://ffmpeg.org/legal.html' },
  { name: 'Python', license: 'PSF', url: 'https://www.python.org/psf/license/' },
  { name: 'React Native', license: 'MIT', url: 'https://reactnative.dev' },
  { name: 'Lucide icons', license: 'ISC', url: 'https://lucide.dev' },
]

export function AboutScreen({ onBack }: { onBack: () => void }) {
  const { c } = useTheme()
  const ytdlp = useEngineStore(s => s.ytdlpVersion)
  const [version, setVersion] = useState('')
  useEffect(() => {
    void Engine.appVersion().then(setVersion, () => undefined)
  }, [])

  return (
    <View style={{ gap: 14 }}>
      <Pressable onPress={onBack} style={styles.back} accessibilityRole="button" hitSlop={8}>
        <ChevronLeft size={20} color={c.primary} />
        <T variant="label" tone="primary">
          {tk.tabs.settings}
        </T>
      </Pressable>

      <Card style={{ padding: 24, alignItems: 'center', overflow: 'hidden' }}>
        <View style={[styles.glow, { backgroundColor: c.accent }]} />
        <Image source={require('../assets/logo.png')} style={styles.logo} />
        <T style={{ fontSize: 26, fontWeight: '800', marginTop: 14 }}>MediaFlow</T>
        <T variant="small" tone="muted">
          {tk.about.subtitle}
        </T>
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 10 }}>
          <Badge tone="primary">
            {tk.settings.version} {version || '—'}
          </Badge>
          <Badge>Android</Badge>
        </View>
      </Card>

      <Card style={{ padding: 16 }}>
        <View style={styles.head}>
          <Cpu size={16} color={c.info} />
          <T variant="h2">{tk.about.components}</T>
        </View>
        <View style={styles.kv}>
          <T tone="muted">yt-dlp</T>
          <T>{ytdlp || '—'}</T>
        </View>
        <View style={styles.kv}>
          <T tone="muted">Python</T>
          <T>3.11</T>
        </View>
        <View style={styles.kv}>
          <T tone="muted">FFmpeg</T>
          <T>youtubedl-android 0.17.3</T>
        </View>
      </Card>

      <Card style={{ padding: 16 }}>
        <View style={styles.head}>
          <ShieldCheck size={16} color={c.info} />
          <T variant="h2">{tk.about.responsible}</T>
        </View>
        <T variant="small" tone="muted" style={{ lineHeight: 19 }}>
          {tk.about.responsibleText}
        </T>
      </Card>

      <Card style={{ padding: 16 }}>
        <View style={styles.head}>
          <Scale size={16} color={c.info} />
          <T variant="h2">{tk.about.licenses}</T>
        </View>
        {LICENSES.map(l => (
          <Pressable key={l.name} onPress={() => void Engine.openUrl(l.url).catch(() => undefined)} style={styles.kv}>
            <T variant="label" tone="primary">
              {l.name}
            </T>
            <T tone="muted">{l.license}</T>
          </Pressable>
        ))}
        <T variant="small" tone="subtle" style={{ marginTop: 10 }}>
          {tk.about.copyright(new Date().getFullYear())}
        </T>
      </Card>
    </View>
  )
}

const styles = StyleSheet.create({
  back: { flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start' },
  glow: { position: 'absolute', top: -90, width: 220, height: 220, borderRadius: 110, opacity: 0.18 },
  logo: { width: 96, height: 96, borderRadius: 26 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  kv: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 7 },
})
