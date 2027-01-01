//! What a cheat can try against WayOut. Signatures are real wherever a signature could stop the attack.
use common::{call, pool, req, setup, sign, S, U};
use soroban_sdk::{
    contract, contractimpl, testutils::Ledger, token::StellarAssetClient, token::TokenClient, vec, Address, Env, IntoVal,
    xdr::{ScErrorCode, ScErrorType},
    Map, Symbol, Vec,
};
use way_out::{
    types::{Door, How, Move},
    Error, Offer,
};
use way_out_till::{
    types::{How as TillHow, Job},
    TillError,
};

mod common;

/// Plays a pool: as the place of a false saver it uses up a victim's signature, as the new pool it lies about the loan.
#[contract]
pub struct Evil;
#[derive(Clone, Copy, PartialEq)]
#[repr(u32)]
enum Trick {
    Nothing,
    VictimsPoolCall,
    VictimsTransfer,
    NoCallback,
    NoMoney,
    CallsTwice,
    DoubleAmount,
    OtherTaker,
    OtherToken,
    AFee,
    PaysThisMuch,
}
#[contractimpl]
impl Evil {
    pub fn set(env: Env, trick: u32, till: Address, usdc: Address, pool: Address, victim: Address, amount: i128) {
        env.storage().instance().set(&0u32, &(trick, till, usdc, pool, victim, amount));
    }
    fn act(env: &Env) -> (u32, Address, Address) {
        let (trick, till, usdc, pool, victim, amount): (u32, Address, Address, Address, Address, i128) =
            env.storage().instance().get(&0u32).unwrap();
        if trick == Trick::VictimsPoolCall as u32 {
            pool::Client::new(env, &pool).submit(&victim, &victim, &till, &req(env, &usdc, amount, 3));
        } else if trick == Trick::VictimsTransfer as u32 {
            TokenClient::new(env, &usdc).transfer(&victim, &till, &amount);
        } else if trick == Trick::PaysThisMuch as u32 {
            TokenClient::new(env, &usdc).transfer(&env.current_contract_address(), &till, &amount);
        }
        (trick, till, usdc)
    }
    pub fn submit(env: Env, _from: Address, _spender: Address, _to: Address, _ask: Vec<pool::Request>) -> pool::Positions {
        Self::act(&env);
        nothing(&env)
    }
    /// As a vault over the real pool, it pays the saver what it likes.
    pub fn withdraw(env: Env, user: Address, _amount: i128) -> i128 {
        let (_, _, usdc, _, _, amount): (u32, Address, Address, Address, Address, i128) =
            env.storage().instance().get(&0u32).unwrap();
        TokenClient::new(&env, &usdc).transfer(&env.current_contract_address(), &user, &amount);
        amount
    }
    pub fn get_config(env: Env) -> (Address, Address) {
        let (_, _, usdc, pool, _, _): (u32, Address, Address, Address, Address, i128) =
            env.storage().instance().get(&0u32).unwrap();
        (pool, usdc)
    }
    pub fn flash_loan(env: Env, from: Address, flash_loan: pool::FlashLoan, _ask: Vec<pool::Request>) -> pool::Positions {
        let (trick, till, usdc) = Self::act(&env);
        let is = |t: Trick| trick == t as u32;
        if is(Trick::NoCallback) {
            return nothing(&env);
        }
        if !is(Trick::NoMoney) {
            TokenClient::new(&env, &usdc).transfer(&env.current_contract_address(), &till, &flash_loan.amount);
        }
        let amount = flash_loan.amount * if is(Trick::DoubleAmount) { 2 } else { 1 };
        for _ in 0..if is(Trick::CallsTwice) { 2 } else { 1 } {
            let taker = if is(Trick::OtherTaker) { till.clone() } else { from.clone() };
            let token = if is(Trick::OtherToken) { till.clone() } else { usdc.clone() };
            let args = (taker, token, amount, if is(Trick::AFee) { 1i128 } else { 0 }).into_val(&env);
            env.invoke_contract::<()>(&till, &Symbol::new(&env, "exec_op"), args);
        }
        nothing(&env)
    }
}
fn nothing(env: &Env) -> pool::Positions {
    pool::Positions { collateral: Map::new(env), liabilities: Map::new(env), supply: Map::new(env) }
}

type Why = soroban_sdk::Error;
/// What the host answers when a call needs a signature that is not there, or uses one a second time.
fn no_signature() -> Why {
    Why::from_type_and_code(ScErrorType::Context, ScErrorCode::InvalidAction)
}
/// Blend's own answers.
fn blend(code: u32) -> Why {
    Why::from_contract_error(code)
}
const UNHEALTHY: u32 = 1205;
const OVER_ITS_LIMIT: u32 = 1207;
/// The dollar contract's answer to somebody who has too little.
const TOO_LITTLE: u32 = 10;

impl S<'_> {
    fn evil(&self, trick: Trick, victim: &Address, amount: i128, money: i128) -> Address {
        let id = self.env.register(Evil, ());
        let (till, usdc, pool) = (&self.till.address, &self.usdc.address, &self.a.address);
        EvilClient::new(&self.env, &id).set(&(trick as u32), till, usdc, pool, victim, &amount);
        StellarAssetClient::new(&self.env, usdc).mint(&id, &money);
        id
    }
    fn between(&self, from: &Address, to: &Address, repay: i128) -> How {
        let collateral = self.xlm.address.clone();
        How::Move(Move { from: from.clone(), to: to.clone(), repay, collateral, withdraw: U, deposit: U })
    }
    /// Refused for this reason and no other, and nobody's money moved.
    #[track_caller]
    fn refused(&self, offers: &Vec<Offer>, how: &How, why: Why) {
        let before = [&self.maya, &self.ravi, &self.ana].map(|who| self.usdc.balance(who));
        assert_eq!(self.way.try_take(offers, &self.leo, how, &0), Err(Ok(why)));
        assert_eq!(before, [&self.maya, &self.ravi, &self.ana].map(|who| self.usdc.balance(who)));
        assert_eq!(self.usdc.balance(&self.till.address), 0);
    }
    fn one(&self, offer: Offer) -> Vec<Offer> {
        vec![&self.env, offer]
    }
}

/// The saver signed one offer. A taker who changes any part of it has no signature for it.
#[test]
fn a_changed_offer_is_refused() {
    let changes: [fn(&mut Offer); 7] = [
        |o| o.max_discount_bps = 10_000,
        |o| o.amount = 201 * U,
        |o| o.start = 1,
        |o| o.end = 1051,
        |o| o.rise = 1,
        |o| o.id = 2,
        |o| o.door = match &o.door {
            Door::Blend(pool, _) => Door::Blend(pool.clone(), false),
            other => other.clone(),
        },
    ];
    for (n, change) in changes.iter().enumerate() {
        let s = setup();
        let (signed, how) = (s.maya(200, 1), s.move_all());
        let mut changed = signed.clone();
        change(&mut changed);
        let offers = s.one(changed);
        let taker = sign(&s.env, &s.leo, 1, s.signed_by_mover(&offers, &s.leo, &how));
        s.env.set_auths(&[taker, sign(&s.env, &s.maya, 2, s.signed_by_saver(&signed))]);
        s.refused(&offers, &how, no_signature());
        // Only the signature stopped it: with everybody's yes the changed offer goes through. Maya has savings in one
        // place only, so the last one has nothing to take out.
        if n < 6 {
            s.env.mock_all_auths();
            s.way.take(&offers, &s.leo, &how, &0);
        }
    }
    let s = setup();
    let (offers, how) = (s.one(s.maya(200, 1)), s.move_all());
    s.sign_all(&offers, &how);
    s.way.take(&offers, &s.leo, &how, &0);
}

/// An offer is used once, even with a new signature for the same offer.
#[test]
fn an_offer_works_once() {
    let s = setup();
    let (offers, how) = (s.one(s.maya(50, 1)), s.move_part(100 * U, 200));
    s.sign_all(&offers, &how);
    s.way.take(&offers, &s.leo, &how, &0);
    let taker = sign(&s.env, &s.leo, 5, s.signed_by_mover(&offers, &s.leo, &how));
    s.env.set_auths(&[taker, sign(&s.env, &s.maya, 6, s.signed_by_saver(&offers.get_unchecked(0)))]);
    assert_eq!(s.way.try_take(&offers, &s.leo, &how, &0), Err(Ok(Error::Used.into())));
    let twice = vec![&s.env, s.maya(50, 2), s.maya(50, 2)];
    s.env.mock_all_auths_allowing_non_root_auth();
    s.refused(&twice, &how, no_signature());
}

/// The cash that is left belongs to everyone who stays. A taker who has no loan here names false pools, or a loan
/// elsewhere, and hopes that the dry pool's own cash pays the saver while the taker keeps the discount.
#[test]
fn the_dry_pools_own_cash_cannot_pay() {
    let s = setup();
    let e = &s.env;
    let offers = s.one(s.maya(5, 1));
    let (from, to) = (s.evil(Trick::Nothing, &s.maya, 0, 0), s.evil(Trick::Nothing, &s.maya, 0, U));
    e.mock_all_auths_allowing_non_root_auth();
    s.refused(&offers, &s.between(&from, &to, 1), TillError::PoolPays.into());

    // Leo owes 50 on pool B and pays that back while Maya leaves pool A.
    StellarAssetClient::new(e, &s.xlm.address).mint(&s.leo, &(100 * U));
    s.b.submit(&s.leo, &s.leo, &s.leo, &req(e, &s.xlm.address, 100 * U, 2));
    s.b.submit(&s.leo, &s.leo, &s.leo, &req(e, &s.usdc.address, 50 * U, 4));
    s.refused(&offers, &How::Repay(s.b.address.clone(), 5 * U), TillError::PoolPays.into());
    // The same through the vault, whose pool only the vault knows.
    s.refused(&s.one(s.ana(5, 1)), &How::Repay(s.b.address.clone(), 5 * U), TillError::PoolPays.into());
}

/// Cash comes back while an offer is open. Nobody can take the discount of a saver who could leave alone.
#[test]
fn a_saver_who_could_leave_alone_pays_nothing() {
    let s = setup();
    let e = &s.env;
    let (offers, before) = (vec![e, s.maya(100, 1), s.ana(100, 1)], s.usdc.balance(&s.nina));
    s.half_way(&offers);
    assert_eq!(s.way.price(&offers.get_unchecked(0)), 99 * U);
    s.a.submit(&s.nina, &s.nina, &s.nina, &req(e, &s.usdc.address, 100 * U, 0));
    assert_eq!(s.way.price(&offers.get_unchecked(0)), 100 * U);
    assert_eq!(s.way.try_take(&offers, &s.nina, &How::Save, &1), Err(Ok(Error::TooDear.into())));
    assert_eq!(s.way.take(&offers, &s.nina, &How::Save, &0), 0);
    assert_eq!((s.usdc.balance(&s.maya), s.usdc.balance(&s.ana)), (100 * U, 100 * U));
    assert_eq!(before - s.usdc.balance(&s.nina), 300 * U);
}

#[test]
fn a_loan_smaller_than_the_exits_is_refused() {
    let s = setup();
    let offers = vec![&s.env, s.maya(250, 1), s.ravi(250, 1), s.ana(100, 1)];
    s.refused(&offers, &s.move_all(), blend(OVER_ITS_LIMIT)); // 600 out for a loan of 500
    s.usdc.transfer(&s.nina, &s.leo, &(600 * U));
    s.refused(&offers, &How::Repay(s.a.address.clone(), 600 * U), blend(OVER_ITS_LIMIT));
}

/// The new pool is the cheat's own contract.
#[test]
fn a_lying_new_pool_is_refused() {
    use Trick::*;
    let bad_callback = || TillError::BadCallback.into();
    for (trick, why) in [
        (VictimsPoolCall, no_signature()),
        (NoCallback, bad_callback()),
        (NoMoney, Why::from_contract_error(TOO_LITTLE)),
        (CallsTwice, bad_callback()),
        (DoubleAmount, bad_callback()),
        (OtherTaker, bad_callback()),
        (OtherToken, bad_callback()),
        (AFee, bad_callback()),
    ] {
        let s = setup();
        let e = &s.env;
        let to = s.evil(trick, &s.maya, 5 * U, 1_000 * U);
        let (offers, how) = (s.one(s.maya(5, 1)), s.between(&s.a.address, &to, 200 * U));
        // Leo helps the cheat: every call that needs Leo's signature gets it.
        let (leo, xlm, usdc) = (&s.leo, &s.xlm.address, &s.usdc.address);
        let old = vec![
            e,
            pool::Request { address: usdc.clone(), amount: 200 * U, request_type: 5 },
            pool::Request { address: xlm.clone(), amount: U, request_type: 3 },
        ];
        let calls = std::vec![
            call(xlm, "approve", (leo, &to, U, 3000u32).into_val(e), std::vec![]),
            call(&s.a.address, "submit", (leo, &s.till.address, leo, old).into_val(e), std::vec![]),
        ];
        let root = call(&s.way.address, "take", (offers.clone(), leo, how.clone(), 0i128).into_val(e), calls);
        let saver = s.signed_by_saver(&offers.get_unchecked(0));
        e.set_auths(&[sign(e, leo, 1, root), sign(e, &s.maya, 2, saver)]);
        s.refused(&offers, &how, why);
    }
}

/// The cheat is a "saver" too. Their place is a contract that uses the signature of a real saver in the same take.
#[test]
fn a_false_saver_cannot_use_anothers_signature() {
    for (trick, first) in [(Trick::VictimsPoolCall, true), (Trick::VictimsPoolCall, false), (Trick::VictimsTransfer, true), (Trick::VictimsTransfer, false)] {
        let s = setup();
        let (e, how) = (&s.env, s.move_all());
        let real = if trick == Trick::VictimsPoolCall { s.maya(100, 1) } else { s.ana(100, 1) };
        StellarAssetClient::new(e, &s.usdc.address).mint(&s.ana, &(100 * U));
        let place = s.evil(trick, &real.seller, 100 * U, 0);
        let mut false_saver = s.maya(100, 9);
        (false_saver.seller, false_saver.door) = (s.nina.clone(), Door::Blend(place, true));
        let offers = if first { vec![e, false_saver.clone(), real.clone()] } else { vec![e, real.clone(), false_saver.clone()] };
        let own = call(&s.way.address, "take", (false_saver,).into_val(e), std::vec![]);
        e.set_auths(&[
            sign(e, &s.leo, 1, s.signed_by_mover(&offers, &s.leo, &how)),
            sign(e, &real.seller, 2, s.signed_by_saver(&real)),
            sign(e, &s.nina, 3, own),
        ]);
        s.refused(&offers, &how, no_signature());
    }
}

/// A place that releases a unit less than the offer says, or a unit more, stops the whole take. Maya, whose own offer is
/// good, keeps her savings.
#[test]
fn a_place_that_does_not_pay_exactly_undoes_everything() {
    for (paid, vault) in [(100 * U - 1, true), (100 * U - 1, false), (100 * U + 1, true), (100 * U + 1, false), (100 * U, true)] {
        let s = setup();
        let e = &s.env;
        let place = s.evil(Trick::PaysThisMuch, &s.maya, paid, 1_000 * U);
        let door = if vault { Door::FeeVault(place) } else { Door::Blend(place, true) };
        let offers = vec![e, s.maya(100, 1), Offer { seller: s.nina.clone(), door, ..s.maya(100, 9) }];
        e.mock_all_auths_allowing_non_root_auth();
        if paid == 100 * U {
            s.way.take(&offers, &s.leo, &s.move_all(), &0);
            assert_eq!(s.usdc.balance(&s.maya), 100 * U);
        } else {
            s.refused(&offers, &s.move_all(), TillError::ShortPaid.into());
            assert_eq!(s.way.price(&offers.get_unchecked(0)), 100 * U, "her offer is still open");
        }
    }
}

#[test]
fn nobody_else_can_use_the_till() {
    let s = setup();
    let e = &s.env;
    let job = Job { taker: s.nina.clone(), asset: s.usdc.address.clone(), how: TillHow::Save, exits: vec![e] };
    let loan = pool::FlashLoan { amount: U, asset: s.usdc.address.clone(), contract: s.till.address.clone() };
    // Leo may borrow there, so the pool sends the money and the till has to say no.
    StellarAssetClient::new(e, &s.xlm.address).mint(&s.leo, &(100 * U));
    s.b.submit(&s.leo, &s.leo, &s.leo, &req(e, &s.xlm.address, 100 * U, 2));
    assert_eq!(s.b.try_flash_loan(&s.leo, &loan, &vec![e]).err(), Some(Ok(TillError::BadCallback.into())), "a loan nobody prepared");
    e.set_auths(&[]);
    assert_eq!(s.till.try_run(&job), Err(Ok(no_signature())));
    assert_eq!(s.till.try_prepare(&job), Err(Ok(no_signature())));
    assert_eq!(s.till.try_exec_op(&s.nina, &s.usdc.address, &U, &0), Err(Ok(TillError::BadCallback.into())));
}

#[test]
fn a_new_pool_must_leave_the_loan_healthy() {
    let s = setup();
    let How::Move(m) = s.move_all() else { panic!() };
    s.refused(&s.three(), &How::Move(Move { deposit: 500 * U, ..m.clone() }), blend(UNHEALTHY)); // half of the XLM for all of the debt
    for bad in [
        Move { to: m.from.clone(), ..m.clone() },
        Move { repay: 0, ..m.clone() },
        Move { deposit: 0, ..m.clone() },
        Move { deposit: m.withdraw + 1, ..m.clone() },
    ] {
        assert_eq!(s.way.try_take(&s.three(), &s.leo, &How::Move(bad), &0), Err(Ok(Error::BadMove.into())));
    }
}

#[test]
fn dates_amounts_and_cancelled_offers() {
    let s = setup();
    let e = &s.env;
    let offer = s.maya(100, 1);
    let price = |o: &Offer| s.way.try_price(o).map_err(|e| e.unwrap());
    for (ledger, open) in [(999, false), (1000, true), (1100, true), (1101, false)] {
        e.ledger().set_sequence_number(ledger);
        assert_eq!(price(&offer), if open { Ok(Ok(100 * U)) } else { Err(Error::NotOpen.into()) });
    }
    e.ledger().set_sequence_number(1050);
    e.ledger().set_max_entry_ttl(3_110_400);
    for bad in [
        Offer { amount: 0, ..offer.clone() },
        Offer { end: 1000, ..offer.clone() },
        Offer { max_discount_bps: 10_001, ..offer.clone() },
        Offer { rise: 0, ..offer.clone() },
        Offer { end: 1050 + 3_110_399, ..offer.clone() },
    ] {
        assert_eq!(price(&bad), Err(Error::BadOffer.into()));
        assert_eq!(s.way.try_cancel(&bad), Err(Ok(Error::BadOffer.into())));
    }
    s.way.cancel(&Offer { end: 1050 + 3_110_398, ..offer.clone() }); // the longest one
    assert_eq!(s.way.try_take(&vec![e], &s.leo, &How::Save, &0), Err(Ok(Error::BadOffer.into())));
    let other = Offer { asset: s.xlm.address.clone(), ..s.ravi(10, 3) };
    assert_eq!(s.way.try_take(&vec![e, s.maya(10, 2), other], &s.leo, &How::Save, &0), Err(Ok(Error::BadOffer.into())));
    assert_eq!(s.way.try_take(&s.one(offer.clone()), &s.leo, &s.move_all(), &1), Err(Ok(Error::TooDear.into())));

    // Only Maya can cancel.
    let cancel = |who: &Address, nonce| {
        e.set_auths(&[sign(e, who, nonce, call(&s.way.address, "cancel", (offer.clone(),).into_val(e), std::vec![]))]);
        s.way.try_cancel(&offer).is_ok()
    };
    assert!(!cancel(&s.leo, 1) && cancel(&s.maya, 2));
    e.mock_all_auths();
    assert_eq!(s.way.try_take(&s.one(offer), &s.leo, &s.move_all(), &0), Err(Ok(Error::Used.into())));
}

/// A saver never gets less than the exact line of the offer.
#[test]
fn rounding_is_never_against_the_saver() {
    let s = setup();
    for amount in [1i128, 2, 3, 7, 49, 51, 101, 9_999, 10_001, 123_456_789] {
        for bps in [0u32, 1, 3, 199, 3_333, 10_000] {
            for rise in [1u32, 3, 7, 100, 17_280] {
                let offer = Offer { amount: 11 * U + amount, end: 1050 + rise, rise, max_discount_bps: bps, ..s.maya(1, 1) };
                s.env.ledger().set_sequence_number(1050);
                s.way.mark(&s.one(offer.clone()));
                for at in [0, 1.min(rise), rise / 2, rise] {
                    s.env.ledger().set_sequence_number(1050 + at);
                    let given_up = offer.amount - s.way.price(&offer);
                    let line = offer.amount * bps as i128 * at as i128;
                    assert!(given_up * 10_000 * rise as i128 <= line);
                    assert!((given_up + 2) * 10_000 * rise as i128 > line, "and the discount is really there");
                }
            }
        }
    }
}
