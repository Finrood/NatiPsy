import { homepageStructuredData } from './home.component';

describe('homepage structured data', () => {
  it('uses linked entities without inventing location or credential types', () => {
    const graph = homepageStructuredData()['@graph'];
    const service = graph.find((entity) => entity['@type'] === 'Service')!;
    const person = graph.find((entity) => entity['@type'] === 'Person')!;
    const organization = graph.find((entity) => entity['@type'] === 'Organization')!;

    expect(graph.map((entity) => entity['@id'])).toEqual([
      'https://psicologanataliaferreira.com/#website',
      'https://psicologanataliaferreira.com/#webpage',
      'https://psicologanataliaferreira.com/#person',
      'https://psicologanataliaferreira.com/#organization',
      'https://psicologanataliaferreira.com/#service',
    ]);
    expect(person).toMatchObject({
      alternateName: 'Natalia Ferreira dos Santos',
      description: expect.stringContaining('CRP 12/19892'),
      sameAs: ['https://www.instagram.com/curacriativa/'],
    });
    expect(organization).toMatchObject({
      url: 'https://psicologanataliaferreira.com/',
      description: expect.stringContaining('CRP 12/19892'),
      founder: { '@id': 'https://psicologanataliaferreira.com/#person' },
      sameAs: ['https://www.instagram.com/curacriativa/'],
      logo: {
        '@type': 'ImageObject',
        url: 'https://psicologanataliaferreira.com/assets/logo.png',
      },
    });
    expect(service).not.toHaveProperty('address');
    expect(service).not.toHaveProperty('geo');
    expect(person).not.toHaveProperty('hasCredential');
    expect(service).not.toHaveProperty('serviceUrl');
    expect(service).not.toHaveProperty('availableChannel');
    expect(service).not.toHaveProperty('serviceLocation');
  });
});
