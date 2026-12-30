//! A real Blend V2 pool, factory and backstop, one account, and prices the test can move.
#![allow(dead_code)]
use backed_account::{Asset, BackedAccount, BackedAccountClient, Config, PriceData};
use blend_contract_sdk::{
    backstop, pool,
    testutils::{default_reserve_config, BlendFixture},
};
use soroban_sdk::{
    contract, contractimpl,
    testutils::{Address as _, BytesN as _, Ledger, MockAuth, MockAuthInvoke},
    token::{StellarAssetClient, TokenClient},
    vec, Address, BytesN, Env, IntoVal, InvokeError, String, Val, Vec,
};

pub const U: i128 = 10_000_000;
pub const NOW: u64 = 1_700_000_000;
pub const DAY: u64 = 86_400;
pub const MONTH: u64 = 30 * DAY;
pub const MAX_AGE: u64 = 1_800;

#[contract]
pub struct Oracle;
#[contractimpl]
impl Oracle {
    pub fn set(env: Env, asset: Address, price: i128) {
        let timestamp = env.ledger().timestamp();
        env.storage().instance().set(&asset, &PriceData { price, timestamp });
    }
    pub fn decimals(_env: Env) -> u32 {
        7
    }
    pub fn lastprice(env: Env, asset: Asset) -> Option<PriceData> {
        match asset {
            Asset::Stellar(a) => env.storage().instance().get(&a),
            Asset::Other(_) => None,
        }
    }
}

pub struct S<'a> {
    pub env: Env,
    pub admin: Address,
    pub owner: Address,
    pub ana: Address,
    pub bob: Address,
    pub shop: Address,
    pub lender: Address,
    pub usdc: Address,
    pub xlm: Address,
    pub pool: pool::Client<'a>,
    pub backstop: backstop::Client<'a>,
    pub oracle: OracleClient<'a>,
    pub second: OracleClient<'a>,
    pub account: BackedAccountClient<'a>,
}

/// The contract error number of a refused call, 0 when it went through.
pub fn refused<T, E>(r: Result<Result<T, E>, Result<soroban_sdk::Error, InvokeError>>) -> u32 {
    match r {
        Ok(_) => 0,
        Err(Ok(e)) if e.is_type(soroban_sdk::xdr::ScErrorType::Contract) => e.get_code(),
        Err(Ok(e)) => panic!("not a contract error: {e:?}"),
        Err(Err(e)) => panic!("not a contract error: {e:?}"),
    }
}

pub fn request(env: &Env, asset: &Address, amount: i128, request_type: u32) -> Vec<pool::Request> {
    vec![env, pool::Request { address: asset.clone(), amount, request_type }]
}

/// `supply` USDC to lend, `lock` XLM locked by the owner, both at $1. Blend counts 75% on each side, so 1,000 XLM
/// carry 562.5 USDC and 450 can be promised.
pub fn setup<'a>(supply: i128, lock: i128) -> S<'a> {
    let env = Env::default();
    env.mock_all_auths_allowing_non_root_auth();
    env.cost_estimate().budget().reset_unlimited();
    env.ledger().set_timestamp(NOW);
    env.ledger().set_sequence_number(1_000);
    let who = || Address::generate(&env);
    let admin = who();
    let sac = || env.register_stellar_asset_contract_v2(admin.clone()).address();
    let (blnd, usdc, xlm) = (sac(), sac(), sac());
    let blend = BlendFixture::deploy(&env, &admin, &blnd, &usdc);
    let oracle = OracleClient::new(&env, &env.register(Oracle, ()));
    let second = OracleClient::new(&env, &env.register(Oracle, ()));
    let name = String::from_str(&env, "p");
    let id = blend.pool_factory.deploy(&admin, &name, &BytesN::<32>::random(&env), &oracle.address, &0_1000000, &4, &1_0000000);
    let pool = pool::Client::new(&env, &id);
    for asset in [&usdc, &xlm] {
        pool.queue_set_reserve(asset, &default_reserve_config());
        pool.set_reserve(asset);
    }
    blend.backstop.deposit(&admin, &id, &(50_000 * U));
    pool.set_status(&3);
    pool.update_status();
    env.cost_estimate().budget().reset_unlimited();
    let (owner, lender) = (who(), who());
    StellarAssetClient::new(&env, &usdc).mint(&lender, &(supply * U));
    pool.submit(&lender, &lender, &lender, &request(&env, &usdc, supply * U, 0));
    StellarAssetClient::new(&env, &xlm).mint(&owner, &(lock * U));
    let config = Config {
        sponsor: owner.clone(), pool: id, backstop: blend.backstop.address.clone(), debt_asset: usdc.clone(), coll_asset: xlm.clone(),
        ref_oracle: second.address.clone(), max_price_age: MAX_AGE, book: None,
    };
    let account = BackedAccountClient::new(&env, &env.register(BackedAccount, (config,)));
    let s = S { ana: who(), bob: who(), shop: who(), admin, owner, lender, usdc, xlm, pool, backstop: blend.backstop, oracle, second, account, env };
    s.price(U);
    s.account.deposit_collateral(&(lock * U));
    s
}

impl S<'_> {
    /// Both sources say this XLM price now, and $1 for USDC.
    pub fn price(&self, xlm: i128) {
        for o in [&self.oracle, &self.second] {
            o.set(&self.usdc, &U);
            o.set(&self.xlm, &xlm);
        }
    }
    /// Moves the clock and refreshes the prices at `xlm`.
    pub fn at(&self, time: u64, xlm: i128) {
        self.env.ledger().set_timestamp(time);
        self.price(xlm);
    }
    pub fn usdc(&self, who: &Address) -> i128 {
        TokenClient::new(&self.env, &self.usdc).balance(who)
    }
    pub fn xlm(&self, who: &Address) -> i128 {
        TokenClient::new(&self.env, &self.xlm).balance(who)
    }
    pub fn mint(&self, asset: &Address, to: &Address, amount: i128) {
        StellarAssetClient::new(&self.env, asset).mint(to, &amount);
    }
    /// Somebody else locks `xlm` and borrows `usdc` from the same pool.
    pub fn stranger_borrows(&self, xlm: i128, usdc: i128) -> Address {
        let w = Address::generate(&self.env);
        self.mint(&self.xlm, &w, xlm);
        self.pool.submit(&w, &w, &w, &request(&self.env, &self.xlm, xlm, 2));
        self.pool.submit(&w, &w, &w, &request(&self.env, &self.usdc, usdc, 4));
        w
    }
    /// 50,000 are in the backstop, so 500 is one percent.
    pub fn backstop_leaves(&self, percent: i128) {
        self.backstop.queue_withdrawal(&self.admin, &self.pool.address, &(percent * 500 * U));
    }
    /// Pay from now, held a month ahead, that can be stopped.
    pub fn salary(&self, payee: &Address, total: i128, months: u64) -> u32 {
        let now = self.env.ledger().timestamp();
        self.account.open_pay(payee, &None, &total, &now, &(now + months * MONTH), &MONTH, &false)
    }
    /// Only this one call by this one address is signed from here on.
    pub fn only(&self, who: &Address, fn_name: &'static str, args: impl IntoVal<Env, Vec<Val>>) {
        self.env.mock_auths(&[MockAuth {
            address: who,
            invoke: &MockAuthInvoke { contract: &self.account.address, fn_name, args: args.into_val(&self.env), sub_invokes: &[] },
        }]);
    }
    /// What must be true after every call, whatever happened.
    pub fn check_books(&self, pays: &[u32], limits: &[u32]) {
        let (mut open, mut cash, mut limit_open) = (0, 0, 0);
        for id in pays {
            let v = self.account.pay(id);
            let p = &v.pay;
            assert!(0 <= p.drawn && p.drawn <= p.held && p.held <= p.total, "drawn <= held <= total: {p:?}");
            assert!(v.available >= 0 && v.available <= v.cash, "earned pay is always in cash: {v:?}");
            assert!(v.paid_until <= p.end.max(p.start));
            open += p.total - p.held;
            cash += p.held - p.drawn;
        }
        for id in limits {
            let l = self.account.limit(id);
            assert!(0 <= l.spent && l.spent <= l.amount);
            if l.active { limit_open += l.amount - l.spent; }
        }
        let t = self.account.account().totals;
        assert_eq!((t.pay_open, t.limit_open, t.cash), (open, limit_open, cash), "the sums match the promises");
        assert!(self.usdc(&self.account.address) >= cash, "every held dollar is here");
    }
}
