export declare function publishDateFromXml(xml: string): string | null;
/**
 * Runs the vendored parser. LTC must be present. A ticker the file does not
 * define is stored as an empty set so one unused asset does not block refresh.
 */
export declare function parseSanctionedAddresses(xmlPath: string, assets?: readonly string[]): Record<string, string[]>;
