#!/usr/bin/env bash
# Deploys the shared contracts to a Stellar network and records their ids in
# soroban/deployments/<network>.json. No secret is written anywhere: the
# admin key lives in the stellar CLI's own keystore (~/.config/stellar).
#
#   soroban/deploy.sh                  # testnet
#   NETWORK=mainnet soroban/deploy.sh
#
# A fresh deploy has one account wasm. After uploading a new one over live accounts, pass the old
# hash as PREVIOUS_ACCOUNT_WASM so the API still treats the accounts opened before as card accounts.
#
# Shared contracts: the three verifiers, the merchant registry, the card policy
# and the recovery policy. Card accounts are one per owner, so only their wasm is uploaded
# here; apps/stellar-demo deploys one per persona from that hash.
set -euo pipefail

NETWORK="${NETWORK:-testnet}"
ADMIN="${ADMIN:-orbit-admin}"
case "$NETWORK" in
  testnet)
    USDC_ISSUER="${USDC_ISSUER:-GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5}"
    USDC_SAC="${USDC_SAC:-CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA}"
    # Soroswap's testnet EURC, a Soroban token: Circle's testnet EURC has no deep pool anywhere.
    EURC="${EURC:-CBQDUWBOHS7P4TZIJ3KUPUZQOWMKJC6CQPPFEONSV3BH4X27YVEXWNOT}" ;;
  mainnet)
    USDC_ISSUER="${USDC_ISSUER:-GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN}"
    USDC_SAC="${USDC_SAC:-CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75}"
    EURC="${EURC:-$(stellar contract id asset --network mainnet --asset "EURC:GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2")}" ;;
  *) echo "NETWORK must be testnet or mainnet" >&2; exit 1 ;;
esac

cd "$(dirname "$0")"
WASM=target/wasm32v1-none/release

if ! stellar keys address "$ADMIN" >/dev/null 2>&1; then
  if [ "$NETWORK" = testnet ]; then
    stellar keys generate "$ADMIN" --network testnet --fund
  else
    echo "No key named $ADMIN. Add one with: stellar keys add $ADMIN" >&2; exit 1
  fi
fi
ADMIN_ADDRESS="$(stellar keys address "$ADMIN")"

# The SAC must be the one this issuer's USDC actually has.
DERIVED="$(stellar contract id asset --network "$NETWORK" --asset "USDC:$USDC_ISSUER")"
if [ "$DERIVED" != "$USDC_SAC" ]; then
  echo "USDC SAC mismatch: issuer gives $DERIVED, config says $USDC_SAC" >&2; exit 1
fi

stellar contract build

deploy() { # name, then constructor args
  local name="$1"; shift
  stellar contract deploy --wasm "$WASM/$name.wasm" \
    --source-account "$ADMIN" --network "$NETWORK" --alias "$name" -- "$@"
}

ED25519="$(deploy verifier_ed25519)"
WEBAUTHN="$(deploy verifier_webauthn)"
SEP53="$(deploy verifier_sep53)"
REGISTRY="$(deploy merchant_registry --admin "$ADMIN_ADDRESS")"
# Soroswap's router (not ours). Testnet's from Soroswap's testnet.contracts.json.
ROUTER="${ROUTER:-CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD}"
MERCHANT_PAY="$(deploy merchant_pay --registry "$REGISTRY" --router "$ROUTER" --usdc "$USDC_SAC")"
POLICY="$(deploy card_policy --registry "$REGISTRY" --merchant_pay "$MERCHANT_PAY")"
RECOVERY="$(deploy recovery_policy)"
hash_of() { shasum -a 256 "$WASM/$1.wasm" | cut -c1-64; }
ACCOUNT_WASM="$(stellar contract upload --wasm "$WASM/card_account.wasm" \
  --source-account "$ADMIN" --network "$NETWORK")"

mkdir -p deployments
cat > "deployments/$NETWORK.json" <<EOF
{
  "network": "$NETWORK",
  "admin": "$ADMIN_ADDRESS",
  "usdc_issuer": "$USDC_ISSUER",
  "usdc_sac": "$USDC_SAC",
  "verifier_ed25519": "$ED25519",
  "verifier_webauthn": "$WEBAUTHN",
  "verifier_sep53": "$SEP53",
  "merchant_registry": "$REGISTRY",
  "card_policy": "$POLICY",
  "card_policy_previous": "${PREVIOUS_CARD_POLICY:-$POLICY}",
  "merchant_pay": "$MERCHANT_PAY",
  "recovery_policy": "$RECOVERY",
  "card_account_wasm": "$ACCOUNT_WASM",
  "card_account_wasm_previous": "${PREVIOUS_ACCOUNT_WASM:-$ACCOUNT_WASM}",
  "merchant_registry_wasm": "$(hash_of merchant_registry)",
  "card_policy_wasm": "$(hash_of card_policy)",
  "merchant_pay_wasm": "$(hash_of merchant_pay)",
  "recovery_policy_wasm": "$(hash_of recovery_policy)",
  "xlm_sac": "$(stellar contract id asset --network "$NETWORK" --asset native)",
  "eurc_sac": "$EURC",
  "soroswap_router": "$ROUTER",
  "soroswap_usdc_xlm_pair": "$(stellar contract invoke --network "$NETWORK" --source-account "$ADMIN" \
    --id "$ROUTER" --send=no -- router_pair_for --token_a "$USDC_SAC" \
    --token_b "$(stellar contract id asset --network "$NETWORK" --asset native)" | tr -d '"')"
}
EOF

echo
cat "deployments/$NETWORK.json"
echo
for id in "$ED25519" "$WEBAUTHN" "$REGISTRY" "$MERCHANT_PAY" "$POLICY" "$RECOVERY"; do
  echo "https://stellar.expert/explorer/$NETWORK/contract/$id"
done
