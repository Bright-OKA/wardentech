import express from 'express';
export function createApp(checkDatabase) {
    const app = express();
    app.disable('x-powered-by');
    app.use((_, res, next) => {
        res.set({
            'X-Content-Type-Options': 'nosniff',
            'X-Frame-Options': 'DENY',
            'Referrer-Policy': 'no-referrer',
            'Permissions-Policy': 'camera=(self), geolocation=(self), microphone=()',
            'Cross-Origin-Resource-Policy': 'same-origin'
        });
        if (process.env.NODE_ENV === 'production')
            res.set('Strict-Transport-Security', 'max-age=31536000');
        next();
    });
    app.get('/health/live', (_, res) => {
        res.set('Cache-Control', 'no-store').json({ status: 'live' });
    });
    app.get('/health/ready', async (_, res) => {
        res.set('Cache-Control', 'no-store');
        try {
            await checkDatabase();
            res.json({ status: 'ready' });
        }
        catch {
            res.status(503).json({ status: 'unavailable' });
        }
    });
    return app;
}
