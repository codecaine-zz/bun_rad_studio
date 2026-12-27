// Shared JSDoc typedefs for the File Manager UI.
// Pure type declarations with zero runtime imports or side effects.

/**
 * @typedef {{
 *   name: string,
 *   path: string,
 *   isDir?: boolean,
 *   isSymlink?: boolean,
 *   broken?: boolean,
 *   size?: number,
 *   mtime?: number | string,
 *   ext?: string,
 *   kind?: string,
 *   icon?: string,
 *   mode?: number | string | null,
 *   hidden?: boolean,
 *   badge?: string,
 *   tags?: string[],
 *   match?: boolean,
 * }} FmEntry
 */

/**
 * @typedef {{
 *   id: string,
 *   path: string,
 *   entries: FmEntry[],
 *   selected?: Set<string>,
 *   focused?: string | null,
 *   sort?: string,
 *   dir?: "asc" | "desc",
 *   filter?: string,
 *   loading?: boolean,
 *   error?: string | null,
 *   history?: string[],
 *   historyIndex?: number,
 * }} FmPane
 */

/**
 * @typedef {{
 *   key?: string,
 *   name?: string,
 *   label?: string,
 *   palette?: string,
 *   mode?: string,
 *   dark?: boolean,
 *   accent?: string,
 *   bg?: string,
 *   surface?: string,
 *   text?: string,
 *   muted?: string,
 *   border?: string,
 *   uiFx?: string,
 *   fx?: string,
 *   iconPack?: string,
 *   folderFxOnly?: boolean,
 *   wallpaper?: string,
 *   tokens?: Record<string, string>,
 *   vars?: Record<string, string>,
 *   colors?: Record<string, string>,
 * }} FmThemePayload
 */

/**
 * @typedef {{
 *   path: string,
 *   name: string,
 *   title?: string,
 *   artist?: string,
 *   album?: string,
 *   duration?: number,
 *   kind?: "audio" | "video" | "image" | "gif" | "other",
 *   mime?: string,
 *   url?: string,
 *   artwork?: string,
 *   size?: number,
 * }} FmMediaTrack
 */

/**
 * @typedef {{
 *   tracks: FmMediaTrack[],
 *   index: number,
 *   playing: boolean,
 *   paused: boolean,
 *   muted: boolean,
 *   volume: number,
 *   currentTime: number,
 *   duration: number,
 *   playbackRate: number,
 *   shuffle?: boolean,
 *   repeat?: "off" | "one" | "all",
 *   eqOn?: boolean,
 *   preamp?: number,
 *   bands?: number[],
 *   vizMode?: string,
 * }} FmPlayerDeckState
 */

/**
 * @typedef {HTMLVideoElement & {
 *   webkitSupportsPresentationMode?: (mode: string) => boolean,
 *   webkitSetPresentationMode?: (mode: string) => void,
 *   webkitPresentationMode?: string,
 *   webkitRequestFullscreen?: () => Promise<void> | void,
 *   preservesPitch?: boolean,
 *   webkitPreservesPitch?: boolean,
 *   mozPreservesPitch?: boolean,
 * }} FmVideoElement
 */

/**
 * @typedef {HTMLAudioElement & {
 *   preservesPitch?: boolean,
 *   webkitPreservesPitch?: boolean,
 *   mozPreservesPitch?: boolean,
 * }} FmAudioElement
 */

/**
 * @typedef {Document & {
 *   webkitExitFullscreen?: () => Promise<void> | void,
 *   webkitFullscreenElement?: Element | null,
 *   webkitFullscreenEnabled?: boolean,
 * }} FmDocument
 */

/**
 * @typedef {HTMLElement & {
 *   webkitRequestFullscreen?: () => Promise<void> | void,
 * }} FmFullscreenElement
 */

/**
 * @typedef {Window & typeof globalThis & {
 *   webkitAudioContext?: typeof AudioContext,
 *   cycleAppTheme?: (...args: any[]) => any,
 *   randomAppTheme?: (...args: any[]) => any,
 *   randomAppColorsKeepFx?: (...args: any[]) => any,
 *   applyAppColorsKeepFx?: (...args: any[]) => any,
 *   toggleAppKeepFxLock?: (...args: any[]) => any,
 *   shuffleAppSystemIcons?: (...args: any[]) => any,
 *   toggleAppKeepIconsLock?: (...args: any[]) => any,
 *   cycleApp3dFolderAnimation?: (...args: any[]) => any,
 *   applyAppScreenFilter?: (...args: any[]) => any,
 *   cycleAppScreenFilter?: (...args: any[]) => any,
 *   randomAppScreenFilter?: (...args: any[]) => any,
 *   toggleAppThemeFx?: (...args: any[]) => any,
 *   removeAppThemeFx?: (...args: any[]) => any,
 *   openAppThemes?: (...args: any[]) => any,
 * }} FmWindow
 */

/**
 * @typedef {Record<string, any> & {
 *   palette?: string,
 *   themeFxOff?: boolean,
 *   uiElementFx?: string,
 *   iconPackStyle?: string,
 *   iconFinishMode?: string,
 *   themeFontProfile?: string,
 *   themeCornerProfile?: string,
 *   themeIconGlow?: string,
 *   themeIconAnimation?: string,
 *   screenFilter?: string,
 *   workspaceStageMode?: string,
 *   cursorTrailMode?: string,
 *   folderSpringMode?: string,
 *   desktopWallpaperScene?: string,
 *   uiSoundProfile?: string,
 *   dualPaneFocusMode?: string,
 *   chameleonFolderMode?: string,
 *   zeroWattGovernorMode?: string,
 *   colorTempMode?: string,
 *   colorVisionMode?: string,
 *   folderFxOnly?: boolean,
 *   atmosphere?: string,
 *   atmosphereIntensity?: number,
 *   atmosphereTier?: string,
 *   atmosphereReactive?: string,
 *   atmosphereLayerMods?: Record<string, any>,
 *   ambientPlaylistTarget?: string,
 *   ambientPlaylistPool?: string,
 *   themeShowMode?: string,
 *   themeShowChannel?: string,
 *   themeShowIntervalSec?: number,
 *   themeShowTransition?: string,
 *   themeShowExitOnMove?: boolean,
 *   themeShowClock?: boolean,
 *   themeShowBoostTier?: string,
 *   themeShowIdleMinutes?: number,
 * }} FmSettings
 */

/**
 * @typedef {HTMLElement & {
 *   inspectTheme?: (newKey?: string, force?: boolean) => void,
 *   stepSample?: () => void,
 * }} FmTelemetryDeckElement
 */

/**
 * Element tag map used by `h()` for tags whose callers routinely access
 * tag-specific properties (`value`, `checked`, `disabled`, `paused`, `open`, etc.).
 * Structural tags like `div`/`span`/`p` remain `HTMLElement` so heterogeneous
 * `const body = [h("p", ...)]` arrays continue to type-check without widening noise.
 * @typedef {{
 *   a: HTMLAnchorElement,
 *   audio: HTMLAudioElement,
 *   button: HTMLButtonElement,
 *   canvas: HTMLCanvasElement,
 *   details: HTMLDetailsElement,
 *   dialog: HTMLDialogElement,
 *   fieldset: HTMLFieldSetElement,
 *   form: HTMLFormElement,
 *   iframe: HTMLIFrameElement,
 *   img: HTMLImageElement,
 *   input: HTMLInputElement,
 *   label: HTMLLabelElement,
 *   meter: HTMLMeterElement,
 *   optgroup: HTMLOptGroupElement,
 *   option: HTMLOptionElement,
 *   output: HTMLOutputElement,
 *   progress: HTMLProgressElement,
 *   select: HTMLSelectElement,
 *   source: HTMLSourceElement,
 *   textarea: HTMLTextAreaElement,
 *   track: HTMLTrackElement,
 *   video: HTMLVideoElement,
 * }} FmTypedTagMap
 */

export {};
