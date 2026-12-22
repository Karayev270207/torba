import { useEffect, useRef } from 'react'
import { Animated, Pressable, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { CheckCircle2, Info, XCircle } from 'lucide-react-native'
import { useToastStore, type Toast } from '../store/toastStore'
import { useTheme } from '../theme/theme'
import { T } from './ui'

function ToastView({ t }: { t: Toast }) {
  const { c } = useTheme()
  const dismiss = useToastStore(s => s.dismiss)
  const anim = useRef(new Animated.Value(0)).current
  useEffect(() => {
    Animated.spring(anim, { toValue: 1, useNativeDriver: true, friction: 8 }).start()
  }, [anim])
  const Icon = t.kind === 'success' ? CheckCircle2 : t.kind === 'error' ? XCircle : Info
  const color = t.kind === 'success' ? c.success : t.kind === 'error' ? c.danger : c.info
  return (
    <Animated.View
      style={{
        opacity: anim,
        transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }],
      }}>
      <Pressable
        onPress={() => dismiss(t.id)}
        style={[styles.toast, { backgroundColor: c.surface, borderColor: c.border }]}
        accessibilityRole="alert">
        <Icon size={20} color={color} />
        <View style={{ flex: 1 }}>
          <T variant="label">{t.title}</T>
          {t.description ? (
            <T variant="small" tone="muted" numberOfLines={3}>
              {t.description}
            </T>
          ) : null}
        </View>
      </Pressable>
    </Animated.View>
  )
}

export function Toaster() {
  const toasts = useToastStore(s => s.toasts)
  const insets = useSafeAreaInsets()
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: insets.bottom + 78 }]}>
      {toasts.map(t => (
        <ToastView key={t.id} t={t} />
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 14, right: 14, gap: 8 },
  toast: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 6,
  },
})
