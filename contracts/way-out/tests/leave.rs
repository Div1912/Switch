//! WayOut against the real Blend V2 pool code: a pool with almost no cash, and the ways its savers get out of it.
use common::{req, setup, Person, S, U};
use soroban_sdk::{testutils::Ledger, token::StellarAssetClient, vec, Address, Vec};
use way_out::{types::How, Error, Offer};

mod common;

impl S<'_> {
    fn dollars(&self, who: &Address) -> i128 {
        self.usdc.balance(who)
    }
}

/// The whole idea. The pool is active, on ice or frozen, and refuses all three savers. Leo changes pools and brings no
/// dollars. With real signatures only.
#[test]
fn one_moving_loan_lets_three_savers_out() {
    for status in [0u32, 2, 4] {
        let s = setup();
        let (e, usdc) = (&s.env, &s.usdc.address);
        s.a.set_status(&status);
        assert!(s.a.try_submit(&s.maya, &s.maya, &s.maya, &req(e, usdc, 200 * U, 3)).is_err(), "the pool says no");
        assert!(s.a.try_submit(&s.ravi, &s.ravi, &s.ravi, &req(e, usdc, 150 * U, 1)).is_err());
        assert!(s.vault.try_withdraw(&s.ana, &(100 * U)).is_err());
        let (owed, cash, (saved, lent)) = (s.owed(&s.a, &s.leo), s.dollars(&s.a.address), s.books());
        assert_eq!(s.dollars(&s.leo), 0);

        let (offers, how) = (s.three(), s.move_all());
        s.half_way(&offers);
        s.sign_all(&offers, &how);
        let gain = s.way.take(&offers, &s.leo, &how, &0);

        // Half way through the rise of a 2% offer: 1% less than what they had saved.
        assert_eq!([&s.maya, &s.ravi, &s.ana].map(|who| s.dollars(who)), [198 * U, 1_485_000_000, 99 * U]);
        assert_eq!(gain, 45_000_000, "1% of 450");
        assert_eq!(s.dollars(&s.leo), gain + 10, "and what was over the debt");
        // The loan is the same loan on the other pool.
        assert_eq!(s.owed(&s.a, &s.leo), 0);
        assert!((s.owed(&s.b, &s.leo) - owed - 10).abs() <= 2);
        assert!(s.a.get_positions(&s.leo).collateral.is_empty());
        assert!(s.b.get_positions(&s.leo).collateral.get(1).unwrap() >= 1_000 * U - 10);
        // Those who stay are not worse off: more cash behind less savings.
        let (saved_now, lent_now) = s.books();
        assert!(s.dollars(&s.a.address) >= cash && lent_now * saved < lent * saved_now);
        for me in [&s.way.address, &s.till.address] {
            assert_eq!((s.dollars(me), s.xlm.balance(me)), (0, 0), "nothing is kept");
        }
        s.env.mock_all_auths();
        assert_eq!(s.way.try_take(&offers, &s.leo, &How::Save, &0), Err(Ok(Error::Used.into())));
    }
}

#[test]
fn part_of_a_loan_can_move() {
    let s = setup();
    let owed = s.owed(&s.a, &s.leo);
    let offers = vec![&s.env, s.maya(200, 1)];
    s.half_way(&offers);
    s.way.take(&offers, &s.leo, &s.move_part(200 * U, 400), &0);
    assert_eq!(s.dollars(&s.maya), 198 * U);
    assert!((owed - s.owed(&s.a, &s.leo) - 200 * U).abs() <= 2);
}

#[test]
fn a_borrower_can_pay_back_and_a_new_saver_can_take_the_place() {
    let s = setup();
    let e = &s.env;
    s.half_way(&vec![e, s.maya(100, 1), s.maya(100, 2), s.ana(50, 2)]);
    s.usdc.transfer(&s.nina, &s.leo, &(300 * U));
    s.a.set_status(&4);
    let (cash, owed) = (s.dollars(&s.a.address), s.owed(&s.a, &s.leo));
    assert!(s.way.try_take(&vec![e, s.maya(100, 1)], &s.nina, &How::Save, &0).is_err(), "frozen: no new savings");
    s.way.take(&vec![e, s.maya(100, 1)], &s.leo, &How::Repay(s.a.address.clone(), 100 * U), &0);
    assert_eq!((s.dollars(&s.maya), s.dollars(&s.leo), s.dollars(&s.a.address)), (99 * U, 201 * U, cash));
    assert!((owed - s.owed(&s.a, &s.leo) - 100 * U).abs() <= 2, "100 less debt for 99");

    s.a.set_status(&2);
    s.way.take(&vec![e, s.maya(100, 2), s.ana(50, 2)], &s.nina, &How::Save, &0);
    assert_eq!((s.dollars(&s.maya), s.dollars(&s.ana), s.dollars(&s.nina)), (198 * U, 495_000_000, 5_515_000_000));
    assert_eq!(s.vault.get_underlying_tokens(&s.nina), 50 * U);
}

/// Interest runs every second, so a borrower who closes a loan sends a little more, and Blend returns it.
#[test]
fn a_borrower_can_close_the_whole_loan() {
    let s = setup();
    s.usdc.transfer(&s.nina, &s.leo, &(600 * U));
    let owed = s.owed(&s.a, &s.leo);
    s.half_way(&s.three());
    s.way.take(&s.three(), &s.leo, &How::Repay(s.a.address.clone(), owed + 5 * U), &0);
    assert_eq!(s.owed(&s.a, &s.leo), 0);
    assert!((600 * U - owed + 45_000_000 - s.dollars(&s.leo)).abs() <= 2, "only the loan, less the discounts");
}

/// Lent out to the last cent, then an hour of interest: borrowers owe a little more than savers are owed, and Blend lets
/// nobody out until that gap is paid. A move or a repayment that is a little larger still works.
#[test]
fn a_pool_that_is_dry_to_the_last_cent() {
    let s = setup();
    let e = &s.env;
    let (saved, lent) = s.books();
    s.a.submit(&s.ravi, &s.ravi, &s.ravi, &req(e, &s.usdc.address, saved - lent - 5_000, 1));
    e.ledger().with_mut(|l| l.timestamp += 3_600);
    s.usdc.transfer(&s.nina, &s.leo, &(300 * U));
    let (saved, lent) = s.books();
    assert!(lent > saved);
    let gap = lent - saved + 5_000;
    let one = |id| vec![e, s.maya(50, id)];
    s.half_way(&vec![e, s.maya(50, 2), s.maya(50, 3)]);
    let repay = |amount| How::Repay(s.a.address.clone(), amount);
    assert!(s.way.try_take(&one(1), &s.nina, &How::Save, &0).is_err());
    assert!(s.way.try_take(&one(2), &s.leo, &repay(50 * U), &0).is_err());
    s.way.take(&one(2), &s.leo, &repay(50 * U + gap), &0);
    assert!(s.way.try_take(&one(3), &s.leo, &s.move_part(50 * U - gap, 100), &0).is_err());
    s.way.take(&one(3), &s.leo, &s.move_part(50 * U + gap, 100), &0);
    assert_eq!(s.dollars(&s.maya), 99 * U);
}

#[test]
fn a_saver_who_also_owes_can_leave_only_while_that_loan_stays_healthy() {
    for (borrowed, works) in [(100, true), (250, false)] {
        let s = setup();
        s.a.submit(&s.maya, &s.maya, &s.maya, &req(&s.env, &s.xlm.address, borrowed * U, 4));
        let (offers, how) = (vec![&s.env, s.maya(100, 1)], s.move_all());
        s.sign_all(&offers, &how);
        assert_eq!(s.way.try_take(&offers, &s.leo, &how, &0).is_ok(), works);
    }
}

/// Fifteen savers with real signatures leave with one loan.
#[test]
fn fifteen_savers_leave_with_one_loan() {
    let s = setup();
    let e = &s.env;
    let mut offers: Vec<Offer> = vec![e];
    StellarAssetClient::new(e, &s.xlm.address).mint(&s.nina, &(5_000 * U));
    for seed in 100..115u32 {
        let who = e.register(Person, (seed,));
        s.usdc.transfer(&s.nina, &who, &(30 * U));
        s.a.submit(&who, &who, &who, &req(e, &s.usdc.address, 30 * U, 2));
        offers.push_back(Offer { seller: who, ..s.maya(30, 1) });
    }
    s.a.submit(&s.nina, &s.nina, &s.nina, &req(e, &s.xlm.address, 5_000 * U, 2));
    let cash = s.dollars(&s.a.address);
    s.a.submit(&s.nina, &s.nina, &s.nina, &req(e, &s.usdc.address, cash - 25 * U, 4));
    s.half_way(&offers);
    let how = s.move_all();
    s.sign_all(&offers, &how);
    assert_eq!(s.way.take(&offers, &s.leo, &how, &0), 45_000_000);
    assert!(offers.iter().all(|o| s.dollars(&o.seller) == 297_000_000));
}
