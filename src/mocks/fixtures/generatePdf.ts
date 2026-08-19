import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

/**
 * Builds a minimal, valid, original-text multi-page PDF in memory so the
 * mock download endpoint has real content for pdf.js to render. Text is
 * generic placeholder prose written for this purpose.
 */
export async function generateMockPdf(title: string, author: string): Promise<Blob> {
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  doc.setAuthor(author);
  const font = await doc.embedFont(StandardFonts.Helvetica);

  const pageCount = 8;
  for (let i = 1; i <= pageCount; i++) {
    const page = doc.addPage([432, 648]); // ~6x9in, paperback-ish
    const { height } = page.getSize();
    page.drawText(i === 1 ? title : `Page ${i}`, {
      x: 48,
      y: height - 72,
      size: i === 1 ? 20 : 14,
      font,
      color: rgb(0.1, 0.1, 0.1),
    });
    if (i === 1) {
      page.drawText(`by ${author}`, { x: 48, y: height - 100, size: 12, font });
    }
    const body =
      `This is placeholder reading content generated locally for development ` +
      `against the mocked Calibre Web API (page ${i} of ${pageCount}). It exists ` +
      `so the PDF reader has real fixed-layout content to render, paginate, and ` +
      `apply the night-mode canvas filter to.`;
    wrapText(body, 44).forEach((line, idx) => {
      page.drawText(line, { x: 48, y: height - 140 - idx * 18, size: 11, font });
    });
  }

  const bytes = await doc.save();
  // pdf-lib's Uint8Array<ArrayBufferLike> doesn't structurally satisfy DOM's
  // stricter BlobPart typing (ArrayBuffer vs ArrayBufferLike) under current
  // TS lib defs, even though it's a perfectly valid BlobPart at runtime.
  return new Blob([bytes as BlobPart], { type: 'application/pdf' });
}

function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if ((current + ' ' + word).trim().length > maxChars) {
      lines.push(current.trim());
      current = word;
    } else {
      current += ' ' + word;
    }
  }
  if (current.trim()) lines.push(current.trim());
  return lines;
}
