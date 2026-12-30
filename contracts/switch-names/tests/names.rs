//! A saved ID must never start paying someone else, and nobody can claim an ID for another wallet.
use soroban_sdk::{testutils::Address as _, Address, Env, String};
use switch_names::{NameError, SwitchNames, SwitchNamesClient};

fn setup() -> (Env, SwitchNamesClient<'static>) {
    let e = Env::default();
    e.mock_all_auths();
    let id = e.register(SwitchNames, ());
    let c = SwitchNamesClient::new(&e, &id);
    (e, c)
}
fn s(e: &Env, t: &str) -> String {
    String::from_str(e, t)
}

#[test]
fn a_claimed_name_resolves_both_ways() {
    let (e, c) = setup();
    let asha = Address::generate(&e);
    c.claim(&asha, &s(&e, "asha.k_1"), &s(&e, "Asha K"));
    assert_eq!(c.resolve(&s(&e, "asha.k_1")).unwrap().owner, asha);
    assert_eq!(c.name_of(&asha).unwrap().name, s(&e, "asha.k_1"));
    assert_eq!(c.count(), 1);
    assert!(c.resolve(&s(&e, "nobody")).is_none());
}

#[test]
fn a_taken_name_keeps_paying_the_same_person() {
    let (e, c) = setup();
    let (asha, other) = (Address::generate(&e), Address::generate(&e));
    c.claim(&asha, &s(&e, "asha"), &s(&e, "Asha"));
    assert_eq!(c.try_claim(&other, &s(&e, "asha"), &s(&e, "Asha")).err().unwrap().unwrap(), NameError::NameTaken.into());
    assert_eq!(c.try_claim(&asha, &s(&e, "asha2"), &s(&e, "Asha")).err().unwrap().unwrap(), NameError::AlreadyNamed.into());
    assert_eq!(c.resolve(&s(&e, "asha")).unwrap().owner, asha);
    assert_eq!(c.count(), 1);
}

#[test]
fn only_the_owner_can_claim() {
    let e = Env::default(); // no mocked signatures
    let c = SwitchNamesClient::new(&e, &e.register(SwitchNames, ()));
    let asha = Address::generate(&e);
    assert!(c.try_claim(&asha, &s(&e, "asha"), &s(&e, "Asha")).is_err());
    assert_eq!(c.count(), 0);
}

#[test]
fn look_alike_and_broken_names_are_refused() {
    let (e, c) = setup();
    let who = Address::generate(&e);
    for bad in ["ab", "Asha", "1asha", ".asha", "ash a", "ash-a", "\u{430}sha", "a2345678901234567890x"] {
        assert_eq!(c.try_claim(&who, &s(&e, bad), &s(&e, "Asha")).err().unwrap().unwrap(), NameError::BadName.into(), "{bad}");
    }
    let long = "x".repeat(41);
    for bad in ["", long.as_str()] {
        assert_eq!(c.try_claim(&who, &s(&e, "asha"), &s(&e, bad)).err().unwrap().unwrap(), NameError::BadLabel.into());
    }
    assert_eq!(c.count(), 0);
}

#[test]
fn the_list_is_in_order_and_pages_at_25() {
    let (e, c) = setup();
    for n in 0..30 {
        c.claim(&Address::generate(&e), &s(&e, &format!("user{n}")), &s(&e, "User"));
    }
    assert_eq!(c.list(&0, &100).len(), 25);
    let rest = c.list(&25, &100);
    assert_eq!((rest.len(), rest.get(0).unwrap().name), (5, s(&e, "user25")));
    assert_eq!(c.list(&30, &10).len(), 0);
    assert_eq!(c.list(&u32::MAX, &10).len(), 0);
}
