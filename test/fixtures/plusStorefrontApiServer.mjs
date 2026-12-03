import { createServer } from 'node:http';
import { createPlusStorefrontPayload } from './plusStorefrontPayload.js';

const host = '127.0.0.1';
const port = Number(process.env.PLUS_FIXTURE_API_PORT || 4184);
const payload = JSON.stringify(createPlusStorefrontPayload());

const server = createServer((request, response) => {
  if (request.method !== 'GET') {
    response.writeHead(405, { Allow: 'GET' }).end();
    return;
  }
  if (request.url?.startsWith('/api/storefront/content')) {
    if (request.headers['x-company-id'] !== 'kids-velvet' || request.headers['x-site-id'] !== 'kids-velvet-storefront') {
      response.writeHead(403).end('Wrong storefront context');
      return;
    }
    response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(payload);
    return;
  }
  response.writeHead(404).end('Not found');
});

server.listen(port, host, () => console.log(`PLUS fixture API ready at http://${host}:${port} (GET only)`));
