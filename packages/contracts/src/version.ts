/** Version of the public HTTP contract. A breaking change bumps this and the /v1 prefix together. */
export const CONTRACT_VERSION = "v1" as const;

export type ContractVersion = typeof CONTRACT_VERSION;

/** Version of the generated OpenAPI document (semantic, independent of the URL prefix). */
export const CONTRACT_DOC_VERSION = "1.0.0" as const;
