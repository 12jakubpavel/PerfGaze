import { browser } from 'k6/browser';
import { check } from 'k6';

export const options = {
    scenarios: {
        ui: {
            executor: 'shared-iterations',
            vus: 2,
            iterations: 10,
            options: {
                browser: { type: 'chromium' },
            },
        },
    },
    thresholds: {
        browser_web_vital_lcp: ['p(95)<2500'],
        browser_web_vital_cls: ['p(95)<0.1'],
    },
};

export default async function () {
    const page = await browser.newPage();
    try {
        await page.goto('https://test.k6.io/', { waitUntil: 'networkidle' });
        const title = await page.title();
        check(page, { 'has title': () => title.length > 0 });
    } finally {
        await page.close();
    }
}
