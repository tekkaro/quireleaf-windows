import React, { useState } from 'react';
import { HardDrive, RotateCcw, ShieldCheck, Trash2 } from 'lucide-react';
import {
  COMPRESSION_OPTIONS,
  DOCUMENT_FOLDERS,
  FILTER_OPTIONS,
  MARGIN_OPTIONS,
  PAGE_SIZE_OPTIONS,
  UserPreferences,
} from '../types/quireleaf';
import { formatBytes } from '../utils/pdfEngine';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsScreenProps {
  preferences: UserPreferences;
  totalStorageBytes: number;
  documentCount: number;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => void;
  onClearLibrary: () => Promise<void>;
  onRestoreSamples: () => Promise<void>;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  preferences,
  totalStorageBytes,
  documentCount,
  onUpdatePreferences,
  onClearLibrary,
  onRestoreSamples,
}) => {
  const [confirmClear, setConfirmClear] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 md:pb-12 space-y-8">
      <div className="pb-5 border-b border-slate-200">
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Settings &amp; Privacy
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Default export presets, local storage management, and Tekkaro offline privacy details.
        </p>
      </div>

      {statusMessage && (
        <div className="px-4 py-3 bg-emerald-50 border border-emerald-200 text-emerald-950 text-sm rounded-lg">
          {statusMessage}
        </div>
      )}

      {/* Default Export Presets */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <h2 className="font-display text-lg font-semibold text-slate-900">
          Default Scan &amp; PDF Presets
        </h2>

        <div>
          <h3 className="text-xs font-semibold text-slate-700">Default Page Size</h3>
          <div className="mt-2 grid grid-cols-3 gap-2.5">
            {PAGE_SIZE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdatePreferences({ defaultPageSize: opt.id })}
                className={`px-3 py-2.5 min-h-[44px] rounded-lg border text-left transition-colors ${
                  preferences.defaultPageSize === opt.id
                    ? 'bg-emerald-50 border-emerald-800 text-emerald-950'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div className="text-sm font-medium">{opt.label}</div>
                <div className="text-xs text-slate-500">{opt.dimensions}</div>
              </button>
            ))}
          </div>
        </div>

        <div>
          <h3 className="text-xs font-semibold text-slate-700">Default Compression Level</h3>
          <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {COMPRESSION_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdatePreferences({ defaultCompression: opt.id })}
                className={`px-3 py-2.5 min-h-[44px] rounded-lg border text-left transition-colors ${
                  preferences.defaultCompression === opt.id
                    ? 'bg-emerald-50 border-emerald-800 text-emerald-950'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div className="text-sm font-medium">{opt.label}</div>
                <div className="text-xs text-slate-500">{opt.hint}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div>
            <h3 className="text-xs font-semibold text-slate-700">Default Document Filter</h3>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdatePreferences({ defaultFilter: opt.id })}
                  className={`px-3 py-2 min-h-[40px] rounded-lg border text-xs font-medium transition-colors ${
                    preferences.defaultFilter === opt.id
                      ? 'bg-emerald-50 border-emerald-800 text-emerald-950'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-slate-700">Default Page Margins</h3>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {MARGIN_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdatePreferences({ defaultMargins: opt.id })}
                  className={`px-2.5 py-2 min-h-[40px] rounded-lg border text-xs font-medium transition-colors ${
                    preferences.defaultMargins === opt.id
                      ? 'bg-emerald-50 border-emerald-800 text-emerald-950'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {opt.label.split(' ')[0]}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <h3 className="text-xs font-semibold text-slate-700">Default Folder Tag</h3>
          <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2">
            {DOCUMENT_FOLDERS.map((folder) => (
              <button
                key={folder.id}
                type="button"
                onClick={() => onUpdatePreferences({ defaultFolder: folder.id })}
                className={`flex items-center gap-2 px-3 py-2 min-h-[40px] rounded-lg border text-xs font-medium transition-colors ${
                  preferences.defaultFolder === folder.id
                    ? 'bg-emerald-50 border-emerald-800 text-emerald-950'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${folder.dotClass}`} />
                {folder.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Local Storage & Backup Info */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <HardDrive className="w-5 h-5 text-emerald-800 mt-0.5 shrink-0" />
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Local Storage &amp; Backup
              </h2>
              <p className="mt-1 text-sm text-slate-600 tabular-nums">
                Currently using {formatBytes(totalStorageBytes)} across {documentCount}{' '}
                {documentCount === 1 ? 'saved PDF' : 'saved PDFs'} in app-scoped local storage.
              </p>
            </div>
          </div>
        </div>

        <div className="pt-2 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={async () => {
              await onRestoreSamples();
              setStatusMessage('Sample documents restored to your local library.');
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restore Sample PDFs
          </button>

          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Local Library
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await onClearLibrary();
                  setConfirmClear(false);
                  setStatusMessage('All locally stored PDFs have been cleared.');
                }}
                className="px-3.5 py-2 min-h-[40px] text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg"
              >
                Confirm Delete All
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-3 py-2 min-h-[40px] text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Privacy & Store Compliance */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3 max-w-2xl">
            <ShieldCheck className="w-5 h-5 text-emerald-800 mt-0.5 shrink-0" />
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Privacy &amp; Offline Architecture
              </h2>
              <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                QuireLeaf is designed by Tekkaro with strict offline-first data minimization. Camera
                capture, edge detection, perspective deskewing, image filtering, and PDF assembly
                execute entirely on your device without external servers.
              </p>
            </div>
          </div>
          <PWAInstallButton />
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100 text-sm">
          <div>
            <dt className="font-semibold text-slate-900">Local File Access</dt>
            <dd className="mt-1 text-slate-600 text-xs leading-relaxed">
              Reads images and PDFs only when you explicitly pick or drop them into the app.
              Generated PDFs stay in local app storage until you download or share them.
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-slate-900">Camera Permission</dt>
            <dd className="mt-1 text-slate-600 text-xs leading-relaxed">
              Requests camera access only when you explicitly open the scanner; importing existing
              images or PDFs works without camera access.
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-slate-900">Data Safety &amp; Privacy</dt>
            <dd className="mt-1 text-slate-600 text-xs leading-relaxed">
              Zero document uploads, zero developer analytics, and no embedded advertising trackers
              in this desktop &amp; web edition. Privacy policy:{' '}
              <a
                href="https://tekkaro.github.io"
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-800 underline underline-offset-2 hover:text-emerald-950"
              >
                tekkaro.github.io
              </a>
            </dd>
          </div>
          <div className="flex items-center gap-3">
            <img
              src="/assets/quireleaf-logo.png"
              alt="QuireLeaf logo"
              className="w-10 h-10 object-contain shrink-0"
            />
            <div>
              <dt className="font-semibold text-slate-900">Application Identity</dt>
              <dd className="mt-1 text-slate-600 text-xs leading-relaxed font-mono">
                QuireLeaf · Tekkaro · Version 1.0.0
              </dd>
            </div>
          </div>
        </dl>
      </section>
    </main>
  );
};
