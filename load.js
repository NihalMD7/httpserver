  import http from 'k6/http';
  import { check, sleep } from 'k6';
  import { Counter, Rate } from 'k6/metrics';

  const BASE = __ENV.BASE || 'http://127.0.0.1:8080';

  // 503 = semaphore shed load on purpose → not a failure
  http.setResponseCallback(http.expectedStatuses(200, 503));

  const rejected = new Counter('rejected_503');
  const notFound = new Counter('not_found_404');
  const otherErr = new Counter('other_error');
  const okRate   = new Rate('ok_rate');

  export const options = {
    scenarios: {
      ramp: {
        executor: 'ramping-vus',
        startVUs: 0,
        stages: [
          { duration: '10s', target: 20 },   // warm up
          { duration: '20s', target: 100 },  // push past semaphore limit
          { duration: '10s', target: 0 },    // cool down
        ],
        gracefulRampDown: '10s',
      },
    },
    thresholds: {
      'http_req_duration{type:fast}': ['p(95)<200', 'p(99)<500'],
      'http_req_duration{type:slow}': ['p(95)<3000'],
      'http_req_failed':              ['rate<0.05'],  // 200 + 503 count as ok
      'ok_rate':                      ['rate>0.95'],
      'not_found_404':                ['count==0'],   // /slow route must exist
    },
  };

  // runs once before load: stop early if /slow missing
  export function setup() {
    const res = http.get(`${BASE}/slow`, { timeout: '10s' });
    if (res.status === 404) {
      throw new Error('/slow returns 404 — add route to server first');
    }
  }

  export default function () {
    const slow = Math.random() < 0.2;               // 20% slow, 80% fast
    const url  = slow ? `${BASE}/slow` : `${BASE}/`;

    const res = http.get(url, {
      tags: { type: slow ? 'slow' : 'fast' },
      timeout: '10s',
    });

    if (res.status === 503)      rejected.add(1);
    else if (res.status === 404) notFound.add(1);
    else if (res.status !== 200) otherErr.add(1);   // 0 = timeout / conn refused

    okRate.add(check(res, {
      '200 or 503': (r) => r.status === 200 || r.status === 503,
    }));

    sleep(0.1);                                     // think time, no tight loop
  }
