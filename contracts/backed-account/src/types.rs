use soroban_sdk::{contracterror, contractevent, contracttype, Address};

/// Fixed at deploy. No admin, no upgrade.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Config {
    /// Locks the XLM, makes the promises and owes the loan.
    pub sponsor: Address,
    pub pool: Address,
    /// The backstop of `pool`. Its exits are the early sign that the pool will stop lending.
    pub backstop: Address,
    pub debt_asset: Address,
    pub coll_asset: Address,
    /// A second price source. The sponsor's own actions use the worse of the two prices.
    pub ref_oracle: Address,
    /// Oldest price accepted, in seconds.
    pub max_price_age: u64,
    /// Where every promise is listed, so its payee and a keeper can find it. See contracts/promise-book.
    pub book: Option<Address>,
}

/// Pay that opens second by second from `start` to `end`, but never past `held`.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Pay {
    pub payee: Address,
    /// May call `secure` for the payee. It can never move money anywhere else.
    pub watcher: Option<Address>,
    pub total: i128,
    pub start: u64,
    pub end: u64,
    /// How far ahead the pay is held in cash, in seconds.
    pub period: u64,
    /// A firm promise cannot be stopped by the sponsor, only given up by the payee.
    pub firm: bool,
    /// Cash set aside for the payee so far, the drawn part included. Pay never opens past it.
    pub held: i128,
    pub drawn: i128,
    /// When this pay last took its part of a shortage. See `Shortage`.
    pub shared: u64,
}

/// The XLM no longer carries all promised pay. Everyone gets the same part of what is still missing, once an hour, so
/// that being served first, or a second promise to a friend of the owner, takes nothing from anybody else.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Shortage {
    pub since: u64,
    /// What the XLM could carry then, over all the pay that was not in cash. 7 decimals.
    pub part: i128,
}

/// USDC a person may spend at once until `expires`, borrowed when it is spent.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Limit {
    pub payee: Address,
    pub amount: i128,
    pub spent: i128,
    pub expires: u64,
    pub active: bool,
}

/// Sums over all promises, so no call has to loop.
#[contracttype]
#[derive(Clone, Debug, Default, Eq, PartialEq)]
pub struct Totals {
    /// Promised pay that is not in cash yet: the sum of `total - held`.
    pub pay_open: i128,
    /// Limits that are not spent yet: the sum of `amount - spent` over active limits.
    pub limit_open: i128,
    /// USDC here that belongs to payees: the sum of `held - drawn`.
    pub cash: i128,
    pub next_id: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum DataKey {
    Config,
    Totals,
    Mark,
    Shortage,
    Pay(u32),
    Limit(u32),
}

/// Why pay may be moved into cash early.
#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Alarm {
    Calm = 0,
    /// The locked XLM covers the loan and the promised pay 1.15 times or less.
    Price = 1,
    /// The pool has little left to lend.
    PoolBusy = 2,
    /// A fifth of the backstop is queued to leave. Blend stops new loans at 30%.
    BackstopLeaving = 3,
    /// Too late to borrow: the pool has stopped lending or a price is old. Only held pay is safe.
    Blocked = 4,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Account {
    pub collateral: i128,
    pub debt: i128,
    pub totals: Totals,
    /// Locked XLM over loan and promises, 7 decimals, the way Blend counts it. 0 when a price is missing.
    pub cover: i128,
    /// USDC the sponsor can still promise or borrow.
    pub room: i128,
    /// USDC the pool would lend this account right now.
    pub lendable: i128,
    pub alarm: Alarm,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PayView {
    pub pay: Pay,
    /// What the payee can draw now.
    pub available: i128,
    /// Cash set aside and not drawn.
    pub cash: i128,
    /// Every second worked up to here is already in cash.
    pub paid_until: u64,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    BadConfig = 1,
    BadAmount = 2,
    BadDates = 3,
    BadRecipient = 4,
    NotFound = 5,
    /// More than has been earned and held, or more than is left of the limit.
    TooMuch = 6,
    /// The locked XLM would no longer cover the loan and every promise 1.30 times.
    NotCovered = 7,
    /// A price is missing, zero, in the future or too old.
    BadPrice = 8,
    /// The pool cannot lend what has to be set aside.
    PoolCannotLend = 9,
    /// Everything that may be set aside now already is.
    NothingToHold = 10,
    /// Only the payee or their watcher.
    NotTheirs = 11,
    /// A firm promise cannot be stopped.
    Firm = 12,
    /// The limit was ended or has expired.
    LimitEnded = 13,
    /// Spending this limit would put promised pay at risk, and pay comes first.
    PayComesFirst = 14,
    /// This pay has taken its part of a shortage. It can take more an hour after the first one did.
    PartTaken = 15,
}

// Each event has the person as its second topic, so a payee can be searched by address.
#[contractevent]
pub struct PayOpened {
    #[topic]
    pub payee: Address,
    pub id: u32,
    pub total: i128,
    pub start: u64,
    pub end: u64,
}
#[contractevent]
pub struct PayHeld {
    #[topic]
    pub payee: Address,
    pub id: u32,
    pub amount: i128,
    pub held: i128,
    pub alarm: Alarm,
}
#[contractevent]
pub struct PayDrawn {
    #[topic]
    pub payee: Address,
    pub id: u32,
    pub to: Address,
    pub amount: i128,
}
#[contractevent]
pub struct PayStopped {
    #[topic]
    pub payee: Address,
    pub id: u32,
    pub total: i128,
}
#[contractevent]
pub struct PayReleased {
    #[topic]
    pub payee: Address,
    pub id: u32,
    pub returned: i128,
}
#[contractevent]
pub struct LimitGranted {
    #[topic]
    pub payee: Address,
    pub id: u32,
    pub amount: i128,
    pub expires: u64,
}
#[contractevent]
pub struct LimitSpent {
    #[topic]
    pub payee: Address,
    pub id: u32,
    pub to: Address,
    pub amount: i128,
}
#[contractevent]
pub struct LimitClosed {
    #[topic]
    pub payee: Address,
    pub id: u32,
}
#[contractevent]
pub struct Moved {
    #[topic]
    pub who: Address,
    /// What was asked for: positive for XLM in and USDC repaid, negative for XLM out and USDC borrowed. Blend may move
    /// less when the position or the loan is smaller.
    pub xlm: i128,
    pub usdc: i128,
}
