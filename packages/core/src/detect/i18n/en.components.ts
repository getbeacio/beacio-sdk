/**
 * The words of the @beacio/react components in one language. What a component shares with the
 * banner or the error card (setup steps, privacy text, "Not now", the texts per error code) is not
 * repeated here: the components read it from the same pack.
 */
export interface ComponentStrings {
  /** Stands where a device's name would stand: in the scanner's list and in the explorer's heading. */
  unknownDevice: string;
  /** InstallationWizard, the sheet that asks for the setup. */
  wizard: {
    title: string;
    /** Why setup is needed. `{operator}` is the name of the app or website. */
    body: string;
    /** body for one device: `{device}` is its name. */
    bodyWithDevice: string;
    /** Button label when the app is installed and only Safari's part is left. */
    finishSetup: string;
    /** The sentences that name the website, for a page with neither a name nor a title. */
    unnamed: { body: string; bodyWithDevice: string; returnCta: string; clipboardHint: string };
  };
  /** DeviceScanner. Each `…Label` is what a screen reader says for the button above it. */
  scanner: {
    title: string;
    start: string;
    startLabel: string;
    stop: string;
    stopLabel: string;
    clear: string;
    clearLabel: string;
    /** Shown while a scan runs and has found nothing yet. */
    searching: string;
    /** A screen reader's label of a row: `{device}` is the device's name. */
    select: string;
    /** The same for a device without a name. */
    selectUnknown: string;
    /** State of a device's row. */
    connecting: string;
    connected: string;
  };
  /** ServiceExplorer. Names of services and characteristics are the Bluetooth SIG's and stay English. */
  explorer: {
    title: string;
    noDevice: string;
    connect: string;
    connecting: string;
    disconnect: string;
    /** Under the button of a device that is not connected. */
    connectFirst: string;
    /** Shown after connecting, until the device has listed its services. */
    discovering: string;
    /** The two kinds of Bluetooth service, beside the service's name. */
    primary: string;
    secondary: string;
    /** A screen reader's labels of the row that opens and closes `{service}`. */
    expand: string;
    collapse: string;
    loading: string;
    /** A screen reader's label of the button with the characteristic's name. */
    select: string;
    /** Buttons that read a value, write one, and turn the device's notifications on and off. */
    read: string;
    write: string;
    /** Placeholder of the text field beside the write button. */
    writeHint: string;
    startNotify: string;
    stopNotify: string;
    /** Above the value just read. `{count}` is 0 to 512 bytes and picks no plural form: where the noun would need one, write a label with the number last. */
    value: string;
    /** The value as hexadecimal digits, and as text. */
    hex: string;
    text: string;
    /** `{message}` is a text per error code, one or more whole sentences. */
    error: string;
  };
}

export const components: ComponentStrings = {
  unknownDevice: 'Unknown Device',
  wizard: {
    title: 'Bluetooth Required',
    body: 'To connect to your device, {operator} needs the beacio Safari extension.',
    bodyWithDevice: 'To connect to your device, {operator} needs to reach your {device} and needs the beacio Safari extension.',
    finishSetup: 'Finish Safari Setup',
    unnamed: {
      body: 'To connect to your device, this website needs the beacio Safari extension.',
      bodyWithDevice: 'To connect to your device, this website needs to reach your {device} and needs the beacio Safari extension.',
      returnCta: 'Return to this website',
      clipboardHint: 'Link also copied — paste it into Safari if this link does not reopen this website.',
    },
  },
  scanner: {
    title: 'Bluetooth Device Scanner',
    start: 'Start Scan',
    startLabel: 'Start scanning for Bluetooth devices',
    stop: 'Stop Scan',
    stopLabel: 'Stop scanning',
    clear: 'Clear',
    clearLabel: 'Clear discovered devices',
    searching: 'Searching for devices…',
    select: 'Select {device}',
    selectUnknown: 'Select Unknown Device',
    connecting: 'Connecting…',
    connected: 'Connected',
  },
  explorer: {
    title: 'Service Explorer',
    noDevice: 'No device selected',
    connect: 'Connect to Device',
    connecting: 'Connecting…',
    disconnect: 'Disconnect',
    connectFirst: 'Connect to the device to explore its services and characteristics.',
    discovering: 'Discovering services…',
    primary: 'Primary',
    secondary: 'Secondary',
    expand: 'Expand {service}',
    collapse: 'Collapse {service}',
    loading: 'Loading characteristics…',
    select: 'Select characteristic {characteristic}',
    read: 'Read',
    write: 'Write',
    writeHint: 'Enter value to write',
    startNotify: 'Start Notify',
    stopNotify: 'Stop Notify',
    value: 'Value ({count} bytes):',
    hex: 'Hex: {value}',
    text: 'Text: {value}',
    error: 'Error: {message}',
  },
};
