import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SeoService } from '../../services/seo.service';
import { SITE_URL, WHATSAPP_LINK } from '../../config/contact';
import { SITE_CONFIG } from '../../config/site-config';

const TRUST_CONTACT_TITLE = 'Contato, privacidade e política editorial | Natalia Ferreira';
const TRUST_CONTACT_DESCRIPTION =
  'Informações sobre contato inicial, privacidade, autoria e revisão do conteúdo profissional de Natalia Ferreira dos Santos, Psicóloga, CRP 12/19892.';

@Component({
  selector: 'app-trust-contact',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './trust-contact.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrustContactComponent implements OnInit, OnDestroy {
  private readonly seoService = inject(SeoService);
  readonly whatsappLink = WHATSAPP_LINK;

  ngOnInit(): void {
    const pageUrl = `${SITE_URL}/contato-e-privacidade`;
    this.seoService.updateMetaTags({
      title: TRUST_CONTACT_TITLE,
      description: TRUST_CONTACT_DESCRIPTION,
      keywords: 'contato psicóloga, privacidade, política editorial',
      url: pageUrl,
    });
    this.seoService.setStructuredData('trust-contact', {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'ContactPage',
          '@id': `${pageUrl}#webpage`,
          url: pageUrl,
          name: TRUST_CONTACT_TITLE,
          description: TRUST_CONTACT_DESCRIPTION,
          inLanguage: SITE_CONFIG.locale,
          isPartOf: { '@id': `${SITE_URL}/#website` },
          about: { '@id': `${SITE_URL}/#person` },
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Início', item: `${SITE_URL}/` },
            {
              '@type': 'ListItem',
              position: 2,
              name: 'Contato, privacidade e conteúdo',
              item: pageUrl,
            },
          ],
        },
      ],
    });
  }

  ngOnDestroy(): void {
    this.seoService.removeStructuredData('trust-contact');
  }
}
