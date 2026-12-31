#![no_std]
//! DemoStage: a private Blend V2 pool and a `BackedAccount` for one visitor of the demo. Testnet only, not part of the
//! product. SWITCH's own test pools read live prices, so nobody can show a crash there. Here the director, a key made in
//! the visitor's browser, can move the price of XLM, let the backstop leave and freeze the pool. The pool and the account
//! run exactly the code used elsewhere: their hashes are passed in and can be read on any explorer.
use soroban_sdk::{
    auth::{ContractContext, InvokerContractAuthEntry, SubContractInvocation},
    contract, contractclient, contractimpl, contracttype, vec, Address, BytesN, Env, IntoVal, String, Symbol, Val, Vec,
};

pub mod blend_pool {
    soroban_sdk::contractimport!(
        file = "../blend-wasm/pool_v2.0.0.wasm",
        sha256 = "a41fc53d6753b6c04eb15b021c55052366a4c8e0e21bc72700f461264ec1350e"
    );
}

/// Constructor argument of `BackedAccount`.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Config {
    pub sponsor: Address,
    pub pool: Address,
    pub backstop: Address,
    pub debt_asset: Address,
    pub coll_asset: Address,
    pub ref_oracle: Address,
    pub max_price_age: u64,
    pub book: Option<Address>,
}
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Hashes {
    pub pool: BytesN<32>,
    pub world: BytesN<32>,
}
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Stage {
    pub director: Address,
    pub boss: Address,
    pub xlm: Address,
    /// Play dollar, price source and backstop.
    pub world: Address,
    pub pool: Address,
    pub account: Option<Address>,
}
#[contracttype]
enum Key {
    Stage,
}

#[contractclient(name = "WorldClient")]
#[allow(dead_code)]
trait World {
    fn set_price(env: Env, asset: Address, price: i128);
    fn set_leaving(env: Env, part: i128);
    fn mint(env: Env, to: Address, amount: i128);
}

const U: i128 = 10_000_000;
const LENT_OUT: i128 = 100_000 * U;

fn stage(env: &Env) -> Stage {
    env.storage().instance().get(&Key::Stage).unwrap()
}
fn directed(env: &Env) -> Stage {
    let s = stage(env);
    s.director.require_auth();
    s
}

/// This contract agrees to one exact call that another contract makes in the next call.
fn sign(env: &Env, contract: &Address, name: &str, args: Vec<Val>) {
    let context = ContractContext { contract: contract.clone(), fn_name: Symbol::new(env, name), args };
    let entry = SubContractInvocation { context, sub_invocations: vec![env] };
    env.authorize_as_current_contract(vec![env, InvokerContractAuthEntry::Contract(entry)]);
}

#[contract]
pub struct DemoStage;

#[contractimpl]
impl DemoStage {
    /// Builds the pool: 75% factors, 95% at most lent, the numbers of Blend's own test fixture.
    pub fn __constructor(env: Env, director: Address, boss: Address, xlm: Address, price: i128, hashes: Hashes) {
        let me = env.current_contract_address();
        let salt = |n: u8| BytesN::from_array(&env, &[n; 32]);
        let world = env.deployer().with_current_contract(salt(1)).deploy_v2(hashes.world, (me.clone(),));
        WorldClient::new(&env, &world).set_price(&xlm, &price);
        let name = String::from_str(&env, "SWITCH demo stage");
        // admin, name, price source, part for the backstop, positions, smallest loan, backstop, BLND
        let args = (me.clone(), name, world.clone(), 0_1000000u32, 4u32, 0i128, world.clone(), world.clone());
        let deployer = env.deployer().with_current_contract(salt(2));
        sign(&env, &deployer.deployed_address(), "__constructor", args.clone().into_val(&env)); // Blend asks its admin
        let pool_id = deployer.deploy_v2(hashes.pool, args);
        let pool = blend_pool::Client::new(&env, &pool_id);
        for asset in [&world, &xlm] {
            pool.queue_set_reserve(asset, &blend_pool::ReserveConfig {
                index: 0, decimals: 7, c_factor: 0_7500000, l_factor: 0_7500000, util: 0_7500000, max_util: 0_9500000,
                r_base: 0_0100000, r_one: 0_0500000, r_two: 0_5000000, r_three: 1_5000000, reactivity: 20,
                supply_cap: 1_000_000_000 * U, enabled: true,
            });
            pool.set_reserve(asset);
        }
        env.storage().instance().set(&Key::Stage, &Stage { director, boss, xlm, world, pool: pool_id, account: None });
    }

    /// Opens the pool, fills it with play dollars and gives the boss an account on it. Returns the account.
    pub fn open(env: Env, account_wasm: BytesN<32>) -> Address {
        let mut s = directed(&env);
        let me = env.current_contract_address();
        let pool = blend_pool::Client::new(&env, &s.pool);
        pool.set_status(&3);
        pool.update_status();
        WorldClient::new(&env, &s.world).mint(&me, &LENT_OUT);
        sign(&env, &s.world, "transfer", (me.clone(), s.pool.clone(), LENT_OUT).into_val(&env));
        pool.submit(&me, &me, &me, &vec![&env, blend_pool::Request { address: s.world.clone(), amount: LENT_OUT, request_type: 0 }]);
        let config = Config {
            sponsor: s.boss.clone(), pool: s.pool.clone(), backstop: s.world.clone(), debt_asset: s.world.clone(),
            coll_asset: s.xlm.clone(), ref_oracle: s.world.clone(), max_price_age: 1_800, book: None,
        };
        let salt = BytesN::from_array(&env, &[3; 32]);
        let account = env.deployer().with_current_contract(salt).deploy_v2(account_wasm, (config,));
        s.account = Some(account.clone());
        env.storage().instance().set(&Key::Stage, &s);
        account
    }

    /// Moves the price of XLM, 7 decimals.
    pub fn price(env: Env, price: i128) {
        let s = directed(&env);
        WorldClient::new(&env, &s.world).set_price(&s.xlm, &price);
    }

    /// Part of the backstop that queues to leave, 7 decimals. From 30% on, Blend itself stops new loans.
    pub fn leave(env: Env, part: i128) {
        let s = directed(&env);
        WorldClient::new(&env, &s.world).set_leaving(&part);
        blend_pool::Client::new(&env, &s.pool).update_status();
    }

    /// Freezes the pool, as its admin could.
    pub fn freeze(env: Env) {
        blend_pool::Client::new(&env, &directed(&env).pool).set_status(&4);
    }

    pub fn stage(env: Env) -> Stage {
        stage(&env)
    }
}
