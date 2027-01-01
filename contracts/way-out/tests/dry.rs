//! The mark: when a discount starts, when it goes away, and what somebody gains who drains or fills the pool on purpose.
use common::{req, setup, S, U};
use soroban_sdk::{contract, contractimpl, testutils::{Events, Ledger}, vec, Address, Env, Vec};
use way_out::{
    types::{Door, How},
    Error, Offer,
};

mod common;

impl S<'_> {
    /// Nina puts dollars into the pool (0) or takes them out (1).
    fn nina(&self, dollars: i128, request_type: u32) {
        self.a.submit(&self.nina, &self.nina, &self.nina, &req(&self.env, &self.usdc.address, dollars * U, request_type));
    }
    fn mark(&self, offer: &Offer) {
        self.way.mark(&vec![&self.env, offer.clone()]);
    }
    fn events(&self) -> usize {
        self.env.events().all().filter_by_contract(&self.way.address).events().len()
    }
}

#[test]
fn a_mark_comes_with_the_dry_spell_and_goes_with_it() {
    let s = setup();
    let offer = s.maya(200, 1);
    s.nina(500, 0);
    s.mark(&offer);
    assert_eq!((s.events(), s.way.dry_since(&offer)), (0, None), "the pool can pay");
    s.nina(500, 1);
    s.wait(10);
    assert_eq!((s.way.dry_since(&offer), s.way.price(&offer)), (None, 200 * U), "dry, but nobody has shown it");
    s.mark(&offer);
    assert_eq!((s.events(), s.way.dry_since(&offer)), (1, Some(1060)));
    s.wait(20);
    s.mark(&offer);
    assert_eq!((s.events(), s.way.dry_since(&offer)), (0, Some(1060)), "a second mark does not move the first");
    assert_eq!(s.way.price(&offer), 200 * U - 8_000_000, "0.4% after a fifth of the rise");
    s.nina(500, 0);
    s.mark(&offer);
    assert_eq!((s.events(), s.way.dry_since(&offer)), (1, None));
}

#[test]
fn the_discount_rises_in_a_line_from_the_mark() {
    let s = setup();
    let offer = Offer { rise: 40, ..s.maya(100, 1) };
    s.mark(&offer);
    for (ledger, given_up) in [(1050, 0), (1051, 500_000), (1070, U), (1090, 2 * U), (1100, 2 * U)] {
        s.env.ledger().set_sequence_number(ledger);
        assert_eq!(100 * U - s.way.price(&offer), given_up);
    }
}

/// To the last cent: the pool can pay an offer as large as its cash.
#[test]
fn cash_equal_to_the_amount_is_not_dry() {
    let s = setup();
    let cash = s.usdc.balance(&s.a.address);
    let [equal, more] = [cash, cash + 1].map(|amount| Offer { amount, ..s.maya(1, 1) });
    s.way.mark(&vec![&s.env, equal.clone(), more.clone()]);
    assert_eq!((s.way.dry_since(&equal), s.way.dry_since(&more)), (None, Some(1050)));
}

/// Nina drains the pool, marks and takes. All in one ledger, as one transaction could.
#[test]
fn draining_and_taking_in_one_ledger_gains_nothing() {
    let s = setup();
    let offers = vec![&s.env, s.maya(200, 1), s.ana(100, 1)];
    s.nina(500, 0);
    let had = s.usdc.balance(&s.nina);
    s.nina(500, 1);
    s.way.mark(&offers);
    assert_eq!(s.way.try_take(&offers, &s.nina, &How::Save, &1), Err(Ok(Error::TooDear.into())));
    assert_eq!(s.way.take(&offers, &s.nina, &How::Save, &0), 0);
    assert_eq!((s.usdc.balance(&s.maya), s.usdc.balance(&s.ana)), (200 * U, 100 * U));
    assert_eq!(s.usdc.balance(&s.nina), had + 200 * U, "500 out, 300 in");
}

/// Nina has the pool dry in two ledgers only. If nobody clears the mark between them she gets the discount, all that the
/// saver signed and no more. If somebody does, she gets nothing.
#[test]
fn draining_twice_pays_only_while_nobody_clears_the_mark() {
    for (cleared, gain) in [(false, 4 * U), (true, 0)] {
        let s = setup();
        let offers = vec![&s.env, Offer { rise: 50, ..s.maya(200, 1) }];
        s.nina(500, 0);
        s.nina(500, 1);
        s.way.mark(&offers);
        s.nina(500, 0);
        s.wait(50);
        assert_eq!(s.way.price(&offers.get_unchecked(0)), 200 * U, "while there is cash the mark counts for nothing");
        if cleared {
            s.way.mark(&offers);
        }
        s.env.ledger().set_sequence_number(1100);
        s.nina(500, 1);
        s.way.mark(&offers);
        assert_eq!(s.way.take(&offers, &s.nina, &How::Save, &0), gain);
    }
}

/// Nina puts cash in, clears the mark and takes the cash out again, in one ledger. It costs her a fee and the borrower the
/// discount that had grown. The saver is still paid in full and the next mark works.
#[test]
fn clearing_a_mark_with_borrowed_cash_starts_the_discount_again() {
    let s = setup();
    let offers = vec![&s.env, s.maya(200, 1)];
    let offer = offers.get_unchecked(0);
    s.half_way(&offers);
    assert_eq!(s.way.price(&offer), 198 * U);
    let had = s.usdc.balance(&s.nina);
    s.nina(300, 0);
    s.way.mark(&offers);
    s.nina(300, 1);
    assert!(had - s.usdc.balance(&s.nina) <= 1);
    s.way.mark(&offers);
    assert_eq!((s.way.dry_since(&offer), s.way.price(&offer)), (Some(1100), 200 * U));
    assert_eq!(s.way.try_take(&offers, &s.leo, &s.move_all(), &1), Err(Ok(Error::TooDear.into())), "Leo sets his least gain");

    // Dollars sent to the pool without a deposit count as cash, but they are lost to the sender.
    s.usdc.transfer(&s.nina, &s.a.address, &(200 * U));
    s.way.mark(&offers);
    assert_eq!(s.way.dry_since(&offer), None);
    assert!(s.a.try_submit(&s.nina, &s.nina, &s.nina, &req(&s.env, &s.usdc.address, 200 * U, 1)).is_err());
}

/// The savings are in a vault, the cash that counts is the pool's.
#[test]
fn an_offer_from_a_vault_looks_at_the_pool_behind_it() {
    let s = setup();
    let offer = s.ana(100, 1);
    s.usdc.transfer(&s.nina, &s.vault.address, &(500 * U));
    s.half_way(&vec![&s.env, offer.clone()]);
    assert_eq!(s.way.price(&offer), 99 * U);
    s.nina(100, 0);
    s.mark(&offer);
    assert_eq!(s.way.dry_since(&offer), None);
}

/// Answers every question about its settings with a crash.
#[contract]
struct Broken;
#[contractimpl]
impl Broken {
    pub fn get_config(_env: Env) -> (Address, Address) {
        panic!()
    }
}

#[test]
fn a_bad_offer_in_the_list_does_not_stop_the_others() {
    let s = setup();
    let (e, good) = (&s.env, s.ravi(150, 1));
    let (broken, base) = (e.register(Broken, ()), s.maya(200, 1));
    let taken = s.maya(20, 7);
    s.way.take(&vec![e, taken.clone()], &s.nina, &How::Save, &0);
    s.way.cancel(&s.maya(200, 8));
    let bad: Vec<Offer> = vec![
        e,
        taken,
        s.maya(200, 8),
        Offer { start: 1051, ..base.clone() },
        Offer { end: 1049, ..base.clone() },
        Offer { amount: 0, ..base.clone() },
        Offer { amount: -1, ..base.clone() },
        Offer { rise: 0, ..base.clone() },
        Offer { max_discount_bps: 10_001, ..base.clone() },
        Offer { end: u32::MAX, ..base.clone() },
        Offer { asset: broken.clone(), ..base.clone() },
        Offer { asset: s.leo.clone(), ..base.clone() },
        s.offer(&s.maya, Door::FeeVault(broken), 200, 1),
        s.offer(&s.maya, Door::FeeVault(s.leo.clone()), 200, 1),
    ];
    let mut all = bad.clone();
    all.push_back(good.clone());
    all.push_back(good.clone());
    e.set_auths(&[]); // nobody has to sign
    s.way.mark(&all);
    assert_eq!(s.events(), 1);
    assert_eq!(s.way.dry_since(&good), Some(1050));
    assert!(bad.iter().all(|o| s.way.dry_since(&o).is_none()));
}

#[test]
fn a_mark_lasts_as_long_as_its_offer() {
    let s = setup();
    let e = &s.env;
    let long = Offer { end: 1050 + 3_000_000, rise: 3_000_000, ..s.maya(200, 1) };
    let (taken, cancelled) = (s.ravi(100, 1), s.ravi(100, 2));
    s.way.mark(&vec![e, long.clone(), taken.clone(), cancelled.clone()]);
    s.way.take(&vec![e, taken.clone()], &s.nina, &How::Save, &0);
    s.way.cancel(&cancelled);
    s.way.mark(&vec![e, taken.clone(), cancelled.clone()]);
    assert_eq!([&taken, &cancelled].map(|o| s.way.dry_since(o)), [None, None], "nothing is left of a closed offer");
    e.ledger().set_sequence_number(long.end);
    assert_eq!((s.way.dry_since(&long), s.way.price(&long)), (Some(1050), 196 * U));
    e.ledger().set_sequence_number(long.end + 1);
    assert_eq!(s.way.dry_since(&long), Some(1050), "one ledger more, to be safe");
    e.ledger().set_sequence_number(long.end + 2);
    assert_eq!(s.way.dry_since(&long), None);
}
