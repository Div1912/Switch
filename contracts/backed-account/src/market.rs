//! What Blend and the two price sources say. The only file that reads them.
use crate::types::{Config, DataKey, Error};
use soroban_sdk::{
    auth::{ContractContext, InvokerContractAuthEntry, SubContractInvocation},
    contractclient, contracttype, panic_with_error, symbol_short, token, vec, Address, Env, IntoVal, Symbol,
};

/// Pinned Blend V2 pool interface (release v2.0.0).
pub mod blend_pool {
    soroban_sdk::contractimport!(
        file = "../blend-wasm/pool_v2.0.0.wasm",
        sha256 = "a41fc53d6753b6c04eb15b021c55052366a4c8e0e21bc72700f461264ec1350e"
    );
}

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
#[contractclient(name = "OracleClient")]
#[allow(dead_code)]
pub trait Sep40 {
    fn lastprice(env: Env, asset: Asset) -> Option<PriceData>;
    fn decimals(env: Env) -> u32;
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
#[contractclient(name = "BackstopClient")]
#[allow(dead_code)]
pub trait Backstop {
    fn pool_data(env: Env, pool: Address) -> PoolBackstopData;
}

/// Blend request types used here.
pub const LOCK: u32 = 2;
pub const UNLOCK: u32 = 3;
pub const BORROW: u32 = 4;
pub const REPAY: u32 = 5;
pub const CLEAR_AUCTION: u32 = 9;

pub const SCALAR_7: i128 = 1_0000000;
const SCALAR_12: i128 = 1_000_000_000_000;
/// Prices are kept with 14 decimals, as Reflector does.
const PRICE_DECIMALS: u32 = 14;
const DAY: u64 = 86_400;
/// Never borrow to the very edge of Blend's own limit: a rounding step there would fail the whole call.
pub const EDGE: i128 = 1_0100000;
/// Blend rounds a loan up when it checks its use limit.
const DUST: i128 = 10;

/// Prices of the two assets, 14 decimals.
#[derive(Clone, Copy)]
pub struct Prices {
    pub debt: i128,
    pub coll: i128,
}

/// The XLM price the sponsor's own actions may count on. It falls at once. It rises only to the lowest price seen over at
/// least a day, so after the first look one short jump is not enough. The keeper looks every hour: two jumps a day apart
/// with no look in between would count.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Mark {
    pub price: i128,
    /// Lowest price seen since `since`.
    pub low: i128,
    pub since: u64,
}

/// The account's position and the state of the pool.
pub struct Position {
    pub collateral: i128,
    pub debt: i128,
    c_factor: i128,
    l_factor: i128,
    /// USDC the pool can lend to anyone: below its own use limit and out of the cash it has.
    pub pool_room: i128,
    /// Use of the pool and its limit, 7 decimals.
    pub used: i128,
    pub max_used: i128,
    pub lending: bool,
}

/// Both prices from one source, or None when one of them is missing, zero, in the future or too old.
fn prices_from(env: &Env, oracle: &Address, c: &Config) -> Option<Prices> {
    let o = OracleClient::new(env, oracle);
    let scale = 10i128.pow(PRICE_DECIMALS.checked_sub(o.try_decimals().ok()?.ok()?)?);
    let now = env.ledger().timestamp();
    let price = |asset: &Address| {
        let p = o.try_lastprice(&Asset::Stellar(asset.clone())).ok()?.ok()??;
        let usable = p.price > 0 && p.timestamp <= now && now - p.timestamp <= c.max_price_age;
        if usable { p.price.checked_mul(scale) } else { None }
    };
    Some(Prices { debt: price(&c.debt_asset)?, coll: price(&c.coll_asset)? })
}

/// The worst prices we know, for actions that make the account weaker: the dearer USDC and the cheapest XLM out of the
/// pool's price, the second source and the mark. A short jump up therefore frees nothing.
pub fn cautious_prices(env: &Env, c: &Config, pool: Option<Prices>) -> Prices {
    let (Some(pool), Some(second)) = (pool, prices_from(env, &c.ref_oracle, c)) else {
        panic_with_error!(env, Error::BadPrice)
    };
    Prices { debt: pool.debt.max(second.debt), coll: move_mark(env, pool.coll.min(second.coll)) }
}

fn move_mark(env: &Env, seen: i128) -> i128 {
    let now = env.ledger().timestamp();
    let fresh = |price| Mark { price, low: seen, since: now };
    let mark = match env.storage().instance().get::<_, Mark>(&DataKey::Mark) {
        Some(m) if seen > m.price => {
            let low = m.low.min(seen);
            if now - m.since >= DAY { fresh(low) } else { Mark { low, ..m } }
        }
        _ => fresh(seen),
    };
    env.storage().instance().set(&DataKey::Mark, &mark);
    mark.price
}

/// The position, and the prices the pool itself uses. Every call to another contract costs memory, so each is made once.
pub fn read(env: &Env, c: &Config) -> (Position, Option<Prices>) {
    let pool = blend_pool::Client::new(env, &c.pool);
    let settings = pool.get_config();
    let held = pool.get_positions(&env.current_contract_address());
    let (usdc, xlm) = (pool.get_reserve(&c.debt_asset), pool.get_reserve(&c.coll_asset));
    let up = |shares: i128| (shares * usdc.data.d_rate + SCALAR_12 - 1) / SCALAR_12;
    let supplied = usdc.data.b_supply * usdc.data.b_rate / SCALAR_12;
    let lent = up(usdc.data.d_supply);
    let max_used = usdc.config.max_util as i128;
    let cash = token::Client::new(env, &c.debt_asset).balance(&c.pool);
    let lending = settings.status <= 1 && usdc.config.enabled;
    let position = Position {
        collateral: held.collateral.get(xlm.config.index).unwrap_or(0) * xlm.data.b_rate / SCALAR_12,
        debt: up(held.liabilities.get(usdc.config.index).unwrap_or(0)),
        c_factor: xlm.config.c_factor as i128,
        l_factor: usdc.config.l_factor as i128,
        pool_room: if lending { (supplied * max_used / SCALAR_7 - lent - DUST).min(cash).max(0) } else { 0 },
        used: if supplied == 0 { SCALAR_7 } else { lent * SCALAR_7 / supplied },
        max_used,
        lending,
    };
    (position, prices_from(env, &settings.oracle, c))
}

impl Position {
    /// USDC the locked XLM can carry by Blend's own factors.
    fn carries(&self, p: Prices) -> i128 {
        self.collateral * self.c_factor / SCALAR_7 * p.coll / p.debt * self.l_factor / SCALAR_7
    }
    /// How many times the XLM carries the loan and `promised`. 7 decimals.
    pub fn cover(&self, promised: i128, p: Prices) -> i128 {
        let owed = self.debt + promised;
        if owed <= 0 { i128::MAX } else { self.carries(p) * SCALAR_7 / owed }
    }
    /// USDC that can still be promised or borrowed while cover stays at `floor`.
    pub fn room(&self, promised: i128, p: Prices, floor: i128) -> i128 {
        (self.carries(p) * SCALAR_7 / floor - self.debt - promised).max(0)
    }
    /// USDC Blend would lend this account now.
    pub fn lendable(&self, p: Prices) -> i128 {
        self.room(0, p, EDGE).min(self.pool_room)
    }
}

/// Part of the backstop that is queued to leave, 7 decimals. No answer counts as all of it.
pub fn backstop_leaving(env: &Env, c: &Config) -> i128 {
    match BackstopClient::new(env, &c.backstop).try_pool_data(&c.pool) {
        Ok(Ok(d)) => d.q4w_pct,
        _ => SCALAR_7,
    }
}

/// One Blend request on this account's own position: `spender` gives tokens, `to` receives them.
pub fn submit(env: &Env, c: &Config, spender: &Address, to: &Address, request_type: u32, asset: &Address, amount: i128) {
    let (me, pool) = (env.current_contract_address(), blend_pool::Client::new(env, &c.pool));
    let mut requests = vec![env, blend_pool::Request { address: asset.clone(), amount, request_type }];
    // Blend refuses every call for an account under auction, unless the same call makes it healthy and ends the auction.
    if matches!(request_type, LOCK | REPAY) && matches!(pool.try_get_auction(&0, &me), Ok(Ok(_))) {
        requests.push_back(blend_pool::Request { address: me.clone(), amount: 0, request_type: CLEAR_AUCTION });
    }
    if request_type == REPAY && *spender == me {
        // The pool takes the USDC from this contract, so the contract signs for exactly that transfer.
        let args = (me.clone(), c.pool.clone(), amount).into_val(env);
        let context = ContractContext { contract: c.debt_asset.clone(), fn_name: symbol_short!("transfer"), args };
        let entry = SubContractInvocation { context, sub_invocations: vec![env] };
        env.authorize_as_current_contract(vec![env, InvokerContractAuthEntry::Contract(entry)]);
    }
    pool.submit(&me, spender, to, &requests);
}

fn has_debt(env: &Env, c: &Config) -> bool {
    !blend_pool::Client::new(env, &c.pool).get_positions(&env.current_contract_address()).liabilities.is_empty()
}

/// Cash no payee needs any more pays the loan down. What is more than the loan goes to the owner.
pub fn give_back(env: &Env, c: &Config, amount: i128) {
    if amount <= 0 { return; }
    let me = env.current_contract_address();
    if !has_debt(env, c) {
        token::Client::new(env, &c.debt_asset).transfer(&me, &c.sponsor, &amount);
        return;
    }
    submit(env, c, &me, &c.sponsor, REPAY, &c.debt_asset, amount);
}
