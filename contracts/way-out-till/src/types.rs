//! What WayOut and its Till say to each other, and the part of Blend V2 they use. Both contracts compile this file.
use soroban_sdk::{contractclient, contracttype, Address, Env, Map, Vec};

/// Where a saver's money is.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Door {
    /// Blend V2 pool, and whether the deposit is held as collateral.
    Blend(Address, bool),
    /// Blend fee vault: an app's account in a pool, with a `deposit` and a `withdraw` in the asset.
    FeeVault(Address),
}

/// One saver leaving: `amount` comes out of `door`, the saver gets `price` of it.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Exit {
    pub seller: Address,
    pub door: Door,
    pub amount: i128,
    pub price: i128,
}

/// Where the taker's money comes from.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum How {
    /// A borrower takes their loan to another pool, and that pool's money lets the savers out.
    Move(Move),
    /// A borrower of this pool pays back this much of their own loan, at least what the savers take out. In a pool that
    /// is lent out to the last cent it has to be a little more, because there the savers are owed less than borrowers owe.
    Repay(Address, i128),
    /// A new saver takes the places and the wait.
    Save,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Move {
    pub from: Address,
    pub to: Address,
    /// Borrowed from `to` and paid back on `from`. What is over the debt returns to the borrower.
    pub repay: i128,
    pub collateral: Address,
    /// Taken out of `from`, and how much of it goes into `to`.
    pub withdraw: i128,
    pub deposit: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Job {
    pub taker: Address,
    pub asset: Address,
    pub how: How,
    pub exits: Vec<Exit>,
}

/// Blend V2 request. Types used: 0 supply, 1 withdraw, 2 supply collateral, 3 withdraw collateral, 5 repay.
#[contracttype]
#[derive(Clone)]
pub struct Request {
    pub address: Address,
    pub amount: i128,
    pub request_type: u32,
}

#[contracttype]
#[derive(Clone)]
pub struct FlashLoan {
    pub amount: i128,
    pub asset: Address,
    pub contract: Address,
}

#[contracttype]
#[derive(Clone)]
pub struct Positions {
    pub collateral: Map<u32, i128>,
    pub liabilities: Map<u32, i128>,
    pub supply: Map<u32, i128>,
}

/// Calls of a Blend fee vault.
#[contractclient(name = "FeeVaultClient")]
#[allow(dead_code)]
pub trait FeeVault {
    fn deposit(env: Env, user: Address, amount: i128) -> i128;
    fn withdraw(env: Env, user: Address, amount: i128) -> i128;
    /// The pool and the asset.
    fn get_config(env: Env) -> (Address, Address);
}

impl Door {
    /// The pool whose cash this saver would take out.
    pub fn pool(&self, env: &Env) -> Address {
        match self {
            Door::Blend(pool, _) => pool.clone(),
            Door::FeeVault(vault) => FeeVaultClient::new(env, vault).get_config().0,
        }
    }
}

#[contractclient(name = "PoolClient")]
pub trait Pool {
    fn submit(env: Env, from: Address, spender: Address, to: Address, requests: Vec<Request>) -> Positions;
    fn flash_loan(env: Env, from: Address, flash_loan: FlashLoan, requests: Vec<Request>) -> Positions;
}
