/** Page numbers are one-based positions in the original PDF, including covers. */
export interface PublicTextbookPdfPart {
  file: string;
  startPage: number;
  endPage: number;
  sha256: string;
}

export interface PublicTextbookPdf {
  pageCount: number;
  sourceSha256: string;
  parts: PublicTextbookPdfPart[];
}

export interface PublicTextbookIndex {
  version: 1;
  books: Record<string, PublicTextbookPdf>;
}
