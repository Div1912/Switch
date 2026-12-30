#![no_std]
//! BackedAccount: one lock of XLM behind everything its owner promises to other people.
//!
//! The owner (`sponsor`) locks XLM in a Blend V2 pool once. Salaries, dated bills and spending limits all stand on it.
//!
//!  1. Pay opens only as far as it is already in cash. It opens second by second, but never past the USDC that is held
//!     here for that person. `top_up` borrows one period ahead, so with a keeper running a day is paid for before it is
//!     worked. If a period could not be held, the pay stops opening there, and the payee sees that date in advance.
//!  2. A promise counts as debt. The owner cannot promise, borrow or unlock unless the XLM still covers the loan and
//!     every open promise 1.30 times.
//!  3. Pay can be moved into cash early. When cover falls to 1.15 anyone may do it. When the pool is about to stop
//!     lending, the payee or their watcher may.
//!
//! Drawing held pay calls neither Blend nor a price source, so a price fall, a frozen pool or a liquidation cannot stop
//! it. Later pay is only covered, not safe: a sudden fall or freeze can come before anyone acts. When the XLM no longer
//! carries all of it, everyone gets the same part. When the pool itself has too little left, whoever is held first gets it.
//! docs/backed-pay.md has the replay on real XLM prices behind 1.30 and 1.15.
//! No admin, no upgrade, no fee. Testnet only, unaudited.
mod market;
mod types;

pub use market::{blend_pool, Asset, PoolBackstopData, PriceData};
pub use types::*;

use market::{Position, Prices, SCALAR_7};
use soroban_sdk::{contract, contractclient, contractimpl, panic_with_error, token, Address, Env, IntoVal, Val, Vec};

/// Cover needed for a new promise, a loan or taking XLM out. 7 decimals.
pub const COVER_TO_PROMISE: i128 = 1_3000000;
/// Cover at which anyone may move pay into cash.
pub const COVER_ALARM: i128 = 1_1500000;
/// How close to the pool's own use limit counts as busy.
const BUSY: i128 = 0_0500000;
/// How long one sharing of a shortage lasts, in seconds.
const HOUR: u64 = 3_600;
const BACKSTOP_ALARM: i128 = 0_2000000;
/// The largest single promise, 100 billion USDC, so that no product or sum below can overflow.
const MOST: i128 = 1_000_000_000_000_000_000;

fn fail(env: &Env, e: Error) -> ! {
    panic_with_error!(env, e)
}

// ---------- storage ----------
/// Renews this account's own entry on every call. The code is shared by all accounts and its rent is far above a normal
/// fee (127 XLM for 180 days on Testnet), so no single caller is made to pay it: `scripts/backed-keeper.ts` does.
fn config(env: &Env) -> Config {
    let most = env.storage().max_ttl();
    env.deployer().extend_ttl_for_contract_instance(env.current_contract_address(), most / 2, most);
    env.storage().instance().get(&DataKey::Config).unwrap()
}
fn totals(env: &Env) -> Totals {
    env.storage().instance().get(&DataKey::Totals).unwrap_or_default()
}
fn set_totals(env: &Env, t: &Totals) {
    env.storage().instance().set(&DataKey::Totals, t);
}
/// Kept for as long as the network allows and renewed on every touch, so held pay outlives a quiet payee.
fn keep(env: &Env, key: &DataKey, value: &impl IntoVal<Env, Val>) {
    let most = env.storage().max_ttl();
    env.storage().persistent().set(key, value);
    env.storage().persistent().extend_ttl(key, most / 2, most);
}
fn pay(env: &Env, id: u32) -> Pay {
    env.storage().persistent().get(&DataKey::Pay(id)).unwrap_or_else(|| fail(env, Error::NotFound))
}
fn limit(env: &Env, id: u32) -> Limit {
    env.storage().persistent().get(&DataKey::Limit(id)).unwrap_or_else(|| fail(env, Error::NotFound))
}
fn new_id(t: &mut Totals) -> u32 {
    t.next_id += 1;
    t.next_id - 1
}

// ---------- rules ----------
impl Pay {
    /// What the plan alone says has been earned at `at`, held or not. Rounds down.
    fn planned(&self, at: u64) -> i128 {
        if at >= self.end {
            self.total
        } else if at <= self.start {
            0
        } else {
            // fits: a total is at most `MOST`, about 2^60, and a time is below 2^64
            self.total * (at - self.start) as i128 / (self.end - self.start) as i128
        }
    }
    /// Rule 1: pay never opens past the cash held for it.
    fn earned(&self, at: u64) -> i128 {
        self.planned(at).min(self.held)
    }
    fn paid_until(&self) -> u64 {
        if self.held >= self.total {
            self.end
        } else {
            self.start + (self.held * (self.end - self.start) as i128 / self.total) as u64
        }
    }
}

/// Rule 2, for every action that makes the account weaker.
fn require_cover(env: &Env, c: &Config, t: &Totals, (position, prices): &(Position, Option<Prices>)) {
    let promised = t.pay_open + t.limit_open;
    if position.debt + promised == 0 { return; }
    if position.cover(promised, market::cautious_prices(env, c, *prices)) < COVER_TO_PROMISE { fail(env, Error::NotCovered); }
}

/// Limits are left out: they are refused before they can harm pay, so they must not ring the alarm either.
fn alarm(env: &Env, c: &Config, t: &Totals, position: &Position, prices: Option<Prices>) -> Alarm {
    let Some(prices) = prices else { return Alarm::Blocked };
    if !position.lending { return Alarm::Blocked; }
    if position.cover(t.pay_open, prices) <= COVER_ALARM { return Alarm::Price; }
    if position.used >= position.max_used - BUSY || position.pool_room < 2 * t.pay_open { return Alarm::PoolBusy; }
    if market::backstop_leaving(env, c) >= BACKSTOP_ALARM { return Alarm::BackstopLeaving; }
    Alarm::Calm
}

/// Rule 3. Sets USDC aside for one payee: one period ahead in calm times, everything when an alarm that this caller may
/// use is on. Takes what the pool can lend, so a part is held when all of it does not fit.
fn hold(env: &Env, c: &Config, id: u32, theirs: bool) -> i128 {
    let (mut p, t) = (pay(env, id), totals(env));
    let (position, prices) = market::read(env, c);
    let why = alarm(env, c, &t, &position, prices);
    let all = why == Alarm::Price || (theirs && matches!(why, Alarm::PoolBusy | Alarm::BackstopLeaving));
    let target = if all { p.total } else { p.planned(env.ledger().timestamp().saturating_add(p.period)) };
    if target <= p.held { fail(env, Error::NothingToHold); }
    let Some(prices) = prices else { fail(env, Error::BadPrice) };
    let mut amount = target - p.held;
    if why == Alarm::Price {
        // Only the price decides whether this is a shortage. What the pool has left can be pushed around.
        let carried = position.room(0, prices, market::EDGE);
        if carried < t.pay_open { amount = share(env, &mut p, amount, carried, t.pay_open); }
    }
    let amount = amount.min(position.lendable(prices));
    if amount <= 0 { fail(env, Error::PoolCannotLend); }
    borrow_for(env, c, id, p, t, amount, why);
    amount
}

/// The part of `missing` that this pay may take in a shortage, the same part for everybody.
fn share(env: &Env, p: &mut Pay, missing: i128, carried: i128, pay_open: i128) -> i128 {
    let now = env.ledger().timestamp();
    let shortage = match env.storage().instance().get::<_, Shortage>(&DataKey::Shortage) {
        Some(s) if now - s.since < HOUR => s,
        _ => Shortage { since: now, part: carried * SCALAR_7 / pay_open },
    };
    if p.shared >= shortage.since { fail(env, Error::PartTaken); }
    p.shared = now;
    env.storage().instance().set(&DataKey::Shortage, &shortage);
    missing * shortage.part / SCALAR_7
}

/// Borrows `amount` and keeps it here as cash of this payee.
fn borrow_for(env: &Env, c: &Config, id: u32, p: Pay, t: Totals, amount: i128, why: Alarm) {
    let me = env.current_contract_address();
    market::submit(env, c, &me, &me, market::BORROW, &c.debt_asset, amount);
    add_cash(env, id, p, t, amount, why);
}

fn add_cash(env: &Env, id: u32, mut p: Pay, mut t: Totals, amount: i128, why: Alarm) {
    p.held += amount;
    t.pay_open -= amount;
    t.cash += amount;
    keep(env, &DataKey::Pay(id), &p);
    set_totals(env, &t);
    PayHeld { payee: p.payee, id, amount, held: p.held, alarm: why }.publish(env);
}

fn require_recipient(env: &Env, c: &Config, to: &Address) {
    if *to == env.current_contract_address() || *to == c.pool { fail(env, Error::BadRecipient); }
}

fn end_limit(env: &Env, id: u32, mut l: Limit) {
    let mut t = totals(env);
    t.limit_open -= l.amount - l.spent;
    l.active = false;
    set_totals(env, &t);
    keep(env, &DataKey::Limit(id), &l);
    LimitClosed { payee: l.payee, id }.publish(env);
}

#[contractclient(name = "BookClient")]
#[allow(dead_code)]
trait Book {
    fn note(env: Env, account: Address, payee: Address, id: u32);
}

/// Lists a new promise where its payee and a keeper look for it.
fn note(env: &Env, c: &Config, payee: &Address, id: u32) {
    if let Some(book) = &c.book { BookClient::new(env, book).note(&env.current_contract_address(), payee, &id); }
}

#[contract]
pub struct BackedAccount;

#[contractimpl]
impl BackedAccount {
    pub fn __constructor(env: Env, config: Config) {
        if config.max_price_age == 0 || config.debt_asset == config.coll_asset || config.pool == config.debt_asset {
            fail(&env, Error::BadConfig);
        }
        env.storage().instance().set(&DataKey::Config, &config);
    }

    // ---------- the owner's side ----------
    /// XLM goes from the owner straight into the account's Blend position.
    pub fn deposit_collateral(env: Env, amount: i128) {
        let c = config(&env);
        c.sponsor.require_auth();
        if amount <= 0 { fail(&env, Error::BadAmount); }
        market::submit(&env, &c, &c.sponsor, &env.current_contract_address(), market::LOCK, &c.coll_asset, amount);
        Moved { who: c.sponsor, xlm: amount, usdc: 0 }.publish(&env);
    }

    /// Refused when what stays would not cover the loan and every promise.
    pub fn withdraw_collateral(env: Env, amount: i128) {
        let c = config(&env);
        c.sponsor.require_auth();
        if amount <= 0 { fail(&env, Error::BadAmount); }
        market::submit(&env, &c, &env.current_contract_address(), &c.sponsor, market::UNLOCK, &c.coll_asset, amount);
        require_cover(&env, &c, &totals(&env), &market::read(&env, &c));
        Moved { who: c.sponsor, xlm: -amount, usdc: 0 }.publish(&env);
    }

    /// The owner's own loan, out of the room that no promise needs.
    pub fn borrow(env: Env, to: Address, amount: i128) {
        let c = config(&env);
        c.sponsor.require_auth();
        if amount <= 0 { fail(&env, Error::BadAmount); }
        require_recipient(&env, &c, &to);
        market::submit(&env, &c, &env.current_contract_address(), &to, market::BORROW, &c.debt_asset, amount);
        require_cover(&env, &c, &totals(&env), &market::read(&env, &c));
        Moved { who: to, xlm: 0, usdc: -amount }.publish(&env);
    }

    /// Anyone may pay the loan down. Blend gives back what is too much.
    pub fn repay(env: Env, payer: Address, amount: i128) {
        payer.require_auth();
        let c = config(&env);
        if amount <= 0 { fail(&env, Error::BadAmount); }
        market::submit(&env, &c, &payer, &payer, market::REPAY, &c.debt_asset, amount);
        Moved { who: payer, xlm: 0, usdc: amount }.publish(&env);
    }

    /// Promises `total` to `payee`, opening from `start` to `end`. What falls in the first `period` is held at once or
    /// the promise is refused. For a bill, `start` and `end` are the same day.
    #[allow(clippy::too_many_arguments)]
    pub fn open_pay(env: Env, payee: Address, watcher: Option<Address>, total: i128, start: u64, end: u64, period: u64, firm: bool) -> u32 {
        let c = config(&env);
        c.sponsor.require_auth();
        let now = env.ledger().timestamp();
        if total <= 0 || total > MOST { fail(&env, Error::BadAmount); }
        if end < start || end <= now || period == 0 { fail(&env, Error::BadDates); }
        require_recipient(&env, &c, &payee);
        let mut t = totals(&env);
        let id = new_id(&mut t);
        t.pay_open += total;
        let market = market::read(&env, &c);
        require_cover(&env, &c, &t, &market);
        let p = Pay { payee: payee.clone(), watcher, total, start, end, period, firm, held: 0, drawn: 0, shared: 0 };
        note(&env, &c, &payee, id);
        PayOpened { payee, id, total, start, end }.publish(&env);
        let first = p.planned(now.saturating_add(period));
        if first > 0 {
            if market.1.is_none_or(|prices| market.0.lendable(prices) < first) { fail(&env, Error::PoolCannotLend); }
            borrow_for(&env, &c, id, p, t, first, Alarm::Calm);
        } else {
            keep(&env, &DataKey::Pay(id), &p);
            set_totals(&env, &t);
        }
        id
    }

    /// Ends pay one full period from now, which is the payee's notice. The days already worked and the notice stay
    /// promised, in cash or not. Cash that an alarm had set aside beyond them pays the loan down.
    pub fn stop_pay(env: Env, id: u32) {
        let c = config(&env);
        c.sponsor.require_auth();
        let (mut p, mut t) = (pay(&env, id), totals(&env));
        if p.firm { fail(&env, Error::Firm); }
        let total = p.planned(env.ledger().timestamp().saturating_add(p.period));
        let keep_held = p.held.min(total);
        let back = p.held - keep_held;
        if total < p.total {
            // Cut the end with the total, so that the speed of the pay does not change.
            p.end = p.start + (total * (p.end - p.start) as i128 / p.total) as u64;
            t.pay_open -= (p.total - p.held) - (total - keep_held);
            t.cash -= back;
            (p.total, p.held) = (total, keep_held);
        }
        set_totals(&env, &t);
        keep(&env, &DataKey::Pay(id), &p);
        market::give_back(&env, &c, back);
        PayStopped { payee: p.payee, id, total }.publish(&env);
    }

    /// Lets `payee` spend up to `amount` until `expires`.
    pub fn grant_limit(env: Env, payee: Address, amount: i128, expires: u64) -> u32 {
        let c = config(&env);
        c.sponsor.require_auth();
        if amount <= 0 || amount > MOST { fail(&env, Error::BadAmount); }
        if expires <= env.ledger().timestamp() { fail(&env, Error::BadDates); }
        require_recipient(&env, &c, &payee);
        let mut t = totals(&env);
        let id = new_id(&mut t);
        t.limit_open += amount;
        set_totals(&env, &t);
        keep(&env, &DataKey::Limit(id), &Limit { payee: payee.clone(), amount, spent: 0, expires, active: true });
        require_cover(&env, &c, &t, &market::read(&env, &c));
        note(&env, &c, &payee, id);
        LimitGranted { payee, id, amount, expires }.publish(&env);
        id
    }

    /// Ends a limit at once and frees its room. A limit is a favour, not pay.
    pub fn revoke_limit(env: Env, id: u32) {
        config(&env).sponsor.require_auth();
        let l = limit(&env, id);
        if !l.active { fail(&env, Error::LimitEnded); }
        end_limit(&env, id, l);
    }

    // ---------- the payee's side ----------
    /// Takes earned pay. The money is already here, so this asks neither Blend nor a price source.
    pub fn draw(env: Env, id: u32, to: Address, amount: i128) {
        let (c, mut p, mut t) = (config(&env), pay(&env, id), totals(&env));
        p.payee.require_auth();
        if amount <= 0 { fail(&env, Error::BadAmount); }
        require_recipient(&env, &c, &to);
        if amount > p.earned(env.ledger().timestamp()) - p.drawn { fail(&env, Error::TooMuch); }
        p.drawn += amount;
        t.cash -= amount;
        keep(&env, &DataKey::Pay(id), &p);
        set_totals(&env, &t);
        token::Client::new(&env, &c.debt_asset).transfer(&env.current_contract_address(), &to, &amount);
        PayDrawn { payee: p.payee, id, to, amount }.publish(&env);
    }

    /// Anyone. Holds the next period, or everything once cover has fallen to 1.15. Returns the USDC set aside.
    pub fn top_up(env: Env, id: u32) -> i128 {
        hold(&env, &config(&env), id, false)
    }

    /// Anyone may pay a promise from their own USDC, also when Blend cannot lend. Returns the USDC taken.
    pub fn fund(env: Env, payer: Address, id: u32, amount: i128) -> i128 {
        payer.require_auth();
        let (c, p) = (config(&env), pay(&env, id));
        let amount = amount.min(p.total - p.held);
        if amount <= 0 { fail(&env, Error::NothingToHold); }
        token::Client::new(&env, &c.debt_asset).transfer(&payer, &env.current_contract_address(), &amount);
        add_cash(&env, id, p, totals(&env), amount, Alarm::Calm);
        amount
    }

    /// The payee or their watcher. Like `top_up`, and also holds everything when the pool is about to stop lending.
    pub fn secure(env: Env, caller: Address, id: u32) -> i128 {
        caller.require_auth();
        let p = pay(&env, id);
        if caller != p.payee && Some(&caller) != p.watcher.as_ref() { fail(&env, Error::NotTheirs); }
        hold(&env, &config(&env), id, true)
    }

    /// The payee gives up every day not worked yet. Cash held for those days pays the owner's loan down.
    pub fn release(env: Env, id: u32) -> i128 {
        let (c, mut p, mut t) = (config(&env), pay(&env, id), totals(&env));
        p.payee.require_auth();
        let now = env.ledger().timestamp();
        // Days already worked stay promised, in cash or not.
        let (total, held) = (p.planned(now), p.earned(now));
        let back = p.held - held;
        t.pay_open -= (p.total - p.held) - (total - held);
        t.cash -= back;
        p.end = p.end.min(now).max(p.start);
        (p.total, p.held) = (total, held);
        keep(&env, &DataKey::Pay(id), &p);
        set_totals(&env, &t);
        market::give_back(&env, &c, back);
        PayReleased { payee: p.payee, id, returned: back }.publish(&env);
        back
    }

    /// Spends from a limit. The USDC is borrowed now and goes straight to `to`.
    pub fn spend(env: Env, id: u32, to: Address, amount: i128) {
        let (c, mut l, mut t) = (config(&env), limit(&env, id), totals(&env));
        l.payee.require_auth();
        if amount <= 0 { fail(&env, Error::BadAmount); }
        require_recipient(&env, &c, &to);
        if !l.active || env.ledger().timestamp() > l.expires { fail(&env, Error::LimitEnded); }
        if amount > l.amount - l.spent { fail(&env, Error::TooMuch); }
        let (position, prices) = market::read(&env, &c);
        // The careful prices, so that no spend can bring the price alarm on.
        let prices = market::cautious_prices(&env, &c, prices);
        if position.cover(t.pay_open + amount, prices) <= COVER_ALARM { fail(&env, Error::PayComesFirst); }
        l.spent += amount;
        t.limit_open -= amount;
        keep(&env, &DataKey::Limit(id), &l);
        set_totals(&env, &t);
        market::submit(&env, &c, &env.current_contract_address(), &to, market::BORROW, &c.debt_asset, amount);
        LimitSpent { payee: l.payee, id, to, amount }.publish(&env);
    }

    // ---------- upkeep, open to anyone ----------
    /// Frees the room of a limit that has expired.
    pub fn close_limit(env: Env, id: u32) {
        config(&env);
        let l = limit(&env, id);
        if !l.active || env.ledger().timestamp() <= l.expires { fail(&env, Error::LimitEnded); }
        end_limit(&env, id, l);
    }

    /// Notes today's price, so that a rise can count for the owner a day later. See `market::Mark`.
    pub fn note_price(env: Env) {
        let c = config(&env);
        market::cautious_prices(&env, &c, market::read(&env, &c).1);
    }

    /// Sends the BLND that Blend gives this position to the owner.
    pub fn claim(env: Env, reserve_token_ids: Vec<u32>) -> i128 {
        let c = config(&env);
        c.sponsor.require_auth();
        blend_pool::Client::new(&env, &c.pool).claim(&env.current_contract_address(), &reserve_token_ids, &c.sponsor)
    }

    /// Removes a Blend liquidation auction that is still open although the account is healthy again.
    pub fn clear_auction(env: Env) {
        let (c, me) = (config(&env), env.current_contract_address());
        market::submit(&env, &c, &me, &me, market::CLEAR_AUCTION, &me, 0);
    }

    // ---------- views ----------
    pub fn get_config(env: Env) -> Config {
        config(&env)
    }

    pub fn account(env: Env) -> Account {
        let (c, totals) = (config(&env), totals(&env));
        let (position, prices) = market::read(&env, &c);
        let promised = totals.pay_open + totals.limit_open;
        Account {
            collateral: position.collateral,
            debt: position.debt,
            cover: prices.map_or(0, |p| position.cover(promised, p)),
            room: prices.map_or(0, |p| position.room(promised, p, COVER_TO_PROMISE)),
            lendable: prices.map_or(0, |p| position.lendable(p)),
            alarm: alarm(&env, &c, &totals, &position, prices),
            totals,
        }
    }

    pub fn pay(env: Env, id: u32) -> PayView {
        let p = pay(&env, id);
        PayView { available: p.earned(env.ledger().timestamp()) - p.drawn, cash: p.held - p.drawn, paid_until: p.paid_until(), pay: p }
    }

    pub fn limit(env: Env, id: u32) -> Limit {
        limit(&env, id)
    }
}

const _: () = assert!(COVER_TO_PROMISE > COVER_ALARM && COVER_ALARM > SCALAR_7);
