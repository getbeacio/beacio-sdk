import { z } from 'zod';
import iosExtrasData from '../data/ios-extras.json' with { type: 'json' };
import { docsUrl, ToolInputError } from './_common.js';
import { SITE_ACTIVATION } from './app-page.js';
import { PEER_HINT, peerDetails, peerSchema } from './demo-peer.js';
import { backgroundRulePage, registrationPage, peripheralPage, peripheralReadPage } from './extra-pages.js';

export const IOS_EXTRAS_APIS = [
  'backgroundSync', 'backgroundRule', 'notifications', 'liveActivity', 'beacons', 'peripheral', 'peripheralRead', 'programs', 'whiteLabel',
] as const;
export type IOSExtrasApi = (typeof IOS_EXTRAS_APIS)[number];

export const IOS_EXTRAS_DOC_PATH = '/premium.md';

const HASHES: Record<IOSExtrasApi, string> = {
  backgroundSync: 'keep-a-session-active',
  backgroundRule: 'reply-to-a-gatt-notification',
  notifications: 'characteristic-alerts',
  liveActivity: 'live-activities',
  beacons: 'nearby-beacons',
  peripheral: 'make-the-phone-a-ble-peripheral',
  peripheralRead: 'make-the-phone-a-ble-peripheral',
  programs: 'timed-writes',
  whiteLabel: 'white-label--your-brand-in-the-app-store',
};

export function guideUrl(api: IOSExtrasApi): string {
  return docsUrl(IOS_EXTRAS_DOC_PATH, HASHES[api]);
}

export const SITE_PASS = 'Background sync, background beacon scans, background write programs and peripheral mode need a website pass on a top-level HTTPS DNS hostname. For these extras avoid embedded previews, IP addresses and localhost. Foreground scans need no website pass. An unregistered website can try them for 30 days from the first request for its pass. No email or form is needed. Offer operator registration only for the stable production origin. A preview has its own pass.';
export const CAPABILITY = 'Check the specific window.beacioIOS method. NotSupportedError can mean platform, pass or companion availability. InvalidStateError can mean the check is pending. For “User has not enabled Web Bluetooth for this origin.” activate the site in Safari. ' + SITE_ACTIVATION;
const REGISTRATIONS = 'Check getRegistrations() before registration, on return and before Stop. A registration can outlive the page. All of a website’s registrations end 30 days after its first one, separately from the website pass. An approved rule in use moves that date. A new connection registration without a program can retain an earlier program. Never reuse an unknown registration.';
export const RULE_APP = 'Install the beacio app. It need not be open for the offer. The person answers there.';
const COMPANION_PREP = 'Explicit background connections and companion programs work on iOS 26 and later (iPhone and iPad, not macOS), with Live Activities on for beacio and a request made within 10 minutes of leaving the beacio app.';

const program = `// Bind to a separate, explicit action on a connected, granted, noncritical target.
// Pass a verified operation record, a documented frame and a clear target description.
// Require effect: 'actuate' and confirmation: 'connection-session'. Never infer either from a writable flag.
async function arm(device, characteristic, frame, effect, stop, operation) {
  const sync = window.beacioIOS?.backgroundSync;
  if (typeof sync?.declareProgram !== 'function') return 'Keep manual controls';
  if (!device.gatt?.connected || !characteristic.id || characteristic.service.device !== device) {
    return 'Rediscover the granted characteristic';
  }
  if ((!Array.isArray(frame) && !(frame instanceof Uint8Array)) || !frame.length ||
      !Array.from(frame).every(n => Number.isInteger(n) && n >= 0 && n <= 255) ||
      typeof effect !== 'string' || !effect.trim()) {
    return 'Supply documented bytes and describe the target and effect';
  }
  if (operation?.effect !== 'actuate' || operation.confirmation !== 'connection-session') {
    return 'Keep manual controls for unknown or per-write actions';
  }
  const bytes = Array.from(frame);
  if (!confirm(effect + ' · Replace any existing declaration? Up to 3 writes in 10 seconds while hidden.')) {
    return 'Cancelled';
  }
  stop.onclick = () => device.gatt.disconnect();
  try {
    const reply = await sync.declareProgram({
      deviceId: device.id,
      characteristicId: characteristic.id,
      activeWhen: 'pageHidden',
      cycle: { frames: [bytes], timer: { cadence: 'windowOnly', windowMs: 2000 } },
      stop: { afterWrites: 3, afterDurationMs: 10000, onReturn: 'end' }
    });
    return reply.window === 'armed' ? 'Armed for next hide' : 'Check program state';
  } catch (err) {
    if (err.name === 'InvalidStateError') return 'Check readiness before trying again';
    if (err.name !== 'NotSupportedError') throw err;
    return 'Check website pass and platform support';
  }
}`;

function example(api: IOSExtrasApi) {
  switch (api) {
    case 'programs': return { example: program };
    case 'whiteLabel': return { example: '// Custom branding is arranged separately. No JavaScript API.' };
    case 'liveActivity': return { example: '// Open a normal BLE connection. The person controls Live Activities in the companion app.' };
    case 'backgroundRule': return { example: backgroundRulePage().html };
    case 'peripheralRead': return { example: peripheralReadPage().html };
    default: {
      const sample = api === 'peripheral' ? peripheralPage() : registrationPage(api);
      return { example: sample.html, ...peerDetails(sample) };
    }
  }
}

const rule = Object.freeze({
  option_type: 'BackgroundRuleInit',
  requires_gesture: true,
  automatic_retry: false,
  pattern: 'One tap does it all. In the Connect handler choose the device with every service you need, connect, await startNotifications() on the trigger characteristic, then call requestBackgroundConnection({ deviceId, rule }) without program. beacio asks the person in its own sheet, so the page needs no consent step and no second button. Picking the device counts as a tap. If the last tap is more than 5 seconds old and beacio still has to ask, the call rejects with SecurityError. Then show one button that makes the same offer again. Never retry by itself.',
  later_visits: 'Make the same offer again after every connect. Once the person has answered, the reply is granted or denied at once, with no question and no tap.',
  one_device: 'A website has one background connection and one rule, for one device. Offering a rule for another device can end the first device’s rule. If the page offered a rule for another device before, say so and wait for a tap. The page can answer the other device while it is open.',
  trigger: 'rule.when.characteristic is the live characteristic object. rule.when.dataPrefix is a 1–32 byte BufferSource that a notified value must start with. Optional rule.when.mask has the same length and says which bits count (every bit when omitted). On a match beacio writes the next of rule.send.values (1–8 distinct BufferSource values, 1–512 bytes each within the write limit) to rule.send.characteristic, on the same connected device. It can skip a match during another write or within rule.minimumInterval (500 ms by default). Use response "required" for a write with response, "never" for one without, or omit it to use the characteristic properties.',
  setup: 'Optional rule.setup lists 1–8 writes of { characteristic, value, response? }, 1–512 bytes each, that switch the device’s reports on. Send them from the page too, after startNotifications(): beacio sends the list only for an approved rule, in order, each time it starts listening, also after a reconnect, a change of services or an app restart, and can start it over after a device error. Each write must be safe to repeat. A changed setup needs a new answer.',
  limits: 'Without rule.stop a run lasts up to 8 hours with no write limit. rule.stop.afterWrites and rule.stop.afterDuration (ms) end a run sooner. The next match starts a new run at the first of rule.send.values. With an on/off pair a lamp that is still on then gets “on” again and needs a second press, so set no short limits there.',
  status: 'Read registration.rule.state (prompt, granted or denied) and .active, and listen for change. While it is prompt, tell the person to open beacio and answer there, and keep the page open, connected and subscribed. stopNotifications(), disconnect() or a reload withdraws the question. After Not Now the same offer reads denied for 24 hours without asking. On the same device a denied replacement leaves the older rule active. While active is true beacio answers, also with the page open, so the page must not write the reply then. While it is false only the page can answer.',
  after_approval: 'beacio answers the device with Safari closed and the iPhone locked, and reconnects by itself. This pauses while Bluetooth is off and after the person swipes the beacio app away. Opening beacio starts it again. The rule ends when the person removes it, or after 30 days with no use and no connection. After its 30-day trial a website that is not registered can offer or change no background rule. Stop and Remove in beacio always work.',
  stop: 'Stop is in beacio. An approved rule runs on after unregister(), disconnect() and page closure. getRegistrations() stops listing it once the page is gone, so an empty list does not mean that no rule runs. An unanswered or declined offer leaves nothing running, and the website stays listed in beacio’s Settings, where the person can remove it.',
});

export const guideSchema = z.object({
  description: z.string(),
  requires_app_store: z.boolean(),
  requires_companion: z.boolean(),
  prerequisites: z.array(z.string()),
  fallback: z.string(),
  teardown: z.string(),
  rule: z.object({
    option_type: z.literal('BackgroundRuleInit'),
    requires_gesture: z.literal(true),
    automatic_retry: z.literal(false),
    pattern: z.string(), later_visits: z.string(), one_device: z.string(), trigger: z.string(), setup: z.string(),
    limits: z.string(), status: z.string(), after_approval: z.string(), stop: z.string(),
  }).optional(),
  example: z.string(),
  peer_test: peerSchema.optional(),
  source_url: z.url(),
});

export function runIOSExtrasGuide({ api }: { api: IOSExtrasApi }): z.infer<typeof guideSchema> {
  if (!IOS_EXTRAS_APIS.includes(api)) {
    throw new ToolInputError('invalid_arguments', `api must be one of ${IOS_EXTRAS_APIS.join(', ')}`);
  }
  const entry = iosExtrasData[api];
  const sample = example(api);
  const prerequisites = api === 'liveActivity' || api === 'whiteLabel' ? [] : [SITE_PASS, CAPABILITY];
  if (api === 'backgroundRule') {
    prerequisites.push(RULE_APP, 'For the page as a file run beacio app background-rule in an empty folder.');
  } else if (entry.requires_companion) {
    prerequisites.push('Run the beacio companion app.');
  }
  if (sample.peer_test) {prerequisites.push(PEER_HINT);}
  if (['backgroundSync', 'notifications', 'beacons'].includes(api)) {prerequisites.push(REGISTRATIONS);}
  if (api === 'backgroundSync') {prerequisites.push(COMPANION_PREP);}
  return {
    ...entry, prerequisites, ...sample, source_url: guideUrl(api),
    ...(api === 'backgroundRule' ? { rule } : {}),
  };
}

export const iosExtrasGuideTool = {
  name: 'beacio_ios_extras_guide',
  title: 'Add background or peripheral features in Safari',
  description: 'Get an example, prerequisites, fallback and stop instructions for Bluetooth work beyond the open page in Safari on iPhone and iPad. Keep a connection while the screen is locked, answer a device with Safari closed (backgroundRule), alert on a value or a nearby beacon, run timed writes, or make the phone a GATT peripheral. Also covers the automatic Lock Screen hold and white-label service.',
  run: runIOSExtrasGuide,
};
