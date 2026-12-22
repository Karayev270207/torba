import { useState } from 'react'
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { Film, Music2 } from 'lucide-react-native'
import { BrandGradient } from './ui'

/** Remote https thumbnail with a branded fallback. */
export function Thumbnail({
  uri,
  type,
  style,
}: {
  uri: string | null | undefined
  type: 'mp3' | 'mp4'
  style?: StyleProp<ViewStyle>
}) {
  const [failed, setFailed] = useState(false)
  const safe = uri && /^https:\/\//i.test(uri) && !failed ? uri : null
  const Icon = type === 'mp3' ? Music2 : Film
  return (
    <View style={[styles.box, style]}>
      {safe ? (
        <Image
          source={{ uri: safe }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <BrandGradient style={[StyleSheet.absoluteFill, styles.center]}>
          <Icon size={22} color="rgba(255,255,255,0.92)" />
        </BrandGradient>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  box: { overflow: 'hidden', borderRadius: 12, backgroundColor: '#2A1F4D' },
  center: { alignItems: 'center', justifyContent: 'center' },
})
