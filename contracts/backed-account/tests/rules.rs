//! The three rules of BackedAccount on Blend's own code, and what each person may and may not do.
mod common;
use backed_account::{Alarm, Error};
use common::*;

#[test]
fn one_lock_stands_behind_salary_limit_and_loan() {
    let s = setup(10_000, 1_000);
    let pay = s.salary(&s.ana, 300 * U, 3);
    let limit = s.account.grant_limit(&s.bob, &(50 * U), &(NOW + MONTH));
    let a = s.account.account();
    // One month is held in cash and owed to the pool. The rest is counted, but costs nothing yet.
    assert_eq!((a.debt, a.totals.cash, a.totals.pay_open, a.totals.limit_open), (100 * U, 100 * U, 200 * U, 50 * U));
    assert_eq!(a.room, 82_6923076); // 432.69 - 100 - 200 - 50
    s.account.borrow(&s.owner, &(82 * U));
    assert_eq!(refused(s.account.try_borrow(&s.owner, &U)), Error::NotCovered as u32);
    s.account.spend(&limit, &s.shop, &(50 * U));
    assert_eq!((s.usdc(&s.owner), s.usdc(&s.shop)), (82 * U, 50 * U));
    assert_eq!(s.account.account().alarm, Alarm::Calm);
    s.check_books(&[pay], &[limit]);
}

#[test]
fn pay_opens_by_the_second_and_only_as_far_as_it_is_held() {
    let s = setup(10_000, 1_000);
    let id = s.salary(&s.ana, 300 * U, 3);
    assert_eq!(s.account.pay(&id).available, 0);
    assert_eq!(s.account.pay(&id).paid_until, NOW + MONTH);
    s.at(NOW + MONTH / 2, U);
    assert_eq!(s.account.pay(&id).available, 50 * U);
    assert_eq!(refused(s.account.try_draw(&id, &s.shop, &(50 * U + 1))), Error::TooMuch as u32);
    s.account.draw(&id, &s.shop, &(50 * U));
    // Nobody topped up for two months: pay stops opening at the date the payee was shown.
    s.at(NOW + 2 * MONTH, U);
    assert_eq!(s.account.pay(&id).available, 50 * U);
    assert_eq!(s.account.pay(&id).paid_until, NOW + MONTH);
    // A top up fills the gap and the month after it.
    assert_eq!(s.account.top_up(&id), 200 * U);
    assert_eq!((s.account.pay(&id).available, s.account.pay(&id).paid_until), (150 * U, NOW + 3 * MONTH));
    assert_eq!(refused(s.account.try_top_up(&id)), Error::NothingToHold as u32);
    s.check_books(&[id], &[]);
}

#[test]
fn top_up_holds_one_period_ahead_and_no_more() {
    let s = setup(10_000, 1_000);
    let id = s.salary(&s.ana, 400 * U, 4);
    assert_eq!(refused(s.account.try_top_up(&id)), Error::NothingToHold as u32);
    s.at(NOW + 10 * DAY, U);
    s.account.top_up(&id);
    let v = s.account.pay(&id);
    assert!(NOW + 40 * DAY - v.paid_until <= 1); // a held stroop buys whole seconds, rounded down
    assert_eq!(v.pay.held, 400 * U * 40 / 120);
}

#[test]
fn the_owner_cannot_promise_borrow_or_unlock_past_the_cover() {
    let s = setup(10_000, 1_000);
    s.salary(&s.ana, 400 * U, 4);
    let now = NOW;
    let too_much = s.account.try_open_pay(&s.bob, &None, &(33 * U), &now, &(now + MONTH), &MONTH, &false);
    assert_eq!(refused(too_much), Error::NotCovered as u32);
    assert_eq!(refused(s.account.try_grant_limit(&s.bob, &(33 * U), &(now + MONTH))), Error::NotCovered as u32);
    assert_eq!(refused(s.account.try_borrow(&s.owner, &(33 * U))), Error::NotCovered as u32);
    assert_eq!(refused(s.account.try_withdraw_collateral(&(80 * U))), Error::NotCovered as u32);
    s.account.withdraw_collateral(&(75 * U)); // 925 XLM still cover 400 with 1.30
    assert_eq!(s.xlm(&s.owner), 75 * U);
}

#[test]
fn stopping_pay_leaves_a_full_month_of_notice() {
    let s = setup(10_000, 1_000);
    let id = s.salary(&s.ana, 300 * U, 3);
    // Nobody topped up, and the boss stops on the last day of the month that is held.
    s.at(NOW + 29 * DAY, U);
    s.account.stop_pay(&id);
    let left = s.account.pay(&id).pay;
    assert_eq!((left.held, left.total), (100 * U, 196_6666666)); // 29 days worked and 30 of notice
    assert_eq!(s.account.account().totals.pay_open, 96_6666666);
    // The notice is still a promise: it blocks the XLM, and anyone can set it aside.
    assert_eq!(refused(s.account.try_withdraw_collateral(&(600 * U))), Error::NotCovered as u32);
    assert_eq!(s.account.top_up(&id), 96_6666666);
    s.account.stop_pay(&id); // again: nothing left to take away
    s.at(NOW + 60 * DAY, U);
    assert_eq!(s.account.pay(&id).available, 196_6666666);
    s.check_books(&[id], &[]);
}

#[test]
fn stopping_pay_late_takes_no_worked_day() {
    let s = setup(10_000, 1_000);
    let id = s.salary(&s.bob, 300 * U, 3);
    s.at(NOW + 45 * DAY, U); // half a month worked beyond what was held
    s.account.stop_pay(&id);
    assert_eq!((s.account.pay(&id).available, s.account.pay(&id).pay.total), (100 * U, 250 * U));
    s.account.top_up(&id);
    assert_eq!(s.account.pay(&id).available, 150 * U);
    s.check_books(&[id], &[]);
}

#[test]
fn a_bill_is_covered_first_and_held_before_its_day() {
    let s = setup(10_000, 1_000);
    let due = NOW + 60 * DAY;
    let id = s.account.open_pay(&s.shop, &None, &(200 * U), &due, &due, &(7 * DAY), &true);
    let a = s.account.account();
    assert_eq!((a.debt, a.totals.pay_open), (0, 200 * U)); // no loan yet, so no interest
    assert_eq!(refused(s.account.try_top_up(&id)), Error::NothingToHold as u32);
    assert_eq!(refused(s.account.try_stop_pay(&id)), Error::Firm as u32);
    s.at(due - 7 * DAY, U);
    assert_eq!(s.account.top_up(&id), 200 * U);
    assert_eq!(refused(s.account.try_draw(&id, &s.shop, &1)), Error::TooMuch as u32);
    s.at(due, U);
    s.account.draw(&id, &s.shop, &(200 * U));
    assert_eq!(s.usdc(&s.shop), 200 * U);
}

#[test]
fn the_payee_can_give_back_what_is_not_earned() {
    let s = setup(10_000, 1_000);
    let id = s.salary(&s.ana, 300 * U, 3);
    s.at(NOW + 6 * DAY, U);
    assert_eq!(s.account.release(&id), 80 * U);
    assert_eq!((s.account.pay(&id).available, s.account.account().totals.pay_open), (20 * U, 0));
    assert!(s.account.account().debt < 21 * U); // the 80 paid the loan down
    s.at(NOW + 3 * MONTH, U);
    assert_eq!(s.account.pay(&id).available, 20 * U);
    // Days worked but not in cash yet are not given up.
    let id2 = s.salary(&s.bob, 90 * U, 3);
    s.at(NOW + 5 * MONTH, U);
    assert_eq!(s.account.release(&id2), 0);
    s.account.top_up(&id2);
    assert_eq!(s.account.pay(&id2).available, 60 * U);
    // With no loan left, the cash goes to the owner.
    let id3 = s.salary(&s.bob, 30 * U, 1);
    s.mint(&s.usdc, &s.shop, 1_000 * U);
    s.account.repay(&s.shop, &(1_000 * U));
    assert_eq!(s.account.release(&id3), 30 * U);
    assert_eq!(s.usdc(&s.owner), 30 * U);
    s.check_books(&[id, id2, id3], &[]);
}

#[test]
fn a_person_can_have_many_promises() {
    let s = setup(10_000, 1_000);
    let ids = [s.salary(&s.ana, 100 * U, 1), s.salary(&s.ana, 100 * U, 1), s.salary(&s.ana, 100 * U, 1)];
    assert_eq!(ids, [0, 1, 2]);
    s.at(NOW + MONTH, U);
    for id in ids { s.account.draw(&id, &s.ana, &(100 * U)); }
    assert_eq!(s.usdc(&s.ana), 300 * U);
}

#[test]
fn limits_end_at_once_and_free_their_room() {
    let s = setup(10_000, 1_000);
    let id = s.account.grant_limit(&s.bob, &(100 * U), &(NOW + DAY));
    s.account.spend(&id, &s.shop, &(30 * U));
    assert_eq!(refused(s.account.try_spend(&id, &s.shop, &(71 * U))), Error::TooMuch as u32);
    assert_eq!(refused(s.account.try_close_limit(&id)), Error::LimitEnded as u32);
    s.account.revoke_limit(&id);
    assert_eq!(refused(s.account.try_spend(&id, &s.shop, &U)), Error::LimitEnded as u32);
    assert_eq!(refused(s.account.try_revoke_limit(&id)), Error::LimitEnded as u32);
    let id2 = s.account.grant_limit(&s.bob, &(100 * U), &(NOW + DAY));
    s.at(NOW + DAY + 1, U);
    assert_eq!(refused(s.account.try_spend(&id2, &s.shop, &U)), Error::LimitEnded as u32);
    s.account.close_limit(&id2);
    assert_eq!(s.account.account().totals.limit_open, 0);
    s.check_books(&[], &[id, id2]);
}

#[test]
fn the_loan_can_be_repaid_and_everything_unlocked() {
    let s = setup(10_000, 1_000);
    let id = s.salary(&s.ana, 100 * U, 1);
    s.at(NOW + MONTH, U);
    s.account.draw(&id, &s.ana, &(100 * U));
    s.mint(&s.usdc, &s.shop, 500 * U);
    s.account.repay(&s.shop, &(500 * U)); // anyone, and too much comes back
    assert_eq!(s.account.account().debt, 0);
    assert!(s.usdc(&s.shop) > 390 * U);
    s.account.withdraw_collateral(&(1_000 * U));
    assert_eq!(s.xlm(&s.owner), 1_000 * U);
}

#[test]
fn amounts_dates_and_places_that_make_no_sense_are_refused() {
    let s = setup(10_000, 1_000);
    let open = |total: i128, start: u64, end: u64, period: u64| refused(s.account.try_open_pay(&s.ana, &None, &total, &start, &end, &period, &false));
    assert_eq!(open(0, NOW, NOW + DAY, DAY), Error::BadAmount as u32);
    assert_eq!(open(U, NOW + DAY, NOW, DAY), Error::BadDates as u32);
    assert_eq!(open(U, NOW - DAY, NOW, DAY), Error::BadDates as u32);
    assert_eq!(open(U, NOW, NOW + DAY, 0), Error::BadDates as u32);
    assert_eq!(open(i128::MAX, NOW, NOW + DAY, DAY), Error::BadAmount as u32);
    let id = s.salary(&s.ana, 100 * U, 1);
    s.at(NOW + MONTH, U);
    for to in [&s.account.address, &s.pool.address] {
        assert_eq!(refused(s.account.try_draw(&id, to, &U)), Error::BadRecipient as u32);
        assert_eq!(refused(s.account.try_borrow(to, &U)), Error::BadRecipient as u32);
        assert_eq!(refused(s.account.try_grant_limit(to, &U, &(NOW + 2 * MONTH))), Error::BadRecipient as u32);
        assert_eq!(refused(s.account.try_open_pay(to, &None, &U, &NOW, &(NOW + 2 * MONTH), &DAY, &false)), Error::BadRecipient as u32);
    }
    for amount in [0, -5] {
        assert_eq!(refused(s.account.try_draw(&id, &s.ana, &amount)), Error::BadAmount as u32);
        assert_eq!(refused(s.account.try_borrow(&s.owner, &amount)), Error::BadAmount as u32);
        assert_eq!(refused(s.account.try_deposit_collateral(&amount)), Error::BadAmount as u32);
        assert_eq!(refused(s.account.try_withdraw_collateral(&amount)), Error::BadAmount as u32);
        assert_eq!(refused(s.account.try_repay(&s.owner, &amount)), Error::BadAmount as u32);
        assert_eq!(refused(s.account.try_grant_limit(&s.bob, &amount, &(NOW + 2 * MONTH))), Error::BadAmount as u32);
    }
    let limit = s.account.grant_limit(&s.bob, &U, &(NOW + 2 * MONTH));
    assert_eq!(refused(s.account.try_spend(&limit, &s.shop, &0)), Error::BadAmount as u32);
    assert_eq!(refused(s.account.try_spend(&limit, &s.pool.address, &1)), Error::BadRecipient as u32);
    assert_eq!(refused(s.account.try_grant_limit(&s.bob, &U, &NOW)), Error::BadDates as u32);
    assert_eq!(refused(s.account.try_pay(&99)), Error::NotFound as u32);
    assert_eq!(refused(s.account.try_limit(&id)), Error::NotFound as u32);
}

/// Each call needs exactly one signature, by the right person. Every other address is refused.
#[test]
fn only_the_right_person_can_act() {
    let s = setup(10_000, 1_000);
    let pay = s.account.open_pay(&s.ana, &Some(s.shop.clone()), &(300 * U), &NOW, &(NOW + 3 * MONTH), &MONTH, &false);
    let limit = s.account.grant_limit(&s.bob, &(20 * U), &(NOW + 6 * MONTH));
    s.at(NOW + MONTH, U);
    let thief = s.lender.clone();
    let a = &s.account;
    let owner_calls = |who: &soroban_sdk::Address| {
        s.only(who, "stop_pay", (pay,));
        assert!(a.try_stop_pay(&pay).is_err());
        s.only(who, "revoke_limit", (limit,));
        assert!(a.try_revoke_limit(&limit).is_err());
        s.only(who, "withdraw_collateral", (U,));
        assert!(a.try_withdraw_collateral(&U).is_err());
        s.only(who, "borrow", (who.clone(), U));
        assert!(a.try_borrow(who, &U).is_err());
        s.only(who, "grant_limit", (who.clone(), U, NOW + 6 * MONTH));
        assert!(a.try_grant_limit(who, &U, &(NOW + 6 * MONTH)).is_err());
        s.only(who, "open_pay", (who.clone(), None::<soroban_sdk::Address>, U, NOW, NOW + 6 * MONTH, DAY, false));
        assert!(a.try_open_pay(who, &None, &U, &NOW, &(NOW + 6 * MONTH), &DAY, &false).is_err());
    };
    for who in [&thief, &s.ana, &s.bob] { owner_calls(who); }
    for who in [&thief, &s.owner, &s.bob, &s.shop] {
        s.only(who, "draw", (pay, who.clone(), U));
        assert!(a.try_draw(&pay, who, &U).is_err());
        s.only(who, "release", (pay,));
        assert!(a.try_release(&pay).is_err());
    }
    for who in [&thief, &s.owner, &s.ana] {
        s.only(who, "spend", (limit, who.clone(), U));
        assert!(a.try_spend(&limit, who, &U).is_err());
    }
    for who in [&thief, &s.owner, &s.bob] {
        s.only(who, "secure", (who.clone(), pay));
        assert_eq!(refused(a.try_secure(who, &pay)), Error::NotTheirs as u32);
        s.only(who, "secure", (s.ana.clone(), pay));
        assert!(a.try_secure(&s.ana, &pay).is_err()); // naming the payee does not help
    }
    // The right ones, each with its one signature.
    s.only(&s.shop, "secure", (s.shop.clone(), pay));
    a.secure(&s.shop, &pay);
    s.only(&s.ana, "draw", (pay, s.shop.clone(), U));
    a.draw(&pay, &s.shop, &U);
    s.only(&s.bob, "spend", (limit, s.shop.clone(), U));
    a.spend(&limit, &s.shop, &U);
    s.only(&s.owner, "stop_pay", (pay,));
    a.stop_pay(&pay);
    s.only(&s.ana, "release", (pay,));
    a.release(&pay);
    s.only(&s.ana, "claim", (soroban_sdk::vec![&s.env, 1u32],));
    assert!(a.try_claim(&soroban_sdk::vec![&s.env, 1]).is_err());
    s.only(&s.owner, "claim", (soroban_sdk::vec![&s.env, 1u32],));
    a.claim(&soroban_sdk::vec![&s.env, 1]);
}
