import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, rs } from '@rstest/core';
import { COPY } from './i18n.ts';
import { ScanPanel, type ScanImportItem } from './ui/ScanPanel.tsx';

rs.mock('./lib/ocr/recognize.ts', () => ({
  recognizePlayerListImage: async () =>
    ['Confirmados (3)', '1. Ana Paula', '2. Bruno T.', 'Quadra 1 - 19h', '3. Ana Paula'].join('\n'),
}));

function renderScanPanel(opts?: {
  existingNames?: string[];
  groups?: Array<{ id: string; name: string }>;
  onImport?: (items: ScanImportItem[]) => { added: number; skipped: number };
}) {
  const imported: ScanImportItem[] = [];
  const onImport =
    opts?.onImport ??
    ((items: ScanImportItem[]) => {
      imported.push(...items);
      return { added: items.length, skipped: 0 };
    });
  const utils = render(
    <ScanPanel
      copy={COPY['pt-BR']}
      late
      existingNames={opts?.existingNames ?? []}
      groups={opts?.groups ?? []}
      remainingSlots={null}
      onImport={onImport}
      onClose={() => {}}
      onToast={() => {}}
    />,
  );
  return { ...utils, imported };
}

async function pasteList(text: string) {
  fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].scanPaste }));
  fireEvent.change(screen.getByLabelText(COPY['pt-BR'].scanPaste), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].scanPasteApply }));
}

describe('late-player ScanPanel OCR import checklist', () => {
  it('opens with a gallery-friendly file input and no capture attribute', () => {
    renderScanPanel();
    expect(screen.getByRole('dialog', { name: COPY['pt-BR'].scanDialog })).toBeInTheDocument();
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input).not.toBeNull();
    expect(input.accept).toBe('image/*');
    expect(input.hasAttribute('capture')).toBe(false);
  });

  it('lets the organizer toggle, edit, and add selected players without duplicates', async () => {
    const { imported } = renderScanPanel({ existingNames: ['Bruno T.'] });
    await pasteList(['1. Ana Paula', '2. Bruno T.', '3. Carla N.', 'Quadra 1'].join('\n'));

    expect(screen.getByDisplayValue('Ana Paula')).toBeInTheDocument();
    expect(screen.getByText(COPY['pt-BR'].scanDup)).toBeInTheDocument();
    expect(screen.getByText(COPY['pt-BR'].scanNoise)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].scanDeselectAll }));
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].scanSelectAll }));
    fireEvent.change(screen.getByDisplayValue('Carla N.'), { target: { value: 'Carla Nova' } });
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].scanApply + ' (2)' }));

    expect(imported.map((item) => item.name)).toEqual(['Ana Paula', 'Carla Nova']);
  });

  it('assigns imported players to the chosen group', async () => {
    const { imported } = renderScanPanel({
      groups: [
        { id: 'g-iniciante', name: 'Iniciante' },
        { id: 'g-intermediario', name: 'Intermediário' },
      ],
    });
    await pasteList('Diego P.');
    fireEvent.change(screen.getByLabelText('Diego P. grupo'), { target: { value: 'g-intermediario' } });
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].scanApply + ' (1)' }));
    expect(imported).toEqual([{ name: 'Diego P.', groupId: 'g-intermediario' }]);
  });

  it('rejects a non-image upload and keeps the choose step', async () => {
    renderScanPanel();
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], 'notes.pdf', { type: 'application/pdf' });
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(COPY['pt-BR'].scanFileType);
    });
    expect(screen.getByText(COPY['pt-BR'].scanChoose)).toBeInTheDocument();
  });

  it('runs mocked client-side OCR from an uploaded screenshot', async () => {
    const { imported } = renderScanPanel();
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const png = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], 'lista.png', { type: 'image/png' });
    fireEvent.change(input, { target: { files: [png] } });
    await waitFor(() => {
      expect(screen.getAllByDisplayValue('Ana Paula').length).toBeGreaterThan(0);
    });
    expect(screen.getByDisplayValue('Bruno T.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].scanApply + ' (2)' }));
    expect(imported.map((item) => item.name)).toEqual(['Ana Paula', 'Bruno T.']);
  });
});
