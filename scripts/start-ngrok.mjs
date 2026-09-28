import ngrok from '@ngrok/ngrok';
import fs from 'fs';

async function start() {
  try {
    const listener = await ngrok.forward({
      addr: 3000,
      authtoken: process.env.NGROK_AUTHTOKEN || undefined,
    });

    const url = listener.url();
    console.log(`NGROK_TUNNEL_URL=${url}`);
    fs.writeFileSync('scripts/.ngrok-url', url, 'utf8');
    console.log(`Tunnel established: ${url} -> http://localhost:3000`);

    process.stdin.resume();
  } catch (err) {
    console.error('Failed to start ngrok:', err.message);
    process.exit(1);
  }
}

start();
