import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SITE_URL } from '../../config/contact';
import { TrustContactComponent } from './trust-contact.component';

describe('TrustContactComponent', () => {
  it('emits ContactPage and BreadcrumbList JSON-LD and cleans it up on destroy', async () => {
    await TestBed.configureTestingModule({
      imports: [TrustContactComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(TrustContactComponent);
    fixture.detectChanges();

    const script = document.getElementById('json-ld-trust-contact') as HTMLScriptElement | null;
    expect(script).not.toBeNull();
    const graph = JSON.parse(script!.text)['@graph'] as Record<string, unknown>[];
    expect(graph.map((node) => node['@type'])).toEqual(['ContactPage', 'BreadcrumbList']);
    expect(graph[0]).toMatchObject({
      url: `${SITE_URL}/contato-e-privacidade`,
      inLanguage: 'pt-BR',
      isPartOf: { '@id': `${SITE_URL}/#website` },
      about: { '@id': `${SITE_URL}/#person` },
    });
    expect(graph[1]['itemListElement']).toEqual([
      { '@type': 'ListItem', position: 1, name: 'Início', item: `${SITE_URL}/` },
      {
        '@type': 'ListItem',
        position: 2,
        name: 'Contato, privacidade e conteúdo',
        item: `${SITE_URL}/contato-e-privacidade`,
      },
    ]);

    fixture.destroy();
    expect(document.getElementById('json-ld-trust-contact')).toBeNull();
  });
});
