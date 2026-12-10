/** Version of the public HTTP contract. A breaking change bumps this and the /v1 prefix together. */
export const CONTRACT_VERSION = "v1" as const;

export type ContractVersion = typeof CONTRACT_VERSION;

export type HealthResponse = {
  status: "ok";
  service: "api";
  contractVersion: ContractVersion;
};
