import http from 'k6/http';
import { check, sleep, group } from 'k6';

export const options = {
    stages: [
        { duration: '1m', target: 20 },   // warm-up
        { duration: '3m', target: 100 },  // ramp-up
        { duration: '5m', target: 100 },  // steady
        { duration: '2m', target: 200 },  // spike
        { duration: '3m', target: 0 },    // cool-down
    ],
    thresholds: {
        'http_req_duration{type:api}': ['p(95)<400'],
        'http_req_duration{type:pages}': ['p(95)<1500'],
        'http_req_failed': ['rate<0.02'],
    },
};

const BASE = __ENV.BASE_URL || 'https://test-api.k6.io';

export default function () {
    group('api', () => {
        const r = http.get(`${BASE}/public/crocodiles/`, { tags: { type: 'api' } });
        check(r, { 'list 200': (x) => x.status === 200 });
    });

    group('pages', () => {
        const r = http.get(`${BASE}/`, { tags: { type: 'pages' } });
        check(r, { 'home 200': (x) => x.status === 200 });
    });

    sleep(Math.random() * 2 + 1);
}
