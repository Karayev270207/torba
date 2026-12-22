/**
 * TurboModule spec for MediaFlow's Android download engine (yt-dlp + FFmpeg via youtubedl-android).
 * Codegen generates the Kotlin/Java base class `NativeMediaFlowEngineSpec` from this file.
 */
import type { TurboModule } from 'react-native'
import { TurboModuleRegistry } from 'react-native'

export interface Spec extends TurboModule {
  /** Unpacks Python/yt-dlp/FFmpeg on first run. Resolves with the yt-dlp version. */
  initEngine(): Promise<string>
  /** Updates yt-dlp from GitHub releases. Resolves 'DONE' or 'ALREADY_UP_TO_DATE'. */
  updateYtDlp(): Promise<string>
  ytDlpVersion(): Promise<string>
  /** Runs yt-dlp with the given arguments (URL last) and resolves with stdout. */
  runInfo(args: Array<string>): Promise<string>
  /** Starts a download; emits "MediaFlowLine" events {taskId, line}. Resolves with stdout. */
  runDownload(taskId: string, url: string, args: Array<string>): Promise<string>
  /** Kills the yt-dlp process of a task. */
  cancel(taskId: string): Promise<boolean>

  /** Temp folder for a task (inside the app cache). */
  taskTempDir(taskId: string): Promise<string>
  removeTaskTemp(taskId: string): Promise<boolean>
  /** Deletes temp folders except the given task ids; resolves with remaining bytes. */
  clearTemp(keepTaskIds: Array<string>): Promise<number>
  tempUsage(): Promise<number>

  /** Copies a finished file into shared storage via MediaStore. Resolves JSON {uri,name,size,folder}. */
  saveToSharedStorage(tempPath: string, displayName: string, mimeType: string, location: string): Promise<string>
  /** Lists MediaFlow files in shared storage. Resolves a JSON array. */
  listLibrary(): Promise<string>
  openFile(uri: string, mimeType: string): Promise<boolean>
  shareFile(uri: string, mimeType: string): Promise<boolean>
  deleteFile(uri: string): Promise<boolean>

  /** Small JSON key/value persistence in app-private storage. */
  readStore(key: string): Promise<string | null>
  writeStore(key: string, value: string): Promise<boolean>

  readClipboard(): Promise<string>
  /** Text shared to the app (e.g. "Share → MediaFlow" from YouTube), consumed once. */
  consumeSharedText(): Promise<string | null>
  openUrl(url: string): Promise<boolean>

  /** Keeps downloads alive in the background with a progress notification. progress < 0 = indeterminate. */
  setForegroundStatus(active: boolean, title: string, text: string, progress: number): Promise<boolean>

  appVersion(): Promise<string>
}

// `get` (not `getEnforcing`): returns null instead of throwing at import time when the module
// isn't compiled in (e.g. Expo Go), so the app can show a helpful message instead of crashing.
export default TurboModuleRegistry.get<Spec>('MediaFlowEngine')
