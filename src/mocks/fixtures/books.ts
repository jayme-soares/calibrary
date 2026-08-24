import type { Book, BookDetail, ReadingStatus } from '../../services/calibre/types';
import type { CatalogPage } from '../../services/calibre/ICalibreClient';

const AUTHORS = [
  'Ursula K. Le Guin',
  'Isaac Asimov',
  'Jane Austen',
  'Machado de Assis',
  'Octavia Butler',
  'Jorge Luis Borges',
  'Clarice Lispector',
  'Frank Herbert',
  'Virginia Woolf',
  'Guimarães Rosa',
];

const TITLES = [
  'The Left Hand of Darkness',
  'Foundation',
  'Pride and Prejudice',
  'Dom Casmurro',
  'Kindred',
  'Ficciones',
  'A Hora da Estrela',
  'Dune',
  'Mrs Dalloway',
  'Grande Sertão: Veredas',
  'The Dispossessed',
  'I, Robot',
  'Emma',
  'Quincas Borba',
  'Parable of the Sower',
  'The Aleph',
  'Água Viva',
  'Children of Dune',
  'To the Lighthouse',
  'Sagarana',
];

const SERIES = ['Hainish Cycle', 'Foundation Series', 'Dune Chronicles', undefined, undefined];

const STATUSES: ReadingStatus[] = ['unread', 'reading', 'read'];

function coverPlaceholder(seed: number): string {
  // Small inline-friendly SVG placeholder cover, unique per book via seeded color.
  const hue = (seed * 47) % 360;
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='240' height='360'><rect width='240' height='360' fill='hsl(${hue},35%,55%)'/></svg>`;
  return `data:image/svg+xml;base64,${btoa(svg)}`;
}

function makeBook(i: number): Book {
  const title = TITLES[i % TITLES.length];
  const author = AUTHORS[i % AUTHORS.length];
  const series = SERIES[i % SERIES.length];
  const formats = i % 3 === 0 ? (['epub', 'pdf'] as const) : i % 3 === 1 ? (['epub'] as const) : (['pdf'] as const);
  return {
    id: String(i + 1),
    title: `${title}${i >= TITLES.length ? ` (Vol. ${Math.floor(i / TITLES.length) + 1})` : ''}`,
    authors: [author],
    series,
    seriesIndex: series ? (i % 5) + 1 : undefined,
    rating: (i % 5) + 1,
    coverUrl: coverPlaceholder(i),
    formats: [...formats],
    tags: series ? [series] : [],
    readingStatus: STATUSES[i % STATUSES.length],
  };
}

export const FIXTURE_BOOKS: Book[] = Array.from({ length: 54 }, (_, i) => makeBook(i));

const CATALOG_PREFIX = 'mock-catalog:';

/**
 * Synthesizes an Explore-screen catalog tree (Authors/Series/Categories →
 * drill down → filtered books) purely from FIXTURE_BOOKS, so the "Explore"
 * feature (see ExplorePage/ICalibreClient.getCatalog) is fully testable in
 * mock mode without a real Calibre Web server's OPDS navigation feeds. Used
 * by both mocks/handlers.ts (MSW) and mocks/axiosFallbackAdapter.ts — see
 * that file's comment on why routing is duplicated but fixture data isn't.
 */
export function buildCatalogPage(href?: string): CatalogPage {
  const nav = (title: string, key: string) => ({ title, href: `${CATALOG_PREFIX}${key}` });

  if (!href) {
    return {
      navigation: [
        nav('Authors', 'authors'),
        nav('Series', 'series'),
        nav('Categories', 'categories'),
      ],
      books: null,
    };
  }

  const rest = href.startsWith(CATALOG_PREFIX) ? href.slice(CATALOG_PREFIX.length) : '';
  const [section, encodedValue] = rest.split(':');
  const value = encodedValue ? decodeURIComponent(encodedValue) : undefined;

  if (!value) {
    // Top-of-section: list distinct values as navigation entries.
    let values: string[] = [];
    if (section === 'authors') values = [...new Set(FIXTURE_BOOKS.flatMap((b) => b.authors))];
    else if (section === 'series')
      values = [...new Set(FIXTURE_BOOKS.map((b) => b.series).filter((s): s is string => !!s))];
    else if (section === 'categories')
      values = [...new Set(FIXTURE_BOOKS.flatMap((b) => b.tags ?? []))];

    return {
      navigation: values
        .sort((a, b) => a.localeCompare(b))
        .map((v) => nav(v, `${section}:${encodeURIComponent(v)}`)),
      books: null,
    };
  }

  // Leaf: filter books matching the drilled-down value.
  let items: Book[] = [];
  if (section === 'authors') items = FIXTURE_BOOKS.filter((b) => b.authors.includes(value));
  else if (section === 'series') items = FIXTURE_BOOKS.filter((b) => b.series === value);
  else if (section === 'categories')
    items = FIXTURE_BOOKS.filter((b) => (b.tags ?? []).includes(value));

  return { navigation: [], books: { items, nextPageParam: null } };
}

export function getFixtureBookDetail(id: string): BookDetail | undefined {
  const book = FIXTURE_BOOKS.find((b) => b.id === id);
  if (!book) return undefined;
  return {
    ...book,
    synopsis:
      'A placeholder synopsis for local development against the mocked Calibre Web API. ' +
      'Replace this content once the app is pointed at a real, self-hosted Calibre Web instance.',
    publishedDate: `${1950 + (Number(id) % 70)}-01-01`,
    language: 'en',
    sizeBytes: {
      epub: book.formats.includes('epub') ? 800_000 + Number(id) * 15_000 : undefined,
      pdf: book.formats.includes('pdf') ? 2_500_000 + Number(id) * 40_000 : undefined,
    },
  };
}
