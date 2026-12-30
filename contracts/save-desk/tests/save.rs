//! SaveDesk on the same nearly empty pool and fee vault as the SeatSwap tests, with the real Blend V2 and vault code.
use common::{req, setup, S, U};
use save_desk::{Door, Error, Offer, Place, SaveDesk, SaveDeskClient, Saved};
use soroban_sdk::{
    testutils::{Ledger, MockAuth, MockAuthInvoke},
    vec, Address, Bytes, IntoVal, Val, Vec,
};

#[path = "../../seat-swap/tests/common/mod.rs"]
mod common;

struct T<'a> {
    s: S<'a>,
    desk: SaveDeskClient<'a>,
}
fn desk<'a>() -> T<'a> {
    let s = setup();
    let desk = SaveDeskClient::new(&s.env, &s.env.register(SaveDesk, (s.swap.address.clone(),)));
    s.env.ledger().set_sequence_number(1050); // half way: 1% off
    T { s, desk }
}
impl T<'_> {
    fn offer(&self, door: Door, amount: i128, id: u64) -> Offer {
        let (seller, asset) = (self.s.seller.clone(), self.s.usdc.address.clone());
        Offer { seller, door, asset, amount, start: 1000, end: 1100, max_discount_bps: 200, min_receive: 0, id }
    }
    fn pool(&self) -> (Place, Door) {
        let at = self.s.pool.address.clone();
        (Place::Pool(at.clone()), Door::Blend(at, true))
    }
    fn vault(&self) -> (Place, Door) {
        let at = self.s.accounts.address.clone();
        (Place::FeeVault(at.clone()), Door::FeeVault(at))
    }
    /// What the buyer has saved, in USDC.
    fn saved(&self, place: &Place) -> i128 {
        match place {
            Place::Pool(_) => self.s.pool.get_positions(&self.s.buyer).supply.get(0).unwrap_or(0),
            Place::FeeVault(_) => self.s.accounts.get_underlying_tokens(&self.s.buyer),
        }
    }
    fn refused(&self, place: &Place, amount: i128, offers: Vec<Offer>, error: Option<Error>) {
        let (buyer, usdc) = (&self.s.buyer, &self.s.usdc);
        let got = self.desk.try_save(buyer, place, &usdc.address, &amount, &offers).err().expect("refused");
        if let Some(error) = error {
            assert_eq!(got.unwrap(), error.into());
        }
        assert_eq!((usdc.balance(buyer), self.saved(place)), (1_000 * U, 0), "nothing changed");
    }
}

#[test]
fn a_deposit_pays_the_leavers_first_and_saves_the_rest() {
    for vault in [false, true] {
        let t = desk();
        let (place, door) = if vault { t.vault() } else { t.pool() };
        let offers = vec![&t.s.env, t.offer(door.clone(), 100 * U, 1), t.offer(door, 50 * U, 2)];
        let (usdc, cash) = (&t.s.usdc, t.s.usdc.balance(&t.s.pool.address));
        let seller = usdc.balance(&t.s.seller);
        let got = t.desk.save(&t.s.buyer, &place, &usdc.address, &(250 * U), &offers);

        // 150 USDC of savings for 148.50, and 100 USDC into the pool as usual.
        assert_eq!(got, Saved { paid: 248 * U + U / 2, from_offers: 150 * U });
        assert_eq!(usdc.balance(&t.s.buyer), 1_000 * U - got.paid);
        assert_eq!(usdc.balance(&t.s.seller) - seller, 148 * U + U / 2);
        assert_eq!(usdc.balance(&t.s.pool.address) - cash, 100 * U);
        let saved = t.saved(&place);
        assert!(saved > 249 * U && saved <= 250 * U, "{saved}"); // pool shares are worth a little over 1 USDC each
        assert_eq!((usdc.balance(&t.desk.address), usdc.balance(&t.s.swap.address)), (0, 0), "nothing is kept");
    }
}

#[test]
fn with_no_offers_it_is_a_plain_deposit() {
    let t = desk();
    for (place, _) in [t.pool(), t.vault()] {
        let got = t.desk.save(&t.s.buyer, &place, &t.s.usdc.address, &(100 * U), &vec![&t.s.env]);
        assert_eq!(got, Saved { paid: 100 * U, from_offers: 0 });
        assert!(t.saved(&place) > 99 * U);
    }
}

#[test]
fn offers_that_cannot_be_taken_stop_the_deposit() {
    let t = desk();
    let e = &t.s.env;
    let (place, door) = t.pool();
    let good = t.offer(door.clone(), 100 * U, 1);
    let one = |o: &Offer| vec![e, o.clone()];
    // SeatSwap refuses these: closed, not open yet, below the seller's lowest price, more than the seller has.
    for bad in [
        Offer { end: 1049, ..good.clone() },
        Offer { start: 1051, ..good.clone() },
        Offer { min_receive: 100 * U, ..good.clone() },
        Offer { amount: 500 * U, ..good.clone() },
    ] {
        t.refused(&place, 600 * U, one(&bad), None);
    }
    // The same offer twice.
    t.refused(&place, 600 * U, vec![e, good.clone(), good.clone()], None);
    // Other savings than the buyer asked for.
    let (elsewhere, other) = t.vault();
    t.refused(&place, 600 * U, one(&t.offer(other, 100 * U, 1)), Some(Error::WrongPlace));
    t.refused(&elsewhere, 600 * U, one(&good), Some(Error::WrongPlace));
    t.refused(&place, 600 * U, one(&t.offer(Door::Shares(t.s.pool.address.clone()), 100 * U, 1)), Some(Error::WrongPlace));
    let xlm = t.s.pool.get_reserve_list().get(1).unwrap();
    t.refused(&place, 600 * U, one(&Offer { asset: xlm, ..good.clone() }), Some(Error::WrongPlace));
    // More than the buyer wants to save, and nothing at all.
    t.refused(&place, 100 * U - 1, one(&good), Some(Error::TooMuch));
    t.refused(&place, 0, vec![e], Some(Error::BadAmount));
    // Taken once, it is gone.
    t.desk.save(&t.s.buyer, &place, &good.asset, &(100 * U), &one(&good));
    assert!(t.desk.try_save(&t.s.buyer, &place, &good.asset, &(100 * U), &one(&good)).is_err());
}

/// With real signature checks: one signature each, and the buyer's fits whatever ledger the deposit lands in.
#[test]
fn the_buyer_signs_once_before_the_price_is_known() {
    let t = desk();
    let (s, e) = (&t.s, &t.s.env);
    let (place, door) = t.pool();
    let offer = t.offer(door, 100 * U, 1);
    let offers = vec![e, offer.clone()];
    let (a, b, usdc, seat, pool) = (&s.seller, &s.buyer, &s.usdc.address, &s.swap.address, &s.pool.address);
    let submit = |who: &Address, to: &Address, amount: i128, kind: u32| -> Vec<Val> {
        (who.clone(), who.clone(), to.clone(), req(e, usdc, amount, kind)).into_val(e)
    };
    let pay = |amount: i128| -> Vec<Val> { (b.clone(), pool.clone(), amount).into_val(e) };
    let (pay_100, pay_60) = ([MockAuthInvoke { contract: usdc, fn_name: "transfer", args: pay(100 * U), sub_invokes: &[] }],
        [MockAuthInvoke { contract: usdc, fn_name: "transfer", args: pay(60 * U), sub_invokes: &[] }]);
    let take = [MockAuthInvoke { contract: pool, fn_name: "submit", args: submit(b, b, 100 * U, 0), sub_invokes: &pay_100 }];
    s.env.ledger().set_sequence_number(1077);
    let got = t
        .desk
        .mock_auths(&[
            MockAuth {
                address: a,
                invoke: &MockAuthInvoke {
                    contract: seat, fn_name: "take", args: (offer.clone(),).into_val(e),
                    sub_invokes: &[MockAuthInvoke { contract: pool, fn_name: "submit", args: submit(a, seat, 100 * U, 3), sub_invokes: &[] }],
                },
            },
            MockAuth {
                address: b,
                invoke: &MockAuthInvoke {
                    contract: &t.desk.address, fn_name: "save",
                    args: (b.clone(), place.clone(), usdc.clone(), 160 * U, offers.clone()).into_val(e),
                    sub_invokes: &[
                        MockAuthInvoke { contract: seat, fn_name: "take", args: (offer.clone(), b.clone(), 100 * U).into_val(e), sub_invokes: &take },
                        MockAuthInvoke { contract: pool, fn_name: "submit", args: submit(b, b, 60 * U, 0), sub_invokes: &pay_60 },
                    ],
                },
            },
        ])
        .save(b, &place, usdc, &(160 * U), &offers);
    assert_eq!(got, Saved { paid: 160 * U - 154 * U / 100, from_offers: 100 * U }); // 77 of 100 ledgers of a 2% offer
}

#[test]
fn posted_offers_can_be_read_until_they_end() {
    let t = desk();
    let e = &t.s.env;
    let (at, other) = (&t.s.pool.address, &t.s.accounts.address);
    let text = |n: u32| Bytes::from_slice(e, &n.to_be_bytes());
    for n in 0..23 {
        t.desk.post(at, &text(n), &if n == 21 { 1060 } else { 1100 });
    }
    let (page, next) = t.desk.posts(at, &u32::MAX);
    assert_eq!((page.len(), page.first(), next), (20, Some(text(22)), 3), "newest first");
    let (page, next) = t.desk.posts(at, &next);
    assert_eq!((page.len(), page.last(), next), (3, Some(text(0)), 0));
    assert_eq!(t.desk.posts(other, &u32::MAX), (vec![e], 0));
    e.ledger().set_sequence_number(1070); // an entry lives for at least 16 ledgers
    assert_eq!(t.desk.posts(at, &u32::MAX).0.len(), 19, "the offer that ended is gone");
    for (bad, until) in [(Bytes::new(e), 1100), (Bytes::from_slice(e, &[1; 4_097]), 1100), (text(1), 1070), (text(1), u32::MAX)] {
        assert_eq!(t.desk.try_post(at, &bad, &until), Err(Ok(Error::BadPost.into())));
    }
}
