const curatedSlugs = ['baby', 'kids', 'play', 'build', 'learn', 'create', 'games', 'move', 'collect', 'plush', 'books', 'muslim'];
export const offlinePosterSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 360"><rect width="800" height="360" fill="#563c89"/><text x="48" y="190" fill="white" font-size="72" font-family="Arial">VELVET PLUS</text></svg>';

export function createPlusStorefrontPayload() {
  return {
    site: { id: 'kids-velvet-storefront', companyId: 'kids-velvet', name: 'VELVET' },
    brands: [
      {
        id: 'b7e2379e-de41-43c7-bab7-33580901e4f1', slug: 'plus', active: true, sortOrder: 0,
        name: { en: 'VELVET PLUS', ar: 'VELVET PLUS' },
        heroPoster: 'https://api-staging.igroup.website/uploads/kids-velvet/whatsapp-image-2026-10-24-at-1-34-56-pm-2-1796284222737-cz8x9k.jpg',
        logoUrl: '', heroVideo: '', menuImage: '', headerImage: '',
      },
      ...curatedSlugs.map((slug, index) => ({
        id: `brand-${slug}`, slug, active: true, sortOrder: (index + 1) * 10,
        name: { en: `VELVET ${slug.toUpperCase()}`, ar: `فيلفت ${slug}` },
      })),
    ],
    categories: [],
    products: [],
    media: [],
  };
}
