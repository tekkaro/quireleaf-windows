export interface Point2D {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
}

export interface DocumentQuad {
  topLeft: Point2D;
  topRight: Point2D;
  bottomRight: Point2D;
  bottomLeft: Point2D;
}

export type DocumentFilter = 'original' | 'crisp_bw' | 'high_contrast' | 'grayscale';

export type PageSizePreset = 'A4' | 'Letter' | 'Auto';
export type MarginPreset = 'none' | 'narrow' | 'standard';
export type CompressionLevel = 'high' | 'balanced' | 'compact';
export type SortOption = 'date_desc' | 'name_asc' | 'size_desc';

export type DocumentFolder = 'office' | 'invoice' | 'id_kyc' | 'personal';

export type StampPreset = 'CONFIDENTIAL' | 'PAID' | 'APPROVED' | 'COPY' | 'CUSTOM';
export type StampColor = 'emerald' | 'crimson' | 'navy';

export interface PageSignature {
  dataUrl: string;
  xNorm: number; // 0..1 center X
  yNorm: number; // 0..1 center Y
  widthNorm: number; // 0.12..0.60 relative to page width
}

export interface PageStamp {
  text: string;
  preset: StampPreset;
  color: StampColor;
  diagonalWatermark: boolean;
  xNorm: number; // 0..1 center X when boxed stamp
  yNorm: number; // 0..1 center Y when boxed stamp
}

export type ScreenId =
  | 'home'
  | 'capture'
  | 'crop'
  | 'filter'
  | 'builder'
  | 'preview'
  | 'settings';

export interface ScanPage {
  id: string;
  label: string;
  sourceDataUrl: string;
  quad: DocumentQuad;
  filter: DocumentFilter;
  rotationDegrees: 0 | 90 | 180 | 270;
  signature?: PageSignature;
  stamp?: PageStamp;
  processedPreviewUrl?: string;
}

export interface PdfExportConfig {
  title: string;
  folder: DocumentFolder;
  pageSize: PageSizePreset;
  margins: MarginPreset;
  compression: CompressionLevel;
  password?: string;
}

export interface DocumentItem {
  id: string;
  title: string;
  folder: DocumentFolder;
  pageCount: number;
  fileSizeBytes: number;
  pageSizeLabel: PageSizePreset;
  isEncrypted?: boolean;
  createdAt: number;
  updatedAt: number;
  thumbnailDataUrl: string;
  pdfBytes: Uint8Array;
}

export interface UserPreferences {
  defaultPageSize: PageSizePreset;
  defaultCompression: CompressionLevel;
  defaultFilter: DocumentFilter;
  defaultMargins: MarginPreset;
  defaultFolder: DocumentFolder;
}

export const DOCUMENT_FOLDERS: {
  id: DocumentFolder;
  label: string;
  dotClass: string;
}[] = [
  { id: 'office', label: 'Office', dotClass: 'bg-emerald-700' },
  { id: 'invoice', label: 'Invoice', dotClass: 'bg-sky-700' },
  { id: 'id_kyc', label: 'ID & KYC', dotClass: 'bg-amber-600' },
  { id: 'personal', label: 'Personal', dotClass: 'bg-violet-700' },
];

export const SAMPLE_DOCUMENTS = [
  {
    id: 'sample_invoice',
    title: 'Commercial Invoice (Sample)',
    subtitle: 'Angled paper on oak desk',
    url: '/src/assets/images/sample_invoice_desk_1795882406728.jpg',
  },
  {
    id: 'sample_contract',
    title: 'Service Agreement (Sample)',
    subtitle: 'Legal sheet on dark slate',
    url: '/src/assets/images/sample_contract_slate_1795882407140.jpg',
  },
  {
    id: 'sample_notes',
    title: 'Q4 Strategy Notes (Sample)',
    subtitle: 'Handwritten notes & diagram',
    url: '/src/assets/images/sample_notes_notebook_1795882407498.jpg',
  },
] as const;

export const FILTER_OPTIONS: { id: DocumentFilter; label: string; summary: string }[] = [
  { id: 'original', label: 'Original', summary: 'Natural color after deskew' },
  { id: 'crisp_bw', label: 'Crisp B&W', summary: 'Adaptive ink & clean paper' },
  { id: 'high_contrast', label: 'High Contrast', summary: 'Brightened office scan' },
  { id: 'grayscale', label: 'Grayscale', summary: 'Balanced monochrome tones' },
];

export const PAGE_SIZE_OPTIONS: { id: PageSizePreset; label: string; dimensions: string }[] = [
  { id: 'A4', label: 'A4', dimensions: '210 × 297 mm' },
  { id: 'Letter', label: 'Letter', dimensions: '8.5 × 11 in' },
  { id: 'Auto', label: 'Auto / Fit', dimensions: 'Match scan ratio' },
];

export const MARGIN_OPTIONS: { id: MarginPreset; label: string; pt: number }[] = [
  { id: 'none', label: 'None (0 mm)', pt: 0 },
  { id: 'narrow', label: 'Narrow (8 mm)', pt: 22 },
  { id: 'standard', label: 'Standard (16 mm)', pt: 45 },
];

export const COMPRESSION_OPTIONS: {
  id: CompressionLevel;
  label: string;
  quality: number;
  maxDim: number;
  hint: string;
}[] = [
  { id: 'high', label: 'High Quality', quality: 0.92, maxDim: 2200, hint: 'Archival print clarity' },
  { id: 'balanced', label: 'Balanced', quality: 0.78, maxDim: 1650, hint: 'Recommended for office PDFs' },
  { id: 'compact', label: 'Compact', quality: 0.56, maxDim: 1200, hint: 'Smallest email attachment' },
];
