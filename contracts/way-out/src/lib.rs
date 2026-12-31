#![no_std]
//! WayOut: savers and borrowers of a lending pool let each other out when the pool has no cash.
//!
//! A saver signs one offer: what they hold, how long it is open, and the most they will give up. It names nobody. The
//! discount starts at zero and rises in a line until `end`, so the first taker who finds it worth it sets the price. When
//! the pool has the cash to pay the saver anyway, there is no discount.
//! Whoever takes offers brings the money, in one of three ways:
//!  - `Move`: a borrower takes their loan to another pool. The new pool lends the money, it pays the old loan back, and
//!    the same money leaves the old pool as the savers' withdrawals. The borrower needs no money of their own;
//!  - `Repay`: a borrower pays back part of their loan;
//!  - `Save`: a new saver takes the places. Works only while the pool still accepts deposits.
//! The old pool ends with at least the cash it had, so this works when a normal withdrawal is refused, and `Move` and
//! `Repay` work even in a frozen pool. Blend V2 deposits cannot be transferred and no pool has to agree or change.
//!
//! No admin, no fee, no funds kept, no way to change the code. A saver's signature covers the exact offer and the exact
//! calls made on their savings. The contract does not check that a pool or vault is honest, so an app must show only
//! those it knows. A false one can cost the taker who picked it, never the savers next to it.
use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, contractclient, panic_with_error, symbol_short,
    token, vec, xdr::ToXdr, Address, BytesN, Env, IntoVal, Symbol, Vec,
};

#[path = "../../way-out-till/src/types.rs"]
pub mod types;
use types::{Door, Exit, FlashLoan, How, Job, PoolClient, Request};

/// Everything the saver signs.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Offer {
    pub seller: Address,
    pub door: Door,
    pub asset: Address,
    pub amount: i128,
    /// First and last ledger the offer can be taken. The discount is 0 at `start` and `max_discount_bps` at `end`.
    pub start: u32,
    pub end: u32,
    pub max_discount_bps: u32,
    /// Lets a saver sign several equal offers, so that small loans can each take a part.
    pub id: u64,
}

#[contractclient(name = "TillClient")]
#[allow(dead_code)]
trait Till {
    fn run(env: Env, job: Job);
    fn prepare(env: Env, job: Job);
    fn done(env: Env);
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// Amount, ledgers or discount make no sense, or the offers are not all in one asset.
    BadOffer = 1,
    /// Before `start` or after `end`.
    NotOpen = 2,
    /// Already taken or cancelled.
    Used = 3,
    /// The discounts add up to less than the taker asked for.
    TooDear = 4,
    /// The pools or amounts of a move make no sense.
    BadMove = 5,
}

#[contractevent]
pub struct LetOut {
    #[topic]
    pub seller: Address,
    #[topic]
    pub taker: Address,
    pub amount: i128,
    pub price: i128,
}

#[contractevent]
pub struct Cancelled {
    #[topic]
    pub seller: Address,
    pub offer: BytesN<32>,
}

const TILL: Symbol = symbol_short!("TILL");
const BPS: i128 = 10_000;

#[contract]
pub struct WayOut;

#[contractimpl]
impl WayOut {
    pub fn __constructor(env: Env, till: Address) {
        env.storage().instance().set(&TILL, &till);
    }

    /// Take offers together: all of them or none. Returns what the taker gains, the sum of the discounts, which must be
    /// at least `min_gain`.
    pub fn take(env: Env, offers: Vec<Offer>, taker: Address, how: How, min_gain: i128) -> i128 {
        taker.require_auth();
        let asset = offers.first().unwrap_or_else(|| panic_with_error!(&env, Error::BadOffer)).asset;
        let (mut exits, mut gain) = (vec![&env], 0);
        for offer in offers.iter() {
            offer.seller.require_auth_for_args(vec![&env, offer.clone().into_val(&env)]);
            if offer.asset != asset {
                panic_with_error!(&env, Error::BadOffer)
            }
            let price = Self::price(env.clone(), offer.clone());
            close(&env, &offer);
            gain += offer.amount - price;
            LetOut { seller: offer.seller.clone(), taker: taker.clone(), amount: offer.amount, price }.publish(&env);
            exits.push_back(Exit { seller: offer.seller, door: offer.door, amount: offer.amount, price });
        }
        if gain < min_gain {
            panic_with_error!(&env, Error::TooDear)
        }

        let contract: Address = env.storage().instance().get(&TILL).unwrap();
        let till = TillClient::new(&env, &contract);
        let job = Job { taker: taker.clone(), asset: asset.clone(), how: how.clone(), exits };
        let How::Move(m) = how else {
            till.run(&job);
            return gain;
        };
        if m.from == m.to || m.repay <= 0 || m.deposit <= 0 || m.deposit > m.withdraw {
            panic_with_error!(&env, Error::BadMove)
        }
        // The new pool pulls the collateral with an allowance that ends at zero. Its last ledger is rounded, so that a
        // signature still fits when the transaction lands a few ledgers later.
        let until = (env.ledger().sequence() / 1000 + 2) * 1000;
        token::Client::new(&env, &m.collateral).approve(&taker, &m.to, &m.deposit, &until);
        till.prepare(&job);
        let loan = FlashLoan { amount: m.repay, asset, contract };
        let ask = vec![&env, Request { address: m.collateral, amount: m.deposit, request_type: 2 }];
        // Blend itself refuses when the loan on the new pool, or what is left on the old one, is not healthy.
        PoolClient::new(&env, &m.to).flash_loan(&taker, &loan, &ask);
        till.done();
        gain
    }

    /// Withdraw an offer that was signed and shared. It can then never be taken.
    pub fn cancel(env: Env, offer: Offer) {
        offer.seller.require_auth();
        check(&env, &offer);
        let offer_hash = close(&env, &offer);
        Cancelled { seller: offer.seller, offer: offer_hash }.publish(&env);
    }

    /// What the saver would get in this ledger. Fails when the offer cannot be taken now.
    pub fn price(env: Env, offer: Offer) -> i128 {
        check(&env, &offer);
        let now = env.ledger().sequence();
        if now < offer.start || now > offer.end {
            panic_with_error!(&env, Error::NotOpen)
        }
        if env.storage().temporary().has(&hash(&env, &offer)) {
            panic_with_error!(&env, Error::Used)
        }
        // Cash came back, so the saver could leave alone. Without this, anyone could take the offer for its discount.
        if token::Client::new(&env, &offer.asset).balance(&offer.door.pool(&env)) >= offer.amount {
            return offer.amount;
        }
        let bps = offer.max_discount_bps as i128 * (now - offer.start) as i128;
        offer.amount - offer.amount * bps / (offer.end - offer.start) as i128 / BPS
    }
}

fn check(env: &Env, offer: &Offer) {
    // An offer has to end while the network can still remember that it was used, about 180 days.
    let too_long = offer.end.saturating_sub(env.ledger().sequence()) >= env.storage().max_ttl() - 1;
    if offer.amount <= 0 || offer.end <= offer.start || offer.max_discount_bps as i128 > BPS || too_long {
        panic_with_error!(env, Error::BadOffer)
    }
}

fn hash(env: &Env, offer: &Offer) -> BytesN<32> {
    env.crypto().sha256(&offer.clone().to_xdr(env)).to_bytes()
}

/// Marks the offer used until it has expired by itself.
fn close(env: &Env, offer: &Offer) -> BytesN<32> {
    let key = hash(env, offer);
    let store = env.storage().temporary();
    if store.has(&key) {
        panic_with_error!(env, Error::Used)
    }
    store.set(&key, &true);
    let left = offer.end.saturating_sub(env.ledger().sequence()) + 1;
    store.extend_ttl(&key, left, left);
    key
}
