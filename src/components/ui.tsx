import { useEffect, useRef, type ReactNode } from 'react'
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  Switch as RNSwitch,
  StyleSheet,
  Text as RNText,
  TextInput,
  View,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import {
  Ban,
  CheckCircle2,
  Clock,
  Download,
  Loader,
  PauseCircle,
  Search,
  XCircle,
  type LucideIcon,
} from 'lucide-react-native'
import type { TaskStatus } from '../core/types'
import { tk } from '../i18n/tk'
import { radius, useTheme, type Colors } from '../theme/theme'

// ------------------------------------------------------------------------------------------------
// Text

type TextVariant = 'title' | 'h2' | 'body' | 'label' | 'small' | 'tiny'

const textStyles: Record<TextVariant, TextStyle> = {
  title: { fontSize: 26, fontWeight: '700', letterSpacing: -0.4 },
  h2: { fontSize: 16, fontWeight: '700' },
  body: { fontSize: 14.5 },
  label: { fontSize: 14, fontWeight: '600' },
  small: { fontSize: 12.5 },
  tiny: { fontSize: 11, fontWeight: '700', letterSpacing: 0.4 },
}

export function T({
  variant = 'body',
  tone = 'text',
  style,
  ...rest
}: TextProps & { variant?: TextVariant; tone?: keyof Colors }) {
  const { c } = useTheme()
  return <RNText {...rest} style={[textStyles[variant], { color: c[tone] }, style]} />
}

// ------------------------------------------------------------------------------------------------
// Layout

export function Card({ style, children }: { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const { c, dark } = useTheme()
  return (
    <View
      style={[
        {
          backgroundColor: c.surface,
          borderColor: c.border,
          borderWidth: StyleSheet.hairlineWidth * 2,
          borderRadius: radius.xl,
          shadowColor: dark ? '#000' : '#4B2E83',
          shadowOpacity: dark ? 0.4 : 0.08,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 4 },
          elevation: dark ? 0 : 2,
        },
        style,
      ]}>
      {children}
    </View>
  )
}

/** Brand gradient (Royal Purple → Lavender → Light Lavender). */
export function BrandGradient({ style, children }: { style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  return (
    <View style={[{ overflow: 'hidden' }, style]}>
      <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id="mf" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#6C44D9" />
            <Stop offset="0.55" stopColor="#9671F6" />
            <Stop offset="1" stopColor="#BCA6FF" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill="url(#mf)" />
      </Svg>
      {children}
    </View>
  )
}

export function ScreenHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <View style={styles.header}>
      <View style={{ flex: 1 }}>
        <T variant="title">{title}</T>
        {subtitle ? (
          <T variant="small" tone="muted" style={{ marginTop: 2 }} numberOfLines={2}>
            {subtitle}
          </T>
        ) : null}
      </View>
      {right}
    </View>
  )
}

// ------------------------------------------------------------------------------------------------
// Button

type Variant = 'primary' | 'secondary' | 'ghost' | 'outline' | 'danger'
type Size = 'sm' | 'md' | 'lg'

export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  icon: Icon,
  loading,
  disabled,
  style,
  accessibilityLabel,
}: {
  title?: string
  onPress?: () => void
  variant?: Variant
  size?: Size
  icon?: LucideIcon
  loading?: boolean
  disabled?: boolean
  style?: StyleProp<ViewStyle>
  accessibilityLabel?: string
}) {
  const { c } = useTheme()
  const bg: Record<Variant, string> = {
    primary: c.primary,
    secondary: c.surface3,
    ghost: 'transparent',
    outline: 'transparent',
    danger: c.dangerBg,
  }
  const fg: Record<Variant, string> = {
    primary: c.primaryFg,
    secondary: c.text,
    ghost: c.muted,
    outline: c.text,
    danger: c.danger,
  }
  const h = size === 'sm' ? 34 : size === 'lg' ? 50 : 42
  const iconOnly = !title
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      android_ripple={{ color: 'rgba(150,113,246,0.2)', borderless: false }}
      style={({ pressed }) => [
        {
          height: h,
          minWidth: iconOnly ? h : undefined,
          paddingHorizontal: iconOnly ? 0 : size === 'sm' ? 12 : 18,
          borderRadius: size === 'lg' ? 14 : 12,
          backgroundColor: bg[variant],
          borderWidth: variant === 'outline' ? 1 : 0,
          borderColor: c.borderStrong,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 7,
          opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
          overflow: 'hidden',
        },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator size="small" color={fg[variant]} />
      ) : Icon ? (
        <Icon size={size === 'sm' ? 15 : 18} color={fg[variant]} />
      ) : null}
      {title ? (
        <RNText style={{ color: fg[variant], fontSize: size === 'sm' ? 13 : 15, fontWeight: '600' }} numberOfLines={1}>
          {title}
        </RNText>
      ) : null}
    </Pressable>
  )
}

// ------------------------------------------------------------------------------------------------
// Badges

type Tone = 'neutral' | 'primary' | 'success' | 'danger' | 'warning'

export function Badge({
  tone = 'neutral',
  icon: Icon,
  children,
}: {
  tone?: Tone
  icon?: LucideIcon
  children: ReactNode
}) {
  const { c } = useTheme()
  const map: Record<Tone, [string, string]> = {
    neutral: [c.surface3, c.muted],
    primary: [c.infoBg, c.info],
    success: [c.successBg, c.success],
    danger: [c.dangerBg, c.danger],
    warning: [c.warningBg, c.warning],
  }
  const [bg, fg] = map[tone]
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      {Icon ? <Icon size={11} color={fg} /> : null}
      <RNText style={[textStyles.tiny, { color: fg, textTransform: 'uppercase' }]}>{children}</RNText>
    </View>
  )
}

const STATUS: Record<TaskStatus, { tone: Tone; icon: LucideIcon }> = {
  queued: { tone: 'neutral', icon: Clock },
  downloading: { tone: 'primary', icon: Download },
  processing: { tone: 'primary', icon: Loader },
  paused: { tone: 'warning', icon: PauseCircle },
  completed: { tone: 'success', icon: CheckCircle2 },
  failed: { tone: 'danger', icon: XCircle },
  canceled: { tone: 'neutral', icon: Ban },
}

export function StatusBadge({ status }: { status: TaskStatus }) {
  const m = STATUS[status]
  return (
    <Badge tone={m.tone} icon={m.icon}>
      {tk.status[status]}
    </Badge>
  )
}

// ------------------------------------------------------------------------------------------------
// Progress

export function ProgressBar({ value }: { value: number | null }) {
  const { c } = useTheme()
  const width = useRef(new Animated.Value(value ?? 0)).current
  const slide = useRef(new Animated.Value(0)).current

  useEffect(() => {
    if (value == null) {
      const loop = Animated.loop(
        Animated.timing(slide, {
          toValue: 1,
          duration: 1200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: false,
        }),
      )
      slide.setValue(0)
      loop.start()
      return () => loop.stop()
    }
    Animated.timing(width, { toValue: Math.max(0, Math.min(1, value)), duration: 250, useNativeDriver: false }).start()
    return undefined
  }, [value, slide, width])

  return (
    <View style={[styles.track, { backgroundColor: c.surface3 }]}>
      {value == null ? (
        <Animated.View
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            width: '35%',
            left: slide.interpolate({ inputRange: [0, 1], outputRange: ['-35%', '100%'] }),
          }}>
          <BrandGradient style={{ flex: 1, borderRadius: 99 }} />
        </Animated.View>
      ) : (
        <Animated.View
          style={{ height: '100%', width: width.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }}>
          <BrandGradient style={{ flex: 1, borderRadius: 99 }} />
        </Animated.View>
      )}
    </View>
  )
}

// ------------------------------------------------------------------------------------------------
// Segmented control

export function Segmented<V extends string>({
  value,
  onChange,
  options,
  style,
}: {
  value: V
  onChange: (v: V) => void
  options: { value: V; label: string; icon?: LucideIcon; count?: number }[]
  style?: StyleProp<ViewStyle>
}) {
  const { c } = useTheme()
  return (
    <View
      style={[styles.segment, { backgroundColor: c.surface2, borderColor: c.border }, style]}
      accessibilityRole="tablist">
      {options.map(o => {
        const active = o.value === value
        const fg = active ? c.primaryFg : c.muted
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={[styles.segmentItem, active && { backgroundColor: c.primary }]}>
            {o.icon ? <o.icon size={14} color={fg} /> : null}
            <RNText style={{ color: fg, fontSize: 13, fontWeight: '600' }} numberOfLines={1}>
              {o.label}
            </RNText>
            {o.count != null ? (
              <RNText
                style={{
                  color: active ? c.primaryFg : c.subtle,
                  fontSize: 11,
                  fontWeight: '700',
                  backgroundColor: active ? 'rgba(255,255,255,0.22)' : c.surface3,
                  paddingHorizontal: 5,
                  borderRadius: 6,
                  overflow: 'hidden',
                }}>
                {o.count}
              </RNText>
            ) : null}
          </Pressable>
        )
      })}
    </View>
  )
}

// ------------------------------------------------------------------------------------------------
// Misc

export function EmptyState({ icon: Icon, title, hint }: { icon: LucideIcon; title: string; hint?: string }) {
  const { c } = useTheme()
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: c.infoBg }]}>
        <Icon size={24} color={c.info} />
      </View>
      <T variant="label" style={{ textAlign: 'center' }}>
        {title}
      </T>
      {hint ? (
        <T variant="small" tone="muted" style={{ textAlign: 'center', marginTop: 4, maxWidth: 280 }}>
          {hint}
        </T>
      ) : null}
    </View>
  )
}

export function Switch({ value, onValueChange }: { value: boolean; onValueChange: (v: boolean) => void }) {
  const { c } = useTheme()
  return (
    <RNSwitch
      value={value}
      onValueChange={onValueChange}
      trackColor={{ false: c.surface3, true: c.accent }}
      thumbColor={value ? c.primary : '#f4f3f4'}
    />
  )
}

export function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string
  onChange: (v: string) => void
  placeholder: string
}) {
  const { c } = useTheme()
  return (
    <View style={[styles.search, { backgroundColor: c.surface, borderColor: c.borderStrong }]}>
      <Search size={16} color={c.subtle} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={c.subtle}
        style={{ flex: 1, color: c.text, fontSize: 14, paddingVertical: 0 }}
        autoCorrect={false}
        autoCapitalize="none"
      />
    </View>
  )
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, marginBottom: 16 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 7,
    alignSelf: 'flex-start',
  },
  track: { height: 7, borderRadius: 99, overflow: 'hidden', width: '100%' },
  segment: { flexDirection: 'row', borderWidth: 1, borderRadius: 13, padding: 3, alignSelf: 'flex-start' },
  segmentItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  empty: { alignItems: 'center', paddingVertical: 40, paddingHorizontal: 20 },
  emptyIcon: {
    width: 54,
    height: 54,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
})
