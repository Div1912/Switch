#![no_std]
//! Till: the hands of WayOut (contracts/way-out). It is a contract of its own because the new pool calls it back in the
//! middle of a flash loan, and nobody can enter the same contract twice in one call.
//!
//! One job: the taker's money goes into the dry pool, the same money comes out for the savers, each saver is paid the
//! price of their offer and the taker keeps the difference. Every pool a saver leaves must end with at least the cash it
//! had, so the cash of those who stay never pays for those who leave. The Till holds nothing between calls.
use soroban_sdk::{
    auth::{ContractContext, InvokerContractAuthEntry, SubContractInvocation},
    contract, contracterror, contractimpl, panic_with_error, symbol_short, token, vec, Address, Env,
    IntoVal, Map, Symbol,
};

pub mod types;
use types::{Door, FeeVaultClient, How, Job, PoolClient, Request};

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum TillError {
    /// Nothing was prepared, or the call back does not fit it.
    BadCallback = 1,
    /// A saver's place released less than the offer says.
    ShortPaid = 2,
    /// A pool that a saver leaves would end with less cash than it had.
    PoolPays = 3,
}

const WAY_OUT: Symbol = symbol_short!("WAY_OUT");
const JOB: Symbol = symbol_short!("JOB");

#[contract]
pub struct Till;

#[contractimpl]
impl Till {
    pub fn __constructor(env: Env, way_out: Address) {
        env.storage().instance().set(&WAY_OUT, &way_out);
    }

    /// The taker pays with money they have: a repayment or a deposit.
    pub fn run(env: Env, job: Job) {
        only_way_out(&env);
        let cash = cash(&env, &job);
        match &job.how {
            How::Save => {
                for x in job.exits.iter() {
                    match x.door {
                        Door::Blend(pool, _) => put(&env, &pool, &job, x.amount, 0),
                        Door::FeeVault(vault) => {
                            FeeVaultClient::new(&env, &vault).deposit(&job.taker, &x.amount);
                        }
                    }
                }
            }
            // Blend hands back what is over the loan, so a borrower can close it whole. When what is left is less than the
            // savers take out, the pool's cash shows it at the end.
            How::Repay(pool, amount) => put(&env, pool, &job, *amount, 5),
            How::Move(_) => panic_with_error!(&env, TillError::BadCallback),
        }
        let_out(&env, &job, cash);
    }

    /// Before a flash loan: what to do when the money arrives.
    pub fn prepare(env: Env, job: Job) {
        only_way_out(&env);
        env.storage().temporary().set(&JOB, &job);
    }

    /// After it: fails when the call back never came.
    pub fn done(env: Env) {
        if env.storage().temporary().has(&JOB) {
            panic_with_error!(&env, TillError::BadCallback)
        }
    }

    /// Called by the new pool, which has just sent the money here.
    pub fn exec_op(env: Env, caller: Address, token: Address, amount: i128, fee: i128) {
        let store = env.storage().temporary();
        let job: Job = store.get(&JOB).unwrap_or_else(|| panic_with_error!(&env, TillError::BadCallback));
        let How::Move(m) = &job.how else { panic_with_error!(&env, TillError::BadCallback) };
        m.to.require_auth();
        store.remove(&JOB);
        if caller != job.taker || token != job.asset || amount != m.repay || fee != 0 {
            panic_with_error!(&env, TillError::BadCallback)
        }
        let cash = cash(&env, &job);
        let me = env.current_contract_address();
        // The old pool pulls the repayment from here: allow exactly that one transfer.
        env.authorize_as_current_contract(vec![
            &env,
            InvokerContractAuthEntry::Contract(SubContractInvocation {
                context: ContractContext {
                    contract: token.clone(),
                    fn_name: symbol_short!("transfer"),
                    args: (me.clone(), m.from.clone(), amount).into_val(&env),
                },
                sub_invocations: vec![&env],
            }),
        ]);
        let ask = vec![
            &env,
            Request { address: token, amount, request_type: 5 },
            Request { address: m.collateral.clone(), amount: m.withdraw, request_type: 3 },
        ];
        PoolClient::new(&env, &m.from).submit(&job.taker, &me, &job.taker, &ask);
        let_out(&env, &job, cash);
    }
}

fn only_way_out(env: &Env) {
    let way_out: Address = env.storage().instance().get(&WAY_OUT).unwrap();
    way_out.require_auth();
}

/// The cash in every pool a saver leaves. The pools are read from the offers, never from what the taker says.
fn cash(env: &Env, job: &Job) -> Map<Address, i128> {
    let asset = token::Client::new(env, &job.asset);
    let mut all = Map::new(env);
    for x in job.exits.iter() {
        let pool = x.door.pool(env);
        all.set(pool.clone(), asset.balance(&pool));
    }
    all
}

fn put(env: &Env, pool: &Address, job: &Job, amount: i128, request_type: u32) {
    let ask = vec![env, Request { address: job.asset.clone(), amount, request_type }];
    PoolClient::new(env, pool).submit(&job.taker, &job.taker, &job.taker, &ask);
}

/// Each saver's money comes here in full, then the saver gets the price and the taker the rest.
fn let_out(env: &Env, job: &Job, cash: Map<Address, i128>) {
    let asset = token::Client::new(env, &job.asset);
    let me = env.current_contract_address();
    let mut discounts = 0;
    for x in job.exits.iter() {
        let before = asset.balance(&me);
        match &x.door {
            Door::Blend(pool, collateral) => {
                let request_type = if *collateral { 3 } else { 1 };
                let ask = vec![env, Request { address: job.asset.clone(), amount: x.amount, request_type }];
                PoolClient::new(env, pool).submit(&x.seller, &x.seller, &me, &ask);
            }
            Door::FeeVault(vault) => {
                let had = asset.balance(&x.seller);
                FeeVaultClient::new(env, vault).withdraw(&x.seller, &x.amount);
                if asset.balance(&x.seller) - had != x.amount {
                    panic_with_error!(env, TillError::ShortPaid)
                }
                // All of it passes through here, so the saver's signature never depends on the price.
                asset.transfer(&x.seller, &me, &x.amount);
            }
        }
        if asset.balance(&me) - before != x.amount {
            panic_with_error!(env, TillError::ShortPaid)
        }
        asset.transfer(&me, &x.seller, &x.price);
        discounts += x.amount - x.price;
    }
    if discounts > 0 {
        asset.transfer(&me, &job.taker, &discounts);
    }
    if cash.iter().any(|(pool, had)| asset.balance(&pool) < had) {
        panic_with_error!(env, TillError::PoolPays)
    }
}
