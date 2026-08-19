import JSZip from 'jszip';

/**
 * Builds a minimal, valid, original-text EPUB in memory so the mock
 * download endpoint has real content for Epub.js to render — not just
 * metadata. Text is generic placeholder prose we wrote for this purpose
 * (not reproduced from any copyrighted source).
 */
export async function generateMockEpub(title: string, author: string): Promise<Blob> {
  const zip = new JSZip();

  // The mimetype file MUST be the first entry and stored uncompressed.
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });

  zip.file(
    'META-INF/container.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`
  );

  const chapters = Array.from({ length: 6 }, (_, i) => i + 1);

  const chapterParagraphs = (chapterNum: number) =>
    Array.from({ length: 8 }, (_, p) =>
      `<p>Chapter ${chapterNum}, paragraph ${p + 1}. This is placeholder reading content ` +
        `generated locally for development against the mocked Calibre Web API. It exists ` +
        `purely so the EPUB reader has enough real, reflowable text to exercise pagination, ` +
        `font-size changes, and theme switching end to end.</p>`
    ).join('\n');

  chapters.forEach((n) => {
    zip.file(
      `OEBPS/chapter${n}.xhtml`,
      `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml">
<head><title>Chapter ${n}</title></head>
<body>
  <h1>Chapter ${n}</h1>
  ${chapterParagraphs(n)}
</body>
</html>`
    );
  });

  const manifestItems = chapters
    .map((n) => `<item id="chapter${n}" href="chapter${n}.xhtml" media-type="application/xhtml+xml"/>`)
    .join('\n    ');
  const spineItems = chapters.map((n) => `<itemref idref="chapter${n}"/>`).join('\n    ');

  zip.file(
    'OEBPS/content.opf',
    `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="BookId" version="2.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>${title}</dc:title>
    <dc:creator>${author}</dc:creator>
    <dc:identifier id="BookId">mock-${encodeURIComponent(title)}</dc:identifier>
    <dc:language>en</dc:language>
  </metadata>
  <manifest>
    ${manifestItems}
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
  </manifest>
  <spine toc="ncx">
    ${spineItems}
  </spine>
</package>`
  );

  const navPoints = chapters
    .map(
      (n, idx) => `<navPoint id="navpoint-${n}" playOrder="${idx + 1}">
      <navLabel><text>Chapter ${n}</text></navLabel>
      <content src="chapter${n}.xhtml"/>
    </navPoint>`
    )
    .join('\n    ');

  zip.file(
    'OEBPS/toc.ncx',
    `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head>
    <meta name="dtb:uid" content="mock-${encodeURIComponent(title)}"/>
  </head>
  <docTitle><text>${title}</text></docTitle>
  <navMap>
    ${navPoints}
  </navMap>
</ncx>`
  );

  return zip.generateAsync({ type: 'blob', mimeType: 'application/epub+zip' });
}
