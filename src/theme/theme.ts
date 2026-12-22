import { useColorScheme } from 'react-native'
import { resolveTheme } from '../core/format'
import { useSettingsStore } from '../store/settingsStore'

/** MediaFlow brand palette (same values as the desktop app). */
export const brand = {
  deep: '#4B2E83',
  royal: '#6C44D9',
  lavender: '#9671F6',
  lavenderLight: '#BCA6FF',
  lavenderSoft: '#DDD0FF',
  milk: '#F5F2FF',
}

export interface Colors {
  bg: string
  surface: string
  surface2: string
  surface3: string
  border: string
  borderStrong: string
  text: string
  muted: string
  subtle: string
  primary: string
  primaryFg: string
  accent: string
  success: string
  successBg: string
  danger: string
  dangerBg: string
  warning: string
  warningBg: string
  info: string
  infoBg: string
  overlay: string
}

export const light: Colors = {
  bg: '#F5F2FF',
  surface: '#FFFFFF',
  surface2: '#FAF8FF',
  surface3: '#EFE9FF',
  border: '#E6DCFF',
  borderStrong: '#DDD0FF',
  text: '#24163F',
  muted: '#6B5C8F',
  subtle: '#9487B3',
  primary: '#6C44D9',
  primaryFg: '#FFFFFF',
  accent: '#9671F6',
  success: '#0F9D6B',
  successBg: '#E3F7EF',
  danger: '#D23F5B',
  dangerBg: '#FDE8EC',
  warning: '#B7791F',
  warningBg: '#FDF3E1',
  info: '#6C44D9',
  infoBg: '#EFE9FF',
  overlay: 'rgba(11,6,24,0.55)',
}

export const dark: Colors = {
  bg: '#0F0A1F',
  surface: '#18112E',
  surface2: '#1E163A',
  surface3: '#2A1F4D',
  border: 'rgba(188,166,255,0.12)',
  borderStrong: 'rgba(188,166,255,0.22)',
  text: '#F5F2FF',
  muted: '#BCA6FF',
  subtle: '#8F80B8',
  primary: '#7C56E8',
  primaryFg: '#FFFFFF',
  accent: '#BCA6FF',
  success: '#38D39F',
  successBg: 'rgba(56,211,159,0.12)',
  danger: '#FF6B86',
  dangerBg: 'rgba(255,107,134,0.12)',
  warning: '#F5B453',
  warningBg: 'rgba(245,180,83,0.12)',
  info: '#BCA6FF',
  infoBg: 'rgba(150,113,246,0.16)',
  overlay: 'rgba(0,0,0,0.6)',
}

export const radius = { sm: 8, md: 12, lg: 16, xl: 20, xxl: 26 }
export const space = (n: number): number => n * 4

export function useTheme(): { c: Colors; dark: boolean } {
  const scheme = useColorScheme()
  const appearance = useSettingsStore(s => s.settings.appearance)
  const isDark = resolveTheme(appearance, scheme === 'dark') === 'dark'
  return { c: isDark ? dark : light, dark: isDark }
}
