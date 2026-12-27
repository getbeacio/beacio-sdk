import React, { useState, useCallback, useEffect, useRef } from 'react';
import type { BeacioDevice } from '@beacio/core';
import { fillSlots, isolateName, scriptLineHeight } from '@beacio/core/detect';
import type { LocaleStrings, ResolveStringsOptions } from '@beacio/core/detect';
import { useScan } from '../hooks/useScan';
import { useDevice } from '../hooks/useDevice';
import { useErrorText, useStrings } from '../hooks/useStrings';
import type { BluetoothLEScanFilter } from '../types';

/** `lang` and `strings` choose the words, as in showInstallBanner of @beacio/core/detect. */
interface DeviceScannerProps extends ResolveStringsOptions {
  onDeviceSelected?: (device: BeacioDevice) => void;
  filters?: Array<BluetoothLEScanFilter>;
  className?: string;
  showRssi?: boolean;
  sortByRssi?: boolean;
  maxDevices?: number;
  scanDuration?: number;
  autoConnect?: boolean;
}

interface DeviceItemProps {
  device: BeacioDevice;
  t: LocaleStrings;
  onSelect: (device: BeacioDevice) => void;
  isConnecting?: boolean;
  isConnected?: boolean;
}

function DeviceItem({ device, t, onSelect, isConnecting, isConnected }: DeviceItemProps) {
  const { scanner, unknownDevice } = t.components;
  const name = device.name && isolateName(device.name, t);
  return (
    <li className="device-item" data-beacio-device="" data-beacio-state={isConnected ? 'connected' : isConnecting ? 'connecting' : 'idle'}>
      <button type="button"
        onClick={() => onSelect(device)}
        disabled={isConnecting}
        className={`device-button ${isConnected ? 'connected' : ''} ${isConnecting ? 'connecting' : ''}`}
        aria-label={name ? fillSlots(scanner.select, { device: name }) : scanner.selectUnknown}
        data-beacio-device-button=""
      >
        <div className="device-info" data-beacio-device-info="">
          <span className="device-name" data-beacio-device-name="">{name || unknownDevice}</span>
          <span className="device-id" data-beacio-device-id="">{isolateName(device.id, t)}</span>
        </div>
        {isConnected && <span className="connection-status" data-beacio-device-status="">{scanner.connected}</span>}
        {isConnecting && <span className="connection-status" data-beacio-device-status="">{scanner.connecting}</span>}
      </button>
    </li>
  );
}

/**
 * DeviceScanner - Full-featured device scanner UI component
 */
export function DeviceScanner(props: DeviceScannerProps) {
  const {
    onDeviceSelected,
    filters,
    className,
    maxDevices = 10,
    scanDuration,
    autoConnect = false,
  } = props;

  const t = useStrings(props);
  const { scanner } = t.components;
  const { scanState, devices, start, stop, error, clear } = useScan();
  const errorText = useErrorText(error, t);
  const [selectedDevice, setSelectedDevice] = useState<BeacioDevice | null>(null);
  const [pendingAutoConnect, setPendingAutoConnect] = useState(false);
  const { connectionState, connect } = useDevice(selectedDevice);

  // AIDEV-NOTE: the scanDuration timer is owned here so that stopping, restarting or
  // unmounting cancels it. Otherwise a stopped scan's timer would stop the next scan
  // early, since useScan.stop() acts on whatever scan is current.
  const scanTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scanGeneration = useRef(0);
  const clearScanTimer = useCallback(() => {
    // Permission may still be pending, before there is a timer to cancel.
    scanGeneration.current += 1;
    if (scanTimerRef.current !== null) {
      clearTimeout(scanTimerRef.current);
      scanTimerRef.current = null;
    }
  }, []);

  const handleStartScan = useCallback(async () => {
    clearScanTimer();
    const generation = scanGeneration.current;
    clear();
    await start(filters === undefined ? undefined : { filters });

    if (scanDuration && generation === scanGeneration.current) {
      scanTimerRef.current = setTimeout(() => {
        scanTimerRef.current = null;
        stop();
      }, scanDuration);
    }
  }, [start, stop, clear, filters, scanDuration, clearScanTimer]);

  const handleStopScan = useCallback(() => {
    clearScanTimer();
    stop();
  }, [clearScanTimer, stop]);

  // Changing the provider core also replaces start and invalidates the timer.
  useEffect(() => clearScanTimer, [clearScanTimer, start]);

  const handleDeviceSelect = useCallback((device: BeacioDevice) => {
    setSelectedDevice(device);
    onDeviceSelected?.(device);
    if (autoConnect) {
      setPendingAutoConnect(true);
    }
  }, [autoConnect, onDeviceSelected]);

  // Deferred auto-connect: waits for useDevice to resolve the new device
  useEffect(() => {
    if (pendingAutoConnect && connectionState === 'disconnected') {
      setPendingAutoConnect(false);
      void connect();
    }
  }, [pendingAutoConnect, connectionState, connect]);

  const visibleDevices = devices.slice(0, maxDevices);
  // AIDEV-NOTE: useScan.stop() leaves scanState 'stopped', not 'idle'. The Start/Stop
  // button is the scanner's one visible scanning signal, so every state that is
  // not 'scanning' must offer Start Scan again or the stopped scanner has no controls.
  const isScanning = scanState === 'scanning';

  return (
    <div className={`device-scanner ${className || ''}`} style={scriptLineHeight(t)} lang={t.lang} dir={t.dir} data-beacio-scanner="" data-beacio-state={scanState}>
      <div className="scanner-header" data-beacio-scanner-header="">
        <h2>{scanner.title}</h2>
      </div>

      <div className="scanner-controls" data-beacio-scanner-controls="">
        {!isScanning && (
          <button type="button" 
            onClick={handleStartScan}
            className="scan-button start"
            aria-label={scanner.startLabel}
          >
            {scanner.start}
          </button>
        )}
        {isScanning && (
          <button type="button" 
            onClick={handleStopScan}
            className="scan-button stop"
            aria-label={scanner.stopLabel}
          >
            {scanner.stop}
          </button>
        )}
        {!isScanning && devices.length > 0 && (
          <button type="button" 
            onClick={clear}
            className="scan-button clear"
            aria-label={scanner.clearLabel}
          >
            {scanner.clear}
          </button>
        )}
      </div>

      {errorText && (
        <div className="scanner-error" role="alert" data-beacio-scanner-error="">
          <span className="error-message">{errorText}</span>
        </div>
      )}

      {visibleDevices.length > 0 && (
        <ul className="device-list" role="list" data-beacio-device-list="">
          {visibleDevices.map(device => (
            <DeviceItem
              key={device.id}
              device={device}
              t={t}
              onSelect={handleDeviceSelect}
              isConnecting={selectedDevice?.id === device.id && connectionState === 'connecting'}
              isConnected={selectedDevice?.id === device.id && connectionState === 'connected'}
            />
          ))}
        </ul>
      )}

      {/* AIDEV-NOTE: the live region is always mounted so assistive tech announces
          `scanner.searching` when it appears; a region inserted together with
          its text is not reliably announced. It is the scanner's only non-visual
          scanning signal (the header status text was removed). */}
      <div role="status">
        {isScanning && devices.length === 0 && (
          <div className="scanner-empty" data-beacio-scanner-empty="">
            <div className="scanning-animation" data-beacio-scanner-animation="" aria-hidden="true">
              <div className="pulse"></div>
              <div className="pulse"></div>
              <div className="pulse"></div>
            </div>
            <p>{scanner.searching}</p>
          </div>
        )}
      </div>
    </div>
  );
}
