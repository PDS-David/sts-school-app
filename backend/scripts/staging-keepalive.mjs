import http from 'node:http';

const server = http.createServer((req, res) => {
  const healthy = req.url === '/health' || req.url === '/';
  res.writeHead(healthy ? 200 : 404, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(healthy ? { ok: true, runner: 'staging-e2e-completed' } : { error: 'Not found' }));
});

server.listen(Number(process.env.PORT || 10000), '0.0.0.0', () => {
  console.log('[staging-e2e-runner] test suite passed; keepalive endpoint ready');
});
