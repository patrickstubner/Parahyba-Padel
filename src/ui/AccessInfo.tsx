import type { CopyBundle } from '../i18n.ts';

interface AccessInfoProps {
  copy: CopyBundle;
}

/** Organizer access help, rendered as the content of its own dedicated page. */
export function AccessInfo({ copy }: AccessInfoProps) {
  return (
    <section className="pp-card" data-access-info="1" aria-label={copy.organizerAccess}>
      <div style={{ fontSize: 16, fontWeight: 900, color: '#D8F028', marginBottom: 8 }}>{'🔗 ' + copy.organizerAccess}</div>
      <div style={{ fontSize: 13, color: '#E5F0FF', lineHeight: 1.5 }}>{copy.organizerAccessBody}</div>
    </section>
  );
}
