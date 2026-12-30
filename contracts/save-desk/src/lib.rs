#![no_std]
//! SaveDesk: an ordinary deposit that pays the savers who want to leave.
//!
//! `post` puts a signed SeatSwap offer where everyone can read it: in the contract's events. No server keeps the list.
//! `save` is a deposit. It takes the offers it is given first, each for less than it is worth, and puts the rest into
//! the pool or vault. The buyer ends up with exactly `amount` saved and never pays more than that.
//!
//! No admin, no upgrade, keeps no funds. `post` does not check an offer: whoever reads the list has to, and SeatSwap
//! refuses an offer that is used, cancelled, closed or not signed.
use soroban_sdk::{
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype, panic_with_error, vec, Address,
    Bytes, Env, Map, Vec,
};

/// Same types as SeatSwap's.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Door {
    Blend(Address, bool),
    FeeVault(Address),
    Shares(Address),
    DeFindex(Address),
}
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Offer {
    pub seller: Address,
    pub door: Door,
    pub asset: Address,
    pub amount: i128,
    pub start: u32,
    pub end: u32,
    pub max_discount_bps: u32,
    pub min_receive: i128,
    pub id: u64,
}
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Quote {
    pub value: i128,
    pub price: i128,
}
#[contractclient(name = "SeatClient")]
pub trait Seat {
    fn take(env: Env, offer: Offer, buyer: Address, max_price: i128) -> Quote;
}

#[contracttype]
#[derive(Clone)]
pub struct Request {
    pub address: Address,
    pub amount: i128,
    pub request_type: u32,
}
#[contracttype]
#[derive(Clone)]
pub struct Positions {
    pub collateral: Map<u32, i128>,
    pub liabilities: Map<u32, i128>,
    pub supply: Map<u32, i128>,
}
#[contractclient(name = "PoolClient")]
pub trait Pool {
    fn submit(env: Env, from: Address, spender: Address, to: Address, requests: Vec<Request>) -> Positions;
}
#[contractclient(name = "FeeVaultClient")]
pub trait FeeVault {
    fn deposit(env: Env, user: Address, amount: i128) -> i128;
}

/// Where to save.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Place {
    Pool(Address),
    FeeVault(Address),
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Saved {
    /// What the buyer paid in all, for `amount` of savings.
    pub paid: i128,
    /// The part of `amount` that came from savers who were leaving.
    pub from_offers: i128,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// The amount is zero or less.
    BadAmount = 21,
    /// An offer is for other savings than the buyer asked for.
    WrongPlace = 22,
    /// The offers add up to more than the buyer wants to save.
    TooMuch = 23,
    /// The text of an offer is empty or too long.
    BadPost = 24,
}

#[contractevent]
pub struct Posted {
    #[topic]
    pub place: Address,
    pub offer: Bytes,
}
#[contractevent]
pub struct Deposit {
    #[topic]
    pub buyer: Address,
    #[topic]
    pub place: Address,
    pub amount: i128,
    pub paid: i128,
    pub from_offers: i128,
}

const MAX_POST: u32 = 4_096;

#[contracttype]
enum Key {
    Seat,
}

#[contract]
pub struct SaveDesk;

#[contractimpl]
impl SaveDesk {
    pub fn __constructor(env: Env, seat: Address) {
        env.storage().instance().set(&Key::Seat, &seat);
    }

    /// Show a signed offer to everyone. `offer` is the text of its share link.
    pub fn post(env: Env, place: Address, offer: Bytes) {
        if offer.is_empty() || offer.len() > MAX_POST {
            panic_with_error!(&env, Error::BadPost)
        }
        Posted { place, offer }.publish(&env);
    }

    /// Save `amount`: take the offers first, then deposit what is left.
    pub fn save(env: Env, buyer: Address, place: Place, asset: Address, amount: i128, offers: Vec<Offer>) -> Saved {
        buyer.require_auth();
        if amount <= 0 {
            panic_with_error!(&env, Error::BadAmount)
        }
        let seat = SeatClient::new(&env, &env.storage().instance().get(&Key::Seat).unwrap());
        let (mut paid, mut from_offers) = (0, 0);
        for offer in offers.iter() {
            let here = match (&offer.door, &place) {
                (Door::Blend(a, _), Place::Pool(b)) | (Door::FeeVault(a), Place::FeeVault(b)) => a == b,
                _ => false,
            };
            if !here || offer.asset != asset {
                panic_with_error!(&env, Error::WrongPlace)
            }
            from_offers += offer.amount;
            if from_offers > amount {
                panic_with_error!(&env, Error::TooMuch)
            }
            // The most to pay is what the savings are worth, so a buyer never pays extra. SeatSwap gives the rest back.
            paid += seat.take(&offer, &buyer, &offer.amount).price;
        }
        // What is left does not depend on the prices, so the buyer can sign before knowing the ledger.
        let left = amount - from_offers;
        let at = match place {
            Place::Pool(pool) => {
                if left > 0 {
                    let supply = vec![&env, Request { address: asset, amount: left, request_type: 0 }];
                    PoolClient::new(&env, &pool).submit(&buyer, &buyer, &buyer, &supply);
                }
                pool
            }
            Place::FeeVault(vault) => {
                if left > 0 {
                    FeeVaultClient::new(&env, &vault).deposit(&buyer, &left);
                }
                vault
            }
        };
        let saved = Saved { paid: paid + left, from_offers };
        Deposit { buyer, place: at, amount, paid: saved.paid, from_offers }.publish(&env);
        saved
    }
}
