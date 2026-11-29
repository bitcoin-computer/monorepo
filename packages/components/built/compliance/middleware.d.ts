import { type BlockIndex } from './geo';
export type ComplianceRequest = {
    url?: string;
    headers: Record<string, string | string[] | undefined>;
    socket?: {
        remoteAddress?: string | null;
    };
};
export type ComplianceResponse = {
    statusCode: number;
    setHeader: (name: string, value: string) => void;
    end: (body?: string | Uint8Array) => void;
};
export declare function requestIp(req: ComplianceRequest): string;
export declare function createMiddleware(options: {
    geoblock: boolean;
    index: BlockIndex;
    datasetGz?: Uint8Array | null;
}): (req: ComplianceRequest, res: ComplianceResponse, next: () => void) => void;
