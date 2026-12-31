//! Small rules that a wrong sign or a wrong comparison would break without any other test noticing.
mod common;
use backed_account::{Alarm, BackedAccount, BackedAccountClient, Config, Error, Moved};
use common::*;
use soroban_sdk::{
    contract, contractimpl,
    testutils::{storage::{Instance as _, Persistent as _}, Events as _, Ledger as _},
    Address, Env, Event,
};

#[test]
fn open_pay_and_open_limits_add_up() {
    let s = setup(10_000, 1_000);
    s.salary(&s.ana, 300 * U, 3);
    s.account.grant_limit(&s.bob, &(100 * U), &(NOW + MONTH));
    // 432.69 can be promised in all, and 400 are.
    assert_eq!(refused(s.account.try_borrow(&s.owner, &(33 * U))), Error::NotCovered as u32);
    s.account.borrow(&s.owner, &(32 * U));
}

#[test]
fn a_promise_whose_first_payday_the_pool_cannot_lend_is_refused_whole() {
    let s = setup(50, 1_000);
    let most = s.account.account().lendable;
    assert!(most > 47 * U && most < 48 * U); // Blend lends 95% of 50
    let open = |total: i128| s.account.try_open_pay(&s.ana, &None, &total, &NOW, &(NOW + MONTH), &MONTH, &false);
    assert_eq!(refused(open(most + 1)), Error::PoolCannotLend as u32);
    assert_eq!(s.account.account().totals.next_id, 0);
    assert_eq!(refused(open(most)), 0);
    assert_eq!(s.account.pay(&0).pay.held, most);
}

#[test]
fn a_pool_with_too_little_for_all_later_pay_rings_the_alarm() {
    // 300 promised, 100 held, 200 still to borrow. The alarm asks for twice that.
    for (supply, alarm) in [(530, Alarm::Calm), (520, Alarm::PoolBusy)] {
        let s = setup(supply, 1_000);
        s.salary(&s.ana, 300 * U, 3);
        assert_eq!(s.account.account().alarm, alarm);
    }
}

#[test]
fn stopping_pay_does_not_change_its_speed() {
    let s = setup(10_000, 1_000);
    let id = s.salary(&s.ana, 300 * U, 3);
    s.at(NOW + 10 * DAY, U);
    s.account.stop_pay(&id);
    let p = s.account.pay(&id).pay;
    // Ten days worked and a month of notice, at 100 a month. The cut rounds down by less than a second.
    assert_eq!((p.total, p.end), (133_3333333, NOW + 40 * DAY - 1));
    s.at(NOW + 15 * DAY, U);
    assert!((50 * U..50 * U + 1_000).contains(&s.account.pay(&id).available));
}

#[test]
fn an_account_with_senseless_settings_cannot_be_made() {
    let s = setup(10_000, 1_000);
    let good = s.account.get_config();
    let bad = [
        Config { max_price_age: 0, ..good.clone() },
        Config { debt_asset: good.coll_asset.clone(), ..good.clone() },
        Config { pool: good.debt_asset.clone(), ..good.clone() },
    ];
    s.env.register(BackedAccount, (good,));
    for c in bad {
        let made = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| s.env.register(BackedAccount, (c,))));
        assert!(made.is_err());
    }
}

#[test]
fn money_that_leaves_is_reported_as_negative() {
    let s = setup(10_000, 1_000);
    let last = || s.env.events().all().filter_by_contract(&s.account.address);
    s.account.withdraw_collateral(&(5 * U));
    assert_eq!(last(), std::vec![Moved { who: s.owner.clone(), xlm: -5 * U, usdc: 0 }.to_xdr(&s.env, &s.account.address)]);
    s.account.borrow(&s.shop, &(7 * U));
    assert_eq!(last(), std::vec![Moved { who: s.shop.clone(), xlm: 0, usdc: -7 * U }.to_xdr(&s.env, &s.account.address)]);
}

#[test]
fn every_touch_renews_what_the_payee_depends_on() {
    let s = setup(10_000, 1_000);
    let id = s.salary(&s.ana, 100 * U, 1);
    let most = s.env.storage().max_ttl();
    let left = || s.env.as_contract(&s.account.address, || {
        (s.env.storage().instance().get_ttl(), s.env.storage().persistent().get_ttl(&backed_account::DataKey::Pay(id)))
    });
    s.env.ledger().set_sequence_number(1_000 + most * 6 / 10);
    s.at(NOW + MONTH, U);
    assert!(left().1 < most / 2);
    s.account.draw(&id, &s.ana, &U);
    assert_eq!(left(), (most, most));
}

#[test]
fn a_limit_works_through_its_last_second() {
    let s = setup(10_000, 1_000);
    let id = s.account.grant_limit(&s.bob, &(10 * U), &(NOW + DAY));
    s.at(NOW + DAY, U);
    s.account.spend(&id, &s.shop, &(4 * U));
    s.at(NOW + DAY + 1, U);
    assert_eq!(refused(s.account.try_spend(&id, &s.shop, &U)), Error::LimitEnded as u32);
}

#[test]
fn cash_shown_is_what_was_not_taken_yet() {
    let s = setup(10_000, 1_000);
    let id = s.salary(&s.ana, 100 * U, 1);
    s.at(NOW + MONTH, U);
    s.account.draw(&id, &s.ana, &(30 * U));
    let v = s.account.pay(&id);
    assert_eq!((v.cash, v.available, s.usdc(&s.account.address)), (70 * U, 70 * U, 70 * U));
}

#[test]
fn locked_xlm_counts_with_what_it_has_earned() {
    let s = setup(10_000, 1_000);
    s.mint(&s.usdc, &s.shop, 2_000 * U);
    s.pool.submit(&s.shop, &s.shop, &s.shop, &request(&s.env, &s.usdc, 2_000 * U, 2));
    s.pool.submit(&s.shop, &s.shop, &s.shop, &request(&s.env, &s.xlm, 500 * U, 4));
    assert_eq!(s.account.account().collateral, 1_000 * U);
    s.at(NOW + 12 * MONTH, U);
    let locked = s.account.account().collateral;
    assert!(locked > 1_001 * U, "{locked}");
}

#[test]
fn cover_counts_when_the_loan_equals_what_is_still_promised() {
    let s = setup(10_000, 1_000);
    s.salary(&s.ana, 200 * U, 2); // 100 borrowed, 100 promised
    assert_eq!(refused(s.account.try_withdraw_collateral(&(600 * U))), Error::NotCovered as u32);
    s.account.withdraw_collateral(&(500 * U));
}

#[contract]
pub struct Book;
#[contractimpl]
impl Book {
    pub fn note(env: Env, account: Address, payee: Address, id: u32) {
        account.require_auth();
        env.storage().instance().set(&id, &(account, payee));
    }
    pub fn line(env: Env, id: u32) -> Option<(Address, Address)> {
        env.storage().instance().get(&id)
    }
}

#[test]
fn every_promise_is_listed_and_a_refused_one_is_not() {
    let s = setup(10_000, 1_000);
    let book = BookClient::new(&s.env, &s.env.register(Book, ()));
    let config = Config { book: Some(book.address.clone()), ..s.account.get_config() };
    let a = BackedAccountClient::new(&s.env, &s.env.register(BackedAccount, (config,)));
    s.mint(&s.xlm, &s.owner, 1_000 * U);
    a.deposit_collateral(&(1_000 * U)); // room for 432 USDC
    let due = NOW + DAY;
    let pay = a.open_pay(&s.ana, &None, &(10 * U), &due, &due, &1, &false);
    let limit = a.grant_limit(&s.bob, &(10 * U), &due);
    assert_eq!(refused(a.try_grant_limit(&s.shop, &(500 * U), &due)), Error::NotCovered as u32);
    assert_eq!(book.line(&pay), Some((a.address.clone(), s.ana.clone())));
    assert_eq!(book.line(&limit), Some((a.address.clone(), s.bob.clone())));
    assert_eq!(book.line(&(limit + 1)), None);
}

#[test]
fn a_backstop_that_does_not_answer_is_no_reason_to_be_calm() {
    let s = setup(10_000, 1_000);
    let config = Config { backstop: s.usdc.clone(), ..s.account.get_config() };
    let a = BackedAccountClient::new(&s.env, &s.env.register(BackedAccount, (config,)));
    assert_eq!(a.account().alarm, Alarm::BackstopLeaving);
}
