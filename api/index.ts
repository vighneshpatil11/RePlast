import { createApiApp } from '../server/app.ts';

// Disable Vercel's built-in body parser so Multer can handle
// multipart/form-data requests (image and audio uploads) correctly.
export const config = {
  api: {
    bodyParser: false,
    sizeLimit: '10mb',
  },
};

const app = createApiApp();

export default app;
