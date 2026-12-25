import { useState } from 'react';
import type { CopyBundle, Locale } from '../i18n.ts';
import type { TournamentTemplate } from '../state/templates.ts';

interface TemplateBarProps {
  copy: CopyBundle;
  locale: Locale;
  templates: TournamentTemplate[];
  selectedId: string;
  onSelect: (id: string) => void;
  onSave: (name: string) => void;
  onDelete: () => void;
}

export function TemplateBar({ copy, locale, templates, selectedId, onSelect, onSave, onDelete }: TemplateBarProps) {
  const [saveOpen, setSaveOpen] = useState(false);
  const [deleteAsk, setDeleteAsk] = useState(false);
  const [name, setName] = useState('');
  const selected = templates.find((item) => item.id === selectedId);
  const nameExists = name.trim() !== '' && templates.some((item) => (locale === 'de' ? item.nameDe : item.namePt).toLowerCase() === name.trim().toLowerCase());

  return (
    <div className="pp-template-bar" data-template-bar="1">
      <div className="pp-inline">
        <select
          className="pp-template-select"
          data-template-select="1"
          value={selectedId}
          aria-label={copy.chooseTemplate}
          onChange={(event) => onSelect(event.target.value)}
        >
          <option value="">{copy.templateChoose}</option>
          {templates.map((template) => (
            <option key={template.id} value={template.id}>
              {locale === 'de' ? template.nameDe : template.namePt}
            </option>
          ))}
        </select>
        <button
          type="button"
          className={saveOpen ? 'pp-pill is-active' : 'pp-pill'}
          data-template-save="1"
          aria-expanded={saveOpen}
          onClick={() => {
            setSaveOpen((open) => !open);
            setDeleteAsk(false);
            setName(selected ? (locale === 'de' ? selected.nameDe : selected.namePt) : '');
          }}
        >
          {'💾 ' + copy.templateSave}
        </button>
        {selected ? (
          <button
            type="button"
            className="pp-pill"
            data-template-delete="1"
            style={{ border: '1.5px solid #FF9B1A', color: '#FF9B1A' }}
            onClick={() => {
              setDeleteAsk((open) => !open);
              setSaveOpen(false);
            }}
          >
            {'🗑 ' + copy.templateDelete}
          </button>
        ) : null}
      </div>
      {saveOpen ? (
        <div data-template-save-box="1" style={{ marginTop: 8, display: 'grid', gap: 6 }}>
          <div className="pp-inline">
            <input
              className="pp-input"
              value={name}
              placeholder={copy.templateName}
              aria-label={copy.templateName}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  onSave(name);
                  setSaveOpen(false);
                }
              }}
            />
            <button
              type="button"
              className="pp-btn"
              data-template-save-confirm="1"
              onClick={() => {
                onSave(name);
                setSaveOpen(false);
              }}
            >
              {nameExists ? copy.templateOverwrite : copy.templateSave}
            </button>
          </div>
          <div className="pp-hint">{nameExists ? copy.templateNameExists : copy.templateSaveHint}</div>
        </div>
      ) : null}
      {deleteAsk && selected ? (
        <div data-template-delete-box="1" className="pp-inline" style={{ marginTop: 8, fontSize: 12 }}>
          <span>
            {copy.templateDeleteAsk}
            {locale === 'de' ? selected.nameDe : selected.namePt}
            {locale === 'de' ? '» löschen?' : '»?'}
          </span>
          <button
            type="button"
            className="pp-pill is-active"
            data-template-delete-confirm="1"
            onClick={() => {
              onDelete();
              setDeleteAsk(false);
            }}
          >
            {copy.templateDeleteYes}
          </button>
          <button type="button" className="pp-pill" onClick={() => setDeleteAsk(false)}>
            {copy.cancel}
          </button>
        </div>
      ) : null}
    </div>
  );
}
