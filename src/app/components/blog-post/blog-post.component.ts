import {
  Component,
  OnInit,
  OnDestroy,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  ViewEncapsulation,
  PLATFORM_ID,
  SecurityContext,
  inject,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { BLOG_ERROR_MESSAGES, BlogService, BlogServiceError } from '../../services/blog.service';
import {
  BlogHeading,
  BlogPost,
  blogAbsoluteImageUrl,
  blogDateOnly,
  blogImageUrl,
  formatBlogDate,
} from '../../models/blog-post.model';
import { CommonModule, NgOptimizedImage, isPlatformBrowser } from '@angular/common';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import DOMPurify from 'dompurify';
import { SeoService } from '../../services/seo.service';
import { merge, Observable, of, Subject } from 'rxjs';
import { catchError, distinctUntilChanged, map, switchMap, takeUntil, tap } from 'rxjs/operators';
import { PERSON_NAME, PROFESSIONAL_NAME, SITE_URL } from '../../config/contact';

const BLOG_TITLE_SUFFIX = ' | Blog Natália Ferreira';

export function buildBlogPageTitle(editorialTitle: string, seoTitle?: string): string {
  const dedicatedTitle = seoTitle?.trim();
  if (dedicatedTitle) return dedicatedTitle.slice(0, 60);

  const baseTitle = editorialTitle.trim();
  if (baseTitle.toLowerCase().endsWith(BLOG_TITLE_SUFFIX.toLowerCase())) {
    return baseTitle.slice(0, 60);
  }

  const availableTitleLength = 60 - BLOG_TITLE_SUFFIX.length;
  if (baseTitle.length <= availableTitleLength) return `${baseTitle}${BLOG_TITLE_SUFFIX}`;
  return `${baseTitle.slice(0, availableTitleLength - 1).trimEnd()}…${BLOG_TITLE_SUFFIX}`;
}

@Component({
  selector: 'app-blog-post',
  standalone: true,
  imports: [CommonModule, RouterLink, NgOptimizedImage],
  templateUrl: './blog-post.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  styleUrls: ['./blog-post.component.css'],
})
export class BlogPostComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly blogService = inject(BlogService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly seoService = inject(SeoService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  post: BlogPost | null = null;
  relatedPosts: BlogPost[] = [];
  loading = true;
  error: string | null = null;
  retryable = false;
  safeContent: SafeHtml | string | null = null;
  private currentSlug: string | null = null;

  get tocGroups(): { heading: BlogHeading; children: BlogHeading[] }[] {
    const groups: { heading: BlogHeading; children: BlogHeading[] }[] = [];
    for (const heading of this.post?.headings ?? []) {
      if (heading.level === 2 || !groups.length) {
        groups.push({ heading, children: [] });
      } else {
        groups[groups.length - 1].children.push(heading);
      }
    }
    return groups;
  }

  private readonly destroy$ = new Subject<void>();
  private readonly retry$ = new Subject<string>();
  private fragmentObserver: MutationObserver | null = null;
  private readonly onHashChange = () => this.resolveFragment();
  protected readonly imageUrl = blogImageUrl;
  protected readonly dateOnly = blogDateOnly;
  protected readonly formatDate = formatBlogDate;

  ngOnInit(): void {
    const routeSlug$ = this.route.paramMap.pipe(
      map((params) => params.get('slug')),
      distinctUntilChanged(),
      tap((slug) => (this.currentSlug = slug)),
    );

    if (this.isBrowser) window.addEventListener('hashchange', this.onHashChange);
    this.route.fragment.pipe(distinctUntilChanged(), takeUntil(this.destroy$)).subscribe(() => {
      if (this.isBrowser) setTimeout(() => this.resolveFragment(), 0);
    });
    merge(routeSlug$, this.retry$)
      .pipe(
        tap((slug) => {
          this.currentSlug = slug;
          this.loading = true;
          this.error = null;
          this.retryable = false;
          this.seoService.removeStructuredData('blog-post');
          this.post = null;
          this.safeContent = null;
          this.relatedPosts = [];
          this.fragmentObserver?.disconnect();
          this.cdr.markForCheck();
        }),
        switchMap((slug) =>
          slug
            ? this.loadPostState(slug)
            : of({
                post: null,
                relatedPosts: [],
                error: new BlogServiceError('not-found', 'read post URL'),
              }),
        ),
        takeUntil(this.destroy$),
      )
      .subscribe((state) => {
        this.loading = false;
        this.post = state.post ? this.normalizePost(state.post) : null;
        this.relatedPosts = state.relatedPosts;
        this.safeContent = this.post
          ? this.toSafeHtml(this.post.content as string, this.post.headings)
          : null;

        if (this.post) {
          this.updateMetaAndStructuredData(this.post);
          this.resolveFragment();
        } else {
          this.handleErrorState(state.error);
        }
        this.cdr.markForCheck();
      });
  }

  private normalizePost(post: BlogPost): BlogPost {
    return {
      ...post,
      categories: post.categories ?? [],
      tags: post.tags ?? [],
      categoryDetails: post.categoryDetails ?? [],
    };
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.retry$.complete();
    this.fragmentObserver?.disconnect();
    if (this.isBrowser) window.removeEventListener('hashchange', this.onHashChange);
    this.seoService.removeStructuredData('blog-post');
  }

  private loadPostState(slug: string): Observable<{
    post: BlogPost | null;
    relatedPosts: BlogPost[];
    error: BlogServiceError | null;
  }> {
    return this.blogService.getPostBySlug(slug).pipe(
      switchMap((post) =>
        post
          ? this.blogService.getRelatedPosts(slug, post.categories, 3).pipe(
              map((relatedPosts) => ({ post, relatedPosts, error: null })),
              catchError(() => of({ post, relatedPosts: [], error: null })),
            )
          : of({
              post: null,
              relatedPosts: [],
              error: new BlogServiceError('not-found', `load post ${slug}`),
            }),
      ),
      catchError((error) =>
        of({
          post: null,
          relatedPosts: [],
          error:
            error instanceof BlogServiceError
              ? error
              : new BlogServiceError('invalid-content', `load post ${slug}`, { cause: error }),
        }),
      ),
    );
  }

  private resolveFragment(): void {
    if (!this.isBrowser || !window.location.hash) return;

    this.fragmentObserver?.disconnect();
    const targetId = decodeURIComponent(window.location.hash.slice(1));
    const article = document.querySelector('article');
    if (!article) return;

    const scrollToTarget = () => {
      const target = document.getElementById(targetId);
      if (!target) return;

      this.fragmentObserver?.disconnect();
      target.scrollIntoView({ behavior: 'auto', block: 'start' });
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    };

    this.fragmentObserver = new MutationObserver(scrollToTarget);
    this.fragmentObserver.observe(article, { childList: true, subtree: true });
    scrollToTarget();
  }

  loadRelatedPosts(slug: string, categories?: string[]): void {
    this.blogService
      .getRelatedPosts(slug, categories, 3)
      .pipe(takeUntil(this.destroy$))
      .subscribe((posts) => {
        this.relatedPosts = posts;
        this.cdr.detectChanges();
      });
  }

  /**
   * Sanitize rendered Markdown HTML before binding it to the view.
   * `marked` passes raw HTML straight through, so its output must be
   * cleaned before bypassing Angular's built-in sanitizer. DOMPurify needs
   * a DOM and therefore only runs in the browser. On the server, Angular's
   * sanitizer removes heading IDs; restore only the generator's safe slug IDs
   * after sanitization so static fragment URLs work before hydration.
   */
  toSafeHtml(html: string, headings: BlogHeading[] = []): SafeHtml {
    if (this.isBrowser) {
      return this.sanitizer.bypassSecurityTrustHtml(DOMPurify.sanitize(html));
    }
    const sanitized = this.sanitizer.sanitize(SecurityContext.HTML, html) ?? '';
    let headingIndex = 0;
    const withHeadingIds = sanitized.replace(/<h([23])\b([^>]*)>/gi, (opening, level: string) => {
      const heading = headings[headingIndex++];
      if (heading?.level !== Number(level) || !/^[a-z0-9][a-z0-9-]*$/.test(heading.id)) {
        return opening;
      }
      if (/\bid\s*=/.test(opening)) return opening;
      return `${opening.slice(0, -1)} id="${heading.id}">`;
    });
    return this.sanitizer.bypassSecurityTrustHtml(withHeadingIds);
  }

  handleErrorState(error: unknown): void {
    const blogError =
      error instanceof BlogServiceError
        ? error
        : new BlogServiceError('invalid-content', 'render post error', { cause: error });
    this.error = BLOG_ERROR_MESSAGES[blogError.kind];
    this.retryable = blogError.kind !== 'not-found';
    this.post = null;
    this.safeContent = null;
    this.loading = false;
    this.seoService.updateMetaTags({
      title: `Erro | Psicóloga ${PERSON_NAME}`,
      description: 'Página não encontrada ou erro ao carregar o artigo.',
      url: `${SITE_URL}/404`,
      robots: 'noindex',
    });
    this.cdr.detectChanges();
  }

  retryPost(): void {
    if (this.currentSlug && !this.loading) {
      this.retry$.next(this.currentSlug);
    }
  }

  updateMetaAndStructuredData(post: BlogPost): void {
    const imageUrl = blogAbsoluteImageUrl(post.image);
    const pageTitle = buildBlogPageTitle(post.title, post.seoTitle);
    const seoDescription = post.seoDescription || post.description;

    this.seoService.updateMetaTags({
      title: pageTitle,
      description: seoDescription,
      socialTitle: post.socialTitle || post.seoTitle || post.title,
      socialDescription: post.socialDescription || post.seoDescription || post.description,
      keywords:
        [...(post.categories ?? []), ...(post.tags ?? [])].join(', ') +
        ', psicologia, terapia, natalia ferreira',
      image: imageUrl,
      imageWidth: post.imageWidth,
      imageHeight: post.imageHeight,
      imageType: post.image ? 'image/webp' : undefined,
      imageAlt: post.title,
      url: `${SITE_URL}/blog/${post.slug}`,
      type: 'article',
      publishedTime: post.date ? post.date.toISOString() : undefined,
      author: post.author?.name || PERSON_NAME,
      tags: [...(post.categories ?? []), ...(post.tags ?? [])],
    });

    this.seoService.setStructuredData('blog-post', {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'BlogPosting',
          headline: post.title,
          name: post.title,
          description: seoDescription,
          image: imageUrl,
          datePublished: post.date.toISOString(),
          author: {
            '@type': 'Person',
            '@id': `${SITE_URL}/#person`,
            name: post.author?.name || PERSON_NAME,
            url: `${SITE_URL}/`,
          },
          publisher: {
            '@type': 'Organization',
            '@id': `${SITE_URL}/#organization`,
            name: PROFESSIONAL_NAME,
            url: `${SITE_URL}/`,
            logo: {
              '@type': 'ImageObject',
              url: `${SITE_URL}/assets/logo.png`,
            },
          },
          url: `${SITE_URL}/blog/${post.slug}`,
          mainEntityOfPage: {
            '@type': 'WebPage',
            '@id': `${SITE_URL}/blog/${post.slug}`,
          },
          keywords: [...(post.categories ?? []), ...(post.tags ?? [])].join(', '),
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Início', item: SITE_URL },
            { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_URL}/blog` },
            {
              '@type': 'ListItem',
              position: 3,
              name: post.title,
              item: `${SITE_URL}/blog/${post.slug}`,
            },
          ],
        },
      ],
    });
  }
}
