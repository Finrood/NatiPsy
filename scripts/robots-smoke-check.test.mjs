import test from 'node:test';
import assert from 'node:assert/strict';
import { validateRobots } from './robots-smoke-check.mjs';

test('accepts the repository crawler policy and canonical sitemap', () => {
  assert.doesNotThrow(() =>
    validateRobots(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /404',
        'Sitemap: https://psicologanataliaferreira.com/sitemap.xml',
      ].join('\n'),
    ),
  );
});

test('rejects an edge policy that omits the sitemap directive', () => {
  assert.throws(
    () => validateRobots('User-agent: *\nAllow: /\nDisallow: /404\n'),
    /exactly one Sitemap/,
  );
});

test('rejects duplicate canonical directives', () => {
  assert.throws(
    () =>
      validateRobots(
        [
          'User-agent: *',
          'Allow: /',
          'Disallow: /404',
          'Sitemap: https://psicologanataliaferreira.com/sitemap.xml',
          'Sitemap: https://psicologanataliaferreira.com/sitemap.xml',
        ].join('\n'),
      ),
    /exactly one Sitemap/,
  );
});

test('accepts edge policy with Cloudflare managed crawler directives', () => {
  assert.doesNotThrow(() =>
    validateRobots(
      [
        '# As a condition of accessing this website...',
        '# BEGIN Cloudflare Managed content',
        'User-agent: *',
        'Content-Signal: search=yes,ai-train=no,use=reference',
        'Allow: /',
        '',
        'User-agent: GPTBot',
        'Disallow: /',
        '# END Cloudflare Managed Content',
        '',
        'User-agent: *',
        'Allow: /',
        'Disallow: /404',
        '',
        'Sitemap: https://psicologanataliaferreira.com/sitemap.xml',
      ].join('\n'),
    ),
  );
});
