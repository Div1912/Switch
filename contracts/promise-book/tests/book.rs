use promise_book::{BookError, Line, PromiseBook, PromiseBookClient};
use soroban_sdk::{
    contract, contractimpl,
    testutils::Address as _,
    vec, Address, BytesN, Env, Executable,
};

#[contract]
pub struct Account;
#[contractimpl]
impl Account {
    pub fn promise(env: Env, book: Address, payee: Address, id: u32) {
        PromiseBookClient::new(&env, &book).note(&env.current_contract_address(), &payee, &id);
    }
}

fn code_of(a: &Address) -> BytesN<32> {
    let Some(Executable::Wasm(code)) = a.executable() else { panic!("no code") };
    code
}

#[test]
fn a_payee_and_a_keeper_find_every_promise() {
    let env = Env::default();
    let (a, b) = (env.register(Account, ()), env.register(Account, ()));
    let book = env.register(PromiseBook, (code_of(&a),));
    let (client, ana, bob) = (PromiseBookClient::new(&env, &book), Address::generate(&env), Address::generate(&env));
    let line = |account: &Address, id| Line { account: account.clone(), id };
    AccountClient::new(&env, &a).promise(&book, &ana, &0);
    AccountClient::new(&env, &a).promise(&book, &bob, &1);
    AccountClient::new(&env, &b).promise(&book, &ana, &0);
    assert_eq!(client.promises(&ana, &0), vec![&env, line(&b, 0), line(&a, 0)]);
    assert_eq!(client.promises(&ana, &1), vec![&env, line(&a, 0)]);
    assert_eq!(client.promises(&bob, &0), vec![&env, line(&a, 1)]);
    assert_eq!(client.accounts(&0), vec![&env, b, a]); // each account once
    assert_eq!(client.promises(&Address::generate(&env), &0).len(), 0);
}

#[test]
fn long_lists_come_in_pages() {
    let env = Env::default();
    let a = env.register(Account, ());
    let book = env.register(PromiseBook, (code_of(&a),));
    let (client, ana) = (PromiseBookClient::new(&env, &book), Address::generate(&env));
    for id in 0..70 { AccountClient::new(&env, &a).promise(&book, &ana, &id); }
    let ids = |skip| client.promises(&ana, &skip).iter().map(|l| l.id).collect::<Vec<_>>();
    assert_eq!(ids(0), (20..70).rev().collect::<Vec<_>>());
    assert_eq!(ids(50), (0..20).rev().collect::<Vec<_>>());
    assert!(ids(70).is_empty() && ids(u32::MAX).is_empty());
}

#[test]
fn nobody_else_can_write() {
    let env = Env::default();
    let a = env.register(Account, ());
    let (book, other) = (env.register(PromiseBook, (code_of(&a),)), env.register(PromiseBook, (BytesN::from_array(&env, &[7; 32]),)));
    let ana = Address::generate(&env);
    // Other code, even with a valid signature of its own.
    let r = AccountClient::new(&env, &a).try_promise(&other, &ana, &0);
    assert_eq!(r, Err(Ok(BookError::NotAnAccount.into())));
    // A person signing for themselves.
    let person = Address::from_str(&env, "GA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVSGZ");
    env.mock_all_auths();
    assert_eq!(PromiseBookClient::new(&env, &book).try_note(&person, &ana, &0), Err(Ok(BookError::NotAnAccount.into())));
    // Someone naming an account that did not sign.
    env.mock_auths(&[]);
    assert!(PromiseBookClient::new(&env, &book).try_note(&a, &ana, &0).is_err());
    assert_eq!(PromiseBookClient::new(&env, &book).accounts(&0).len(), 0);
}
