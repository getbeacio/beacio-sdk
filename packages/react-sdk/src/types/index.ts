/**
 * Type definitions for @beacio/react SDK
 *
 * Device types use BeacioDevice from @beacio/core.
 * RequestDeviceOptions is re-exported from core (not duplicated here).
 */
import type {
  BackgroundConnectionOptions as CoreBackgroundConnectionOptions,
  BackgroundProgram as CoreBackgroundProgram,
  BackgroundProgramReply as CoreBackgroundProgramReply,
  BackgroundRegistration as CoreBackgroundRegistration,
  BeaconScanningOptions as CoreBeaconScanningOptions,
  CharacteristicNotificationOptions as CoreCharacteristicNotificationOptions,
  NotificationPermissionState as CoreNotificationPermissionState,
  NotificationTemplate as CoreNotificationTemplate,
  RequestDeviceOptions as CoreRequestDeviceOptions,
  Beacio as BeacioCore,
  BeacioBackgroundPrograms,
  BeacioBackgroundSync,
  BeacioDevice,
  BeacioError as BeacioErrorType,
  BeacioPeripheral,
} from '@beacio/core';

// Re-export RequestDeviceOptions from core -- single source of truth
export type { RequestDeviceOptions } from '@beacio/core';
// AIDEV-NOTE: Alias used in interfaces below to avoid shadowing by the global
// RequestDeviceOptions that @types/web-bluetooth declares.
type RequestDeviceOptions = CoreRequestDeviceOptions;

// Configuration types — single source of truth for SDK configuration
export interface BeacioConfig {
  /** Show the iOS Safari install prompt when the extension is missing (default: false) */
  readonly installPrompt?: boolean;
  /** Operator/app name shown in the install prompt (e.g. "FitTracker") */
  readonly operatorName?: string;
  /** Preferred onboarding URL override (defaults to Beacio setup flow) */
  readonly startOnboardingUrl?: string;
  /** App Store URL override (defaults to Beacio listing) */
  readonly appStoreUrl?: string;
}

// Connection types
export type ConnectionState = 'disconnected' | 'connecting' | 'connected' | 'disconnecting';

export interface ConnectionOptions {
  autoReconnect?: boolean;
  reconnectAttempts?: number;
  reconnectDelay?: number;
  reconnectBackoffMultiplier?: number;
  onReconnectAttempt?: (attempt: number, delayMs: number) => void;
  onReconnectSuccess?: (attempt: number) => void;
  onReconnectFailure?: (error: Error, attempt: number, willRetry: boolean) => void;
}

// Scan types
export type ScanState = 'idle' | 'scanning' | 'stopped';

export interface ScanOptions {
  timeout?: number;
  filters?: Array<BluetoothLEScanFilter>;
  keepRepeatedDevices?: boolean;
  acceptAllAdvertisements?: boolean;
}

export type BluetoothLEScanFilter = NonNullable<RequestDeviceOptions['filters']>[number];

// Event types
export type NotificationHandler = (value: DataView) => void;

export interface BluetoothAdvertisingEvent {
  device: BluetoothDevice;
  uuids: Array<string>;
  manufacturerData: Map<number, DataView>;
  serviceData: Map<string, DataView>;
  rssi: number;
  txPower: number;
}

// Hook return types -- all device references use BeacioDevice
export interface UseBluetoothReturn {
  isAvailable: boolean;
  isExtensionInstalled: boolean;
  extensionInstallState: 'not-installed' | 'installed-inactive' | 'active';
  isSupported: boolean;
  ble: BeacioCore;
  backgroundSync: BeacioBackgroundSync & BeacioBackgroundPrograms;
  peripheral: BeacioPeripheral;
  requestDevice: (options?: RequestDeviceOptions) => Promise<BeacioDevice | null>;
  getDevices: () => Promise<Array<BeacioDevice>>;
  error: BeacioErrorType | null;
}

export interface UseDeviceReturn {
  device: BeacioDevice | null;
  connectionState: ConnectionState;
  isConnected: boolean;
  isConnecting: boolean;
  connect: () => Promise<void>;
  disconnect: () => void;
  watchAdvertisements: () => Promise<void>;
  unwatchAdvertisements: () => Promise<void>;
  isWatchingAdvertisements: boolean;
  forget: () => Promise<void>;
  connectionPriority: ConnectionPriority | null;
  setConnectionPriority: (priority: ConnectionPriority) => Promise<void>;
  services: Array<BluetoothRemoteGATTService>;
  error: BeacioErrorType | null;
  autoReconnect: boolean;
  setAutoReconnect: (value: boolean) => void;
  reconnectAttempt: number;
}

export interface UseCharacteristicReturn {
  device: BeacioDevice | null;
  serviceUUID: string | null;
  characteristicUUID: string | null;
  value: DataView | null;
  read: () => Promise<DataView | null>;
  write: (value: BufferSource) => Promise<void>;
  writeWithoutResponse: (value: BufferSource) => Promise<void>;
  subscribe: (handler: NotificationHandler) => Promise<void>;
  unsubscribe: () => Promise<void>;
  isNotifying: boolean;
  error: BeacioErrorType | null;
}

export interface UseNotificationsReturn {
  isSubscribed: boolean;
  value: DataView | null;
  history: Array<NotificationEntry>;
  subscribe: () => Promise<void>;
  unsubscribe: () => Promise<void>;
  clear: () => void;
  error: BeacioErrorType | null;
}

export interface NotificationEntry {
  timestamp: Date;
  value: DataView;
}

export interface UseScanReturn {
  scanState: ScanState;
  devices: Array<BeacioDevice>;
  start: (options?: ScanOptions) => Promise<void>;
  stop: () => void;
  clear: () => void;
  error: BeacioErrorType | null;
}

export interface UseBackgroundSyncOptions {
  /** Read the list on mount (default: false). A failed read leaves it empty and sets no `error`. */
  autoFetch?: boolean;
}

export interface UseBackgroundSyncReturn {
  permissionState: CoreNotificationPermissionState | null;
  /**
   * This hook call's own copy of the list. It is read again when a rule's status changes, and when the page
   * is shown again while the list holds a rule. Changes made by another component, another tab or a handle's
   * own `unregister()` show after the next `list()`.
   * Pass `registrations` to child components, not a `rule`: a rule object changes in place.
   */
  registrations: Array<CoreBackgroundRegistration>;
  isLoading: boolean;
  /** The last failed call. `error.message` holds beacio's reason, `error.suggestion` a general text. */
  error: BeacioErrorType | null;
  /**
   * True in Safari once beacio may run on the page, also before Web Bluetooth is enabled for the site.
   * True on a Mac too, where every background request rejects.
   */
  isSupported: boolean;
  requestPermission: () => Promise<CoreNotificationPermissionState | null>;
  requestBackgroundConnection: (options: CoreBackgroundConnectionOptions) => Promise<CoreBackgroundRegistration | null>;
  /**
   * Timed writes while the page is hidden. The reply is no handle: the program is not in
   * `registrations`, and `unregister()` does not stop it. It ends at its `stop` limits, after at most
   * 5 minutes, on the device's `disconnect()` or when the link is lost.
   */
  declareProgram: (program: CoreBackgroundProgram) => Promise<CoreBackgroundProgramReply | null>;
  registerCharacteristicNotifications: (options: CoreCharacteristicNotificationOptions) => Promise<CoreBackgroundRegistration | null>;
  registerBeaconScanning: (options: CoreBeaconScanningOptions) => Promise<CoreBackgroundRegistration | null>;
  /**
   * Read the list. A failed read returns `[]`, sets `error` and keeps `registrations`. After a restart
   * beacio lists an open question without its `rule`. The result shows that, `registrations` keeps the rule.
   */
  list: () => Promise<Array<CoreBackgroundRegistration>>;
  /**
   * End a registration of any kind and take it out of `registrations`. A rule the person approved
   * runs on: they stop it in beacio.
   */
  unregister: (registrationId: string) => Promise<void>;
  update: (registrationId: string, template: Partial<CoreNotificationTemplate>) => Promise<void>;
  clearError: () => void;
}

export type ConnectionPriority = 'balanced' | 'high' | 'low-power';

// useConnection types
// AIDEV-NOTE: ConnectionStatus is distinct from ConnectionState — it adds 'idle'
// and 'requesting' states that exist only in the useConnection composition layer.
export type ConnectionStatus = 'idle' | 'requesting' | 'connecting' | 'connected' | 'disconnected';

interface AutoReconnectOptions {
  maxAttempts?: number;
  initialDelay?: number;
  backoffMultiplier?: number;
}

export interface UseConnectionOptions {
  filters?: Array<BluetoothLEScanFilter>;
  optionalServices?: Array<string>;
  acceptAllDevices?: boolean;
  autoReconnect?: boolean | AutoReconnectOptions;
  // Opt-in: continuously monitor the connected device's signal strength by
  // watching its advertisements. Off by default — watching keeps the radio active.
  monitorRssi?: boolean;
}

export interface UseConnectionReturn {
  device: BeacioDevice | null;
  status: ConnectionStatus;
  isConnected: boolean;
  connect: () => Promise<void>;
  disconnect: () => void;
  services: Array<BluetoothRemoteGATTService>;
  error: BeacioErrorType | null;
  // Live signal strength (dBm) of the connected device, or null when not monitoring.
  rssi: number | null;
  // Manual control over advertisement-based RSSI monitoring (auto-managed when
  // `monitorRssi` is set, but exposed for on-demand use).
  startRssiMonitoring: () => Promise<void>;
  stopRssiMonitoring: () => void;
}
