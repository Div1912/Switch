//! The board with the real WayOut and the real Blend V2 pool and fee vault code.
use common::{req, setup, sign, Person, S, U};
use offer_board::{Error, Offer, OfferBoard, OfferBoardClient, Page};
use soroban_sdk::{
    contract, contractimpl,
    testutils::{Events, Ledger},
    vec,
    xdr::{self, Limits, ReadXdr, WriteXdr},
    Address, Bytes, Env, IntoVal, Val,
};
use way_out::types::Door;

#[path = "../../way-out/tests/common/mod.rs"]
mod common;

/// WayOut's own offer as the board's copy of it, and back. Fails when a field differs.
fn copy(env: &Env, o: &way_out::Offer) -> Offer {
    let val: Val = o.into_val(env);
    val.into_val(env)
}
fn original(env: &Env, o: &Offer) -> way_out::Offer {
    let val: Val = o.into_val(env);
    val.into_val(env)
}

/// What the board answered.
fn said<T, C, I: std::fmt::Debug>(r: Result<Result<T, C>, Result<soroban_sdk::Error, I>>) -> Result<(), Error> {
    r.map(|_| ()).map_err(|e| e.unwrap().try_into().unwrap())
}

impl S<'_> {
    fn board(&self) -> OfferBoardClient<'_> {
        OfferBoardClient::new(&self.env, &self.env.register(OfferBoard, (self.way.address.clone(),)))
    }
    fn signature(&self, o: &way_out::Offer) -> Bytes {
        let entry = sign(&self.env, &o.seller, 100 + o.id as i64, self.signed_by_saver(o));
        Bytes::from_slice(&self.env, &entry.to_xdr(Limits::none()).unwrap())
    }
    fn post(&self, board: &OfferBoardClient, o: &way_out::Offer) {
        board.post(&copy(&self.env, o), &self.signature(o));
    }
    fn page(&self, board: &OfferBoardClient, from: u32, limit: u32) -> Page {
        board.list(&self.a.address, &self.usdc.address, &from, &limit)
    }
    fn sellers(&self, board: &OfferBoardClient) -> std::vec::Vec<Address> {
        self.page(board, 0, 16).rows.iter().map(|r| r.offer.seller).collect()
    }
    fn count(&self, board: &OfferBoardClient) -> u32 {
        board.count(&self.a.address, &self.usdc.address)
    }
    /// `n` more savers with `dollars` each in pool A, and their offers for all but a cent of it.
    fn savers(&self, n: u32, dollars: i128) -> std::vec::Vec<way_out::Offer> {
        (0..n)
            .map(|_| {
                let who = self.env.register(Person, (9u32,));
                self.usdc.transfer(&self.nina, &who, &(dollars * U));
                self.a.submit(&who, &who, &who, &req(&self.env, &self.usdc.address, dollars * U, 0));
                let door = Door::Blend(self.a.address.clone(), false);
                way_out::Offer { amount: dollars * U - U / 100, ..self.offer(&who, door, 0, 1) }
            })
            .collect()
    }
}

/// The whole use: savers post, a borrower who knows nobody reads the list and takes it, with the signatures from the list.
#[test]
fn a_borrower_finds_the_savers_and_lets_them_out() {
    let s = setup();
    let (e, board) = (&s.env, s.board());
    let offers = s.three();
    offers.iter().for_each(|o| s.post(&board, &o));
    s.half_way(&offers);
    let page = s.page(&board, 0, 16);
    assert_eq!((page.rows.len(), page.next, s.count(&board)), (3, None, 3));

    let mut found = vec![e];
    page.rows.iter().for_each(|r| found.push_back(original(e, &r.offer)));
    assert_eq!(found, offers);
    let how = s.move_all();
    let mut signed = std::vec![sign(e, &s.leo, 1, s.signed_by_mover(&found, &s.leo, &how))];
    for r in page.rows.iter() {
        let bytes: std::vec::Vec<u8> = r.signature.iter().collect();
        signed.push(xdr::SorobanAuthorizationEntry::from_xdr(bytes, Limits::none()).unwrap());
    }
    e.set_auths(&signed);
    assert_eq!(s.way.take(&found, &s.leo, &how, &0), 45_000_000);

    e.mock_all_auths();
    assert_eq!(s.page(&board, 0, 16).rows.len(), 0, "taken offers are not shown");
    assert_eq!(s.count(&board), 3);
    for o in offers.iter() {
        board.clean(&s.a.address, &s.usdc.address, &o.seller);
    }
    assert_eq!(s.count(&board), 0);
}

/// The way out is posted on the day the savings go in, while the pool has all of its cash.
#[test]
fn an_offer_is_posted_and_listed_while_the_pool_has_cash() {
    let s = setup();
    let (e, board, o) = (&s.env, s.board(), s.maya(200, 1));
    s.a.submit(&s.nina, &s.nina, &s.nina, &req(e, &s.usdc.address, 500 * U, 0));
    s.post(&board, &o);
    assert_eq!((s.sellers(&board), s.way.price(&o)), (std::vec![s.maya.clone()], 200 * U));
    // The cash goes. Whoever reads the list can mark what is on it.
    s.a.submit(&s.nina, &s.nina, &s.nina, &req(e, &s.usdc.address, 500 * U, 1));
    s.half_way(&vec![e, original(e, &s.page(&board, 0, 16).rows.get(0).unwrap().offer)]);
    assert_eq!((s.sellers(&board), s.way.price(&o)), (std::vec![s.maya.clone()], 198 * U));
}

#[test]
fn only_the_seller_posts_and_removes() {
    let s = setup();
    let (e, board) = (&s.env, s.board());
    let (o, args) = (s.maya(200, 1), |o: &way_out::Offer| (copy(e, o), s.signature(o)));
    let (offer, signature) = args(&o);
    let by = |who: &Address, name: &str, args| {
        let nonce = name.len() as i64;
        e.set_auths(&[sign(e, who, nonce, common::call(&board.address, name, args, std::vec![]))])
    };
    by(&s.ravi, "post", (&offer, &signature).into_val(e));
    assert!(board.try_post(&offer, &signature).is_err());
    by(&s.maya, "post", (&offer, &signature).into_val(e));
    board.post(&offer, &signature);
    by(&s.ravi, "remove", (&offer,).into_val(e));
    assert!(board.try_remove(&offer).is_err());
    assert_eq!(s.count(&board), 1);
    by(&s.maya, "remove", (&offer,).into_val(e));
    board.remove(&offer);
    assert_eq!((s.count(&board), s.sellers(&board).len()), (0, 0));
    e.mock_all_auths();
    assert_eq!(said(board.try_remove(&offer)), Err(Error::NoRow));
    assert_eq!(s.way.price(&o), 200 * U, "the offer itself still stands");
}

#[test]
fn offers_that_cannot_be_taken_are_not_posted() {
    let s = setup();
    let (e, board) = (&s.env, s.board());
    let post = |o: &way_out::Offer| said(board.try_post(&copy(e, o), &s.signature(o)));
    let base = s.maya(200, 1);
    for o in [
        way_out::Offer { start: 1051, ..base.clone() },
        way_out::Offer { end: 1049, ..base.clone() },
        way_out::Offer { amount: 0, ..base.clone() },
        way_out::Offer { rise: 0, ..base.clone() },
        way_out::Offer { max_discount_bps: 10_001, ..base.clone() },
        way_out::Offer { end: u32::MAX, ..base.clone() },
    ] {
        assert_eq!(post(&o), Err(Error::NotOpen));
    }
    s.way.cancel(&base);
    assert_eq!(post(&base), Err(Error::NotOpen));

    let good = copy(e, &s.maya(200, 2));
    for size in [0, 4097] {
        let signature = Bytes::from_slice(e, &std::vec![1; size]);
        assert_eq!(said(board.try_post(&good, &signature)), Err(Error::BadSignature));
    }
    board.post(&good, &Bytes::from_slice(e, &[1; 4096])); // not checked, only kept
    assert_eq!(s.page(&board, 0, 1).rows.get(0).unwrap().signature.len(), 4096);
}

#[test]
fn the_savings_must_be_there_and_in_the_place_the_offer_says() {
    let s = setup();
    let (e, board) = (&s.env, s.board());
    let post = |o: &way_out::Offer| said(board.try_post(&copy(e, o), &s.signature(o)));
    let pool = &s.a.address;
    for o in [
        s.maya(301, 1),
        s.offer(&s.maya, Door::Blend(pool.clone(), false), 200, 1),
        s.ravi(301, 1),
        s.offer(&s.ravi, Door::Blend(pool.clone(), true), 200, 1),
        s.ana(401, 1),
        s.offer(&s.ana, Door::Blend(pool.clone(), false), 100, 1),
        s.offer(&s.nina, Door::Blend(pool.clone(), false), 1, 1),
    ] {
        assert_eq!(post(&o), Err(Error::NoDeposit));
    }
    assert_eq!(s.count(&board), 0);
    for o in [s.maya(299, 1), s.ravi(299, 1), s.ana(399, 1)] {
        assert_eq!(post(&o), Ok(()));
    }
}

/// Says that it is a vault of pool A and that everybody is rich.
#[contract]
struct FalseVault;
#[contractimpl]
impl FalseVault {
    pub fn __constructor(env: Env, pool: Address, asset: Address) {
        env.storage().instance().set(&0u32, &(pool, asset));
    }
    pub fn get_config(env: Env) -> (Address, Address) {
        env.storage().instance().get(&0u32).unwrap()
    }
    pub fn get_underlying_tokens(_env: Env, _user: Address) -> i128 {
        i128::MAX
    }
}

#[test]
fn a_false_vault_gets_no_place_on_a_real_pools_board() {
    let s = setup();
    let (e, board) = (&s.env, s.board());
    let vault = e.register(FalseVault, (s.a.address.clone(), s.usdc.address.clone()));
    let o = s.offer(&s.nina, Door::FeeVault(vault), 1_000_000, 1);
    assert!(s.way.price(&o) > 0, "WayOut leaves this to the taker");
    assert_eq!(said(board.try_post(&copy(e, &o), &s.signature(&o))), Err(Error::UnknownVault));
    // A real vault, but the offer names another asset.
    let o = way_out::Offer { asset: s.xlm.address.clone(), ..s.ana(100, 1) };
    assert_eq!(said(board.try_post(&copy(e, &o), &s.signature(&o))), Err(Error::UnknownVault));
}

#[test]
fn dead_rows_are_not_shown_and_anyone_can_clean_only_those() {
    let s = setup();
    let (e, board, usdc) = (&s.env, s.board(), &s.usdc.address);
    let clean = |who: &Address| said(board.try_clean(&s.a.address, usdc, who));
    s.three().iter().for_each(|o| s.post(&board, &o));
    e.set_auths(&[]); // cleaning needs nobody's signature
    for who in [&s.maya, &s.ravi, &s.ana] {
        assert_eq!(clean(who), Err(Error::StillLive));
    }
    assert_eq!(clean(&s.leo), Err(Error::NoRow));
    e.mock_all_auths();

    s.way.cancel(&s.maya(200, 1));
    // The pool gets cash and Ravi leaves alone. His offer still has a price, but nothing is behind it.
    s.a.submit(&s.nina, &s.nina, &s.nina, &req(e, usdc, 500 * U, 0));
    s.a.submit(&s.ravi, &s.ravi, &s.ravi, &req(e, usdc, 299 * U, 1));
    assert_eq!(s.way.price(&s.ravi(150, 1)), 150 * U);
    assert_eq!((s.sellers(&board), s.count(&board)), (std::vec![s.ravi.clone(), s.ana.clone()], 3));
    assert_eq!([&s.maya, &s.ravi, &s.ana].map(clean), [Ok(()), Ok(()), Err(Error::StillLive)]);
    assert_eq!(s.sellers(&board), [s.ana.clone()]);
}

#[test]
fn ended_rows_vanish_by_themselves() {
    let s = setup();
    let (e, board) = (&s.env, s.board());
    s.post(&board, &s.maya(200, 1));
    let long = way_out::Offer { end: 1050 + 3_000_000, ..s.ravi(150, 1) };
    s.post(&board, &long);
    e.ledger().set_sequence_number(1100);
    assert_eq!(s.count(&board), 2, "the last ledger still counts");
    e.ledger().set_sequence_number(1101);
    assert_eq!((s.sellers(&board), s.count(&board)), (std::vec![s.ravi.clone()], 1));
    assert_eq!(said(board.try_clean(&s.a.address, &s.usdc.address, &s.maya)), Err(Error::NoRow));

    // The list lives longer than its longest row, and reading it afterwards is not an error.
    e.ledger().set_sequence_number(long.end);
    assert_eq!(s.count(&board), 1);
    e.ledger().set_sequence_number(long.end + 1);
    assert_eq!((s.sellers(&board).len(), s.count(&board)), (0, 0));
}

#[test]
fn a_new_offer_replaces_the_old_one() {
    let s = setup();
    let (e, board) = (&s.env, s.board());
    let (old, new) = (s.maya(200, 1), s.maya(100, 2));
    for o in [&old, &s.ravi(150, 1), &new] {
        s.post(&board, o);
    }
    let page = s.page(&board, 0, 16);
    assert_eq!((s.count(&board), page.rows.len()), (2, 2));
    assert_eq!(page.rows.get(1).unwrap().offer, copy(e, &new));
    assert_eq!(page.rows.get(1).unwrap().signature, s.signature(&new));
    assert_eq!(said(board.try_remove(&copy(e, &old))), Err(Error::NoRow), "the old one is not there any more");
    assert_eq!(s.count(&board), 2);
}

/// 64 rows: pages, then who has to go when one more comes.
#[test]
fn a_long_and_a_full_list() {
    let s = setup();
    let (e, board, usdc) = (&s.env, s.board(), &s.usdc.address);
    let (offers, late) = (s.savers(64, 2), s.savers(2, 1));
    offers.iter().for_each(|o| s.post(&board, o));
    assert_eq!(s.count(&board), 64);

    let (mut from, mut seen, mut pages) = (Some(0), std::vec![], 0);
    while let Some(n) = from {
        let page = s.page(&board, n, 99);
        assert!(page.rows.len() <= 16);
        seen.extend(page.rows.iter().map(|r| r.offer.seller));
        // A row that was already read goes away. The next page misses nothing.
        if pages == 0 {
            board.remove(&copy(e, &offers[3]));
            s.post(&board, &offers[3]);
        }
        (from, pages) = (page.next, pages + 1);
    }
    assert_eq!((pages, seen.len()), (5, 65), "the row that was posted again comes last");
    assert!(offers.iter().all(|o| seen.contains(&o.seller)));

    // Smaller and equal ones stay out.
    let try_post = |o: &way_out::Offer| said(board.try_post(&copy(e, o), &s.signature(o)));
    assert_eq!(try_post(&late[0]), Err(Error::Full));
    let equal = way_out::Offer { amount: offers[0].amount, ..s.maya(0, 1) };
    assert_eq!(try_post(&equal), Err(Error::Full));
    assert_eq!(try_post(&offers[9]), Ok(()), "who has a row can post again");

    // A larger one takes the place of the smallest, whose row is gone.
    let smaller = way_out::Offer { amount: U, ..offers[20].clone() };
    s.post(&board, &smaller);
    assert_eq!(try_post(&equal), Ok(()));
    assert_eq!(s.count(&board), 64);
    assert_eq!(said(board.try_clean(&s.a.address, usdc, &smaller.seller)), Err(Error::NoRow));

    // A dead one among the oldest goes first, even for a small offer.
    s.way.cancel(&offers[2]);
    assert_eq!(try_post(&late[0]), Ok(()));
    assert_eq!(said(board.try_clean(&s.a.address, usdc, &offers[2].seller)), Err(Error::NoRow));
    // Further down the list it has to be cleaned first.
    s.way.cancel(&offers[40]);
    assert_eq!(try_post(&late[1]), Err(Error::Full));
    board.clean(&s.a.address, usdc, &offers[40].seller);
    assert_eq!(try_post(&late[1]), Ok(()));
    assert_eq!(s.count(&board), 64);

    // Every row ends in the same ledger, and the board is free again.
    e.ledger().set_sequence_number(1101);
    assert_eq!(s.count(&board), 0);
    let fresh = way_out::Offer { start: 1101, end: 1200, ..late[0].clone() };
    assert_eq!(try_post(&fresh), Ok(()));
    assert_eq!(s.sellers(&board), [fresh.seller]);
}

#[test]
fn posts_and_removals_are_events() {
    let s = setup();
    let (e, board) = (&s.env, s.board());
    let (o, count) = (s.maya(200, 1), || e.events().all().filter_by_contract(&board.address).events().len());
    s.post(&board, &o);
    assert_eq!(count(), 1);
    board.remove(&copy(e, &o));
    assert_eq!(count(), 1);
}
