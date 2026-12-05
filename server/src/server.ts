import 'dotenv/config';

import app from './app.js';

if (!process.env.JWT_SECRET?.trim()) {
  console.error('Fatal: JWT_SECRET environment variable is required');
  process.exit(1);
}

const PORT = Number(process.env.PORT) || 5010;

app.listen(PORT, () => {
  console.log(`Zigma-Alpha IMS API running on http://localhost:${PORT}`);
  console.log(`REST API:     http://localhost:${PORT}/api/v1`);
  console.log(`Swagger UI:   http://localhost:${PORT}/api-docs`);
  console.log(`Health:       http://localhost:${PORT}/health`);
});
