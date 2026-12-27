/**
 * The wizard's privacy heading and default privacy text come from the language pack of
 * @beacio/core/detect, the values the install sheet renders, not from literals in this package:
 * with sentinels in the pack (`strings`) the wizard shows the sentinels. A caller's non-empty
 * `privacyBody` prop replaces the body.
 *
 * Run: npm test -w packages/react-sdk -- tests/components/InstallationWizard.privacy-source.test.tsx
 */
import React from 'react';

import { InstallationWizard } from '../../src/components/InstallationWizard';
import { renderSettled } from '../helpers/settle';
import { installationWizardFixture } from './__testsupport__/installation-wizard';

vi.mock('../../src/core/ExtensionDetector');

const SENTINEL = { privacySummary: 'SENTINEL privacySummary', privacyBody: 'SENTINEL privacyBody' };

/** Claims the privacy policy does not make; the wizard renders neither, wherever its text comes from. */
const REJECTED_CLAIMS = [/No data collected/i, /collected or transmitted/i];

function expectNoRejectedClaim(container: HTMLElement): void {
  for (const claim of REJECTED_CLAIMS) {
    expect(container.textContent || '').not.toMatch(claim);
  }
}

describe('InstallationWizard privacy copy comes from the language pack', () => {
  const fixture = installationWizardFixture();

  beforeEach(() => {
    fixture.mockDetector.detectInstallState.mockResolvedValue('not-installed');
  });

  it('unthemed: the <details> summary and body are the pack’s privacySummary and privacyBody', async () => {
    const { container } = await renderSettled(<InstallationWizard strings={SENTINEL} />);

    const details = container.querySelector('[data-beacio-wizard-details]');
    expect(details).not.toBeNull();
    expect(details!.querySelector('summary')?.textContent).toBe(SENTINEL.privacySummary);
    expect(details!.querySelector('p')?.textContent).toBe(SENTINEL.privacyBody);
    expectNoRejectedClaim(container);
  });

  it('themed: the visible privacy line is the pack’s privacyLine with the two in it', async () => {
    const { container } = await renderSettled(<InstallationWizard accentColor="#c8102e" strings={SENTINEL} />);

    const line = container.querySelector('[data-beacio-wizard-privacy]');
    expect(line).not.toBeNull();
    expect(line!.textContent).toBe(`${SENTINEL.privacySummary} — ${SENTINEL.privacyBody}`);
    expectNoRejectedClaim(container);
  });

  it('a non-empty privacyBody prop replaces the body; the summary still comes from the pack', async () => {
    const { container } = await renderSettled(<InstallationWizard privacyBody="Operator privacy text" strings={SENTINEL} />);

    const details = container.querySelector('[data-beacio-wizard-details]');
    expect(details).not.toBeNull();
    expect(details!.querySelector('p')?.textContent).toBe('Operator privacy text');
    expect(details!.querySelector('summary')?.textContent).toBe(SENTINEL.privacySummary);
  });
});
