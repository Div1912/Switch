#![no_std]
//! PromiseBook: which accounts hold a promise, and for whom.
//!
//! A `BackedAccount` writes every pay and limit it opens in here, in the same transaction. So a payee finds what was
//! promised to them from the address alone, and a keeper finds every account, however long ago the promise was made. A
//! node forgets events after about a week, and this list does not.
//! It holds no money. Only accounts that run the one pinned code can write, and nobody can remove a line.
//! No admin, no upgrade. Testnet only, unaudited.
use soroban_sdk::{contract, contracterror, contractimpl, contracttype, panic_with_error, Address, BytesN, Env, Executable, IntoVal, TryFromVal, Val, Vec};

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum BookError {
    /// The caller does not run the code this book was made for.
    NotAnAccount = 1,
}

/// One promise. `id` is its number inside `account`.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Line {
    pub account: Address,
    pub id: u32,
}

#[contracttype]
enum Key {
    Code,
    Accounts,
    AccountAt(u32),
    Known(Address),
    Lines(Address),
    LineAt(Address, u32),
}

const MAX_PAGE: u32 = 50;

fn keep(env: &Env, key: &Key, value: &impl IntoVal<Env, Val>) {
    let most = env.storage().max_ttl();
    env.storage().persistent().set(key, value);
    env.storage().persistent().extend_ttl(key, most / 2, most);
}
fn count(env: &Env, key: &Key) -> u32 {
    env.storage().persistent().get(key).unwrap_or(0)
}
/// Newest first, skipping the `skip` newest ones.
fn page<T: TryFromVal<Env, Val> + IntoVal<Env, Val>>(env: &Env, total: u32, skip: u32, at: impl Fn(u32) -> Key) -> Vec<T> {
    let mut list = Vec::new(env);
    let top = total.saturating_sub(skip);
    for i in (top.saturating_sub(MAX_PAGE)..top).rev() {
        if let Some(line) = env.storage().persistent().get(&at(i)) { list.push_back(line); }
    }
    list
}

#[contract]
pub struct PromiseBook;

#[contractimpl]
impl PromiseBook {
    /// `code` is the hash of the account code that may write here.
    pub fn __constructor(env: Env, code: BytesN<32>) {
        env.storage().instance().set(&Key::Code, &code);
    }

    /// Called by an account when it promises something to `payee`.
    pub fn note(env: Env, account: Address, payee: Address, id: u32) {
        account.require_auth();
        let most = env.storage().max_ttl();
        env.deployer().extend_ttl_for_contract_instance(env.current_contract_address(), most / 2, most);
        let code: BytesN<32> = env.storage().instance().get(&Key::Code).unwrap();
        if account.executable() != Some(Executable::Wasm(code)) { panic_with_error!(&env, BookError::NotAnAccount); }
        if !env.storage().persistent().has(&Key::Known(account.clone())) {
            let n = count(&env, &Key::Accounts);
            keep(&env, &Key::Known(account.clone()), &true);
            keep(&env, &Key::AccountAt(n), &account);
            keep(&env, &Key::Accounts, &(n + 1));
        }
        let n = count(&env, &Key::Lines(payee.clone()));
        keep(&env, &Key::LineAt(payee.clone(), n), &Line { account, id });
        keep(&env, &Key::Lines(payee), &(n + 1));
    }

    /// Up to 50 promises to `payee`, newest first.
    pub fn promises(env: Env, payee: Address, skip: u32) -> Vec<Line> {
        page(&env, count(&env, &Key::Lines(payee.clone())), skip, |i| Key::LineAt(payee.clone(), i))
    }

    /// Up to 50 accounts, newest first.
    pub fn accounts(env: Env, skip: u32) -> Vec<Address> {
        page(&env, count(&env, &Key::Accounts), skip, Key::AccountAt)
    }

    pub fn code(env: Env) -> BytesN<32> {
        env.storage().instance().get(&Key::Code).unwrap()
    }
}
