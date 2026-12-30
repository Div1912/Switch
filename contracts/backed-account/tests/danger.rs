//! Price falls, jumps, old prices, a pool that stops lending, liquidation, and people who try to profit from them.
mod common;
use backed_account::{Alarm, BackedAccountClient, Error};
use blend_contract_sdk::{backstop, pool, testutils::default_reserve_config};
use common::*;
use soroban_sdk::{contract, contractimpl, testutils::Ledger, vec, Address, Env};

#[test]
fn held_pay_survives_a_90_percent_fall_and_a_frozen_pool() {
    let s = setup(10_000, 1_000);
    let id = s.salary(&s.ana, 100 * U, 1);
    s.at(NOW + MONTH, U / 10);
    s.pool.set_status(&4); // frozen by its admin
    assert_eq!(s.account.account().alarm, Alarm::Blocked);
    s.account.draw(&id, &s.shop, &(100 * U));
    assert_eq!(s.usdc(&s.shop), 100 * U);
}

#[test]
fn held_pay_survives_dead_price_sources() {
    let s = setup(10_000, 1_000);
    let id = s.salary(&s.ana, 100 * U, 1);
    s.env.ledger().set_timestamp(NOW + MONTH); // nobody has set a price for a month
    let a = s.account.account();
    assert_eq!((a.alarm, a.cover, a.room), (Alarm::Blocked, 0, 0));
    s.account.draw(&id, &s.ana, &(100 * U));
    assert_eq!(s.usdc(&s.ana), 100 * U);
}

#[test]
fn a_price_alarm_lets_anyone_hold_all_later_pay_before_the_crash() {
    let s = setup(10_000, 1_000);
    let id = s.salary(&s.ana, 430 * U, 4);
    assert_eq!(refused(s.account.try_top_up(&id)), Error::NothingToHold as u32);
    s.price(U * 86 / 100); // cover 1.308 -> 1.125
    assert_eq!(s.account.account().alarm, Alarm::Price);
    assert_eq!(s.account.top_up(&id), 322_5000000);
    s.at(NOW + 4 * MONTH, U / 10);
    s.account.draw(&id, &s.ana, &(430 * U));
    assert_eq!(s.usdc(&s.ana), 430 * U);
}

#[test]
fn a_sudden_fall_holds_what_still_fits_and_shows_the_date() {
    let s = setup(10_000, 1_000);
    let id = s.salary(&s.ana, 430 * U, 4);
    s.price(U * 70 / 100); // carries 393.75, less than the 430 promised
    let got = s.account.top_up(&id);
    assert!(got > 270 * U && got < 284 * U, "{got}");
    let v = s.account.pay(&id);
    assert!(v.paid_until > NOW + 3 * MONTH && v.paid_until < NOW + 4 * MONTH);
    assert_eq!(refused(s.account.try_top_up(&id)), Error::PartTaken as u32);
    s.at(NOW + 5 * MONTH, U * 70 / 100);
    assert_eq!(s.account.pay(&id).available, v.pay.held); // never more than there is
    s.check_books(&[id], &[]);
}

#[test]
fn the_backstop_alarm_comes_before_blend_stops_lending() {
    let s = setup(10_000, 1_000);
    let id = s.salary(&s.ana, 300 * U, 3);
    let late = s.salary(&s.bob, 90 * U, 3);
    s.backstop_leaves(19);
    assert_eq!(s.account.account().alarm, Alarm::Calm);
    s.backstop_leaves(1);
    assert_eq!(s.account.account().alarm, Alarm::BackstopLeaving);
    assert_eq!(refused(s.account.try_top_up(&id)), Error::NothingToHold as u32); // not for strangers
    s.account.secure(&s.ana, &id);
    s.backstop_leaves(10);
    s.pool.update_status();
    assert_eq!(s.account.account().alarm, Alarm::Blocked);
    // Bob did not act: his later pay is only a promise until the pool lends again.
    s.at(NOW + 3 * MONTH, U);
    assert_eq!(refused(s.account.try_secure(&s.bob, &late)), Error::PoolCannotLend as u32);
    assert_eq!((s.account.pay(&id).available, s.account.pay(&late).available), (300 * U, 30 * U));
}

#[test]
fn a_busy_pool_gives_a_part_to_each_and_the_rest_later() {
    let s = setup(10_000, 4_000);
    let (ana, bob) = (s.salary(&s.ana, 900 * U, 3), s.salary(&s.bob, 300 * U, 3));
    s.stranger_borrows(20_000 * U, 8_900 * U); // 9,300 of 10,000 lent, and the pool stops at 9,500
    let a = s.account.account();
    assert_eq!(a.alarm, Alarm::PoolBusy);
    let first = s.account.secure(&s.ana, &ana);
    assert!(first > 199 * U && first <= 200 * U);
    assert_eq!(refused(s.account.try_secure(&s.bob, &bob)), Error::PoolCannotLend as u32);
    assert!(s.account.pay(&ana).paid_until > NOW + MONTH);
    s.mint(&s.usdc, &s.lender, 5_000 * U);
    s.pool.submit(&s.lender, &s.lender, &s.lender, &request(&s.env, &s.usdc, 5_000 * U, 0));
    s.check_books(&[ana, bob], &[]);
    s.at(NOW + 2 * MONTH, U);
    s.account.top_up(&bob);
    s.account.top_up(&ana);
    s.check_books(&[ana, bob], &[]);
}

#[test]
fn a_short_price_jump_frees_nothing_and_a_lasting_rise_does() {
    let s = setup(10_000, 1_000);
    s.salary(&s.ana, 400 * U, 4);
    s.price(4 * U);
    assert_eq!(refused(s.account.try_withdraw_collateral(&(500 * U))), Error::NotCovered as u32);
    assert_eq!(refused(s.account.try_borrow(&s.owner, &(100 * U))), Error::NotCovered as u32);
    s.account.note_price();
    s.at(NOW + DAY, 4 * U);
    s.account.note_price(); // the first look a day after the mark still uses the old low
    assert_eq!(refused(s.account.try_withdraw_collateral(&(500 * U))), Error::NotCovered as u32);
    s.at(NOW + DAY + DAY / 2, 2 * U);
    s.account.note_price();
    s.at(NOW + 2 * DAY, 4 * U);
    s.account.withdraw_collateral(&(500 * U)); // counts 2.00, the lowest it saw that day
    assert_eq!(refused(s.account.try_withdraw_collateral(&(100 * U))), Error::NotCovered as u32);
    s.price(U * 9 / 10); // and down it counts at once
    s.account.note_price();
    s.price(4 * U);
    assert_eq!(refused(s.account.try_withdraw_collateral(&U)), Error::NotCovered as u32);
}

#[test]
fn the_worse_of_two_prices_counts_for_the_owner() {
    let s = setup(10_000, 1_000);
    s.salary(&s.ana, 200 * U, 2);
    s.second.set(&s.xlm, &(U / 2));
    assert_eq!(refused(s.account.try_borrow(&s.owner, &(30 * U))), Error::NotCovered as u32);
    s.second.set(&s.xlm, &U);
    s.at(NOW + DAY, U);
    s.account.note_price();
    s.at(NOW + 2 * DAY, U);
    s.second.set(&s.usdc, &(2 * U));
    assert_eq!(refused(s.account.try_borrow(&s.owner, &(30 * U))), Error::NotCovered as u32);
    s.second.set(&s.usdc, &U);
    s.account.borrow(&s.owner, &(30 * U));
}

#[test]
fn old_or_future_prices_stop_the_owner() {
    let s = setup(10_000, 1_000);
    s.salary(&s.ana, 200 * U, 2);
    s.env.ledger().set_timestamp(NOW + MAX_AGE);
    s.account.withdraw_collateral(&U);
    s.env.ledger().set_timestamp(NOW + MAX_AGE + 1);
    assert_eq!(refused(s.account.try_withdraw_collateral(&U)), Error::BadPrice as u32);
    s.at(NOW + 2 * MAX_AGE, U);
    s.env.ledger().set_timestamp(NOW + 2 * MAX_AGE - 1); // the prices are from the next second
    assert_eq!(refused(s.account.try_note_price()), Error::BadPrice as u32);
    // Only the second source is old.
    s.env.ledger().set_timestamp(NOW + 4 * MAX_AGE);
    s.oracle.set(&s.usdc, &U);
    s.oracle.set(&s.xlm, &U);
    assert_eq!(refused(s.account.try_withdraw_collateral(&U)), Error::BadPrice as u32);
    s.second.set(&s.usdc, &U);
    s.second.set(&s.xlm, &0);
    assert_eq!(refused(s.account.try_withdraw_collateral(&U)), Error::BadPrice as u32);
}

/// One transaction: make the pool look busy, act, and undo it.
#[contract]
pub struct Trick;
#[contractimpl]
impl Trick {
    pub fn busy(e: Env, account: Address, pool: Address, xlm: Address, usdc: Address, id: u32) {
        let (me, p) = (e.current_contract_address(), pool::Client::new(&e, &pool));
        p.submit(&me, &me, &me, &request(&e, &xlm, 20_000 * U, 2));
        p.submit(&me, &me, &me, &request(&e, &usdc, 9_300 * U, 4));
        BackedAccountClient::new(&e, &account).top_up(&id);
    }
    pub fn leaving(e: Env, account: Address, pool: Address, backstop: Address, who: Address, id: u32) {
        backstop::Client::new(&e, &backstop).queue_withdrawal(&who, &pool, &(15_000 * U));
        BackedAccountClient::new(&e, &account).top_up(&id);
    }
}

#[test]
fn a_stranger_cannot_fake_an_alarm_to_put_the_owner_in_debt() {
    let s = setup(10_000, 1_000);
    let id = s.salary(&s.ana, 300 * U, 3);
    let trick = TrickClient::new(&s.env, &s.env.register(Trick, ()));
    s.mint(&s.xlm, &trick.address, 20_000 * U);
    let (a, p) = (&s.account.address, &s.pool.address);
    assert!(trick.try_busy(a, p, &s.xlm, &s.usdc, &id).is_err());
    assert!(trick.try_leaving(a, p, &s.backstop.address, &s.admin, &id).is_err());
    assert_eq!(s.account.account().debt, 100 * U);
}

#[test]
fn pay_comes_before_limits_when_cover_is_thin() {
    let s = setup(10_000, 1_000);
    let pay = s.salary(&s.ana, 300 * U, 3);
    let limit = s.account.grant_limit(&s.bob, &(130 * U), &(NOW + MONTH));
    s.price(U * 75 / 100); // carries 421.875
    s.account.spend(&limit, &s.shop, &(60 * U)); // 360 owed or promised as pay: 1.17
    assert_eq!(refused(s.account.try_spend(&limit, &s.shop, &(10 * U))), Error::PayComesFirst as u32);
    // 365 would leave 1.155 at the pool's own price, but 1.125 at the second source's, and the lower one counts.
    s.second.set(&s.xlm, &(U * 73 / 100));
    assert_eq!(refused(s.account.try_spend(&limit, &s.shop, &(5 * U))), Error::PayComesFirst as u32);
    s.price(U * 72 / 100); // 1.125
    s.account.top_up(&pay); // now the price alarm is on, and all of it fits
    assert_eq!(s.account.pay(&pay).cash, 300 * U);
}

#[test]
fn liquidation_takes_xlm_and_never_held_pay() {
    let s = setup(10_000, 1_000);
    let id = s.salary(&s.ana, 430 * U, 4);
    s.price(U * 86 / 100);
    s.account.top_up(&id);
    s.price(U * 70 / 100);
    s.env.ledger().set_sequence_number(1_200);
    let (me, bid, lot) = (s.account.address.clone(), vec![&s.env, s.usdc.clone()], vec![&s.env, s.xlm.clone()]);
    let opened = [100u32, 80, 60, 50, 40, 30, 20].iter().any(|pct| s.pool.try_new_auction(&0, &me, &bid, &lot, pct).is_ok());
    assert!(opened, "the loan can be liquidated");
    let filler = s.stranger_borrows(5_000 * U, U);
    s.mint(&s.usdc, &filler, 1_000 * U);
    s.env.ledger().set_sequence_number(1_400);
    s.pool.submit(&filler, &filler, &filler, &request(&s.env, &me, 100, 6));
    assert!(s.account.account().collateral < 1_000 * U);
    s.at(NOW + 4 * MONTH, U * 70 / 100);
    s.account.draw(&id, &s.ana, &(430 * U));
    assert_eq!(s.usdc(&s.ana), 430 * U);
}

#[test]
fn an_open_auction_is_cleared_once_the_account_is_healthy() {
    let s = setup(10_000, 1_000);
    let ana = s.salary(&s.ana, 430 * U, 4);
    s.price(U * 86 / 100);
    s.account.top_up(&ana);
    s.price(U * 70 / 100);
    let (bid, lot) = (vec![&s.env, s.usdc.clone()], vec![&s.env, s.xlm.clone()]);
    let pct = [100u32, 80, 60, 50, 40, 30, 20].into_iter().find(|p| s.pool.try_new_auction(&0, &s.account.address, &bid, &lot, p).is_ok());
    assert!(pct.is_some());
    assert!(s.account.try_clear_auction().is_err()); // still unhealthy
    s.price(U);
    assert!(s.account.try_withdraw_collateral(&U).is_err()); // Blend blocks the account while the auction is open
    s.account.clear_auction();
    s.mint(&s.usdc, &s.owner, 100 * U);
    s.account.repay(&s.owner, &(100 * U));
    s.account.withdraw_collateral(&U);
}

#[test]
fn interest_alone_can_ring_the_alarm() {
    let s = setup(100_000, 1_000);
    let id = s.salary(&s.ana, 430 * U, 24);
    s.stranger_borrows(200_000 * U, 75_000 * U);
    let mut month = 0;
    while s.account.account().alarm != Alarm::Price {
        month += 1;
        assert!(month < 60, "never rang");
        s.at(NOW + month * MONTH, U);
        let _ = s.account.try_top_up(&id);
    }
    let _ = s.account.try_top_up(&id);
    assert_eq!(s.account.pay(&id).cash, 430 * U);
}

#[test]
fn a_reserve_that_is_switched_off_blocks_new_cash_only() {
    let s = setup(10_000, 1_000);
    let id = s.salary(&s.ana, 300 * U, 3);
    let mut off = default_reserve_config();
    off.enabled = false;
    s.pool.queue_set_reserve(&s.usdc, &off);
    s.at(NOW + MONTH, U);
    s.pool.set_reserve(&s.usdc);
    assert_eq!(s.account.account().alarm, Alarm::Blocked);
    assert_eq!(refused(s.account.try_top_up(&id)), Error::PoolCannotLend as u32);
    s.account.draw(&id, &s.ana, &(100 * U));
}

#[test]
fn many_tiny_draws_round_in_favour_of_the_account() {
    let s = setup(10_000, 1_000);
    let id = s.salary(&s.ana, 7, 1);
    s.at(NOW + MONTH / 2, U);
    for _ in 0..3 { s.account.draw(&id, &s.ana, &1); }
    assert_eq!(refused(s.account.try_draw(&id, &s.ana, &1)), Error::TooMuch as u32); // 3.5 earned
    s.at(NOW + MONTH, U);
    s.account.draw(&id, &s.ana, &4);
    s.check_books(&[id], &[]);
    assert_eq!(s.usdc(&s.account.address), 0);
}

#[test]
fn a_promise_can_wait_as_long_as_the_network_keeps_it() {
    let s = setup(10_000, 1_000);
    let id = s.salary(&s.ana, 100 * U, 1);
    let most = s.env.storage().max_ttl();
    s.env.ledger().set_sequence_number(1_000 + most - 1);
    s.env.ledger().set_timestamp(NOW + 6 * MONTH);
    s.account.draw(&id, &s.ana, &(100 * U));
    assert_eq!(s.usdc(&s.ana), 100 * U);
}

/// A payee contract that makes the pool look busy, holds everything, and undoes the trick in the same transaction.
#[contract]
pub struct Greedy;
#[contractimpl]
impl Greedy {
    pub fn go(e: Env, account: Address, pool: Address, xlm: Address, usdc: Address, id: u32) {
        let (me, p) = (e.current_contract_address(), pool::Client::new(&e, &pool));
        p.submit(&me, &me, &me, &request(&e, &xlm, 20_000 * U, 2));
        p.submit(&me, &me, &me, &request(&e, &usdc, 9_000 * U, 4));
        BackedAccountClient::new(&e, &account).secure(&me, &id);
        p.submit(&me, &me, &me, &request(&e, &usdc, 9_000 * U, 5));
        p.submit(&me, &me, &me, &request(&e, &xlm, 20_000 * U, 3));
    }
}

#[test]
fn an_alarm_does_not_make_pay_unstoppable() {
    let s = setup(10_000, 1_000);
    let greedy = GreedyClient::new(&s.env, &s.env.register(Greedy, ()));
    s.mint(&s.xlm, &greedy.address, 20_000 * U);
    s.mint(&s.usdc, &greedy.address, U);
    let id = s.salary(&greedy.address, 240 * U, 24);
    greedy.go(&s.account.address, &s.pool.address, &s.xlm, &s.usdc, &id);
    assert_eq!((s.account.pay(&id).pay.held, s.account.account().debt), (240 * U, 240 * U));
    s.account.stop_pay(&id); // one month of notice stays, the rest pays the loan down
    assert_eq!((s.account.pay(&id).pay.held, s.account.account().debt), (10 * U, 10 * U));
    s.at(NOW + 24 * MONTH, U);
    assert_eq!(s.account.pay(&id).available, 10 * U);
    s.check_books(&[id], &[]);
}

#[test]
fn the_owner_can_rescue_an_account_under_auction() {
    let start = |s: &S| {
        let id = s.salary(&s.ana, 430 * U, 4);
        s.price(U * 86 / 100);
        s.account.top_up(&id);
        s.price(U * 70 / 100);
        let (bid, lot) = (vec![&s.env, s.usdc.clone()], vec![&s.env, s.xlm.clone()]);
        s.pool.new_auction(&0, &s.account.address, &bid, &lot, &50);
        s.mint(&s.xlm, &s.owner, 10_000 * U);
        s.mint(&s.usdc, &s.owner, 10_000 * U);
        assert!(s.pool.try_get_auction(&0, &s.account.address).is_ok());
    };
    let s = setup(10_000, 1_000);
    start(&s);
    assert!(s.account.try_deposit_collateral(&U).is_err()); // too little to make it healthy
    s.account.deposit_collateral(&(5_000 * U));
    assert!(s.pool.try_get_auction(&0, &s.account.address).is_err());
    let s = setup(10_000, 1_000);
    start(&s);
    s.account.repay(&s.owner, &(300 * U));
    assert!(s.pool.try_get_auction(&0, &s.account.address).is_err());
}

#[test]
fn a_part_fits_whatever_interest_has_done_to_the_pool() {
    for k in 0..12u64 {
        let s = setup(10_000, 4_000);
        let id = s.salary(&s.ana, 1_500 * U, 12);
        s.stranger_borrows(20_000 * U, 9_050 * U);
        s.at(NOW + 1 + k * 7_919, U);
        assert!(s.account.secure(&s.ana, &id) > 0, "case {k}");
        s.check_books(&[id], &[]);
    }
}

#[test]
fn the_owner_can_pay_from_their_own_usdc_when_the_pool_is_frozen() {
    let s = setup(10_000, 1_000);
    let id = s.salary(&s.ana, 300 * U, 3);
    s.at(NOW + 3 * MONTH, U);
    s.pool.set_status(&4);
    assert_eq!(refused(s.account.try_top_up(&id)), Error::PoolCannotLend as u32);
    s.mint(&s.usdc, &s.owner, 1_000 * U);
    assert_eq!(s.account.fund(&s.owner, &id, &(1_000 * U)), 200 * U); // never more than is missing
    assert_eq!(refused(s.account.try_fund(&s.owner, &id, &U)), Error::NothingToHold as u32);
    s.account.draw(&id, &s.ana, &(300 * U));
    s.account.repay(&s.owner, &(150 * U));
    s.account.withdraw_collateral(&(1_000 * U));
    assert_eq!((s.usdc(&s.ana), s.xlm(&s.owner)), (300 * U, 1_000 * U));
    s.check_books(&[id], &[]);
}

#[test]
fn a_puppet_payee_cannot_carry_cash_out_past_the_cover() {
    let s = setup(10_000, 1_000);
    s.salary(&s.ana, 60 * U, 6);
    let far = NOW + 300 * MONTH;
    let puppet = s.account.open_pay(&s.owner, &None, &(350 * U), &far, &far, &1, &true);
    s.price(U * 78 / 100);
    assert_eq!(refused(s.account.try_borrow(&s.owner, &U)), Error::NotCovered as u32);
    s.account.top_up(&puppet); // the price alarm is real
    assert_eq!(s.account.release(&puppet), 350 * U);
    assert_eq!((s.usdc(&s.owner), s.account.account().debt), (0, 10 * U)); // it paid the loan, not the owner
}

#[test]
fn a_limit_nobody_uses_does_not_ring_the_alarm() {
    let s = setup(10_000, 1_000);
    s.salary(&s.ana, 40 * U, 4);
    s.account.grant_limit(&s.bob, &(390 * U), &(NOW + DAY));
    s.price(U * 86 / 100);
    assert_eq!(s.account.account().alarm, Alarm::Calm);
}

#[test]
fn a_promise_that_is_absurdly_large_is_refused_cleanly() {
    let s = setup(10_000, 1_000);
    let (due, most) = (NOW + DAY, 100_000_000_000 * U);
    for (amount, code) in [(most, Error::NotCovered), (most + 1, Error::BadAmount), (i128::MAX, Error::BadAmount)] {
        assert_eq!(refused(s.account.try_grant_limit(&s.bob, &amount, &due)), code as u32);
        assert_eq!(refused(s.account.try_open_pay(&s.bob, &None, &amount, &due, &due, &1, &false)), code as u32);
        assert_eq!(refused(s.account.try_open_pay(&s.bob, &None, &amount, &NOW, &u64::MAX, &1, &false)), code as u32);
    }
}

#[test]
fn odd_dates_do_not_break_the_sums() {
    let s = setup(10_000, 1_000);
    let a = s.account.open_pay(&s.bob, &None, &(10 * U), &0, &(NOW + 10), &u64::MAX, &false);
    assert_eq!(s.account.pay(&a).pay.held, 10 * U);
    let b = s.account.open_pay(&s.bob, &None, &(10 * U), &(u64::MAX - 5), &u64::MAX, &1, &false);
    assert_eq!((s.account.release(&b), s.account.release(&b)), (0, 0));
    s.account.stop_pay(&b);
    assert_eq!(refused(s.account.try_top_up(&b)), Error::NothingToHold as u32);
    let due = NOW + 3 * DAY;
    let c = s.account.open_pay(&s.bob, &None, &(10 * U), &due, &due, &DAY, &false);
    s.account.stop_pay(&c); // a bill that is not firm and not due
    s.at(NOW + 4 * DAY, U);
    assert_eq!((s.account.pay(&c).available, s.account.account().totals.pay_open), (0, 0));
    s.check_books(&[a, b, c], &[]);
}

/// The owner promises firm pay to a second wallet of their own, waits for a crash and serves that one first.
#[test]
fn a_promise_to_a_friend_takes_nothing_from_a_worker_in_a_crash() {
    let left_for_ana = |sham: bool| {
        // With the sham promise the owner has to lock twice the XLM, or it is refused.
        let s = setup(10_000, if sham { 1_400 } else { 700 });
        let ana = s.salary(&s.ana, 300 * U, 3);
        let friend = sham.then(|| s.account.open_pay(&s.shop, &None, &(300 * U), &NOW, &(NOW + 3 * MONTH), &MONTH, &true));
        s.price(U * 60 / 100); // 236.25 for 300, and 472.5 for 600
        if let Some(f) = friend {
            s.account.top_up(&f);
            assert_eq!(refused(s.account.try_top_up(&f)), Error::PartTaken as u32);
        }
        s.account.top_up(&ana);
        s.check_books(&if let Some(f) = friend { std::vec![ana, f] } else { std::vec![ana] }, &[]);
        s.account.pay(&ana).pay.held
    };
    let (alone, beside_a_sham) = (left_for_ana(false), left_for_ana(true));
    assert!(alone > 200 * U && alone < 235 * U, "{alone}");
    assert!((alone - beside_a_sham).abs() < 1_000, "{alone} and {beside_a_sham}");
}

#[test]
fn a_shortage_is_shared_again_after_an_hour() {
    let s = setup(10_000, 700);
    let id = s.salary(&s.ana, 300 * U, 3);
    s.price(U * 60 / 100);
    let first = s.account.top_up(&id);
    s.at(NOW + 3_599, U * 70 / 100);
    assert_eq!(refused(s.account.try_top_up(&id)), Error::PartTaken as u32);
    s.at(NOW + 3_600, U * 70 / 100); // the price came back a little
    assert!(s.account.top_up(&id) > 0);
    // When the XLM carries everything again, nobody has to wait.
    s.mint(&s.xlm, &s.owner, 1_000 * U);
    s.account.deposit_collateral(&(100 * U));
    s.account.top_up(&id);
    assert_eq!(s.account.pay(&id).pay.held, 300 * U);
    assert!(first < 200 * U);
}
