//! A Blend V2 pool as short of cash as Mainnet's was on Dec 24, 2026: one account has borrowed nearly everything. The
//! pool and the fee vault run the code that is on Mainnet. Also used by contracts/save-desk.
#![allow(dead_code)]
use seat_swap::{SeatSwap, SeatSwapClient};
use soroban_sdk::{
    contract, contractimpl, contracttype,
    testutils::{Address as _, Ledger},
    token::{StellarAssetClient, TokenClient},
    vec, Address, Env, String, Symbol, Vec,
};

pub mod pool {
    soroban_sdk::contractimport!(
        file = "../blend-wasm/pool_v2.0.0.wasm",
        sha256 = "a41fc53d6753b6c04eb15b021c55052366a4c8e0e21bc72700f461264ec1350e"
    );
}

pub mod fee_vault {
    soroban_sdk::contractimport!(
        file = "../blend-wasm/fee_vault_mainnet.wasm",
        sha256 = "24fd221dfdc1f29a69eb7840f0ef7c6b91addd7503b46893560b5a2b56f6c765"
    );
}

pub const U: i128 = 10_000_000;

// ---------- what the pool needs around it ----------
#[contracttype]
pub struct PoolBackstopData {
    pub blnd: i128,
    pub q4w_pct: i128,
    pub shares: i128,
    pub token_spot_price: i128,
    pub tokens: i128,
    pub usdc: i128,
}
#[contract]
pub struct Backstop;
#[contractimpl]
impl Backstop {
    pub fn pool_data(_env: Env, _pool: Address) -> PoolBackstopData {
        PoolBackstopData { blnd: 500_000 * U, q4w_pct: 0, shares: 1, token_spot_price: U, tokens: 1, usdc: 500_000 * U }
    }
}
#[contracttype]
pub enum Asset {
    Stellar(Address),
    Other(Symbol),
}
#[contracttype]
pub struct PriceData {
    pub price: i128,
    pub timestamp: u64,
}
#[contract]
pub struct Oracle;
#[contractimpl]
impl Oracle {
    pub fn decimals(_env: Env) -> u32 {
        7
    }
    pub fn lastprice(env: Env, _asset: Asset) -> Option<PriceData> {
        Some(PriceData { price: U, timestamp: env.ledger().timestamp() })
    }
}

// ---------- vaults over the pool ----------
#[contracttype]
enum K {
    Of(Address),
}
/// Share token priced at 1.05, readable both ways vaults on Mainnet do it.
#[contract]
pub struct ShareVault;
#[contractimpl]
impl ShareVault {
    pub fn mint(env: Env, to: Address, amount: i128) {
        env.storage().persistent().set(&K::Of(to), &amount);
    }
    pub fn balance(env: Env, id: Address) -> i128 {
        env.storage().persistent().get(&K::Of(id)).unwrap_or(0)
    }
    pub fn transfer(env: Env, from: Address, to: Address, amount: i128) {
        from.require_auth();
        let left = Self::balance(env.clone(), from.clone()) - amount;
        assert!(left >= 0);
        env.storage().persistent().set(&K::Of(from), &left);
        let now = Self::balance(env.clone(), to.clone()) + amount;
        env.storage().persistent().set(&K::Of(to), &now);
    }
    pub fn convert_to_assets(_env: Env, shares: i128) -> i128 {
        shares * 105 / 100
    }
    pub fn get_asset_amounts_per_shares(env: Env, vault_shares: i128) -> Vec<i128> {
        vec![&env, vault_shares * 105 / 100]
    }
}

// ---------- setup ----------
pub struct S<'a> {
    pub env: Env,
    pub pool: pool::Client<'a>,
    pub usdc: TokenClient<'a>,
    pub accounts: fee_vault::Client<'a>,
    pub shares: ShareVaultClient<'a>,
    pub swap: SeatSwapClient<'a>,
    pub seller: Address,
    pub buyer: Address,
}

pub fn req(env: &Env, asset: &Address, amount: i128, request_type: u32) -> Vec<pool::Request> {
    vec![env, pool::Request { address: asset.clone(), amount, request_type }]
}

/// The seller holds 400 in the pool, 400 in the fee vault and 400 vault shares. The pool has 1 USDC of cash.
pub fn setup<'a>() -> S<'a> {
    let env = Env::default();
    env.mock_all_auths_allowing_non_root_auth();
    env.cost_estimate().budget().reset_unlimited();
    env.ledger().set_timestamp(1_700_000_000);
    env.ledger().set_sequence_number(1000);
    let admin = Address::generate(&env);
    let sac = || env.register_stellar_asset_contract_v2(admin.clone()).address();
    let (usdc, xlm, blnd) = (sac(), sac(), sac());
    let (oracle, backstop) = (env.register(Oracle, ()), env.register(Backstop, ()));
    let name = String::from_str(&env, "p");
    let id = env.register(pool::WASM, (admin.clone(), name, oracle, 0_1000000u32, 6u32, 0i128, backstop, blnd));
    let pool = pool::Client::new(&env, &id);
    for asset in [&usdc, &xlm] {
        pool.queue_set_reserve(asset, &pool::ReserveConfig {
            index: 0, decimals: 7, c_factor: 0_9500000, l_factor: 0_9500000, util: 0_8000000, max_util: 0_9900000,
            r_base: 0_0100000, r_one: 0_0500000, r_two: 0_5000000, r_three: 1_5000000, reactivity: 20,
            supply_cap: 1_000_000 * U, enabled: true,
        });
        pool.set_reserve(asset);
    }
    pool.set_status(&3);
    pool.set_status(&0);

    let who = || Address::generate(&env);
    let (seller, buyer, whale, fast) = (who(), who(), who(), who());
    let mint = |asset: &Address, to: &Address, n: i128| StellarAssetClient::new(&env, asset).mint(to, &(n * U));
    mint(&usdc, &seller, 800);
    mint(&usdc, &buyer, 1_000);
    mint(&usdc, &fast, 200);
    mint(&xlm, &whale, 5_000);
    // 10% of the interest goes to the vault's owner, as on Mainnet.
    let fee_args = (admin.clone(), id.clone(), usdc.clone(), 0u32, 0_1000000u32, None::<Address>);
    let accounts = fee_vault::Client::new(&env, &env.register(fee_vault::WASM, fee_args));
    let shares = ShareVaultClient::new(&env, &env.register(ShareVault, ()));
    pool.submit(&seller, &seller, &seller, &req(&env, &usdc, 400 * U, 2));
    accounts.deposit(&seller, &(400 * U));
    shares.mint(&seller, &(400 * U));
    pool.submit(&fast, &fast, &fast, &req(&env, &usdc, 200 * U, 0));
    pool.submit(&whale, &whale, &whale, &req(&env, &xlm, 5_000 * U, 2));
    pool.submit(&whale, &whale, &whale, &req(&env, &usdc, 900 * U, 4));
    pool.submit(&fast, &fast, &fast, &req(&env, &usdc, 99 * U, 1));
    let usdc = TokenClient::new(&env, &usdc);
    assert_eq!(usdc.balance(&id), U);
    let swap = SeatSwapClient::new(&env, &env.register(SeatSwap, ()));
    S { env, pool, usdc, accounts, shares, swap, seller, buyer }
}
