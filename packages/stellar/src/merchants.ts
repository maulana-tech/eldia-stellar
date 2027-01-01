/**
 * The demo merchants on the shared testnet registry, as `apps/stellar-demo/src/merchants.ts`
 * recorded them in `soroban/deployments/merchants.testnet.json`. A copy for the same reason as
 * `deployments.ts`, checked against the file by `test/parity.test.ts`.
 */
export type Merchant = {
  name: string;
  category: string;
  /** What the merchant receives. An `xlm` merchant is paid through `merchant_pay`. */
  settles: "usdc" | "xlm";
  address: string;
};

export const MERCHANTS: readonly Merchant[] = [
  {
    name: "Green Cross Pharmacy",
    category: "health",
    settles: "usdc",
    address: "CCLYAHXFUHH2FQGZDZKHZDRX7G2DZ2R2C7G6L2BXLZR2GJS76OHIZMOW",
  },
  {
    name: "Corner Grocery",
    category: "food",
    settles: "usdc",
    address: "CC3Q7YGBHHZRJHH44XFVTUQ7FL6EV2SSZXJPB5UPKX73DKPH32Q3GKCV",
  },
  {
    name: "Volt Electronics",
    category: "electro",
    settles: "usdc",
    address: "CA5QZZXO3EDNOYI6GX3ND6G3NQAHSC2YBZLCOC3MMBPWGSCY542LCTZR",
  },
  {
    name: "Desk & Paper",
    category: "office",
    settles: "usdc",
    address: "CCTFT44N77ZLKEA57TE5USEIKSGVMZ2ZXI43ZTO76PLS7HCSJLQMSGW5",
  },
  {
    name: "Data API",
    category: "software",
    settles: "usdc",
    address: "CDYU5T3PFMQ5XGAM7FWUKGS44Q5G6MMAZ3664FLD4CVKZBTCR5WTL5UV",
  },
  {
    name: "Ledger API",
    category: "software",
    settles: "usdc",
    address: "CBZDJKZPAKOJGB7S5X5DHDXOAO3XC7J6G4FA6C3Q6CZO37LSCMA3OVFT",
  },
  {
    name: "Account API",
    category: "software",
    settles: "usdc",
    address: "CBB5XNSW2HFLT3IDLY7MUZZLGQEZTDMPEYE5LEUGWCSSY4HOFQFDO2MC",
  },
  {
    name: "Harbor Coffee",
    category: "food",
    settles: "xlm",
    address: "CCGYPPC5N7KFP5BU2X4THDSHREDY6L6LLHKREASNOFZBNQ5RGF627KBK",
  },
];
