#![no_std]
//! DemoPools: two private Blend V2 pools for one visitor of the "leave together" demo. Testnet only, not part of the
//! product. The app's own test pools are shared, so nobody can run them dry or freeze them for a show. Here the director,
//! a key made in the visitor's browser, can. The pools run Blend's own code: the hash is passed in and can be read on any
//! explorer. The dollar is a play dollar (contracts/demo-world).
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

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Pools {
    pub director: Address,
    /// Play dollar, price source and backstop.
    pub world: Address,
    /// The pool that will run dry, and the one with cash.
    pub dry: Address,
    pub open: Address,
}
#[contracttype]
enum Key {
    Pools,
}

#[contractclient(name = "WorldClient")]
#[allow(dead_code)]
trait World {
    fn set_price(env: Env, asset: Address, price: i128);
    fn mint(env: Env, to: Address, amount: i128);
}

const U: i128 = 10_000_000;
/// What the fastest saver has in the dry pool, and what a lender has in the other one.
const FASTEST: i128 = 400 * U;
const LENDER: i128 = 100_000 * U;

fn pools(env: &Env) -> Pools {
    env.storage().instance().get(&Key::Pools).unwrap()
}

/// This contract agrees to one exact call that another contract makes in the next call.
fn sign(env: &Env, contract: &Address, name: &str, args: Vec<Val>) {
    let context = ContractContext { contract: contract.clone(), fn_name: Symbol::new(env, name), args };
    let entry = SubContractInvocation { context, sub_invocations: vec![env] };
    env.authorize_as_current_contract(vec![env, InvokerContractAuthEntry::Contract(entry)]);
}

fn submit(env: &Env, pool: &Address, dollar: &Address, amount: i128, request_type: u32) {
    let me = env.current_contract_address();
    if request_type == 0 {
        sign(env, dollar, "transfer", (me.clone(), pool.clone(), amount).into_val(env));
    }
    let ask = vec![env, blend_pool::Request { address: dollar.clone(), amount, request_type }];
    blend_pool::Client::new(env, pool).submit(&me, &me, &me, &ask);
}

#[contract]
pub struct DemoPools;

#[contractimpl]
impl DemoPools {
    /// Builds both pools: 75% factors, 95% at most lent, the numbers of Blend's own test fixture.
    pub fn __constructor(env: Env, director: Address, xlm: Address, price: i128, pool: BytesN<32>, world: BytesN<32>) {
        let me = env.current_contract_address();
        let salt = |n: u8| BytesN::from_array(&env, &[n; 32]);
        let world = env.deployer().with_current_contract(salt(1)).deploy_v2(world, (me.clone(),));
        WorldClient::new(&env, &world).set_price(&xlm, &price);
        let build = |n: u8, name: &str| {
            // admin, name, price source, part for the backstop, positions, smallest loan, backstop, BLND
            let name = String::from_str(&env, name);
            let args = (me.clone(), name, world.clone(), 0_1000000u32, 4u32, 0i128, world.clone(), world.clone());
            let deployer = env.deployer().with_current_contract(salt(n));
            sign(&env, &deployer.deployed_address(), "__constructor", args.clone().into_val(&env)); // Blend asks its admin
            let id = deployer.deploy_v2(pool.clone(), args);
            let pool = blend_pool::Client::new(&env, &id);
            for asset in [&world, &xlm] {
                pool.queue_set_reserve(asset, &blend_pool::ReserveConfig {
                    index: 0, decimals: 7, c_factor: 0_7500000, l_factor: 0_7500000, util: 0_7500000, max_util: 0_9500000,
                    r_base: 0_0100000, r_one: 0_0500000, r_two: 0_5000000, r_three: 1_5000000, reactivity: 20,
                    supply_cap: 1_000_000_000 * U, enabled: true,
                });
                pool.set_reserve(asset);
            }
            id
        };
        let (dry, open) = (build(2, "Demo pool A"), build(3, "Demo pool B"));
        env.storage().instance().set(&Key::Pools, &Pools { director, world, dry, open });
    }

    /// Opens both pools, puts the first savings in and gives each of the visitor's savers their play dollars.
    pub fn open(env: Env, savers: Vec<(Address, i128)>) {
        let p = pools(&env);
        p.director.require_auth();
        let world = WorldClient::new(&env, &p.world);
        world.mint(&env.current_contract_address(), &(FASTEST + LENDER));
        for (id, amount) in [(&p.dry, FASTEST), (&p.open, LENDER)] {
            let pool = blend_pool::Client::new(&env, id);
            pool.set_status(&3);
            pool.update_status();
            submit(&env, id, &p.world, amount, 0);
        }
        for (saver, amount) in savers.iter() {
            world.mint(&saver, &amount);
        }
    }

    /// The fastest saver leaves with the cash, all but one dollar, and the pool is frozen, as its admin could do.
    pub fn run_dry(env: Env) {
        let p = pools(&env);
        p.director.require_auth();
        submit(&env, &p.dry, &p.world, FASTEST - U, 1);
        blend_pool::Client::new(&env, &p.dry).set_status(&4);
    }

    pub fn pools(env: Env) -> Pools {
        pools(&env)
    }
}
