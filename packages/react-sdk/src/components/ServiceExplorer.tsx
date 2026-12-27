import React, { useState, useCallback, useEffect } from 'react';
import type { BeacioDevice } from '@beacio/core';
import { fillSlots, isolateName, scriptLineHeight } from '@beacio/core/detect';
import type { LocaleStrings, ResolveStringsOptions } from '@beacio/core/detect';
import { useDevice } from '../hooks/useDevice';
import { useCharacteristic } from '../hooks/useCharacteristic';
import { useErrorText, useStrings } from '../hooks/useStrings';
import { getServiceDisplayName, getCharacteristicDisplayName } from '../utils/bluetooth-utils';

/** `lang` and `strings` choose the words, as in showInstallBanner of @beacio/core/detect. */
interface ServiceExplorerProps extends ResolveStringsOptions {
  device?: BeacioDevice | null;
  className?: string;
  autoConnect?: boolean;
  onCharacteristicSelect?: (characteristicId: string) => void;
  expandedByDefault?: boolean;
}

interface CharacteristicItemProps {
  characteristic: BluetoothRemoteGATTCharacteristic;
  device: BeacioDevice;
  t: LocaleStrings;
  onSelect?: (characteristicId: string) => void;
}

interface ServiceItemProps {
  service: BluetoothRemoteGATTService;
  t: LocaleStrings;
  isExpanded: boolean;
  onToggle: () => void;
  onCharacteristicSelect?: (characteristicId: string) => void;
}

function CharacteristicItem({ characteristic, device, t, onSelect }: CharacteristicItemProps) {
  const { explorer } = t.components;
  const serviceUUID = characteristic.service?.uuid ?? null;
  const { value, read, write, subscribe, unsubscribe, isNotifying, error } = useCharacteristic(
    device,
    serviceUUID,
    characteristic.uuid,
  );
  const errorText = useErrorText(error, t);
  const [inputValue, setInputValue] = useState('');
  const [showValue, setShowValue] = useState(false);

  const handleRead = useCallback(async () => {
    await read();
    setShowValue(true);
  }, [read]);

  const handleWrite = useCallback(async () => {
    if (inputValue) {
      const encoder = new TextEncoder();
      const data = encoder.encode(inputValue);
      await write(data);
      setInputValue('');
    }
  }, [write, inputValue]);

  const handleNotifications = useCallback(async () => {
    if (isNotifying) {
      await unsubscribe();
    } else {
      await subscribe(() => {
        // Notification state is managed by the hook.
      });
    }
  }, [isNotifying, subscribe, unsubscribe]);

  const formatValue = useCallback((value: DataView) => {
    const bytes = Array.from(new Uint8Array(value.buffer));
    const hex = bytes.map(b => b.toString(16).padStart(2, '0')).join(' ');
    const text = new TextDecoder().decode(value);
    
    return {
      hex,
      text: text.replaceAll(/./gs, (ch) => {
        const c = ch.charCodeAt(0);
        return c <= 0x1f || (c >= 0x7f && c <= 0x9f) ? '.' : ch;
      }),
      bytes: bytes.length
    };
  }, []);

  const characteristicName = isolateName(getCharacteristicDisplayName(characteristic.uuid), t);
  const properties = characteristic.properties;

  return (
    <li className="characteristic-item" data-beacio-characteristic="">
      <div className="characteristic-header" data-beacio-characteristic-header="">
        <button type="button"
          className="characteristic-name"
          onClick={() => onSelect?.(characteristic.uuid)}
          aria-label={fillSlots(explorer.select, { characteristic: characteristicName })}
          data-beacio-characteristic-name=""
        >
          {characteristicName}
        </button>
        <div className="characteristic-properties" data-beacio-characteristic-props="">
          {properties?.read && <span className="property read">R</span>}
          {properties?.write && <span className="property write">W</span>}
          {properties?.writeWithoutResponse && <span className="property write-no-response">WNR</span>}
          {properties?.notify && <span className="property notify">N</span>}
          {properties?.indicate && <span className="property indicate">I</span>}
        </div>
      </div>

      <div className="characteristic-controls">
        {properties?.read && (
          <button type="button" onClick={handleRead} className="control-button read">
            {explorer.read}
          </button>
        )}
        
        {properties?.write && (
          <div className="write-control">
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder={explorer.writeHint}
              className="write-input"
            />
            <button type="button" onClick={handleWrite} className="control-button write">
              {explorer.write}
            </button>
          </div>
        )}
        
        {properties?.notify && (
          <button type="button" onClick={handleNotifications} className="control-button notify">
            {isNotifying ? explorer.stopNotify : explorer.startNotify}
          </button>
        )}
      </div>

      {showValue && value && (() => {
        const formatted = formatValue(value);
        return (
          <div className="characteristic-value">
            <div>{fillSlots(explorer.value, { count: String(formatted.bytes) })}</div>
            <div className="value-hex">{fillSlots(explorer.hex, { value: isolateName(formatted.hex, t) })}</div>
            <div className="value-text">{fillSlots(explorer.text, { value: isolateName(formatted.text, t) })}</div>
          </div>
        );
      })()}

      {errorText && (
        <div className="characteristic-error" role="alert">
          {fillSlots(explorer.error, { message: errorText })}
        </div>
      )}
    </li>
  );
}

function ServiceItem({ service, t, isExpanded, onToggle, onCharacteristicSelect }: ServiceItemProps) {
  const { explorer } = t.components;
  const serviceName = isolateName(getServiceDisplayName(service.uuid), t);
  const [characteristics, setCharacteristics] = useState<Array<BluetoothRemoteGATTCharacteristic>>([]);
  const [loadingChars, setLoadingChars] = useState(false);
  
  useEffect(() => {
    if (isExpanded && characteristics.length === 0 && !loadingChars) {
      setLoadingChars(true);
      service.getCharacteristics()
        .then(chars => {
          setCharacteristics(chars);
          setLoadingChars(false);
        })
.catch(() => {
              setLoadingChars(false);
            });
    }
  }, [isExpanded, service, characteristics.length, loadingChars]);
  
  return (
    <li className="service-item" data-beacio-service="" data-beacio-state={isExpanded ? 'expanded' : 'collapsed'}>
      <button type="button"
        className="service-header"
        onClick={onToggle}
        aria-expanded={isExpanded}
        aria-label={fillSlots(isExpanded ? explorer.collapse : explorer.expand, { service: serviceName })}
        data-beacio-service-header=""
      >
        <span className="expand-icon" aria-hidden="true" style={{ display: 'inline-flex', alignItems: 'center' }}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" style={{ display: 'block' }}>
            <path d={isExpanded ? 'M5 8h14l-7 11z' : t.dir === 'rtl' ? 'M16 5v14L5 12z' : 'M8 5v14l11-7z'} />
          </svg>
        </span>
        <span className="service-name" data-beacio-service-name="">{serviceName}</span>
        <span className="service-type" data-beacio-service-type="">{service.isPrimary ? explorer.primary : explorer.secondary}</span>
      </button>
      
      {isExpanded && loadingChars && (
        <div className="loading-chars">{explorer.loading}</div>
      )}
      
      {isExpanded && !loadingChars && characteristics.length > 0 && (
        <ul className="characteristics-list">
          {characteristics.map(char => (
            <CharacteristicItem
              key={char.uuid}
              characteristic={char}
              device={service.device as unknown as BeacioDevice}
              t={t}
              onSelect={onCharacteristicSelect}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

/**
 * ServiceExplorer - GATT hierarchy viewer component
 */
export function ServiceExplorer({
  device: inputDevice,
  className,
  autoConnect = false,
  onCharacteristicSelect,
  expandedByDefault = false,
  lang,
  strings,
}: ServiceExplorerProps) {
  const t = useStrings({ lang, strings });
  const { explorer, unknownDevice } = t.components;
  const { device, services, connect, disconnect, isConnected, isConnecting, error } = useDevice(inputDevice ?? null);
  const errorText = useErrorText(error, t);
  const [expandedServices, setExpandedServices] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (autoConnect && !isConnected && !isConnecting && device) {
      void connect();
    }
  }, [autoConnect, isConnected, isConnecting, connect, device]);

  useEffect(() => {
    if (expandedByDefault && services.length > 0) {
      setExpandedServices(new Set(services.map(s => s.uuid)));
    }
  }, [expandedByDefault, services]);

  const toggleService = useCallback((serviceId: string) => {
    setExpandedServices(prev => {
      const next = new Set(prev);
      if (next.has(serviceId)) {
        next.delete(serviceId);
      } else {
        next.add(serviceId);
      }
      return next;
    });
  }, []);

  const connectionState = isConnected ? 'connected' : isConnecting ? 'connecting' : 'disconnected';

  if (!device) {
    return (
      <div className={`service-explorer ${className || ''}`} style={scriptLineHeight(t)} lang={t.lang} dir={t.dir} data-beacio-explorer="" data-beacio-state="idle">
        <div className="explorer-empty" data-beacio-explorer-empty="">{explorer.noDevice}</div>
      </div>
    );
  }

  return (
    <div className={`service-explorer ${className || ''}`} style={scriptLineHeight(t)} lang={t.lang} dir={t.dir} data-beacio-explorer="" data-beacio-state={connectionState}>
      <div className="explorer-header" data-beacio-explorer-header="">
        <h2>{explorer.title}</h2>
        {device && (
          <div className="device-info" data-beacio-device-info="">
            <span className="device-name" data-beacio-device-name="">{device.name ? isolateName(device.name, t) : unknownDevice}</span>
          </div>
        )}
      </div>

      <div className="explorer-controls" data-beacio-explorer-controls="">
        {!isConnected && !isConnecting && (
          <button type="button" onClick={() => { void connect(); }} className="connection-button connect">
            {explorer.connect}
          </button>
        )}
        {isConnected && (
          <button type="button" onClick={disconnect} className="connection-button disconnect">
            {explorer.disconnect}
          </button>
        )}
        {isConnecting && (
          <button type="button" disabled className="connection-button connecting">
            {explorer.connecting}
          </button>
        )}
      </div>

      {errorText && (
        <div className="explorer-error" role="alert" data-beacio-explorer-error="">
          <span className="error-message">{errorText}</span>
        </div>
      )}

      {isConnected && services.length === 0 && (
        <div className="explorer-empty">
          <p>{explorer.discovering}</p>
        </div>
      )}

      {isConnected && services.length > 0 && (
        <div className="services-container" data-beacio-services-container="">
          <ul className="services-list" role="tree" data-beacio-service-list="">
            {services.map(service => (
              <ServiceItem
                key={service.uuid}
                service={service}
                t={t}
                isExpanded={expandedServices.has(service.uuid)}
                onToggle={() => toggleService(service.uuid)}
                onCharacteristicSelect={onCharacteristicSelect}
              />
            ))}
          </ul>
        </div>
      )}

      {!isConnected && !isConnecting && !autoConnect && (
        <div className="explorer-empty">
          <p>{explorer.connectFirst}</p>
        </div>
      )}
    </div>
  );
}
