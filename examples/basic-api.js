import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
    stages: [
        { duration: '30s', target: 10 },
        { duration: '1m', target: 10 },
        { duration: '20s', target: 0 },
    ],
    thresholds: {
        http_req_duration: ['p(95)<500'],
        http_req_failed: ['rate<0.01'],
    },
};

export default function () {
    const r = http.get('https://test-api.k6.io/public/crocodiles/', {
        tags: { type: 'api' },
    });
    check(r, { 'status is 200': (res) => res.status === 200 });
    sleep(1);
}
