#![no_std]
//! DemoWorld: what a throwaway Blend pool needs around it, in one contract. Testnet only, not part of the product.
//! It is a play dollar anyone can see is fake, a price source and a backstop, all set by one admin (a `DemoStage`).
use soroban_sdk::{contract, contractevent, contractimpl, contracttype, panic_with_error, symbol_short, Address, Env, MuxedAddress, String, Symbol};

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Asset {
    Stellar(Address),
    Other(Symbol),
}
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PriceData {
    pub price: i128,
    pub timestamp: u64,
}
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PoolBackstopData {
    pub blnd: i128,
    pub q4w_pct: i128,
    pub shares: i128,
    pub token_spot_price: i128,
    pub tokens: i128,
    pub usdc: i128,
}
#[contracttype]
enum Key {
    Admin,
    Leaving,
    Price(Address),
    Balance(Address),
}
#[contractevent]
pub struct Transfer {
    #[topic]
    pub from: Address,
    #[topic]
    pub to: Address,
    pub amount: i128,
}

const U: i128 = 10_000_000;

fn admin(env: &Env) {
    env.storage().instance().get::<_, Address>(&Key::Admin).unwrap().require_auth();
}
fn balance(env: &Env, id: &Address) -> i128 {
    env.storage().persistent().get(&Key::Balance(id.clone())).unwrap_or(0)
}
fn set_balance(env: &Env, id: &Address, amount: i128) {
    env.storage().persistent().set(&Key::Balance(id.clone()), &amount);
}

#[contract]
pub struct DemoWorld;

#[contractimpl]
impl DemoWorld {
    pub fn __constructor(env: Env, admin: Address) {
        env.storage().instance().set(&Key::Admin, &admin);
    }

    // ---------- price source: always fresh, the play dollar is always $1 ----------
    pub fn set_price(env: Env, asset: Address, price: i128) {
        admin(&env);
        env.storage().instance().set(&Key::Price(asset), &price);
    }
    pub fn lastprice(env: Env, asset: Asset) -> Option<PriceData> {
        let Asset::Stellar(a) = asset else { return None };
        let price = if a == env.current_contract_address() { U } else { env.storage().instance().get(&Key::Price(a))? };
        Some(PriceData { price, timestamp: env.ledger().timestamp() })
    }

    // ---------- backstop: well filled, with a part that can be queued to leave ----------
    pub fn set_leaving(env: Env, part: i128) {
        admin(&env);
        env.storage().instance().set(&Key::Leaving, &part);
    }
    pub fn pool_data(env: Env, _pool: Address) -> PoolBackstopData {
        let q4w_pct = env.storage().instance().get(&Key::Leaving).unwrap_or(0);
        PoolBackstopData { blnd: 500_000 * U, q4w_pct, shares: 1, token_spot_price: U, tokens: 1, usdc: 500_000 * U }
    }

    // ---------- play dollar ----------
    pub fn mint(env: Env, to: Address, amount: i128) {
        admin(&env);
        set_balance(&env, &to, balance(&env, &to) + amount);
    }
    pub fn balance(env: Env, id: Address) -> i128 {
        balance(&env, &id)
    }
    pub fn transfer(env: Env, from: Address, to: MuxedAddress, amount: i128) {
        from.require_auth();
        let left = balance(&env, &from) - amount;
        if amount < 0 || left < 0 { panic_with_error!(&env, soroban_sdk::Error::from_contract_error(10)); }
        let to = to.address();
        set_balance(&env, &from, left);
        set_balance(&env, &to, balance(&env, &to) + amount);
        Transfer { from, to, amount }.publish(&env);
    }
    /// The token's decimals and the price's: both 7.
    pub fn decimals(_env: Env) -> u32 {
        7
    }
    pub fn name(env: Env) -> String {
        String::from_str(&env, "Play dollar (test only)")
    }
    pub fn symbol(_env: Env) -> Symbol {
        symbol_short!("PLAYUSD")
    }
}
