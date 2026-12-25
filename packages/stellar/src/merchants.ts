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
    name: "Apotek Sehat",
    category: "health",
    settles: "usdc",
    address: "CCLYAHXFUHH2FQGZDZKHZDRX7G2DZ2R2C7G6L2BXLZR2GJS76OHIZMOW",
  },
  {
    name: "Warung Bu Sri",
    category: "food",
    settles: "usdc",
    address: "CC3Q7YGBHHZRJHH44XFVTUQ7FL6EV2SSZXJPB5UPKX73DKPH32Q3GKCV",
  },
  {
    name: "Toko Elektronik",
    category: "electro",
    settles: "usdc",
    address: "CA5QZZXO3EDNOYI6GX3ND6G3NQAHSC2YBZLCOC3MMBPWGSCY542LCTZR",
  },
  {
    name: "Toko Kantor",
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
    name: "Kopi Canggu",
    category: "food",
    settles: "xlm",
    address: "CCGYPPC5N7KFP5BU2X4THDSHREDY6L6LLHKREASNOFZBNQ5RGF627KBK",
  },
];
