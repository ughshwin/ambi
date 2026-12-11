import { createServer } from 'node:http';
import { handleStorefront } from './server.mjs';

const host = '127.0.0.1';
const requestedPort = process.env.AMBI_PREVIEW_PORT;
let port = Number(requestedPort || 4173);
const server = createServer(handleStorefront);

server.on('error', (error) => {
  if (error.code !== 'EADDRINUSE' || requestedPort || port >= 4182) {
    console.error('Could not start the ambi preview:', error.message);
    process.exitCode = 1;
    return;
  }
  port += 1;
  server.listen(port, host);
});

server.on('listening', () => {
  console.log('ambi private preview: http://' + host + ':' + server.address().port);
});

server.listen(port, host);
