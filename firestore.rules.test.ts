export const SECURITY_CASES = [
  { id: 'DD-01', path: '/site/release', op: 'update', expected: 'PERMISSION_DENIED' },
  { id: 'DD-02', path: '/site/content', op: 'update', expected: 'PERMISSION_DENIED' },
  { id: 'DD-03', path: '/site/release', op: 'update', expected: 'PERMISSION_DENIED' },
  { id: 'DD-04', path: '/site/release', op: 'update', expected: 'PERMISSION_DENIED' },
  { id: 'DD-05', path: '/site/release', op: 'update', expected: 'PERMISSION_DENIED' },
  { id: 'DD-06', path: '/site/content', op: 'update', expected: 'PERMISSION_DENIED' },
  { id: 'DD-07', path: '/site/shots', op: 'update', expected: 'PERMISSION_DENIED' },
  { id: 'DD-08', path: '/stats/downloads', op: 'get', expected: 'PERMISSION_DENIED' },
  { id: 'DD-09', path: '/stats/downloads', op: 'update', expected: 'PERMISSION_DENIED' },
  { id: 'DD-10', path: '/stats/downloads', op: 'update', expected: 'PERMISSION_DENIED' },
  { id: 'DD-11', path: '/site', op: 'list', expected: 'PERMISSION_DENIED' },
  { id: 'DD-12', path: '/site/bad$id', op: 'get', expected: 'PERMISSION_DENIED' },
];
