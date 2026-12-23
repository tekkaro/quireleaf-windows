import React from 'react';
import { Camera, FileStack, FolderOpen, Settings } from 'lucide-react';
import { ScreenId } from '../types/quireleaf';
import { PWAInstallButton } from './PWAInstallButton';

interface TopNavProps {
  activeScreen: ScreenId;
  activePageCount: number;
  onNavigate: (screen: ScreenId) => void;
  onStartQuickScan: () => void;
}

export const TopNav: React.FC<TopNavProps> = ({
  activeScreen,
  activePageCount,
  onNavigate,
  onStartQuickScan,
}) => {
  const isLibraryActive = activeScreen === 'home' || activeScreen === 'preview';
  const isScanActive =
    activeScreen === 'capture' || activeScreen === 'crop' || activeScreen === 'filter';

  return (
    <>
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line brand lockup */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
          >
            <img
              src="/assets/quireleaf-logo.png"
              alt=""
              className="w-7 h-7 object-contain shrink-0"
            />
            <span>QuireLeaf</span>
          </button>

          {/* Zone 2: 5 clean single-line text nav links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                isLibraryActive
                  ? 'text-emerald-900 border-emerald-800'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              Library
            </button>
            <button
              type="button"
              onClick={() => onNavigate('capture')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                isScanActive
                  ? 'text-emerald-900 border-emerald-800'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              Scan &amp; Import
            </button>
            <button
              type="button"
              onClick={() => onNavigate('builder')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                activeScreen === 'builder'
                  ? 'text-emerald-900 border-emerald-800'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              PDF Builder{activePageCount > 0 ? ` (${activePageCount})` : ''}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                activeScreen === 'settings'
                  ? 'text-emerald-900 border-emerald-800'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              Settings
            </button>
          </nav>

          {/* Zone 3: Install + primary CTA */}
          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={onStartQuickScan}
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-white bg-emerald-900 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
            >
              Scan PDF
            </button>
          </div>
        </div>
      </header>

      {/* Mobile thumb-zone bottom navigation bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-slate-200 grid grid-cols-4 h-14"
      >
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className={`flex flex-col items-center justify-center min-h-[44px] ${
            isLibraryActive ? 'text-emerald-900 font-semibold' : 'text-slate-600'
          }`}
        >
          <FolderOpen className="w-5 h-5" />
          <span className="text-[11px] leading-tight mt-0.5 whitespace-nowrap">Library</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('capture')}
          className={`flex flex-col items-center justify-center min-h-[44px] ${
            isScanActive ? 'text-emerald-900 font-semibold' : 'text-slate-600'
          }`}
        >
          <Camera className="w-5 h-5" />
          <span className="text-[11px] leading-tight mt-0.5 whitespace-nowrap">Scan</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('builder')}
          className={`flex flex-col items-center justify-center min-h-[44px] ${
            activeScreen === 'builder' ? 'text-emerald-900 font-semibold' : 'text-slate-600'
          }`}
        >
          <FileStack className="w-5 h-5" />
          <span className="text-[11px] leading-tight mt-0.5 whitespace-nowrap">
            Builder{activePageCount > 0 ? ` · ${activePageCount}` : ''}
          </span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('settings')}
          className={`flex flex-col items-center justify-center min-h-[44px] ${
            activeScreen === 'settings' ? 'text-emerald-900 font-semibold' : 'text-slate-600'
          }`}
        >
          <Settings className="w-5 h-5" />
          <span className="text-[11px] leading-tight mt-0.5 whitespace-nowrap">Settings</span>
        </button>
      </nav>
    </>
  );
};

interface WorkflowStepsProps {
  currentStep: 'capture' | 'crop' | 'filter' | 'builder' | 'preview';
  hasPages: boolean;
  hasGeneratedPdf: boolean;
  onSelectStep: (step: ScreenId) => void;
}

export const WorkflowSteps: React.FC<WorkflowStepsProps> = ({
  currentStep,
  hasPages,
  hasGeneratedPdf,
  onSelectStep,
}) => {
  const steps: { id: 'capture' | 'crop' | 'filter' | 'builder' | 'preview'; label: string; enabled: boolean }[] = [
    { id: 'capture', label: '01. Capture', enabled: true },
    { id: 'crop', label: '02. Crop', enabled: hasPages },
    { id: 'filter', label: '03. Enhance', enabled: hasPages },
    { id: 'builder', label: '04. PDF Builder', enabled: hasPages },
    { id: 'preview', label: '05. Export', enabled: hasGeneratedPdf },
  ];

  return (
    <div className="bg-slate-100 border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex items-center gap-2 overflow-x-auto">
        {steps.map((step, index) => {
          const active = step.id === currentStep;
          return (
            <React.Fragment key={step.id}>
              <button
                type="button"
                disabled={!step.enabled}
                onClick={() => step.enabled && onSelectStep(step.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-white text-emerald-900 border border-slate-300 shadow-2xs'
                    : step.enabled
                    ? 'text-slate-700 hover:text-slate-900 hover:bg-white/60'
                    : 'text-slate-400 cursor-not-allowed'
                }`}
              >
                {step.label}
              </button>
              {index < steps.length - 1 && (
                <span aria-hidden="true" className="text-slate-300 text-xs select-none">
                  /
                </span>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
