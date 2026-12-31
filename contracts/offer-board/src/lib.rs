#![no_std]
//! OfferBoard: a public list of open WayOut offers (contracts/way-out), so that a borrower finds stuck savers without a
//! link. A saver posts the offer they signed, a borrower reads the list of a pool and takes what fits their loan.
//!
//! No admin, no fee, no funds, no way to change the code. The board gives no rights: an offer can be taken without it,
//! and taking a row down does not cancel the offer. For that the saver calls WayOut.
//!
//! A place on the board needs savings: the board reads in the pool or vault that the saver has the amount. In a dry pool
//! those savings cannot leave, so 64 false rows need 64 real deposits. A deposit that did leave makes its row dead, and
//! anyone can clean it. Fee vaults count only with the code that is on Mainnet, because a false vault could name any pool
//! and any savings.
use soroban_sdk::{
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype, panic_with_error, Address, Bytes,
    Env, Executable, Vec,
};

#[path = "../../way-out-till/src/types.rs"]
pub mod types;
use types::{Door, FeeVaultClient};

mod pool {
    soroban_sdk::contractimport!(
        file = "../blend-wasm/pool_v2.0.0.wasm",
        sha256 = "a41fc53d6753b6c04eb15b021c55052366a4c8e0e21bc72700f461264ec1350e"
    );
}

/// The offer of WayOut, field for field. A copy, because compiling WayOut's own file would put its calls into this
/// contract. The tests turn one into the other and call the real WayOut with it.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Offer {
    pub seller: Address,
    pub door: Door,
    pub asset: Address,
    pub amount: i128,
    pub start: u32,
    pub end: u32,
    pub rise: u32,
    pub max_discount_bps: u32,
    pub id: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Row {
    pub offer: Offer,
    /// The saver's signed authorization as XDR, as they sent it. The contract cannot check it, so a reader must compare
    /// it with the offer. A false one only makes the borrower's transaction fail.
    pub signature: Bytes,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Page {
    pub rows: Vec<Row>,
    /// Where the next page starts. None at the end of the list.
    pub next: Option<u32>,
}

/// What the list keeps of a row: its number, seller, amount and last ledger. Numbers only grow along the list, so a page
/// stays right when rows before it go.
#[contracttype]
#[derive(Clone)]
pub struct Slot(u32, Address, i128, u32);

#[contracttype]
enum Key {
    WayOut,
    /// Pool and asset: the list of slots.
    List(Address, Address),
    /// Pool, asset and seller.
    Row(Address, Address, Address),
}

#[contractclient(name = "WayOutClient")]
#[allow(dead_code)]
trait WayOut {
    fn price(env: Env, offer: Offer) -> i128;
}
#[contractclient(name = "VaultSavingsClient")]
#[allow(dead_code)]
trait VaultSavings {
    fn get_underlying_tokens(env: Env, user: Address) -> i128;
}

/// Numbers of their own, so that they are not mixed up with those of WayOut.
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// The signature is empty or longer than 4096 bytes.
    BadSignature = 21,
    /// WayOut gives no price: the offer makes no sense, is not open, or was taken or cancelled.
    NotOpen = 22,
    /// The seller has less in this pool or vault than the offer says.
    NoDeposit = 23,
    /// The fee vault does not run the code this board knows, or holds another asset.
    UnknownVault = 24,
    /// 64 rows, and none of them is smaller than this offer.
    Full = 25,
    /// This offer is not on the board.
    NoRow = 26,
    /// The offer can still be taken, so only its seller can take the row down.
    StillLive = 27,
}

#[contractevent]
pub struct Posted {
    #[topic]
    pub pool: Address,
    #[topic]
    pub asset: Address,
    #[topic]
    pub seller: Address,
    pub amount: i128,
    pub end: u32,
}

/// The row is gone: taken down, cleaned, or pushed out by a larger one. An ended row goes without an event.
#[contractevent]
pub struct Removed {
    #[topic]
    pub pool: Address,
    #[topic]
    pub asset: Address,
    #[topic]
    pub seller: Address,
}

const MAX_ROWS: u32 = 64;
const MAX_PAGE: u32 = 16;
/// How many of the oldest rows a post to a full board looks at. Each look calls WayOut and the pool.
const LOOK: usize = 4;
/// Blend's fee vault on Mainnet, contracts/blend-wasm/fee_vault_mainnet.wasm.
#[rustfmt::skip]
const FEE_VAULT: [u8; 32] = [
    0x24, 0xfd, 0x22, 0x1d, 0xfd, 0xc1, 0xf2, 0x9a, 0x69, 0xeb, 0x78, 0x40, 0xf0, 0xef, 0x7c, 0x6b,
    0x91, 0xad, 0xdd, 0x75, 0x03, 0xb4, 0x68, 0x93, 0x56, 0x0b, 0x5a, 0x2b, 0x56, 0xf6, 0xc7, 0x65,
];

#[contract]
pub struct OfferBoard;

#[contractimpl]
impl OfferBoard {
    pub fn __constructor(env: Env, way_out: Address) {
        env.storage().instance().set(&Key::WayOut, &way_out);
    }

    /// Show a signed offer. A seller has one row per pool and asset, and a new one replaces it. The signature is stored
    /// as it comes and is not checked here.
    pub fn post(env: Env, offer: Offer, signature: Bytes) {
        offer.seller.require_auth();
        if signature.is_empty() || signature.len() > 4096 {
            panic_with_error!(&env, Error::BadSignature)
        }
        let pool = match &offer.door {
            Door::Blend(pool, _) => pool.clone(),
            Door::FeeVault(vault) => {
                let known = matches!(vault.executable(), Some(Executable::Wasm(code)) if code.to_array() == FEE_VAULT);
                if !known || FeeVaultClient::new(&env, vault).get_config().1 != offer.asset {
                    panic_with_error!(&env, Error::UnknownVault)
                }
                offer.door.pool(&env)
            }
        };
        if !answers(&env, &offer) {
            panic_with_error!(&env, Error::NotOpen)
        }
        if !holds(&env, &offer) {
            panic_with_error!(&env, Error::NoDeposit)
        }

        let board = Board { env: &env, pool, asset: offer.asset.clone() };
        let mut slots = board.slots();
        if let Some(i) = place(&slots, &offer.seller) {
            slots.remove(i);
        }
        if slots.len() >= MAX_ROWS {
            let dead = slots.iter().take(LOOK).position(|s| !board.row(&s.1).is_some_and(|r| live(&env, &r.offer)));
            let i = dead.map(|i| i as u32).unwrap_or_else(|| {
                let (i, least) = slots.iter().enumerate().min_by_key(|(_, s)| s.2).unwrap();
                if offer.amount <= least.2 {
                    panic_with_error!(&env, Error::Full)
                }
                i as u32
            });
            board.drop_row(&mut slots, i);
        }
        slots.push_back(Slot(slots.last().map_or(0, |s| s.0 + 1), offer.seller.clone(), offer.amount, offer.end));

        // WayOut gives no price to an offer that ends later than storage can last. The list outlives every row by a day.
        let left = offer.end - env.ledger().sequence();
        let (key, list) = (board.row_key(&offer.seller), board.list_key());
        env.storage().persistent().set(&list, &slots);
        let keep = (left + 17_280).min(env.storage().max_ttl());
        env.storage().persistent().extend_ttl(&list, keep, keep);
        let Board { pool, asset, .. } = board;
        Posted { pool, asset, seller: offer.seller.clone(), amount: offer.amount, end: offer.end }.publish(&env);
        env.storage().temporary().set(&key, &Row { offer, signature });
        env.storage().temporary().extend_ttl(&key, left, left);
    }

    /// The offers that WayOut has a price for now, oldest first. Looks at `limit` rows, at most 16, from number `from` on,
    /// and leaves out the others, so a page can be short, or empty, and still have a next one. Start with 0.
    /// It does not read the savings again, which would take more memory than one call may use. A row whose savings are gone
    /// stays until someone cleans it. For the same reason a page of 16 can be too long when many rows are vaults.
    pub fn list(env: Env, pool: Address, asset: Address, from: u32, limit: u32) -> Page {
        let board = Board { env: &env, pool, asset };
        let (mut rows, mut looked) = (Vec::new(&env), 0);
        for slot in board.slots().iter().filter(|s| s.0 >= from) {
            if looked == limit.clamp(1, MAX_PAGE) {
                return Page { rows, next: Some(slot.0) };
            }
            looked += 1;
            if let Some(row) = board.row(&slot.1).filter(|r| answers(&env, &r.offer)) {
                rows.push_back(row);
            }
        }
        Page { rows, next: None }
    }

    /// Rows that have not ended. Taken or cancelled ones count until someone cleans them.
    pub fn count(env: Env, pool: Address, asset: Address) -> u32 {
        Board { env: &env, pool, asset }.slots().len()
    }

    /// The seller takes the row down. The signed offer stays valid: to stop it, cancel it on WayOut.
    pub fn remove(env: Env, offer: Offer) {
        offer.seller.require_auth();
        let board = Board { env: &env, pool: offer.door.pool(&env), asset: offer.asset.clone() };
        if !board.row(&offer.seller).is_some_and(|r| r.offer == offer) {
            panic_with_error!(&env, Error::NoRow)
        }
        board.take_down(&offer.seller);
    }

    /// Anyone takes down a dead row: WayOut gives it no price, or the savings behind it are gone.
    pub fn clean(env: Env, pool: Address, asset: Address, seller: Address) {
        let board = Board { env: &env, pool, asset };
        let row = board.row(&seller).unwrap_or_else(|| panic_with_error!(&env, Error::NoRow));
        if live(&env, &row.offer) {
            panic_with_error!(&env, Error::StillLive)
        }
        board.take_down(&seller);
    }
}

/// The rows of one pool and asset.
struct Board<'a> {
    env: &'a Env,
    pool: Address,
    asset: Address,
}

impl Board<'_> {
    fn list_key(&self) -> Key {
        Key::List(self.pool.clone(), self.asset.clone())
    }
    fn row_key(&self, seller: &Address) -> Key {
        Key::Row(self.pool.clone(), self.asset.clone(), seller.clone())
    }
    /// The slots whose offers have not ended. The others are gone from storage, or soon will be.
    fn slots(&self) -> Vec<Slot> {
        let all: Vec<Slot> = self.env.storage().persistent().get(&self.list_key()).unwrap_or(Vec::new(self.env));
        let (now, mut open) = (self.env.ledger().sequence(), Vec::new(self.env));
        all.iter().filter(|s| s.3 >= now).for_each(|s| open.push_back(s));
        open
    }
    fn row(&self, seller: &Address) -> Option<Row> {
        let row: Option<Row> = self.env.storage().temporary().get(&self.row_key(seller));
        row.filter(|r| r.offer.end >= self.env.ledger().sequence())
    }
    fn take_down(&self, seller: &Address) {
        let mut slots = self.slots();
        if let Some(i) = place(&slots, seller) {
            self.drop_row(&mut slots, i);
            self.env.storage().persistent().set(&self.list_key(), &slots);
        }
    }
    fn drop_row(&self, slots: &mut Vec<Slot>, i: u32) {
        let seller = slots.get_unchecked(i).1;
        slots.remove(i);
        self.env.storage().temporary().remove(&self.row_key(&seller));
        Removed { pool: self.pool.clone(), asset: self.asset.clone(), seller }.publish(self.env);
    }
}

fn place(slots: &Vec<Slot>, seller: &Address) -> Option<u32> {
    slots.iter().position(|s| s.1 == *seller).map(|i| i as u32)
}

fn live(env: &Env, offer: &Offer) -> bool {
    answers(env, offer) && holds(env, offer)
}

fn answers(env: &Env, offer: &Offer) -> bool {
    let way_out: Address = env.storage().instance().get(&Key::WayOut).unwrap();
    matches!(WayOutClient::new(env, &way_out).try_price(offer), Ok(Ok(_)))
}

/// WayOut finds out only when the offer is taken whether the savings are there. The board asks before.
fn holds(env: &Env, offer: &Offer) -> bool {
    let has = match &offer.door {
        Door::Blend(pool, collateral) => {
            let pool = pool::Client::new(env, pool);
            let (all, reserve) = (pool.get_positions(&offer.seller), pool.get_reserve(&offer.asset));
            let saved = if *collateral { all.collateral } else { all.supply };
            saved.get(reserve.config.index).unwrap_or(0) * reserve.data.b_rate / 1_000_000_000_000
        }
        Door::FeeVault(vault) => VaultSavingsClient::new(env, vault).get_underlying_tokens(&offer.seller),
    };
    has >= offer.amount
}
