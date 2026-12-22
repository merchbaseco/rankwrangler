import type { FastifyInstance } from 'fastify';
import { runInteractive } from '@/db/index';

export const registerInteractiveRequests = (
    fastify: FastifyInstance,
    run: (work: () => void) => void = runInteractive
) => {
    fastify.addHook('onRequest', (request, _reply, done) => {
        if (isInteractivePath(request.url)) run(done);
        else done();
    });
};

const isInteractivePath = (url: string) => url.startsWith('/api/') || url.startsWith('/mcp');
