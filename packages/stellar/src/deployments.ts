/**
 * The shared testnet contracts, as `soroban/deploy.sh` recorded them.
 *
 * A copy, not an import of `soroban/deployments/testnet.json`, because the app's bundler will not
 * reach outside its own workspace for a JSON file. `test/parity.test.ts` reads that file and
 * fails if the two ever disagree, so a redeploy that forgets this file breaks a test rather than
 * a payment.
 */
export const TESTNET = {
  network: "testnet",
  admin: "GDS22OJXRVDVSDREX722LHWC6CTMDEQ3D7MB4HCTCZM3B76V4IOUIK3R",
  usdc_issuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
  usdc_sac: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
  verifier_ed25519: "CDCHSBYJU6CRPUJTIIDBET6QLWIVSJHLKQQ5MCJWZPQGYFO3BWPU2PV7",
  verifier_webauthn: "CAHJ7H7LO3JFKSQ2C2Y5C5A6GR2CAXGVGERGVDPYUMPUDI6IZTECX5PW",
  /** A Stellar wallet's own key, signing a message per SEP-53 (Freighter, xBull, ...). */
  verifier_sep53: "CBIMCRVIBVBD26DZBRANMLJMUJJIOBPKPAMZ5GD6MY2U2GJRYOL75KLJ",
  merchant_registry: "CAA2VNTUYZTB6OJSHZHYFYI767YNQXI3RK4M77SOKP6UKGQJSIKO5HAS",
  card_policy: "CCJUIQHFXA7EFWQO4XQTE6G62QMJGTZOQWSISOJJASCMXDMCQSUF3LHU",
  /**
   * The policy before `merchant_pay`. Cards issued under it keep it: a rule names its policy, so
   * the API reads each card from the policy on its own rule.
   */
  card_policy_previous: "CAUCTYBOXI7CUA23KH7RPIEXLTJW65URTWNHAH6L7O7ZA4CNDUKVKNWR",
  /** Pays a merchant in the asset it settles in, converting USDC on Soroswap in the same call. */
  merchant_pay: "CDD4O5C42BR4WA3EO6OQHHOTVQZT45PSLF2GPMEE2EFJ4D7YMKT27A4X",
  recovery_policy: "CD77TIDPACEVNWXGQAOSHWVWTRPQUBGXYRZ4YNQPVKSZBWJIQ2DIO3KD",
  card_account_wasm: "703cd78b761ae61e329fd149327c0ed5f2fbe5659c12624b886acc29a0d00766",
  /** Accounts opened before recovery existed run this. They still pay and hold cards. */
  card_account_wasm_previous: "ac39e530ddc238daebc6f18dda27261989553ffb8eb55d1096895b50a1a18282",
  merchant_registry_wasm: "1b46b487d45a6fc7f052ce0dcc0d3fc82b204251f0f281fd801760a6000f4e2c",
  card_policy_wasm: "89b24f35b44b9b0db98fc0ab6a71ddbe37bfa5a48f4e64a3d66d2dcd7cbf266b",
  merchant_pay_wasm: "737543e87466ce58da37bfb7168c7aa4d2ad2550e1b857218cd40f17d77dfaec",
  recovery_policy_wasm: "bdc34cab8a057809e31fc79b89c1a26eaf850ce85275814e32f08223d3a17cb9",
  /** Not ours: the native asset's contract, and Soroswap's router (its testnet.contracts.json). */
  xlm_sac: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
  /**
   * Soroswap's testnet EURC, a Soroban token (not a SAC) and the one with a deep pool on testnet:
   * Circle's testnet EURC has none anywhere. The owner can hold and send it; cards spend USDC.
   */
  eurc_sac: "CBQDUWBOHS7P4TZIJ3KUPUZQOWMKJC6CQPPFEONSV3BH4X27YVEXWNOT",
  soroswap_router: "CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD",
  /** The router's USDC/XLM pair (factory `get_pair`): where a conversion's USDC goes. */
  soroswap_usdc_xlm_pair: "CCBX3NZTCQLQFSPG7HBOKL4P2RVPOPVFHDNRTOSCCJWBTPL2GHEH7RQS",
  /** The XLM/EURC pair: EURC's one route, from Circle's USDC through XLM. */
  soroswap_xlm_eurc_pair: "CDRKRVJLWZNKB4W5GCJU27R6LVT2GD2WNYVUPBB2J3MXBEOHMB74WOX5",
  /**
   * Classic assets with a pool against Circle's USDC on Soroswap testnet (factory `get_pair`), read
   * from all 1,445 of its pairs as the deepest that pair with the USDC an account holds. Not ours.
   */
  aqua_sac: "CDNVQW44C3HALYNVQ4SOBXY5EWYTGVYXX6JPESOLQDABJI5FC5LTRRUE",
  gold_sac: "CAJNJZSY7M6Q2QPHM2SZWG5NE7DXPUOM3CJ7W6UX6N3XAV3I5GJAOVOY",
  ustry_sac: "CCUGMX7HX6CH6T4XNPALQ7HCVU37RLUNHAYNSAIALTPFHFQVIRIHALBC",
  soroswap_usdc_aqua_pair: "CARBQ6K22KZJUDM6RRDZHWES4BMOYATCVZQ3VDHD7QMI5XPY5VNFQPJF",
  soroswap_usdc_gold_pair: "CCTOGLAEB26TIHBPOBZ6YGDEDTCIVAKH6MRQAGZJPPFDGOOXGVXRF4RW",
  soroswap_usdc_ustry_pair: "CDBA6TSDRLM27GRIN6MMLKMBE5EFGCT4SIPZSHSRTW2G7UWLDJJ722EF",
  /** Reflector's testnet oracle of market prices in USD (14 decimals), XLM, EURC and USDC among them. Not ours. */
  reflector_market_oracle: "CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63",
} as const;

export type Deployments = { [K in keyof typeof TESTNET]: string };

export const NETWORK = {
  passphrase: "Test SDF Network ; September 2015",
  rpcUrl: "https://soroban-testnet.stellar.org",
  horizonUrl: "https://horizon-testnet.stellar.org",
  explorerTx: "https://stellar.expert/explorer/testnet/tx/",
  explorerContract: "https://stellar.expert/explorer/testnet/contract/",
} as const;
