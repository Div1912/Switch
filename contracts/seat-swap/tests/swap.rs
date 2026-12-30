//! SeatSwap against the real Blend V2 pool code, with a pool that has almost no cash (tests/common). The fee vault is the
//! code of the one a savings app runs on Mainnet (CCSPXH3T...SW7YF). The share vaults are small stand ins.
use common::{req, setup, S, U};
use seat_swap::{Door, Error, Offer};
use soroban_sdk::{
    testutils::{Ledger, MockAuth, MockAuthInvoke},
    Address, IntoVal, Val, Vec,
};

mod common;

impl S<'_> {
    fn offer(&self, door: Door) -> Offer {
        Offer {
            seller: self.seller.clone(), door, asset: self.usdc.address.clone(), amount: 300 * U,
            start: 1000, end: 1100, max_discount_bps: 200, min_receive: 0, id: 1,
        }
    }
    fn blend(&self) -> Offer {
        self.offer(Door::Blend(self.pool.address.clone(), true))
    }
    fn at(&self, ledger: u32) {
        self.env.ledger().set_sequence_number(ledger);
    }
    fn refused(&self, offer: &Offer, max_price: i128, error: Error) {
        let got = self.swap.try_take(offer, &self.buyer, &max_price).err().unwrap().unwrap();
        assert_eq!(got, error.into());
    }
    /// Half way through the 2% offer: the seller gets 1% less than the savings are worth, from the buyer alone.
    fn swaps(&self, offer: &Offer, value: i128) {
        self.at(1050);
        let price = value * 99 / 100;
        let of = |a: &Address| self.usdc.balance(a);
        let (seller, buyer, cash) = (of(&self.seller), of(&self.buyer), of(&self.pool.address));
        let quote = self.swap.take(offer, &self.buyer, &price);
        assert_eq!((quote.value, quote.price), (value, price));
        assert_eq!(of(&self.seller) - seller, price);
        assert_eq!(buyer - of(&self.buyer), price);
        assert_eq!(of(&self.pool.address), cash, "the pool paid nothing");
        assert_eq!(of(&self.swap.address), 0, "the contract keeps nothing");
        self.refused(offer, i128::MAX, Error::Used);
    }
}

// ---------- the ways out ----------
#[test]
fn leaves_a_blend_pool_that_has_no_cash() {
    let s = setup();
    let normal = req(&s.env, &s.usdc.address, 300 * U, 3);
    assert!(s.pool.try_submit(&s.seller, &s.seller, &s.seller, &normal).is_err(), "a normal withdrawal is refused");
    s.swaps(&s.blend(), 300 * U);
    // Shares of the pool are rounded down by at most a few stroops.
    let got = s.pool.get_positions(&s.buyer).supply.get(0).unwrap();
    let left = s.pool.get_positions(&s.seller).collateral.get(0).unwrap();
    assert!(got > 299 * U && got <= 300 * U && left >= 100 * U - 10 && left <= 101 * U, "{got} {left}");
}

#[test]
fn leaves_a_fee_vault_whose_pool_has_no_cash() {
    let s = setup();
    assert!(s.accounts.try_withdraw(&s.seller, &(300 * U)).is_err(), "a normal withdrawal is refused");
    s.swaps(&s.offer(Door::FeeVault(s.accounts.address.clone())), 300 * U);
    assert_eq!((s.accounts.get_underlying_tokens(&s.seller), s.accounts.get_underlying_tokens(&s.buyer)), (100 * U, 300 * U));
}

#[test]
fn sells_vault_shares_at_the_value_the_vault_reports() {
    for defindex in [false, true] {
        let s = setup();
        let vault = s.shares.address.clone();
        s.swaps(&s.offer(if defindex { Door::DeFindex(vault) } else { Door::Shares(vault) }), 315 * U);
        assert_eq!((s.shares.balance(&s.seller), s.shares.balance(&s.buyer)), (100 * U, 300 * U));
        assert_eq!(s.shares.balance(&s.swap.address), 0);
    }
}

/// With real signature checks: a buyer who signed for the full value can take the offer in any later, cheaper ledger.
#[test]
fn a_share_buyer_does_not_have_to_guess_the_ledger() {
    let s = setup();
    let e = &s.env;
    let offer = s.offer(Door::Shares(s.shares.address.clone()));
    let (a, b, me, max) = (&s.seller, &s.buyer, &s.swap.address, 315 * U);
    let give: Vec<Val> = (a.clone(), me.clone(), offer.amount).into_val(e);
    let pay: Vec<Val> = (b.clone(), me.clone(), max).into_val(e);
    let (seller, buyer) = (s.usdc.balance(a), s.usdc.balance(b));
    s.at(1050);
    s.swap
        .mock_auths(&[
            MockAuth {
                address: a,
                invoke: &MockAuthInvoke {
                    contract: me, fn_name: "take", args: (offer.clone(),).into_val(e),
                    sub_invokes: &[MockAuthInvoke { contract: &s.shares.address, fn_name: "transfer", args: give, sub_invokes: &[] }],
                },
            },
            MockAuth {
                address: b,
                invoke: &MockAuthInvoke {
                    contract: me, fn_name: "take", args: (offer.clone(), b.clone(), max).into_val(e),
                    sub_invokes: &[MockAuthInvoke { contract: &s.usdc.address, fn_name: "transfer", args: pay, sub_invokes: &[] }],
                },
            },
        ])
        .take(&offer, b, &max);
    let price = max * 99 / 100;
    assert_eq!((s.usdc.balance(a) - seller, buyer - s.usdc.balance(b)), (price, price));
}

#[test]
fn small_buyers_can_each_take_a_part() {
    let s = setup();
    for id in 1..=3 {
        let part = Offer { amount: 100 * U, id, ..s.blend() };
        s.swap.take(&part, &s.buyer, &(100 * U));
    }
    assert_eq!(s.usdc.balance(&s.buyer), 700 * U);
}

// ---------- what is refused ----------
#[test]
fn cancelled_closed_or_badly_priced_offers_are_refused() {
    let s = setup();
    let offer = s.blend();
    s.at(999);
    s.refused(&offer, 300 * U, Error::NotOpen);
    s.at(1010);
    s.refused(&offer, 299 * U, Error::AboveMaxPrice);
    s.refused(&Offer { min_receive: 300 * U, ..offer.clone() }, 300 * U, Error::BelowMinReceive);
    s.swap.cancel(&offer);
    s.refused(&offer, 300 * U, Error::Used);
    s.at(1101);
    s.refused(&Offer { id: 2, ..offer.clone() }, 300 * U, Error::NotOpen);
    for bad in [
        Offer { amount: 0, ..offer.clone() },
        Offer { end: 1000, ..offer.clone() },
        Offer { max_discount_bps: 10_001, ..offer.clone() },
        Offer { min_receive: -1, ..offer.clone() },
    ] {
        s.refused(&bad, 300 * U, Error::BadOffer);
    }
}

#[test]
fn only_the_seller_can_cancel() {
    let s = setup();
    let offer = s.blend();
    let cancel = |who: &Address| {
        let args = (offer.clone(),).into_val(&s.env);
        let invoke = &MockAuthInvoke { contract: &s.swap.address, fn_name: "cancel", args, sub_invokes: &[] };
        s.swap.mock_auths(&[MockAuth { address: who, invoke }]).try_cancel(&offer).is_ok()
    };
    assert!(!cancel(&s.buyer));
    assert_eq!(s.swap.quote(&offer).price, 300 * U, "the offer is still open");
    assert!(cancel(&s.seller));
    s.refused(&offer, 300 * U, Error::Used);
}

#[test]
fn a_seller_with_too_little_saved_is_refused() {
    let s = setup();
    for door in [Door::Blend(s.pool.address.clone(), true), Door::FeeVault(s.accounts.address.clone())] {
        let offer = Offer { amount: 500 * U, ..s.offer(door) };
        s.refused(&offer, 500 * U, Error::ShortPaid);
    }
    assert_eq!(s.usdc.balance(&s.buyer), 1_000 * U);
}

#[test]
fn a_frozen_pool_stops_the_swap_and_an_on_ice_pool_does_not() {
    let s = setup();
    s.pool.set_status(&4);
    assert!(s.swap.try_take(&s.blend(), &s.buyer, &(300 * U)).is_err());
    s.pool.set_status(&2);
    s.swap.take(&s.blend(), &s.buyer, &(300 * U));
}

/// With real signature checks: the seller's signature fits only the offer they signed, for any buyer.
#[test]
fn a_buyer_cannot_change_what_the_seller_signed() {
    let s = setup();
    let e = &s.env;
    let signed = s.blend();
    let (usdc, amount) = (&s.usdc.address, 300 * U);
    let (a, b, me) = (&s.seller, &s.buyer, &s.swap.address);
    let out: Vec<Val> = (a.clone(), a.clone(), me.clone(), req(e, usdc, amount, 3)).into_val(e);
    let supply: Vec<Val> = (b.clone(), b.clone(), b.clone(), req(e, usdc, amount, 0)).into_val(e);
    let pay: Vec<Val> = (b.clone(), s.pool.address.clone(), amount).into_val(e);
    let better = Offer { max_discount_bps: 9_000, ..signed.clone() };
    s.at(1050);
    for (sent, works) in [(better, false), (signed.clone(), true)] {
        let result = s
            .swap
            .mock_auths(&[
                MockAuth {
                    address: a,
                    invoke: &MockAuthInvoke {
                        contract: me, fn_name: "take", args: (signed.clone(),).into_val(e),
                        sub_invokes: &[MockAuthInvoke {
                            contract: &s.pool.address, fn_name: "submit", args: out.clone(), sub_invokes: &[],
                        }],
                    },
                },
                MockAuth {
                    address: b,
                    invoke: &MockAuthInvoke {
                        contract: me, fn_name: "take", args: (sent.clone(), b.clone(), amount).into_val(e),
                        sub_invokes: &[MockAuthInvoke {
                            contract: &s.pool.address, fn_name: "submit", args: supply.clone(),
                            sub_invokes: &[MockAuthInvoke {
                                contract: usdc, fn_name: "transfer", args: pay.clone(), sub_invokes: &[],
                            }],
                        }],
                    },
                },
            ])
            .try_take(&sent, b, &amount);
        assert_eq!(result.is_ok(), works);
    }
}
