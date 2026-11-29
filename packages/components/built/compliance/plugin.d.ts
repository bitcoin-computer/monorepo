import { envFlag } from './flags';
import { createMiddleware } from './middleware';
export { envFlag };
type MiddlewareServer = {
    middlewares: {
        use: (fn: ReturnType<typeof createMiddleware>) => void;
    };
};
export declare function createCompliancePlugin(options: {
    geoblock: boolean;
    datasetPath: string;
}): Promise<{
    name: string;
    configureServer(server: MiddlewareServer): void;
    configurePreviewServer(server: MiddlewareServer): void;
    generateBundle(this: {
        emitFile: (file: {
            type: "asset";
            fileName: string;
            source: Uint8Array;
        }) => void;
    }): void;
}>;
