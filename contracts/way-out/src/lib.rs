#![no_std]
//! WayOut: savers and borrowers of a lending pool let each other out when the pool has no cash.
//!
//! A saver signs one offer: what they hold, how long it can be taken, and the most they will give up. It names nobody and
//! gives up nothing while the pool can pay. When the pool has less cash than the offer, anyone can `mark` it. From that
//! ledger the discount rises in a line from zero, so the first taker who finds it worth it sets the price. When the cash
//! is back, anyone can clear the mark, and the next dry spell starts from zero again.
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
//!
//! What the mark cannot stop: the contract sees the pool only when someone calls it. If nobody clears a mark while there is
//! cash, whoever drains the pool twice for a moment still gets the discount, at most the one the saver signed. And for the
//! price of a fee, someone can put cash in, clear the mark and take the cash out again, so that the discount starts over.
use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, contractclient, panic_with_error, symbol_short,
    token, vec, xdr::ToXdr, Address, BytesN, Env, IntoVal, Symbol, Val, Vec,
};

#[path = "../../way-out-till/src/types.rs"]
pub mod types;
use types::{Door, Exit, FeeVaultClient, FlashLoan, How, Job, PoolClient, Request};

/// Everything the saver signs.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Offer {
    pub seller: Address,
    pub door: Door,
    pub asset: Address,
    pub amount: i128,
    /// First and last ledger the offer can be taken.
    pub start: u32,
    pub end: u32,
    /// Ledgers from the mark until the discount is `max_discount_bps`, at least 1.
    pub rise: u32,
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
    /// Amount, ledgers, discount or place make no sense, or the offers are not all in one asset.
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

/// The pool has less cash than the offer. The discount counts from this ledger.
#[contractevent]
pub struct Dry {
    #[topic]
    pub seller: Address,
    pub offer: BytesN<32>,
}

/// The pool can pay the offer again, so its mark is gone.
#[contractevent]
pub struct CashBack {
    #[topic]
    pub seller: Address,
    pub offer: BytesN<32>,
}

const TILL: Symbol = symbol_short!("TILL");
const BPS: i128 = 10_000;

/// Temporary storage, by the hash of the offer.
#[contracttype]
enum Key {
    Used(BytesN<32>),
    /// The ledger of the mark.
    Dry(BytesN<32>),
}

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

    /// Anyone shows which offers their pools cannot pay now, and which they can pay again. An offer that is not open or
    /// makes no sense is left out, so that it cannot stop the others.
    pub fn mark(env: Env, offers: Vec<Offer>) {
        let store = env.storage().temporary();
        for offer in offers.iter() {
            let Ok(cash) = cash_if_open(&env, &offer) else { continue };
            let hash = hash(&env, &offer);
            let key = Key::Dry(hash.clone());
            match (cash < offer.amount, store.has(&key)) {
                (true, false) => {
                    keep(&env, &key, &env.ledger().sequence(), &offer);
                    Dry { seller: offer.seller, offer: hash }.publish(&env);
                }
                (false, true) => {
                    store.remove(&key);
                    CashBack { seller: offer.seller, offer: hash }.publish(&env);
                }
                _ => {}
            }
        }
    }

    /// The ledger of an offer's mark. None when it has none.
    pub fn dry_since(env: Env, offer: Offer) -> Option<u32> {
        env.storage().temporary().get(&Key::Dry(hash(&env, &offer)))
    }

    /// Withdraw an offer that was signed and shared. It can then never be taken.
    pub fn cancel(env: Env, offer: Offer) {
        offer.seller.require_auth();
        if !makes_sense(&env, &offer) {
            panic_with_error!(&env, Error::BadOffer)
        }
        let offer_hash = close(&env, &offer);
        Cancelled { seller: offer.seller, offer: offer_hash }.publish(&env);
    }

    /// What the saver would get in this ledger. Fails when the offer cannot be taken now.
    pub fn price(env: Env, offer: Offer) -> i128 {
        let cash = cash_if_open(&env, &offer).unwrap_or_else(|e| panic_with_error!(&env, e));
        // With the cash back the saver could leave alone, even if nobody has cleared the mark yet.
        if cash >= offer.amount {
            return offer.amount;
        }
        let Some(since) = Self::dry_since(env.clone(), offer.clone()) else { return offer.amount };
        let risen = (env.ledger().sequence() - since).min(offer.rise);
        let bps = offer.max_discount_bps as i128 * risen as i128;
        offer.amount - offer.amount * bps / offer.rise as i128 / BPS
    }
}

fn makes_sense(env: &Env, offer: &Offer) -> bool {
    // An offer has to end while the network can still remember that it was used, about 180 days.
    let too_long = offer.end.saturating_sub(env.ledger().sequence()) >= env.storage().max_ttl() - 1;
    offer.amount > 0 && offer.end > offer.start && offer.rise > 0 && offer.max_discount_bps as i128 <= BPS && !too_long
}

/// The cash of the offer's pool, when the offer can be taken in this ledger.
fn cash_if_open(env: &Env, offer: &Offer) -> Result<i128, Error> {
    if !makes_sense(env, offer) {
        return Err(Error::BadOffer);
    }
    let now = env.ledger().sequence();
    if now < offer.start || now > offer.end {
        return Err(Error::NotOpen);
    }
    if env.storage().temporary().has(&Key::Used(hash(env, offer))) {
        return Err(Error::Used);
    }
    cash(env, offer).ok_or(Error::BadOffer)
}

/// None when the place or the asset does not answer like a vault or a token.
fn cash(env: &Env, offer: &Offer) -> Option<i128> {
    let pool = match &offer.door {
        Door::Blend(pool, _) => pool.clone(),
        Door::FeeVault(vault) => FeeVaultClient::new(env, vault).try_get_config().ok()?.ok()?.0,
    };
    token::Client::new(env, &offer.asset).try_balance(&pool).ok()?.ok()
}

fn hash(env: &Env, offer: &Offer) -> BytesN<32> {
    env.crypto().sha256(&offer.clone().to_xdr(env)).to_bytes()
}

/// Uses the offer up, and its mark goes with it.
fn close(env: &Env, offer: &Offer) -> BytesN<32> {
    let (hash, store) = (hash(env, offer), env.storage().temporary());
    let used = Key::Used(hash.clone());
    if store.has(&used) {
        panic_with_error!(env, Error::Used)
    }
    keep(env, &used, &true, offer);
    store.remove(&Key::Dry(hash.clone()));
    hash
}

/// Stores a value until the offer has expired by itself.
fn keep<V: IntoVal<Env, Val>>(env: &Env, key: &Key, value: &V, offer: &Offer) {
    let store = env.storage().temporary();
    store.set(key, value);
    let left = offer.end.saturating_sub(env.ledger().sequence()) + 1;
    store.extend_ttl(key, left, left);
}
