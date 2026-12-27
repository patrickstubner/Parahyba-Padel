import type { CopyBundle } from '../i18n.ts';

interface InstallGuidePageProps {
  copy: CopyBundle;
  /** True on iPhone / iPad, where installation goes through the Share menu. */
  ios: boolean;
  onBack: () => void;
}

/** Dedicated "Install app" page with short manual instructions when no browser install prompt is available. */
export function InstallGuidePage({ copy, ios, onBack }: InstallGuidePageProps) {
  const steps = ios
    ? [copy.installIosStep1, copy.installIosStep2, copy.installIosStep3]
    : [copy.installBrowserStep1, copy.installBrowserStep2];
  return (
    <div data-app-page="install" className="pp-app-page">
      <div className="pp-app-back">
        <button type="button" className="pp-pill" data-app-back="1" onClick={onBack}>
          {'← ' + copy.sysBack}
        </button>
      </div>
      <section className="pp-card" data-install-guide={ios ? 'ios' : 'browser'} aria-label={copy.installApp}>
        <div className="pp-section-title">{'📲 ' + copy.installApp}</div>
        <p className="pp-sys-lead">{copy.installGuideLead}</p>
        <div style={{ fontSize: 14, fontWeight: 800, color: '#D8F028', margin: '10px 0 6px' }} data-install-guide-heading="1">
          {ios ? copy.installIosHeading : copy.installBrowserHeading}
        </div>
        <ol className="pp-install-steps" style={{ margin: 0, paddingLeft: 22, fontSize: 14, color: '#E5F0FF', lineHeight: 1.55 }}>
          {steps.map((step, index) => (
            <li key={index} style={{ marginBottom: 6 }}>
              {step}
            </li>
          ))}
        </ol>
        {ios ? null : (
          <p className="pp-muted" style={{ marginTop: 10, fontSize: 13 }} data-install-guide-ios-hint="1">
            {copy.installGuideIosHint}
          </p>
        )}
      </section>
    </div>
  );
}
