import { DeviceEventEmitter, type EmitterSubscription } from 'react-native'
import NativeEngineOrNull, { type Spec } from '../../specs/NativeMediaFlowEngine'

/**
 * False when the app runs without its native engine (Expo Go, or a build that skipped the
 * Android project). The engine wraps yt-dlp/FFmpeg, so it only exists in our own APK.
 */
export const engineAvailable = NativeEngineOrNull != null

const NativeEngine: Spec =
  NativeEngineOrNull ??
  new Proxy({} as Spec, {
    get: () => () => Promise.reject(new Error('MediaFlowEngine native module is not available')),
  })

export const EVENT_LINE = 'MediaFlowLine'
export const EVENT_SHARE = 'MediaFlowShare'

export interface LineEvent {
  taskId: string
  line: string
}

export interface SavedFile {
  uri: string
  name: string
  size: number
  folder: string
}

export interface NativeLibraryItem {
  uri: string
  name: string
  size: number
  modifiedAt: number
  mime: string
  folder: string
}

/** Typed wrapper around the native TurboModule. */
export const Engine = {
  init: () => NativeEngine.initEngine(),
  updateYtDlp: () => NativeEngine.updateYtDlp(),
  ytDlpVersion: () => NativeEngine.ytDlpVersion(),
  runInfo: (args: string[]) => NativeEngine.runInfo(args),
  runDownload: (taskId: string, url: string, args: string[]) => NativeEngine.runDownload(taskId, url, args),
  cancel: (taskId: string) => NativeEngine.cancel(taskId),
  taskTempDir: (taskId: string) => NativeEngine.taskTempDir(taskId),
  removeTaskTemp: (taskId: string) => NativeEngine.removeTaskTemp(taskId),
  clearTemp: (keep: string[]) => NativeEngine.clearTemp(keep),
  tempUsage: () => NativeEngine.tempUsage(),
  async save(tempPath: string, displayName: string, mime: string, location: string): Promise<SavedFile> {
    return JSON.parse(await NativeEngine.saveToSharedStorage(tempPath, displayName, mime, location)) as SavedFile
  },
  async listLibrary(): Promise<NativeLibraryItem[]> {
    return JSON.parse(await NativeEngine.listLibrary()) as NativeLibraryItem[]
  },
  openFile: (uri: string, mime: string) => NativeEngine.openFile(uri, mime),
  shareFile: (uri: string, mime: string) => NativeEngine.shareFile(uri, mime),
  deleteFile: (uri: string) => NativeEngine.deleteFile(uri),
  readStore: (key: string) => NativeEngine.readStore(key),
  writeStore: (key: string, value: string) => NativeEngine.writeStore(key, value),
  readClipboard: () => NativeEngine.readClipboard(),
  consumeSharedText: () => NativeEngine.consumeSharedText(),
  openUrl: (url: string) => NativeEngine.openUrl(url),
  setForegroundStatus: (active: boolean, title: string, text: string, progress: number) =>
    NativeEngine.setForegroundStatus(active, title, text, progress),
  appVersion: () => NativeEngine.appVersion(),

  onLine(fn: (e: LineEvent) => void): EmitterSubscription {
    return DeviceEventEmitter.addListener(EVENT_LINE, fn)
  },
  onShare(fn: () => void): EmitterSubscription {
    return DeviceEventEmitter.addListener(EVENT_SHARE, fn)
  },
}

export type EngineApi = typeof Engine

/** Error code attached by the native module's promise.reject(code, …). */
export function nativeErrorCode(err: unknown): string | undefined {
  return typeof err === 'object' && err && 'code' in err ? String((err as { code: unknown }).code) : undefined
}

export function nativeErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message
  return typeof err === 'string' ? err : ''
}
