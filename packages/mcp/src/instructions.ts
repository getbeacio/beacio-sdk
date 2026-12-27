import { INTENTS } from './tools/install-plan.js';

const goals = INTENTS.filter(intent => intent !== 'connect').join(', ');

/** Each sentence names the tools it needs. A server that offers fewer tools leaves the sentence out. */
const steps: Array<[needs: Array<string>, sentence: string]> = [
  [['beacio_install_plan'], `Start with beacio_install_plan. Without arguments it returns a complete page and a list of goals. Pass an intent for one goal: ${goals}. background-rule answers a device's button with Safari closed.`],
  [['beacio_ios_extras_guide'], 'beacio_ios_extras_guide has the code, the limits and the Stop steps of each background feature, also to add one to an existing app.'],
  [['beacio_patch_existing_app', 'beacio_verify_integration'], 'To check an app that already uses Bluetooth, use beacio_patch_existing_app, then beacio_verify_integration.'],
  [['beacio_troubleshoot'], 'If something fails, use beacio_troubleshoot.'],
];

/**
 * What a client tells its model about this server before it loads a tool. Clients that load tools on
 * demand show only the tool names and this text, and some cut it after 2,048 characters. The words a
 * person would use for the task therefore come first.
 */
export function serverInstructions(tools: ReadonlyArray<string>): string {
  return [
    `Use beacio when a website or web app has to work with a Bluetooth device from an iPhone or iPad: heart rate bands, sensors, lights, locks, scooters, custom boards, any Bluetooth Low Energy (BLE) GATT service or beacon. Safari has no Web Bluetooth. The free beacio extension adds the standard navigator.bluetooth, so the page needs no SDK, no framework and no native app of its own.`,
    `It also covers a connection that stays while the screen is locked, answering a device's button with Safari closed, alerts on a value or a beacon, timed writes, and the phone as a BLE peripheral that other devices connect to.`,
    steps.filter(([needs]) => needs.every(name => tools.includes(name))).map(([, sentence]) => sentence).join(' '),
    `The person needs the beacio app from the App Store with its Safari extension allowed, and an HTTPS page. Background features and peripheral mode also need a website pass and work on iPhone and iPad (not macOS). These tools run locally and cannot see a device. Ask for a test on the real phone before you say that it works. Not for native iOS apps, Bluetooth Classic, WebUSB or Web Serial.`,
  ].filter(Boolean).join('\n\n');
}
